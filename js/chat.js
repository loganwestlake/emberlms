// Chat (the Inbox): people on the left, conversations on the right, like Microsoft Teams.
// Direct and group chats, school channels (General, Staff, one per grade), reactions, replies,
// editing, forwarding, formatting, emoji, files, important messages, pinning, muting and reporting.
import {
  doc, getDoc, getDocs, setDoc, addDoc, updateDoc, collection, query, where, orderBy, limit, onSnapshot, serverTimestamp, arrayUnion, arrayRemove
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
const E = globalThis.__ember;
const {
  db, $, $$, ico, refreshIcons, escapeHtml, displayNameOf, avatar, buildUrl, navigate, tsMillis, toast, friendlyError, copyText,
  render, setTitle, tenantPage, unsubs, live, routeTokenNow, confirmDialog, openModal, modalHeader, modalBody, modalFooter, notify, withBusy
} = E;
const BUILD = new URL(import.meta.url).search;

// ── Helpers ─────────────────────────────────────────────────────────
const ms = v => v ? (typeof v === 'number' ? v : tsMillis(v)) : 0;
const tcol = (ctx, ...p) => collection(db, 'tenants', ctx.slug, ...p);
const tdoc = (ctx, ...p) => doc(db, 'tenants', ctx.slug, ...p);
const isChan = id => /^ch_/.test(id || '');
const MAX_FILES = 700 * 1024; // files ride inside the message (Firestore documents max out at 1 MB)
const REACTIONS = [['like', '👍'], ['heart', '❤️'], ['laugh', '😂'], ['wow', '😮'], ['sad', '😢'], ['pray', '🙏']];
const EMOJI = ('😀 😃 😄 😁 😆 😅 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤪 🤗 🤔 🤫 🤐 😐 😑 😶 🙄 😏 😬 😌 😴 😷 🤒 🥳 😎 🤓 🧐 😕 😟 😮 😲 😳 🥺 😢 😭 😤 😡 🤯 😱 '
  + '👍 👎 👏 🙌 👋 🤝 🙏 💪 ✌️ 🤞 👌 👀 🧠 ❤️ 🧡 💛 💚 💙 💜 🖤 💯 ✨ 🔥 ⭐ 🌟 🎉 🎊 🎈 🎁 🏆 🥇 🏅 ⚽ 🏀 🏈 ⚾ 🎾 🏐 🎨 🎭 🎵 🎶 📚 📖 ✏️ 📝 📎 📌 📅 ⏰ ✅ ❌ ⚠️ ❓ ❗ 💡 🔔 📣 🚌 🍎 🍕 🍔 🌮 🍪 ☕ 🌞 🌈 ❄️ 🌧️ 🐶 🐱 🦁 🐻 🐼 🐸').split(' ');
const fmtTime = t => t ? new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
const fmtWhen = t => { if (!t) return ''; const d = new Date(t), n = new Date(); if (d.toDateString() === n.toDateString()) return fmtTime(t); const y = new Date(n); y.setDate(n.getDate() - 1); if (d.toDateString() === y.toDateString()) return 'Yesterday'; return d.toLocaleDateString(undefined, n - d < 6 * 864e5 ? { weekday: 'short' } : { month: 'numeric', day: 'numeric' }); };
const dayLabel = t => { const d = new Date(t), n = new Date(); if (d.toDateString() === n.toDateString()) return 'Today'; const y = new Date(n); y.setDate(n.getDate() - 1); if (d.toDateString() === y.toDateString()) return 'Yesterday'; return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }); };
const sizeLabel = b => b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
const plain = s => String(s || '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/~~(.+?)~~/g, '$1').replace(/(^|\W)[_*](.+?)[_*](?=\W|$)/g, '$1$2').replace(/`([^`]+)`/g, '$1').replace(/\s+/g, ' ').trim();

// Safe formatting: escape first, then **bold**, *italic*, ~~strike~~, `code`, bullet/numbered lists and links.
function fmt(src) {
  const inline = t => escapeHtml(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/(^|[\s(])[_*]([^_*\n]+)[_*](?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
    .replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)]/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  const out = []; let list = null;
  for (const line of String(src || '').split('\n')) {
    const b = line.match(/^\s*[-•*]\s+(.*)/), n = line.match(/^\s*\d+[.)]\s+(.*)/);
    const kind = b ? 'ul' : n ? 'ol' : null;
    if (kind) { if (list?.kind !== kind) { if (list) out.push(`</${list.kind}>`); list = { kind }; out.push(`<${kind}>`); } out.push(`<li>${inline((b || n)[1])}</li>`); continue; }
    if (list) { out.push(`</${list.kind}>`); list = null; }
    out.push(line.trim() ? `<p>${inline(line)}</p>` : '<p class="msg-gap"></p>');
  }
  if (list) out.push(`</${list.kind}>`);
  return out.join('');
}

// ── People you can message ──────────────────────────────────────────
let peopleCache = null;
async function loadPeople(ctx) {
  if (peopleCache?.key === `${ctx.slug}|${ctx.me.uid}` && Date.now() - peopleCache.at < 120000) return peopleCache.list;
  const docs = c => getDocs(tcol(ctx, c)).then(s => s.docs.map(d => ({ uid: d.id, ...d.data() }))).catch(() => []);
  let list = [];
  if (ctx.isRealTeacher) {
    const [staff, students, families, dir] = await Promise.all([docs('users'), docs('students'), docs('guardians'), docs('directory')]);
    const st = Object.fromEntries(dir.map(d => [d.uid, d]));
    list = [
      ...staff.map(u => ({ uid: u.uid, name: displayNameOf(u), kind: 'staff', sub: u.role === 'admin' ? (u.title || 'Administrator') : (u.title || 'Teacher'), photo: u.photoURL, status: st[u.uid]?.status, statusMsg: st[u.uid]?.statusMsg })),
      ...students.filter(s => s.status !== 'pending' && s.status !== 'rejected').map(s => ({ uid: s.uid, name: displayNameOf(s), kind: 'student', grade: String(s.gradeLevel ?? ''), sub: [s.gradeLevel && `Grade ${s.gradeLevel}`, s.studentNumber].filter(Boolean).join(' · '), photo: s.photoURL })),
      ...families.map(g => ({ uid: g.uid, name: displayNameOf(g), kind: 'family', sub: 'Family', photo: g.photoURL })),
    ];
  } else {
    list = (await getDocs(query(tcol(ctx, 'directory'), where('kind', '==', 'staff'))).then(s => s.docs.map(d => ({ uid: d.id, ...d.data() }))).catch(() => []))
      .map(d => ({ uid: d.uid, name: d.name, kind: 'staff', sub: d.title || 'Staff', photo: d.photoURL, status: d.status, statusMsg: d.statusMsg }));
  }
  list = list.filter(p => p.uid !== ctx.me.uid && p.name).sort((a, b) => a.name.localeCompare(b.name));
  peopleCache = { key: `${ctx.slug}|${ctx.me.uid}`, at: Date.now(), list };
  return list;
}
// Staff keep a directory entry (name, title, status) so students and families can find them.
async function syncDirectory(ctx) {
  if (!ctx.isRealTeacher) return;
  try {
    const me = (await getDoc(tdoc(ctx, 'users', ctx.me.uid))).data() || {};
    await setDoc(tdoc(ctx, 'directory', ctx.me.uid), { kind: 'staff', name: ctx.me.name, title: me.title || (me.role === 'admin' ? 'Administrator' : 'Teacher'), photoURL: me.photoURL || null }, { merge: true });
    if (ctx.isAdmin) {
      const [staff, dir] = await Promise.all([getDocs(tcol(ctx, 'users')), getDocs(tcol(ctx, 'directory'))]);
      const have = new Set(dir.docs.map(d => d.id));
      await Promise.all(staff.docs.filter(d => !have.has(d.id)).map(d => { const u = d.data(); return setDoc(tdoc(ctx, 'directory', d.id), { kind: 'staff', name: displayNameOf(u), title: u.title || (u.role === 'admin' ? 'Administrator' : 'Teacher'), photoURL: u.photoURL || null }, { merge: true }); }));
    }
  } catch (e) { console.warn('directory', e); }
}

// Which channels this person is in.
function myChannels(ctx, grades = []) {
  const out = [];
  if (ctx.isRealTeacher || ctx.isStudent) out.push({ id: 'ch_general', title: 'General', icon: 'hash', desc: 'Everyone at the school: staff and students.' });
  if (ctx.isRealTeacher) out.push({ id: 'ch_staff', title: 'Staff lounge', icon: 'coffee', desc: 'All staff. Students and families can’t see this channel.' });
  const gs = ctx.isStudent ? [String(ctx.roleInfo?.data?.gradeLevel ?? '')].filter(Boolean) : grades;
  gs.forEach(g => out.push({ id: `ch_grade_${g}`, title: g === 'K' ? 'Kindergarten' : `Grade ${g}`, icon: 'graduation-cap', grade: g, desc: `Grade ${g} students and all staff.` }));
  return out;
}
const gradeSort = (a, b) => (a === 'K' ? -1 : b === 'K' ? 1 : Number(a) - Number(b));
const gradesOf = list => [...new Set(list.filter(x => x.kind === 'student' && x.grade).map(x => x.grade))].sort(gradeSort);
const STATUS = { available: ['Available', '#22c55e'], busy: ['Busy', '#ef4444'], dnd: ['Do not disturb', '#ef4444'], away: ['Away', '#f59e0b'], offline: ['Appear offline', '#6b7280'] };
const dot = s => s && STATUS[s] ? `<span class="chat-presence" style="background:${STATUS[s][1]}" title="${STATUS[s][0]}"></span>` : '';

// ── The view ────────────────────────────────────────────────────────
export async function viewChat(ctx, convId = null) {
  const t = routeTokenNow(), me = ctx.me.uid;
  const params = new URLSearchParams(location.search);
  const isNew = convId === 'new';
  setTitle('Chat', ctx.tenant.name);
  render(tenantPage(ctx, 'inbox', `<div class="chat-app ${convId ? 'has-conv' : ''}">
    <aside class="chat-side">
      <div class="chat-side-head"><h1 class="chat-h1">Chat</h1><div class="flex items-center gap-1">
        <button class="btn-icon" data-c="search" aria-label="Search chats" title="Search chats">${ico('search', 'w-4 h-4')}</button>
        ${ctx.isRealTeacher ? `<button class="btn-icon" data-c="status" aria-label="Set your status" title="Your status" id="chat-me">${avatar(ctx.me.name, null, 'w-6 h-6', 'text-[9px]')}</button>` : ''}
        <a class="btn-icon" href="${buildUrl(`/${ctx.slug}/inbox/new`)}" aria-label="New chat" title="New chat (Alt+N)">${ico('square-pen', 'w-4 h-4')}</a></div></div>
      <div class="segmented grid grid-cols-2 mx-3 mb-2" role="tablist"><button data-tab="chats" aria-pressed="true">${ico('message-square', 'w-3.5 h-3.5')} Chats</button><button data-tab="people" aria-pressed="false">${ico('users', 'w-3.5 h-3.5')} People</button></div>
      <div class="chat-search hidden px-3 pb-2"><input type="search" id="chat-q" class="input !py-1.5" placeholder="Search names and messages…" aria-label="Search chats"></div>
      <div class="chat-filters px-3 pb-2" role="group" aria-label="Filter chats">${[['unread', 'Unread'], ['pinned', 'Pinned'], ['channels', 'Channels'], ['chats', 'Chats'], ['muted', 'Muted']].map(([k, l]) => `<button class="chat-chip" data-filter="${k}" aria-pressed="false">${l}</button>`).join('')}</div>
      <div id="chat-list" class="chat-list"></div>
    </aside>
    <section id="chat-main" class="chat-main"></section>
  </div>`));
  const listEl = $('#chat-list'), mainEl = $('#chat-main');
  let convs = [], chans = {}, prefs = {}, people = [], tab = 'chats', filter = '', q = '', grades = [];
  // Staff see every grade's channel; until the student list loads, use what we know already.
  if (ctx.isRealTeacher) {
    if (peopleCache?.key === `${ctx.slug}|${me}`) { people = peopleCache.list; grades = gradesOf(people); }
    const g = /^ch_grade_(.+)$/.exec(convId || '')?.[1]; if (g && !grades.includes(g)) grades.push(g);
  }
  const savePrefs = async patch => {
    const ref = tdoc(ctx, 'chatPrefs', me);
    try { await updateDoc(ref, patch); } catch (e) {
      const obj = {}; for (const [k, v] of Object.entries(patch)) { const [a, b] = k.split('.'); if (b) (obj[a] ||= {})[b] = v; else obj[a] = v; }
      await setDoc(ref, obj, { merge: true }).catch(ex => toast(friendlyError(ex), 'error'));
    }
  };
  syncDirectory(ctx);

  // Data: my chats, my channels, my settings.
  unsubs.push(onSnapshot(query(tcol(ctx, 'conversations'), where('participants', 'array-contains', me)), s => { convs = s.docs.map(d => ({ id: d.id, ...d.data() })); if (live(t)) { drawList(); drawHeadIfOpen(); } }, e => console.warn(e)));
  unsubs.push(onSnapshot(tdoc(ctx, 'chatPrefs', me), s => { prefs = s.exists() ? s.data() : {}; if (live(t)) drawList(); }, () => {}));
  const channels = () => myChannels(ctx, grades);
  const watchChannels = () => channels().forEach(c => { if (chans[c.id]) return; chans[c.id] = { id: c.id }; unsubs.push(onSnapshot(tdoc(ctx, 'conversations', c.id), s => { chans[c.id] = { id: c.id, ...(s.data() || {}) }; if (live(t)) { drawList(); drawHeadIfOpen(); } }, () => {})); });
  watchChannels();
  loadPeople(ctx).then(p => { people = p; if (ctx.isRealTeacher) { grades = [...new Set([...gradesOf(p), ...grades])].sort(gradeSort); watchChannels(); } if (live(t)) drawList(); });

  // ── List ──
  const titleOf = c => {
    if (isChan(c.id)) return channels().find(x => x.id === c.id)?.title || c.title || 'Channel';
    if (c.title) return c.title;
    const others = Object.entries(c.names || {}).filter(([u]) => u !== me).map(([, n]) => n);
    return others.join(', ') || c.subject || 'Just you';
  };
  const lastAt = c => ms(c.lastAt);
  const unreadOf = c => {
    if (!c.lastAt || c.lastSenderUid === me) return (prefs.unread || []).includes(c.id);
    if ((prefs.unread || []).includes(c.id)) return true;
    return isChan(c.id) ? lastAt(c) > (prefs.read?.[c.id] || 0) : !(c.readBy || []).includes(me);
  };
  const allItems = () => {
    const ch = channels().map(c => ({ ...c, ...(chans[c.id] || {}), id: c.id, isChannel: true }));
    const cv = convs.filter(c => !(prefs.hidden?.[c.id] && prefs.hidden[c.id] >= lastAt(c)));
    return [...ch, ...cv];
  };
  const otherUid = c => (c.participants || []).find(u => u !== me);
  const itemPic = c => {
    if (c.isChannel) return `<span class="chat-ch-ico">${ico(channels().find(x => x.id === c.id)?.icon || 'hash', 'w-4 h-4')}</span>`;
    if ((c.participants || []).length > 2) return `<span class="chat-ch-ico is-group">${ico('users', 'w-4 h-4')}</span>`;
    const p = people.find(x => x.uid === otherUid(c));
    return `<span class="relative shrink-0">${avatar(titleOf(c), p?.photo, 'w-9 h-9', 'text-[11px]')}${dot(p?.status)}</span>`;
  };
  const itemHTML = c => {
    const un = unreadOf(c), muted = (prefs.muted || []).includes(c.id), pinned = (prefs.pinned || []).includes(c.id);
    const who = c.lastSenderUid === me ? 'You: ' : c.isChannel || (c.participants || []).length > 2 ? (c.lastSenderName ? `${c.lastSenderName.split(' ')[0]}: ` : '') : '';
    return `<a href="${buildUrl(`/${ctx.slug}/inbox/${c.id}`)}" class="chat-item ${c.id === convId ? 'is-on' : ''} ${un ? 'is-unread' : ''}" data-conv="${escapeHtml(c.id)}">
      ${itemPic(c)}<span class="min-w-0 flex-1"><span class="flex items-center gap-1.5"><span class="chat-item-title">${escapeHtml(titleOf(c))}</span>${c.lastImportant && un ? `<span class="chat-imp-dot" title="Important">!</span>` : ''}${muted ? ico('bell-off', 'w-3 h-3 text-gray-600 shrink-0') : ''}<span class="chat-item-time">${escapeHtml(fmtWhen(lastAt(c)))}</span></span>
      <span class="chat-item-sub">${c.lastMessage ? escapeHtml(who + c.lastMessage) : `<span class="text-gray-600">${c.isChannel ? escapeHtml(channels().find(x => x.id === c.id)?.desc || '') : 'No messages yet'}</span>`}</span></span>
      ${pinned ? `<span class="chat-pin" title="Pinned">${ico('pin', 'w-3 h-3')}</span>` : ''}${un && !muted ? '<span class="chat-unread-dot" aria-label="Unread"></span>' : ''}
      <button class="chat-item-more" data-more="${escapeHtml(c.id)}" aria-label="More options for ${escapeHtml(titleOf(c))}">${ico('ellipsis', 'w-4 h-4')}</button></a>`;
  };
  function drawList() {
    if (!listEl.isConnected) return;
    $$('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    $$('[data-filter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === filter)));
    $('.chat-filters').classList.toggle('hidden', tab !== 'chats');
    if (tab === 'people') return drawPeople();
    let items = allItems();
    if (q) items = items.filter(c => `${titleOf(c)} ${c.lastMessage || ''}`.toLowerCase().includes(q));
    if (filter === 'unread') items = items.filter(unreadOf);
    if (filter === 'pinned') items = items.filter(c => (prefs.pinned || []).includes(c.id));
    if (filter === 'channels') items = items.filter(c => c.isChannel);
    if (filter === 'chats') items = items.filter(c => !c.isChannel);
    if (filter === 'muted') items = items.filter(c => (prefs.muted || []).includes(c.id));
    const pinned = items.filter(c => (prefs.pinned || []).includes(c.id));
    const rest = items.filter(c => !pinned.includes(c));
    const ch = rest.filter(c => c.isChannel), cv = rest.filter(c => !c.isChannel).sort((a, b) => lastAt(b) - lastAt(a));
    const sec = (key, label, arr) => arr.length ? `<div class="chat-sec"><button class="chat-sec-head" data-collapse="${key}" aria-expanded="${!(prefs.collapsed || []).includes(key)}">${ico('chevron-down', 'w-3.5 h-3.5')} ${label}</button>${(prefs.collapsed || []).includes(key) ? '' : arr.map(itemHTML).join('')}</div>` : '';
    const newRow = isNew ? `<div class="chat-item is-on"><span class="chat-ch-ico">${ico('message-square-plus', 'w-4 h-4')}</span><span class="chat-item-title">New message</span></div>` : '';
    listEl.innerHTML = newRow + (items.length ? sec('pinned', 'Pinned', pinned) + sec('channels', 'Channels', ch) + sec('chats', 'Chats', cv)
      : `<div class="p-6 text-center text-sm text-gray-500">${q || filter ? 'Nothing matches.' : 'No chats yet.'}</div>`)
      + (!convs.length && !q && !filter ? `<div class="chat-empty-tip">${ico('sparkles', 'w-4 h-4 text-[#F59E0B]')}<span>Start a chat with anyone ${ctx.isRealTeacher ? 'at your school' : 'on staff'}. Open <b>People</b> or press <a href="${buildUrl(`/${ctx.slug}/inbox/new`)}">New chat</a>.</span></div>` : '');
    refreshIcons();
  }
  function drawPeople() {
    const list = people.filter(p => !q || `${p.name} ${p.sub}`.toLowerCase().includes(q));
    const groups = ctx.isRealTeacher ? [['staff', 'Staff'], ...grades.map(g => [`g${g}`, g === 'K' ? 'Kindergarten' : `Grade ${g}`]), ['family', 'Families']] : [['staff', 'Staff']];
    const inGroup = (k, p) => k === 'staff' ? p.kind === 'staff' : k === 'family' ? p.kind === 'family' : p.kind === 'student' && `g${p.grade}` === k;
    listEl.innerHTML = list.length ? groups.map(([k, l]) => { const arr = list.filter(p => inGroup(k, p)); if (!arr.length) return ''; const closed = !q && (prefs.collapsed || []).includes('p_' + k);
      return `<div class="chat-sec"><button class="chat-sec-head" data-collapse="p_${k}" aria-expanded="${!closed}">${ico('chevron-down', 'w-3.5 h-3.5')} ${l} <span class="text-gray-600">${arr.length}</span></button>${closed ? '' : arr.slice(0, q ? 60 : 400).map(p => `<button class="chat-item" data-person="${escapeHtml(p.uid)}"><span class="relative shrink-0">${avatar(p.name, p.photo, 'w-9 h-9', 'text-[11px]')}${dot(p.status)}</span><span class="min-w-0 flex-1 text-left"><span class="chat-item-title">${escapeHtml(p.name)}</span><span class="chat-item-sub">${escapeHtml(p.statusMsg || p.sub || '')}</span></span>${ico('message-square', 'w-4 h-4 text-gray-600')}</button>`).join('')}</div>`; }).join('')
      : `<div class="p-6 text-center text-sm text-gray-500">${people.length ? 'No one matches.' : 'Loading people…'}</div>`;
    refreshIcons();
  }

  // Open (or start) a direct chat with someone.
  const findDM = uid => convs.find(c => (c.participants || []).length === 2 && c.participants.includes(uid) && c.participants.includes(me) && !c.title);
  const openPerson = uid => { const c = findDM(uid); navigate(c ? `/${ctx.slug}/inbox/${c.id}` : `/${ctx.slug}/inbox/new?to=${encodeURIComponent(uid)}`); };

  // Chat options (… on a list item, or right-click).
  const convMenu = (id, at) => {
    const c = allItems().find(x => x.id === id); if (!c) return;
    const pinned = (prefs.pinned || []).includes(id), muted = (prefs.muted || []).includes(id), un = unreadOf(c);
    popMenu(at, [
      [pinned ? 'pin-off' : 'pin', pinned ? 'Unpin' : 'Pin', () => savePrefs({ pinned: pinned ? arrayRemove(id) : arrayUnion(id) })],
      [muted ? 'bell' : 'bell-off', muted ? 'Unmute' : 'Mute', () => savePrefs({ muted: muted ? arrayRemove(id) : arrayUnion(id) })],
      [un ? 'mail-open' : 'mail', un ? 'Mark as read' : 'Mark as unread', () => un ? markRead(c) : markUnread(c)],
      !c.isChannel && ['eye-off', 'Hide chat', async () => { if (await confirmDialog({ title: 'Hide this chat?', message: 'It comes back if someone sends a new message.', confirmLabel: 'Hide' })) { await savePrefs({ [`hidden.${id}`]: lastAt(c) || Date.now(), pinned: arrayRemove(id) }); if (id === convId) navigate(`/${ctx.slug}/inbox`); } }],
      !c.isChannel && (c.participants || []).length > 2 && ['log-out', 'Leave group', () => leaveGroup(c)],
    ].filter(Boolean));
  };
  const markRead = c => isChan(c.id) ? savePrefs({ [`read.${c.id}`]: Date.now(), unread: arrayRemove(c.id) }) : Promise.all([updateDoc(tdoc(ctx, 'conversations', c.id), { readBy: arrayUnion(me) }).catch(() => {}), (prefs.unread || []).includes(c.id) && savePrefs({ unread: arrayRemove(c.id) })]);
  const markUnread = c => isChan(c.id) ? savePrefs({ unread: arrayUnion(c.id) }) : Promise.all([updateDoc(tdoc(ctx, 'conversations', c.id), { readBy: arrayRemove(me) }).catch(() => {}), savePrefs({ unread: arrayUnion(c.id) })]);
  const leaveGroup = async c => {
    if (!await confirmDialog({ title: 'Leave this group?', message: 'You won’t get new messages unless someone adds you back.', confirmLabel: 'Leave', danger: true })) return;
    const names = { ...(c.names || {}) }; delete names[me];
    try { await updateDoc(tdoc(ctx, 'conversations', c.id), { participants: c.participants.filter(u => u !== me), names, readBy: (c.readBy || []).filter(u => u !== me) }); navigate(`/${ctx.slug}/inbox`); toast('You left the group'); } catch (e) { toast(friendlyError(e), 'error'); }
  };

  // Side panel events.
  const side = $('.chat-side');
  side.addEventListener('click', e => {
    const more = e.target.closest('[data-more]'); if (more) { e.preventDefault(); e.stopPropagation(); return convMenu(more.dataset.more, more.getBoundingClientRect()); }
    const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; return drawList(); }
    const f = e.target.closest('[data-filter]'); if (f) { filter = filter === f.dataset.filter ? '' : f.dataset.filter; return drawList(); }
    const col = e.target.closest('[data-collapse]'); if (col) { const k = col.dataset.collapse, open = !(prefs.collapsed || []).includes(k); prefs.collapsed = open ? [...(prefs.collapsed || []), k] : (prefs.collapsed || []).filter(x => x !== k); drawList(); return savePrefs({ collapsed: open ? arrayUnion(k) : arrayRemove(k) }); }
    const pp = e.target.closest('[data-person]'); if (pp) return openPerson(pp.dataset.person);
    const c = e.target.closest('[data-c]');
    if (c?.dataset.c === 'search') { const box = $('.chat-search'); box.classList.toggle('hidden'); if (!box.classList.contains('hidden')) $('#chat-q').focus(); else { q = ''; $('#chat-q').value = ''; drawList(); } }
    if (c?.dataset.c === 'status') statusMenu(c.getBoundingClientRect());
  });
  side.addEventListener('contextmenu', e => { const it = e.target.closest('[data-conv]'); if (!it) return; e.preventDefault(); convMenu(it.dataset.conv, { left: e.clientX, bottom: e.clientY, right: e.clientX, top: e.clientY }); });
  $('#chat-q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); drawList(); });

  // Presence + status message (staff).
  const statusMenu = async at => {
    const d = (await getDoc(tdoc(ctx, 'directory', me)).catch(() => null))?.data() || {};
    popMenu(at, [...Object.entries(STATUS).map(([k, [l, c]]) => [null, `<span class="chat-presence !static" style="background:${c}"></span> ${l}${d.status === k ? ' ✓' : ''}`, () => setDoc(tdoc(ctx, 'directory', me), { kind: 'staff', name: ctx.me.name, status: k }, { merge: true }).then(() => { toast(`Status: ${l}`); peopleCache = null; })]),
      ['message-circle', d.statusMsg ? 'Edit status message' : 'Set status message', () => {
        const m = openModal({ size: 'sm', html: modalHeader({ title: 'Status message', icon: 'message-circle' }) + `<form novalidate>${modalBody(`<input id="sm-msg" class="input" maxlength="120" placeholder="e.g. In meetings until 2 PM" value="${escapeHtml(d.statusMsg || '')}"><p class="hint mt-2">People see this next to your name in Chat.</p>`)}${modalFooter(`<button type="button" class="btn btn-secondary flex-1" data-clear>Clear</button><button class="btn btn-primary flex-1">Save</button>`)}</form>` });
        const save = v => setDoc(tdoc(ctx, 'directory', me), { kind: 'staff', name: ctx.me.name, statusMsg: v }, { merge: true }).then(() => { peopleCache = null; m.close(); toast('Status message saved'); });
        m.$('[data-clear]').addEventListener('click', () => save(''));
        m.$('form').addEventListener('submit', e => { e.preventDefault(); save(m.$('#sm-msg').value.trim()); });
      }]], { html: true });
  };

  // ── Main pane ──
  function drawHeadIfOpen() { if (convId && !isNew) drawHead(); }
  if (!convId) {
    mainEl.innerHTML = `<div class="chat-welcome"><div class="chat-art">${ico('messages-square', 'w-10 h-10')}</div><h2 class="font-serif text-2xl text-white">Chat with your school</h2>
      <p class="text-sm text-gray-500 max-w-sm mx-auto mt-2">Pick a chat on the left, or start a new one. ${ctx.isRealTeacher ? 'You can message any staff member, student or family.' : 'You can message any staff member.'}</p>
      <a class="btn btn-primary mt-5" href="${buildUrl(`/${ctx.slug}/inbox/new`)}">${ico('square-pen', 'w-4 h-4')} New chat</a></div>`;
    refreshIcons(); return;
  }

  // New chat: "To:" picker + first message.
  let to = [];
  if (isNew) {
    mainEl.innerHTML = `<div class="chat-head"><a href="${buildUrl(`/${ctx.slug}/inbox`)}" class="btn-icon md:hidden" aria-label="Back to chats">${ico('arrow-left', 'w-4 h-4')}</a>
        <div class="chat-to"><span class="text-gray-400 text-sm">To:</span><div id="to-chips" class="flex flex-wrap gap-1.5"></div><input id="to-q" class="chat-to-input" placeholder="Enter a name${ctx.isRealTeacher ? ', grade or role' : ''}" autocomplete="off" aria-label="To"></div></div>
      <div id="to-pop" class="chat-to-pop hidden" role="listbox"></div>
      <div id="new-name" class="hidden px-5 pt-3"><input class="input !py-1.5" id="grp-name" maxlength="80" placeholder="Group name (optional)" aria-label="Group name"></div>
      <div class="chat-thread"><div class="chat-welcome"><div class="chat-art">${ico('message-square-plus', 'w-10 h-10')}</div><h2 class="text-lg font-semibold text-white">You’re starting a new conversation</h2><p class="text-sm text-gray-400 mt-2">Type your first message below.</p></div></div>
      ${composerHTML()}`;
    refreshIcons();
    const chips = () => { $('#to-chips').innerHTML = to.map(p => `<span class="chat-to-chip">${avatar(p.name, p.photo, 'w-5 h-5', 'text-[8px]')} ${escapeHtml(p.name)}<button data-rm="${escapeHtml(p.uid)}" aria-label="Remove ${escapeHtml(p.name)}">${ico('x', 'w-3 h-3')}</button></span>`).join(''); $('#new-name').classList.toggle('hidden', to.length < 2); refreshIcons(); };
    const pop = $('#to-pop'); let hits = [], hi = 0;
    const search = () => {
      const v = $('#to-q').value.trim().toLowerCase();
      if (!v) { pop.classList.add('hidden'); return; }
      hits = people.filter(p => !to.some(x => x.uid === p.uid) && `${p.name} ${p.sub}`.toLowerCase().includes(v)).slice(0, 8); hi = 0;
      pop.innerHTML = hits.length ? hits.map((p, i) => `<button class="chat-to-hit ${i === hi ? 'is-hi' : ''}" data-hit="${i}">${avatar(p.name, p.photo, 'w-8 h-8', 'text-[10px]')}<span class="min-w-0 text-left"><span class="block text-sm text-white truncate">${escapeHtml(p.name)}</span><span class="block text-[11px] text-gray-500 truncate">${escapeHtml(p.sub || '')}</span></span></button>`).join('') : `<p class="p-3 text-sm text-gray-500">No one found.</p>`;
      pop.classList.remove('hidden'); refreshIcons();
    };
    const add = p => { if (!p) return; if (!ctx.isRealTeacher) to = []; to.push(p); $('#to-q').value = ''; pop.classList.add('hidden'); chips(); $('#chat-input').focus(); };
    $('#to-q').addEventListener('input', search);
    $('#to-q').addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % Math.max(1, hits.length); $$('.chat-to-hit').forEach((b, i) => b.classList.toggle('is-hi', i === hi)); }
      if (e.key === 'Enter') { e.preventDefault(); add(hits[hi]); }
      if (e.key === 'Backspace' && !e.target.value && to.length) { to.pop(); chips(); }
    });
    pop.addEventListener('click', e => { const h = e.target.closest('[data-hit]'); if (h) add(hits[+h.dataset.hit]); });
    $('#to-chips').addEventListener('click', e => { const r = e.target.closest('[data-rm]'); if (r) { to = to.filter(p => p.uid !== r.dataset.rm); chips(); } });
    const pre = (params.get('to') || '').split(',').filter(Boolean);
    loadPeople(ctx).then(p => { people = p; to = pre.map(u => p.find(x => x.uid === u)).filter(Boolean); if (!ctx.isRealTeacher) to = to.slice(0, 1); chips(); (to.length ? $('#chat-input') : $('#to-q')).focus(); });
    wireComposer(async payload => {
      if (!to.length) { toast('Add at least one person in the To: line', 'error'); $('#to-q').focus(); return false; }
      const existing = to.length === 1 && findDM(to[0].uid);
      let id = existing?.id;
      if (!id) {
        const names = { [me]: ctx.me.name }; to.forEach(p => { names[p.uid] = p.name; });
        const ref = await addDoc(tcol(ctx, 'conversations'), { participants: [me, ...to.map(p => p.uid)], names, kind: to.length > 1 ? 'group' : 'dm', title: to.length > 1 ? ($('#grp-name').value.trim() || '') : '', createdBy: me, createdAt: serverTimestamp(), lastSenderUid: me, lastAt: serverTimestamp(), readBy: [me], lastMessage: '' });
        id = ref.id;
      }
      await sendTo(id, false, payload, to.map(p => p.uid));
      navigate(`/${ctx.slug}/inbox/${id}`, { replace: true });
      return true;
    });
    return;
  }

  // An existing chat or channel.
  const chDef = channels().find(c => c.id === convId);
  if (isChan(convId) && !chDef) { mainEl.innerHTML = `<div class="chat-welcome"><h2 class="text-lg text-white">You’re not in this channel.</h2></div>`; return; }
  const convRef = tdoc(ctx, 'conversations', convId);
  if (chDef) getDoc(convRef).then(s => { if (!s.exists()) setDoc(convRef, { kind: 'channel', title: chDef.title, ...(chDef.grade ? { grade: chDef.grade } : {}), postBy: 'all', createdAt: serverTimestamp() }).catch(() => {}); }).catch(() => {});
  let msgs = [], reply = null, editing = null, searchQ = '', showDetails = false, firstPaint = true;
  const highlight = params.get('m');
  mainEl.innerHTML = `<div class="chat-head" id="chat-head"></div><div class="chat-body"><div class="chat-col"><div id="chat-insearch" class="chat-insearch hidden"><input type="search" class="input !py-1.5" placeholder="Find in this chat…" aria-label="Find in this chat"></div>
    <div id="chat-thread" class="chat-thread" aria-live="polite"><div class="p-8 text-center text-gray-500">${ico('loader-circle', 'w-5 h-5 animate-spin inline')}</div></div>${composerHTML()}</div><aside id="chat-details" class="chat-details hidden"></aside></div>`;
  refreshIcons();
  const conv = () => isChan(convId) ? { ...chDef, ...(chans[convId] || {}), id: convId, isChannel: true } : convs.find(c => c.id === convId);
  const canPost = () => { const c = conv(); return !c?.isChannel || ctx.isRealTeacher || (c.postBy || 'all') === 'all'; };
  function drawHead() {
    const h = $('#chat-head'); if (!h) return; const c = conv();
    if (!c) { if (convs.length || !isChan(convId)) h.innerHTML = `<p class="text-sm text-gray-500 px-2">This chat isn’t available.</p>`; return; }
    const n = (c.participants || []).length, p = !c.isChannel && n === 2 ? people.find(x => x.uid === otherUid(c)) : null;
    const sub = c.isChannel ? `${escapeHtml(chDef.desc)}${c.postBy === 'staff' ? ' · Only staff can post' : ''}` : n > 2 ? `${n} people` : p ? `${escapeHtml(p.statusMsg || p.sub || '')}` : '';
    h.innerHTML = `<a href="${buildUrl(`/${ctx.slug}/inbox`)}" class="btn-icon md:hidden" aria-label="Back to chats">${ico('arrow-left', 'w-4 h-4')}</a>${itemPic(c)}
      <button class="chat-head-title" data-act="profile"><span class="block text-white font-semibold truncate">${escapeHtml(titleOf(c))}</span>${sub ? `<span class="block text-[11px] text-gray-500 truncate">${sub}</span>` : ''}</button>
      <div class="ml-auto flex items-center gap-1"><button class="btn-icon" data-act="find" title="Find in chat (Ctrl+F)" aria-label="Find in this chat">${ico('search', 'w-4 h-4')}</button><button class="btn-icon ${showDetails ? 'is-on' : ''}" data-act="details" title="Chat details" aria-label="Chat details">${ico('panel-right', 'w-4 h-4')}</button></div>`;
    refreshIcons();
    const bar = $('#chat-compose'); if (bar) { const ok = canPost(); bar.classList.toggle('is-locked', !ok); $('#chat-input').disabled = !ok; $('#chat-input').placeholder = ok ? 'Type a message' : 'Only staff can post in this channel'; }
    if (c && unreadOf(c)) markRead(c);
    if (showDetails) drawDetails();
  }
  drawHead();
  unsubs.push(onSnapshot(query(collection(convRef, 'messages'), orderBy('createdAt', 'desc'), limit(200)), s => {
    msgs = s.docs.map(d => ({ id: d.id, ...d.data() })).reverse();
    if (live(t)) { drawThread(); const c = conv(); if (c && unreadOf(c) && document.visibilityState === 'visible') markRead(c); if (showDetails) drawDetails(); }
  }, e => { const th = $('#chat-thread'); if (th) th.innerHTML = `<p class="p-6 text-sm text-[#f08a8a]">${escapeHtml(friendlyError(e))}</p>`; }));

  const msgHTML = (m, prev) => {
    const mine = m.senderUid === me, at = ms(m.createdAt) || Date.now();
    const grouped = prev && !prev.deleted && prev.senderUid === m.senderUid && at - (ms(prev.createdAt) || 0) < 5 * 60000 && !m.important && !m.replyTo && new Date(at).toDateString() === new Date(ms(prev.createdAt)).toDateString();
    const reacts = Object.entries(m.reactions || {}).filter(([, u]) => (u || []).length);
    const body = m.deleted ? `<p class="msg-deleted">${ico('ban', 'w-3.5 h-3.5 inline -mt-0.5')} This message was deleted${m.deletedBy && m.deletedBy !== m.senderUid ? ' by a staff member' : ''}.</p>`
      : `${m.important ? `<div class="msg-imp">${ico('circle-alert', 'w-3.5 h-3.5')} IMPORTANT!</div>` : ''}${m.forwardedFrom ? `<div class="msg-fwd">${ico('forward', 'w-3.5 h-3.5')} Forwarded from ${escapeHtml(m.forwardedFrom)}</div>` : ''}
        ${m.replyTo ? `<button class="msg-quote" data-jump="${escapeHtml(m.replyTo.id)}"><span class="font-medium text-gray-200">${escapeHtml(m.replyTo.name || '')}</span><span class="block truncate">${escapeHtml(m.replyTo.text || '')}</span></button>` : ''}
        <div class="msg-text">${fmt(m.body)}</div>
        ${(m.files || []).map(f => /^image\//.test(f.type) && f.data ? `<a href="${f.data}" download="${escapeHtml(f.name)}" class="msg-img"><img src="${f.data}" alt="${escapeHtml(f.name)}"></a>` : `<a class="msg-file" href="${f.data || '#'}" download="${escapeHtml(f.name)}">${ico('file', 'w-5 h-5 text-[#93c5fd]')}<span class="min-w-0"><span class="block truncate text-sm text-white">${escapeHtml(f.name)}</span><span class="block text-[11px] text-gray-500">${sizeLabel(f.size || 0)}</span></span>${ico('download', 'w-4 h-4 text-gray-500 ml-auto')}</a>`).join('')}`;
    return `${!prev || new Date(at).toDateString() !== new Date(ms(prev.createdAt) || Date.now()).toDateString() ? `<div class="chat-day"><span>${dayLabel(at)}</span></div>` : ''}
      <div class="msg ${mine ? 'is-mine' : ''} ${grouped ? 'is-grouped' : ''} ${m.important && !m.deleted ? 'is-important' : ''} ${m.id === highlight ? 'is-hl' : ''}" data-msg="${escapeHtml(m.id)}" id="m-${escapeHtml(m.id)}">
        ${mine ? '' : `<div class="msg-av">${grouped ? '' : `<button data-who="${escapeHtml(m.senderUid)}" aria-label="${escapeHtml(m.senderName || '')}">${avatar(m.senderName || '?', null, 'w-8 h-8', 'text-[10px]')}</button>`}</div>`}
        <div class="msg-wrap"><div class="msg-bubble">
          ${grouped ? '' : `<div class="msg-meta">${mine ? '' : `<button class="msg-name" data-who="${escapeHtml(m.senderUid)}">${escapeHtml(m.senderName || 'Someone')}</button>`}<span>${fmtTime(at)}</span>${m.editedAt && !m.deleted ? '<span>· Edited</span>' : ''}</div>`}
          ${body}</div>
          ${reacts.length ? `<div class="msg-reacts">${reacts.map(([k, u]) => `<button class="msg-react ${u.includes(me) ? 'is-mine' : ''}" data-react="${k}" title="${escapeHtml(u.map(x => x === me ? 'You' : (people.find(p => p.uid === x)?.name || conv()?.names?.[x] || 'Someone')).join(', '))}">${REACTIONS.find(r => r[0] === k)?.[1] || ''} ${u.length}</button>`).join('')}</div>` : ''}
        </div>
        ${m.deleted ? '' : `<div class="msg-tools" role="toolbar" aria-label="Message actions">${REACTIONS.slice(0, 5).map(([k, e]) => `<button data-react="${k}" aria-label="React ${e}">${e}</button>`).join('')}<button data-act="reply" aria-label="Reply" title="Reply">${ico('reply', 'w-4 h-4')}</button><button data-act="more" aria-label="More actions" title="More">${ico('ellipsis', 'w-4 h-4')}</button></div>`}
      </div>`;
  };
  function drawThread() {
    const th = $('#chat-thread'); if (!th) return;
    const nearBottom = th.scrollHeight - th.scrollTop - th.clientHeight < 120;
    const list = searchQ ? msgs.filter(m => !m.deleted && `${m.body} ${m.senderName} ${(m.files || []).map(f => f.name).join(' ')}`.toLowerCase().includes(searchQ)) : msgs;
    th.innerHTML = list.length ? list.map((m, i) => msgHTML(m, list[i - 1])).join('')
      : `<div class="chat-welcome"><div class="chat-art">${ico(searchQ ? 'search-x' : conv()?.isChannel ? 'hash' : 'message-square', 'w-10 h-10')}</div><p class="text-sm text-gray-400">${searchQ ? 'No messages match.' : conv()?.isChannel ? `Welcome to ${escapeHtml(titleOf(conv() || {}))}. Say hello!` : 'No messages yet. Say hello!'}</p></div>`;
    refreshIcons();
    if (firstPaint && highlight && $('#m-' + CSS.escape(highlight))) { $('#m-' + CSS.escape(highlight)).scrollIntoView({ block: 'center' }); }
    else if (firstPaint || nearBottom) th.scrollTop = th.scrollHeight;
    firstPaint = false;
  }

  // Details panel: people, files and settings.
  function drawDetails() {
    const el = $('#chat-details'), c = conv(); if (!el || !c) return;
    const files = msgs.filter(m => !m.deleted).flatMap(m => (m.files || []).map(f => ({ ...f, m })));
    const members = c.isChannel ? null : (c.participants || []).map(u => ({ uid: u, name: c.names?.[u] || people.find(p => p.uid === u)?.name || 'Someone', p: people.find(p => p.uid === u) }));
    el.innerHTML = `<div class="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]"><h3 class="text-sm font-semibold text-white">Details</h3><button class="btn-icon" data-act="details" aria-label="Close details">${ico('x', 'w-4 h-4')}</button></div><div class="p-4 space-y-5 overflow-y-auto">
      ${c.isChannel ? `<div><div class="label">Channel</div><p class="text-sm text-gray-300">${escapeHtml(chDef.desc)}</p>${ctx.isAdmin ? `<label class="check mt-3"><input type="checkbox" data-act="postby" ${c.postBy === 'staff' ? 'checked' : ''}> <span>Only staff can post</span></label>` : c.postBy === 'staff' ? `<p class="text-xs text-gray-500 mt-2">Only staff can post here.</p>` : ''}${ctx.isRealTeacher ? `<p class="text-[11px] text-gray-500 mt-2">Staff can remove any message in a channel. Reported messages go to administrators.</p>` : ''}</div>`
      : `<div><div class="flex items-center justify-between"><div class="label !mb-0">${members.length > 2 ? 'Group' : 'People'}</div>${ctx.isRealTeacher && members.length > 2 ? `<button class="text-xs text-[#F59E0B] hover:underline" data-act="rename">Rename</button>` : ''}</div>
          <div class="mt-2 space-y-1">${members.map(x => `<button class="chat-member" data-who="${escapeHtml(x.uid)}">${avatar(x.name, x.p?.photo, 'w-7 h-7', 'text-[9px]')}<span class="min-w-0 text-left"><span class="block text-sm text-white truncate">${escapeHtml(x.name)}${x.uid === me ? ' (you)' : ''}</span>${x.p?.sub ? `<span class="block text-[11px] text-gray-500 truncate">${escapeHtml(x.p.sub)}</span>` : ''}</span></button>`).join('')}</div>
          ${ctx.isRealTeacher ? `<button class="btn btn-secondary btn-sm w-full mt-3" data-act="add">${ico('user-plus', 'w-3.5 h-3.5')} Add people</button>` : ''}
          ${members.length > 2 ? `<button class="btn btn-ghost btn-sm w-full mt-2 text-[#f08a8a]" data-act="leave">${ico('log-out', 'w-3.5 h-3.5')} Leave group</button>` : ''}</div>`}
      <div><div class="label">Files</div>${files.length ? files.slice(-20).reverse().map(f => `<a class="msg-file !my-1" href="${f.data || '#'}" download="${escapeHtml(f.name)}">${ico(/^image\//.test(f.type) ? 'image' : 'file', 'w-4 h-4 text-[#93c5fd]')}<span class="min-w-0"><span class="block truncate text-sm text-white">${escapeHtml(f.name)}</span><span class="block text-[11px] text-gray-500">${escapeHtml(f.m.senderName || '')} · ${fmtWhen(ms(f.m.createdAt))}</span></span></a>`).join('') : '<p class="text-xs text-gray-500">No files shared yet.</p>'}</div>
      <div><div class="label">Important</div>${msgs.filter(m => m.important && !m.deleted).slice(-5).reverse().map(m => `<button class="msg-quote w-full text-left" data-jump="${escapeHtml(m.id)}"><span class="font-medium text-gray-200">${escapeHtml(m.senderName || '')}</span><span class="block truncate">${escapeHtml(plain(m.body))}</span></button>`).join('') || '<p class="text-xs text-gray-500">No important messages.</p>'}</div>
    </div>`;
    refreshIcons();
  }
  const profileOf = uid => {
    const p = people.find(x => x.uid === uid);
    if (ctx.isRealTeacher && p && (p.kind === 'staff' || p.kind === 'student')) return import('./ref.js' + BUILD).then(r => r.openRef(p.kind, uid));
    const name = p?.name || conv()?.names?.[uid] || 'Someone';
    const m = openModal({ size: 'sm', html: modalHeader({ title: escapeHtml(name), subtitle: escapeHtml(p?.statusMsg || p?.sub || ''), icon: 'user' }) + modalBody(`<div class="flex items-center gap-3">${avatar(name, p?.photo, 'w-14 h-14', 'text-base')}<div>${p?.status ? `<div class="text-sm text-gray-300">${dot(p.status)} ${STATUS[p.status]?.[0] || ''}</div>` : ''}<div class="text-xs text-gray-500">${escapeHtml(p?.sub || '')}</div></div></div>`) + modalFooter(`${uid !== me ? `<button class="btn btn-primary flex-1" data-chat>${ico('message-square', 'w-4 h-4')} Chat</button>` : ''}<button class="btn btn-secondary flex-1" data-close>Close</button>`) });
    m.$('[data-chat]')?.addEventListener('click', () => { m.close(); openPerson(uid); });
  };

  // Main pane events.
  mainEl.addEventListener('click', async e => {
    const who = e.target.closest('[data-who]'); if (who) return profileOf(who.dataset.who);
    const jump = e.target.closest('[data-jump]'); if (jump) { const el = $('#m-' + CSS.escape(jump.dataset.jump)); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('is-hl'); void el.offsetWidth; el.classList.add('is-hl'); } else toast('That message is no longer in the recent history', 'info'); return; }
    const mEl = e.target.closest('[data-msg]'), m = mEl && msgs.find(x => x.id === mEl.dataset.msg);
    const r = e.target.closest('[data-react]'); if (r && m) return react(m, r.dataset.react);
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act, c = conv();
    if (act === 'profile') { if (c?.isChannel || (c?.participants || []).length > 2) { showDetails = true; drawHead(); return; } return profileOf(otherUid(c)); }
    if (act === 'details') { showDetails = !showDetails; $('#chat-details').classList.toggle('hidden', !showDetails); drawHead(); return; }
    if (act === 'find') { const b = $('#chat-insearch'); b.classList.toggle('hidden'); const i = b.querySelector('input'); if (!b.classList.contains('hidden')) i.focus(); else { i.value = ''; searchQ = ''; drawThread(); } return; }
    if (act === 'reply' && m) return startReply(m);
    if (act === 'more' && m) return msgMenu(m, a.getBoundingClientRect());
    if (act === 'postby') { try { await updateDoc(tdoc(ctx, 'conversations', convId), { postBy: a.checked ? 'staff' : 'all' }); toast(a.checked ? 'Only staff can post now' : 'Everyone in the channel can post'); } catch (ex) { toast(friendlyError(ex), 'error'); } return; }
    if (act === 'leave') return leaveGroup(c);
    if (act === 'rename') {
      const mm = openModal({ size: 'sm', html: modalHeader({ title: 'Rename group', icon: 'pencil' }) + `<form novalidate>${modalBody(`<input id="gn" class="input" maxlength="80" value="${escapeHtml(c.title || '')}" placeholder="Group name">`)}${modalFooter(`<button type="button" data-close class="btn btn-secondary flex-1">Cancel</button><button class="btn btn-primary flex-1">Save</button>`)}</form>` });
      mm.$('form').addEventListener('submit', async ev => { ev.preventDefault(); try { await updateDoc(convRef, { title: mm.$('#gn').value.trim() }); mm.close(); } catch (ex) { toast(friendlyError(ex), 'error'); } });
      return;
    }
    if (act === 'add') return addPeople(c);
  });
  $('#chat-insearch input').addEventListener('input', e => { searchQ = e.target.value.trim().toLowerCase(); drawThread(); });
  const react = async (m, k) => {
    const has = (m.reactions?.[k] || []).includes(me);
    try { await updateDoc(doc(convRef, 'messages', m.id), { [`reactions.${k}`]: has ? arrayRemove(me) : arrayUnion(me) }); } catch (ex) { toast(friendlyError(ex), 'error'); }
  };
  const startReply = m => { reply = { id: m.id, name: m.senderName || '', text: plain(m.body).slice(0, 140) || (m.files?.[0]?.name ?? '') }; editing = null; drawBanner(); $('#chat-input').focus(); };
  const msgMenu = (m, at) => {
    const mine = m.senderUid === me, c = conv();
    const canRemove = !mine && (ctx.isAdmin || (c?.isChannel && ctx.isRealTeacher));
    popMenu(at, [
      ['reply', 'Reply', () => startReply(m)],
      mine && ['pencil', 'Edit', () => { editing = m; reply = null; const i = $('#chat-input'); i.value = m.body || ''; drawBanner(); i.focus(); autosize(); }],
      ['forward', 'Forward', () => forward(m)],
      ['link', 'Copy link', () => copyText(location.origin + buildUrl(`/${ctx.slug}/inbox/${convId}`) + `?m=${m.id}`, 'Link copied')],
      ['copy', 'Copy text', () => copyText(plain(m.body), 'Copied')],
      ['mail', 'Mark as unread', () => markUnread(c).then(() => navigate(`/${ctx.slug}/inbox`))],
      !mine && ['flag', 'Report', () => report(m)],
      (mine || canRemove) && ['trash-2', canRemove ? 'Remove message' : 'Delete', async () => {
        if (!await confirmDialog({ title: canRemove ? 'Remove this message?' : 'Delete this message?', message: canRemove ? 'Everyone will see that a staff member removed it.' : 'Everyone will see that a message was deleted.', confirmLabel: 'Delete', danger: true })) return;
        try { await updateDoc(doc(convRef, 'messages', m.id), { deleted: true, deletedBy: me, body: '', files: [] }); } catch (ex) { toast(friendlyError(ex), 'error'); }
      }, 'danger'],
    ].filter(Boolean));
  };
  const report = m => {
    const mm = openModal({ size: 'sm', html: modalHeader({ title: 'Report this message', icon: 'flag', tone: 'red' }) + `<form novalidate>${modalBody(`<p class="text-sm text-gray-400 mb-3">An administrator will review it. ${escapeHtml(m.senderName || 'The sender')} won’t see who reported it.</p>
      <div class="space-y-1.5">${['Bullying or harassment', 'Inappropriate content', 'Threat or safety concern', 'Spam', 'Something else'].map((r, i) => `<label class="check"><input type="radio" name="why" value="${r}" ${i ? '' : 'checked'}> <span>${r}</span></label>`).join('')}</div>
      <textarea id="rp-note" class="input mt-3" rows="2" maxlength="500" placeholder="Anything else? (optional)"></textarea>`)}${modalFooter(`<button type="button" data-close class="btn btn-secondary flex-1">Cancel</button><button class="btn btn-danger flex-1">Report</button>`)}</form>` });
    mm.$('form').addEventListener('submit', ev => { ev.preventDefault(); withBusy(ev.submitter, 'Sending…', async () => {
      try {
        const why = mm.$('input[name=why]:checked').value;
        await addDoc(tcol(ctx, 'chatReports'), { convId, convTitle: titleOf(conv() || {}), msgId: m.id, text: plain(m.body).slice(0, 500), senderUid: m.senderUid, senderName: m.senderName || '', reporterUid: me, reporterName: ctx.me.name, reason: why, note: mm.$('#rp-note').value.trim(), status: 'open', createdAt: serverTimestamp() });
        const admins = (await getDocs(query(tcol(ctx, 'users'), where('role', '==', 'admin'))).catch(() => null))?.docs.map(d => d.id) || [];
        notify(ctx, { to: admins, kind: 'message', title: `Reported chat message: ${why}`, body: `${m.senderName || ''} in ${titleOf(conv() || {})}: ${plain(m.body).slice(0, 120)}`, link: `/${ctx.slug}/inbox/${convId}?m=${m.id}` }).catch(() => {});
        mm.close(); toast('Thanks. An administrator will review it.');
      } catch (ex) { toast(friendlyError(ex), 'error'); }
    }); });
  };
  const forward = m => {
    const items = allItems().filter(c => c.id !== convId && (!c.isChannel || ctx.isRealTeacher || (c.postBy || 'all') === 'all'));
    const mm = openModal({ size: 'md', align: 'top', html: modalHeader({ title: 'Forward message', icon: 'forward' }) + modalBody(`<div class="msg-quote mb-3"><span class="font-medium text-gray-200">${escapeHtml(m.senderName || '')}</span><span class="block truncate">${escapeHtml(plain(m.body) || m.files?.[0]?.name || '')}</span></div>
      <input class="input mb-2 !py-1.5" id="fw-q" placeholder="Search chats…"><div id="fw-list" class="max-h-72 overflow-y-auto space-y-0.5"></div>`) });
    const draw = (v = '') => { mm.$('#fw-list').innerHTML = items.filter(c => titleOf(c).toLowerCase().includes(v)).map(c => `<button class="chat-item w-full" data-fw="${escapeHtml(c.id)}">${itemPic(c)}<span class="chat-item-title text-left flex-1">${escapeHtml(titleOf(c))}</span>${ico('send', 'w-4 h-4 text-gray-500')}</button>`).join('') || '<p class="text-sm text-gray-500 p-3">No chats.</p>'; refreshIcons(); };
    draw(); mm.$('#fw-q').addEventListener('input', e => draw(e.target.value.trim().toLowerCase()));
    mm.$('#fw-list').addEventListener('click', async e => { const b = e.target.closest('[data-fw]'); if (!b) return;
      try { const target = items.find(c => c.id === b.dataset.fw); await sendTo(target.id, !!target.isChannel, { body: m.body || '', files: m.files || [], important: false, forwardedFrom: m.senderName || 'someone' }, target.participants); mm.close(); toast(`Forwarded to ${titleOf(target)}`); } catch (ex) { toast(friendlyError(ex), 'error'); } });
  };
  const addPeople = c => {
    const mm = openModal({ size: 'md', align: 'top', html: modalHeader({ title: 'Add people', icon: 'user-plus' }) + `<form novalidate>${modalBody(`<input class="input mb-2 !py-1.5" id="ap-q" placeholder="Search people…"><div id="ap-list" class="max-h-72 overflow-y-auto"></div>`)}${modalFooter(`<button type="button" data-close class="btn btn-secondary flex-1">Cancel</button><button class="btn btn-primary flex-1">Add</button>`)}</form>` });
    const picked = new Set();
    const draw = (v = '') => { mm.$('#ap-list').innerHTML = people.filter(p => !(c.participants || []).includes(p.uid) && `${p.name} ${p.sub}`.toLowerCase().includes(v)).slice(0, 80).map(p => `<label class="check px-2 py-1.5 rounded-lg hover:bg-white/[0.03]"><input type="checkbox" value="${escapeHtml(p.uid)}" ${picked.has(p.uid) ? 'checked' : ''}> <span class="flex-1">${escapeHtml(p.name)}</span><span class="text-[11px] text-gray-500">${escapeHtml(p.sub || '')}</span></label>`).join(''); };
    draw(); mm.$('#ap-q').addEventListener('input', e => draw(e.target.value.trim().toLowerCase()));
    mm.$('#ap-list').addEventListener('change', e => { e.target.checked ? picked.add(e.target.value) : picked.delete(e.target.value); });
    mm.$('form').addEventListener('submit', async e => { e.preventDefault(); if (!picked.size) return mm.close();
      const names = { ...(c.names || {}) }; picked.forEach(u => { names[u] = people.find(p => p.uid === u)?.name || 'Someone'; });
      try { await updateDoc(convRef, { participants: [...c.participants, ...picked], names, kind: 'group' }); mm.close(); toast(`Added ${picked.size} ${picked.size === 1 ? 'person' : 'people'}`); } catch (ex) { toast(friendlyError(ex), 'error'); } });
  };
  function drawBanner() {
    const b = $('#chat-banner'); if (!b) return;
    b.innerHTML = reply ? `<div class="chat-banner">${ico('reply', 'w-4 h-4 text-[#F59E0B]')}<span class="min-w-0 flex-1"><span class="text-xs text-gray-400">Replying to <b class="text-gray-200">${escapeHtml(reply.name)}</b></span><span class="block text-xs text-gray-500 truncate">${escapeHtml(reply.text)}</span></span><button class="btn-icon" data-cancel aria-label="Cancel reply">${ico('x', 'w-4 h-4')}</button></div>`
      : editing ? `<div class="chat-banner">${ico('pencil', 'w-4 h-4 text-[#F59E0B]')}<span class="flex-1 text-xs text-gray-400">Editing your message · Esc to cancel</span><button class="btn-icon" data-cancel aria-label="Cancel editing">${ico('x', 'w-4 h-4')}</button></div>` : '';
    refreshIcons();
  }
  const cancel = () => { if (editing) $('#chat-input').value = ''; reply = null; editing = null; drawBanner(); autosize(); };
  wireComposer(async payload => {
    if (editing) {
      try { await updateDoc(doc(convRef, 'messages', editing.id), { body: payload.body, editedAt: serverTimestamp(), important: payload.important || !!editing.important }); } catch (ex) { toast(friendlyError(ex), 'error'); return false; }
      editing = null; drawBanner(); return true;
    }
    const c = conv();
    await sendTo(convId, !!c?.isChannel, { ...payload, ...(reply ? { replyTo: reply } : {}) }, c?.participants);
    reply = null; drawBanner(); return true;
  }, { cancel, editLast: () => { const m = [...msgs].reverse().find(x => x.senderUid === me && !x.deleted); if (m) { editing = m; reply = null; $('#chat-input').value = m.body || ''; drawBanner(); autosize(); } } });
  $('#chat-compose').addEventListener('click', e => { if (e.target.closest('[data-cancel]')) cancel(); });
  document.addEventListener('keydown', function onFind(e) { if (!live(t)) return document.removeEventListener('keydown', onFind); if ((e.ctrlKey || e.metaKey) && e.key === 'f' && $('#chat-insearch')) { e.preventDefault(); $('#chat-insearch').classList.remove('hidden'); $('#chat-insearch input').focus(); } });

  // ── Sending ──
  async function sendTo(id, channel, { body, files = [], important = false, replyTo = null, forwardedFrom = null }, participants = []) {
    const msg = { senderUid: me, senderName: ctx.me.name, body: body || '', createdAt: serverTimestamp(), ...(files.length ? { files } : {}), ...(important ? { important: true } : {}), ...(replyTo ? { replyTo } : {}), ...(forwardedFrom ? { forwardedFrom } : {}) };
    const ref = tdoc(ctx, 'conversations', id);
    if (channel) { const s = await getDoc(ref).catch(() => null); if (s && !s.exists()) { const d = channels().find(x => x.id === id); await setDoc(ref, { kind: 'channel', title: d?.title || '', ...(d?.grade ? { grade: d.grade } : {}), postBy: 'all', createdAt: serverTimestamp() }); } }
    await addDoc(collection(ref, 'messages'), msg);
    const preview = (forwardedFrom ? '↪ ' : '') + (plain(body).slice(0, 140) || (files.length ? `📎 ${files[0].name}` : ''));
    const last = { lastMessage: preview, lastAt: serverTimestamp(), lastSenderUid: me, lastSenderName: ctx.me.name, lastImportant: !!important };
    await updateDoc(ref, channel ? last : { ...last, readBy: [me] }).catch(ex => console.warn(ex));
    if (channel) savePrefs({ [`read.${id}`]: Date.now() + 1000 });
    if (important && !channel) notify(ctx, { to: (participants || []).filter(u => u !== me), kind: 'message', title: `Important message from ${ctx.me.name}`, body: plain(body).slice(0, 200), link: `/${ctx.slug}/inbox/${id}` }).catch(() => {});
  }
}

// ── Composer (shared by new and existing chats) ─────────────────────
function composerHTML() {
  return `<div id="chat-compose" class="chat-compose"><div id="chat-banner"></div>
    <div class="chat-fmtbar hidden" id="chat-fmt" role="toolbar" aria-label="Formatting">${[['bold', '**', 'Bold (Ctrl+B)'], ['italic', '_', 'Italic (Ctrl+I)'], ['strikethrough', '~~', 'Strikethrough'], ['code', '`', 'Code'], ['list', '- ', 'Bulleted list'], ['list-ordered', '1. ', 'Numbered list']].map(([i, w, l]) => `<button type="button" data-wrap="${escapeHtml(w)}" title="${l}" aria-label="${l}">${ico(i, 'w-4 h-4')}</button>`).join('')}<span class="text-[11px] text-gray-500 ml-auto hidden sm:inline">Enter to send · Shift+Enter for a new line</span></div>
    <div id="chat-imp" class="chat-imp-bar hidden">${ico('circle-alert', 'w-3.5 h-3.5')} Marked as important</div>
    <div id="chat-files" class="flex flex-wrap gap-2"></div>
    <div class="chat-input-row"><textarea id="chat-input" rows="1" placeholder="Type a message" aria-label="Message"></textarea>
      <div class="chat-input-tools">
        <button type="button" data-tool="fmt" title="Format" aria-label="Formatting">${ico('a-large-small', 'w-4 h-4')}</button>
        <button type="button" data-tool="emoji" title="Emoji" aria-label="Emoji">${ico('smile', 'w-4 h-4')}</button>
        <label title="Attach a file (up to 700 KB)" aria-label="Attach a file" class="chat-tool-btn">${ico('paperclip', 'w-4 h-4')}<input type="file" id="chat-file" class="sr-only" multiple></label>
        <button type="button" data-tool="imp" title="Mark as important" aria-label="Mark as important" aria-pressed="false">${ico('circle-alert', 'w-4 h-4')}</button>
        <span class="chat-tool-sep"></span>
        <button type="button" data-tool="send" class="chat-send" title="Send" aria-label="Send">${ico('send-horizontal', 'w-4 h-4')}</button>
      </div></div></div>`;
}
let autosize = () => {};
function wireComposer(onSend, { cancel = () => {}, editLast = () => {} } = {}) {
  const box = $('#chat-compose'), input = $('#chat-input');
  let files = [], important = false, busy = false;
  autosize = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 220) + 'px'; };
  input.addEventListener('input', autosize);
  const drawFiles = () => { $('#chat-files').innerHTML = files.map((f, i) => `<span class="chat-file-chip">${ico(/^image\//.test(f.type) ? 'image' : 'file', 'w-3.5 h-3.5')} ${escapeHtml(f.name)} <span class="text-gray-500">${sizeLabel(f.size)}</span><button data-rmfile="${i}" aria-label="Remove ${escapeHtml(f.name)}">${ico('x', 'w-3 h-3')}</button></span>`).join(''); refreshIcons(); };
  const wrap = w => {
    const a = input.selectionStart, b = input.selectionEnd, v = input.value;
    if (/ $/.test(w)) { const ls = v.lastIndexOf('\n', a - 1) + 1; input.value = v.slice(0, ls) + w + v.slice(ls); input.selectionStart = input.selectionEnd = a + w.length; }
    else { const sel = v.slice(a, b) || 'text'; input.value = v.slice(0, a) + w + sel + w + v.slice(b); input.selectionStart = a + w.length; input.selectionEnd = a + w.length + sel.length; }
    input.focus(); autosize();
  };
  const send = async () => {
    if (busy || input.disabled) return;
    const body = input.value.trim(); if (!body && !files.length) return;
    busy = true; box.classList.add('is-busy');
    try { const ok = await onSend({ body, files, important }); if (ok !== false) { input.value = ''; files = []; important = false; drawFiles(); box.querySelector('[data-tool="imp"]').setAttribute('aria-pressed', 'false'); $('#chat-imp').classList.add('hidden'); autosize(); } }
    catch (ex) { toast(friendlyError(ex), 'error'); }
    finally { busy = false; box?.classList.remove('is-busy'); input.focus(); }
  };
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    else if (e.key === 'Escape') cancel();
    else if (e.key === 'ArrowUp' && !input.value) { e.preventDefault(); editLast(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); wrap('**'); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') { e.preventDefault(); wrap('_'); }
  });
  box.addEventListener('click', e => {
    const w = e.target.closest('[data-wrap]'); if (w) return wrap(w.dataset.wrap);
    const rm = e.target.closest('[data-rmfile]'); if (rm) { files.splice(+rm.dataset.rmfile, 1); return drawFiles(); }
    const tool = e.target.closest('[data-tool]')?.dataset.tool;
    if (tool === 'send') send();
    if (tool === 'fmt') { $('#chat-fmt').classList.toggle('hidden'); e.target.closest('[data-tool]').classList.toggle('is-on'); }
    if (tool === 'imp') { important = !important; e.target.closest('[data-tool]').setAttribute('aria-pressed', String(important)); $('#chat-imp').classList.toggle('hidden', !important); }
    if (tool === 'emoji') {
      const r = e.target.closest('[data-tool]').getBoundingClientRect();
      const pop = popMenu({ left: r.right - 300, top: r.top, bottom: r.top, right: r.right }, [], { custom: `<div class="chat-emoji">${EMOJI.map(x => `<button type="button" data-emo="${x}">${x}</button>`).join('')}</div>`, above: true });
      pop.addEventListener('click', ev => { const b = ev.target.closest('[data-emo]'); if (!b) return; const a = input.selectionStart; input.value = input.value.slice(0, a) + b.dataset.emo + input.value.slice(input.selectionEnd); input.selectionStart = input.selectionEnd = a + b.dataset.emo.length; input.focus(); autosize(); });
    }
  });
  $('#chat-file').addEventListener('change', async e => {
    for (const f of e.target.files) {
      const total = files.reduce((s, x) => s + x.size, 0) + f.size;
      if (total > MAX_FILES) { toast(`${f.name} is too big. Files in a message can add up to 700 KB; share bigger files as a link.`, 'error'); continue; }
      const data = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(f); });
      if (data) files.push({ name: f.name, type: f.type || 'application/octet-stream', size: f.size, data });
    }
    e.target.value = ''; drawFiles(); input.focus();
  });
  input.addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (!f.length) return; e.preventDefault(); const dt = new DataTransfer(); f.forEach(x => dt.items.add(x)); $('#chat-file').files = dt.files; $('#chat-file').dispatchEvent(new Event('change')); });
}

// ── A small popup menu (no browser menus) ───────────────────────────
let menuEl = null;
function closeMenu() { menuEl?.remove(); menuEl = null; }
function popMenu(at, items, { html = false, custom = '', above = false } = {}) {
  closeMenu();
  const m = document.createElement('div'); m.className = 'chat-menu'; m.setAttribute('role', 'menu');
  m.innerHTML = custom || items.map(([icon, label, , tone], i) => `<button role="menuitem" data-i="${i}" class="${tone === 'danger' ? 'is-danger' : ''}">${icon ? ico(icon, 'w-4 h-4') : ''}<span>${html ? label : escapeHtml(label)}</span></button>`).join('');
  document.body.appendChild(m); refreshIcons(); menuEl = m;
  const w = m.offsetWidth, h = m.offsetHeight;
  let x = Math.min(Math.max(8, (at.right ?? at.left) - w), innerWidth - w - 8), y = above ? at.top - h - 6 : at.bottom + 4;
  if (y + h > innerHeight - 8) y = Math.max(8, at.top - h - 4);
  if (y < 8) y = 8;
  m.style.left = x + 'px'; m.style.top = y + 'px';
  m.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; closeMenu(); items[+b.dataset.i][2](); });
  setTimeout(() => { const off = e => { if (!m.contains(e.target)) { closeMenu(); document.removeEventListener('mousedown', off, true); document.removeEventListener('keydown', esc, true); } }; const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); off({ target: document.body }); } }; document.addEventListener('mousedown', off, true); document.addEventListener('keydown', esc, true); }, 0);
  m.querySelector('button')?.focus({ preventScroll: true });
  return m;
}

// Start a chat with specific people from anywhere in the app (staff profile cards, family contact…).
export function startChat(ctx, { to = [] } = {}) {
  navigate(`/${ctx.slug}/inbox/new${to.length ? `?to=${encodeURIComponent(to.join(','))}` : ''}`);
}
