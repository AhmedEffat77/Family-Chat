// دردشة الأصحاب: كود الواجهة
const socket = io({ autoConnect: false, reconnectionDelayMax: 3000 });
const $ = s => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const lc = s => String(s || '').toLowerCase();

const AVATARS = ['🐱', '🐶', '🦊', '🐼', '🐨', '🦁', '🐯', '🐸', '🐵', '🐰', '🦄', '🐙', '🐧', '🐢', '🦖', '🐝'];
const EMOJIS = ('😀 😃 😄 😁 😆 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😛 😜 🤪 😎 🤩 🥳 😏 😴 🤔 🤗 🤭 😮 😲 🥺 😢 😭 😤 😡 🤯 😱 ' +
  '🙈 🙉 🙊 👍 👎 👏 🙌 👋 ✌️ 🤞 💪 🙏 ❤️ 🧡 💛 💚 💙 💜 ⭐ 🌟 ✨ 🌈 ☀️ 🌙 ⚡ 🔥 🎉 🎈 🎁 🎂 🍕 🍔 🍟 🍩 🍪 🍫 🍦 ' +
  '🍉 🍓 ⚽ 🏀 🎮 🎨 📚 ✏️ 🚀 🚗 ✈️ 🏖️ 🐶 🐱 🦄 🐢 🦋').split(' ');
const STICKERS = [
  { id: 'hi', e: '👋', t: 'أهلاً!', c: '#ffc93c' },
  { id: 'love', e: '💖', t: 'بحبك', c: '#ff6fa5' },
  { id: 'bravo', e: '👏', t: 'برافو!', c: '#2ec4b6' },
  { id: 'lol', e: '🤣', t: 'هههههه', c: '#ff9f43' },
  { id: 'cool', e: '😎', t: 'جامد!', c: '#4cc9f0' },
  { id: 'party', e: '🥳', t: 'هيييه', c: '#a37bff' },
  { id: 'lion', e: '🦁', t: 'أنا بطل', c: '#f9a03f' },
  { id: 'sleep', e: '😴', t: 'نعسان', c: '#8c9eff' },
  { id: 'wow', e: '🤩', t: 'واااو', c: '#ff7a59' },
  { id: 'ok', e: '👍', t: 'تمام', c: '#5fc970' },
  { id: 'bye', e: '🌙', t: 'تصبح على خير', c: '#6a6fd1' },
  { id: 'thanks', e: '🌸', t: 'شكراً', c: '#f07fb0' }
];

const S = {
  me: null, joinData: null, users: new Map(), convos: new Map(),
  lobby: [], lobbyUnread: 0, active: 'lobby', ice: [], maxFileMb: 5,
  admin: null, call: null, audio: null, replaced: false,
  sound: load('kc-sound') !== false
};

// ---------- أدوات صغيرة ----------
function toast(t) {
  const x = $('#toast');
  x.textContent = t; x.classList.add('show');
  clearTimeout(toast.tm); toast.tm = setTimeout(() => x.classList.remove('show'), 2600);
}
const time = at => new Date(at).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
const sizeText = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' ميجا' : Math.max(1, Math.round(b / 1024)) + ' كيلو';
function fileIcon(n) {
  const e = (n.split('.').pop() || '').toLowerCase();
  if (e === 'pdf') return '📕';
  if (['doc', 'docx', 'txt'].includes(e)) return '📄';
  if (['ppt', 'pptx'].includes(e)) return '📊';
  if (['xls', 'xlsx'].includes(e)) return '📗';
  if (['mp3', 'wav', 'm4a'].includes(e)) return '🎵';
  if (['mp4', 'webm'].includes(e)) return '🎬';
  return '📁';
}
function store(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }

// أصوات بسيطة بدون ملفات
function ctx() {
  if (!S.audio) { try { S.audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  return S.audio;
}
function beep(freq = 880, dur = 0.12, vol = 0.08) {
  if (!S.sound) return;
  const a = ctx(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'sine'; o.frequency.value = freq; g.gain.value = vol;
  o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + dur);
}
function ding() { beep(988, .1); setTimeout(() => beep(1319, .15), 110); }
let ringTimer = null;
function startRing() { stopRing(); const r = () => { beep(660, .25); setTimeout(() => beep(880, .25), 300); }; r(); ringTimer = setInterval(r, 1600); }
function stopRing() { clearInterval(ringTimer); ringTimer = null; }

// ---------- شاشة الدخول ----------
let chosenAvatar = AVATARS[0];
function renderAvatarPick() {
  const box = $('#avatarPick'); box.innerHTML = '';
  AVATARS.forEach(a => {
    const b = el('button', a === chosenAvatar ? 'on' : '', a);
    b.type = 'button';
    b.onclick = () => { chosenAvatar = a; renderAvatarPick(); };
    box.append(b);
  });
}

(function prefill() {
  const saved = load('kc-profile');
  if (saved) {
    $('#code').value = saved.code || '';
    $('#name').value = saved.name || '';
    $('#age').value = saved.age || '8';
    $('#city').value = saved.city || '';
    if (AVATARS.includes(saved.avatar)) chosenAvatar = saved.avatar;
  }
  renderAvatarPick();
})();

function showLogin(err) {
  $('#loading').classList.add('hidden');
  $('#app').classList.add('hidden');
  $('#login').classList.remove('hidden');
  if (err) $('#loginError').textContent = err;
}

function doJoin(data, onDone) {
  if (!socket.connected) socket.connect();
  socket.emit('join', { ...data, token: load('kc-token') }, res => {
    if (res.ok) {
      S.joinData = data;
      store('kc-profile', data);
      store('kc-token', res.token);
      start(res);
    }
    onDone && onDone(res);
  });
}

$('#loginForm').addEventListener('submit', e => {
  e.preventDefault();
  ctx();
  const data = {
    code: $('#code').value.trim(), name: $('#name').value.trim(),
    age: $('#age').value, city: $('#city').value.trim(), avatar: chosenAvatar
  };
  $('#loginError').textContent = '';
  doJoin(data, res => { if (!res.ok) $('#loginError').textContent = res.error; });
});

// لو دخل قبل كده على الجهاز ده بندخله على طول من غير ما يكتب حاجة
(function autoLogin() {
  const saved = load('kc-profile');
  if (!saved || !load('kc-token')) return;
  $('#login').classList.add('hidden');
  $('#loading').classList.remove('hidden');
  const fail = setTimeout(() => showLogin('السيرفر بيصحى، استنى ثواني ودوس دخول تاني'), 45000);
  doJoin(saved, res => {
    clearTimeout(fail);
    if (!res.ok) { store('kc-token', null); showLogin(res.error); }
  });
})();

socket.on('connect_error', () => {
  if (!$('#login').classList.contains('hidden')) $('#loginError').textContent = 'بنحاول نوصل للسيرفر... ⏳';
});

// لو النت فصل ورجع بندخل تاني لوحدنا
socket.on('disconnect', reason => {
  if (S.me && !S.replaced && reason !== 'io client disconnect') toast('النت فصل... بنحاول نرجع 🔄');
  if (reason === 'io server disconnect' && S.me && !S.replaced) setTimeout(() => socket.connect(), 1500);
});
socket.on('connect', () => {
  if (!S.me || !S.joinData || S.replaced) return;
  socket.emit('join', { ...S.joinData, token: load('kc-token') }, res => {
    if (res.ok) { store('kc-token', res.token); start(res, true); }
    else { store('kc-token', null); S.me = null; showLogin(res.error); }
  });
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && S.me && !S.replaced && !socket.connected) socket.connect();
});
socket.on('replaced', () => {
  S.replaced = true;
  if (S.call) endCall(false);
  $('#replacedBox').classList.remove('hidden');
});
$('#takeBackBtn').onclick = () => {
  S.replaced = false;
  $('#replacedBox').classList.add('hidden');
  socket.connect();
};

// بنكلم السيرفر كل كام دقيقة عشان Render ميناموش واحنا فاتحين
setInterval(() => { if (S.me) fetch('/health', { cache: 'no-store' }).catch(() => {}); }, 4 * 60 * 1000);

function start(res, again) {
  S.me = res.me; S.ice = res.iceServers; S.maxFileMb = res.maxFileMb;
  S.users = new Map(res.users.map(u => [lc(u.name), u]));
  S.lobby = res.lobby;
  $('#login').classList.add('hidden');
  $('#loading').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#meAvatar').textContent = S.me.avatar;
  $('#meAvatar').style.background = S.me.color;
  $('#meName').textContent = S.me.name;
  $('#meInfo').textContent = S.me.role === 'parent'
    ? 'ولي أمر' : `${S.me.age} سنين${S.me.city ? ' • ' + S.me.city : ''}`;
  $('#adminRoomBtn').classList.toggle('hidden', S.me.role !== 'parent');
  renderSidebar();
  if (!again) openRoom('lobby', false);
  else { S.convos.forEach(c => { c.loaded = false; }); openRoom(S.active, false); }
  refreshPerms();
}

// ---------- الإعدادات ----------
function openSettings() {
  $('#setAvatar').textContent = S.me.avatar;
  $('#setAvatar').style.background = S.me.color;
  $('#setName').textContent = S.me.name;
  $('#setInfo').textContent = $('#meInfo').textContent;
  $('#soundToggle').checked = S.sound;
  updateInstallUI();
  refreshPerms();
  $('#settings').classList.remove('hidden');
}
function closeSettings() {
  stopPreview();
  $('#settings').classList.add('hidden');
}
$('#meCard').onclick = openSettings;
$('#settingsBtn').onclick = openSettings;
$('#settingsClose').onclick = closeSettings;
$('#settings').addEventListener('click', e => { if (e.target.id === 'settings') closeSettings(); });
$('#soundToggle').onchange = e => { S.sound = e.target.checked; store('kc-sound', S.sound); if (S.sound) ding(); };

$('#logoutBtn').onclick = () => $('#confirmLogout').classList.remove('hidden');
$('#logoutNo').onclick = () => $('#confirmLogout').classList.add('hidden');
$('#logoutYes').onclick = () => {
  if (S.call) endCall(true);
  socket.emit('logout');
  store('kc-token', null);
  S.joinData = null; S.me = null;
  setTimeout(() => location.reload(), 300);
};

// صلاحيات المايك والكاميرا
const STATE_TEXT = { granted: ['مسموح ✅', 'ok'], denied: ['مقفول ❌', 'no'], prompt: ['لسه 🙋', 'ask'], unknown: ['لسه 🙋', 'ask'] };
async function permState(name) {
  try { return (await navigator.permissions.query({ name })).state; } catch (e) { return 'unknown'; }
}
function setChip(sel, st) {
  const [t, c] = STATE_TEXT[st] || STATE_TEXT.unknown;
  const x = $(sel); x.textContent = t; x.className = 'chip ' + c;
}
async function refreshPerms() {
  const [m, c] = await Promise.all([permState('microphone'), permState('camera')]);
  setChip('#micState', m); setChip('#camState', c);
  $('#permHelp').classList.toggle('hidden', !(m === 'denied' || c === 'denied'));
  const need = m !== 'granted' || c !== 'granted';
  $('#permBanner').classList.toggle('hidden', !(S.me && need && !load('kc-perm-later')));
  return { m, c };
}
['microphone', 'camera'].forEach(n => {
  try { navigator.permissions.query({ name: n }).then(r => { r.onchange = refreshPerms; }); } catch (e) {}
});
let previewStream = null;
function stopPreview() {
  if (previewStream) previewStream.getTracks().forEach(t => t.stop());
  previewStream = null;
  $('#camPreview').srcObject = null; $('#camPreview').classList.add('hidden');
}
async function grantMedia() {
  ctx();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return toast('المتصفح ده مش بيدعم المكالمات، جرب كروم');
  }
  let st = null;
  try { st = await navigator.mediaDevices.getUserMedia({ audio: true, video: true }); }
  catch (e) {
    if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') {
      try { st = await navigator.mediaDevices.getUserMedia({ audio: true }); toast('مفيش كاميرا على الجهاز ده، المايك بس شغال 🎤'); }
      catch (e2) {}
    }
  }
  if (!st) {
    toast('المتصفح رفض. شوف الطريقة اللي في الإعدادات 🔒');
    await refreshPerms();
    if ($('#settings').classList.contains('hidden')) openSettings();
    return;
  }
  stopPreview();
  if (!$('#settings').classList.contains('hidden') && st.getVideoTracks().length) {
    previewStream = st;
    $('#camPreview').srcObject = st; $('#camPreview').classList.remove('hidden');
    setTimeout(stopPreview, 4000);
  } else st.getTracks().forEach(t => t.stop());
  if (st.getVideoTracks().length) toast('تمام! المايك والكاميرا شغالين ✅');
  refreshPerms();
}
document.querySelectorAll('[data-grant]').forEach(b => b.onclick = grantMedia);
$('#permBannerClose').onclick = () => { store('kc-perm-later', true); $('#permBanner').classList.add('hidden'); };

// تنزيل الشات كتطبيق
let installPrompt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
function updateInstallUI() {
  document.querySelectorAll('[data-install]').forEach(b => b.classList.toggle('hidden', !installPrompt || isStandalone()));
  let note = '';
  if (isStandalone()) note = 'إنت فاتح التطبيق بالفعل ✅';
  else if (installPrompt) note = 'هيظهر على الشاشة زي أي برنامج، ويفتح من غير كروم.';
  else if (isIOS) note = 'على الآيفون والآيباد: افتح الموقع من Safari، دوس على زرار المشاركة ⬆️ واختار "إضافة إلى الشاشة الرئيسية".';
  else note = 'لو الزرار مش ظاهر: افتح قائمة كروم (⋮) واختار تثبيت التطبيق، وعلى الموبايل اختار الإضافة للشاشة الرئيسية.';
  $('#installNote').textContent = note;
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; updateInstallUI(); });
window.addEventListener('appinstalled', () => { installPrompt = null; updateInstallUI(); toast('التطبيق اتنزل 🎉'); });
document.querySelectorAll('[data-install]').forEach(b => b.onclick = async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice.catch(() => {});
  installPrompt = null; updateInstallUI();
});
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// ---------- القائمة الجانبية ----------
function convo(name) {
  const k = lc(name);
  if (!S.convos.has(k)) S.convos.set(k, { name, msgs: [], loaded: false, unread: 0 });
  return S.convos.get(k);
}

function renderSidebar() {
  document.querySelectorAll('.room[data-room]').forEach(b => b.classList.toggle('active', b.dataset.room === S.active));
  const lb = $('#lobbyBadge');
  lb.textContent = S.lobbyUnread; lb.classList.toggle('show', S.lobbyUnread > 0);

  const list = $('#userList'); list.innerHTML = '';
  const people = new Map();
  S.users.forEach((u, k) => { if (k !== lc(S.me.name)) people.set(k, { ...u, online: true }); });
  S.convos.forEach((c, k) => { if (!people.has(k)) people.set(k, { name: c.name, avatar: '💤', online: false }); });

  if (!people.size) { list.append(el('li', 'empty', 'لسه محدش دخل، استنى أصحابك 🙂')); }
  [...people.entries()]
    .sort((a, b) => (b[1].online - a[1].online) || a[1].name.localeCompare(b[1].name, 'ar'))
    .forEach(([k, u]) => {
      const li = el('li', 'user' + (u.online ? '' : ' offline') + (S.active === 'pm:' + k ? ' active' : ''));
      const av = el('div', 'av', u.avatar); if (u.color) av.style.background = u.color;
      const info = el('div', 'info');
      info.append(el('div', 'nm', u.name));
      let sub = u.online ? (u.role === 'parent' ? 'ولي أمر' : [u.age ? u.age + ' سنين' : '', u.city].filter(Boolean).join(' • ')) : 'مش موجود دلوقتي';
      info.append(el('div', 'sub', sub));
      li.append(av, el('span', 'dot'), info);
      const c = S.convos.get(k);
      if (c && c.unread) { const b = el('span', 'badge show', c.unread); li.append(b); }
      if (S.me.role === 'parent' && u.online && u.role !== 'parent') {
        const kick = el('button', 'kick', 'طرد');
        kick.onclick = ev => {
          ev.stopPropagation();
          if (confirm(`تطلع ${u.name} من الشات؟`)) socket.emit('admin:kick', { name: u.name });
        };
        li.append(kick);
      }
      li.onclick = () => openPm(u.name);
      list.append(li);
    });

  let total = S.lobbyUnread; S.convos.forEach(c => total += c.unread);
  document.title = (total ? `(${total}) ` : '') + 'دردشة الأصحاب';
}

document.querySelectorAll('.room[data-room]').forEach(b => b.onclick = () => openRoom(b.dataset.room));
$('#backBtn').onclick = () => $('#app').classList.remove('show-chat');

function openPm(name) { openRoom('pm:' + lc(name)); convo(name); }

// ---------- فتح غرفة ----------
function openRoom(room, mobile = true) {
  S.active = room;
  closePanels();
  if (mobile) $('#app').classList.add('show-chat');
  const box = $('#messages'); box.innerHTML = '';
  const isPm = room.startsWith('pm:'), isAdmin = room === 'admin';
  $('#composer').classList.toggle('hidden', isAdmin);
  $('#callBtns').classList.toggle('hidden', !isPm);
  $('#safety').classList.toggle('hidden', !isPm || S.me.role === 'parent');
  $('#typing').textContent = '';

  if (room === 'lobby') {
    S.lobbyUnread = 0;
    $('#chatAvatar').textContent = '🏠'; $('#chatAvatar').style.background = '#fff';
    $('#chatName').textContent = 'الساحة';
    $('#chatSub').textContent = `${S.users.size} موجودين دلوقتي`;
    S.lobby.forEach(m => box.append(msgEl(m)));
  } else if (isAdmin) {
    $('#chatAvatar').textContent = '👀'; $('#chatAvatar').style.background = '#fff';
    $('#chatName').textContent = 'متابعة الأهل';
    $('#chatSub').textContent = 'كل الرسايل الخاصة والمكالمات';
    box.append(el('div', 'empty', 'بنحمّل...'));
    socket.emit('admin:conversations', null, data => { S.admin = data; if (S.active === 'admin') renderAdmin(); });
  } else {
    const k = room.slice(3);
    const u = S.users.get(k);
    const c = convo(u ? u.name : (S.convos.get(k) || { name: k }).name);
    c.unread = 0;
    $('#chatAvatar').textContent = u ? u.avatar : '💤';
    $('#chatAvatar').style.background = u ? u.color : '#eee';
    $('#chatName').textContent = c.name;
    updatePmSub();
    if (!c.loaded) {
      socket.emit('pm:history', { with: c.name }, msgs => {
        c.msgs = msgs; c.loaded = true;
        if (S.active === room) { box.innerHTML = ''; c.msgs.forEach(m => box.append(msgEl(m))); scrollDown(); }
      });
    } else c.msgs.forEach(m => box.append(msgEl(m)));
  }
  renderSidebar();
  scrollDown();
  if (!isAdmin && window.innerWidth > 760) $('#msgInput').focus();
}

function updatePmSub() {
  if (!S.active.startsWith('pm:')) return;
  const u = S.users.get(S.active.slice(3));
  $('#chatSub').textContent = u ? 'موجود دلوقتي 🟢' : 'مش موجود، هيشوف الرسالة لما يدخل';
  $('#audioCallBtn').disabled = $('#videoCallBtn').disabled = !u;
  $('#audioCallBtn').style.opacity = $('#videoCallBtn').style.opacity = u ? 1 : .4;
}

function scrollDown() { const b = $('#messages'); requestAnimationFrame(() => { b.scrollTop = b.scrollHeight; }); }

// ---------- رسم الرسالة ----------
function msgEl(m) {
  if (m.kind === 'system') { const d = el('div', 'sys', m.text); d.dataset.id = m.id; return d; }
  const mine = S.me && lc(m.from) === lc(S.me.name);
  const row = el('div', 'msg' + (mine ? ' mine' : ''));
  row.dataset.id = m.id;
  const av = el('button', 'av', m.avatar);
  av.style.background = m.color; av.title = m.from;
  if (!mine) av.onclick = () => openPm(m.from);
  const body = el('div', 'bubble');
  const meta = el('div', 'meta');
  meta.append(el('b', null, m.from));
  if (m.role === 'parent') meta.append(el('span', 'parent-tag', 'ولي أمر'));
  meta.append(el('span', 'time', time(m.at)));
  body.append(meta);

  if (m.kind === 'text') body.append(el('div', 'text', m.text));
  else if (m.kind === 'sticker') {
    const s = STICKERS.find(x => x.id === m.sticker) || STICKERS[0];
    body.append(stickerEl(s)); body.classList.add('has-sticker');
  } else if (m.kind === 'file' && m.file) {
    if (m.file.isImage) {
      const img = el('img', 'pic'); img.src = m.file.data; img.alt = m.file.name; img.loading = 'lazy';
      img.onclick = () => { $('#lightboxImg').src = m.file.data; $('#lightbox').classList.remove('hidden'); };
      img.onload = () => { if (isNearBottom()) scrollDown(); };
      body.append(img);
    } else {
      const a = el('a', 'file'); a.href = m.file.data; a.download = m.file.name;
      a.append(el('span', 'fi', fileIcon(m.file.name)), el('span', 'fn', m.file.name), el('span', 'fs', sizeText(m.file.size)));
      body.append(a);
    }
    if (m.text) body.append(el('div', 'caption', m.text));
  }
  if (S.me && S.me.role === 'parent' && S.active === 'lobby') {
    const d = el('button', 'del', '🗑'); d.title = 'امسح';
    d.onclick = () => socket.emit('admin:delete', { id: m.id });
    body.append(d);
  }
  row.append(av, body);
  return row;
}
function stickerEl(s) {
  const st = el('div', 'sticker'); st.style.background = s.c;
  st.append(el('div', 'se', s.e), el('div', 'st', s.t));
  return st;
}
function isNearBottom() { const b = $('#messages'); return b.scrollHeight - b.scrollTop - b.clientHeight < 160; }
function appendMsg(m) { const near = isNearBottom(); $('#messages').append(msgEl(m)); if (near || (S.me && m.from === S.me.name)) scrollDown(); }

$('#lightbox').onclick = () => $('#lightbox').classList.add('hidden');

// ---------- متابعة الأهل ----------
function renderAdmin() {
  const box = $('#messages'); box.innerHTML = '';
  const d = S.admin || { convos: [], calls: [] };
  if (d.calls.length) {
    const card = el('div', 'admin-card');
    card.append(el('h4', null, '📞 المكالمات'));
    d.calls.slice().reverse().forEach(c => {
      const l = el('div', 'admin-line');
      l.append(el('b', null, c.from), document.createTextNode(` كلم ${c.to} ${c.kind === 'video' ? 'فيديو 🎥' : 'صوت 📞'}`), el('span', 't', time(c.at)));
      card.append(l);
    });
    box.append(card);
  }
  if (!d.convos.length) box.append(el('div', 'empty', 'مفيش رسايل خاصة لسه'));
  d.convos.forEach(c => {
    const card = el('div', 'admin-card');
    card.append(el('h4', null, `${c.a} ↔ ${c.b}`));
    c.msgs.forEach(m => {
      const l = el('div', 'admin-line');
      l.append(el('b', null, m.from + ': '));
      if (m.kind === 'text') l.append(document.createTextNode(m.text));
      else if (m.kind === 'sticker') { const s = STICKERS.find(x => x.id === m.sticker); l.append(document.createTextNode(s ? `[ملصق ${s.e} ${s.t}]` : '[ملصق]')); }
      else if (m.file) {
        if (m.file.isImage) { const i = el('img'); i.src = m.file.data; l.append(i); }
        else { const a = el('a', null, '📁 ' + m.file.name); a.href = m.file.data; a.download = m.file.name; l.append(a); }
        if (m.text) l.append(document.createTextNode(' ' + m.text));
      }
      l.append(el('span', 't', time(m.at)));
      card.append(l);
    });
    box.append(card);
  });
}
socket.on('admin:pm', ({ key, a, b, msg }) => {
  if (!S.admin) return;
  let c = S.admin.convos.find(x => x.key === key);
  if (!c) { c = { key, a, b, msgs: [] }; S.admin.convos.push(c); }
  c.msgs.push(msg);
  if (S.active === 'admin') renderAdmin();
});
socket.on('admin:call', entry => {
  if (S.admin) S.admin.calls.push(entry);
  if (S.active === 'admin') renderAdmin();
  toast(`📞 ${entry.from} بيكلم ${entry.to}`);
});

// ---------- الإرسال ----------
function send(payload) {
  if (S.active === 'lobby') {
    socket.emit('lobby:send', payload, r => { if (!r.ok) toast(r.error); });
  } else if (S.active.startsWith('pm:')) {
    const k = S.active.slice(3);
    const c = S.convos.get(k);
    socket.emit('pm:send', { ...payload, to: c.name }, r => {
      if (!r.ok) return toast(r.error);
      c.msgs.push(r.msg);
      if (S.active === 'pm:' + k) appendMsg(r.msg);
    });
  }
}

$('#composer').addEventListener('submit', e => {
  e.preventDefault();
  const t = $('#msgInput').value.trim();
  if (!t) return;
  send({ kind: 'text', text: t });
  $('#msgInput').value = '';
  closePanels();
});

let lastTyping = 0;
$('#msgInput').addEventListener('input', () => {
  if (Date.now() - lastTyping < 1500) return;
  lastTyping = Date.now();
  const c = S.active.startsWith('pm:') ? S.convos.get(S.active.slice(3)) : null;
  socket.emit('typing', c ? { to: c.name } : {});
});
let typingTm;
socket.on('typing', ({ from, room }) => {
  const here = (room === 'lobby' && S.active === 'lobby') || (room === 'pm' && S.active === 'pm:' + lc(from));
  if (!here) return;
  $('#typing').textContent = `${from} بيكتب... ✏️`;
  clearTimeout(typingTm); typingTm = setTimeout(() => { $('#typing').textContent = ''; }, 2500);
});

// الإيموجي والملصقات
EMOJIS.forEach(e => {
  const b = el('button', null, e); b.type = 'button';
  b.onclick = () => { const i = $('#msgInput'); i.value += e; i.focus(); };
  $('#emojiPanel').append(b);
});
STICKERS.forEach(s => {
  const b = el('button'); b.type = 'button'; b.append(stickerEl(s));
  b.onclick = () => { send({ kind: 'sticker', sticker: s.id }); closePanels(); };
  $('#stickerPanel').append(b);
});
function closePanels() { $('#emojiPanel').classList.add('hidden'); $('#stickerPanel').classList.add('hidden'); }
$('#emojiBtn').onclick = () => { $('#stickerPanel').classList.add('hidden'); $('#emojiPanel').classList.toggle('hidden'); };
$('#stickerBtn').onclick = () => { $('#emojiPanel').classList.add('hidden'); $('#stickerPanel').classList.toggle('hidden'); };

// الصور والملفات
$('#attachBtn').onclick = () => $('#fileInput').click();
$('#fileInput').addEventListener('change', () => {
  const f = $('#fileInput').files[0];
  $('#fileInput').value = '';
  if (!f) return;
  if (f.size > S.maxFileMb * 1048576) return toast(`الملف كبير، الحد ${S.maxFileMb} ميجا`);
  const r = new FileReader();
  toast('بنبعت... 📤');
  r.onload = () => {
    send({ kind: 'file', file: { name: f.name, data: r.result }, text: $('#msgInput').value.trim() });
    $('#msgInput').value = '';
  };
  r.readAsDataURL(f);
});

// ---------- استقبال ----------
socket.on('lobby:msg', m => {
  S.lobby.push(m); if (S.lobby.length > 150) S.lobby.shift();
  if (S.active === 'lobby') appendMsg(m);
  else if (m.kind !== 'system') { S.lobbyUnread++; renderSidebar(); }
});
socket.on('pm:msg', ({ with: from, msg }) => {
  const c = convo(from);
  const here = S.active === 'pm:' + lc(from);
  if (c.loaded) { c.msgs.push(msg); if (here) appendMsg(msg); }
  if (!here) c.unread++;
  if (!here || document.hidden) { ding(); toast(`💌 رسالة من ${from}`); }
  renderSidebar();
});
socket.on('msg:deleted', ({ id }) => {
  S.lobby = S.lobby.filter(m => m.id !== id);
  const n = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (n) n.remove();
});
socket.on('user:join', u => {
  S.users.set(lc(u.name), u);
  renderSidebar(); updatePmSub();
  if (S.active === 'lobby') $('#chatSub').textContent = `${S.users.size} موجودين دلوقتي`;
});
socket.on('user:leave', ({ name }) => {
  S.users.delete(lc(name));
  if (S.call && lc(S.call.peer) === lc(name)) { toast(`${name} خرج`); endCall(false); }
  renderSidebar(); updatePmSub();
  if (S.active === 'lobby') $('#chatSub').textContent = `${S.users.size} موجودين دلوقتي`;
});
socket.on('kicked', () => {
  S.joinData = null; S.me = null;
  store('kc-token', null);
  $('#kickedBox').classList.remove('hidden');
});

// ---------- مكالمات الصوت والفيديو ----------
const rid = () => Math.random().toString(36).slice(2, 10);

async function getMedia(kind) {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' ? { facingMode: 'user' } : false });
  } catch (e) {
    if (kind === 'video' && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError')) {
      toast('مفيش كاميرا، هنكمل صوت بس 🎤');
      return navigator.mediaDevices.getUserMedia({ audio: true });
    }
    setTimeout(openSettings, 800);
    throw e;
  }
}

function showCall(text) {
  const c = S.call;
  const u = S.users.get(lc(c.peer));
  $('#callModal').classList.remove('hidden');
  $('#callAvatar').textContent = u ? u.avatar : '🙂';
  $('#callAvatar').style.background = u ? u.color : '#ffe58a';
  $('#callAvatar').classList.toggle('hidden', c.kind === 'video' && c.connected);
  $('#remoteVideo').classList.toggle('hidden', c.kind !== 'video');
  $('#localVideo').classList.toggle('hidden', c.kind !== 'video');
  $('#camBtn').classList.toggle('hidden', c.kind !== 'video');
  $('#callStatus').textContent = text;
  if (c.stream) $('#localVideo').srcObject = c.stream;
}

function makePc() {
  const c = S.call;
  const pc = new RTCPeerConnection({ iceServers: S.ice });
  c.pc = pc; c.pending = [];
  c.stream.getTracks().forEach(t => pc.addTrack(t, c.stream));
  pc.onicecandidate = e => {
    if (e.candidate) socket.emit('call:signal', { to: c.peer, callId: c.callId, data: { candidate: e.candidate } });
  };
  pc.ontrack = e => {
    const st = e.streams[0];
    if (c.kind === 'video') $('#remoteVideo').srcObject = st;
    else $('#remoteAudio').srcObject = st;
  };
  pc.onconnectionstatechange = () => {
    if (!S.call || S.call.pc !== pc) return;
    if (pc.connectionState === 'connected') {
      c.connected = true; c.startedAt = Date.now();
      showCall(''); tickTimer();
    } else if (pc.connectionState === 'failed') {
      toast('المكالمة مقدرتش توصل، جرب تاني'); endCall(true);
    }
  };
  return pc;
}

function tickTimer() {
  clearInterval(S.callTimer);
  S.callTimer = setInterval(() => {
    if (!S.call || !S.call.startedAt) return;
    const s = Math.floor((Date.now() - S.call.startedAt) / 1000);
    $('#callStatus').textContent = `${S.call.peer} • ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }, 1000);
}

async function startCall(kind) {
  if (S.call) return toast('في مكالمة شغالة');
  const k = S.active.slice(3);
  const u = S.users.get(k);
  if (!u) return toast('مش موجود دلوقتي');
  ctx();
  S.call = { peer: u.name, kind, callId: rid(), role: 'caller' };
  try { S.call.stream = await getMedia(kind); }
  catch (e) { S.call = null; return toast('محتاجين إذن المايك' + (kind === 'video' ? ' والكاميرا' : '') + ' 🎤'); }
  showCall(`بنتصل بـ ${u.name}... 📞`);
  socket.emit('call:invite', { to: u.name, kind, callId: S.call.callId });
  startRing();
  S.call.timeout = setTimeout(() => { if (S.call && !S.call.pc) { toast('محدش رد 🙁'); endCall(true); } }, 40000);
}
$('#audioCallBtn').onclick = () => startCall('audio');
$('#videoCallBtn').onclick = () => startCall('video');

socket.on('call:invite', d => {
  if (S.call) { socket.emit('call:busy', { to: d.from, callId: d.callId }); return; }
  S.call = { peer: d.from, kind: d.kind, callId: d.callId, role: 'callee' };
  $('#inAvatar').textContent = d.avatar || '🙂';
  $('#inText').textContent = `${d.from} بيكلمك ${d.kind === 'video' ? 'فيديو 🎥' : 'صوت 📞'}`;
  $('#incoming').classList.remove('hidden');
  startRing();
  S.call.timeout = setTimeout(() => { if (S.call && !S.call.pc) endCall(false); }, 40000);
});

$('#acceptBtn').onclick = async () => {
  const c = S.call; if (!c) return;
  stopRing(); $('#incoming').classList.add('hidden');
  try { c.stream = await getMedia(c.kind); }
  catch (e) {
    toast('محتاجين إذن المايك' + (c.kind === 'video' ? ' والكاميرا' : ''));
    socket.emit('call:reject', { to: c.peer, callId: c.callId }); S.call = null; return;
  }
  makePc();
  showCall('بنوصل... ⏳');
  socket.emit('call:accept', { to: c.peer, callId: c.callId });
};
$('#rejectBtn').onclick = () => {
  if (S.call) socket.emit('call:reject', { to: S.call.peer, callId: S.call.callId });
  endCall(false);
};

socket.on('call:accept', async d => {
  const c = S.call; if (!c || c.callId !== d.callId) return;
  stopRing(); clearTimeout(c.timeout);
  const pc = makePc();
  showCall('بنوصل... ⏳');
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  socket.emit('call:signal', { to: c.peer, callId: c.callId, data: { sdp: pc.localDescription } });
});

socket.on('call:signal', async d => {
  const c = S.call; if (!c || c.callId !== d.callId || !c.pc || !d.data) return;
  const pc = c.pc;
  try {
    if (d.data.sdp) {
      await pc.setRemoteDescription(d.data.sdp);
      if (d.data.sdp.type === 'offer') {
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        socket.emit('call:signal', { to: c.peer, callId: c.callId, data: { sdp: pc.localDescription } });
      }
      for (const cand of c.pending) await pc.addIceCandidate(cand).catch(() => {});
      c.pending = [];
    } else if (d.data.candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(d.data.candidate).catch(() => {});
      else c.pending.push(d.data.candidate);
    }
  } catch (e) { console.warn(e); }
});

socket.on('call:reject', d => { if (S.call && S.call.callId === d.callId) { toast(`${S.call.peer} مش فاضي دلوقتي`); endCall(false); } });
socket.on('call:busy', d => { if (S.call && S.call.callId === d.callId) { toast(`${S.call.peer} في مكالمة تانية`); endCall(false); } });
socket.on('call:unavailable', d => { if (S.call && S.call.callId === d.callId) { toast('مش موجود دلوقتي'); endCall(false); } });
socket.on('call:end', d => { if (S.call && S.call.callId === d.callId) { toast('المكالمة خلصت 👋'); endCall(false); } });

function endCall(notify) {
  const c = S.call; if (!c) return;
  if (notify) socket.emit('call:end', { to: c.peer, callId: c.callId });
  clearTimeout(c.timeout); clearInterval(S.callTimer); stopRing();
  if (c.pc) c.pc.close();
  if (c.stream) c.stream.getTracks().forEach(t => t.stop());
  $('#remoteVideo').srcObject = null; $('#remoteAudio').srcObject = null; $('#localVideo').srcObject = null;
  $('#callModal').classList.add('hidden'); $('#incoming').classList.add('hidden');
  $('#muteBtn').classList.remove('off'); $('#camBtn').classList.remove('off');
  S.call = null;
}
$('#hangBtn').onclick = () => endCall(true);
$('#muteBtn').onclick = () => {
  const t = S.call && S.call.stream && S.call.stream.getAudioTracks()[0]; if (!t) return;
  t.enabled = !t.enabled; $('#muteBtn').classList.toggle('off', !t.enabled);
};
$('#camBtn').onclick = () => {
  const t = S.call && S.call.stream && S.call.stream.getVideoTracks()[0]; if (!t) return;
  t.enabled = !t.enabled; $('#camBtn').classList.toggle('off', !t.enabled);
};
window.addEventListener('beforeunload', () => { if (S.call) endCall(true); });
