// Quick menus: click a student, pass, class or staff member anywhere in the app and a card opens
// with what's going on with them right now and links to everything connected to them. Links inside
// the card open the next card in place (with Back), so you can follow a late pass to the student, to
// their class, to the teacher, and so on.
import {
  doc, getDoc, collection, query, where, getDocs, updateDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
const E = globalThis.__ember;
const BUILD = new URL(import.meta.url).search;
const { db, ico, refreshIcons, escapeHtml, displayNameOf, avatar, buildUrl, navigate, tsMillis, toDateInput, toast, friendlyError, copyText, openComposeModal, guardianUidsOf } = E;

const today = () => toDateInput(new Date());
const pad = n => String(n).padStart(2, '0');
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const ms = v => v ? (typeof v === 'number' ? v : typeof v === 'string' ? new Date(v).getTime() : tsMillis(v)) : 0;
const clock = v => { const t = ms(v); return t ? new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''; };
const hm12 = hm => { if (!hm) return ''; const [h, m] = hm.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
const mins = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const tdoc = (ctx, ...p) => doc(db, 'tenants', ctx.slug, ...p);
const tcol = (ctx, name) => collection(db, 'tenants', ctx.slug, name);
const get = (ctx, ...p) => getDoc(tdoc(ctx, ...p)).then(d => d.exists() ? { id: d.id, ...d.data() } : null).catch(() => null);
const list = q => getDocs(q).then(s => s.docs.map(d => ({ id: d.id, ...d.data() }))).catch(() => []);
const PASS_TYPES = { late: ['alarm-clock', 'Late pass'], checkout: ['log-out', 'Early check-out'], appointment: ['calendar-clock', 'Appointment'], return: ['undo-2', 'Return trip'], kiosk: ['tablet-smartphone', 'Kiosk pass'], group: ['users', 'Group pass'] };
const passDest = p => p.destKind === 'room' && (p.destTeacherName || p.destRoom) ? `${p.destTeacherName || 'Room'}${p.destRoom ? ' · Rm ' + p.destRoom : ''}` : p.destKind === 'other' && p.destOther ? p.destOther : (p.destName || 'Pass');
const passLimit = p => ((p.minutes || 5) + (p.extraMinutes || 0)) * 60;
const passElapsed = p => p.startAt ? ((p.status === 'ended' ? ms(p.endAt) : Date.now()) - ms(p.startAt)) / 1000 : 0;

let settingsCache = null;
async function periods(ctx) {
  if (settingsCache?.slug !== ctx.slug) settingsCache = { slug: ctx.slug, p: import('./sis.js' + BUILD).then(m => m.getSettings(ctx)).then(s => s?.periods || []).catch(() => []) };
  return settingsCache.p;
}
const periodOf = (ps, id) => ps.find(p => p.id === id);
const isNow = p => p?.start && p.end && p.start <= nowHM() && nowHM() <= p.end;

// ── Building blocks ────────────────────────────────────────────────
// A row that opens another card (kind:id) — the cross-reference.
const refRow = (kind, id, icon, label, sub = '', right = '') => id ? `<button type="button" class="ref-row" data-go="${kind}:${escapeHtml(id)}"><span class="ref-row-ico">${ico(icon, 'w-4 h-4')}</span><span class="min-w-0 flex-1"><span class="ref-row-label">${escapeHtml(label)}</span>${sub ? `<span class="ref-row-sub">${escapeHtml(sub)}</span>` : ''}</span>${right}${ico('chevron-right', 'w-4 h-4 text-gray-600 shrink-0')}</button>` : '';
// A plain fact row (no link).
const fact = (icon, label, sub = '') => `<div class="ref-row is-static"><span class="ref-row-ico">${ico(icon, 'w-4 h-4')}</span><span class="min-w-0 flex-1"><span class="ref-row-label">${label}</span>${sub ? `<span class="ref-row-sub">${sub}</span>` : ''}</span></div>`;
// A page in the app.
const link = (href, icon, label) => `<a class="ref-link-btn" href="${buildUrl(href)}" data-nav>${ico(icon, 'w-4 h-4')}<span>${escapeHtml(label)}</span></a>`;
const action = (key, icon, label, cls = '') => `<button type="button" class="ref-link-btn ${cls}" data-act="${key}">${ico(icon, 'w-4 h-4')}<span>${escapeHtml(label)}</span></button>`;
const section = (title, body) => body ? `<div class="ref-sec"><div class="ref-sec-title">${title}</div>${body}</div>` : '';
const head = ({ pic, title, sub, chips = '' }) => `<div class="ref-head-main">${pic}<div class="min-w-0"><div class="ref-title">${escapeHtml(title)}</div>${sub ? `<div class="ref-sub">${sub}</div>` : ''}${chips ? `<div class="ref-chips">${chips}</div>` : ''}</div></div>`;
const chip = (text, tone = '') => `<span class="ref-chip ${tone}">${text}</span>`;
const tile = (icon, tone = 'amber') => `<span class="ref-tile ref-tile-${tone}">${ico(icon, 'w-5 h-5')}</span>`;
const passRowFor = p => {
  const t = PASS_TYPES[p.type];
  const sub = p.status === 'active' ? `Out now · ${mins(passElapsed(p))} of ${mins(passLimit(p))}` : p.status === 'ended' ? `${clock(p.startAt)}–${clock(p.endAt)}` : p.status === 'pending' ? 'Waiting for approval' : p.status;
  return refRow('pass', p.id, t?.[0] || 'ticket', `${t ? t[1] + ' → ' : '→ '}${passDest(p)}`, sub, p.status === 'active' ? chip('Out', p.status === 'active' && passElapsed(p) > passLimit(p) ? 'is-red' : 'is-green') : '');
};

// ── Cards ──────────────────────────────────────────────────────────
const CARDS = {
  async student(ctx, uid) {
    const s = await get(ctx, 'students', uid);
    if (!s) return { title: 'Student', html: `<p class="ref-empty">This student isn’t in this school anymore.</p>` };
    const name = displayNameOf(s), staff = ctx.isRealTeacher;
    const [ps, courses, passes, health, late, visits, devices, books, lunch, secInc, threats] = await Promise.all([
      periods(ctx),
      Promise.all((s.enrolledCourseIds || []).map(id => get(ctx, 'courses', id))).then(a => a.filter(Boolean)),
      staff ? list(query(tcol(ctx, 'passes'), where('studentUid', '==', uid), where('date', '==', today()))) : [],
      ctx.can('health') ? get(ctx, 'health', uid) : null,
      ctx.can('records') ? list(query(tcol(ctx, 'frontOffice'), where('studentUid', '==', uid), where('date', '==', today()))) : [],
      ctx.can('health') ? list(query(tcol(ctx, 'clinicVisits'), where('studentUid', '==', uid), where('date', '==', today()))) : [],
      staff ? list(query(tcol(ctx, 'devices'), where('assignedUid', '==', uid))) : [],
      staff ? list(query(tcol(ctx, 'checkouts'), where('studentUid', '==', uid))) : [],
      staff ? get(ctx, 'lunchAccounts', uid) : null,
      ctx.can('security') ? list(query(tcol(ctx, 'securityLog'), where('studentUids', 'array-contains', uid))) : [],
      ctx.can('security') || ctx.can('services') ? list(query(tcol(ctx, 'threatAssessments'), where('studentUid', '==', uid))) : [],
    ]);
    const order = c => { const i = ps.findIndex(p => p.id === c.periodId); return i < 0 ? 99 : i; };
    courses.sort((a, b) => order(a) - order(b));
    const out = passes.find(p => p.status === 'active'), nowC = courses.find(c => isNow(periodOf(ps, c.periodId)));
    const inClinic = visits.find(v => v.status !== 'done' && !v.timeOut);
    const lifeThreat = (health?.allergies || []).filter(a => /life|severe/i.test(a.severity || ''));
    const chips = [s.studentNumber && chip(`ID ${escapeHtml(s.studentNumber)}`), s.gradeLevel && chip(`Grade ${escapeHtml(String(s.gradeLevel))}`), s.iep && chip('IEP', 'is-blue'), s.plan504 && chip('504', 'is-blue'), s.ell && chip('ELL', 'is-blue'), lifeThreat.length && chip(`${ico('triangle-alert', 'w-3 h-3')} ${escapeHtml(lifeThreat.map(a => a.name).join(', '))}`, 'is-red')].filter(Boolean).join('');
    // Where they are right now.
    const now = inClinic ? fact('heart-pulse', 'In the health office', `Checked in ${escapeHtml(hm12(inClinic.checkIn))}${inClinic.reason ? ' · ' + escapeHtml(inClinic.reason) : ''}`)
      : out ? passRowFor(out)
      : nowC ? refRow('course', nowC.id, 'map-pin', `In ${nowC.title || 'class'}`, [periodOf(ps, nowC.periodId)?.name, nowC.room && 'Room ' + nowC.room, nowC.ownerName].filter(Boolean).join(' · '))
      : fact('clock', 'Not in a class period right now');
    const todayRows = [
      ...late.map(r => fact('alarm-clock', `Signed in late at ${escapeHtml(hm12(r.time))}`, escapeHtml([r.reason, r.excused === 'Yes' ? 'excused' : 'unexcused', r.createdByName && 'by ' + r.createdByName].filter(Boolean).join(' · ')))),
      ...visits.filter(v => v !== inClinic).map(v => fact('stethoscope', `Health office ${escapeHtml(hm12(v.checkIn))}${v.timeOut ? '–' + escapeHtml(hm12(v.timeOut)) : ''}`, escapeHtml([v.reason, v.disposition].filter(Boolean).join(' · ')))),
      ...passes.filter(p => p !== out).sort((a, b) => ms(b.createdAt) - ms(a.createdAt)).map(passRowFor),
    ].join('');
    const classRows = courses.map(c => refRow('course', c.id, 'book-open', c.title || 'Class', [periodOf(ps, c.periodId)?.name, c.room && 'Rm ' + c.room, c.ownerName].filter(Boolean).join(' · '), c === nowC ? chip('Now', 'is-amber') : '')).join('');
    const teacherRows = [...new Map(courses.filter(c => c.ownerUid).map(c => [c.ownerUid, c])).values()].map(c => refRow('staff', c.ownerUid, 'user-round', c.ownerName || 'Teacher', c.title || '')).join('');
    const stuff = [
      ...devices.map(d => fact('laptop', escapeHtml(`${d.model || d.type || 'Device'} · ${d.code || d.number || ''}`), escapeHtml(d.status || 'Assigned'))),
      ...books.filter(b => !b.returnedAt && !b.inAt).map(b => fact('library', escapeHtml(b.itemName || 'Library item'), `Due ${escapeHtml(b.due || '')}${b.due && b.due < today() ? ' · <span class="text-[#f08a8a]">overdue</span>' : ''}`)),
      lunch && fact('utensils', `Lunch balance <span class="${lunch.balance < 0 ? 'text-[#f08a8a]' : 'text-white'}">$${(Number(lunch.balance) || 0).toFixed(2)}</span>`, escapeHtml(s.lunch ? `${s.lunch} meals` : '')),
    ].filter(Boolean).join('');
    const contacts = staff ? (s.contacts || []).slice(0, 3).map(c => `<a class="ref-row" href="tel:${escapeHtml((c.phone || '').replace(/[^\d+]/g, ''))}"><span class="ref-row-ico">${ico('phone', 'w-4 h-4')}</span><span class="min-w-0 flex-1"><span class="ref-row-label">${escapeHtml(c.name || 'Contact')}</span><span class="ref-row-sub">${escapeHtml([c.relation, c.phone].filter(Boolean).join(' · '))}</span></span></a>`).join('') : '';
    const R = `/${ctx.slug}/record/${uid}`;
    const pages = [link(R, 'house', 'Student record'), link(`${R}/schedule`, 'calendar-range', 'Schedule'), link(`${R}/attendance`, 'calendar-check', 'Attendance'), link(`${R}/grades`, 'book-open-check', 'Grades'),
      link(`${R}/discipline`, 'shield', 'Discipline'), link(`${R}/info`, 'id-card', 'Student info'), link(`${R}/busing`, 'bus', 'Busing'), link(`${R}/health`, 'heart-pulse', 'Health'),
      ctx.can('services') && link(`${R}/services`, 'heart-handshake', 'Services'), ctx.isAdmin && link(`${R}/family`, 'users', 'Family & contacts')].filter(Boolean).join('');
    return {
      title: name,
      head: head({ pic: avatar(name, s.photoURL, 'w-11 h-11', 'text-sm'), title: name, sub: escapeHtml([s.homeroom && 'Homeroom ' + s.homeroom, s.counselor && 'Counselor ' + s.counselor].filter(Boolean).join(' · ')), chips }),
      html: (staff ? section('Right now', now) : '') + section('Today', todayRows) + section('Classes', classRows) + section('Teachers', teacherRows) + section('Devices, library & lunch', stuff)
        + section('Security', [...threats.filter(x => x.status !== 'Closed').map(x => fact('file-warning', `Threat assessment · ${escapeHtml(x.level || '')} · ${escapeHtml(x.status || '')}`, `Opened ${escapeHtml(x.date || '')}${x.review ? ' · review ' + escapeHtml(x.review) : ''}`)),
          ...secInc.sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`)).slice(0, 4).map(x => fact('shield-alert', `${escapeHtml(x.type || 'Incident')} · ${escapeHtml(x.location || '')}`, `${escapeHtml(x.date || '')} · ${escapeHtml(x.status || '')}${x.caseNumber ? ' · case ' + escapeHtml(x.caseNumber) : ''}`))].join('')
          + ((secInc.length || threats.length) && ctx.can('security') ? `<div class="ref-links mt-2">${link(`/${ctx.slug}/work/security/incidents`, 'shield-alert', 'Security incidents')}${link(`/${ctx.slug}/work/security/threats`, 'file-warning', 'Threat assessments')}</div>` : ''))
        + section('Contacts', contacts)
        + section('Open', `<div class="ref-links">${pages}</div>`)
        + (staff ? section('Do', `<div class="ref-links">${action('msg-family', 'mail', 'Message family')}${s.studentNumber ? action('copy-id', 'copy', 'Copy student ID') : ''}</div>`) : ''),
      acts: {
        'copy-id': () => copyText(s.studentNumber),
        'msg-family': async () => { const to = await guardianUidsOf(ctx, [uid]); if (!to.length) return toast('No family accounts are linked to this student yet', 'info'); close(); openComposeModal(ctx, { to, subject: `About ${name}` }); },
      },
    };
  },

  async pass(ctx, id) {
    const p = await get(ctx, 'passes', id);
    if (!p) return { title: 'Pass', html: `<p class="ref-empty">This pass was removed.</p>` };
    const t = PASS_TYPES[p.type], dest = passDest(p), over = p.status === 'active' && passElapsed(p) > passLimit(p);
    const status = { active: over ? chip('Overdue', 'is-red') : chip('Out now', 'is-green'), pending: chip('Waiting for approval', 'is-amber'), ended: chip('Back'), scheduled: chip('Scheduled', 'is-blue'), denied: chip('Denied', 'is-red'), cancelled: chip('Cancelled') }[p.status] || chip(escapeHtml(p.status || ''));
    const timing = p.status === 'active' ? `${mins(passElapsed(p))} of ${mins(passLimit(p))}` : p.status === 'ended' ? `${mins(passElapsed(p))} total` : '';
    const details = [
      fact('clock', p.startAt ? `Left ${escapeHtml(clock(p.startAt))}${p.endAt ? ` · back ${escapeHtml(clock(p.endAt))}` : ''}` : `Asked ${escapeHtml(clock(p.createdAt))}`, escapeHtml(timing)),
      p.note && fact('message-square', `“${escapeHtml(p.note)}”`),
      p.lateReason && p.type === 'late' && !(p.note || '').startsWith(p.lateReason) && fact('alarm-clock', escapeHtml(p.lateReason), p.recordTardy ? 'Tardy recorded on arrival' : ''),
      ...(p.checkins || []).map(c => fact('eye', `Seen ${escapeHtml(c.where || '')} at ${escapeHtml(clock(c.at))}`, escapeHtml(c.byName ? 'by ' + c.byName : ''))),
      ...(p.comments || []).map(c => fact('message-circle', escapeHtml(c.text || ''), escapeHtml([c.byName, clock(c.at)].filter(Boolean).join(' · ')))),
    ].filter(Boolean).join('');
    const people = [
      refRow('student', p.studentUid, 'user', p.studentName || 'Student', 'Student'),
      p.fromCourseId ? refRow('course', p.fromCourseId, 'log-out', `From ${p.fromTitle || 'class'}`, [p.fromTeacherName, p.fromRoom && 'Rm ' + p.fromRoom].filter(Boolean).join(' · ')) : p.fromTitle ? fact('log-out', `From ${escapeHtml(p.fromTitle)}`) : '',
      p.destCourseId ? refRow('course', p.destCourseId, 'log-in', `To ${p.destCourseTitle || dest}`, [p.destTeacherName, p.destRoom && 'Rm ' + p.destRoom].filter(Boolean).join(' · ')) : '',
      p.fromTeacherUid && refRow('staff', p.fromTeacherUid, 'user-round', p.fromTeacherName || 'Teacher', 'Sending teacher'),
      p.destTeacherUid && p.destTeacherUid !== p.fromTeacherUid && refRow('staff', p.destTeacherUid, 'user-round', p.destTeacherName || 'Teacher', 'Receiving teacher'),
      p.approvedBy && p.approvedBy !== p.fromTeacherUid && p.approvedBy !== p.studentUid && refRow('staff', p.approvedBy, 'badge-check', p.approvedByName || 'Staff', 'Approved by'),
      p.createdBy && ![p.approvedBy, p.fromTeacherUid, p.studentUid].includes(p.createdBy) && p.createdByRole === 'staff' && refRow('staff', p.createdBy, 'pen-line', p.createdByName || 'Staff', 'Written by'),
    ].filter(Boolean).join('');
    const staff = ctx.isRealTeacher;
    return {
      title: `${p.studentName || 'Student'} → ${dest}`,
      head: head({ pic: tile(t?.[0] || 'ticket', over ? 'red' : 'teal'), title: `${p.studentName || 'Student'} → ${dest}`, sub: escapeHtml([t?.[1] || 'Hall pass', p.date].filter(Boolean).join(' · ')), chips: status }),
      html: section('Details', details) + section('Connected', people)
        + (staff ? section('Open', `<div class="ref-links">${link(`/${ctx.slug}/pass/hall`, 'footprints', 'Hallway')}${link(`/${ctx.slug}/pass/history`, 'history', 'Pass history')}${link(`/${ctx.slug}/record/${p.studentUid}`, 'house', 'Student record')}</div>`) : '')
        + (staff && p.status === 'active' ? section('Do', `<div class="ref-links">${action('end', 'square', 'End pass')}</div>`) : ''),
      acts: {
        end: async () => { try { await updateDoc(tdoc(ctx, 'passes', id), { status: 'ended', endAt: serverTimestamp(), endedBy: ctx.me.uid, updatedAt: serverTimestamp() }); toast('Pass ended'); refresh(); } catch (ex) { toast(friendlyError(ex), 'error'); } },
      },
    };
  },

  async course(ctx, id) {
    const [c, ps] = await Promise.all([get(ctx, 'courses', id), periods(ctx)]);
    if (!c) return { title: 'Class', html: `<p class="ref-empty">This class was removed.</p>` };
    const staff = ctx.isRealTeacher, mine = c.ownerUid === ctx.me.uid || ctx.isAdmin;
    const [roster, out] = await Promise.all([
      staff ? list(collection(db, 'tenants', ctx.slug, 'courses', id, 'enrollments')) : [],
      staff ? list(query(tcol(ctx, 'passes'), where('date', '==', today()), where('fromCourseId', '==', id))).then(a => a.filter(p => p.status === 'active')) : [],
    ]);
    const per = periodOf(ps, c.periodId);
    const info = [
      per && fact('clock', escapeHtml(per.name), `${escapeHtml(hm12(per.start))}–${escapeHtml(hm12(per.end))}${isNow(per) ? ' · <span class="text-[#fcd34d]">happening now</span>' : ''}`),
      c.room && fact('door-open', `Room ${escapeHtml(c.room)}`),
      staff && fact('users', `${roster.length} student${roster.length === 1 ? '' : 's'}`),
    ].filter(Boolean).join('');
    const C = `/${ctx.slug}/course/${id}`;
    return {
      title: c.title || 'Class',
      head: head({ pic: tile('book-open', 'violet'), title: c.title || 'Class', sub: escapeHtml([per?.name, c.subject].filter(Boolean).join(' · ')) }),
      html: section('Class', info)
        + section('Teacher', refRow('staff', c.ownerUid, 'user-round', c.ownerName || 'Teacher', 'Teacher of record'))
        + section('Out of class right now', out.map(passRowFor).join(''))
        + (staff && roster.length ? section(`Roster`, `<div class="ref-scroll">${roster.sort((a, b) => (a.studentName || '').localeCompare(b.studentName || '')).map(r => refRow('student', r.studentId || r.id, 'user', r.studentName || 'Student')).join('')}</div>`) : '')
        + (mine ? section('Open', `<div class="ref-links">${link(C, 'house', 'Class home')}${link(`${C}/attendance`, 'calendar-check', 'Attendance')}${link(`${C}/grades`, 'book-open-check', 'Grades')}${link(`${C}/people`, 'users', 'People')}${link(`${C}/modules`, 'layers', 'Modules')}</div>`) : ''),
    };
  },

  async staff(ctx, uid) {
    const [u, courses, ps] = await Promise.all([get(ctx, 'users', uid), list(query(tcol(ctx, 'courses'), where('ownerUid', '==', uid))), periods(ctx)]);
    const name = u ? displayNameOf(u) : 'Staff member';
    const order = c => { const i = ps.findIndex(p => p.id === c.periodId); return i < 0 ? 99 : i; };
    const nowC = courses.find(c => isNow(periodOf(ps, c.periodId)));
    const info = [
      u?.title && fact('briefcase', escapeHtml(u.title)),
      u?.username && fact('at-sign', escapeHtml(u.username)),
      nowC ? refRow('course', nowC.id, 'map-pin', `Teaching ${nowC.title || 'a class'} now`, [periodOf(ps, nowC.periodId)?.name, nowC.room && 'Room ' + nowC.room].filter(Boolean).join(' · ')) : '',
    ].filter(Boolean).join('');
    const classes = courses.sort((a, b) => order(a) - order(b)).map(c => refRow('course', c.id, 'book-open', c.title || 'Class', [periodOf(ps, c.periodId)?.name, c.room && 'Rm ' + c.room].filter(Boolean).join(' · '), c === nowC ? chip('Now', 'is-amber') : '')).join('');
    const me = uid === ctx.me.uid;
    return {
      title: name,
      head: head({ pic: avatar(name, u?.photoURL, 'w-11 h-11', 'text-sm'), title: name, sub: escapeHtml(u ? (u.role === 'admin' ? 'Administrator' : u.title || 'Staff') : '') }),
      html: section('About', info) + section('Classes', classes)
        + (!me && ctx.isRealTeacher ? section('Do', `<div class="ref-links">${action('msg', 'mail', 'Send a message')}</div>`) : '')
        + (ctx.isAdmin ? section('Open', `<div class="ref-links">${link(`/${ctx.slug}/admin/teachers`, 'users', 'Teachers & staff')}</div>`) : ''),
      acts: { msg: () => { close(); openComposeModal(ctx, { to: [uid] }); } },
    };
  },
};

// ── The card itself ────────────────────────────────────────────────
let pop = null, stack = [], acts = {}, anchor = null;
function close() { pop?.remove(); pop = null; stack = []; document.removeEventListener('keydown', onKey, true); }
function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); stack.length > 1 ? back() : close(); } }
function back() { stack.pop(); show(); }
function refresh() { show(); }
function place() {
  if (!pop) return;
  if (innerWidth < 640) { pop.classList.add('is-sheet'); Object.assign(pop.style, { left: '', top: '' }); return; }
  pop.classList.remove('is-sheet');
  const w = pop.offsetWidth, h = pop.offsetHeight, m = 12;
  let x = anchor.x + 8, y = anchor.y + 8;
  if (x + w > innerWidth - m) x = Math.max(m, anchor.x - w - 8);
  if (y + h > innerHeight - m) y = Math.max(m, innerHeight - h - m);
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
}
async function show() {
  const ctx = E.currentCtx?.(); const top = stack[stack.length - 1];
  if (!ctx || !top) return close();
  if (!pop) {
    pop = document.createElement('div'); pop.className = 'ref-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'false'); pop.tabIndex = -1;
    document.body.appendChild(pop); document.addEventListener('keydown', onKey, true);
    pop.addEventListener('click', onPopClick);
  }
  const [kind, id] = top;
  pop.innerHTML = `<div class="ref-bar">${stack.length > 1 ? `<button type="button" class="btn-icon" data-back aria-label="Back">${ico('arrow-left', 'w-4 h-4')}</button>` : ''}<div class="ref-crumbs">${stack.length > 1 ? escapeHtml(stack[stack.length - 2][2] || '') : ''}</div><button type="button" class="btn-icon" data-x aria-label="Close">${ico('x', 'w-4 h-4')}</button></div><div class="ref-loading">${ico('loader-circle', 'w-5 h-5 animate-spin')}</div>`;
  refreshIcons(); place();
  let card;
  try { card = await CARDS[kind](ctx, id); } catch (e) { console.warn(e); card = { title: '', html: `<p class="ref-empty">${escapeHtml(friendlyError(e))}</p>` }; }
  if (!pop || stack[stack.length - 1] !== top) return;
  top[2] = card.title; acts = card.acts || {};
  pop.querySelector('.ref-loading').outerHTML = `${card.head ? `<div class="ref-head">${card.head}</div>` : ''}<div class="ref-body">${card.html || ''}</div>`;
  refreshIcons(); place(); pop.focus({ preventScroll: true });
}
function onPopClick(e) {
  if (e.target.closest('[data-x]')) return close();
  if (e.target.closest('[data-back]')) return back();
  const go = e.target.closest('[data-go]');
  if (go) { const [k, ...rest] = go.dataset.go.split(':'); stack.push([k, rest.join(':'), '']); return show(); }
  const a = e.target.closest('[data-act]');
  if (a && acts[a.dataset.act]) return acts[a.dataset.act]();
  if (e.target.closest('a[data-nav]') && !(e.metaKey || e.ctrlKey || e.shiftKey)) setTimeout(close, 0);
}
export function openRef(kind, id, at) {
  if (!CARDS[kind] || !id) return;
  anchor = at || { x: innerWidth / 2 - 180, y: 120 };
  stack = [[kind, id, '']];
  if (pop) pop.innerHTML = '';
  show();
}
export function closeRef() { close(); }
export function refOpen() { return !!pop; }
export function refContains(el) { return !!pop && pop.contains(el); }
