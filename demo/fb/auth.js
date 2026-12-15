// Demo stand-in for firebase-auth, backed by the in-browser demo accounts (window.__fb).
const FB = window.__fb;
const auths = {};
function err(code) { const e = new Error(code); e.code = code; return e; }
const mk = rec => ({ uid: rec.uid, email: rec.email, displayName: rec.displayName || null, photoURL: null, providerData: [{ providerId: 'password' }] });
export class GoogleAuthProvider {}
export function getAuth(app) {
  if (!auths[app.name]) {
    const a = auths[app.name] = { app, currentUser: null, listeners: [] };
    if (app.name === '[DEFAULT]' && FB.session) { const rec = FB.accounts.find(x => x.uid === FB.session); if (rec) a.currentUser = mk(rec); }
  }
  return auths[app.name];
}
async function setUser(auth, u) {
  auth.currentUser = u;
  if (auth.app.name === '[DEFAULT]') { FB.user = u; FB.session = u ? u.uid : null; FB.save(); }
  await Promise.resolve();
  auth.listeners.forEach(l => l(u));
}
export async function signInWithEmailAndPassword(auth, email, pw) {
  const rec = FB.accounts.find(a => a.email.toLowerCase() === String(email).toLowerCase());
  if (!rec || rec.password !== pw) throw err('auth/invalid-credential');
  const u = mk(rec); await setUser(auth, u); return { user: u };
}
export async function createUserWithEmailAndPassword(auth, email, pw) {
  if (FB.accounts.find(a => a.email.toLowerCase() === String(email).toLowerCase())) throw err('auth/email-already-in-use');
  if (String(pw).length < 6) throw err('auth/weak-password');
  const rec = { uid: 'u' + Math.random().toString(36).slice(2, 10), email, password: pw };
  FB.accounts.push(rec); FB.save();
  const u = mk(rec); await setUser(auth, u); return { user: u };
}
export async function signInWithPopup() { throw err('auth/operation-not-supported-in-this-environment'); }
export async function signOut(auth) { await setUser(auth, null); }
export function onAuthStateChanged(auth, cb) { auth.listeners.push(cb); setTimeout(() => cb(auth.currentUser), 10); return () => { auth.listeners = auth.listeners.filter(l => l !== cb); }; }
export async function sendPasswordResetEmail() {}
export const EmailAuthProvider = { credential: (email, password) => ({ email, password }) };
export async function reauthenticateWithCredential(user, cred) { const rec = FB.accounts.find(a => a.uid === user.uid); if (!rec || rec.email.toLowerCase() !== String(cred.email).toLowerCase() || rec.password !== cred.password) throw err('auth/invalid-credential'); return { user }; }
export async function updatePassword(user, pw) { const rec = FB.accounts.find(a => a.uid === user.uid); if (String(pw).length < 6) throw err('auth/weak-password'); rec.password = pw; FB.save(); }
