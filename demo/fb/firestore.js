// Demo stand-in for firebase-firestore: an in-memory database (window.__fb.store) saved to this browser.
const FB = window.__fb;
const store = FB.store;
const SENT = Symbol('sentinel');
const listeners = new Set();
export function getFirestore(app) { return { type: 'db', app: app?.name || '[DEFAULT]' }; }
const join = (...p) => p.filter(Boolean).join('/');
const base = p => (p && p.path) || '';
function docRef(path) { const segs = path.split('/'); return { type: 'doc', path, id: segs[segs.length - 1], parent: collRef(segs.slice(0, -1).join('/')) }; }
function collRef(path) { const segs = path.split('/'); return { type: 'coll', path, id: segs[segs.length - 1], get parent() { return segs.length > 1 ? docRef(segs.slice(0, -1).join('/')) : null; } }; }
export function doc(parent, ...segs) {
  if (parent && parent.type === 'coll' && !segs.length) return docRef(join(parent.path, 'auto' + Math.random().toString(36).slice(2, 10)));
  const r = docRef(join(base(parent), ...segs)); if (parent && parent.type === 'db' && parent.app !== '[DEFAULT]') r.app = parent.app; return r;
}
export function collection(parent, ...segs) { return collRef(join(base(parent), ...segs)); }
export function collectionGroup(db, id) { return { type: 'query', group: id, constraints: [] }; }
export function query(ref, ...c) { return ref.type === 'query' ? { ...ref, constraints: [...ref.constraints, ...c] } : { type: 'query', coll: ref, constraints: c }; }
export const where = (f, op, v) => ({ k: 'where', f, op, v });
export const orderBy = (f, d = 'asc') => ({ k: 'orderBy', f, d });
export const limit = n => ({ k: 'limit', n });
const ts = d => { const ms = d.getTime(); return { seconds: Math.floor(ms / 1000), nanoseconds: 0, toDate: () => new Date(ms), toMillis: () => ms }; };
export const serverTimestamp = () => ({ [SENT]: 'ts' });
export const increment = n => ({ [SENT]: 'inc', n });
export const deleteField = () => ({ [SENT]: 'del' });
export const arrayUnion = (...v) => ({ [SENT]: 'union', v });
export const arrayRemove = (...v) => ({ [SENT]: 'remove', v });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function resolve(prev, data) {
  const out = { ...(prev || {}) };
  for (let [k, v] of Object.entries(data)) {
    if (k.includes('.')) { const [head, ...rest] = k.split('.'); const inner = resolve(out[head] && typeof out[head] === 'object' && !out[head].toDate ? out[head] : {}, { [rest.join('.')]: v }); out[head] = inner; continue; }
    if (v && v[SENT] === 'del') delete out[k];
    else if (v && v[SENT] === 'inc') out[k] = (out[k] || 0) + v.n;
    else if (v && v[SENT] === 'ts') out[k] = ts(new Date());
    else if (v && v[SENT] === 'union') { const arr = [...(out[k] || [])]; v.v.forEach(x => { if (!arr.some(y => same(x, y))) arr.push(x); }); out[k] = arr; }
    else if (v && v[SENT] === 'remove') out[k] = (out[k] || []).filter(x => !v.v.some(y => same(x, y)));
    else if (v instanceof Date) out[k] = ts(v);
    else if (v && typeof v === 'object' && !Array.isArray(v) && !v.toDate && !(v[SENT])) out[k] = resolve({}, v);
    else out[k] = v;
  }
  return out;
}
function clone(v) { if (v && v.toDate) return ts(v.toDate()); if (Array.isArray(v)) return v.map(clone); if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = clone(x); return o; } return v; }
const snapDoc = path => { const d = store.get(path); const r = docRef(path); return { id: r.id, ref: r, exists: () => !!d, data: () => d ? clone(d) : undefined }; };
const val = v => v && v.toDate ? v.toDate().getTime() : v;
function run(q) {
  let paths;
  if (q.type === 'coll') q = { coll: q, constraints: [] };
  if (q.group) paths = [...store.keys()].filter(p => { const s = p.split('/'); return s.length >= 2 && s[s.length - 2] === q.group; });
  else { const cp = q.coll.path; const n = cp.split('/').length + 1; paths = [...store.keys()].filter(p => p.startsWith(cp + '/') && p.split('/').length === n); }
  let docs = paths.map(snapDoc);
  for (const c of q.constraints) {
    if (c.k === 'where') docs = docs.filter(d => { const x = d.data()[c.f]; return c.op === '==' ? val(x) === val(c.v) : c.op === 'array-contains' ? (x || []).includes(c.v) : c.op === 'in' ? c.v.includes(x) : c.op === '>=' ? val(x) >= val(c.v) : c.op === '<=' ? val(x) <= val(c.v) : c.op === '>' ? val(x) > val(c.v) : c.op === '<' ? val(x) < val(c.v) : c.op === '!=' ? val(x) !== val(c.v) : true; });
    if (c.k === 'orderBy') { docs = docs.filter(d => d.data()[c.f] !== undefined); docs.sort((a, b) => { const x = val(a.data()[c.f]), y = val(b.data()[c.f]); return (x > y ? 1 : x < y ? -1 : 0) * (c.d === 'desc' ? -1 : 1); }); }
  }
  const lim = q.constraints.find(c => c.k === 'limit'); if (lim) docs = docs.slice(0, lim.n);
  if (!run.silent) { FB.reads = (FB.reads || 0) + Math.max(1, docs.length); FB.queries = (FB.queries || 0) + 1; }
  return { docs, empty: !docs.length, size: docs.length, forEach: f => docs.forEach(f) };
}
const notify = () => { FB.save(); setTimeout(() => listeners.forEach(l => l()), 0); };
const gate = (op, path, data) => { if (FB.deny && FB.deny(op, path, data)) { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; } };
export async function getDoc(r) { if (!r.app) gate('get', r.path); FB.reads = (FB.reads || 0) + 1; FB.gets = (FB.gets || 0) + 1; return snapDoc(r.path); }
export async function getDocs(q) { return run(q); }
export async function getCountFromServer(q) { run.silent = true; const n = run(q).size; run.silent = false; FB.reads = (FB.reads || 0) + Math.max(1, Math.ceil(n / 1000)); FB.queries = (FB.queries || 0) + 1; return { data: () => ({ count: n }) }; }
export async function setDoc(r, data, opts) { gate(store.has(r.path) ? 'update' : 'set', r.path, data); store.set(r.path, resolve(opts && opts.merge ? store.get(r.path) : null, data)); notify(); }
export async function addDoc(c, data) { const r = doc(c); gate('add', r.path, data); store.set(r.path, resolve(null, data)); notify(); return r; }
export async function updateDoc(r, data) { gate('update', r.path, data); if (!store.has(r.path)) { const e = new Error('No document to update'); e.code = 'not-found'; throw e; } store.set(r.path, resolve(store.get(r.path), data)); notify(); }
export async function deleteDoc(r) { gate('delete', r.path); store.delete(r.path); notify(); }
export function writeBatch() { const ops = []; return { set: (r, d, o) => ops.push(() => setDoc(r, d, o)), update: (r, d) => ops.push(() => updateDoc(r, d)), delete: r => ops.push(() => deleteDoc(r)), commit: async () => { for (const o of ops) await o(); } }; }
export function onSnapshot(target, cb, onErr) {
  let alive = true;
  let first = true;
  const fire = () => { if (!alive) return; try { run.silent = !first; const r = target.type === 'doc' ? snapDoc(target.path) : run(target); run.silent = false; if (first && target.type === 'doc') FB.reads = (FB.reads || 0) + 1; first = false; cb(r); } catch (e) { run.silent = false; onErr && onErr(e); } };
  listeners.add(fire); setTimeout(fire, 0);
  return () => { alive = false; listeners.delete(fire); };
}
export async function runTransaction(db, fn) { const ops = []; const tx = { get: r => getDoc(r), set: (r, d, o) => { ops.push(() => setDoc(r, d, o)); return tx; }, update: (r, d) => { ops.push(() => updateDoc(r, d)); return tx; }, delete: r => { ops.push(() => deleteDoc(r)); return tx; } }; const out = await fn(tx); for (const o of ops) await o(); return out; }
