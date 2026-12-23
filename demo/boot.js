// Ember demo bootstrap (runs before the app). Keeps the demo's browser storage separate from the real
// site's, loads the in-browser database (or builds a fresh one), and saves changes as visitors work.
(function () {
  const SEED_VERSION = 5;
  // 1. Everything the app stores in this tab is namespaced, so the demo never touches real sign-ins.
  const P = Storage.prototype, raw = { get: P.getItem, set: P.setItem, del: P.removeItem };
  const NS = 'ember-demo:';
  P.getItem = function (k) { return raw.get.call(this, NS + k); };
  P.setItem = function (k, v) { return raw.set.call(this, NS + k, v); };
  P.removeItem = function (k) { return raw.del.call(this, NS + k); };

  // 2. Timestamps are stored as { __ts: ms } and turned back into Firestore-like objects here.
  const ts = ms => ({ seconds: Math.floor(ms / 1000), nanoseconds: 0, toDate: () => new Date(ms), toMillis: () => ms });
  const decode = v => {
    if (Array.isArray(v)) return v.map(decode);
    if (v && typeof v === 'object') { if ('__ts' in v && Object.keys(v).length === 1) return ts(v.__ts); const o = {}; for (const k in v) o[k] = decode(v[k]); return o; }
    return v;
  };
  const encode = v => {
    if (Array.isArray(v)) return v.map(encode);
    if (v && typeof v === 'object') { if (typeof v.toDate === 'function') return { __ts: v.toDate().getTime() }; const o = {}; for (const k in v) o[k] = encode(v[k]); return o; }
    return v;
  };
  const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

  // 3. Load the saved demo (same day, same version) or build a fresh school.
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('db') || 'null'); } catch (e) {}
  let store, accounts, session = null;
  if (saved && saved.v === SEED_VERSION && saved.day === todayKey()) {
    store = new Map(saved.store.map(([k, v]) => [k, decode(v)])); accounts = saved.accounts; session = saved.session || null;
  } else {
    const fresh = window.EmberDemoSeed();
    store = new Map(fresh.entries.map(([k, v]) => [k, decode(v)])); accounts = fresh.accounts;
    try { localStorage.removeItem('ember_kiosk_device'); } catch (e) {}
  }

  let timer = null, first = 0, resetting = false;
  addEventListener('pagehide', () => { if (timer && !resetting) FB.flush(); });
  const FB = window.__fb = {
    store, accounts, ops: [], session, demo: true,
    // Debounced, but never held off for more than 2 seconds, and flushed when the page closes.
    save() { if (!timer) first = Date.now(); clearTimeout(timer); timer = setTimeout(FB.flush, Date.now() - first > 2000 ? 0 : 400); },
    flush() { clearTimeout(timer); timer = null; if (resetting) return; try { localStorage.setItem('db', JSON.stringify({ v: SEED_VERSION, day: todayKey(), store: [...store].map(([k, v]) => [k, encode(v)]), accounts, session: FB.session })); } catch (e) { console.warn('Demo data could not be saved in this browser', e); } },
    reset() { resetting = true; clearTimeout(timer); timer = null; try { // Start over completely: data, sign-in, tour progress and the welcome screen.
      for (const st of [localStorage, sessionStorage]) for (let i = st.length - 1; i >= 0; i--) { const k = st.key(i); if (k && k.startsWith(NS)) raw.del.call(st, k); }
    } catch (e) {} location.href = (window.EMBER_BASE || '/emberlms/demo') + '/'; },
    // The few server-side checks the app relies on (the real site enforces these with Firestore rules).
    deny(op, path, data) {
      if (op === 'set' && /\/kioskChecks\//.test(path)) {
        const slug = path.split('/')[1], st = store.get(`tenants/${slug}/students/${data.studentUid}`);
        return !st || String(st.studentNumber || '').replace(/\D/g, '') !== data.code;
      }
      if (op === 'set' && /^usernames\//.test(path)) return store.has(path);
      return false;
    },
  };
  // A kiosk device in the demo opens straight into Room 101's kiosk.
  try { if (!localStorage.getItem('ember_kiosk_device')) localStorage.setItem('ember_kiosk_device', JSON.stringify({ slug: 'maplewood', email: 'kroom101@kiosk.emberlms.local', password: 'demo1234', kioskId: 'kiosk_demo', teacherName: 'Maya Alvarez', teacherEmail: 'maya.alvarez@maplewood.emberlms.local' })); } catch (e) {}
})();
