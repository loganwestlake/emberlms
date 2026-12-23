// Ember demo controls: switch between every role in one click and run guided training tours.
// Runs on top of the real app (same code as the live site) with the in-browser demo database.
const PW = 'demo1234';
const M = 'maplewood';
export const ROLES = [
  { key: 'teacher', label: 'Teachers & subs', name: 'Maya Alvarez', role: 'English teacher', icon: 'presentation', email: 'maya.alvarez@maplewood.emberlms.local', home: `/${M}` },
  { key: 'admin', label: 'Administrators', name: 'Dana Brooks', role: 'Principal', icon: 'shield-check', email: 'dana.brooks@maplewood.emberlms.local', home: `/${M}/admin` },
  { key: 'counselor', label: 'Counselors & SPED', name: 'Carla Mendez', role: 'School counselor', icon: 'heart-handshake', email: 'carla.mendez@maplewood.emberlms.local', home: `/${M}/work/counseling` },
  { key: 'nurse', label: 'Nurses', name: 'Nina Patel', role: 'School nurse', icon: 'briefcase-medical', email: 'nina.patel@maplewood.emberlms.local', home: `/${M}/work/clinic` },
  { key: 'office', label: 'Front office', name: 'Owen Reyes', role: 'Front office manager', icon: 'building-2', email: 'owen.reyes@maplewood.emberlms.local', home: `/${M}/work/office` },
  { key: 'security', label: 'Security & SRO', name: 'Ray Mitchell', role: 'School resource officer', icon: 'shield', email: 'ray.mitchell@maplewood.emberlms.local', home: `/${M}/work/security` },
  { key: 'food', label: 'Food service', name: 'Fran Lopez', role: 'Cafeteria manager', icon: 'utensils', email: 'fran.lopez@maplewood.emberlms.local', home: `/${M}/work/food` },
  { key: 'transport', label: 'Transportation', name: 'Tess Moore', role: 'Transportation coordinator', icon: 'bus', email: 'tess.moore@maplewood.emberlms.local', home: `/${M}/work/transport` },
  { key: 'library', label: 'Library & devices', name: 'Leo Grant', role: 'Media specialist', icon: 'library', email: 'leo.grant@maplewood.emberlms.local', home: `/${M}/work/library` },
  { key: 'athletics', label: 'Athletics', name: 'Chris Ford', role: 'Athletic director', icon: 'trophy', email: 'chris.ford@maplewood.emberlms.local', home: `/${M}/work/athletics` },
  { key: 'it', label: 'IT & data', name: 'Ivy Tran', role: 'IT specialist', icon: 'server-cog', email: 'ivy.tran@maplewood.emberlms.local', home: `/${M}/work/it` },
  { key: 'student', label: 'Students', name: 'Ava Johnson', role: 'Grade 9 student', icon: 'graduation-cap', email: 'ava.johnson@maplewood.emberlms.local', home: `/${M}` },
  { key: 'family', label: 'Families', name: 'Karen Johnson', role: 'Ava’s mother', icon: 'users', email: 'karen.johnson@maplewood.emberlms.local', home: `/${M}/record/stu_ava` },
  { key: 'district', label: 'District', name: 'Jordan Ellis', role: 'District administrator', icon: 'landmark', email: 'demo.district@riverside.demo', home: '/district/riverside', extra: true },
  { key: 'kiosk', label: 'Classroom kiosk', name: 'Room 101', role: 'Hall-pass kiosk', icon: 'tablet-smartphone', email: 'kroom101@kiosk.emberlms.local', home: '/kiosk', extra: true },
];

// Guided tours. Each step can open a page (go), point at an element (el), and wait for the trainee to do
// something (wait: element appears · gone: element disappears · text: words appear on the page).
const TOURS = {
  teacher: [
    { go: `/${M}`, el: 'nav.gnav', title: 'Your side menu', text: 'Staff Hub, Dashboard, Courses, Ember Pass, Calendar, Inbox and Alerts. Everything a teacher needs is one click away.' },
    { el: '#main', title: 'Your Period 1–7 classes', text: 'Every teacher automatically has a section for each period. Rename them (for example “English 9”) and counselors schedule students into them.' },
    { go: `/${M}/course/alvarez_p1/attendance`, el: '#rc-main', title: 'Take attendance', text: 'Mark each student Present, Tardy, Absent or Excused, then save. The office sees it instantly and families get notified of absences.' },
    { go: `/${M}/course/alvarez_p1/grades`, el: '#main', title: 'Gradebook', text: 'Essay scores and quiz results for Period 1. Cells marked “Needs grading” are waiting for you; quizzes grade themselves.' },
    { go: `/${M}/pass`, el: '[data-approve]', title: 'Approve a hall pass', text: 'A student is asking to go to the library. Click Approve to start their pass.', gone: '[data-approve]', task: 'Click Approve' },
    { el: '#pf-new', title: 'Send a pass yourself', text: 'Send a student somewhere, write a late pass, or request a student from another class.' },
    { go: `/${M}/staff`, el: '#main', title: 'Staff Hub', text: 'Discipline referrals, parent contact logs, call-outs, sub requests and maintenance tickets all start here.' },
  ],
  admin: [
    { go: `/${M}/admin`, el: '#main', title: 'Today', text: 'Attendance taken, absences, open discipline and staff requests, with a list of what needs attention.' },
    { go: `/${M}/office/discipline`, el: '#main', title: 'Discipline & safety', text: 'Mr. Okafor sent a new referral this morning. Open it to decide consequences; the family sees a detailed report once you review it.' },
    { go: `/${M}/admin/teachers`, el: '[data-caps]', title: 'Staff access', text: 'The key icon sets each person’s access and their dashboard. Create accounts with “Create account” (no join code needed).' },
    { go: `/${M}/office/schedule`, el: '#main', title: 'Master schedule', text: 'Every section by period, room and teacher, with conflicts checked automatically.' },
    { go: `/${M}/announcements`, el: '#new-ann-btn', title: 'School announcements', text: 'Your posts carry an “Administration” badge. Teachers can post too, but only edit their own.' },
  ],
  counselor: [
    { go: `/${M}/work/counseling/schedule`, el: '.sched-side', title: 'Students who need classes', text: 'Students with no schedule or missing periods are listed here, most urgent first.' },
    { el: '.sched-item', title: 'Open a student', text: 'Click a student to open their 7-period schedule.', wait: '.sched-row', task: 'Click a student' },
    { el: '.sched-row.is-open, .sched-row, #sc-main', title: 'Place them in a class', text: 'Pick any teacher’s section for an open period. Seat counts update live.' },
    { el: '[data-sc-other], .sched-row, #sc-main', title: 'Shortened day, dual enrollment, OJT', text: '“Not in class…” marks early release, late start, college classes, on-the-job training and more. It shows on the student’s schedule.' },
    { go: `/${M}/work/counseling/sessions`, el: '#cs-body', title: 'Confidential session log', text: 'Check-in and check-out times, session type, notes and follow-up dates. Only counseling and SPED staff can see it.' },
  ],
  nurse: [
    { go: `/${M}/work/clinic`, el: '#cv-now', title: 'In the office now', text: 'Students currently in the health office, with how long they’ve waited.' },
    { el: '#cl-signin', title: 'Sign in a student', text: 'Pick the student, who sent them and why. The check-in time is recorded automatically.' },
    { el: '[data-cv-seen], [data-cv-out], #cv-now', title: 'Seen → Time out', text: '“Seen now” stamps the in-office time. “Time out” records treatment and disposition (RETURN CLASS, SENT HOME…). Families are notified when a student goes home.' },
    { el: '.visit-table, #cv-list', title: 'Visit log', text: 'School year, date, check in, in office, time out, examined by, referred by, reason, treatment and disposition. Export to CSV anytime.' },
    { go: `/${M}/work/clinic/ihp`, el: '#cl-body', title: 'IHP forms', text: 'Individual health plans with emergency steps. Review dates within 30 days are flagged.' },
    { go: `/${M}/work/clinic/meds`, el: '[data-md-give], #cl-body', title: 'Medications', text: '“Give dose” logs it and counts down what’s left. Low stock and expiring medicine are flagged.' },
  ],
  office: [
    { go: `/${M}/work/office/find`, el: '#fs-q', title: 'Find a student', text: 'Type “Ava” to see where she is right now, her schedule, contacts and who can pick her up.', text2: 'Right now', task: 'Search for Ava' },
    { go: `/${M}/work/office/late`, el: '#lt-form', title: 'Late sign-in', text: 'Sign a late student in: the tardy is recorded in their current class and a late pass goes to the teacher.' },
    { go: `/${M}/work/office/pickups`, el: '[data-release="stu_ava"]', title: 'Early dismissal', text: 'Only people on the student’s pickup list can sign them out, after an ID check. Do-not-release names are blocked.' },
  ],
  security: [
    { go: `/${M}/work/security`, el: '#sec-status', title: 'Building status', text: 'Call a hold, secure, lockdown, evacuation or shelter. Everyone signed in gets a banner and hall passes pause until you give the all clear. Try it as a drill.' },
    { el: '#sn-kpi', title: 'Right now', text: 'Students out of class, overdue passes, visitors inside, students found without a pass, and open incidents, all live.' },
    { go: `/${M}/work/security/visitors`, el: '#vs-form', title: 'Sign in a visitor', text: 'Type “Travis Keller” in Visitor name: he’s on the no-entry list, so you get a warning before he can be signed in.', text2: 'is on the no-entry list', task: 'Type Travis Keller' },
    { go: `/${M}/work/security/incidents`, el: '[data-lb="add"]', title: 'Incidents', text: 'Fights, threats, trespass, vapes and more, with every student involved, actions taken and the case number.' },
    { go: `/${M}/work/security/drills`, el: '#dr-sum', title: 'Drills', text: 'Fire and lockdown drills are expected every month. Missing ones turn red.' },
    { go: `/${M}/work/security/patrol`, el: '[data-patrol]', title: 'Patrol log', text: 'Tap an area when it checks out. Each tap is time-stamped.' },
    { go: `/${M}/work/security/threats`, el: '#sec-body', title: 'Threat assessment', text: 'Confidential cases shared with administrators and counselors, with a review date so nothing slips.' },
  ],
  food: [
    { go: `/${M}/work/food`, el: '#fd-q', title: 'Serve a meal', text: 'Search a student by name or ID and tap Serve. The price follows their meal status (paid, reduced or free).' },
    { el: '[data-serve], #fd-body', title: 'Balances and deposits', text: 'Each card shows the balance. Take deposits here; negative balances are flagged.' },
    { go: `/${M}/work/food/inventory`, el: '#fd-body', title: 'Kitchen inventory', text: 'Numbered items with counts and low-stock warnings. Every change is logged.' },
  ],
  transport: [
    { go: `/${M}/work/transport`, el: '#main', title: 'Buses & riders', text: 'Every bus with its routes and how many students ride in the morning and afternoon.' },
    { go: `/${M}/work/transport/log`, el: '#tr-body', title: 'Bus log', text: 'Late buses, breakdowns, substitute drivers, inspections and incidents, each with a time.' },
    { go: `/${M}/work/transport/inventory`, el: '#tr-body', title: 'Garage inventory', text: 'Tires, first-aid kits, radios and parts with counts and low-stock alerts.' },
  ],
  library: [
    { go: `/${M}/work/library`, el: '#lb-out', title: 'Check out', text: 'Type an item number (try LIB-0003) and a student, then check it out. Due dates are tracked.' },
    { el: '#lb-body, #main', title: 'Overdue items', text: 'Overdue checkouts are highlighted in red. Check items back in with one click.' },
    { go: `/${M}/work/library/inventory`, el: '#lb-body', title: 'Books & devices', text: 'Class sets, calculators and headphones, each with a number and a count.' },
  ],
  athletics: [
    { go: `/${M}/work/athletics`, el: '#at-body', title: 'Rosters & eligibility', text: 'Each athlete’s sport, physical date, parent consent and academic eligibility. Expired physicals are flagged.' },
    { go: `/${M}/work/athletics/events`, el: '#at-body', title: 'Games & practices', text: 'The season calendar with opponents, locations and results.' },
    { go: `/${M}/work/athletics/inventory`, el: '#at-body', title: 'Equipment', text: 'Balls, uniforms and gear with counts and who has them.' },
  ],
  it: [
    { go: `/${M}/work/it`, el: '[data-areas], #it-body', title: 'Permissions', text: 'Turn each person’s access on or off and choose their dashboard. Every change is logged.' },
    { go: `/${M}/work/it/devices`, el: '#dv-add', title: 'Register a device', text: 'Chromebooks, laptops, smart boards… each gets an asset tag.' },
    { el: '[data-dv-assign], #dv-list', title: 'Assign it', text: 'Assign a device to a student or staff member (the code becomes their ID + a number, like 2030-0001-1) or a smart board to a room.' },
  ],
  student: [
    { go: `/${M}`, el: '#main', title: 'Your dashboard', text: 'Your classes, what’s due and announcements.' },
    { go: `/${M}/pass`, el: '[data-dest="restroom"]', title: 'Ask for a hall pass', text: 'Click Restroom, then Request pass. Your teacher approves it and a timer starts.', wait: '.pass-wait, .pass-card', task: 'Request a pass' },
    { go: `/${M}/record/me/info`, el: '[data-student-id]', title: 'Your student ID', text: 'You type this ID on your classroom kiosk. Your school devices are listed here too.' },
    { go: `/${M}/record/me/schedule`, el: '#rec', title: 'Your schedule', text: 'Every period with its teacher and room.' },
  ],
  family: [
    { go: `/${M}/record/stu_ava`, el: '#main', title: 'Family Access', text: 'Everything about Ava in one place: grades, attendance, schedule, busing, discipline and health.' },
    { go: `/${M}/record/stu_ava/grades`, el: '#rec', title: 'Grades', text: 'Every assignment and score, class by class.' },
    { go: `/${M}/record/stu_ava/discipline`, el: '.disc-report, #rec', title: 'Discipline report', text: 'A detailed report of what happened, what the teacher tried first and what the school decided. Print it if you need to.' },
    { go: `/${M}/record/stu_ava/busing`, el: '#rec', title: 'Busing', text: 'Bus number, stop and pickup times.' },
  ],
  district: [
    { go: '/district/riverside', el: '#main', title: 'District dashboard', text: 'Attendance, students and safety across every school in Riverside County.' },
    { go: '/district/riverside/people', el: '[data-cat]', title: 'People', text: 'Create accounts for any school by category, and edit or remove anyone.' },
    { go: '/district/riverside/passes', el: '#main', title: 'Ember Pass policy', text: 'District-wide hall-pass rules. Turn on “Enforce” to stop schools from changing a rule.' },
  ],
  kiosk: [
    { go: '/kiosk', el: '.kiosk, #k-grid, .kiosk-card', title: 'Classroom kiosk', text: 'Students tap their name and type their student ID on the keypad. Try Ava Johnson: her ID is on her Student Info page.' },
  ],
};

const $ = s => document.querySelector(s);
const ico = (n, c = 'w-4 h-4') => `<i data-lucide="${n}" class="${c}"></i>`;
const icons = () => { try { window.lucide?.createIcons(); } catch (e) {} };
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
const done = () => { try { return JSON.parse(ls('tours-done') || '[]'); } catch { return []; } };
const E = () => globalThis.__ember;
const wait = ms => new Promise(r => setTimeout(r, ms));
async function ready() { for (let i = 0; i < 200 && !E()?.auth; i++) await wait(50); return E(); }
const currentRole = () => { const u = E()?.auth?.currentUser; return u ? ROLES.find(r => r.email.toLowerCase() === (u.email || '').toLowerCase()) : null; };

async function switchTo(key, { go = true } = {}) {
  const em = await ready(), r = ROLES.find(x => x.key === key);
  closeMenus();
  if (currentRole()?.key === key) { if (go) em.navigate(r.home); return; }
  // The kiosk screen signs the kiosk back in whenever nobody is signed in, so hide
  // the kiosk device while switching and put it back afterwards.
  const DEV = 'ember_kiosk_device', dev = localStorage.getItem(DEV);
  if (key !== 'kiosk') localStorage.removeItem(DEV);
  try {
    if (em.auth.currentUser) await em.signOut(em.auth);
    if (key === 'kiosk') { em.navigate('/kiosk'); return drawBar(); }
    await em.signInWithEmailAndPassword(em.auth, r.email, PW);
    if (go || location.pathname.includes('/kiosk')) em.navigate(r.home);
  } finally { if (dev) setTimeout(() => localStorage.setItem(DEV, dev), 400); }
  drawBar();
}

// ── The demo bar ─────────────────────────────────────────────────────
function drawBar() {
  let bar = $('#demo-bar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'demo-bar'; document.body.appendChild(bar); }
  const r = currentRole();
  bar.innerHTML = `<span class="demo-tag">${ico('flask-conical', 'w-3.5 h-3.5')} Demo</span>
    <button class="demo-btn demo-who" data-demo="roles" aria-haspopup="dialog">${r ? `${ico(r.icon)} <span><span class="demo-sub">Viewing as</span> ${r.label}</span>` : `${ico('users')} <span>Choose a role</span>`} ${ico('chevron-up', 'w-3.5 h-3.5 opacity-60')}</button>
    <button class="demo-btn" data-demo="train">${ico('graduation-cap')} <span class="demo-hide">Training</span><span class="demo-count">${done().length}/${Object.keys(TOURS).length}</span></button>
    <button class="demo-btn demo-icon" data-demo="reset" title="Reset the demo" aria-label="Reset the demo">${ico('rotate-ccw')}</button>
    <button class="demo-btn demo-end" data-demo="end" title="Leave the demo and go to the Ember LMS site">${ico('log-out')} <span class="demo-hide">End demo</span></button>`;
  icons();
}
function closeMenus() { document.querySelectorAll('.demo-panel').forEach(p => p.remove()); }
function panel(html, cls = '') {
  closeMenus();
  const p = document.createElement('div'); p.className = `demo-panel ${cls}`; p.setAttribute('role', 'dialog'); p.innerHTML = html; document.body.appendChild(p); icons();
  setTimeout(() => document.addEventListener('mousedown', function off(e) { if (!p.contains(e.target) && !e.target.closest('#demo-bar')) { p.remove(); document.removeEventListener('mousedown', off); } }), 0);
  return p;
}
function rolesPanel() {
  const cur = currentRole()?.key;
  const row = r => `<button class="demo-role ${r.key === cur ? 'is-on' : ''}" data-role="${r.key}"><span class="demo-role-ico">${ico(r.icon)}</span><span class="min-w-0"><span class="demo-role-label">${r.label}</span><span class="demo-role-who">${r.name} · ${r.role}</span></span>${r.key === cur ? ico('check', 'w-4 h-4 text-[#F59E0B] ml-auto') : ''}</button>`;
  const p = panel(`<div class="demo-panel-head"><div><div class="demo-panel-title">View Ember as…</div><div class="demo-panel-sub">Maplewood High School · every account is fictional</div></div></div>
    <div class="demo-role-grid">${ROLES.filter(r => !r.extra).map(row).join('')}</div><div class="demo-sep">Also try</div><div class="demo-role-grid">${ROLES.filter(r => r.extra).map(row).join('')}</div>
    <p class="demo-foot">Every demo password is <b>demo1234</b>, so you can also use the real sign-in page.</p>`);
  p.addEventListener('click', e => { const b = e.target.closest('[data-role]'); if (b) switchTo(b.dataset.role); });
}
function trainPanel() {
  const d = done();
  const p = panel(`<div class="demo-panel-head"><div><div class="demo-panel-title">Training</div><div class="demo-panel-sub">Short guided tours, one per role. Each takes about 2 minutes.</div></div><div class="demo-progress"><span style="width:${Math.round(d.length / Object.keys(TOURS).length * 100)}%"></span></div></div>
    <div class="demo-tour-list">${ROLES.filter(r => TOURS[r.key]).map(r => `<button class="demo-tour ${d.includes(r.key) ? 'is-done' : ''}" data-tour="${r.key}"><span class="demo-role-ico">${ico(d.includes(r.key) ? 'circle-check' : r.icon)}</span><span class="min-w-0"><span class="demo-role-label">${r.label}</span><span class="demo-role-who">${TOURS[r.key].length} steps · as ${r.name}</span></span>${ico('play', 'w-4 h-4 ml-auto opacity-60')}</button>`).join('')}</div>`, 'demo-panel-wide');
  p.addEventListener('click', e => { const b = e.target.closest('[data-tour]'); if (b) { closeMenus(); startTour(b.dataset.tour); } });
}

// ── Tour engine ──────────────────────────────────────────────────────
let tour = null;
async function startTour(key) {
  await switchTo(key, { go: false });
  tour = { key, steps: TOURS[key], i: 0 };
  showStep();
}
function endTour(finished) {
  if (finished && tour) { const d = new Set(done()); d.add(tour.key); ls('tours-done', JSON.stringify([...d])); }
  tour = null; document.querySelectorAll('.demo-spot, .demo-tip').forEach(x => x.remove()); drawBar();
  if (finished) toast('Tour complete. Keep exploring, or pick another role from Training.');
}
function toast(msg) { try { E().toast(msg, 'success'); } catch (e) {} }
const findEl = sel => { for (const s of String(sel).split(',')) { const el = document.querySelector(s.trim()); if (el && el.getBoundingClientRect().width) return el; } return null; };
async function showStep() {
  if (!tour) return;
  const st = tour.steps[tour.i], my = tour;
  document.querySelectorAll('.demo-spot, .demo-tip').forEach(x => x.remove());
  if (st.go) { E().navigate(st.go); await wait(250); }
  let el = null; for (let k = 0; k < 40 && tour === my && !(el = findEl(st.el)); k++) await wait(150);
  if (tour !== my) return;
  const spot = document.createElement('div'); spot.className = 'demo-spot'; document.body.appendChild(spot);
  const tip = document.createElement('div'); tip.className = 'demo-tip'; tip.setAttribute('role', 'dialog');
  const needs = st.wait || st.gone || st.text2;
  tip.innerHTML = `<div class="demo-tip-step">Step ${tour.i + 1} of ${tour.steps.length} · ${ROLES.find(r => r.key === tour.key).label}</div><div class="demo-tip-title">${st.title}</div><p class="demo-tip-text">${st.text}</p>
    ${needs ? `<div class="demo-task" data-task>${ico('mouse-pointer-click', 'w-3.5 h-3.5')} ${st.task || 'Try it'}</div>` : ''}
    <div class="demo-tip-actions"><button class="demo-link" data-t="exit">Exit tour</button><span class="flex-1"></span>${tour.i ? `<button class="demo-btn2" data-t="back">Back</button>` : ''}<button class="demo-btn2 demo-primary" data-t="next">${tour.i === tour.steps.length - 1 ? 'Finish' : needs ? 'Skip' : 'Next'}</button></div>`;
  document.body.appendChild(tip); icons();
  tip.addEventListener('click', e => { const a = e.target.closest('[data-t]')?.dataset.t; if (!a) return; if (a === 'exit') return endTour(false); if (a === 'back') { tour.i--; return showStep(); } next(); });
  const place = () => {
    if (!tip.isConnected) return;
    const cur = findEl(st.el) || el;
    if (cur && cur.isConnected) {
      const r = cur.getBoundingClientRect(), pad = 6;
      Object.assign(spot.style, { display: 'block', left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${Math.min(r.height + pad * 2, innerHeight - 20)}px` });
      const tw = tip.offsetWidth, th = tip.offsetHeight, below = r.bottom + 14 + th < innerHeight - 70;
      let top = below ? r.bottom + 14 : r.top - th - 14; if (top < 10) top = Math.max(10, Math.min(innerHeight - th - 80, r.top + 10));
      let left = Math.min(Math.max(12, r.left), innerWidth - tw - 12);
      if (r.width > innerWidth * 0.6 && r.height > innerHeight * 0.5) { top = innerHeight - th - 80; left = innerWidth - tw - 20; }
      Object.assign(tip.style, { top: `${top}px`, left: `${left}px` });
    } else { spot.style.display = 'none'; Object.assign(tip.style, { top: `${innerHeight / 2 - tip.offsetHeight / 2}px`, left: `${innerWidth / 2 - tip.offsetWidth / 2}px` }); }
  };
  if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(place, 350);
  const iv = setInterval(() => {
    if (tour !== my || !tip.isConnected) return clearInterval(iv);
    place();
    const ok = (st.wait && findEl(st.wait)) || (st.gone && !document.querySelector(st.gone)) || (st.text2 && document.body.innerText.includes(st.text2));
    if (needs && ok) { clearInterval(iv); const t = tip.querySelector('[data-task]'); if (t) { t.classList.add('is-done'); t.innerHTML = `${ico('circle-check', 'w-3.5 h-3.5')} Done!`; icons(); } const b = tip.querySelector('[data-t="next"]'); if (b) b.textContent = tour.i === tour.steps.length - 1 ? 'Finish' : 'Next'; setTimeout(() => { if (tour === my && tip.isConnected) next(); }, 1200); }
  }, 300);
  function next() { clearInterval(iv); if (tour.i >= tour.steps.length - 1) return endTour(true); tour.i++; showStep(); }
}

// ── Welcome (first visit) ────────────────────────────────────────────
function welcome() {
  const p = panel(`<div class="demo-welcome"><div class="demo-welcome-badge">${ico('flame', 'w-6 h-6')}</div><h2>Welcome to the Ember demo</h2>
    <p>This is the real Ember app running on a fictional school, Maplewood High, right in your browser. Nothing you do here touches a real school, and you can reset it anytime.</p>
    <div class="demo-welcome-actions"><button class="demo-btn2 demo-primary" data-w="roles">${ico('users')} Choose a role to explore</button><button class="demo-btn2" data-w="train">${ico('graduation-cap')} Start training</button></div>
    <p class="demo-foot">Switch roles anytime from the bar at the bottom of the screen.</p></div>`, 'demo-panel-center');
  p.addEventListener('click', e => { const a = e.target.closest('[data-w]')?.dataset.w; if (!a) return; ls('welcomed', '1'); a === 'roles' ? rolesPanel() : trainPanel(); });
}

document.addEventListener('click', e => {
  const b = e.target.closest('#demo-bar [data-demo]'); if (!b) return;
  const a = b.dataset.demo;
  if (a === 'roles') return document.querySelector('.demo-panel') ? closeMenus() : rolesPanel();
  if (a === 'train') return document.querySelector('.demo-panel') ? closeMenus() : trainPanel();
  if (a === 'end') return endDemo();
  if (a === 'reset') E().confirmDialog({ title: 'Reset the demo?', message: 'Everything you changed goes back to the starting data.', confirmLabel: 'Reset demo', danger: true }).then(ok => { if (ok) window.__fb.reset(); });
});
// Leave the demo: sign the demo account out (the practice data stays for next time) and go to the real site.
async function endDemo() {
  if (document.querySelector(".demo-tip")) endTour(); closeMenus();
  const em = E(); try { localStorage.removeItem('ember_kiosk_device'); if (em?.auth?.currentUser) await em.signOut(em.auth); window.__fb.flush?.(); } catch (e) {}
  location.href = '/emberlms/';
}
(async () => {
  await ready();
  drawBar();
  let last = currentRole()?.key; setInterval(() => { const k = currentRole()?.key; if (k !== last) { last = k; drawBar(); } }, 1000);
  const q = new URLSearchParams(location.search);
  if (TOURS[q.get('tour')]) startTour(q.get('tour'));
  else if (ROLES.some(r => r.key === q.get('role'))) switchTo(q.get('role'));
  else if (!ls('welcomed')) welcome();
})();
