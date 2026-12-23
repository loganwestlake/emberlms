// Workspace: role dashboards for the Health Office (nurse), Counseling & SPED, Front Office & Registrar,
// Food Service, Transportation, Library, Athletics and IT & Data. Every record is timestamped and
// keeps a history of who did what and when.
import {
  doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, collection, query, where, getDocs, onSnapshot, serverTimestamp, arrayUnion, arrayRemove, increment, deleteField
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
const {
  db, $, $$, ico, refreshIcons, escapeHtml, plural, displayNameOf, tsMillis, toDateInput, render, setTitle, iconTile, badge, avatar,
  skeletonRows, emptyState, errorBox, toast, withBusy, confirmDialog, openModal, modalHeader, modalBody, modalFooter, buildUrl, navigate, live, unsubs,
  pageHeader, tenantPage, routeTokenNow, friendlyError, notify, guardianUidsOf, workAreas, ownAreas, WORK_AREAS
, refName, SAFETY_STATES } = globalThis.__ember;
const BUILD = new URL(import.meta.url).search;
const forms = () => import('./staff.js' + BUILD);

// ── Areas ───────────────────────────────────────────────────────────
export const AREAS = {
  clinic: { label: 'Health Office', icon: 'heart-pulse', tone: 'red', who: 'Nurse' },
  counseling: { label: 'Counseling & SPED', icon: 'heart-handshake', tone: 'blue', who: 'Counselor' },
  office: { label: 'Front Office', icon: 'building-2', tone: 'teal', who: 'Registrar' },
  security: { label: 'Security & SRO', icon: 'shield', tone: 'blue', who: 'Security' },
  food: { label: 'Food Service', icon: 'utensils', tone: 'amber', who: 'Food service' },
  transport: { label: 'Transportation', icon: 'bus', tone: 'amber', who: 'Transportation' },
  library: { label: 'Library & Devices', icon: 'library', tone: 'violet', who: 'Library' },
  athletics: { label: 'Athletics', icon: 'trophy', tone: 'green', who: 'Athletics' },
  it: { label: 'IT & Data', icon: 'server-cog', tone: 'violet', who: 'IT' },
};

// ── Helpers ─────────────────────────────────────────────────────────
const today = () => toDateInput(new Date());
const pad = n => String(n).padStart(2, '0');
const nowHM = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const ms = v => v ? (typeof v === 'number' ? v : tsMillis(v)) : 0;
export const schoolYear = (iso = today()) => { const [y, m] = iso.split('-').map(Number); return m >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`; };
const fmtDate = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${m}/${d}/${y}`; };
const fmt12 = hm => { if (!hm) return ''; const [h, m] = hm.split(':').map(Number); return `${pad(((h + 11) % 12) + 1)}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`; };
const fmtStamp = v => { const t = ms(v); return t ? new Date(t).toLocaleString(undefined, { month: 'numeric', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; };
const minsBetween = (a, b) => { if (!a || !b) return ''; const [h1, m1] = a.split(':').map(Number), [h2, m2] = b.split(':').map(Number); const d = (h2 * 60 + m2) - (h1 * 60 + m1); return d >= 0 ? `${d} min` : ''; };
const daysUntil = iso => iso ? Math.round((new Date(iso + 'T12:00') - new Date(today() + 'T12:00')) / 86400000) : null;
const money = n => `$${(Number(n) || 0).toFixed(2)}`;
const col = (ctx, name) => collection(db, 'tenants', ctx.slug, name);
const dref = (ctx, name, id) => doc(db, 'tenants', ctx.slug, name, id);
const stamp = (ctx, action) => ({ at: Date.now(), by: ctx.me.uid, byName: ctx.me.name, action });
const join = v => Array.isArray(v) ? v.join(', ') : (v || '');
const kpi = (label, value, tone = '', sub = '') => `<div class="card p-4"><div class="text-xs text-gray-400 mb-1.5">${label}</div><div class="stat-value ${tone === 'bad' ? 'text-[#f08a8a]' : tone === 'good' ? 'text-[#6ee06e]' : ''}">${value}</div>${sub ? `<div class="text-[11px] text-gray-500 mt-1">${sub}</div>` : ''}</div>`;
function csv(name, header, rows) {
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + [header, ...rows].map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Exported');
}
let studentsCache = null;
async function students(ctx) {
  if (studentsCache?.slug === ctx.slug && Date.now() - studentsCache.at < 60000) return studentsCache.list;
  const list = (await getDocs(col(ctx, 'students'))).docs.map(d => ({ uid: d.id, ...d.data() })).filter(s => s.status !== 'pending' && s.status !== 'rejected').sort((a, b) => displayNameOf(a).localeCompare(displayNameOf(b)));
  studentsCache = { slug: ctx.slug, at: Date.now(), list };
  return list;
}
const gradeOf = (list, uid) => list.find(s => s.uid === uid)?.gradeLevel ?? '';
const timeline = log => (log || []).length ? `<ol class="space-y-1.5 mt-2">${[...log].sort((a, b) => a.at - b.at).map(l => `<li class="text-xs text-gray-400 flex gap-2">${ico('clock', 'w-3.5 h-3.5 shrink-0 mt-0.5 text-gray-500')}<span><span class="text-gray-200">${escapeHtml(new Date(l.at).toLocaleString(undefined, { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }))}</span> · ${escapeHtml(l.action)} · ${escapeHtml(l.byName || '')}</span></li>`).join('')}</ol>` : '<p class="text-xs text-gray-500">No history.</p>';
const subTabs = (ctx, area, tabs, cur) => `<div class="segmented mb-6 flex-wrap" role="tablist">${tabs.map(([k, l, i]) => `<a href="${buildUrl(`/${ctx.slug}/work/${area}/${k}`)}" class="seg-link" role="tab" aria-pressed="${k === cur}">${ico(i, 'w-3.5 h-3.5')} ${l}</a>`).join('')}</div>`;

// ── Generic timestamped logbook ─────────────────────────────────────
// cfg: { name, title, icon, fields, cols: [[label, rec => html]], addLabel, defaults, filter: rec => bool, extra(rec) }
async function logbook(ctx, el, cfg) {
  const F = await forms(), kids = cfg.students === false ? [] : await students(ctx);
  let from = cfg.from || toDateInput(new Date(Date.now() - 30 * 86400000)), to = today(), q = '', recs = [];
  el.innerHTML = `<section class="card overflow-hidden mb-6"><div class="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-white/[0.06]"><div class="flex items-center gap-3 flex-1 min-w-[200px]">${iconTile(cfg.icon, cfg.tone || 'amber')}<div><h2 class="text-white font-medium">${escapeHtml(cfg.title)}</h2>${cfg.hint ? `<p class="text-xs text-gray-500">${escapeHtml(cfg.hint)}</p>` : ''}</div></div>
      <input type="date" class="input !py-1.5 !w-auto" data-lb="from" value="${from}" aria-label="From"><span class="text-gray-500 text-xs">to</span><input type="date" class="input !py-1.5 !w-auto" data-lb="to" value="${to}" aria-label="To">
      <input type="search" class="input !py-1.5 !w-44" data-lb="q" placeholder="Search…" aria-label="Search"><button class="btn btn-secondary btn-sm" data-lb="csv">${ico('download', 'w-3.5 h-3.5')} CSV</button><button class="btn btn-primary btn-sm" data-lb="add">${ico('plus', 'w-3.5 h-3.5')} ${escapeHtml(cfg.addLabel || 'Add')}</button></div>
    <div data-lb="body">${skeletonRows(3)}</div></section>`;
  const body = el.querySelector('[data-lb="body"]');
  const shown = () => recs.filter(r => (r.date || '') >= from && (r.date || '') <= to && (!q || JSON.stringify(r).toLowerCase().includes(q)) && (!cfg.filter || cfg.filter(r)))
    .sort((a, b) => `${b.date}${b.time || b.checkIn || ''}`.localeCompare(`${a.date}${a.time || a.checkIn || ''}`));
  const draw = () => {
    const list = shown();
    body.innerHTML = list.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr>${cfg.cols.map(c => `<th>${escapeHtml(c[0])}</th>`).join('')}<th></th></tr></thead><tbody>${list.map(r => `<tr data-lb-open="${escapeHtml(r.id)}">${cfg.cols.map(c => `<td>${c[1](r) ?? ''}</td>`).join('')}<td class="text-right">${ico('chevron-right', 'w-4 h-4 text-gray-600')}</td></tr>`).join('')}</tbody></table></div><p class="hint px-5 py-2">${plural(list.length, 'record')}</p>`
      : `<div class="p-6">${emptyState({ icon: cfg.icon, title: 'Nothing logged in this range', text: '' })}</div>`;
    refreshIcons();
  };
  const fieldsFor = () => cfg.fields(kids);
  const open = r => {
    const m = openModal({ size: 'lg', align: 'top', html: modalHeader({ title: escapeHtml(cfg.detailTitle ? cfg.detailTitle(r) : (r.studentName || cfg.title)), subtitle: `${fmtDate(r.date)}${r.time ? ' · ' + fmt12(r.time) : ''} · ${escapeHtml(schoolYear(r.date || today()))}`, icon: cfg.icon }) + modalBody(`
      <dl class="grid sm:grid-cols-2 gap-x-6 gap-y-3">${fieldsFor().filter(f => f.type !== 'note' && f.id !== 'students').map(f => { const v = r[f.id]; return v === undefined || v === '' || (Array.isArray(v) && !v.length) ? '' : `<div><dt class="text-[11px] uppercase tracking-wider text-gray-500">${escapeHtml(f.label)}</dt><dd class="text-sm text-gray-200 mt-0.5 whitespace-pre-wrap">${escapeHtml(f.type === 'date' ? fmtDate(v) : f.type === 'time' ? fmt12(v) : join(v))}</dd></div>`; }).join('')}</dl>
      ${cfg.extra ? cfg.extra(r) : ''}
      <h3 class="label mt-6">History</h3>${timeline(r.log)}`) + modalFooter(`<button class="btn btn-ghost" data-lb-del>${ico('trash-2', 'w-4 h-4')} Delete</button><span class="flex-1"></span><button class="btn btn-secondary" data-close>Close</button><button class="btn btn-primary" data-lb-edit>${ico('pencil', 'w-4 h-4')} Edit</button>`) });
    m.$('[data-close]').addEventListener('click', () => m.close());
    m.$('[data-lb-edit]').addEventListener('click', () => { m.close(); edit(r); });
    m.$('[data-lb-del]').addEventListener('click', async () => { if (!await confirmDialog({ title: 'Delete this record?', confirmLabel: 'Delete', danger: true })) return; try { await deleteDoc(dref(ctx, cfg.name, r.id)); m.close(); toast('Deleted'); } catch (ex) { toast(friendlyError(ex), 'error'); } });
    refreshIcons();
  };
  const edit = (r = null) => {
    const data = r ? { ...r, students: cfg.multi && r.studentUids?.length ? r.studentUids.map((u, i) => ({ uid: u, name: r.studentNames?.[i] || '', grade: gradeOf(kids, u) })) : r.studentUid ? [{ uid: r.studentUid, name: r.studentName, grade: r.grade ?? '' }] : [] } : { date: today(), time: nowHM(), ...(cfg.defaults ? cfg.defaults() : {}) };
    F.formModal({ title: r ? `Edit · ${cfg.title}` : cfg.addLabel || `Add · ${cfg.title}`, icon: cfg.icon, env: { students: kids }, form: { sections: [{ fields: fieldsFor() }] }, data, submit: r ? 'Save' : 'Add', onSubmit: async d => {
      const st = (d.students || [])[0];
      const rec = { ...d, ...(st ? { studentUid: st.uid, studentName: st.name, grade: gradeOf(kids, st.uid) } : {}), ...(cfg.multi ? { studentUids: (d.students || []).map(x => x.uid), studentNames: (d.students || []).map(x => x.name) } : {}), schoolYear: schoolYear(d.date || today()), updatedAt: serverTimestamp() };
      delete rec.students;
      if (r) await updateDoc(dref(ctx, cfg.name, r.id), { ...rec, log: arrayUnion(stamp(ctx, 'Edited')) });
      else { const ref = await addDoc(col(ctx, cfg.name), { ...rec, createdBy: ctx.me.uid, createdByName: ctx.me.name, createdAt: serverTimestamp(), log: [stamp(ctx, 'Created')] }); cfg.afterAdd?.({ id: ref.id, ...rec }); }
      toast(r ? 'Saved' : 'Added'); return true;
    } });
  };
  unsubs.push(onSnapshot(col(ctx, cfg.name), s => { recs = s.docs.map(d => ({ id: d.id, ...d.data() })); if (body.isConnected) draw(); }, e => { body.innerHTML = errorBox(e); refreshIcons(); }));
  el.addEventListener('change', e => { const k = e.target.dataset.lb; if (k === 'from') from = e.target.value; if (k === 'to') to = e.target.value; if (k) draw(); });
  el.addEventListener('input', e => { if (e.target.dataset.lb === 'q') { q = e.target.value.trim().toLowerCase(); draw(); } });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-lb]');
    if (b?.dataset.lb === 'add') return edit();
    if (b?.dataset.lb === 'csv') return csv(`${cfg.name}-${from}-to-${to}.csv`, ['School Year', 'Date', ...cfg.cols.map(c => c[0]), 'Logged by', 'Logged at'], shown().map(r => [r.schoolYear, fmtDate(r.date), ...cfg.cols.map(c => String(c[1](r) ?? '').replace(/<[^>]+>/g, '')), r.createdByName, fmtStamp(r.createdAt)]));
    const row = e.target.closest('[data-lb-open]'); if (row) open(recs.find(x => x.id === row.dataset.lbOpen));
  });
  return { edit };
}

// ── Inventory (numbered items, stock counts, every change logged) ───
const PREFIX = { clinic: 'MED', food: 'FS', transport: 'TR', library: 'LIB', athletics: 'ATH', it: 'IT', office: 'OFF', counseling: 'CS' };
async function inventory(ctx, el, area, cfg = {}) {
  const F = await forms();
  let items = [], q = '', show = 'all';
  el.innerHTML = `<section class="card overflow-hidden mb-6"><div class="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-white/[0.06]"><div class="flex items-center gap-3 flex-1 min-w-[200px]">${iconTile('boxes', 'amber')}<div><h2 class="text-white font-medium">${escapeHtml(cfg.title || 'Inventory')}</h2><p class="text-xs text-gray-500">Every item has a number. Each count change is logged with the time and who made it.</p></div></div>
    <div class="segmented" role="group">${[['all', 'All'], ['low', 'Low stock'], ['out', 'Checked out / in use']].map(([k, l]) => `<button data-inv-show="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}</div>
    <input type="search" class="input !py-1.5 !w-44" data-inv="q" placeholder="Search # or name…" aria-label="Search inventory"><button class="btn btn-secondary btn-sm" data-inv="csv">${ico('download', 'w-3.5 h-3.5')} CSV</button><button class="btn btn-primary btn-sm" data-inv="add">${ico('plus', 'w-3.5 h-3.5')} Item</button></div><div data-inv="body">${skeletonRows(3)}</div></section>`;
  const body = el.querySelector('[data-inv="body"]');
  const low = i => i.lowAt !== undefined && i.lowAt !== '' && Number(i.qty) <= Number(i.lowAt);
  const expSoon = i => i.expires && daysUntil(i.expires) <= 30;
  const list = () => items.filter(i => (!q || `${i.number} ${i.name} ${i.category} ${i.location} ${i.assignedTo || ''}`.toLowerCase().includes(q)) && (show === 'all' || (show === 'low' ? low(i) || expSoon(i) : i.assignedTo))).sort((a, b) => (a.number || '').localeCompare(b.number || ''));
  const draw = () => {
    const l = list();
    body.innerHTML = l.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Item #</th><th>Name</th><th>Category</th><th class="text-right">On hand</th><th>Location</th>${cfg.assign ? '<th>Assigned to</th>' : ''}<th>Expires</th><th>Updated</th><th></th></tr></thead><tbody>${l.map(i => `<tr data-inv-open="${escapeHtml(i.id)}" class="${low(i) ? 'is-low' : ''}"><td class="font-mono text-[#F59E0B]">${escapeHtml(i.number)}</td><td class="text-white">${escapeHtml(i.name)}</td><td>${escapeHtml(i.category || '')}</td>
      <td class="text-right tabular-nums"><span class="inline-flex items-center gap-1"><button class="qty-btn" data-inv-adj="${escapeHtml(i.id)}" data-d="-1" aria-label="Use one">−</button><b class="${low(i) ? 'text-[#f08a8a]' : 'text-white'} w-10 inline-block text-center">${Number(i.qty) || 0}</b><button class="qty-btn" data-inv-adj="${escapeHtml(i.id)}" data-d="1" aria-label="Add one">+</button></span>${low(i) ? `<div class="text-[10px] text-[#f08a8a]">low (≤${escapeHtml(i.lowAt)})</div>` : ''}</td>
      <td>${escapeHtml(i.location || '')}</td>${cfg.assign ? `<td>${escapeHtml(i.assignedTo || '—')}</td>` : ''}<td class="${expSoon(i) ? 'text-[#fcd34d]' : ''}">${escapeHtml(fmtDate(i.expires))}</td><td class="text-[11px] text-gray-500">${escapeHtml(fmtStamp(i.updatedAt))}</td><td class="text-right">${ico('chevron-right', 'w-4 h-4 text-gray-600')}</td></tr>`).join('')}</tbody></table></div><p class="hint px-5 py-2">${plural(l.length, 'item')} · ${items.reduce((a, i) => a + (Number(i.qty) || 0), 0)} units</p>`
      : `<div class="p-6">${emptyState({ icon: 'boxes', title: 'No items', text: 'Add your first item — it gets a number automatically.' })}</div>`;
    refreshIcons();
  };
  const fields = [
    { id: 'name', type: 'text', label: 'Item name', required: true }, { id: 'category', type: 'select', label: 'Category', options: cfg.categories || ['Supplies', 'Equipment', 'Other'] },
    { id: 'qty', type: 'number', label: 'Quantity on hand', min: 0, maxN: 100000, required: true }, { id: 'lowAt', type: 'number', label: 'Warn when at or below', min: 0, maxN: 100000 },
    { id: 'location', type: 'text', label: 'Location', placeholder: 'e.g. Cabinet B, shelf 2' }, { id: 'expires', type: 'date', label: 'Expires' },
    ...(cfg.assign ? [{ id: 'assignedTo', type: 'text', label: 'Assigned to', placeholder: 'Student or staff name' }, { id: 'serial', type: 'text', label: 'Serial / tag number' }] : []),
    { id: 'notes', type: 'textarea', label: 'Notes', rows: 2, span: 'sm:col-span-2' },
  ];
  const nextNumber = () => { const p = PREFIX[area] || 'INV'; const max = items.reduce((a, i) => Math.max(a, Number(String(i.number || '').split('-')[1]) || 0), 0); return `${p}-${String(max + 1).padStart(4, '0')}`; };
  const edit = (i = null) => F.formModal({ title: i ? `Edit ${i.number}` : 'Add an item', subtitle: i ? i.name : `It will be numbered ${nextNumber()}.`, icon: 'boxes', form: { sections: [{ fields }] }, data: i ? { ...i } : { qty: 1 }, submit: i ? 'Save' : 'Add item', onSubmit: async d => {
    const rec = { ...d, qty: Number(d.qty) || 0, lowAt: d.lowAt === '' || d.lowAt === undefined ? '' : Number(d.lowAt), area, updatedAt: serverTimestamp() };
    if (i) { await updateDoc(dref(ctx, 'inventory', i.id), { ...rec, log: arrayUnion(stamp(ctx, `Edited${Number(i.qty) !== rec.qty ? ` · count ${i.qty} → ${rec.qty}` : ''}`)) }); }
    else await addDoc(col(ctx, 'inventory'), { ...rec, number: nextNumber(), createdBy: ctx.me.uid, createdAt: serverTimestamp(), log: [stamp(ctx, `Added · count ${rec.qty}`)] });
    toast(i ? 'Saved' : 'Item added'); return true;
  } });
  const open = i => {
    const m = openModal({ html: modalHeader({ title: `${escapeHtml(i.number)} · ${escapeHtml(i.name)}`, subtitle: `${Number(i.qty) || 0} on hand${i.location ? ' · ' + escapeHtml(i.location) : ''}`, icon: 'boxes' }) + modalBody(`<div class="flex flex-wrap items-end gap-2 mb-5"><div><label class="label" for="inv-n">Adjust count</label><input id="inv-n" type="number" class="input !w-28" value="1" min="1"></div><input id="inv-why" class="input flex-1 min-w-[160px]" placeholder="Reason (e.g. used, received order)"><button class="btn btn-secondary" data-adj="-1">${ico('minus', 'w-4 h-4')} Remove</button><button class="btn btn-primary" data-adj="1">${ico('plus', 'w-4 h-4')} Add</button></div>
      ${i.notes ? `<p class="text-sm text-gray-300 whitespace-pre-wrap mb-4">${escapeHtml(i.notes)}</p>` : ''}<h3 class="label">History</h3>${timeline(i.log)}`) + modalFooter(`<button class="btn btn-ghost" data-del>${ico('trash-2', 'w-4 h-4')} Delete</button><span class="flex-1"></span><button class="btn btn-secondary" data-edit>${ico('pencil', 'w-4 h-4')} Edit</button>`) });
    m.el.addEventListener('click', async e => {
      const a = e.target.closest('[data-adj]');
      if (a) { const n = Math.max(1, Number(m.$('#inv-n').value) || 1) * Number(a.dataset.adj); await adjust(i, n, m.$('#inv-why').value.trim()); m.close(); }
      if (e.target.closest('[data-edit]')) { m.close(); edit(i); }
      if (e.target.closest('[data-del]') && await confirmDialog({ title: `Delete ${i.number}?`, confirmLabel: 'Delete', danger: true })) { await deleteDoc(dref(ctx, 'inventory', i.id)).catch(ex => toast(friendlyError(ex), 'error')); m.close(); }
    });
    refreshIcons();
  };
  const adjust = async (i, n, why = '') => {
    const next = Math.max(0, (Number(i.qty) || 0) + n);
    try { await updateDoc(dref(ctx, 'inventory', i.id), { qty: next, updatedAt: serverTimestamp(), log: arrayUnion(stamp(ctx, `${n > 0 ? '+' : ''}${n} → ${next}${why ? ' · ' + why : ''}`)) }); } catch (ex) { toast(friendlyError(ex), 'error'); }
  };
  unsubs.push(onSnapshot(query(col(ctx, 'inventory'), where('area', '==', area)), s => { items = s.docs.map(d => ({ id: d.id, ...d.data() })); if (body.isConnected) draw(); }, e => { body.innerHTML = errorBox(e); refreshIcons(); }));
  el.addEventListener('input', e => { if (e.target.dataset.inv === 'q') { q = e.target.value.trim().toLowerCase(); draw(); } });
  el.addEventListener('click', e => {
    const sh = e.target.closest('[data-inv-show]'); if (sh) { show = sh.dataset.invShow; el.querySelectorAll('[data-inv-show]').forEach(b => b.setAttribute('aria-pressed', String(b === sh))); return draw(); }
    const adj = e.target.closest('[data-inv-adj]'); if (adj) { e.stopPropagation(); return adjust(items.find(x => x.id === adj.dataset.invAdj), Number(adj.dataset.d), adj.dataset.d === '-1' ? 'used' : 'added'); }
    const b = e.target.closest('[data-inv]'); if (b?.dataset.inv === 'add') return edit();
    if (b?.dataset.inv === 'csv') return csv(`inventory-${area}.csv`, ['Item #', 'Name', 'Category', 'On hand', 'Low at', 'Location', 'Assigned to', 'Serial', 'Expires', 'Last updated'], list().map(i => [i.number, i.name, i.category, i.qty, i.lowAt, i.location, i.assignedTo || '', i.serial || '', fmtDate(i.expires), fmtStamp(i.updatedAt)]));
    const row = e.target.closest('[data-inv-open]'); if (row) open(items.find(x => x.id === row.dataset.invOpen));
  });
  return { lowCount: () => items.filter(low).length };
}

// ═══════════════════════════════════════════════════════════════
// PAGE
// ═══════════════════════════════════════════════════════════════
export async function viewWork(ctx, area, tab) {
  const t = routeTokenNow();
  const mine = workAreas(ctx);
  if (!mine.length) return navigate(`/${ctx.slug}`, { replace: true });
  if (!mine.includes(area)) return navigate(`/${ctx.slug}/work/${mine[0]}`, { replace: true });
  const A = AREAS[area];
  setTitle(A.label, ctx.tenant.name);
  render(tenantPage(ctx, 'work', `${mine.length > 1 ? `<div class="segmented mb-5 flex-wrap max-w-6xl" role="tablist" aria-label="Workspace">${mine.map(k => `<a href="${buildUrl(`/${ctx.slug}/work/${k}`)}" class="seg-link" role="tab" aria-pressed="${k === area}">${ico(AREAS[k].icon, 'w-3.5 h-3.5')} ${AREAS[k].label}</a>`).join('')}</div>` : ''}
    ${pageHeader({ eyebrow: `${escapeHtml(ctx.tenant.name)} · ${schoolYear()}`, title: A.label, subtitle: new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), actions: `<div id="wk-actions" class="flex flex-wrap gap-2"></div>` })}
    <div class="max-w-6xl" id="wk">${skeletonRows(4, 'h-24')}</div>`));
  const el = $('#wk');
  try { await ({ clinic: clinicView, counseling: counselingView, office: officeView, security: securityView, food: foodView, transport: transportView, library: libraryView, athletics: athleticsView, it: itView })[area](ctx, el, tab, t); }
  catch (e) { console.error(e); if (live(t)) { el.innerHTML = errorBox(e); refreshIcons(); } }
}

// ═══════════════════════════════════════════════════════════════
// SECURITY & SRO
// ═══════════════════════════════════════════════════════════════
const SEC_TYPES = ['Fight', 'Assault', 'Threat', 'Weapon', 'Drugs / alcohol / vape', 'Vandalism', 'Theft', 'Trespass', 'Unauthorized person', 'Suspicious activity', 'Bullying / harassment', 'Medical assist', 'Traffic / parking', 'Lost & found', 'Building status change', 'Other'];
const SEC_PLACES = ['Classroom', 'Hallway', 'Restroom', 'Cafeteria', 'Gym', 'Library', 'Front office', 'Parking lot', 'Bus loop', 'Athletic field', 'Perimeter', 'Off campus / bus stop', 'Other'];
const SEC_ACTIONS = ['Separated students', 'Search (administrator present)', 'Item confiscated', 'Parent / guardian contacted', 'Administrator notified', 'Discipline referral written', 'Law enforcement report filed', 'Arrest', 'EMS / 911 called', 'Camera footage saved', 'Trespass warning issued'];
const DRILLS = ['Fire', 'Lockdown', 'Shelter / severe weather', 'Evacuation', 'Reunification', 'Bus evacuation'];
const PATROL = [['door-closed', 'Doors & entrances'], ['car', 'Parking lot'], ['bath', 'Restrooms'], ['footprints', 'Hallways'], ['fence', 'Perimeter'], ['cctv', 'Cameras'], ['bus', 'Bus loop'], ['utensils', 'Cafeteria'], ['trophy', 'Gym & fields']];
const VISIT_WHY = ['Parent / guardian visit', 'Meeting', 'Volunteer', 'Vendor / contractor', 'Delivery', 'Picking up a student', 'Law enforcement', 'Interview / tour', 'Other'];
const sameName = (a, b) => { const n = x => String(x || '').toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim(); const x = n(a), y = n(b); return !!x && !!y && (x === y || (x.split(' ').length > 1 && y.split(' ').length > 1 && x.split(' ')[0] === y.split(' ')[0] && x.split(' ').pop() === y.split(' ').pop())); };
const studentsCell = r => (r.studentUids?.length ? r.studentUids.map((u, i) => refName('student', u, r.studentNames?.[i] || 'Student')).join(', ') : r.studentUid ? refName('student', r.studentUid, r.studentName) : escapeHtml(r.others || '—'));

async function securityView(ctx, el, tab, t) {
  tab = tab || 'now';
  const tabs = [['now', 'Right now', 'radar'], ['incidents', 'Incidents', 'shield-alert'], ['visitors', 'Visitors', 'id-card'], ['trespass', 'No-entry list', 'ban'], ['drills', 'Drills', 'siren'], ['patrol', 'Patrol log', 'footprints'], ['threats', 'Threat assessment', 'file-warning']];
  el.innerHTML = `<div id="sec-status" class="mb-6"></div>${subTabs(ctx, 'security', tabs, tab)}<div id="sec-body"></div>`;
  statusCard(ctx, $('#sec-status'), t);
  const body = $('#sec-body');
  if (tab === 'incidents') return logbook(ctx, body, { name: 'securityLog', title: 'Security incidents', icon: 'shield-alert', tone: 'red', addLabel: 'Report an incident', multi: true, from: toDateInput(new Date(Date.now() - 60 * 86400000)),
    hint: 'Visible to security staff and administrators. Add every student involved.',
    fields: () => [{ id: 'date', type: 'date', label: 'Date', required: true }, { id: 'time', type: 'time', label: 'Time', required: true },
      { id: 'type', type: 'select', label: 'Type', required: true, options: SEC_TYPES }, { id: 'location', type: 'select', label: 'Location', required: true, options: SEC_PLACES },
      { id: 'students', type: 'students', label: 'Students involved', span: 'sm:col-span-2' }, { id: 'others', type: 'text', label: 'Others involved (not students)', span: 'sm:col-span-2', placeholder: 'Names or descriptions of adults, visitors…' },
      { id: 'description', type: 'textarea', label: 'What happened', rows: 4, required: true, span: 'sm:col-span-2' },
      { id: 'actions', type: 'checks', label: 'Actions taken', options: SEC_ACTIONS, span: 'sm:col-span-2' },
      { id: 'severity', type: 'chips', label: 'Severity', required: true, options: ['Low', 'Medium', 'High'] }, { id: 'status', type: 'chips', label: 'Status', required: true, options: ['Open', 'Closed'] },
      { id: 'caseNumber', type: 'text', label: 'Law enforcement case #' }, { id: 'followUp', type: 'textarea', label: 'Follow-up', rows: 2, span: 'sm:col-span-2' }],
    defaults: () => ({ severity: 'Low', status: 'Open' }), detailTitle: r => `${r.type || 'Incident'} · ${r.location || ''}`,
    cols: [['Date', r => fmtDate(r.date)], ['Time', r => fmt12(r.time)], ['Type', r => `<span class="text-white">${escapeHtml(r.type || '')}</span>`], ['Location', r => escapeHtml(r.location || '')], ['Students', studentsCell],
      ['Severity', r => badge(escapeHtml(r.severity || ''), r.severity === 'High' ? 'red' : r.severity === 'Medium' ? 'amber' : 'muted')], ['Status', r => badge(escapeHtml(r.status || ''), r.status === 'Open' ? 'amber' : 'green')], ['Case #', r => escapeHtml(r.caseNumber || '')]] });
  if (tab === 'visitors') return visitorsTab(ctx, body, t);
  if (tab === 'trespass') return logbook(ctx, body, { name: 'trespass', title: 'No-entry list', icon: 'ban', tone: 'red', addLabel: 'Add a person', students: false, from: '2000-01-01',
    hint: 'People who may not come on campus. Visitor sign-in checks every name against this list.',
    fields: () => [{ id: 'name', type: 'text', label: 'Full name', required: true }, { id: 'aliases', type: 'text', label: 'Other names / nicknames' },
      { id: 'describe', type: 'textarea', label: 'Description (height, hair, vehicle…)', rows: 2, span: 'sm:col-span-2' }, { id: 'reason', type: 'textarea', label: 'Reason', rows: 2, required: true, span: 'sm:col-span-2' },
      { id: 'date', type: 'date', label: 'Issued on', required: true }, { id: 'expires', type: 'date', label: 'Expires (blank = no end date)' },
      { id: 'caseNumber', type: 'text', label: 'Trespass / case #' }, { id: 'issuedBy', type: 'text', label: 'Issued by' }, { id: 'ifSeen', type: 'textarea', label: 'If seen on campus', rows: 2, span: 'sm:col-span-2', placeholder: 'e.g. Do not approach. Call the SRO and front office.' }],
    defaults: () => ({ issuedBy: ctx.me.name, ifSeen: 'Do not approach. Call the SRO and the front office.' }), detailTitle: r => r.name || 'No-entry',
    cols: [['Name', r => `<span class="text-white">${escapeHtml(r.name || '')}</span>${r.aliases ? `<div class="text-[11px] text-gray-500">aka ${escapeHtml(r.aliases)}</div>` : ''}`], ['Reason', r => escapeHtml((r.reason || '').slice(0, 80))], ['Issued', r => fmtDate(r.date)],
      ['Expires', r => r.expires ? fmtDate(r.expires) : 'No end date'], ['Status', r => r.expires && r.expires < today() ? badge('Expired', 'muted') : badge('Active', 'red')], ['Case #', r => escapeHtml(r.caseNumber || '')]] });
  if (tab === 'drills') { body.innerHTML = `<div id="dr-sum" class="mb-6"></div><div id="dr-log"></div>`; drillSummary(ctx, $('#dr-sum'));
    return logbook(ctx, $('#dr-log'), { name: 'drills', title: 'Drill log', icon: 'siren', tone: 'amber', addLabel: 'Log a drill', students: false, from: toDateInput(new Date(Date.now() - 365 * 86400000)),
      fields: () => [{ id: 'type', type: 'select', label: 'Drill', required: true, options: DRILLS }, { id: 'date', type: 'date', label: 'Date', required: true }, { id: 'time', type: 'time', label: 'Start time', required: true },
        { id: 'minutes', type: 'number', label: 'Length (minutes)' }, { id: 'clearMinutes', type: 'number', label: 'Time to clear / secure (minutes)' }, { id: 'announced', type: 'yesno', label: 'Announced ahead of time?' },
        { id: 'participants', type: 'number', label: 'People in the building' }, { id: 'observers', type: 'text', label: 'Observers (fire marshal, district…)' },
        { id: 'issues', type: 'textarea', label: 'What went wrong / to fix', rows: 2, span: 'sm:col-span-2' }, { id: 'notes', type: 'textarea', label: 'Notes', rows: 2, span: 'sm:col-span-2' }],
      defaults: () => ({ type: 'Fire', announced: 'No' }), detailTitle: r => `${r.type} drill`,
      cols: [['Date', r => fmtDate(r.date)], ['Time', r => fmt12(r.time)], ['Drill', r => `<span class="text-white">${escapeHtml(r.type || '')}</span>`], ['Length', r => r.minutes ? `${escapeHtml(String(r.minutes))} min` : ''], ['Cleared in', r => r.clearMinutes ? `${escapeHtml(String(r.clearMinutes))} min` : ''], ['Issues', r => r.issues ? badge('Yes', 'amber') : badge('None', 'green')]],
      afterAdd: () => drillSummary(ctx, $('#dr-sum')) }); }
  if (tab === 'patrol') {
    body.innerHTML = `<section class="card p-5 mb-6"><div class="flex items-center gap-3 mb-4">${iconTile('footprints', 'blue')}<div><h2 class="text-white font-medium">Quick check</h2><p class="text-xs text-gray-500">Tap an area when it checks out. Found a problem? Use <b>Log a check</b> below to add details.</p></div></div>
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">${PATROL.map(([i, l]) => `<button class="card card-hover p-3 flex items-center gap-2 text-sm text-gray-200" data-patrol="${escapeHtml(l)}">${ico(i, 'w-4 h-4 text-[#93c5fd]')} ${escapeHtml(l)}</button>`).join('')}</div></section><div id="pt-log"></div>`;
    refreshIcons();
    body.addEventListener('click', async e => { const b = e.target.closest('[data-patrol]'); if (!b) return;
      try { await addDoc(col(ctx, 'patrolLog'), { area: b.dataset.patrol, result: 'OK', date: today(), time: nowHM(), schoolYear: schoolYear(), createdBy: ctx.me.uid, createdByName: ctx.me.name, createdAt: serverTimestamp(), log: [stamp(ctx, 'Checked')] }); toast(`${b.dataset.patrol}: checked`); } catch (ex) { toast(friendlyError(ex), 'error'); } });
    return logbook(ctx, $('#pt-log'), { name: 'patrolLog', title: 'Patrol log', icon: 'footprints', tone: 'blue', addLabel: 'Log a check', students: false, from: toDateInput(new Date(Date.now() - 7 * 86400000)),
      fields: () => [{ id: 'area', type: 'select', label: 'Area', required: true, options: [...PATROL.map(p => p[1]), 'Other'] }, { id: 'result', type: 'chips', label: 'Result', required: true, options: ['OK', 'Issue found'] },
        { id: 'date', type: 'date', label: 'Date', required: true }, { id: 'time', type: 'time', label: 'Time', required: true }, { id: 'notes', type: 'textarea', label: 'Notes', rows: 2, span: 'sm:col-span-2' }],
      defaults: () => ({ result: 'Issue found' }), detailTitle: r => `${r.area} check`,
      cols: [['Date', r => fmtDate(r.date)], ['Time', r => fmt12(r.time)], ['Area', r => `<span class="text-white">${escapeHtml(r.area || '')}</span>`], ['Result', r => badge(escapeHtml(r.result || ''), r.result === 'OK' ? 'green' : 'amber')], ['Notes', r => escapeHtml((r.notes || '').slice(0, 80))], ['By', r => refName('staff', r.createdBy, r.createdByName)]] });
  }
  if (tab === 'threats') return logbook(ctx, body, { name: 'threatAssessments', title: 'Threat assessment', icon: 'file-warning', tone: 'red', addLabel: 'Open a case', from: '2000-01-01',
    hint: 'Confidential: security, administrators and counseling staff only. Reviews due within 7 days are flagged.',
    fields: () => [{ id: 'students', type: 'students', label: 'Student', required: true }, { id: 'date', type: 'date', label: 'Reported on', required: true },
      { id: 'reportedBy', type: 'text', label: 'Reported by' }, { id: 'source', type: 'select', label: 'How it came in', options: ['Staff', 'Student', 'Parent', 'Anonymous tip line', 'Social media', 'Law enforcement', 'Other'] },
      { id: 'concern', type: 'textarea', label: 'Concern', rows: 3, required: true, span: 'sm:col-span-2' },
      { id: 'level', type: 'chips', label: 'Level', required: true, options: ['Low', 'Moderate', 'High', 'Imminent'] }, { id: 'status', type: 'chips', label: 'Status', required: true, options: ['Open', 'Monitoring', 'Closed'] },
      { id: 'team', type: 'checks', label: 'Team', options: ['Administrator', 'Counselor', 'SRO / law enforcement', 'School psychologist', 'Teacher', 'Parent / guardian'], span: 'sm:col-span-2' },
      { id: 'actions', type: 'checks', label: 'Steps taken', options: ['Interviewed student', 'Parent / guardian contacted', 'Search (administrator present)', 'Safety plan written', 'Mental health referral', 'Law enforcement notified', 'Discipline referral', 'Supervision increased', 'Potential targets notified'], span: 'sm:col-span-2' },
      { id: 'plan', type: 'textarea', label: 'Safety / support plan', rows: 3, span: 'sm:col-span-2' }, { id: 'review', type: 'date', label: 'Next review' }],
    defaults: () => ({ level: 'Low', status: 'Open', review: toDateInput(new Date(Date.now() + 14 * 86400000)) }), detailTitle: r => `${r.studentName} · threat assessment`,
    cols: [['Opened', r => fmtDate(r.date)], ['Student', r => `<span class="text-white">${refName('student', r.studentUid, r.studentName)}</span>`], ['Level', r => badge(escapeHtml(r.level || ''), /High|Imminent/.test(r.level || '') ? 'red' : r.level === 'Moderate' ? 'amber' : 'muted')],
      ['Status', r => badge(escapeHtml(r.status || ''), r.status === 'Closed' ? 'green' : r.status === 'Monitoring' ? 'blue' : 'amber')], ['Next review', r => { const d = daysUntil(r.review); return r.status === 'Closed' || !r.review ? fmtDate(r.review) : `<span class="${d <= 7 ? 'text-[#fcd34d]' : ''}">${fmtDate(r.review)}</span>`; }]] });
  return securityNow(ctx, body, t);
}

// The building status card (shown on every Security tab).
function statusCard(ctx, el, t) {
  const S = SAFETY_STATES;
  let cur = null;
  const draw = () => {
    if (!el.isConnected) return;
    const st = cur && S[cur.status];
    el.innerHTML = `<section class="card p-5 sec-status ${st ? 'is-alert' : ''}" style="${st ? `--safety:${st.tone}` : ''}"><div class="flex flex-wrap items-center gap-4">
      <div class="flex items-center gap-3 flex-1 min-w-[220px]">${st ? `<span class="sec-status-ico">${ico(st.icon, 'w-6 h-6')}</span>` : iconTile('shield-check', 'green')}<div><div class="text-xs uppercase tracking-widest text-gray-500">Building status</div>
        <div class="text-white text-xl font-semibold">${st ? `${cur.drill ? 'Drill · ' : ''}${escapeHtml(st.label)}` : 'Normal'}</div><div class="text-xs text-gray-400">${st ? `${escapeHtml(cur.message || st.staff)} · set by ${escapeHtml(cur.setByName || '')} ${fmtStamp(cur.setAt)}` : 'No hold, secure, lockdown, evacuation or shelter in effect.'}</div></div></div>
      <div class="flex flex-wrap gap-2">${st ? `<button class="btn btn-primary" data-sec-clear>${ico('circle-check', 'w-4 h-4')} All clear</button>` : ''}${Object.entries(S).filter(([k]) => k !== cur?.status).map(([k, v]) => `<button class="btn btn-secondary btn-sm sec-state" data-sec-set="${k}" style="--safety:${v.tone}">${ico(v.icon, 'w-3.5 h-3.5')} ${v.label}</button>`).join('')}</div></div></section>`;
    refreshIcons();
  };
  unsubs.push(onSnapshot(dref(ctx, 'sis', 'safety'), s => { cur = s.exists() && s.data().status && S[s.data().status] ? s.data() : null; if (live(t)) draw(); }, () => draw()));
  el.addEventListener('click', async e => {
    const set = e.target.closest('[data-sec-set]')?.dataset.secSet, clear = e.target.closest('[data-sec-clear]');
    if (set) {
      const v = S[set];
      const m = openModal({ size: 'md', html: modalHeader({ title: `Call a ${v.label.toLowerCase()}?`, subtitle: 'Everyone signed in sees a banner right away, and all hall passes pause.', icon: v.icon, tone: 'red' }) + `<form novalidate>${modalBody(`
        <label class="check mb-4"><input type="checkbox" id="ss-drill" checked> <span><b class="text-white">This is a drill</b> <span class="text-gray-500">(the banner says DRILL)</span></span></label>
        <label class="label" for="ss-msg">Message for staff (optional)</label><input id="ss-msg" class="input" maxlength="200" placeholder="${escapeHtml(v.staff)}">
        <p class="hint mt-2">Students see: “${escapeHtml(v.student)}”</p>`)}${modalFooter(`<button type="button" data-close class="btn btn-secondary flex-1">Cancel</button><button class="btn btn-danger flex-1">${ico(v.icon, 'w-4 h-4')} Call ${escapeHtml(v.label)}</button>`)}</form>` });
      m.$('form').addEventListener('submit', ev => { ev.preventDefault(); withBusy(ev.submitter, 'Sending…', async () => {
        const drill = m.$('#ss-drill').checked, message = m.$('#ss-msg').value.trim();
        try {
          await setDoc(dref(ctx, 'sis', 'safety'), { status: set, drill, message, setBy: ctx.me.uid, setByName: ctx.me.name, setAt: serverTimestamp() });
          addDoc(col(ctx, 'securityLog'), { type: 'Building status change', location: 'Whole building', date: today(), time: nowHM(), description: `${drill ? 'Drill: ' : ''}${v.label} called${message ? ` · ${message}` : ''}`, severity: drill ? 'Low' : 'High', status: 'Open', schoolYear: schoolYear(), createdBy: ctx.me.uid, createdByName: ctx.me.name, createdAt: serverTimestamp(), log: [stamp(ctx, `${v.label} called`)] }).catch(() => {});
          getDocs(col(ctx, 'users')).then(s => notify(ctx, { to: s.docs.map(d => d.id), kind: 'system', title: `${drill ? 'DRILL: ' : ''}${v.label.toUpperCase()}`, body: message || v.staff, link: `/${ctx.slug}` })).catch(() => {});
          m.close(); toast(`${v.label} called`, 'info');
        } catch (ex) { toast(friendlyError(ex), 'error'); }
      }); });
    }
    if (clear && cur) {
      if (!await confirmDialog({ title: 'Give the all clear?', message: 'The banner goes away for everyone and hall passes resume.', confirmLabel: 'All clear' })) return;
      try {
        const was = S[cur.status]?.label || cur.status;
        await setDoc(dref(ctx, 'sis', 'safety'), { status: 'normal', drill: false, message: '', setBy: ctx.me.uid, setByName: ctx.me.name, setAt: serverTimestamp(), lastStatus: cur.status, lastSetAt: cur.setAt || null });
        addDoc(col(ctx, 'securityLog'), { type: 'Building status change', location: 'Whole building', date: today(), time: nowHM(), description: `All clear after ${cur.drill ? 'drill ' : ''}${was}`, severity: 'Low', status: 'Closed', schoolYear: schoolYear(), createdBy: ctx.me.uid, createdByName: ctx.me.name, createdAt: serverTimestamp(), log: [stamp(ctx, 'All clear')] }).catch(() => {});
        getDocs(col(ctx, 'users')).then(s => notify(ctx, { to: s.docs.map(d => d.id), kind: 'system', title: `All clear: ${was} is over`, body: `Cleared by ${ctx.me.name}`, link: `/${ctx.slug}` })).catch(() => {});
        toast('All clear');
      } catch (ex) { toast(friendlyError(ex), 'error'); }
    }
  });
  draw();
}

// "Right now": who's out, overdue passes, visitors inside, no-pass sweeps, open incidents.
async function securityNow(ctx, el, t) {
  el.innerHTML = `<div id="sn-kpi" class="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">${skeletonRows(1, 'h-20')}</div>
    <div class="grid lg:grid-cols-2 gap-4"><section class="card overflow-hidden"><div class="px-5 py-3 border-b border-white/[0.06] flex items-center gap-2 text-white font-medium">${ico('timer', 'w-4 h-4 text-[#f08a8a]')} Out of class</div><div id="sn-out"></div></section>
      <section class="card overflow-hidden"><div class="px-5 py-3 border-b border-white/[0.06] flex items-center gap-2 text-white font-medium">${ico('id-card', 'w-4 h-4 text-[#93c5fd]')} Visitors in the building <a class="ml-auto text-xs text-[#F59E0B] hover:underline" href="${buildUrl(`/${ctx.slug}/work/security/visitors`)}">Sign in a visitor</a></div><div id="sn-vis"></div></section>
      <section class="card overflow-hidden"><div class="px-5 py-3 border-b border-white/[0.06] flex items-center gap-2 text-white font-medium">${ico('shield-alert', 'w-4 h-4 text-[#fcd34d]')} Open incidents <a class="ml-auto text-xs text-[#F59E0B] hover:underline" href="${buildUrl(`/${ctx.slug}/work/security/incidents`)}">All incidents</a></div><div id="sn-inc"></div></section>
      <section class="card overflow-hidden"><div class="px-5 py-3 border-b border-white/[0.06] flex items-center gap-2 text-white font-medium">${ico('user-x', 'w-4 h-4 text-[#f08a8a]')} Found without a pass today</div><div id="sn-sweep"></div></section></div>
    <div id="sn-drills" class="mt-4"></div>`;
  refreshIcons();
  let passes = [], visitors = [], incidents = [], sweeps = [];
  const pms = v => v ? (typeof v === 'number' ? v : tsMillis(v)) : 0;
  const over = p => p.status === 'active' && p.startAt ? (Date.now() - pms(p.startAt)) / 60000 - ((p.minutes || 5) + (p.extraMinutes || 0)) : -1;
  const empty = txt => `<p class="p-5 text-sm text-gray-500">${txt}</p>`;
  const draw = () => {
    if (!live(t) || !$('#sn-kpi')) return;
    const out = passes.filter(p => p.status === 'active').sort((a, b) => over(b) - over(a)), late = out.filter(p => over(p) > 0), inside = visitors.filter(v => !v.timeOut), open = incidents.filter(r => r.status === 'Open');
    $('#sn-kpi').innerHTML = kpi('Out of class', out.length) + kpi('Overdue passes', late.length, late.length ? 'bad' : 'good') + kpi('Visitors inside', inside.length, inside.some(v => v.alert) ? 'bad' : '') + kpi('No-pass today', sweeps.length, sweeps.length ? 'bad' : '') + kpi('Open incidents', open.length, open.some(r => r.severity === 'High') ? 'bad' : '');
    $('#sn-out').innerHTML = out.length ? `<div class="divide-y divide-white/[0.05]">${out.slice(0, 12).map(p => `<div class="flex items-center gap-3 px-5 py-2.5 pass-row" data-pass="${escapeHtml(p.id)}"><div class="flex-1 min-w-0"><div class="text-sm text-white truncate">${refName('student', p.studentUid, p.studentName)} <span class="text-gray-500">→</span> ${escapeHtml(p.destName || '')}</div><div class="text-[11px] text-gray-500 truncate">${escapeHtml(p.fromTitle || '')}${p.fromTeacherName ? ' · ' + escapeHtml(p.fromTeacherName) : ''}</div></div>${over(p) > 0 ? badge(`${Math.round(over(p))} min over`, 'red') : badge('On time', 'green')}</div>`).join('')}</div>` : empty('Nobody is out of class.');
    $('#sn-vis').innerHTML = inside.length ? `<div class="divide-y divide-white/[0.05]">${inside.map(v => `<div class="flex items-center gap-3 px-5 py-2.5"><div class="flex-1 min-w-0"><div class="text-sm text-white truncate">${escapeHtml(v.name)} ${v.alert ? badge('No-entry match', 'red') : ''}</div><div class="text-[11px] text-gray-500 truncate">${escapeHtml([v.purpose, v.visiting && 'seeing ' + v.visiting, v.badge && 'badge ' + v.badge, 'in ' + fmt12(v.timeIn)].filter(Boolean).join(' · '))}</div></div><button class="btn btn-ghost btn-sm" data-vout="${escapeHtml(v.id)}">Sign out</button></div>`).join('')}</div>` : empty('No visitors are signed in.');
    $('#sn-inc').innerHTML = open.length ? `<div class="divide-y divide-white/[0.05]">${open.slice(0, 8).map(r => `<div class="flex items-center gap-3 px-5 py-2.5"><div class="flex-1 min-w-0"><div class="text-sm text-white truncate">${escapeHtml(r.type || 'Incident')} · ${escapeHtml(r.location || '')}</div><div class="text-[11px] text-gray-500 truncate">${fmtDate(r.date)} ${fmt12(r.time)} · ${studentsCell(r)}</div></div>${badge(escapeHtml(r.severity || ''), r.severity === 'High' ? 'red' : r.severity === 'Medium' ? 'amber' : 'muted')}</div>`).join('')}</div>` : empty('No open incidents.');
    $('#sn-sweep').innerHTML = sweeps.length ? `<div class="divide-y divide-white/[0.05]">${sweeps.map(x => `<div class="px-5 py-2.5"><div class="text-sm text-white">${x.studentUid ? refName('student', x.studentUid, x.studentName) : escapeHtml(x.studentName || 'Unknown student')}</div><div class="text-[11px] text-gray-500">${escapeHtml([x.where, x.byName && 'by ' + x.byName, x.at && new Date(pms(x.at)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })].filter(Boolean).join(' · '))}</div></div>`).join('')}</div>` : empty('No one found in the halls without a pass today.');
    refreshIcons();
  };
  unsubs.push(onSnapshot(query(col(ctx, 'passes'), where('date', '==', today())), s => { passes = s.docs.map(d => ({ id: d.id, ...d.data() })); draw(); }, () => {}));
  unsubs.push(onSnapshot(query(col(ctx, 'visitors'), where('date', '==', today())), s => { visitors = s.docs.map(d => ({ id: d.id, ...d.data() })); draw(); }, () => {}));
  unsubs.push(onSnapshot(col(ctx, 'securityLog'), s => { incidents = s.docs.map(d => ({ id: d.id, ...d.data() })).filter(r => r.type !== 'Building status change').sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`)); draw(); }, () => {}));
  getDocs(query(col(ctx, 'hallSweeps'), where('date', '==', today()))).then(s => { sweeps = s.docs.map(d => d.data()).sort((a, b) => pms(b.at) - pms(a.at)); draw(); }).catch(() => {});
  const tick = setInterval(() => { if (!live(t)) return clearInterval(tick); draw(); }, 30000);
  drillSummary(ctx, $('#sn-drills'));
  el.addEventListener('click', async e => { const b = e.target.closest('[data-vout]'); if (!b) return; try { await updateDoc(dref(ctx, 'visitors', b.dataset.vout), { timeOut: nowHM(), log: arrayUnion(stamp(ctx, 'Signed out')) }); toast('Signed out'); } catch (ex) { toast(friendlyError(ex), 'error'); } });
}

// Drills done this month (fire and lockdown are expected every month) and the last of each kind.
async function drillSummary(ctx, el) {
  if (!el) return;
  const list = (await getDocs(col(ctx, 'drills')).catch(() => null))?.docs.map(d => d.data()) || [];
  if (!el.isConnected) return;
  const month = today().slice(0, 7), last = k => list.filter(d => d.type === k).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
  el.innerHTML = `<section class="card p-5"><div class="flex items-center gap-3 mb-4">${iconTile('siren', 'amber')}<div><h2 class="text-white font-medium">Drills</h2><p class="text-xs text-gray-500">Fire and lockdown drills are expected every month. Check your district's schedule for the rest.</p></div></div>
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">${DRILLS.map(k => { const d = last(k), monthly = k === 'Fire' || k === 'Lockdown', done = d && d.date.startsWith(month);
      return `<div class="rounded-xl border p-3 ${monthly && !done ? 'border-[#d03b3b]/40 bg-[#d03b3b]/5' : 'border-white/[0.07]'}"><div class="text-sm text-white">${escapeHtml(k)}</div><div class="text-[11px] ${monthly && !done ? 'text-[#f08a8a]' : 'text-gray-500'} mt-0.5">${d ? `Last: ${fmtDate(d.date)}` : 'None logged'}${monthly ? (done ? ' · done this month' : ' · due this month') : ''}</div></div>`; }).join('')}</div></section>`;
  refreshIcons();
}

// Visitor sign-in / sign-out, checked against the no-entry list and "do not release" pickup names.
async function visitorsTab(ctx, el, t) {
  let recs = [], banned = [], blockedPickups = [], day = today();
  el.innerHTML = `<section class="card p-5 mb-6"><div class="flex items-center gap-3 mb-4">${iconTile('id-card', 'blue')}<div><h2 class="text-white font-medium">Sign in a visitor</h2><p class="text-xs text-gray-500">The time is recorded automatically. Names are checked against the no-entry list and the "do not release" pickup lists.</p></div></div>
    <form id="vs-form" class="grid sm:grid-cols-6 gap-3 items-end" novalidate>
      <div class="sm:col-span-2"><label class="label" for="vs-name">Visitor name</label><input id="vs-name" class="input" autocomplete="off" required></div>
      <div class="sm:col-span-2"><label class="label" for="vs-why">Reason</label><select id="vs-why" class="input" data-icon="clipboard-list">${VISIT_WHY.map(r => `<option>${r}</option>`).join('')}</select></div>
      <div><label class="label" for="vs-badge">Badge #</label><input id="vs-badge" class="input" autocomplete="off"></div>
      <button class="btn btn-primary">${ico('log-in', 'w-4 h-4')} Sign in</button>
      <div class="sm:col-span-2"><label class="label" for="vs-who">Visiting (person or room)</label><input id="vs-who" class="input" autocomplete="off"></div>
      <div class="sm:col-span-2"><label class="label" for="vs-car">Vehicle / plate (optional)</label><input id="vs-car" class="input" autocomplete="off"></div>
      <label class="check sm:col-span-2 self-center"><input type="checkbox" id="vs-id" checked> <span>Photo ID checked</span></label>
    </form><div id="vs-alert" class="mt-3"></div><p class="form-error hidden mt-2" id="vs-err"></p></section>
    <section><div class="flex items-center justify-between mb-2"><h2 class="label !mb-0">Visitors</h2><input type="date" id="vs-day" class="input !py-1.5 !w-auto" value="${day}" aria-label="Day"></div><div id="vs-list"></div></section>`;
  refreshIcons();
  const matches = name => [...banned.filter(b => (!b.expires || b.expires >= today()) && [b.name, ...(b.aliases || '').split(',')].some(n => sameName(n, name))).map(b => ({ kind: 'ban', b })),
    ...blockedPickups.filter(p => sameName(p.name, name)).map(p => ({ kind: 'pickup', p }))];
  const drawAlert = () => {
    const name = $('#vs-name')?.value.trim(), hits = name ? matches(name) : [];
    $('#vs-alert').innerHTML = hits.length ? `<div class="rounded-xl border border-[#d03b3b]/50 bg-[#d03b3b]/10 p-3 text-sm">${hits.map(h => h.kind === 'ban'
      ? `<div class="flex gap-2">${ico('ban', 'w-4 h-4 text-[#f08a8a] shrink-0 mt-0.5')}<div><b class="text-white">${escapeHtml(h.b.name)} is on the no-entry list.</b> <span class="text-gray-300">${escapeHtml(h.b.reason || '')}</span>${h.b.ifSeen ? `<div class="text-[#fcd34d] mt-1">${escapeHtml(h.b.ifSeen)}</div>` : ''}</div></div>`
      : `<div class="flex gap-2 mt-1">${ico('shield-x', 'w-4 h-4 text-[#fcd34d] shrink-0 mt-0.5')}<div><b class="text-white">Do not release a student to ${escapeHtml(h.p.name)}:</b> <span class="text-gray-300">${escapeHtml(h.p.studentName || '')}${h.p.note ? ' · ' + escapeHtml(h.p.note) : ''}</span></div></div>`).join('')}
      <label class="check mt-3"><input type="checkbox" id="vs-ok"> <span>An administrator approved this visit anyway</span></label></div>` : '';
    refreshIcons();
  };
  const draw = () => {
    const l = recs.filter(r => r.date === day).sort((a, b) => (a.timeOut ? 1 : 0) - (b.timeOut ? 1 : 0) || (b.timeIn || '').localeCompare(a.timeIn || ''));
    const inside = recs.filter(r => r.date === day && !r.timeOut);
    $('#vs-list').innerHTML = l.length ? `<div class="card overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>In</th><th>Out</th><th>Name</th><th>Reason</th><th>Visiting</th><th>Badge</th><th>ID</th><th>Signed in by</th><th></th></tr></thead><tbody>${l.map(r => `<tr>
      <td class="tabular-nums text-white">${fmt12(r.timeIn)}</td><td class="tabular-nums">${r.timeOut ? fmt12(r.timeOut) : badge('Inside', 'blue')}</td><td class="text-white">${escapeHtml(r.name)} ${r.alert ? badge('Flagged', 'red') : ''}</td><td>${escapeHtml(r.purpose || '')}</td><td>${escapeHtml(r.visiting || '')}</td><td>${escapeHtml(r.badge || '')}</td><td>${r.idChecked ? ico('check', 'w-4 h-4 text-[#86efac]') : badge('No', 'amber')}</td><td>${refName('staff', r.createdBy, r.createdByName)}</td>
      <td class="text-right">${r.timeOut ? '' : `<button class="btn btn-secondary btn-sm" data-vout="${escapeHtml(r.id)}">${ico('log-out', 'w-3.5 h-3.5')} Sign out</button>`}</td></tr>`).join('')}</tbody></table></div>
      <p class="text-xs text-gray-500 mt-2">${inside.length} inside now · ${l.length} today</p>` : `<p class="text-sm text-gray-500 card p-5">No visitors ${day === today() ? 'yet today' : 'on this day'}.</p>`;
    refreshIcons();
  };
  unsubs.push(onSnapshot(col(ctx, 'visitors'), s => { recs = s.docs.map(d => ({ id: d.id, ...d.data() })); if (live(t)) draw(); }, e => { $('#vs-list').innerHTML = errorBox(e); refreshIcons(); }));
  getDocs(col(ctx, 'trespass')).then(s => { banned = s.docs.map(d => d.data()); drawAlert(); }).catch(() => {});
  getDocs(col(ctx, 'pickups')).then(s => { blockedPickups = s.docs.flatMap(d => (d.data().blocked || []).map(b => ({ ...b, studentName: d.data().studentName }))); drawAlert(); }).catch(() => {});
  $('#vs-name').addEventListener('input', drawAlert);
  $('#vs-day').addEventListener('change', e => { day = e.target.value || today(); draw(); });
  $('#vs-form').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#vs-name').value.trim(), err = $('#vs-err');
    if (!name) return globalThis.__ember.showError(err, 'Enter the visitor’s name.');
    const hits = matches(name);
    if (hits.some(h => h.kind === 'ban') && !$('#vs-ok')?.checked) return globalThis.__ember.showError(err, 'This person is on the no-entry list. Don’t admit them unless an administrator approves.');
    globalThis.__ember.showError(err, '');
    withBusy(e.submitter || $('#vs-form button'), 'Signing in…', async () => {
      try {
        const n = recs.filter(r => r.date === today()).length + 1;
        await addDoc(col(ctx, 'visitors'), { name, purpose: $('#vs-why').value, visiting: $('#vs-who').value.trim(), badge: $('#vs-badge').value.trim() || `V-${String(n).padStart(3, '0')}`, vehicle: $('#vs-car').value.trim(), idChecked: $('#vs-id').checked, alert: hits.length ? hits.map(h => h.kind === 'ban' ? `No-entry: ${h.b.reason || ''}` : `Do not release: ${h.p.studentName || ''}`).join('; ') : '', approvedOverride: !!$('#vs-ok')?.checked,
          date: today(), timeIn: nowHM(), timeOut: '', schoolYear: schoolYear(), createdBy: ctx.me.uid, createdByName: ctx.me.name, createdAt: serverTimestamp(), log: [stamp(ctx, 'Signed in')] });
        if (hits.some(h => h.kind === 'ban')) addDoc(col(ctx, 'securityLog'), { type: 'Unauthorized person', location: 'Front office', date: today(), time: nowHM(), others: name, description: `No-entry list match at visitor sign-in. Admitted with administrator approval.`, severity: 'Medium', status: 'Open', schoolYear: schoolYear(), createdBy: ctx.me.uid, createdByName: ctx.me.name, createdAt: serverTimestamp(), log: [stamp(ctx, 'Created at sign-in')] }).catch(() => {});
        ['vs-name', 'vs-who', 'vs-badge', 'vs-car'].forEach(id => { $('#' + id).value = ''; }); drawAlert(); $('#vs-name').focus();
        toast(`${name} signed in`);
      } catch (ex) { toast(friendlyError(ex), 'error'); }
    });
  });
  el.addEventListener('click', async e => { const b = e.target.closest('[data-vout]'); if (!b) return; try { await updateDoc(dref(ctx, 'visitors', b.dataset.vout), { timeOut: nowHM(), log: arrayUnion(stamp(ctx, 'Signed out')) }); toast('Signed out'); } catch (ex) { toast(friendlyError(ex), 'error'); } });
}

// ═══════════════════════════════════════════════════════════════
// HEALTH OFFICE (nurse)
// ═══════════════════════════════════════════════════════════════
const REASONS = ['Headache', 'Stomach ache', 'Nausea / vomiting', 'Fever', 'Injury', 'Sore throat', 'Cough / cold', 'Dizziness', 'Menstrual', 'Toothache', 'Rash / skin', 'Eye problem', 'Asthma', 'Diabetes check', 'Allergic reaction', 'Scheduled medication', 'Anxiety / stress', 'Other'];
const TREATMENTS = ['Rest', 'Ice pack', 'Heat pack', 'Bandage / first aid', 'Medication given', 'Temperature taken', 'Blood sugar checked', 'Inhaler / nebulizer', 'Snack / water', 'Called parent', 'Counseling referral', 'Other'];
const DISPOSITIONS = ['RETURN CLASS', 'SENT HOME', 'PARENT PICKED UP', 'STAYED / RESTING', 'EMS / 911', 'REFERRED TO COUNSELOR'];
async function clinicView(ctx, el, tab, t) {
  tab = tab || 'visits';
  const tabs = [['visits', 'Office Visits', 'stethoscope'], ['conditions', 'Health Conditions', 'heart-pulse'], ['ihp', 'IHP Forms', 'file-heart'], ['injuries', 'Injuries', 'bandage'], ['meds', 'Medications', 'pill'], ['inventory', 'Inventory', 'boxes']];
  el.innerHTML = `<div id="cl-kpi" class="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">${skeletonRows(1, 'h-20')}</div>${subTabs(ctx, 'clinic', tabs, tab)}<div id="cl-body"></div>`;
  const body = $('#cl-body');
  const kids = await students(ctx);
  if (!live(t)) return;
  // Live KPIs from today's visits, meds and supplies.
  let visits = [], meds = [], invLow = 0;
  const kpis = () => { const tv = visits.filter(v => v.date === today()); $('#cl-kpi') && ($('#cl-kpi').innerHTML = kpi('In the office now', tv.filter(v => v.status !== 'done').length, tv.some(v => v.status !== 'done') ? '' : 'good') + kpi('Visits today', tv.length) + kpi('Sent home today', tv.filter(v => /SENT HOME|PARENT PICKED/.test(v.disposition || '')).length) + kpi('Medications given today', meds.filter(m => m.date === today()).length) + kpi('Low / expiring supplies', invLow, invLow ? 'bad' : 'good')); };
  unsubs.push(onSnapshot(col(ctx, 'clinicVisits'), s => { visits = s.docs.map(d => ({ id: d.id, ...d.data() })); kpis(); }));
  unsubs.push(onSnapshot(col(ctx, 'medLog'), s => { meds = s.docs.map(d => d.data()); kpis(); }));
  unsubs.push(onSnapshot(query(col(ctx, 'inventory'), where('area', '==', 'clinic')), s => { invLow = s.docs.map(d => d.data()).filter(i => (i.lowAt !== '' && i.lowAt !== undefined && Number(i.qty) <= Number(i.lowAt)) || (i.expires && daysUntil(i.expires) <= 30)).length; kpis(); }));
  $('#wk-actions').innerHTML = `<button class="btn btn-primary" id="cl-signin">${ico('log-in', 'w-4 h-4')} Sign in a student</button>`;
  $('#cl-signin').addEventListener('click', () => signInStudent(ctx, kids));
  refreshIcons();
  if (tab === 'visits') return clinicVisits(ctx, body, kids, t);
  if (tab === 'conditions') return healthConditions(ctx, body, kids, t);
  if (tab === 'ihp') return logbook(ctx, body, { name: 'ihp', title: 'Individual Health Plans (IHP)', icon: 'file-heart', tone: 'red', addLabel: 'New IHP', hint: 'Plans for students with chronic conditions. Review dates within 30 days are flagged.', from: '2000-01-01',
    fields: () => [{ id: 'students', type: 'students', label: 'Student', required: true }, { id: 'plan', type: 'select', label: 'Plan type', required: true, options: ['Asthma', 'Diabetes', 'Seizures', 'Severe allergy / anaphylaxis', 'Cardiac', 'Bleeding disorder', 'Migraine', 'Other'] },
      { id: 'status', type: 'chips', label: 'Status', required: true, options: ['Draft', 'Active', 'Expired'] }, { id: 'date', type: 'date', label: 'Effective date', required: true }, { id: 'review', type: 'date', label: 'Review by', required: true },
      { id: 'symptoms', type: 'textarea', label: 'Signs & symptoms to watch for', rows: 2, span: 'sm:col-span-2' }, { id: 'daily', type: 'textarea', label: 'Daily care at school', rows: 2, span: 'sm:col-span-2' },
      { id: 'emergency', type: 'textarea', label: 'Emergency action steps', rows: 3, required: true, span: 'sm:col-span-2' }, { id: 'medications', type: 'text', label: 'Medications at school', span: 'sm:col-span-2' },
      { id: 'contact', type: 'text', label: 'Emergency contact' }, { id: 'physician', type: 'text', label: 'Physician & phone' }, { id: 'signed', type: 'yesno', label: 'Parent signature on file?' }, { id: 'signedOn', type: 'date', label: 'Signed on', showIf: { id: 'signed', eq: 'Yes' } }],
    defaults: () => ({ status: 'Active', review: toDateInput(new Date(Date.now() + 365 * 86400000)) }),
    detailTitle: r => `${r.studentName} · ${r.plan} IHP`,
    cols: [['Student', r => `<span class="text-white">${refName('student', r.studentUid, r.studentName)}</span>`], ['Plan', r => escapeHtml(r.plan || '')], ['Status', r => badge(escapeHtml(r.status || ''), r.status === 'Active' ? 'green' : r.status === 'Expired' ? 'red' : 'muted')], ['Effective', r => fmtDate(r.date)], ['Review by', r => { const d = daysUntil(r.review); return `<span class="${d !== null && d <= 30 ? 'text-[#fcd34d]' : ''}">${fmtDate(r.review)}${d !== null && d <= 30 ? ` · ${d < 0 ? 'overdue' : d + ' days'}` : ''}</span>`; }], ['Signed', r => escapeHtml(r.signed || '')]],
    extra: r => `<button class="btn btn-secondary btn-sm mt-5" data-print-ihp>${ico('printer', 'w-3.5 h-3.5')} Print IHP</button>` });
  if (tab === 'injuries') return logbook(ctx, body, { name: 'injuries', title: 'Injury reports', icon: 'bandage', tone: 'red', addLabel: 'Report an injury',
    fields: () => [{ id: 'students', type: 'students', label: 'Student', required: true }, { id: 'date', type: 'date', label: 'Date', required: true }, { id: 'time', type: 'time', label: 'Time', required: true },
      { id: 'location', type: 'select', label: 'Where', required: true, options: ['Classroom', 'Hallway', 'Playground', 'Gym / PE', 'Cafeteria', 'Athletic field', 'Bus', 'Stairs', 'Restroom', 'Parking lot', 'Off campus / field trip', 'Other'] },
      { id: 'bodyPart', type: 'checks', label: 'Body part', options: ['Head', 'Face', 'Eye', 'Mouth / teeth', 'Neck', 'Back', 'Chest', 'Abdomen', 'Arm', 'Hand / wrist', 'Finger', 'Leg', 'Knee', 'Ankle / foot'] },
      { id: 'kind', type: 'select', label: 'Type of injury', required: true, options: ['Bump / bruise', 'Cut / scrape', 'Sprain / strain', 'Possible fracture', 'Head injury', 'Burn', 'Bite / sting', 'Nosebleed', 'Other'] },
      { id: 'how', type: 'textarea', label: 'How it happened', required: true, rows: 2, span: 'sm:col-span-2' }, { id: 'firstAid', type: 'checks', label: 'First aid given', options: TREATMENTS.slice(0, 9) },
      { id: 'outcome', type: 'select', label: 'Outcome', options: DISPOSITIONS }, { id: 'parentNotified', type: 'time', label: 'Parent notified at' }, { id: 'reportedBy', type: 'text', label: 'Reported / witnessed by' },
      { id: 'reportFiled', type: 'yesno', label: 'Accident report filed?' }, { id: 'followUp', type: 'textarea', label: 'Follow-up', rows: 2, span: 'sm:col-span-2' }],
    cols: [['Date', r => fmtDate(r.date)], ['Time', r => fmt12(r.time)], ['Student', r => `<span class="text-white">${refName('student', r.studentUid, r.studentName)}</span>`], ['Where', r => escapeHtml(r.location || '')], ['Injury', r => escapeHtml(r.kind || '')], ['Body part', r => escapeHtml(join(r.bodyPart))], ['Parent notified', r => fmt12(r.parentNotified)], ['Outcome', r => escapeHtml(r.outcome || '')]] });
  if (tab === 'meds') return medications(ctx, body, kids, t);
  if (tab === 'inventory') return inventory(ctx, body, 'clinic', { title: 'Health office supplies', categories: ['First aid', 'Medication (stock)', 'Equipment', 'PPE', 'Hygiene', 'Other'] });
}
function signInStudent(ctx, kids, preset = null) {
  forms().then(F => F.formModal({ title: 'Sign in a student', subtitle: `Check-in time is recorded automatically (${fmt12(nowHM())}).`, icon: 'log-in', env: { students: kids },
    form: { sections: [{ fields: [{ id: 'students', type: 'students', label: 'Student', required: true }, { id: 'referredBy', type: 'select', label: 'Referred by', options: ['Self', 'Teacher', 'Front office', 'Administrator', 'Coach', 'Bus driver', 'Parent', 'Other'] },
      { id: 'referredName', type: 'text', label: 'Referring person', placeholder: 'e.g. Mr. Smith' }, { id: 'reasons', type: 'checks', label: 'Reason for visit', required: true, options: REASONS, span: 'sm:col-span-2' }, { id: 'complaint', type: 'text', label: 'In their words', span: 'sm:col-span-2' }] }] },
    data: preset || { referredBy: 'Teacher' }, submit: 'Check in', onSubmit: async d => {
      const st = d.students[0], now = new Date();
      await addDoc(col(ctx, 'clinicVisits'), { studentUid: st.uid, studentName: st.name, grade: gradeOf(kids, st.uid), date: today(), schoolYear: schoolYear(), school: ctx.tenant.name, checkIn: nowHM(now), checkInAt: now.getTime(), inOffice: '', timeOut: '', status: 'waiting',
        referredBy: d.referredBy || '', referredName: d.referredName || '', reasons: d.reasons || [], complaint: d.complaint || '', treatments: [], disposition: '', examinedBy: '', createdBy: ctx.me.uid, createdByName: ctx.me.name, createdAt: serverTimestamp(), log: [stamp(ctx, `Checked in at ${fmt12(nowHM(now))}`)] });
      toast(`${st.name} checked in`); return true;
    } }));
}
async function clinicVisits(ctx, el, kids, t) {
  let visits = [], from = toDateInput(new Date(Date.now() - 30 * 86400000)), to = today(), q = '';
  el.innerHTML = `<section class="mb-6"><h2 class="label">In the office now</h2><div id="cv-now"></div></section>
    <section class="card overflow-hidden"><div class="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-white/[0.06]"><h2 class="text-white font-medium flex-1">Office visits</h2>
      <input type="date" class="input !py-1.5 !w-auto" id="cv-from" value="${from}" aria-label="From"><span class="text-gray-500 text-xs">to</span><input type="date" class="input !py-1.5 !w-auto" id="cv-to" value="${to}" aria-label="To">
      <input type="search" id="cv-q" class="input !py-1.5 !w-44" placeholder="Search student…" aria-label="Search"><button class="btn btn-secondary btn-sm" id="cv-csv">${ico('download', 'w-3.5 h-3.5')} CSV</button></div><div id="cv-list"></div></section>`;
  const shown = () => visits.filter(v => v.date >= from && v.date <= to && (!q || (v.studentName || '').toLowerCase().includes(q))).sort((a, b) => `${b.date}${b.checkIn}`.localeCompare(`${a.date}${a.checkIn}`));
  const draw = () => {
    const now = visits.filter(v => v.status !== 'done').sort((a, b) => (a.checkInAt || 0) - (b.checkInAt || 0));
    $('#cv-now').innerHTML = now.length ? `<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">${now.map(v => `<div class="card p-4 ${v.status === 'waiting' ? 'border-[#fab219]/40' : 'border-[#0ca30c]/40'}"><div class="flex items-center gap-3">${avatar(v.studentName)}<div class="flex-1 min-w-0"><div class="text-white truncate">${refName('student', v.studentUid, v.studentName)}</div><div class="text-[11px] text-gray-500">${escapeHtml(join(v.reasons))}</div></div>${badge(v.status === 'waiting' ? 'Waiting' : 'Being seen', v.status === 'waiting' ? 'amber' : 'green')}</div>
        <div class="grid grid-cols-3 gap-2 mt-3 text-center text-[11px]"><div><div class="text-gray-500">Check in</div><div class="text-white tabular-nums">${fmt12(v.checkIn)}</div></div><div><div class="text-gray-500">In office</div><div class="text-white tabular-nums">${fmt12(v.inOffice) || '—'}</div></div><div><div class="text-gray-500">Waiting</div><div class="text-white tabular-nums" data-since="${v.checkInAt || 0}">—</div></div></div>
        <div class="flex gap-2 mt-3">${v.status === 'waiting' ? `<button class="btn btn-secondary btn-sm flex-1" data-cv-seen="${v.id}">${ico('stethoscope', 'w-3.5 h-3.5')} Seen now</button>` : ''}<button class="btn btn-primary btn-sm flex-1" data-cv-out="${v.id}">${ico('log-out', 'w-3.5 h-3.5')} Time out</button></div></div>`).join('')}</div>`
      : `<p class="text-sm text-gray-500 card p-5">No one is in the health office.</p>`;
    const l = shown();
    $('#cv-list').innerHTML = l.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table visit-table"><thead><tr><th>School Year</th><th>Date</th><th>Student</th><th>School</th><th>Check In</th><th>In Office</th><th>Time Out</th><th>Examined By</th><th>Referred By</th><th>Reason for Visit</th><th>Treatment</th><th>Disposition</th></tr></thead><tbody>${l.map(v => `<tr data-cv-open="${v.id}"><td>${escapeHtml(v.schoolYear || schoolYear(v.date))}</td><td>${fmtDate(v.date)}</td><td class="text-white">${refName('student', v.studentUid, v.studentName)}</td><td>${escapeHtml(v.school || ctx.tenant.name)}</td><td class="tabular-nums">${fmt12(v.checkIn)}</td><td class="tabular-nums">${fmt12(v.inOffice)}</td><td class="tabular-nums">${fmt12(v.timeOut)}</td><td>${escapeHtml(v.examinedBy || '')}</td><td>${escapeHtml([v.referredBy, v.referredName].filter(Boolean).join(' · '))}</td><td>${escapeHtml(join(v.reasons))}</td><td>${escapeHtml(join(v.treatments))}</td><td class="font-medium ${/SENT|EMS|PICKED/.test(v.disposition || '') ? 'text-[#fcd34d]' : 'text-gray-200'}">${escapeHtml(v.disposition || (v.status === 'done' ? '' : 'IN OFFICE'))}</td></tr>`).join('')}</tbody></table></div><p class="hint px-5 py-2">${plural(l.length, 'visit')}</p>`
      : `<div class="p-6">${emptyState({ icon: 'stethoscope', title: 'No visits in this range' })}</div>`;
    tick(); refreshIcons();
  };
  const tick = () => $$('[data-since]').forEach(x => { const s = Number(x.dataset.since); if (s) x.textContent = `${Math.floor((Date.now() - s) / 60000)} min`; });
  const iv = setInterval(tick, 15000); unsubs.push(() => clearInterval(iv));
  unsubs.push(onSnapshot(col(ctx, 'clinicVisits'), s => { visits = s.docs.map(d => ({ id: d.id, ...d.data() })); if (live(t)) draw(); }, e => { el.innerHTML = errorBox(e); refreshIcons(); }));
  el.addEventListener('change', e => { if (e.target.id === 'cv-from') from = e.target.value; if (e.target.id === 'cv-to') to = e.target.value; if (/cv-(from|to)/.test(e.target.id)) draw(); });
  el.addEventListener('input', e => { if (e.target.id === 'cv-q') { q = e.target.value.trim().toLowerCase(); draw(); } });
  el.addEventListener('click', async e => {
    const seen = e.target.closest('[data-cv-seen]');
    if (seen) { try { await updateDoc(dref(ctx, 'clinicVisits', seen.dataset.cvSeen), { inOffice: nowHM(), inOfficeAt: Date.now(), status: 'in', examinedBy: ctx.me.name, log: arrayUnion(stamp(ctx, `Seen at ${fmt12(nowHM())}`)) }); } catch (ex) { toast(friendlyError(ex), 'error'); } return; }
    const out = e.target.closest('[data-cv-out]'); if (out) return checkOut(ctx, visits.find(v => v.id === out.dataset.cvOut), kids);
    if (e.target.closest('#cv-csv')) return csv(`office-visits-${from}-to-${to}.csv`, ['School Year', 'Date', 'Student', 'Grade', 'School', 'Check In', 'In Office', 'Time Out', 'Minutes', 'Examined By', 'Referred By', 'Reason for Visit', 'Treatment', 'Temperature', 'Disposition', 'Parent contacted', 'Notes'],
      shown().map(v => [v.schoolYear, fmtDate(v.date), v.studentName, v.grade, v.school, fmt12(v.checkIn), fmt12(v.inOffice), fmt12(v.timeOut), minsBetween(v.checkIn, v.timeOut), v.examinedBy, [v.referredBy, v.referredName].filter(Boolean).join(' · '), join(v.reasons), join(v.treatments), v.temp || '', v.disposition, v.parentContact || '', v.notes || '']));
    const row = e.target.closest('[data-cv-open]'); if (row) visitDetail(ctx, visits.find(v => v.id === row.dataset.cvOpen), kids);
  });
}
function checkOut(ctx, v, kids) {
  forms().then(F => F.formModal({ title: `Time out · ${v.studentName}`, subtitle: `Checked in ${fmt12(v.checkIn)}. Time out is recorded when you save.`, icon: 'log-out', env: { students: kids },
    form: { sections: [{ fields: [{ id: 'examinedBy', type: 'text', label: 'Examined by', required: true }, { id: 'temp', type: 'text', label: 'Temperature (°F)', placeholder: 'e.g. 98.6' },
      { id: 'treatments', type: 'checks', label: 'Treatment', required: true, options: TREATMENTS, span: 'sm:col-span-2' },
      { id: 'medGiven', type: 'text', label: 'Medication given (name & dose)', showIf: { id: 'treatments', in: ['Medication given'] }, span: 'sm:col-span-2' },
      { id: 'disposition', type: 'radio', label: 'Disposition', required: true, options: DISPOSITIONS, span: 'sm:col-span-2' },
      { id: 'parentContact', type: 'text', label: 'Parent contacted (who, how, time)', span: 'sm:col-span-2' }, { id: 'notes', type: 'textarea', label: 'Nurse notes', rows: 2, span: 'sm:col-span-2' }] }] },
    data: { examinedBy: v.examinedBy || ctx.me.name, disposition: 'RETURN CLASS' }, submit: 'Record time out', onSubmit: async d => {
      const out = nowHM();
      await updateDoc(dref(ctx, 'clinicVisits', v.id), { examinedBy: d.examinedBy, temp: d.temp || '', treatments: d.treatments || [], medGiven: d.medGiven || '', disposition: d.disposition, parentContact: d.parentContact || '', notes: d.notes || '', inOffice: v.inOffice || v.checkIn, timeOut: out, timeOutAt: Date.now(), status: 'done', log: arrayUnion(stamp(ctx, `Time out ${fmt12(out)} · ${d.disposition}`)) });
      if ((d.treatments || []).includes('Medication given') && d.medGiven) await addDoc(col(ctx, 'medLog'), { studentUid: v.studentUid, studentName: v.studentName, date: today(), time: out, schoolYear: schoolYear(), medication: d.medGiven, route: '', givenBy: ctx.me.name, visitId: v.id, createdBy: ctx.me.uid, createdAt: serverTimestamp(), log: [stamp(ctx, 'Given during office visit')] });
      if (/SENT HOME|PICKED|EMS/.test(d.disposition)) guardianUidsOf(ctx, [v.studentUid]).then(to => notify(ctx, { to, kind: 'system', title: `${v.studentName} left school from the health office`, body: `${d.disposition} at ${fmt12(out)} · ${join(v.reasons)}`, link: `/${ctx.slug}/record/${v.studentUid}/health` })).catch(() => {});
      toast(`${v.studentName}: ${d.disposition.toLowerCase()}`); return true;
    } }));
}
function visitDetail(ctx, v, kids) {
  const row = (k, val) => val ? `<div><dt class="text-[11px] uppercase tracking-wider text-gray-500">${k}</dt><dd class="text-sm text-gray-100 mt-0.5">${escapeHtml(val)}</dd></div>` : `<div><dt class="text-[11px] uppercase tracking-wider text-gray-500">${k}</dt><dd class="text-sm text-gray-600 mt-0.5">—</dd></div>`;
  const m = openModal({ size: 'lg', align: 'top', html: modalHeader({ title: escapeHtml(v.studentName), subtitle: `Office visit · ${fmtDate(v.date)}`, icon: 'stethoscope', tone: 'red' }) + modalBody(`
    <dl class="visit-sheet grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">${row('School Year', v.schoolYear)}${row('Date', fmtDate(v.date))}${row('School', v.school || ctx.tenant.name)}${row('Check In', fmt12(v.checkIn))}${row('In Office', fmt12(v.inOffice))}${row('Time Out', fmt12(v.timeOut))}
      ${row('Examined By', v.examinedBy)}${row('Referred By', [v.referredBy, v.referredName].filter(Boolean).join(' · '))}${row('Grade', v.grade ? String(v.grade) : '')}${row('Reason for Visit', join(v.reasons))}${row('Treatment', join(v.treatments))}${row('Disposition', v.disposition)}
      ${row('Temperature', v.temp ? v.temp + ' °F' : '')}${row('Medication given', v.medGiven)}${row('Parent contacted', v.parentContact)}</dl>
    ${v.complaint ? `<p class="text-sm text-gray-300 mt-4"><span class="text-gray-500">Complaint:</span> “${escapeHtml(v.complaint)}”</p>` : ''}${v.notes ? `<p class="text-sm text-gray-300 mt-2 whitespace-pre-wrap"><span class="text-gray-500">Notes:</span> ${escapeHtml(v.notes)}</p>` : ''}
    <h3 class="label mt-6">Timeline</h3>${timeline(v.log)}`) + modalFooter(`<button class="btn btn-ghost" data-del>${ico('trash-2', 'w-4 h-4')} Delete</button><span class="flex-1"></span><a class="btn btn-secondary" href="${buildUrl(`/${ctx.slug}/record/${v.studentUid}/health`)}">${ico('heart-pulse', 'w-4 h-4')} Health record</a>${v.status === 'done' ? '' : `<button class="btn btn-primary" data-out>${ico('log-out', 'w-4 h-4')} Time out</button>`}`) });
  m.$('[data-out]')?.addEventListener('click', () => { m.close(); checkOut(ctx, v, kids); });
  m.$('[data-del]').addEventListener('click', async () => { if (await confirmDialog({ title: 'Delete this visit?', confirmLabel: 'Delete', danger: true })) { await deleteDoc(dref(ctx, 'clinicVisits', v.id)).catch(ex => toast(friendlyError(ex), 'error')); m.close(); } });
  refreshIcons();
}
async function healthConditions(ctx, el, kids, t) {
  el.innerHTML = skeletonRows(3);
  const docs = (await getDocs(col(ctx, 'health'))).docs.map(d => ({ uid: d.id, ...d.data() }));
  if (!live(t)) return;
  const name = uid => displayNameOf(kids.find(s => s.uid === uid) || {}) || 'Student';
  const rows = docs.flatMap(h => [...(h.conditions || []).map(c => ({ uid: h.uid, kind: 'Condition', name: c.name, detail: c.notes || '', sev: '' })), ...(h.allergies || []).map(a => ({ uid: h.uid, kind: 'Allergy', name: a.name, detail: [a.reaction, a.epipen === 'Yes' ? 'EpiPen' : ''].filter(Boolean).join(' · '), sev: a.severity || '' }))]);
  const severe = rows.filter(r => /Severe|Life/.test(r.sev));
  let q = '';
  const draw = () => {
    const l = rows.filter(r => !q || `${name(r.uid)} ${r.name}`.toLowerCase().includes(q)).sort((a, b) => name(a.uid).localeCompare(name(b.uid)));
    el.querySelector('#hc-list').innerHTML = l.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Student</th><th>Grade</th><th>Type</th><th>Condition / allergy</th><th>Severity</th><th>Details</th></tr></thead><tbody>${l.map(r => `<tr data-hc="${escapeHtml(r.uid)}"><td class="text-white">${escapeHtml(name(r.uid))}</td><td>${escapeHtml(String(gradeOf(kids, r.uid)))}</td><td>${escapeHtml(r.kind)}</td><td>${escapeHtml(r.name)}</td><td>${r.sev ? badge(escapeHtml(r.sev), /Life|Severe/.test(r.sev) ? 'red' : 'amber') : ''}</td><td class="text-gray-400">${escapeHtml(r.detail)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="p-6">${emptyState({ icon: 'heart-pulse', title: 'No conditions on file', text: 'Add them from a student’s Health Info.' })}</div>`;
    refreshIcons();
  };
  el.innerHTML = `${severe.length ? `<div class="mb-5 p-4 rounded-xl border border-[#d03b3b]/40 bg-[#d03b3b]/10 flex gap-3">${ico('octagon-alert', 'w-5 h-5 st-critical shrink-0')}<div><div class="text-white">${plural(new Set(severe.map(s => s.uid)).size, 'student')} with severe or life-threatening allergies</div><div class="text-xs text-gray-300 mt-1">${severe.map(s => `${escapeHtml(name(s.uid))} (${escapeHtml(s.name)})`).join(' · ')}</div></div></div>` : ''}
    <section class="card overflow-hidden"><div class="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-white/[0.06]"><h2 class="text-white font-medium flex-1">Health conditions & allergies · ${plural(new Set(rows.map(r => r.uid)).size, 'student')}</h2><input type="search" id="hc-q" class="input !py-1.5 !w-48" placeholder="Search…" aria-label="Search"><button class="btn btn-secondary btn-sm" id="hc-csv">${ico('download', 'w-3.5 h-3.5')} CSV</button></div><div id="hc-list"></div></section>`;
  draw();
  el.addEventListener('input', e => { if (e.target.id === 'hc-q') { q = e.target.value.trim().toLowerCase(); draw(); } });
  el.addEventListener('click', e => { if (e.target.closest('#hc-csv')) return csv('health-conditions.csv', ['Student', 'Grade', 'Type', 'Name', 'Severity', 'Details'], rows.map(r => [name(r.uid), gradeOf(kids, r.uid), r.kind, r.name, r.sev, r.detail])); const r = e.target.closest('[data-hc]'); if (r) navigate(`/${ctx.slug}/record/${r.dataset.hc}/health`); });
}
async function medications(ctx, el, kids, t) {
  el.innerHTML = `<div id="md-supply"></div><div id="md-log"></div>`;
  // Student medicine on hand: count goes down with every dose given (logged).
  const box = $('#md-supply'), F = await forms();
  let supply = [];
  box.innerHTML = `<section class="card overflow-hidden mb-6"><div class="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-white/[0.06]"><div class="flex items-center gap-3 flex-1">${iconTile('pill', 'red')}<div><h2 class="text-white font-medium">Student medications on hand</h2><p class="text-xs text-gray-500">Doses left, schedule and expiration. “Give dose” logs it and counts down.</p></div></div><button class="btn btn-primary btn-sm" id="md-add">${ico('plus', 'w-3.5 h-3.5')} Medication</button></div><div id="md-sbody">${skeletonRows(2)}</div></section>`;
  const draw = () => {
    $('#md-sbody').innerHTML = supply.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Student</th><th>Medication</th><th>Dose</th><th>Schedule</th><th class="text-right">Doses left</th><th>Expires</th><th>Last given</th><th></th></tr></thead><tbody>${[...supply].sort((a, b) => (a.studentName || '').localeCompare(b.studentName || '')).map(s => { const low = Number(s.count) <= Number(s.lowAt || 5), exp = s.expires && daysUntil(s.expires) <= 30; return `<tr><td class="text-white">${refName('student', s.studentUid, s.studentName)}</td><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.dose || '')}</td><td>${escapeHtml(s.schedule || '')}${s.time ? ' · ' + fmt12(s.time) : ''}</td><td class="text-right tabular-nums ${low ? 'text-[#f08a8a]' : 'text-white'}">${Number(s.count) || 0}${low ? ' · low' : ''}</td><td class="${exp ? 'text-[#fcd34d]' : ''}">${fmtDate(s.expires)}</td><td class="text-[11px] text-gray-500">${escapeHtml(fmtStamp(s.lastGivenAt))}</td><td class="text-right whitespace-nowrap"><button class="btn btn-secondary btn-sm" data-md-give="${s.id}">${ico('syringe', 'w-3.5 h-3.5')} Give dose</button> <button class="btn-icon" data-md-edit="${s.id}" aria-label="Edit">${ico('pencil', 'w-4 h-4')}</button></td></tr>`; }).join('')}</tbody></table></div>` : `<div class="p-6">${emptyState({ icon: 'pill', title: 'No medications on file' })}</div>`;
    refreshIcons();
  };
  const fields = [{ id: 'students', type: 'students', label: 'Student', required: true }, { id: 'name', type: 'text', label: 'Medication', required: true }, { id: 'dose', type: 'text', label: 'Dose', required: true, placeholder: 'e.g. 200 mg / 1 tablet' },
    { id: 'route', type: 'select', label: 'Route', options: ['By mouth', 'Inhaled', 'Injection', 'Topical', 'Eye drops', 'Nasal', 'Other'] }, { id: 'schedule', type: 'select', label: 'When', options: ['Daily', 'As needed (PRN)', 'Before lunch', 'Emergency only', 'Other'] }, { id: 'time', type: 'time', label: 'Scheduled time' },
    { id: 'count', type: 'number', label: 'Doses on hand', required: true, min: 0, maxN: 1000 }, { id: 'lowAt', type: 'number', label: 'Warn at', min: 0, maxN: 100 }, { id: 'expires', type: 'date', label: 'Expires' }, { id: 'authorized', type: 'yesno', label: 'Doctor & parent authorization on file?' }];
  const edit = (s = null) => F.formModal({ title: s ? `Edit · ${s.name}` : 'Add a student medication', icon: 'pill', env: { students: kids }, form: { sections: [{ fields }] }, data: s ? { ...s, students: [{ uid: s.studentUid, name: s.studentName }] } : { count: 30, lowAt: 5, schedule: 'Daily', route: 'By mouth' }, onSubmit: async d => {
    const st = d.students[0], rec = { ...d, studentUid: st.uid, studentName: st.name, count: Number(d.count) || 0, lowAt: Number(d.lowAt) || 0, updatedAt: serverTimestamp() }; delete rec.students;
    if (s) await updateDoc(dref(ctx, 'medSupply', s.id), { ...rec, log: arrayUnion(stamp(ctx, `Edited · ${s.count} → ${rec.count} doses`)) }); else await addDoc(col(ctx, 'medSupply'), { ...rec, createdAt: serverTimestamp(), log: [stamp(ctx, `Received · ${rec.count} doses`)] });
    toast('Saved'); return true;
  } });
  unsubs.push(onSnapshot(col(ctx, 'medSupply'), s => { supply = s.docs.map(d => ({ id: d.id, ...d.data() })); if (live(t)) draw(); }));
  box.addEventListener('click', async e => {
    if (e.target.closest('#md-add')) return edit();
    const ed = e.target.closest('[data-md-edit]'); if (ed) return edit(supply.find(x => x.id === ed.dataset.mdEdit));
    const g = e.target.closest('[data-md-give]');
    if (g) {
      const s = supply.find(x => x.id === g.dataset.mdGive); if ((Number(s.count) || 0) <= 0) return toast('None left — ask the family for more.', 'error');
      withBusy(g, '…', async () => { const tm = nowHM(); try {
        await updateDoc(dref(ctx, 'medSupply', s.id), { count: increment(-1), lastGivenAt: Date.now(), log: arrayUnion(stamp(ctx, `Dose given at ${fmt12(tm)} · ${Number(s.count) - 1} left`)) });
        await addDoc(col(ctx, 'medLog'), { studentUid: s.studentUid, studentName: s.studentName, date: today(), time: tm, schoolYear: schoolYear(), medication: s.name, dose: s.dose || '', route: s.route || '', givenBy: ctx.me.name, supplyId: s.id, createdBy: ctx.me.uid, createdAt: serverTimestamp(), log: [stamp(ctx, `Given at ${fmt12(tm)}`)] });
        toast(`${s.name} given to ${s.studentName}`);
      } catch (ex) { toast(friendlyError(ex), 'error'); } });
    }
  });
  return logbook(ctx, $('#md-log'), { name: 'medLog', title: 'Medication administration log', icon: 'clipboard-list', tone: 'red', addLabel: 'Log a dose',
    fields: () => [{ id: 'students', type: 'students', label: 'Student', required: true }, { id: 'medication', type: 'text', label: 'Medication', required: true }, { id: 'dose', type: 'text', label: 'Dose' }, { id: 'route', type: 'select', label: 'Route', options: ['By mouth', 'Inhaled', 'Injection', 'Topical', 'Eye drops', 'Nasal', 'Other'] }, { id: 'date', type: 'date', label: 'Date', required: true }, { id: 'time', type: 'time', label: 'Time given', required: true }, { id: 'givenBy', type: 'text', label: 'Given by', required: true }, { id: 'notes', type: 'text', label: 'Notes', span: 'sm:col-span-2' }],
    defaults: () => ({ givenBy: ctx.me.name, route: 'By mouth' }),
    cols: [['Date', r => fmtDate(r.date)], ['Time', r => fmt12(r.time)], ['Student', r => `<span class="text-white">${refName('student', r.studentUid, r.studentName)}</span>`], ['Medication', r => escapeHtml(r.medication || '')], ['Dose', r => escapeHtml(r.dose || '')], ['Route', r => escapeHtml(r.route || '')], ['Given by', r => escapeHtml(r.givenBy || '')]] });
}

// ═══════════════════════════════════════════════════════════════
// COUNSELING & SPED
// ═══════════════════════════════════════════════════════════════
async function counselingView(ctx, el, tab, t) {
  tab = tab || 'schedule';
  const kids = await students(ctx);
  if (!live(t)) return;
  const iep = kids.filter(s => s.iep), p504 = kids.filter(s => s.plan504), ell = kids.filter(s => s.ell);
  el.innerHTML = `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">${kpi('IEP', iep.length)}${kpi('504 plans', p504.length)}${kpi('ELL', ell.length)}${kpi('Credit check: behind', '<span id="cs-behind">…</span>')}</div>
    ${subTabs(ctx, 'counseling', [['schedule', 'Scheduling', 'calendar-range'], ['caseload', 'Caseload', 'users'], ['sessions', 'Sessions', 'messages-square'], ['credits', 'Graduation credits', 'graduation-cap'], ['meetings', 'IEP / 504 meetings', 'calendar-check']], tab)}<div id="cs-body"></div>`;
  const body = $('#cs-body');
  // Credits earned vs. expected (6 per completed high-school year).
  const hist = (await getDocs(col(ctx, 'academicHistory')).catch(() => ({ docs: [] }))).docs.map(d => d.data());
  const credits = {}; hist.forEach(h => { if (!['F', 'NC', 'W'].includes(String(h.finalGrade || '').toUpperCase())) credits[h.studentUid] = (credits[h.studentUid] || 0) + (Number(h.credits) || 0); });
  const hs = kids.filter(s => Number(s.gradeLevel) >= 9).map(s => ({ ...s, earned: credits[s.uid] || 0, expected: (Number(s.gradeLevel) - 9) * 6 }));
  const behind = hs.filter(s => s.earned < s.expected);
  if (!live(t)) return; // the person moved on while this loaded
  $('#cs-behind').textContent = behind.length;
  $('#wk-actions').innerHTML = `<button class="btn btn-primary" id="cs-new">${ico('plus', 'w-4 h-4')} Log a session</button>`;
  refreshIcons();
  const sessions = { name: 'counselingSessions', title: 'Counseling sessions', icon: 'messages-square', tone: 'blue', addLabel: 'Log a session', hint: 'Confidential — counselors and SPED staff only.',
    fields: () => [{ id: 'students', type: 'students', label: 'Student', required: true }, { id: 'date', type: 'date', label: 'Date', required: true }, { id: 'time', type: 'time', label: 'Check in', required: true }, { id: 'timeOut', type: 'time', label: 'Check out' },
      { id: 'type', type: 'select', label: 'Type', required: true, options: ['Academic', 'College & career', 'Schedule change', 'Social-emotional', 'Crisis', 'Attendance', 'Parent conference', 'Group session', 'Other'] },
      { id: 'referredBy', type: 'select', label: 'Referred by', options: ['Self', 'Teacher', 'Parent', 'Administrator', 'Nurse', 'Other'] }, { id: 'notes', type: 'textarea', label: 'Notes', rows: 3, span: 'sm:col-span-2' }, { id: 'followUp', type: 'date', label: 'Follow up on' }, { id: 'parentContacted', type: 'yesno', label: 'Parent contacted?' }],
    cols: [['Date', r => fmtDate(r.date)], ['Check in', r => fmt12(r.time)], ['Check out', r => fmt12(r.timeOut)], ['Student', r => `<span class="text-white">${refName('student', r.studentUid, r.studentName)}</span>`], ['Type', r => escapeHtml(r.type || '')], ['Referred by', r => escapeHtml(r.referredBy || '')], ['Follow up', r => { const d = daysUntil(r.followUp); return r.followUp ? `<span class="${d !== null && d <= 0 ? 'text-[#fcd34d]' : ''}">${fmtDate(r.followUp)}</span>` : ''; }]] };
  $('#cs-new').addEventListener('click', async () => { if (tab !== 'sessions') return navigate(`/${ctx.slug}/work/counseling/sessions`); });
  if (tab === 'schedule') return scheduler(ctx, body, t);
  if (tab === 'sessions') { const lb = await logbook(ctx, body, sessions); $('#cs-new').onclick = () => lb.edit(); return; }
  if (tab === 'meetings') return logbook(ctx, body, { name: 'planMeetings', title: 'IEP / 504 meetings', icon: 'calendar-check', tone: 'blue', addLabel: 'Schedule a meeting', from: '2000-01-01',
    fields: () => [{ id: 'students', type: 'students', label: 'Student', required: true }, { id: 'plan', type: 'chips', label: 'Plan', required: true, options: ['IEP', '504', 'ELL', 'Other'] }, { id: 'kind', type: 'select', label: 'Meeting', required: true, options: ['Annual review', 'Initial eligibility', 'Re-evaluation', 'Amendment', 'Transition', 'Other'] },
      { id: 'date', type: 'date', label: 'Date', required: true }, { id: 'time', type: 'time', label: 'Time' }, { id: 'attendees', type: 'text', label: 'Attendees', span: 'sm:col-span-2' }, { id: 'status', type: 'chips', label: 'Status', options: ['Scheduled', 'Held', 'Rescheduled', 'Cancelled'] }, { id: 'outcome', type: 'textarea', label: 'Outcome / notes', rows: 2, span: 'sm:col-span-2' }],
    defaults: () => ({ status: 'Scheduled', plan: 'IEP' }), filter: () => true,
    cols: [['Date', r => fmtDate(r.date)], ['Time', r => fmt12(r.time)], ['Student', r => `<span class="text-white">${refName('student', r.studentUid, r.studentName)}</span>`], ['Plan', r => escapeHtml(r.plan || '')], ['Meeting', r => escapeHtml(r.kind || '')], ['Status', r => badge(escapeHtml(r.status || ''), r.status === 'Held' ? 'green' : r.status === 'Cancelled' ? 'muted' : 'blue')]] });
  if (tab === 'credits') {
    body.innerHTML = `<section class="card overflow-hidden"><div class="px-5 py-4 border-b border-white/[0.06]"><h2 class="text-white font-medium">Graduation credit check</h2><p class="text-xs text-gray-500">Credits earned from Academic History vs. expected (6 per completed year of high school, 24 to graduate).</p></div>
      ${hs.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Student</th><th>Grade</th><th class="text-right">Earned</th><th class="text-right">Expected</th><th>Progress to 24</th><th>Status</th></tr></thead><tbody>${[...hs].sort((a, b) => (a.earned - a.expected) - (b.earned - b.expected)).map(s => `<tr data-go="${s.uid}"><td class="text-white">${refName('student', s.uid, displayNameOf(s))}</td><td>${escapeHtml(String(s.gradeLevel))}</td><td class="text-right tabular-nums">${s.earned}</td><td class="text-right tabular-nums">${s.expected}</td><td><span class="block h-2 w-32 rounded bg-white/[0.06] overflow-hidden"><span class="block h-full ${s.earned < s.expected ? 'bg-[#d03b3b]' : 'bg-[#0ca30c]'}" style="width:${Math.min(100, s.earned / 24 * 100)}%"></span></span></td><td>${s.earned < s.expected ? badge(`${s.expected - s.earned} behind`, 'red') : badge('On track', 'green')}</td></tr>`).join('')}</tbody></table></div>` : `<div class="p-6">${emptyState({ icon: 'graduation-cap', title: 'No high-school students yet' })}</div>`}</section>`;
    body.addEventListener('click', e => { const r = e.target.closest('[data-go]'); if (r) navigate(`/${ctx.slug}/record/${r.dataset.go}/graduation`); });
    return refreshIcons();
  }
  const rows = kids.filter(s => s.iep || s.plan504 || s.ell);
  body.innerHTML = `<section class="card overflow-hidden"><div class="px-5 py-4 border-b border-white/[0.06]"><h2 class="text-white font-medium">Caseload · ${plural(rows.length, 'student')}</h2></div>${rows.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Student</th><th>ID</th><th>Grade</th><th>Plans</th><th class="text-right">Credits</th></tr></thead><tbody>${rows.map(s => `<tr data-go="${s.uid}"><td class="text-white">${refName('student', s.uid, displayNameOf(s))}</td><td class="font-mono text-xs">${escapeHtml(s.studentNumber || '')}</td><td>${escapeHtml(String(s.gradeLevel ?? ''))}</td><td>${[s.iep ? badge('IEP', 'violet') : '', s.plan504 ? badge('504', 'blue') : '', s.ell ? badge('ELL', 'muted') : ''].join(' ')}</td><td class="text-right tabular-nums">${credits[s.uid] || 0}</td></tr>`).join('')}</tbody></table></div>` : `<div class="p-6">${emptyState({ icon: 'users', title: 'No students on a plan', text: 'Mark IEP / 504 / ELL from a student’s Services tab.' })}</div>`}</section>`;
  body.addEventListener('click', e => { const r = e.target.closest('[data-go]'); if (r) navigate(`/${ctx.slug}/record/${r.dataset.go}/services`); });
  refreshIcons();
}

// ═══════════════════════════════════════════════════════════════
// FRONT OFFICE & REGISTRAR
// ═══════════════════════════════════════════════════════════════
async function officeView(ctx, el, tab, t) {
  tab = tab || 'find';
  const kids = await students(ctx);
  // Only today's absences / tardies — never every "Present" mark (that's thousands of reads at a big school).
  const att = await (await import('./sis.js' + BUILD)).dayAttendance(ctx, today()).then(x => x.recs).catch(() => []);
  if (!live(t)) return;
  const absent = att.filter(a => a.code && a.code !== 'P'), tardy = att.filter(a => a.code === 'T');
  const newKids = kids.filter(s => ms(s.createdAt) > Date.now() - 30 * 86400000);
  const pending = (await getDocs(query(col(ctx, 'students'), where('status', '==', 'pending'))).catch(() => ({ docs: [] }))).size;
  el.innerHTML = `<div class="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">${kpi('Enrolled', kids.length)}${kpi('Absent today', new Set(absent.filter(a => a.code !== 'T').map(a => a.studentUid)).size, absent.length ? 'bad' : 'good')}${kpi('Tardy today', new Set(tardy.map(a => a.studentUid)).size)}${kpi('New this month', newKids.length)}${kpi('Waiting for approval', pending, pending ? 'bad' : '')}</div>
    ${subTabs(ctx, 'office', [['find', 'Find a student', 'search'], ['late', 'Late sign-in', 'alarm-clock'], ['pickups', 'Pickups & dismissal', 'shield-check'], ['desk', 'Sign in / out log', 'door-open'], ['attendance', 'Today’s attendance', 'calendar-check'], ['enroll', 'Enrollment', 'user-plus'], ['contacts', 'Parent contacts', 'phone'], ['inventory', 'Inventory', 'boxes']], tab)}<div id="of-body"></div>`;
  const body = $('#of-body');
  if (tab === 'find') return findStudentView(ctx, body, kids, t);
  if (tab === 'late') return lateSignIn(ctx, body, kids, t);
  if (tab === 'pickups') return pickups(ctx, body, kids, t);
  if (tab === 'desk') return logbook(ctx, body, { name: 'frontOffice', title: 'Sign in / sign out', icon: 'door-open', tone: 'teal', addLabel: 'New sign in / out', hint: 'Late arrivals, early dismissals and visitors — times are recorded automatically.', from: today(),
    fields: () => [{ id: 'kind', type: 'chips', label: 'Type', required: true, options: ['Late arrival', 'Early dismissal', 'Visitor', 'Volunteer', 'Return to campus'] }, { id: 'students', type: 'students', label: 'Student', showIf: { id: 'kind', in: ['Late arrival', 'Early dismissal', 'Return to campus'] } },
      { id: 'visitor', type: 'text', label: 'Visitor name', showIf: { id: 'kind', in: ['Visitor', 'Volunteer'] } }, { id: 'date', type: 'date', label: 'Date', required: true }, { id: 'time', type: 'time', label: 'Time in / out', required: true },
      { id: 'reason', type: 'select', label: 'Reason', options: ['Appointment (medical)', 'Appointment (dental)', 'Illness', 'Family emergency', 'Overslept / traffic', 'Bus late', 'Court / legal', 'Meeting', 'Delivery', 'Other'] },
      { id: 'by', type: 'text', label: 'Signed out / dropped off by', placeholder: 'Parent or guardian name' }, { id: 'idChecked', type: 'yesno', label: 'Photo ID checked?' }, { id: 'excused', type: 'yesno', label: 'Excused?' }, { id: 'notes', type: 'text', label: 'Notes', span: 'sm:col-span-2' }],
    defaults: () => ({ kind: 'Late arrival', idChecked: 'Yes' }),
    detailTitle: r => r.studentName || r.visitor || r.kind,
    cols: [['Time', r => fmt12(r.time)], ['Date', r => fmtDate(r.date)], ['Type', r => badge(escapeHtml(r.kind || ''), /Late/.test(r.kind) ? 'amber' : /Early/.test(r.kind) ? 'blue' : 'muted')], ['Who', r => `<span class="text-white">${r.studentUid ? refName('student', r.studentUid, r.studentName) : escapeHtml(r.visitor || '')}</span>`], ['Reason', r => escapeHtml(r.reason || '')], ['By', r => escapeHtml(r.by || '')], ['ID', r => escapeHtml(r.idChecked || '')], ['Excused', r => escapeHtml(r.excused || '')]] });
  if (tab === 'contacts') return logbook(ctx, body, { name: 'parentContacts', title: 'Parent contact log', icon: 'phone', tone: 'teal', addLabel: 'Log a contact',
    fields: () => [{ id: 'students', type: 'students', label: 'Student', required: true }, { id: 'date', type: 'date', label: 'Date', required: true }, { id: 'time', type: 'time', label: 'Time', required: true }, { id: 'who', type: 'text', label: 'Parent / guardian', required: true },
      { id: 'method', type: 'select', label: 'How', options: ['Phone call', 'Voicemail', 'Email', 'Text / app', 'In person', 'Letter home'] }, { id: 'reason', type: 'select', label: 'Reason', options: ['Attendance', 'Enrollment / records', 'Health', 'Behavior', 'Transportation', 'Billing / lunch', 'General'] }, { id: 'outcome', type: 'textarea', label: 'Outcome', rows: 2, span: 'sm:col-span-2' }],
    cols: [['Date', r => fmtDate(r.date)], ['Time', r => fmt12(r.time)], ['Student', r => `<span class="text-white">${refName('student', r.studentUid, r.studentName)}</span>`], ['Contact', r => escapeHtml(r.who || '')], ['How', r => escapeHtml(r.method || '')], ['Reason', r => escapeHtml(r.reason || '')]] });
  if (tab === 'inventory') return inventory(ctx, body, 'office', { title: 'Office supplies', categories: ['Paper & printing', 'Forms', 'Visitor badges', 'Equipment', 'Other'] });
  if (tab === 'enroll') {
    body.innerHTML = `<section class="card overflow-hidden"><div class="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-white/[0.06]"><h2 class="text-white font-medium flex-1">Enrolled in the last 30 days</h2><a class="btn btn-primary btn-sm" href="${buildUrl(`/${ctx.slug}/${ctx.isAdmin ? 'admin/' : ''}students`)}">${ico('user-plus', 'w-3.5 h-3.5')} Enroll a student</a><button class="btn btn-secondary btn-sm" id="en-csv">${ico('download', 'w-3.5 h-3.5')} Roster CSV</button></div>
      ${newKids.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Enrolled</th><th>Student</th><th>ID</th><th>Grade</th><th>Courses</th><th>Contacts</th></tr></thead><tbody>${newKids.sort((a, b) => ms(b.createdAt) - ms(a.createdAt)).map(s => `<tr data-go="${s.uid}"><td>${escapeHtml(fmtStamp(s.createdAt))}</td><td class="text-white">${refName('student', s.uid, displayNameOf(s))}</td><td class="font-mono text-xs">${escapeHtml(s.studentNumber || '')}</td><td>${escapeHtml(String(s.gradeLevel ?? ''))}</td><td>${(s.enrolledCourseIds || []).length}</td><td>${(s.contacts || []).length ? badge('On file', 'green') : badge('Missing', 'red')}</td></tr>`).join('')}</tbody></table></div>` : `<div class="p-6">${emptyState({ icon: 'user-plus', title: 'No new students this month' })}</div>`}</section>`;
    body.addEventListener('click', e => { const r = e.target.closest('[data-go]'); if (r) navigate(`/${ctx.slug}/record/${r.dataset.go}/info`); if (e.target.closest('#en-csv')) csv('enrollment.csv', ['Student ID', 'Name', 'Grade', 'Enrolled', 'Contacts'], kids.map(s => [s.studentNumber || '', displayNameOf(s), s.gradeLevel ?? '', fmtStamp(s.createdAt), (s.contacts || []).length])); });
    return refreshIcons();
  }
  // Today's attendance
  const byStudent = {}; absent.forEach(a => { (byStudent[a.studentUid] ||= { name: a.studentName, list: [] }).list.push(a); });
  body.innerHTML = `<section class="card overflow-hidden"><div class="px-5 py-4 border-b border-white/[0.06]"><h2 class="text-white font-medium">Absences & tardies today · ${plural(Object.keys(byStudent).length, 'student')}</h2></div>${Object.keys(byStudent).length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Student</th><th>Classes</th><th>Codes</th><th>Notes</th></tr></thead><tbody>${Object.entries(byStudent).map(([uid, x]) => `<tr data-go="${uid}"><td class="text-white">${escapeHtml(x.name || '')}</td><td>${escapeHtml(x.list.map(a => a.courseTitle).join(', '))}</td><td>${x.list.map(a => badge(escapeHtml(a.code), a.code === 'T' ? 'amber' : 'red')).join(' ')}</td><td class="text-gray-400">${escapeHtml(x.list.map(a => a.note).filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table></div>` : `<div class="p-6">${emptyState({ icon: 'calendar-check', tone: 'green', title: 'No absences recorded yet today' })}</div>`}</section>`;
  body.addEventListener('click', e => { const r = e.target.closest('[data-go]'); if (r) navigate(`/${ctx.slug}/record/${r.dataset.go}/attendance`); });
  refreshIcons();
}

// ═══════════════════════════════════════════════════════════════
// FOOD SERVICE — lunch accounts, point of sale, meals served
// ═══════════════════════════════════════════════════════════════
const PRICE = { Paid: 3.25, Reduced: 0.40, Free: 0, 'Universal / CEP': 0 };
async function foodView(ctx, el, tab, t) {
  // Only Food Service staff charge students; everyone else (e.g. administrators) gets a read-only view.
  const canSell = ownAreas(ctx).includes('food');
  tab = tab || (canSell ? 'pos' : 'accounts');
  if (!canSell && tab === 'pos') tab = 'accounts';
  const kids = await students(ctx);
  if (!live(t)) return;
  let accts = {}, tx = [];
  el.innerHTML = `${canSell ? '' : `<div class="mb-5 p-3 rounded-xl border border-white/[0.08] bg-white/[0.02] text-sm text-gray-300 flex gap-2">${ico('eye', 'w-4 h-4 shrink-0 mt-0.5 text-gray-400')}<span>View only. Serving meals and taking deposits is done by Food Service staff. An administrator or IT can assign this workspace under IT &amp; Data → Permissions.</span></div>`}
    <div id="fd-kpi" class="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6"></div>${subTabs(ctx, 'food', [...(canSell ? [['pos', 'Serve a meal', 'utensils']] : []), ['accounts', 'Lunch accounts', 'wallet'], ['tx', 'Transactions', 'receipt'], ['inventory', 'Inventory', 'boxes']], tab)}<div id="fd-body"></div>`;
  const bal = uid => Number(accts[uid]?.balance || 0);
  const status = s => s.lunch || 'Paid';
  const kpis = () => { const tt = tx.filter(x => x.date === today()); const meals = tt.filter(x => x.kind === 'meal'); $('#fd-kpi').innerHTML = kpi('Meals served today', meals.length) + kpi('Free / reduced today', meals.filter(m => m.status !== 'Paid').length) + kpi('Sales today', money(meals.reduce((a, m) => a + (m.amount || 0), 0))) + kpi('Deposits today', money(tt.filter(x => x.kind === 'deposit').reduce((a, m) => a + (m.amount || 0), 0))) + kpi('Negative balances', kids.filter(s => bal(s.uid) < 0).length, kids.some(s => bal(s.uid) < 0) ? 'bad' : 'good'); };
  unsubs.push(onSnapshot(col(ctx, 'lunchAccounts'), s => { accts = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); kpis(); draw(); }));
  unsubs.push(onSnapshot(col(ctx, 'lunchTx'), s => { tx = s.docs.map(d => ({ id: d.id, ...d.data() })); kpis(); draw(); }));
  const body = $('#fd-body');
  if (tab === 'inventory') return inventory(ctx, body, 'food', { title: 'Kitchen inventory', categories: ['Produce', 'Dairy', 'Frozen', 'Dry goods', 'Beverages', 'Paper & utensils', 'Equipment'] });
  const post = async (s, kind, amount, meal = '') => {
    const now = new Date(), uid = s.uid, delta = kind === 'meal' ? -amount : amount;
    await setDoc(dref(ctx, 'lunchAccounts', uid), { studentUid: uid, studentName: displayNameOf(s), balance: increment(delta), updatedAt: serverTimestamp() }, { merge: true });
    await addDoc(col(ctx, 'lunchTx'), { studentUid: uid, studentName: displayNameOf(s), kind, meal, status: status(s), amount, balanceAfter: bal(uid) + delta, date: today(), time: nowHM(now), at: now.getTime(), schoolYear: schoolYear(), by: ctx.me.uid, byName: ctx.me.name });
  };
  let q = '';
  function draw() {
    if (!body.isConnected) return;
    if (tab === 'pos') {
      const l = kids.filter(s => !q || `${displayNameOf(s)} ${s.studentNumber || ''}`.toLowerCase().includes(q)).slice(0, 40);
      const served = new Set(tx.filter(x => x.date === today() && x.kind === 'meal').map(x => `${x.studentUid}|${x.meal}`));
      body.innerHTML = `<div class="flex flex-wrap gap-3 mb-4"><input id="fd-q" type="search" class="input flex-1 min-w-[220px]" placeholder="Type a name or student ID…" value="${escapeHtml(q)}" aria-label="Find student"><select id="fd-meal" class="input !w-auto" data-icon="utensils" aria-label="Meal">${['Lunch', 'Breakfast', 'Snack'].map(m => `<option>${m}</option>`).join('')}</select></div>
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">${l.map(s => { const b = bal(s.uid), p = PRICE[status(s)] ?? PRICE.Paid; return `<div class="card p-4"><div class="flex items-center gap-3">${avatar(displayNameOf(s))}<div class="flex-1 min-w-0"><div class="text-white truncate">${escapeHtml(displayNameOf(s))}</div><div class="text-[11px] text-gray-500">${escapeHtml(s.studentNumber || '')} · ${escapeHtml(status(s))}</div></div><div class="text-right"><div class="text-[10px] text-gray-500">Balance</div><div class="tabular-nums ${b < 0 ? 'text-[#f08a8a]' : 'text-white'}">${money(b)}</div></div></div>
          <div class="flex gap-2 mt-3"><button class="btn btn-primary btn-sm flex-1" data-serve="${s.uid}" ${served.has(`${s.uid}|${$('#fd-meal')?.value || 'Lunch'}`) ? 'disabled' : ''}>${ico('utensils', 'w-3.5 h-3.5')} Serve · ${money(p)}</button><button class="btn btn-secondary btn-sm" data-deposit="${s.uid}">${ico('plus', 'w-3.5 h-3.5')} Deposit</button></div></div>`; }).join('')}</div>`;
      const qi = $('#fd-q'); qi.focus(); qi.setSelectionRange(q.length, q.length);
    } else if (tab === 'accounts') {
      body.innerHTML = `<section class="card overflow-hidden"><div class="flex items-center gap-3 px-5 py-4 border-b border-white/[0.06]"><h2 class="text-white font-medium flex-1">Lunch accounts</h2><button class="btn btn-secondary btn-sm" id="fd-csv">${ico('download', 'w-3.5 h-3.5')} CSV</button></div><div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Student</th><th>ID</th><th>Meal status</th><th class="text-right">Balance</th><th>Last activity</th><th></th></tr></thead><tbody>${[...kids].sort((a, b) => bal(a.uid) - bal(b.uid)).map(s => `<tr><td class="text-white">${refName('student', s.uid, displayNameOf(s))}</td><td class="font-mono text-xs">${escapeHtml(s.studentNumber || '')}</td><td>${badge(escapeHtml(status(s)), status(s) === 'Paid' ? 'muted' : 'green')}</td><td class="text-right tabular-nums ${bal(s.uid) < 0 ? 'text-[#f08a8a]' : bal(s.uid) < 5 ? 'text-[#fcd34d]' : ''}">${money(bal(s.uid))}</td><td class="text-[11px] text-gray-500">${escapeHtml(fmtStamp(accts[s.uid]?.updatedAt))}</td><td class="text-right">${canSell ? `<button class="btn btn-secondary btn-sm" data-deposit="${s.uid}">${ico('plus', 'w-3.5 h-3.5')} Deposit</button>` : ''}</td></tr>`).join('')}</tbody></table></div></section>`;
    } else {
      const l = [...tx].sort((a, b) => b.at - a.at).slice(0, 300);
      body.innerHTML = `<section class="card overflow-hidden"><div class="px-5 py-4 border-b border-white/[0.06]"><h2 class="text-white font-medium">Transactions</h2></div>${l.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Date</th><th>Time</th><th>Student</th><th>Type</th><th>Status</th><th class="text-right">Amount</th><th class="text-right">Balance after</th><th>By</th></tr></thead><tbody>${l.map(x => `<tr><td>${fmtDate(x.date)}</td><td>${fmt12(x.time)}</td><td class="text-white">${refName('student', x.studentUid, x.studentName)}</td><td>${escapeHtml(x.kind === 'meal' ? x.meal : 'Deposit')}</td><td>${escapeHtml(x.status || '')}</td><td class="text-right tabular-nums ${x.kind === 'deposit' ? 'text-[#6ee06e]' : ''}">${x.kind === 'deposit' ? '+' : '−'}${money(x.amount)}</td><td class="text-right tabular-nums">${money(x.balanceAfter)}</td><td>${escapeHtml(x.byName || '')}</td></tr>`).join('')}</tbody></table></div>` : `<div class="p-6">${emptyState({ icon: 'receipt', title: 'No transactions yet' })}</div>`}</section>`;
    }
    refreshIcons();
  }
  draw();
  body.addEventListener('input', e => { if (e.target.id === 'fd-q') { q = e.target.value.trim().toLowerCase(); draw(); } });
  body.addEventListener('change', e => { if (e.target.id === 'fd-meal') draw(); });
  body.addEventListener('click', async e => {
    const sv = canSell && e.target.closest('[data-serve]');
    if (sv) { const s = kids.find(x => x.uid === sv.dataset.serve), meal = $('#fd-meal')?.value || 'Lunch'; const amt = meal === 'Breakfast' ? Math.min(PRICE[status(s)] ?? 2, 2) : (PRICE[status(s)] ?? PRICE.Paid); return withBusy(sv, '…', async () => { try { await post(s, 'meal', amt, meal); toast(`${meal} served to ${displayNameOf(s)}`); } catch (ex) { toast(friendlyError(ex), 'error'); } }); }
    const dp = canSell && e.target.closest('[data-deposit]');
    if (dp) { const s = kids.find(x => x.uid === dp.dataset.deposit); const F = await forms(); return F.formModal({ title: `Deposit · ${displayNameOf(s)}`, subtitle: `Balance ${money(bal(s.uid))}`, icon: 'wallet', form: { sections: [{ fields: [{ id: 'amount', type: 'number', label: 'Amount ($)', required: true, min: 0.01, maxN: 500 }, { id: 'method', type: 'select', label: 'Paid by', options: ['Cash', 'Check', 'Online', 'Other'] }] }] }, data: { amount: 20, method: 'Cash' }, submit: 'Add deposit', onSubmit: async d => { await post(s, 'deposit', Number(d.amount)); toast('Deposit added'); return true; } }); }
    if (e.target.closest('#fd-csv')) csv('lunch-accounts.csv', ['Student ID', 'Student', 'Meal status', 'Balance'], kids.map(s => [s.studentNumber || '', displayNameOf(s), status(s), bal(s.uid).toFixed(2)]));
  });
}

// ═══════════════════════════════════════════════════════════════
// TRANSPORTATION
// ═══════════════════════════════════════════════════════════════
async function transportView(ctx, el, tab, t) {
  tab = tab || 'buses';
  const kids = await students(ctx);
  if (!live(t)) return;
  const buses = {}; kids.forEach(s => ['am', 'pm'].forEach(leg => { const b = s.bus?.[leg]?.bus; if (b) { const x = (buses[b] ||= { bus: b, am: 0, pm: 0, routes: new Set(), driver: '' }); x[leg]++; if (s.bus[leg].route) x.routes.add(s.bus[leg].route); if (s.bus.driver) x.driver = s.bus.driver; } }));
  const riders = kids.filter(s => s.bus?.am?.bus || s.bus?.pm?.bus).length;
  el.innerHTML = `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">${kpi('Buses', Object.keys(buses).length)}${kpi('Riders', riders)}${kpi('Walkers / car riders', kids.length - riders)}${kpi('Bus log today', '<span id="tr-today">…</span>')}</div>
    ${subTabs(ctx, 'transport', [['buses', 'Buses', 'bus'], ['log', 'Bus log', 'clipboard-list'], ['inventory', 'Inventory', 'boxes']], tab)}<div id="tr-body"></div>`;
  getDocs(query(col(ctx, 'busLog'), where('date', '==', today()))).then(s => { const x = $('#tr-today'); if (x) x.textContent = s.size; }).catch(() => {});
  const body = $('#tr-body');
  if (tab === 'log') return logbook(ctx, body, { name: 'busLog', title: 'Bus log', icon: 'bus', tone: 'amber', addLabel: 'Log an event', students: true,
    fields: () => [{ id: 'bus', type: 'text', label: 'Bus #', required: true }, { id: 'date', type: 'date', label: 'Date', required: true }, { id: 'time', type: 'time', label: 'Time', required: true }, { id: 'leg', type: 'chips', label: 'Run', options: ['AM', 'PM', 'Field trip', 'Activity'] },
      { id: 'kind', type: 'select', label: 'Event', required: true, options: ['Late arrival', 'Late departure', 'Breakdown', 'Accident', 'Student behavior', 'Student left on bus', 'Missed stop', 'Substitute driver', 'Inspection', 'Fuel / mileage', 'Other'] },
      { id: 'minutesLate', type: 'number', label: 'Minutes late', min: 0, maxN: 300 }, { id: 'students', type: 'students', label: 'Student involved (optional)' }, { id: 'mileage', type: 'number', label: 'Odometer / mileage', min: 0, maxN: 9999999 }, { id: 'notes', type: 'textarea', label: 'Details', rows: 2, span: 'sm:col-span-2' }],
    defaults: () => ({ leg: new Date().getHours() < 12 ? 'AM' : 'PM' }),
    cols: [['Date', r => fmtDate(r.date)], ['Time', r => fmt12(r.time)], ['Bus', r => `<span class="font-mono text-white">${escapeHtml(r.bus || '')}</span>`], ['Run', r => escapeHtml(r.leg || '')], ['Event', r => escapeHtml(r.kind || '')], ['Late', r => r.minutesLate ? `${r.minutesLate} min` : ''], ['Student', r => escapeHtml(r.studentName || '')]] });
  if (tab === 'inventory') return inventory(ctx, body, 'transport', { title: 'Transportation inventory', categories: ['Parts', 'Tires', 'Fluids', 'Safety equipment', 'First aid', 'Radios', 'Other'], assign: true });
  const list = Object.values(buses).sort((a, b) => String(a.bus).localeCompare(String(b.bus), undefined, { numeric: true }));
  body.innerHTML = `<section class="card overflow-hidden"><div class="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-white/[0.06]"><h2 class="text-white font-medium flex-1">Buses & riders</h2>${ctx.can('records') ? `<a class="btn btn-secondary btn-sm" href="${buildUrl(`/${ctx.slug}/office/busing`)}">${ico('route', 'w-3.5 h-3.5')} Bus routes & stops</a>` : ''}</div>
    ${list.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Bus #</th><th>Routes</th><th>Driver</th><th class="text-right">AM riders</th><th class="text-right">PM riders</th></tr></thead><tbody>${list.map(b => `<tr><td class="font-mono text-white">${escapeHtml(b.bus)}</td><td>${escapeHtml([...b.routes].join(', '))}</td><td>${escapeHtml(b.driver)}</td><td class="text-right tabular-nums">${b.am}</td><td class="text-right tabular-nums">${b.pm}</td></tr>`).join('')}</tbody></table></div>` : `<div class="p-6">${emptyState({ icon: 'bus', title: 'No bus assignments yet', text: 'Assign buses from Student Info → Busing or Bulk updates.' })}</div>`}</section>`;
  refreshIcons();
}

// ═══════════════════════════════════════════════════════════════
// LIBRARY & DEVICES — numbered items, check out / check in, overdue
// ═══════════════════════════════════════════════════════════════
async function libraryView(ctx, el, tab, t) {
  tab = tab || 'circulation';
  const kids = await students(ctx);
  if (!live(t)) return;
  let outs = [], items = [];
  el.innerHTML = `<div id="lb-kpi" class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6"></div>${subTabs(ctx, 'library', [['circulation', 'Check out / in', 'arrow-left-right'], ['inventory', 'Books & devices', 'boxes']], tab)}<div id="lb-body"></div>`;
  const kp = () => { const open = outs.filter(o => !o.returnedAt); $('#lb-kpi') && ($('#lb-kpi').innerHTML = kpi('Items', items.length) + kpi('Checked out', open.length) + kpi('Overdue', open.filter(o => o.due < today()).length, open.some(o => o.due < today()) ? 'bad' : 'good') + kpi('Returned today', outs.filter(o => o.returnedOn === today()).length)); };
  unsubs.push(onSnapshot(col(ctx, 'checkouts'), s => { outs = s.docs.map(d => ({ id: d.id, ...d.data() })); kp(); draw(); }));
  unsubs.push(onSnapshot(query(col(ctx, 'inventory'), where('area', '==', 'library')), s => { items = s.docs.map(d => ({ id: d.id, ...d.data() })); kp(); draw(); }));
  const body = $('#lb-body');
  if (tab === 'inventory') return inventory(ctx, body, 'library', { title: 'Books & devices', categories: ['Book', 'Chromebook', 'Laptop', 'Tablet', 'Hotspot', 'Charger', 'Calculator', 'Headphones', 'Other'], assign: true });
  function draw() {
    if (!body.isConnected || tab !== 'circulation') return;
    const open = outs.filter(o => !o.returnedAt).sort((a, b) => (a.due || '').localeCompare(b.due || ''));
    body.innerHTML = `<section class="card p-5 mb-6"><h2 class="text-white font-medium mb-3">Check out</h2><form id="lb-out" class="grid sm:grid-cols-4 gap-3 items-end" novalidate>
        <div class="sm:col-span-1"><label class="label" for="lb-item">Item # or title</label><input id="lb-item" class="input font-mono" list="lb-items" placeholder="LIB-0001"><datalist id="lb-items">${items.filter(i => Number(i.qty) > 0).map(i => `<option value="${escapeHtml(i.number)}">${escapeHtml(i.name)}</option>`).join('')}</datalist></div>
        <div class="sm:col-span-1"><label class="label" for="lb-stu">Student name or ID</label><input id="lb-stu" class="input" list="lb-stus"><datalist id="lb-stus">${kids.map(s => `<option value="${escapeHtml(s.studentNumber || displayNameOf(s))}">${escapeHtml(displayNameOf(s))}</option>`).join('')}</datalist></div>
        <div><label class="label" for="lb-due">Due</label><input id="lb-due" type="date" class="input" value="${toDateInput(new Date(Date.now() + 14 * 86400000))}"></div><button class="btn btn-primary">${ico('arrow-right-from-line', 'w-4 h-4')} Check out</button></form><p class="form-error hidden mt-2" id="lb-err"></p></section>
      <section class="card overflow-hidden"><div class="px-5 py-4 border-b border-white/[0.06]"><h2 class="text-white font-medium">Checked out · ${open.length}</h2></div>${open.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Item #</th><th>Item</th><th>Student</th><th>Checked out</th><th>Due</th><th></th></tr></thead><tbody>${open.map(o => `<tr class="${o.due < today() ? 'is-low' : ''}"><td class="font-mono text-[#F59E0B]">${escapeHtml(o.itemNumber)}</td><td class="text-white">${escapeHtml(o.itemName)}</td><td>${refName('student', o.studentUid, o.studentName)}</td><td class="text-[11px] text-gray-400">${escapeHtml(fmtStamp(o.outAt))}</td><td class="${o.due < today() ? 'text-[#f08a8a]' : ''}">${fmtDate(o.due)}${o.due < today() ? ' · overdue' : ''}</td><td class="text-right"><button class="btn btn-secondary btn-sm" data-return="${o.id}">${ico('arrow-left-to-line', 'w-3.5 h-3.5')} Check in</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="p-6">${emptyState({ icon: 'library', title: 'Nothing checked out' })}</div>`}</section>`;
    refreshIcons();
  }
  draw();
  body.addEventListener('submit', async e => {
    if (e.target.id !== 'lb-out') return; e.preventDefault();
    const iv = $('#lb-item').value.trim().toLowerCase(), sv = $('#lb-stu').value.trim().toLowerCase(), err = $('#lb-err');
    const it = items.find(i => (i.number || '').toLowerCase() === iv) || items.find(i => (i.name || '').toLowerCase() === iv);
    const st = kids.find(s => (s.studentNumber || '').toLowerCase() === sv) || kids.find(s => displayNameOf(s).toLowerCase() === sv);
    if (!it) return globalThis.__ember.showError(err, 'No item with that number.'); if (!st) return globalThis.__ember.showError(err, 'No student with that name or ID.');
    if ((Number(it.qty) || 0) <= 0) return globalThis.__ember.showError(err, `${it.number} is already checked out.`);
    globalThis.__ember.showError(err, '');
    try {
      await addDoc(col(ctx, 'checkouts'), { itemId: it.id, itemNumber: it.number, itemName: it.name, studentUid: st.uid, studentName: displayNameOf(st), due: $('#lb-due').value, outAt: Date.now(), outOn: today(), by: ctx.me.uid, byName: ctx.me.name, schoolYear: schoolYear() });
      await updateDoc(dref(ctx, 'inventory', it.id), { qty: increment(-1), assignedTo: displayNameOf(st), updatedAt: serverTimestamp(), log: arrayUnion(stamp(ctx, `Checked out to ${displayNameOf(st)} · due ${fmtDate($('#lb-due').value)}`)) });
      toast(`${it.number} → ${displayNameOf(st)}`);
    } catch (ex) { toast(friendlyError(ex), 'error'); }
  });
  body.addEventListener('click', async e => {
    const r = e.target.closest('[data-return]'); if (!r) return;
    const o = outs.find(x => x.id === r.dataset.return);
    try { await updateDoc(dref(ctx, 'checkouts', o.id), { returnedAt: Date.now(), returnedOn: today(), returnedBy: ctx.me.name }); await updateDoc(dref(ctx, 'inventory', o.itemId), { qty: increment(1), assignedTo: '', updatedAt: serverTimestamp(), log: arrayUnion(stamp(ctx, `Checked in from ${o.studentName}${o.due < today() ? ' (late)' : ''}`)) }); toast(`${o.itemNumber} checked in`); } catch (ex) { toast(friendlyError(ex), 'error'); }
  });
}

// ═══════════════════════════════════════════════════════════════
// ATHLETICS — rosters & eligibility, equipment
// ═══════════════════════════════════════════════════════════════
async function athleticsView(ctx, el, tab, t) {
  tab = tab || 'roster';
  const kids = await students(ctx);
  if (!live(t)) return;
  el.innerHTML = `<div id="at-kpi" class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6"></div>${subTabs(ctx, 'athletics', [['roster', 'Rosters & eligibility', 'trophy'], ['events', 'Games & practices', 'calendar'], ['inventory', 'Equipment', 'boxes']], tab)}<div id="at-body"></div>`;
  const eligible = a => a.physical && daysUntil(a.physical) > -365 && a.consent === 'Yes' && a.academic !== 'Ineligible';
  unsubs.push(onSnapshot(col(ctx, 'athletes'), s => { const l = s.docs.map(d => d.data()); $('#at-kpi') && ($('#at-kpi').innerHTML = kpi('Athletes', new Set(l.map(a => a.studentUid)).size) + kpi('Sports', new Set(l.map(a => a.sport)).size) + kpi('Eligible', l.filter(eligible).length, 'good') + kpi('Not eligible', l.filter(a => !eligible(a)).length, l.some(a => !eligible(a)) ? 'bad' : '')); }));
  const body = $('#at-body');
  if (tab === 'inventory') return inventory(ctx, body, 'athletics', { title: 'Athletic equipment', categories: ['Balls', 'Uniforms', 'Protective gear', 'Training', 'Field / court', 'Medical', 'Other'], assign: true });
  if (tab === 'events') return logbook(ctx, body, { name: 'athleticEvents', title: 'Games & practices', icon: 'calendar', tone: 'green', addLabel: 'Add an event', students: false, from: toDateInput(new Date(Date.now() - 60 * 86400000)),
    fields: () => [{ id: 'sport', type: 'text', label: 'Sport / team', required: true }, { id: 'kind', type: 'chips', label: 'Type', required: true, options: ['Game', 'Practice', 'Tournament', 'Tryout'] }, { id: 'date', type: 'date', label: 'Date', required: true }, { id: 'time', type: 'time', label: 'Start', required: true }, { id: 'opponent', type: 'text', label: 'Opponent' }, { id: 'location', type: 'text', label: 'Location' }, { id: 'result', type: 'text', label: 'Result / score' }, { id: 'busNeeded', type: 'yesno', label: 'Bus needed?' }],
    defaults: () => ({ kind: 'Game' }), detailTitle: r => `${r.sport} · ${r.kind}`,
    cols: [['Date', r => fmtDate(r.date)], ['Time', r => fmt12(r.time)], ['Sport', r => `<span class="text-white">${escapeHtml(r.sport || '')}</span>`], ['Type', r => escapeHtml(r.kind || '')], ['Opponent', r => escapeHtml(r.opponent || '')], ['Location', r => escapeHtml(r.location || '')], ['Result', r => escapeHtml(r.result || '')]] });
  return logbook(ctx, body, { name: 'athletes', title: 'Rosters & eligibility', icon: 'trophy', tone: 'green', addLabel: 'Add an athlete', from: '2000-01-01', hint: 'Eligible = physical within the last year, parent consent on file, and academically eligible.',
    fields: () => [{ id: 'students', type: 'students', label: 'Student', required: true }, { id: 'sport', type: 'select', label: 'Sport', required: true, options: ['Football', 'Volleyball', 'Cross country', 'Swimming', 'Golf', 'Basketball', 'Soccer', 'Wrestling', 'Baseball', 'Softball', 'Track & field', 'Tennis', 'Cheer', 'Lacrosse', 'Other'] },
      { id: 'level', type: 'chips', label: 'Level', options: ['Varsity', 'JV', 'Middle school', 'Club'] }, { id: 'season', type: 'chips', label: 'Season', options: ['Fall', 'Winter', 'Spring'] }, { id: 'date', type: 'date', label: 'Joined', required: true },
      { id: 'physical', type: 'date', label: 'Physical exam date' }, { id: 'consent', type: 'yesno', label: 'Parent consent on file?' }, { id: 'academic', type: 'chips', label: 'Academic eligibility', options: ['Eligible', 'Probation', 'Ineligible'] }, { id: 'jersey', type: 'text', label: 'Jersey #' }, { id: 'notes', type: 'text', label: 'Notes', span: 'sm:col-span-2' }],
    defaults: () => ({ level: 'Varsity', academic: 'Eligible', consent: 'Yes' }), detailTitle: r => `${r.studentName} · ${r.sport}`,
    cols: [['Student', r => `<span class="text-white">${refName('student', r.studentUid, r.studentName)}</span>`], ['Sport', r => escapeHtml(r.sport || '')], ['Level', r => escapeHtml(r.level || '')], ['Jersey', r => escapeHtml(r.jersey || '')], ['Physical', r => { const d = daysUntil(r.physical); return r.physical ? `<span class="${d < -365 ? 'text-[#f08a8a]' : ''}">${fmtDate(r.physical)}${d < -365 ? ' · expired' : ''}</span>` : '<span class="text-[#f08a8a]">Missing</span>'; }], ['Consent', r => escapeHtml(r.consent || '')], ['Eligible', r => eligible(r) ? badge('Eligible', 'green') : badge('Not eligible', 'red')]] });
}

// ═══════════════════════════════════════════════════════════════
// IT & DATA — permissions, devices, state-reporting exports
// ═══════════════════════════════════════════════════════════════
async function itView(ctx, el, tab, t) {
  tab = tab || 'permissions';
  const [staffSnap, kids] = await Promise.all([getDocs(col(ctx, 'users')), students(ctx)]);
  if (!live(t)) return;
  const staff = staffSnap.docs.map(d => ({ uid: d.id, ...d.data() })).sort((a, b) => displayNameOf(a).localeCompare(displayNameOf(b)));
  el.innerHTML = `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">${kpi('Staff accounts', staff.length)}${kpi('Administrators', staff.filter(s => s.role === 'admin').length)}${kpi('Students', kids.length)}${kpi('Students missing an ID', kids.filter(s => !s.studentNumber).length, kids.some(s => !s.studentNumber) ? 'bad' : 'good')}</div>
    ${subTabs(ctx, 'it', [['permissions', 'Permissions', 'key-round'], ['devices', 'Devices', 'laptop'], ['supplies', 'Supplies', 'boxes'], ['reports', 'State reporting', 'file-spreadsheet']], tab)}<div id="it-body"></div>`;
  const body = $('#it-body');
  if (tab === 'devices') return devicesView(ctx, body, staff, kids, t);
  if (tab === 'supplies') return inventory(ctx, body, 'it', { title: 'IT supplies & spare parts', categories: ['Chargers', 'Cables', 'Keyboards & mice', 'Headphones', 'Cases', 'Spare parts', 'Printer supplies', 'Network', 'Other'] });
  if (tab === 'reports') {
    const reports = [['students', 'Student demographics', 'Student ID, name, grade, DOB, gender, ELL / IEP / 504, meal status'], ['attendance', 'Attendance (date range)', 'Every attendance mark with date, class and code'], ['discipline', 'Discipline incidents', 'Incidents and referrals with dates, types and actions'], ['clinic', 'Health office visits', 'Visit counts with reasons and dispositions'], ['staff', 'Staff roster', 'Name, title, category, role and access']];
    body.innerHTML = `<section class="card p-5 mb-4"><div class="flex flex-wrap items-end gap-3"><div><label class="label" for="rp-from">From</label><input type="date" id="rp-from" class="input !w-auto" value="${schoolYear().slice(0, 4)}-08-01"></div><div><label class="label" for="rp-to">To</label><input type="date" id="rp-to" class="input !w-auto" value="${today()}"></div><p class="hint flex-1">CSV files open in Excel or Google Sheets and can be reformatted for your state's upload.</p></div></section>
      <div class="grid sm:grid-cols-2 gap-3">${reports.map(([k, l, d]) => `<button class="card card-hover p-4 text-left flex gap-3" data-rep="${k}">${iconTile('file-spreadsheet', 'violet')}<span><span class="block text-white">${l}</span><span class="block text-xs text-gray-500 mt-0.5">${d}</span></span></button>`).join('')}</div>`;
    body.addEventListener('click', async e => {
      const b = e.target.closest('[data-rep]'); if (!b) return;
      const from = $('#rp-from').value, to = $('#rp-to').value;
      await withBusy(b, 'Exporting…', async () => { try {
        if (b.dataset.rep === 'students') csv('state-students.csv', ['Student ID', 'Last name', 'First name', 'Grade', 'Graduation year', 'Date of birth', 'Gender', 'ELL', 'IEP', '504', 'Meal status', 'Enrolled'], kids.map(s => [s.studentNumber || '', s.lastName || '', s.firstName || displayNameOf(s), s.gradeLevel ?? '', s.gradYear || '', s.dob || '', s.gender || '', s.ell ? 'Y' : 'N', s.iep ? 'Y' : 'N', s.plan504 ? 'Y' : 'N', s.lunch || '', fmtStamp(s.createdAt)]));
        if (b.dataset.rep === 'attendance') { const a = (await getDocs(query(col(ctx, 'attendance'), where('date', '>=', from)))).docs.map(d => d.data()).filter(x => x.date <= to); const id = Object.fromEntries(kids.map(s => [s.uid, s.studentNumber || ''])); csv(`state-attendance-${from}-${to}.csv`, ['Date', 'Student ID', 'Student', 'Class', 'Code', 'Note'], a.map(x => [x.date, id[x.studentUid] || '', x.studentName, x.courseTitle, x.code, x.note || ''])); }
        if (b.dataset.rep === 'discipline') { const a = (await getDocs(col(ctx, 'incidents'))).docs.map(d => d.data()).filter(x => (x.date || '') >= from && (x.date || '') <= to); csv(`state-discipline-${from}-${to}.csv`, ['Date', 'Students', 'Type', 'Location', 'Severity', 'Status', 'Office actions'], a.map(x => [x.date, (x.studentNames || []).join('; '), x.type, x.location, x.severity || '', x.status || '', (x.office?.officeActions || []).join('; ')])); }
        if (b.dataset.rep === 'clinic') { const a = (await getDocs(col(ctx, 'clinicVisits'))).docs.map(d => d.data()).filter(x => x.date >= from && x.date <= to); csv(`health-visits-${from}-${to}.csv`, ['Date', 'Grade', 'Check in', 'Time out', 'Reason', 'Treatment', 'Disposition'], a.map(x => [x.date, x.grade, fmt12(x.checkIn), fmt12(x.timeOut), join(x.reasons), join(x.treatments), x.disposition])); }
        if (b.dataset.rep === 'staff') csv('staff-roster.csv', ['Name', 'Email', 'Title', 'Category', 'Role', 'Access'], staff.map(s => [displayNameOf(s), s.email || '', s.title || '', s.category || '', s.role, (s.caps || []).join('; ')]));
      } catch (ex) { toast(friendlyError(ex), 'error'); } });
    });
    return refreshIcons();
  }
  const CAPS = [['services', 'IEP / 504 / ELL'], ['health', 'Health'], ['records', 'Records'], ['safety', 'Discipline'], ['it', 'IT']];
  const draw = () => {
    body.innerHTML = `<section class="card overflow-hidden"><div class="px-5 py-4 border-b border-white/[0.06]"><h2 class="text-white font-medium">Staff permissions</h2><p class="text-xs text-gray-500">Turn access on or off. Every change is saved immediately and recorded.</p></div><div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Name</th><th>Title</th><th>Role</th>${CAPS.map(c => `<th class="text-center">${c[1]}</th>`).join('')}<th>Workspaces</th><th>Last change</th></tr></thead><tbody>${staff.map(s => `<tr><td class="text-white">${refName('staff', s.uid, displayNameOf(s))}<div class="text-[11px] text-gray-500">${escapeHtml(s.email || '')}</div></td><td>${escapeHtml(s.title || '')}</td><td>${s.role === 'admin' ? badge('Admin', 'red') : badge('Staff', 'muted')}</td>${CAPS.map(([k]) => `<td class="text-center">${s.role === 'admin' ? ico('check', 'w-4 h-4 inline text-gray-500') : `<input type="checkbox" class="w-4 h-4 accent-[#8B5CF6]" data-cap="${k}" data-uid="${s.uid}" ${(s.caps || []).includes(k) ? 'checked' : ''} aria-label="${escapeHtml(displayNameOf(s))} ${k}" ${ctx.isAdmin || ctx.can('it') ? '' : 'disabled'}>`}</td>`).join('')}<td>${ctx.isAdmin || ctx.can('it') ? `<button class="btn btn-ghost btn-sm" data-areas="${s.uid}">${ico('briefcase', 'w-3.5 h-3.5')} ${escapeHtml(Array.isArray(s.areas) ? (s.areas.map(a => AREAS[a]?.label).join(', ') || 'None') : 'By role')}</button>` : escapeHtml(Array.isArray(s.areas) ? s.areas.map(a => AREAS[a]?.label).join(', ') : 'By role')}</td><td class="text-[11px] text-gray-500">${escapeHtml((s.capLog || []).slice(-1)[0] ? `${fmtStamp(s.capLog.slice(-1)[0].at)} · ${s.capLog.slice(-1)[0].byName}` : '')}</td></tr>`).join('')}</tbody></table></div></section>`;
    refreshIcons();
  };
  draw();
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-areas]'); if (!b) return;
    const s = staff.find(x => x.uid === b.dataset.areas), F = await forms();
    F.formModal({ title: `Workspaces · ${displayNameOf(s)}`, subtitle: 'Which areas this person works in. “By role” uses their title and access.', icon: 'briefcase', form: { sections: [{ fields: [
      { id: 'mode', type: 'radio', label: 'Assign', required: true, cols: 1, options: [{ v: 'role', l: 'By role (automatic)' }, { v: 'pick', l: 'Choose workspaces' }] },
      { id: 'areas', type: 'checks', label: 'Workspaces', options: Object.entries(AREAS).map(([k, a]) => ({ v: k, l: a.label })), showIf: { id: 'mode', eq: 'pick' }, span: 'sm:col-span-2' }] }] },
      data: { mode: Array.isArray(s.areas) ? 'pick' : 'role', areas: s.areas || [] }, onSubmit: async d => {
        const areas = d.mode === 'pick' ? (d.areas || []) : null, entry = stamp(ctx, `Workspaces: ${areas ? areas.map(a => AREAS[a].label).join(', ') || 'none' : 'by role'}`);
        await updateDoc(dref(ctx, 'users', s.uid), { areas: areas === null ? deleteField() : areas, capLog: arrayUnion(entry) });
        s.areas = areas === null ? undefined : areas; s.capLog = [...(s.capLog || []), entry]; draw(); toast('Workspaces updated'); return true;
      } });
  });
  body.addEventListener('change', async e => {
    const c = e.target.closest('[data-cap]'); if (!c) return;
    const s = staff.find(x => x.uid === c.dataset.uid), caps = new Set(s.caps || []);
    c.checked ? caps.add(c.dataset.cap) : caps.delete(c.dataset.cap);
    try { const entry = stamp(ctx, `${c.checked ? 'Granted' : 'Removed'} ${c.dataset.cap}`); await updateDoc(dref(ctx, 'users', s.uid), { caps: [...caps], capLog: arrayUnion(entry) }); s.caps = [...caps]; s.capLog = [...(s.capLog || []), entry]; draw(); toast('Permission updated'); }
    catch (ex) { c.checked = !c.checked; toast(friendlyError(ex), 'error'); }
  });
}
// Print an open IHP (or any record dialog) on its own.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-print-ihp]'); if (!b) return;
  const dlg = b.closest('[role=dialog]') || b.closest('.modal') || document.body;
  let root = document.getElementById('print-root'); if (!root) { root = document.createElement('div'); root.id = 'print-root'; document.body.appendChild(root); }
  root.innerHTML = `<div class="pf disc-print"><h1 style="font-size:20px;margin-bottom:8px">Individual Health Plan</h1>${dlg.innerHTML}</div>`; root.querySelectorAll('button').forEach(x => x.remove());
  const done = () => { root.innerHTML = ''; removeEventListener('afterprint', done); }; addEventListener('afterprint', done); setTimeout(() => print(), 50);
});

// ── Front office: late sign-in (records the tardy and sends a late pass to class) ──
const findStudent = (kids, v) => { const q = String(v || '').trim().toLowerCase(); return kids.find(s => (s.studentNumber || '').toLowerCase() === q) || kids.find(s => displayNameOf(s).toLowerCase() === q) || null; };
// A student's classes in period order, plus the one a late student should head to: the class
// happening now, or (before school, passing time, lunch) the next one, or else their last class.
async function lateClasses(ctx, s) {
  const settings = await (await import('./sis.js' + BUILD)).getSettings(ctx).catch(() => null);
  const periods = settings?.periods || [], order = id => { const i = periods.findIndex(p => p.id === id); return i < 0 ? 99 : i; };
  const cs = (await Promise.all((s.enrolledCourseIds || []).map(id => getDoc(dref(ctx, 'courses', id)).then(d => d.exists() ? { id: d.id, ...d.data() } : null).catch(() => null))))
    .filter(Boolean).sort((a, b) => order(a.periodId) - order(b.periodId));
  const per = c => periods.find(p => p.id === c.periodId), hm = nowHM();
  const now = cs.find(c => { const p = per(c); return p?.start && p.end && p.start <= hm && hm <= p.end; });
  const next = cs.find(c => { const p = per(c); return p?.start && p.start > hm; });
  return { list: cs.map(c => ({ ...c, periodName: per(c)?.name || '' })), pick: (now || next || cs[cs.length - 1] || null)?.id || '', nowId: now?.id || '' };
}
async function lateSignIn(ctx, el, kids, t) {
  let recs = [];
  el.innerHTML = `<section class="card p-5 mb-6"><div class="flex items-center gap-3 mb-4">${iconTile('alarm-clock', 'amber')}<div><h2 class="text-white font-medium">Sign in a late student</h2><p class="text-xs text-gray-500">The time is recorded automatically. Marks them tardy in their current class and sends a late pass to the teacher.</p></div></div>
    <form id="lt-form" class="grid sm:grid-cols-6 gap-3 items-end" novalidate>
      <div class="sm:col-span-2"><label class="label" for="lt-stu">Student name or ID</label><input id="lt-stu" class="input" list="lt-stus" autocomplete="off"><datalist id="lt-stus">${kids.map(s => `<option value="${escapeHtml(displayNameOf(s))}">${escapeHtml(s.studentNumber || '')}</option>`).join('')}</datalist></div>
      <div class="sm:col-span-2"><label class="label" for="lt-reason">Reason</label><select id="lt-reason" class="input" data-icon="clipboard-list">${['Overslept / traffic', 'Appointment (medical)', 'Appointment (dental)', 'Bus late', 'Illness', 'Family emergency', 'Court / legal', 'Weather', 'Other'].map(r => `<option>${r}</option>`).join('')}</select></div>
      <div><label class="label" for="lt-exc">Excused?</label><select id="lt-exc" class="input" data-icon="badge-check"><option>No</option><option>Yes</option></select></div>
      <button class="btn btn-primary">${ico('log-in', 'w-4 h-4')} Sign in</button>
      <div class="sm:col-span-2"><label class="label" for="lt-by">Brought in by (optional)</label><input id="lt-by" class="input" placeholder="Parent / guardian name"></div>
      <div class="sm:col-span-2"><label class="label" for="lt-cls">Class they’re going to</label><select id="lt-cls" class="input" data-icon="book-open" disabled><option value="">Pick a student first</option></select></div>
      <label class="check sm:col-span-2 self-center"><input type="checkbox" id="lt-pass" checked> <span>Send a late pass to their class</span></label>
    </form><p class="form-error hidden mt-2" id="lt-err"></p></section><section><h2 class="label">Late today</h2><div id="lt-list"></div></section>`;
  const draw = () => {
    const l = recs.filter(r => r.date === today() && r.kind === 'Late arrival').sort((a, b) => (b.time || '').localeCompare(a.time || ''));
    $('#lt-list').innerHTML = l.length ? `<div class="card overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Time in</th><th>Student</th><th>Grade</th><th>Reason</th><th>Excused</th><th>Class</th><th>Late pass</th><th>Signed in by</th></tr></thead><tbody>${l.map(r => `<tr><td class="tabular-nums text-white">${fmt12(r.time)}</td><td class="text-white">${refName('student', r.studentUid, r.studentName)}</td><td>${escapeHtml(String(r.grade ?? ''))}</td><td>${escapeHtml(r.reason || '')}</td><td>${r.excused === 'Yes' ? badge('Excused', 'green') : badge('Unexcused', 'amber')}</td><td>${r.classId ? refName('course', r.classId, r.classTitle) : escapeHtml(r.classTitle || '—')}</td><td>${r.passId ? `<span data-ref="pass:${escapeHtml(r.passId)}" role="button" tabindex="0" class="ref-name">${badge('Sent', 'blue')}</span>` : ''}</td><td>${refName('staff', r.createdBy, r.createdByName)}</td></tr>`).join('')}</tbody></table></div>` : `<p class="text-sm text-gray-500 card p-5">No late arrivals yet today.</p>`;
    refreshIcons();
  };
  unsubs.push(onSnapshot(query(col(ctx, 'frontOffice'), where('date', '==', today())), s => { recs = s.docs.map(d => ({ id: d.id, ...d.data() })); if (live(t)) draw(); }));
  let classes = { list: [] }, forUid = '';
  const loadClasses = async () => {
    const st = findStudent(kids, $('#lt-stu').value), sel = $('#lt-cls');
    if (!sel || (st?.uid || '') === forUid) return;
    forUid = st?.uid || ''; classes = { list: [] };
    if (!st) { sel.innerHTML = '<option value="">Pick a student first</option>'; sel.disabled = true; return; }
    const got = await lateClasses(ctx, st);
    if (forUid !== st.uid || !live(t)) return;
    classes = got; sel.disabled = !got.list.length;
    sel.innerHTML = got.list.length ? got.list.map(c => `<option value="${escapeHtml(c.id)}" ${c.id === got.pick ? 'selected' : ''}>${escapeHtml([c.periodName, c.title || 'Class', c.ownerName].filter(Boolean).join(' · '))}${c.id === got.nowId ? ' (now)' : ''}</option>`).join('') : '<option value="">No classes on their schedule</option>';
  };
  $('#lt-stu').addEventListener('input', loadClasses); $('#lt-stu').addEventListener('change', loadClasses);
  $('#lt-form').addEventListener('submit', e => {
    e.preventDefault();
    const st = findStudent(kids, $('#lt-stu').value), err = $('#lt-err');
    if (!st) return globalThis.__ember.showError(err, 'Pick a student from the list (name or student ID).');
    globalThis.__ember.showError(err, '');
    withBusy(e.submitter || $('#lt-form [type=submit]') || $('#lt-form button'), 'Signing in…', async () => {
      try {
        if (forUid !== st.uid) await loadClasses();
        const tm = nowHM(), excused = $('#lt-exc').value, reason = $('#lt-reason').value, cls = classes.list.find(c => c.id === $('#lt-cls').value) || null;
        if ($('#lt-pass').checked && !cls) throw new Error('This student has no classes on their schedule, so there is no class to send a late pass to. Uncheck “Send a late pass” to just sign them in.');
        let passId = '';
        if (cls) await setDoc(dref(ctx, 'attendance', `${today()}_${cls.id}_${st.uid}`), { date: today(), courseId: cls.id, courseTitle: cls.title || '', periodId: cls.periodId || null, studentUid: st.uid, studentName: displayNameOf(st), code: 'T', note: `Signed in late by the office at ${fmt12(tm)} · ${reason}${excused === 'Yes' ? ' (excused)' : ''}`, takenBy: ctx.me.uid, updatedAt: serverTimestamp() }, { merge: true });
        if (cls && $('#lt-pass').checked) passId = (await addDoc(col(ctx, 'passes'), { studentUid: st.uid, studentName: displayNameOf(st), date: today(), createdBy: ctx.me.uid, createdByName: ctx.me.name, createdByRole: 'staff', type: 'late', fromCourseId: '', fromTitle: 'Front office', fromTeacherUid: '', fromTeacherName: '', fromRoom: '', destId: 'late', destName: cls.title || 'Class', destKind: '', destTeacherUid: cls.ownerUid || '', destTeacherName: cls.ownerName || '', destRoom: cls.room || '', destOther: '', destCourseId: cls.id, destCourseTitle: cls.title || '', recordTardy: false, lateReason: reason, note: `${reason}${excused === 'Yes' ? ' · excused' : ''}`, minutes: 5, status: 'active', startAt: serverTimestamp(), approvedBy: ctx.me.uid, approvedByName: ctx.me.name, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })).id;
        await addDoc(col(ctx, 'frontOffice'), { kind: 'Late arrival', studentUid: st.uid, studentName: displayNameOf(st), grade: st.gradeLevel ?? '', date: today(), time: tm, schoolYear: schoolYear(), reason, excused, by: $('#lt-by').value.trim(), classTitle: cls?.title || '', classId: cls?.id || '', passId, createdBy: ctx.me.uid, createdByName: ctx.me.name, createdAt: serverTimestamp(), log: [stamp(ctx, `Signed in late at ${fmt12(tm)}`)] });
        if (cls?.ownerUid && passId) notify(ctx, { to: [cls.ownerUid], kind: 'pass', title: `${displayNameOf(st)} is on the way (late)`, body: `${reason}${excused === 'Yes' ? ' · excused' : ''}`, link: `/${ctx.slug}/pass` }).catch(() => {});
        $('#lt-stu').value = ''; $('#lt-by').value = ''; loadClasses(); $('#lt-stu').focus();
        toast(`${displayNameOf(st)} signed in at ${fmt12(tm)}${cls ? ` · tardy in ${cls.title}` : ''}${passId ? ' · late pass sent' : ''}`);
      } catch (ex) { globalThis.__ember.showError(err, ex?.code ? friendlyError(ex) : ex.message); }
    });
  });
  draw(); setTimeout(() => $('#lt-stu')?.focus(), 50);
}

// ── Front office: registered pickup people + early dismissal check ──
async function pickups(ctx, el, kids, t) {
  const F = await forms();
  let map = {}, q = '';
  el.innerHTML = `<section class="card overflow-hidden"><div class="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-white/[0.06]"><div class="flex items-center gap-3 flex-1">${iconTile('shield-check', 'teal')}<div><h2 class="text-white font-medium">Authorized pickups & early dismissal</h2><p class="text-xs text-gray-500">Only people on a student's list can sign them out. “Do not release” people are blocked.</p></div></div><input type="search" id="pk-q" class="input !py-1.5 !w-56" placeholder="Student name or ID…" aria-label="Find student"></div><div id="pk-list"></div></section>`;
  const draw = () => {
    const l = kids.filter(s => !q || `${displayNameOf(s)} ${s.studentNumber || ''}`.toLowerCase().includes(q)).slice(0, 80);
    $('#pk-list').innerHTML = `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Student</th><th>ID</th><th>Grade</th><th>Authorized</th><th>Do not release</th><th>Updated</th><th></th></tr></thead><tbody>${l.map(s => { const p = map[s.uid] || {}; return `<tr data-pk="${s.uid}"><td class="text-white">${refName('student', s.uid, displayNameOf(s))}${p.custody ? ` ${ico('scale', 'w-3.5 h-3.5 inline text-[#fcd34d]')}` : ''}</td><td class="font-mono text-xs">${escapeHtml(s.studentNumber || '')}</td><td>${escapeHtml(String(s.gradeLevel ?? ''))}</td><td>${(p.people || []).length ? escapeHtml(p.people.map(x => x.name).join(', ')) : '<span class="text-[#fcd34d]">None on file</span>'}</td><td>${(p.blocked || []).length ? badge(`${p.blocked.length}`, 'red') : ''}</td><td class="text-[11px] text-gray-500">${escapeHtml(fmtStamp(p.updatedAt))}</td><td class="text-right whitespace-nowrap"><button class="btn btn-primary btn-sm" data-release="${s.uid}">${ico('log-out', 'w-3.5 h-3.5')} Early dismissal</button></td></tr>`; }).join('')}</tbody></table></div>`;
    refreshIcons();
  };
  unsubs.push(onSnapshot(col(ctx, 'pickups'), s => { map = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); if (live(t)) draw(); }));
  const save = (s, patch, action) => setDoc(dref(ctx, 'pickups', s.uid), { studentUid: s.uid, studentName: displayNameOf(s), ...patch, updatedAt: serverTimestamp(), log: arrayUnion(stamp(ctx, action)) }, { merge: true });
  const manage = s => {
    const p = map[s.uid] || {};
    const m = openModal({ size: 'lg', align: 'top', html: modalHeader({ title: `Pickups · ${escapeHtml(displayNameOf(s))}`, subtitle: s.studentNumber ? `ID ${escapeHtml(s.studentNumber)}` : '', icon: 'shield-check', tone: 'teal' }) + modalBody(`
      ${p.custody ? `<div class="mb-4 p-3 rounded-lg border border-[#fab219]/40 bg-[#fab219]/10 text-sm text-gray-100">${ico('scale', 'w-4 h-4 inline -mt-0.5 text-[#fcd34d]')} ${escapeHtml(p.custody)}</div>` : ''}
      <div class="flex items-center justify-between mb-2"><h3 class="label !mb-0">Authorized to pick up</h3><button class="btn btn-secondary btn-sm" data-add="people">${ico('user-plus', 'w-3.5 h-3.5')} Add person</button></div>
      ${(p.people || []).length ? `<div class="space-y-2 mb-6">${p.people.map((x, i) => `<div class="card p-3 flex items-center gap-3">${avatar(x.name)}<div class="flex-1 min-w-0"><div class="text-white text-sm">${escapeHtml(x.name)} <span class="text-xs text-gray-500">· ${escapeHtml(x.relation || '')}</span></div><div class="text-[11px] text-gray-500">${escapeHtml([x.phone, x.idNote && 'ID: ' + x.idNote, x.addedByName && `added ${fmtStamp(x.addedAt)} by ${x.addedByName}`].filter(Boolean).join(' · '))}</div></div><button class="btn-icon danger" data-rm="people" data-i="${i}" aria-label="Remove">${ico('trash-2', 'w-4 h-4')}</button></div>`).join('')}</div>` : `<p class="text-sm text-[#fcd34d] mb-6">No one is on file yet.</p>`}
      <div class="flex items-center justify-between mb-2"><h3 class="label !mb-0 text-[#f08a8a]">Do not release to</h3><button class="btn btn-secondary btn-sm" data-add="blocked">${ico('ban', 'w-3.5 h-3.5')} Add</button></div>
      ${(p.blocked || []).length ? `<div class="space-y-2 mb-6">${p.blocked.map((x, i) => `<div class="card p-3 flex items-center gap-3 border-[#d03b3b]/40">${ico('ban', 'w-4 h-4 text-[#f08a8a]')}<div class="flex-1"><div class="text-white text-sm">${escapeHtml(x.name)}</div><div class="text-[11px] text-gray-500">${escapeHtml(x.note || '')}</div></div><button class="btn-icon danger" data-rm="blocked" data-i="${i}" aria-label="Remove">${ico('trash-2', 'w-4 h-4')}</button></div>`).join('')}</div>` : `<p class="text-sm text-gray-500 mb-6">None.</p>`}
      <label class="label" for="pk-custody">Custody / court order note</label><div class="flex gap-2"><input id="pk-custody" class="input" value="${escapeHtml(p.custody || '')}" placeholder="e.g. Court order on file — Mom only"><button class="btn btn-secondary" data-custody>Save</button></div>
      <h3 class="label mt-6">History</h3>${timeline(p.log)}`) });
    m.el.addEventListener('click', async e => {
      const add = e.target.closest('[data-add]');
      if (add) { const blocked = add.dataset.add === 'blocked'; return F.formModal({ title: blocked ? 'Do not release to…' : 'Add an authorized person', icon: blocked ? 'ban' : 'user-plus', form: { sections: [{ fields: blocked ? [{ id: 'name', type: 'text', label: 'Name', required: true }, { id: 'note', type: 'text', label: 'Reason / note', span: 'sm:col-span-2' }] : [{ id: 'name', type: 'text', label: 'Full name', required: true }, { id: 'relation', type: 'select', label: 'Relationship', required: true, options: ['Mother', 'Father', 'Guardian', 'Grandparent', 'Stepparent', 'Aunt / uncle', 'Sibling (18+)', 'Family friend', 'Babysitter / nanny', 'Other'] }, { id: 'phone', type: 'phone', label: 'Phone' }, { id: 'idNote', type: 'text', label: 'ID on file', placeholder: 'e.g. Driver license ending 4821' }] }] }, onSubmit: async d => { const list = [...(p[add.dataset.add] || []), { ...d, addedAt: Date.now(), addedBy: ctx.me.uid, addedByName: ctx.me.name }]; await save(s, { [add.dataset.add]: list }, `${blocked ? 'Do-not-release added' : 'Authorized pickup added'}: ${d.name}`); m.close(); setTimeout(() => manage(s), 150); return true; } }); }
      const rm = e.target.closest('[data-rm]');
      if (rm) { const key = rm.dataset.rm, list = [...(p[key] || [])], [gone] = list.splice(Number(rm.dataset.i), 1); await save(s, { [key]: list }, `Removed ${key === 'blocked' ? 'do-not-release' : 'pickup'}: ${gone?.name}`); m.close(); setTimeout(() => manage(s), 150); }
      if (e.target.closest('[data-custody]')) { await save(s, { custody: m.$('#pk-custody').value.trim() }, 'Custody note updated'); toast('Saved'); }
    });
    refreshIcons();
  };
  const release = s => {
    const p = map[s.uid] || {}, people = p.people || [];
    const m = openModal({ html: modalHeader({ title: `Early dismissal · ${escapeHtml(displayNameOf(s))}`, subtitle: 'The time out is recorded when you confirm.', icon: 'log-out', tone: 'teal' }) + `<form novalidate>${modalBody(`
      ${p.custody ? `<div class="mb-4 p-3 rounded-lg border border-[#fab219]/40 bg-[#fab219]/10 text-sm">${ico('scale', 'w-4 h-4 inline -mt-0.5 text-[#fcd34d]')} ${escapeHtml(p.custody)}</div>` : ''}
      ${(p.blocked || []).length ? `<div class="mb-4 p-3 rounded-lg border border-[#d03b3b]/40 bg-[#d03b3b]/10 text-sm">${ico('ban', 'w-4 h-4 inline -mt-0.5 text-[#f08a8a]')} Do not release to: <b>${escapeHtml(p.blocked.map(b => b.name).join(', '))}</b></div>` : ''}
      <span class="label">Who is picking up?</span><div class="space-y-1.5 mb-4">${people.map((x, i) => `<label class="check"><input type="radio" name="pk-who" value="${i}" ${i === 0 ? 'checked' : ''}> <span>${escapeHtml(x.name)} <span class="text-gray-500">· ${escapeHtml(x.relation || '')}${x.idNote ? ' · ' + escapeHtml(x.idNote) : ''}</span></span></label>`).join('')}<label class="check"><input type="radio" name="pk-who" value="other" ${people.length ? '' : 'checked'}> <span class="text-[#fcd34d]">Someone not on the list</span></label></div>
      <div id="pk-other" class="${people.length ? 'hidden' : ''} mb-4"><input id="pk-oname" class="input mb-2" placeholder="Their name"><input id="pk-ook" class="input" placeholder="Who approved it (parent on the phone / administrator)"><p class="hint mt-1">Only release with approval from a parent on file or an administrator.</p></div>
      <div class="grid sm:grid-cols-2 gap-3"><div><label class="label" for="pk-reason">Reason</label><select id="pk-reason" class="input" data-icon="clipboard-list">${['Appointment (medical)', 'Appointment (dental)', 'Illness', 'Family emergency', 'Court / legal', 'Sent home by nurse', 'Other'].map(r => `<option>${r}</option>`).join('')}</select></div><div><label class="label" for="pk-ret">Returning today?</label><select id="pk-ret" class="input"><option>No</option><option>Yes</option></select></div></div>
      <label class="check mt-4"><input type="checkbox" id="pk-id"> <span>I checked their photo ID</span></label><p class="form-error hidden mt-3" id="pk-err"></p>`)}${modalFooter(`<button type="button" data-close class="btn btn-secondary flex-1">Cancel</button><button type="submit" class="btn btn-primary flex-1">${ico('log-out', 'w-4 h-4')} Release student</button>`)}</form>` });
    m.el.addEventListener('change', e => { if (e.target.name === 'pk-who') m.$('#pk-other').classList.toggle('hidden', e.target.value !== 'other'); });
    m.$('form').addEventListener('submit', e => {
      e.preventDefault();
      const who = m.$('[name=pk-who]:checked')?.value, err = m.$('#pk-err');
      const person = who === 'other' ? { name: m.$('#pk-oname').value.trim(), relation: 'Not on list' } : people[Number(who)];
      if (!person?.name) return globalThis.__ember.showError(err, 'Enter who is picking them up.');
      if ((p.blocked || []).some(b => b.name.trim().toLowerCase() === person.name.trim().toLowerCase())) return globalThis.__ember.showError(err, `${person.name} is on the do-not-release list. Do not release this student — contact an administrator.`);
      if (who === 'other' && !m.$('#pk-ook').value.trim()) return globalThis.__ember.showError(err, 'Say who approved releasing to someone not on the list.');
      if (!m.$('#pk-id').checked) return globalThis.__ember.showError(err, 'Check their photo ID first.');
      withBusy(e.submitter || m.$('[type=submit]'), 'Releasing…', async () => {
        const tm = nowHM();
        await addDoc(col(ctx, 'frontOffice'), { kind: 'Early dismissal', studentUid: s.uid, studentName: displayNameOf(s), grade: s.gradeLevel ?? '', date: today(), time: tm, schoolYear: schoolYear(), reason: m.$('#pk-reason').value, by: person.name, relation: person.relation || '', onList: who !== 'other', approvedBy: who === 'other' ? m.$('#pk-ook').value.trim() : '', idChecked: 'Yes', returning: m.$('#pk-ret').value, createdBy: ctx.me.uid, createdByName: ctx.me.name, createdAt: serverTimestamp(), log: [stamp(ctx, `Released to ${person.name} at ${fmt12(tm)}${who === 'other' ? ' (not on list — approved by ' + m.$('#pk-ook').value.trim() + ')' : ''}`)] });
        guardianUidsOf(ctx, [s.uid]).then(to => notify(ctx, { to, kind: 'system', title: `${displayNameOf(s)} was signed out at ${fmt12(tm)}`, body: `Picked up by ${person.name}${person.relation ? ' (' + person.relation + ')' : ''} · ${m.$('#pk-reason').value}`, link: `/${ctx.slug}/record/${s.uid}` })).catch(() => {});
        m.close(); toast(`${displayNameOf(s)} released to ${person.name} at ${fmt12(tm)}`);
      });
    });
    refreshIcons();
  };
  draw();
  el.addEventListener('input', e => { if (e.target.id === 'pk-q') { q = e.target.value.trim().toLowerCase(); draw(); } });
  el.addEventListener('click', e => { const r = e.target.closest('[data-release]'); if (r) { e.stopPropagation(); return release(kids.find(s => s.uid === r.dataset.release)); } const row = e.target.closest('[data-pk]'); if (row) manage(kids.find(s => s.uid === row.dataset.pk)); });
}

// ── Front office: find a student — where they are right now, today's schedule, who can pick them up ──
async function findStudentView(ctx, el, kids, t) {
  const settings = await (await import('./sis.js' + BUILD)).getSettings(ctx).catch(() => null);
  const periods = settings?.periods || [];
  let q = '';
  if (!live(t) || !el?.isConnected) return;
  el.innerHTML = `<div class="relative mb-5"><span class="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500">${ico('search', 'w-5 h-5')}</span><input id="fs-q" type="search" class="input !py-3.5 pl-12 text-lg" placeholder="Student name or ID…" autocomplete="off" aria-label="Find a student"></div><div id="fs-out"></div>`;
  const out = $('#fs-out');
  const list = () => kids.filter(s => q && `${displayNameOf(s)} ${s.studentNumber || ''} ${s.username || ''}`.toLowerCase().includes(q)).slice(0, 12);
  const drawList = () => {
    const l = list();
    out.innerHTML = !q ? `<p class="text-sm text-gray-500">Type a name or student ID to see where the student is right now, their schedule, contacts and authorized pickups.</p>`
      : l.length ? `<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">${l.map(s => `<button class="card card-hover p-4 text-left flex items-center gap-3" data-fs="${s.uid}">${avatar(displayNameOf(s))}<span class="min-w-0"><span class="block text-white truncate">${escapeHtml(displayNameOf(s))}</span><span class="block text-[11px] text-gray-500">${escapeHtml(s.studentNumber || '')} · Grade ${escapeHtml(String(s.gradeLevel ?? '—'))}</span></span></button>`).join('')}</div>`
      : `<p class="text-sm text-gray-500">No student matches “${escapeHtml(q)}”.</p>`;
    refreshIcons();
    if (l.length === 1) show(l[0]);
  };
  const show = async s => {
    out.innerHTML = skeletonRows(3, 'h-24');
    const [courses, pick, passSnap, attSnap] = await Promise.all([
      Promise.all((s.enrolledCourseIds || []).map(id => getDoc(dref(ctx, 'courses', id)).then(d => d.exists() ? { id: d.id, ...d.data() } : null).catch(() => null))).then(a => a.filter(Boolean)),
      getDoc(dref(ctx, 'pickups', s.uid)).then(d => d.exists() ? d.data() : {}).catch(() => ({})),
      getDocs(query(col(ctx, 'passes'), where('studentUid', '==', s.uid))).catch(() => ({ docs: [] })),
      getDocs(query(col(ctx, 'attendance'), where('studentUid', '==', s.uid))).catch(() => ({ docs: [] })),
    ]);
    if (!live(t)) return;
    const hm = nowHM(), pIdx = id => { const i = periods.findIndex(p => p.id === id); return i < 0 ? 99 : i; };
    const sched = courses.map(c => ({ ...c, period: periods.find(p => p.id === c.periodId) })).sort((a, b) => pIdx(a.periodId) - pIdx(b.periodId));
    const nowP = periods.find(p => p.start && p.end && p.start <= hm && hm <= p.end);
    const nowC = sched.find(c => c.period && c.period === nowP), nextC = sched.find(c => c.period && c.period.start > hm);
    const pass = passSnap.docs.map(d => ({ id: d.id, ...d.data() })).find(p => p.status === 'active');
    const att = attSnap.docs.map(d => d.data()).filter(a => a.date === today());
    const exNow = nowP && (s.scheduleExceptions || {})[nowP.id];
    const whereNow = exNow && !pass ? `Not in class — ${escapeHtml(({ early: 'Early release (shortened schedule)', late: 'Late start (shortened schedule)', dual: 'Dual enrollment (college)', ojt: 'On-the-job training', work: 'Work release / co-op', virtual: 'Virtual school', cte: 'Career & technical (off campus)', ta: 'Teacher assistant', study: 'Study hall' })[exNow.type] || 'Other')}${exNow.where ? ' · ' + escapeHtml(exNow.where) : ''}` : pass ? `Out on a hall pass → ${escapeHtml(pass.destName || '')} (since ${escapeHtml(fmtStamp(pass.startAt))})` : nowC ? `${escapeHtml(nowC.title || 'Class')}${nowC.room ? ` · Room ${escapeHtml(nowC.room)}` : ''}${nowC.ownerName ? ` · ${escapeHtml(nowC.ownerName)}` : ''}` : nowP ? `${escapeHtml(nowP.name)} — no class scheduled` : 'Not during a class period';
    const contacts = s.contacts || [];
    out.innerHTML = `<section class="card p-5 mb-4"><div class="flex flex-wrap items-center gap-4">${avatar(displayNameOf(s), null, 'w-14 h-14', 'text-lg')}<div class="flex-1 min-w-0"><div class="font-serif text-2xl text-white">${escapeHtml(displayNameOf(s))}</div><div class="text-xs text-gray-400">${escapeHtml(s.studentNumber || 'No ID')} · Grade ${escapeHtml(String(s.gradeLevel ?? '—'))}${s.homeroom ? ` · Homeroom ${escapeHtml(s.homeroom)}` : ''}${s.bus?.pm?.bus ? ` · Bus ${escapeHtml(s.bus.pm.bus)}` : ''}</div></div>
        <div class="flex flex-wrap gap-2">${nowC ? `<button class="btn btn-primary btn-sm" data-fs-pass="${s.uid}">${ico('ticket', 'w-3.5 h-3.5')} Send to ${escapeHtml(nowC.title || 'class')}</button>` : ''}<a class="btn btn-secondary btn-sm" href="${buildUrl(`/${ctx.slug}/record/${s.uid}/info`)}">${ico('id-card', 'w-3.5 h-3.5')} Full record</a></div></div>
        <div class="mt-4 p-4 rounded-xl border ${pass ? 'border-[#fab219]/40 bg-[#fab219]/10' : 'border-[#0ca30c]/30 bg-[#0ca30c]/5'}"><div class="text-[11px] uppercase tracking-wider text-gray-400">Right now · ${escapeHtml(fmt12(hm))}</div><div class="text-white text-lg mt-0.5">${whereNow}</div>${nextC && !pass ? `<div class="text-xs text-gray-400 mt-1">Next: ${escapeHtml(nextC.period.name)} · ${escapeHtml(nextC.title || '')}${nextC.room ? ' · Room ' + escapeHtml(nextC.room) : ''} at ${escapeHtml(fmt12(nextC.period.start))}</div>` : ''}${att.length ? `<div class="text-xs text-gray-300 mt-2">Today: ${att.map(a => `${escapeHtml(a.courseTitle || '')} ${badge(escapeHtml(a.code), a.code === 'P' ? 'green' : a.code === 'T' ? 'amber' : 'red')}`).join(' ')}</div>` : ''}</div></section>
      <div class="grid lg:grid-cols-2 gap-4"><section class="card overflow-hidden"><div class="px-5 py-3 border-b border-white/[0.06] text-white font-medium">Today’s schedule</div>${sched.length ? `<table class="w-full text-sm work-table"><tbody>${sched.map(c => `<tr class="${c === nowC ? 'is-now' : ''}"><td class="text-gray-400 whitespace-nowrap">${escapeHtml(c.period?.name || '—')}<div class="text-[10px]">${c.period ? `${escapeHtml(fmt12(c.period.start))}–${escapeHtml(fmt12(c.period.end))}` : ''}</div></td><td class="text-white">${refName('course', c.id, c.title || '')}</td><td>${c.room ? 'Rm ' + escapeHtml(c.room) : ''}</td><td>${refName('staff', c.ownerUid, c.ownerName || '')}</td></tr>`).join('')}</tbody></table>` : `<p class="text-sm text-gray-500 p-5">Not enrolled in any classes.</p>`}</section>
        <section class="card overflow-hidden"><div class="px-5 py-3 border-b border-white/[0.06] text-white font-medium">Contacts & pickups</div><div class="p-5 space-y-2 text-sm">${pick.custody ? `<div class="p-2 rounded-lg bg-[#fab219]/10 border border-[#fab219]/40">${ico('scale', 'w-4 h-4 inline -mt-0.5 text-[#fcd34d]')} ${escapeHtml(pick.custody)}</div>` : ''}
          ${contacts.map(c => `<div class="flex justify-between gap-3"><span class="text-white">${escapeHtml(c.name || '')} <span class="text-gray-500 text-xs">${escapeHtml(c.relation || '')}</span></span>${c.phone ? `<a class="text-[#F59E0B]" href="tel:${escapeHtml(String(c.phone).replace(/[^\d+]/g, ''))}">${escapeHtml(c.phone)}</a>` : ''}</div>`).join('') || '<p class="text-gray-500">No emergency contacts on file.</p>'}
          <div class="pt-2 text-xs text-gray-400">Authorized pickups: ${(pick.people || []).map(x => escapeHtml(x.name)).join(', ') || '<span class="text-[#fcd34d]">none on file</span>'}</div>${(pick.blocked || []).length ? `<div class="text-xs text-[#f08a8a]">Do not release: ${pick.blocked.map(b => escapeHtml(b.name)).join(', ')}</div>` : ''}
          <a class="btn btn-ghost btn-sm mt-2" href="${buildUrl(`/${ctx.slug}/work/office/pickups`)}">${ico('shield-check', 'w-3.5 h-3.5')} Pickups & dismissal</a></div></section></div>`;
    refreshIcons();
    out.querySelector('[data-fs-pass]')?.addEventListener('click', e => withBusy(e.currentTarget, 'Sending…', async () => {
      try {
        await addDoc(col(ctx, 'passes'), { studentUid: s.uid, studentName: displayNameOf(s), date: today(), createdBy: ctx.me.uid, createdByName: ctx.me.name, createdByRole: 'staff', type: 'standard', fromCourseId: '', fromTitle: 'Front office', fromTeacherUid: '', fromTeacherName: '', fromRoom: '', destId: 'room', destName: nowC.title || 'Class', destKind: 'room', destTeacherUid: nowC.ownerUid || '', destTeacherName: nowC.ownerName || '', destRoom: nowC.room || '', destOther: '', note: 'Sent from the front office', minutes: 5, status: 'active', startAt: serverTimestamp(), approvedBy: ctx.me.uid, approvedByName: ctx.me.name, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        if (nowC.ownerUid) notify(ctx, { to: [nowC.ownerUid], kind: 'pass', title: `${displayNameOf(s)} is on the way from the office`, body: nowC.title || '', link: `/${ctx.slug}/pass` }).catch(() => {});
        toast(`Pass sent: ${displayNameOf(s)} → ${nowC.title}`);
      } catch (ex) { toast(friendlyError(ex), 'error'); }
    }));
  };
  $('#fs-q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); drawList(); });
  out.addEventListener('click', e => { const b = e.target.closest('[data-fs]'); if (b) show(kids.find(s => s.uid === b.dataset.fs)); });
  drawList(); setTimeout(() => $('#fs-q')?.focus(), 50);
}

// ═══════════════════════════════════════════════════════════════
// IT DEVICE REGISTRY — every device has an asset tag; assigned to a person its code becomes
// their ID + a count (student 2030-0001-1, staff STF-0001-1); assigned to a room, RM-214-1.
// ═══════════════════════════════════════════════════════════════
const DEVICE_TYPES = [['Chromebook', 'laptop'], ['Laptop', 'laptop'], ['Tablet', 'tablet'], ['Desktop', 'monitor'], ['Smart board', 'presentation'], ['Projector', 'projector'], ['Document camera', 'camera'], ['Hotspot', 'wifi'], ['Calculator', 'calculator'], ['Printer', 'printer'], ['Other', 'cpu']];
const DEVICE_STATUS = { stock: ['In stock', 'muted'], assigned: ['Assigned', 'green'], repair: ['In repair', 'amber'], lost: ['Lost / stolen', 'red'], retired: ['Retired', 'muted'] };
const devIcon = type => (DEVICE_TYPES.find(d => d[0] === type) || DEVICE_TYPES.at(-1))[1];
// Staff get an ID like STF-0001 (students already have 2030-0001), reserved in a transaction-free counter doc.
async function ensureStaffId(ctx, s) {
  if (s.staffNumber) return s.staffNumber;
  const ref = dref(ctx, 'counters', 'staffIds'), cur = (await getDoc(ref).catch(() => null))?.data()?.n || 0;
  const id = `STF-${String(cur + 1).padStart(4, '0')}`;
  await setDoc(ref, { n: increment(1) }, { merge: true });
  await updateDoc(dref(ctx, 'users', s.uid), { staffNumber: id });
  s.staffNumber = id;
  return id;
}
async function devicesView(ctx, el, staff, kids, t) {
  const F = await forms();
  let devices = [], q = '', fType = '', fStatus = '', fWho = '';
  const people = [...kids.map(s => ({ uid: s.uid, kind: 'student', name: displayNameOf(s), idn: s.studentNumber || '', grade: s.gradeLevel, raw: s })), ...staff.map(s => ({ uid: s.uid, kind: 'staff', name: displayNameOf(s), idn: s.staffNumber || '', title: s.title || (s.role === 'admin' ? 'Administrator' : 'Teacher'), raw: s }))].sort((a, b) => a.name.localeCompare(b.name));
  const rooms = [...new Set((await getDocs(col(ctx, 'courses')).catch(() => ({ docs: [] }))).docs.map(d => d.data().room).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
  if (!live(t)) return;
  el.innerHTML = `<div id="dv-kpi" class="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-5"></div>
    <section class="card overflow-hidden"><div class="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-white/[0.06]"><div class="flex items-center gap-3 flex-1 min-w-[220px]">${iconTile('laptop', 'violet')}<div><h2 class="text-white font-medium">Device registry</h2><p class="text-xs text-gray-500">Assign to a student or staff member (code = their ID + count) or to a room / teacher.</p></div></div>
      <input type="search" id="dv-q" class="input !py-1.5 !w-48" placeholder="Code, serial, person…" aria-label="Search devices">
      <select id="dv-type" class="input !py-1.5 !w-auto" aria-label="Type" data-icon="cpu"><option value="">All types</option>${DEVICE_TYPES.map(([d, i]) => `<option data-icon="${i}">${d}</option>`).join('')}</select>
      <select id="dv-status" class="input !py-1.5 !w-auto" aria-label="Status" data-icon="tag"><option value="">Any status</option>${Object.entries(DEVICE_STATUS).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <select id="dv-who" class="input !py-1.5 !w-auto" aria-label="Assigned to" data-icon="users"><option value="">Anyone</option><option value="student">Students</option><option value="staff">Staff</option><option value="room">Rooms</option><option value="none">Unassigned</option></select>
      <button class="btn btn-secondary btn-sm" id="dv-csv">${ico('download', 'w-3.5 h-3.5')} CSV</button><button class="btn btn-primary btn-sm" id="dv-add">${ico('plus', 'w-3.5 h-3.5')} Register device</button></div><div id="dv-list">${skeletonRows(3)}</div></section>`;
  const shown = () => devices.filter(d => (!fType || d.type === fType) && (!fStatus || d.status === fStatus) && (!fWho || (fWho === 'none' ? !d.assignedKind : d.assignedKind === fWho))
    && (!q || `${d.code} ${d.number} ${d.serial} ${d.model} ${d.assignedName} ${d.room || ''}`.toLowerCase().includes(q))).sort((a, b) => (a.code || a.number).localeCompare(b.code || b.number, undefined, { numeric: true }));
  const draw = () => {
    const by = k => devices.filter(d => d.assignedKind === k).length;
    $('#dv-kpi').innerHTML = kpi('Devices', devices.length) + kpi('Students', by('student')) + kpi('Staff', by('staff')) + kpi('Rooms', by('room')) + kpi('In stock', devices.filter(d => d.status === 'stock').length) + kpi('Repair / lost', devices.filter(d => ['repair', 'lost'].includes(d.status)).length, devices.some(d => ['repair', 'lost'].includes(d.status)) ? 'bad' : '');
    const l = shown();
    $('#dv-list').innerHTML = l.length ? `<div class="overflow-x-auto"><table class="w-full text-sm work-table"><thead><tr><th>Device code</th><th>Type</th><th>Model</th><th>Serial</th><th>Assigned to</th><th>Status</th><th>Since</th><th></th></tr></thead><tbody>${l.map(d => `<tr data-dv="${d.id}"><td class="font-mono text-[#F59E0B] whitespace-nowrap">${escapeHtml(d.code || d.number)}${d.code && d.code !== d.number ? `<div class="text-[10px] text-gray-500">${escapeHtml(d.number)}</div>` : ''}</td><td class="whitespace-nowrap">${ico(devIcon(d.type), 'w-3.5 h-3.5 inline -mt-0.5 text-gray-400')} ${escapeHtml(d.type)}</td><td>${escapeHtml(d.model || '')}</td><td class="font-mono text-xs">${escapeHtml(d.serial || '')}</td>
      <td>${d.assignedKind ? `<span class="text-white">${escapeHtml(d.assignedName || '')}</span> <span class="text-[11px] text-gray-500">${escapeHtml(d.assignedKind === 'room' ? `Room ${d.room}` : d.assignedKind === 'student' ? `Student · ${d.assignedId}` : `Staff · ${d.assignedId}`)}</span>` : '<span class="text-gray-500">—</span>'}</td>
      <td>${badge(DEVICE_STATUS[d.status]?.[0] || d.status, DEVICE_STATUS[d.status]?.[1] || 'muted')}</td><td class="text-[11px] text-gray-500 whitespace-nowrap">${escapeHtml(fmtStamp(d.assignedAt || d.createdAt))}</td>
      <td class="text-right whitespace-nowrap">${d.assignedKind ? `<button class="btn btn-ghost btn-sm" data-dv-return="${d.id}">${ico('undo-2', 'w-3.5 h-3.5')} Return</button>` : `<button class="btn btn-secondary btn-sm" data-dv-assign="${d.id}">${ico('user-plus', 'w-3.5 h-3.5')} Assign</button>`}</td></tr>`).join('')}</tbody></table></div><p class="hint px-5 py-2">${plural(l.length, 'device')}</p>`
      : `<div class="p-6">${emptyState({ icon: 'laptop', title: devices.length ? 'No devices match' : 'No devices yet', text: devices.length ? '' : 'Register your first Chromebook, laptop or smart board.' })}</div>`;
    refreshIcons();
  };
  unsubs.push(onSnapshot(col(ctx, 'devices'), s => { devices = s.docs.map(d => ({ id: d.id, ...d.data() })); if (live(t)) draw(); }, e => { $('#dv-list').innerHTML = errorBox(e); refreshIcons(); }));
  const nextTag = () => `IT-${String(devices.reduce((a, d) => Math.max(a, Number(String(d.number || '').split('-')[1]) || 0), 0) + 1).padStart(4, '0')}`;
  // Device code for a holder: their ID + the next number for them (2030-0001-1, 2030-0001-2 …).
  const codeFor = prefix => { const n = devices.reduce((a, d) => { const m = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`).exec(d.code || ''); return m ? Math.max(a, Number(m[1])) : a; }, 0); return `${prefix}-${n + 1}`; };
  const register = (d = null) => F.formModal({ title: d ? `Edit ${d.code || d.number}` : 'Register a device', subtitle: d ? d.type : `Asset tag ${nextTag()} is assigned automatically.`, icon: 'laptop', form: { sections: [{ fields: [
      { id: 'type', type: 'select', label: 'Type', required: true, options: DEVICE_TYPES.map(([x]) => x) }, { id: 'model', type: 'text', label: 'Make / model', placeholder: 'e.g. Dell 3110 Chromebook' },
      { id: 'serial', type: 'text', label: 'Serial number', required: true }, { id: 'status', type: 'select', label: 'Status', options: Object.entries(DEVICE_STATUS).filter(([k]) => k !== 'assigned' || d?.assignedKind).map(([k, [l]]) => ({ v: k, l })) },
      { id: 'purchased', type: 'date', label: 'Purchased' }, { id: 'warranty', type: 'date', label: 'Warranty ends' }, { id: 'notes', type: 'textarea', label: 'Notes / condition', rows: 2, span: 'sm:col-span-2' }] }] },
    data: d ? { ...d } : { type: 'Chromebook', status: 'stock' }, submit: d ? 'Save' : 'Register', onSubmit: async v => {
      if (devices.some(x => x.serial && x.serial.toLowerCase() === v.serial.trim().toLowerCase() && x.id !== d?.id)) throw new Error('A device with that serial number is already registered.');
      const rec = { type: v.type, model: v.model || '', serial: v.serial.trim(), status: v.status || 'stock', purchased: v.purchased || '', warranty: v.warranty || '', notes: v.notes || '', updatedAt: serverTimestamp() };
      if (d) await updateDoc(dref(ctx, 'devices', d.id), { ...rec, log: arrayUnion(stamp(ctx, 'Edited')) });
      else { const number = nextTag(); await addDoc(col(ctx, 'devices'), { ...rec, number, code: number, assignedKind: '', assignedUid: '', assignedName: '', createdAt: serverTimestamp(), log: [stamp(ctx, `Registered as ${number}`)] }); toast(`Registered ${number}`); }
      return true;
    } });
  const assign = d => {
    const m = openModal({ html: modalHeader({ title: `Assign ${escapeHtml(d.number)}`, subtitle: `${escapeHtml(d.type)}${d.model ? ' · ' + escapeHtml(d.model) : ''}${d.serial ? ' · SN ' + escapeHtml(d.serial) : ''}`, icon: devIcon(d.type) }) + `<form novalidate>${modalBody(`
      <div class="segmented grid grid-cols-2 mb-4" role="group"><button type="button" data-to="person" aria-pressed="${d.type !== 'Smart board' && d.type !== 'Projector'}">${ico('user', 'w-3.5 h-3.5')} A person</button><button type="button" data-to="room" aria-pressed="${d.type === 'Smart board' || d.type === 'Projector'}">${ico('door-open', 'w-3.5 h-3.5')} A room / teacher</button></div>
      <div data-pane="person"><label class="label" for="as-person">Student or staff member</label><select id="as-person" class="input" data-icon="user"><option value="">Choose a person…</option><optgroup label="Students">${people.filter(p => p.kind === 'student').map(p => `<option value="${p.uid}" data-icon="graduation-cap">${escapeHtml(p.name)}${p.idn ? ' · ' + escapeHtml(p.idn) : ''}</option>`).join('')}</optgroup><optgroup label="Staff">${people.filter(p => p.kind === 'staff').map(p => `<option value="${p.uid}" data-icon="briefcase">${escapeHtml(p.name)} · ${escapeHtml(p.title)}${p.idn ? ' · ' + escapeHtml(p.idn) : ''}</option>`).join('')}</optgroup></select><p class="hint mt-2">Parents can't be assigned devices.</p></div>
      <div data-pane="room" class="hidden grid sm:grid-cols-2 gap-3"><div><label class="label" for="as-room">Room</label><input id="as-room" class="input" list="as-rooms" placeholder="e.g. 214"><datalist id="as-rooms">${rooms.map(r => `<option value="${escapeHtml(r)}">`).join('')}</datalist></div><div><label class="label" for="as-teacher">Teacher</label><select id="as-teacher" class="input" data-icon="presentation"><option value="">No teacher</option>${staff.map(s => `<option value="${s.uid}">${escapeHtml(displayNameOf(s))}</option>`).join('')}</select></div></div>
      <div class="mt-4 p-3 rounded-lg border border-white/[0.08] bg-white/[0.02] text-sm"><span class="text-gray-500 text-xs">Device code will be</span><div class="font-mono text-[#F59E0B] text-lg" id="as-code">—</div></div>
      <label class="label mt-4" for="as-note">Note (optional)</label><input id="as-note" class="input" placeholder="e.g. Charger included">
      <p class="form-error mt-3 hidden" id="as-err"></p>`)}${modalFooter(`<button type="button" data-close class="btn btn-secondary flex-1">Cancel</button><button type="submit" class="btn btn-primary flex-1">${ico('check', 'w-4 h-4')} Assign</button>`)}</form>` });
    let to = d.type === 'Smart board' || d.type === 'Projector' ? 'room' : 'person';
    const pane = () => { m.$$('[data-to]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.to === to))); m.$('[data-pane="person"]').classList.toggle('hidden', to !== 'person'); m.$('[data-pane="room"]').classList.toggle('hidden', to !== 'room'); preview(); };
    const preview = () => {
      let code = '—';
      if (to === 'person') { const p = people.find(x => x.uid === m.$('#as-person').value); if (p) code = p.idn ? codeFor(p.idn) : `${p.kind === 'staff' ? 'STF-new' : '(student needs an ID)'}-1`; }
      else { const r = m.$('#as-room').value.trim(); if (r) code = codeFor(`RM-${r.toUpperCase().replace(/\s+/g, '')}`); }
      m.$('#as-code').textContent = code;
    };
    m.el.addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b) { to = b.dataset.to; pane(); } });
    m.el.addEventListener('change', preview); m.el.addEventListener('input', preview); pane();
    m.$('form').addEventListener('submit', e => {
      e.preventDefault();
      const err = m.$('#as-err');
      withBusy(e.submitter || m.$('[type=submit]'), 'Assigning…', async () => {
        try {
          let patch;
          if (to === 'person') {
            const p = people.find(x => x.uid === m.$('#as-person').value);
            if (!p) return globalThis.__ember.showError(err, 'Choose a student or staff member.');
            let idn = p.idn;
            if (!idn && p.kind === 'staff') idn = p.idn = await ensureStaffId(ctx, p.raw);
            if (!idn) return globalThis.__ember.showError(err, `${p.name} doesn't have a student ID yet — set their grade so one is created.`);
            patch = { assignedKind: p.kind, assignedUid: p.uid, assignedName: p.name, assignedId: idn, room: '', teacherUid: '', code: codeFor(idn) };
          } else {
            const r = m.$('#as-room').value.trim().toUpperCase().replace(/\s+/g, ''), tUid = m.$('#as-teacher').value, tch = staff.find(s => s.uid === tUid);
            if (!r) return globalThis.__ember.showError(err, 'Enter the room.');
            patch = { assignedKind: 'room', assignedUid: tUid || '', assignedName: tch ? `${displayNameOf(tch)} · Room ${r}` : `Room ${r}`, assignedId: `RM-${r}`, room: r, teacherUid: tUid || '', code: codeFor(`RM-${r}`) };
          }
          const note = m.$('#as-note').value.trim();
          await updateDoc(dref(ctx, 'devices', d.id), { ...patch, status: 'assigned', assignedAt: Date.now(), assignNote: note, updatedAt: serverTimestamp(), log: arrayUnion(stamp(ctx, `Assigned to ${patch.assignedName} as ${patch.code}${note ? ' · ' + note : ''}`)) });
          if (patch.assignedKind !== 'room' || patch.teacherUid) notify(ctx, { to: [patch.assignedUid || patch.teacherUid], kind: 'system', title: `${d.type} ${patch.code} is assigned to you`, body: `${d.model || d.type}${d.serial ? ' · SN ' + d.serial : ''}`, link: `/${ctx.slug}` }).catch(() => {});
          m.close(); toast(`${d.number} → ${patch.assignedName} (${patch.code})`);
        } catch (ex) { globalThis.__ember.showError(err, friendlyError(ex)); }
      });
    });
    refreshIcons();
  };
  const ret = async d => {
    const F2 = await forms();
    F2.formModal({ title: `Return ${d.code}`, subtitle: `From ${d.assignedName}`, icon: 'undo-2', form: { sections: [{ fields: [{ id: 'status', type: 'select', label: 'Back to', required: true, options: [{ v: 'stock', l: 'In stock (ready to reassign)' }, { v: 'repair', l: 'In repair' }, { v: 'lost', l: 'Lost / stolen' }, { v: 'retired', l: 'Retired' }] }, { id: 'condition', type: 'text', label: 'Condition / note', span: 'sm:col-span-2' }] }] }, data: { status: 'stock' }, submit: 'Return device', onSubmit: async v => {
      await updateDoc(dref(ctx, 'devices', d.id), { status: v.status, code: d.number, assignedKind: '', assignedUid: '', assignedName: '', assignedId: '', room: '', teacherUid: '', returnedAt: Date.now(), updatedAt: serverTimestamp(), log: arrayUnion(stamp(ctx, `Returned from ${d.assignedName} (${d.code}) → ${DEVICE_STATUS[v.status][0]}${v.condition ? ' · ' + v.condition : ''}`)) });
      toast(`${d.code} returned`); return true;
    } });
  };
  const open = d => {
    const m = openModal({ size: 'lg', html: modalHeader({ title: escapeHtml(d.code || d.number), subtitle: `${escapeHtml(d.type)}${d.model ? ' · ' + escapeHtml(d.model) : ''} · asset ${escapeHtml(d.number)}`, icon: devIcon(d.type) }) + modalBody(`
      <dl class="grid sm:grid-cols-3 gap-4 mb-5">${[['Serial', d.serial], ['Status', DEVICE_STATUS[d.status]?.[0]], ['Assigned to', d.assignedName || '—'], ['Purchased', fmtDate(d.purchased)], ['Warranty ends', fmtDate(d.warranty)], ['Notes', d.notes]].map(([k, v]) => `<div><dt class="text-[11px] uppercase tracking-wider text-gray-500">${k}</dt><dd class="text-sm text-gray-200 mt-0.5">${escapeHtml(v || '—')}</dd></div>`).join('')}</dl>
      <h3 class="label">History</h3>${timeline(d.log)}`) + modalFooter(`<button class="btn btn-ghost" data-del>${ico('trash-2', 'w-4 h-4')} Delete</button><span class="flex-1"></span><button class="btn btn-secondary" data-edit>${ico('pencil', 'w-4 h-4')} Edit</button>${d.assignedKind ? `<button class="btn btn-secondary" data-ret>${ico('undo-2', 'w-4 h-4')} Return</button>` : `<button class="btn btn-primary" data-asg>${ico('user-plus', 'w-4 h-4')} Assign</button>`}`) });
    m.el.addEventListener('click', async e => {
      if (e.target.closest('[data-edit]')) { m.close(); register(d); }
      if (e.target.closest('[data-asg]')) { m.close(); assign(d); }
      if (e.target.closest('[data-ret]')) { m.close(); ret(d); }
      if (e.target.closest('[data-del]') && await confirmDialog({ title: `Delete ${d.number}?`, message: 'Use Return → Retired to keep its history instead.', confirmLabel: 'Delete', danger: true })) { await deleteDoc(dref(ctx, 'devices', d.id)).catch(ex => toast(friendlyError(ex), 'error')); m.close(); }
    });
    refreshIcons();
  };
  el.addEventListener('input', e => { if (e.target.id === 'dv-q') { q = e.target.value.trim().toLowerCase(); draw(); } });
  el.addEventListener('change', e => { if (e.target.id === 'dv-type') fType = e.target.value; if (e.target.id === 'dv-status') fStatus = e.target.value; if (e.target.id === 'dv-who') fWho = e.target.value; if (/dv-(type|status|who)/.test(e.target.id)) draw(); });
  el.addEventListener('click', e => {
    if (e.target.closest('#dv-add')) return register();
    if (e.target.closest('#dv-csv')) return csv('devices.csv', ['Device code', 'Asset tag', 'Type', 'Model', 'Serial', 'Status', 'Assigned to', 'Kind', 'ID', 'Room', 'Assigned at', 'Purchased', 'Warranty'], shown().map(d => [d.code, d.number, d.type, d.model, d.serial, DEVICE_STATUS[d.status]?.[0], d.assignedName, d.assignedKind, d.assignedId || '', d.room || '', d.assignedAt ? fmtStamp(d.assignedAt) : '', d.purchased, d.warranty]));
    const a = e.target.closest('[data-dv-assign]'); if (a) { e.stopPropagation(); return assign(devices.find(d => d.id === a.dataset.dvAssign)); }
    const r = e.target.closest('[data-dv-return]'); if (r) { e.stopPropagation(); return ret(devices.find(d => d.id === r.dataset.dvReturn)); }
    const row = e.target.closest('[data-dv]'); if (row) open(devices.find(d => d.id === row.dataset.dv));
  });
}

// "My devices" — shown on a student's Student Info and in a staff member's account menu.
export async function devicesFor(ctx, uid) {
  const snap = await getDocs(query(col(ctx, 'devices'), where('assignedUid', '==', uid))).catch(() => ({ docs: [] }));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
export const deviceCardsHTML = list => list.length ? `<div class="grid sm:grid-cols-2 gap-3">${list.map(d => `<div class="card p-4 flex items-center gap-3">${iconTile(devIcon(d.type), 'violet')}<div class="min-w-0"><div class="font-mono text-[#F59E0B]">${escapeHtml(d.code)}</div><div class="text-sm text-white">${escapeHtml(d.type)}${d.model ? ' · ' + escapeHtml(d.model) : ''}</div><div class="text-[11px] text-gray-500">${d.serial ? 'SN ' + escapeHtml(d.serial) + ' · ' : ''}since ${escapeHtml(fmtStamp(d.assignedAt))}${d.room ? ' · Room ' + escapeHtml(d.room) : ''}</div></div></div>`).join('')}</div>` : '<p class="text-sm text-gray-500">No devices assigned.</p>';
export async function openMyDevices(ctx) {
  const list = await devicesFor(ctx, ctx.me.uid);
  const m = openModal({ html: modalHeader({ title: 'My devices', subtitle: 'Devices IT has assigned to you. Contact IT if anything is wrong.', icon: 'laptop' }) + modalBody(deviceCardsHTML(list)) });
  refreshIcons(); return m;
}

// ═══════════════════════════════════════════════════════════════
// SCHEDULING (counselors) — every teacher has Period 1–7 sections; place each student into one class per
// period, or mark the period as shortened schedule / dual enrollment / OJT / etc.
// ═══════════════════════════════════════════════════════════════
async function scheduler(ctx, el, t) {
  el.innerHTML = skeletonRows(4, 'h-20');
  const S = await import('./sis.js' + BUILD), settings = await S.getSettings(ctx, { fresh: true });
  const periods = globalThis.__ember.classPeriods(settings), EXC = S.SCHEDULE_EXCEPTIONS;
  const [staffSnap, courseSnap] = await Promise.all([getDocs(col(ctx, 'users')), getDocs(col(ctx, 'courses'))]);
  let courses = courseSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  // Make sure every classroom teacher has a section in every period (teachers who haven't signed in yet too).
  const teachers = staffSnap.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.role === 'teacher' && !['nurse', 'counselor', 'office', 'security', 'support', 'it'].includes(u.category));
  let added = 0;
  for (const tch of teachers) for (const p of periods) if (!courses.some(c => c.ownerUid === tch.uid && c.periodId === p.id)) {
    try { const ref = await addDoc(col(ctx, 'courses'), { title: p.name, periodId: p.id, slot: true, ownerUid: tch.uid, ownerName: displayNameOf(tch), published: true, createdAt: serverTimestamp() }); courses.push({ id: ref.id, title: p.name, periodId: p.id, slot: true, ownerUid: tch.uid, ownerName: displayNameOf(tch) }); added++; } catch (e) { console.warn(e); }
  }
  if (added) toast(`Added ${plural(added, 'empty period section')} for teachers`);
  studentsCache = null;
  let kids = await students(ctx), sel = null, q = '', fGrade = '', show = 'need';
  if (!live(t)) return;
  const sections = pid => courses.filter(c => c.periodId === pid).sort((a, b) => (a.ownerName || '').localeCompare(b.ownerName || ''));
  const seats = cid => kids.filter(s => (s.enrolledCourseIds || []).includes(cid)).length;
  const slotOf = (s, pid) => { const c = courses.find(c => c.periodId === pid && (s.enrolledCourseIds || []).includes(c.id)); if (c) return { course: c }; const x = (s.scheduleExceptions || {})[pid]; return x ? { exception: x } : null; };
  const missing = s => periods.filter(p => !slotOf(s, p.id));
  const programs = s => [...new Set(Object.values(s.scheduleExceptions || {}).map(x => EXC.find(e => e[0] === x.type)?.[2]).filter(Boolean))];
  const needList = () => kids.filter(s => (!fGrade || String(s.gradeLevel) === fGrade) && (!q || `${displayNameOf(s)} ${s.studentNumber || ''}`.toLowerCase().includes(q)) && (show === 'all' || missing(s).length))
    .sort((a, b) => missing(b).length - missing(a).length || displayNameOf(a).localeCompare(displayNameOf(b)));
  const month = new Date().getMonth(), startOfYear = month >= 6 && month <= 8;
  if (!live(t) || !el?.isConnected) return;
  el.innerHTML = `${startOfYear ? `<div class="mb-4 p-3 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/5 text-sm text-gray-200">${ico('sparkles', 'w-4 h-4 inline -mt-0.5 text-[#F59E0B]')} New school year — students without full schedules are listed on the left.</div>` : ''}
    <div class="sched-wrap"><aside class="card overflow-hidden sched-side"><div class="p-4 border-b border-white/[0.06] space-y-2"><div class="flex items-center justify-between"><h2 class="text-white font-medium">Students</h2><span class="text-xs text-gray-500" id="sc-count"></span></div>
        <div class="segmented grid grid-cols-2" role="group"><button data-sc-show="need" aria-pressed="true">Need classes</button><button data-sc-show="all" aria-pressed="false">Everyone</button></div>
        <input id="sc-q" type="search" class="input !py-1.5" placeholder="Name or ID…" aria-label="Find student"><select id="sc-grade" class="input !py-1.5" aria-label="Grade" data-icon="graduation-cap"><option value="">All grades</option>${['K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map(g => `<option>${g}</option>`).join('')}</select></div>
        <div id="sc-list" class="sched-list"></div></aside>
      <section id="sc-main" class="min-w-0"></section></div>`;
  const drawList = () => {
    if (!$('#sc-count')) return;
    const l = needList(), need = kids.filter(s => missing(s).length).length;
    $('#sc-count').textContent = `${need} need classes`;
    $('#sc-list').innerHTML = l.length ? l.map(s => { const m = missing(s); return `<button class="sched-item ${sel?.uid === s.uid ? 'is-sel' : ''}" data-sc="${s.uid}"><span class="flex-1 min-w-0"><span class="block text-sm text-white truncate">${escapeHtml(displayNameOf(s))}</span><span class="block text-[11px] text-gray-500">${escapeHtml(s.studentNumber || '')} · Gr ${escapeHtml(String(s.gradeLevel ?? '—'))}${programs(s).length ? ' · ' + escapeHtml(programs(s).join(', ')) : ''}</span></span>${m.length === periods.length ? badge('No classes', 'red') : m.length ? badge(`Missing ${m.map(p => p.name.replace(/period\s*/i, 'P')).join(', ')}`, 'amber') : badge('Full', 'green')}</button>`; }).join('')
      : `<p class="text-sm text-gray-500 p-4">${show === 'need' ? 'Every student has a full schedule.' : 'No students match.'}</p>`;
    refreshIcons();
  };
  const drawMain = () => {
    const main = $("#sc-main"); if (!main) return;
    if (!sel) { main.innerHTML = `<div class="card p-8">${emptyState({ icon: 'calendar-range', title: 'Pick a student', text: 'Choose a student on the left to build their schedule.' })}</div>`; return refreshIcons(); }
    const s = kids.find(k => k.uid === sel.uid) || sel, short = S.isShortened(s), m = missing(s);
    main.innerHTML = `<section class="card overflow-hidden"><div class="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-white/[0.06]">${avatar(displayNameOf(s))}<div class="flex-1 min-w-0"><div class="text-white text-lg">${escapeHtml(displayNameOf(s))}</div><div class="text-[11px] text-gray-500">${escapeHtml(s.studentNumber || 'No ID')} · Grade ${escapeHtml(String(s.gradeLevel ?? '—'))} · ${escapeHtml(settings.schoolYear || schoolYear())}</div></div>
        ${short ? badge('Shortened schedule', 'amber') : badge('Full day', 'green')} ${programs(s).filter(p => p !== 'Shortened schedule').map(p => badge(escapeHtml(p), 'violet')).join(' ')} ${m.length ? badge(`${m.length} open`, 'amber') : ''}
        <a class="btn btn-ghost btn-sm" href="${buildUrl(`/${ctx.slug}/record/${s.uid}/schedule`)}">${ico('external-link', 'w-3.5 h-3.5')} Schedule</a></div>
      <div class="divide-y divide-white/[0.05]">${periods.map(p => { const slot = slotOf(s, p.id); const e = slot?.exception && (EXC.find(x => x[0] === slot.exception.type) || EXC.at(-1)); return `<div class="sched-row ${slot ? '' : 'is-open'}" data-pid="${p.id}"><div class="w-28 shrink-0"><div class="text-sm text-white">${escapeHtml(p.name)}</div><div class="text-[11px] text-gray-500 tabular-nums">${escapeHtml(fmt12(p.start))}–${escapeHtml(fmt12(p.end))}</div></div>
        ${slot?.course ? `<div class="flex-1 min-w-0"><div class="text-white truncate">${escapeHtml(slot.course.title || '')}</div><div class="text-[11px] text-gray-500">${escapeHtml(slot.course.ownerName || '')}${slot.course.room ? ' · Room ' + escapeHtml(slot.course.room) : ''} · ${plural(seats(slot.course.id), 'student')}</div></div><button class="btn btn-ghost btn-sm" data-sc-change="${p.id}">${ico('repeat', 'w-3.5 h-3.5')} Change</button><button class="btn-icon danger" data-sc-drop="${p.id}" aria-label="Remove from ${escapeHtml(p.name)}">${ico('x', 'w-4 h-4')}</button>`
          : e ? `<div class="flex-1 min-w-0"><div class="text-white flex items-center gap-2">${ico(e[3], 'w-4 h-4 text-[#A78BFA]')} ${escapeHtml(e[1])}</div><div class="text-[11px] text-gray-500">${escapeHtml([slot.exception.where, slot.exception.note].filter(Boolean).join(' · ') || 'Not in a class this period')}</div></div><button class="btn-icon danger" data-sc-drop="${p.id}" aria-label="Clear ${escapeHtml(p.name)}">${ico('x', 'w-4 h-4')}</button>`
          : `<div class="flex-1 min-w-0 flex flex-wrap gap-2"><select class="input !py-1.5 flex-1 min-w-[220px]" data-sc-pick="${p.id}" aria-label="Class for ${escapeHtml(p.name)}" data-icon="book-open"><option value="">Choose a class…</option>${sections(p.id).map(c => `<option value="${c.id}">${escapeHtml(c.title || p.name)} · ${escapeHtml(c.ownerName || '')}${c.room ? ' · Rm ' + escapeHtml(c.room) : ''} · ${plural(seats(c.id), 'student')}</option>`).join('')}</select><button class="btn btn-secondary btn-sm" data-sc-other="${p.id}">${ico('map-pin', 'w-3.5 h-3.5')} Not in class…</button></div>`}</div>`; }).join('')}</div></section>
      ${(s.scheduleLog || []).length ? `<section class="card p-5 mt-4"><h3 class="label">Schedule changes</h3>${timeline(s.scheduleLog)}</section>` : ''}`;
    refreshIcons();
  };
  const sref = s => dref(ctx, 'students', s.uid);
  const refresh = async () => { studentsCache = null; kids = await students(ctx); sel = kids.find(k => k.uid === sel?.uid) || sel; drawList(); drawMain(); };
  const dropCourse = async (s, c) => { await deleteDoc(doc(db, 'tenants', ctx.slug, 'courses', c.id, 'enrollments', s.uid)).catch(() => {}); await updateDoc(sref(s), { enrolledCourseIds: arrayRemove(c.id) }); };
  const place = async (s, pid, cid) => {
    const c = courses.find(x => x.id === cid), cur = slotOf(s, pid);
    if (cur?.course) await dropCourse(s, cur.course);
    await setDoc(doc(db, 'tenants', ctx.slug, 'courses', c.id, 'enrollments', s.uid), { studentId: s.uid, studentName: displayNameOf(s), username: s.username || '', enrolledAt: serverTimestamp(), enrolledBy: ctx.me.uid });
    await updateDoc(sref(s), { enrolledCourseIds: arrayUnion(c.id), [`scheduleExceptions.${pid}`]: deleteField(), scheduleLog: arrayUnion(stamp(ctx, `${pid.toUpperCase()}: ${c.title} (${c.ownerName || ''})`)) });
    toast(`${displayNameOf(s)} → ${c.title}`);
  };
  const other = s => forms().then(F => F.formModal({ title: `Not in a class · ${displayNameOf(s)}`, subtitle: 'Mark periods the student spends off campus or out of class.', icon: 'map-pin', form: { sections: [{ fields: [
      { id: 'type', type: 'radio', label: 'What', required: true, cols: 1, options: EXC.map(([v, l]) => ({ v, l })), span: 'sm:col-span-2' },
      { id: 'periods', type: 'checks', label: 'Periods', required: true, options: periods.map(p => ({ v: p.id, l: p.name })), span: 'sm:col-span-2' },
      { id: 'where', type: 'text', label: 'Where / organization', placeholder: 'e.g. Pasco-Hernando State College, Publix' }, { id: 'note', type: 'text', label: 'Note', placeholder: 'e.g. Leaves at 11:30 · transport by parent' }] }] },
    data: { type: 'early', periods: [] }, submit: 'Save', onSubmit: async d => {
      const patch = { scheduleLog: arrayUnion(stamp(ctx, `${d.periods.map(x => x.toUpperCase()).join(', ')}: ${EXC.find(e => e[0] === d.type)[1]}${d.where ? ' · ' + d.where : ''}`)) };
      for (const pid of d.periods) { const cur = slotOf(s, pid); if (cur?.course) await dropCourse(s, cur.course); patch[`scheduleExceptions.${pid}`] = { type: d.type, where: d.where || '', note: d.note || '', setBy: ctx.me.name, setAt: Date.now() }; }
      await updateDoc(sref(s), patch);
      const next = { ...(s.scheduleExceptions || {}) }; d.periods.forEach(pid => { next[pid] = { type: d.type }; });
      await updateDoc(sref(s), { scheduleType: S.isShortened({ scheduleExceptions: next }) ? 'Shortened' : 'Full' });
      toast('Schedule updated'); await refresh(); return true;
    } }));
  el.addEventListener('click', async e => {
    const sh = e.target.closest('[data-sc-show]'); if (sh) { show = sh.dataset.scShow; el.querySelectorAll('[data-sc-show]').forEach(b => b.setAttribute('aria-pressed', String(b === sh))); return drawList(); }
    const it = e.target.closest('[data-sc]'); if (it) { sel = kids.find(k => k.uid === it.dataset.sc); drawList(); return drawMain(); }
    const s = sel && kids.find(k => k.uid === sel.uid); if (!s) return;
    const dr = e.target.closest('[data-sc-drop]');
    if (dr) { const pid = dr.dataset.scDrop, cur = slotOf(s, pid); try { if (cur?.course) { await dropCourse(s, cur.course); await updateDoc(sref(s), { scheduleLog: arrayUnion(stamp(ctx, `${pid.toUpperCase()}: removed from ${cur.course.title}`)) }); } else { const next = { ...(s.scheduleExceptions || {}) }; delete next[pid]; await updateDoc(sref(s), { [`scheduleExceptions.${pid}`]: deleteField(), scheduleType: S.isShortened({ scheduleExceptions: next }) ? 'Shortened' : 'Full', scheduleLog: arrayUnion(stamp(ctx, `${pid.toUpperCase()}: cleared`)) }); } await refresh(); } catch (ex) { toast(friendlyError(ex), 'error'); } return; }
    const ch = e.target.closest('[data-sc-change]');
    if (ch) { const pid = ch.dataset.scChange, cur = slotOf(s, pid); await dropCourse(s, cur.course); return refresh(); }
    const ot = e.target.closest('[data-sc-other]'); if (ot) return other(s);
  });
  el.addEventListener('change', async e => {
    if (e.target.id === 'sc-grade') { fGrade = e.target.value; return drawList(); }
    const pk = e.target.closest('[data-sc-pick]'); if (!pk || !pk.value) return;
    const s = kids.find(k => k.uid === sel.uid);
    try { await place(s, pk.dataset.scPick, pk.value); await refresh(); } catch (ex) { toast(friendlyError(ex), 'error'); }
  });
  el.addEventListener('input', e => { if (e.target.id === 'sc-q') { q = e.target.value.trim().toLowerCase(); drawList(); } });
  drawList(); drawMain();
}
