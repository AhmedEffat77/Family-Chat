// دردشة الأصحاب: سيرفر الشات
// كل الرسايل محفوظة في الذاكرة بس، يعني لما السيرفر يعيد التشغيل بتتمسح.

const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const GROUP_CODE = (process.env.GROUP_CODE || 'family123').trim();   // كود الأطفال
const PARENT_CODE = (process.env.PARENT_CODE || 'parent123').trim(); // كود الأهل
const MAX_FILE_MB = Number(process.env.MAX_FILE_MB || 5);
const MAX_FILE = MAX_FILE_MB * 1024 * 1024;
const HISTORY = 150;

const AVATARS = ['🐱', '🐶', '🦊', '🐼', '🐨', '🦁', '🐯', '🐸', '🐵', '🐰', '🦄', '🐙', '🐧', '🐢', '🦖', '🐝'];
const COLORS = ['#ffd23f', '#ff8fb1', '#7ee0d6', '#9ad7ff', '#c3a6ff', '#ffb37a', '#b5e48c', '#ffcad4'];
const STICKER_IDS = new Set(['hi', 'love', 'bravo', 'lol', 'cool', 'party', 'lion', 'sleep', 'wow', 'ok', 'bye', 'thanks']);
const ALLOWED_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'txt', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'mp3', 'wav', 'm4a', 'mp4', 'webm']);
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp']);

// كلمات وحشة تتغير لنجوم. تقدر تزود عليها من متغير BAD_WORDS مفصولة بفاصلة
const BAD_WORDS = ['غبي', 'غبية', 'حمار', 'اخرس', 'اسكت يا', 'stupid', 'idiot', 'dumb', 'shut up']
  .concat((process.env.BAD_WORDS || '').split(',').map(s => s.trim()).filter(Boolean));
const BAD_RE = BAD_WORDS.length
  ? new RegExp(BAD_WORDS.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi')
  : null;

const app = express();
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, file) => {
    // ملف sw.js لازم يتقري جديد كل مرة عشان التحديثات توصل للتطبيق
    if (file.endsWith('sw.js') || file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
  }
}));
app.get('/health', (req, res) => res.send('ok'));

const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: Math.ceil(MAX_FILE * 1.4) + 200000,
  pingInterval: 20000,
  pingTimeout: 30000
});

function iceServers() {
  const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  if (process.env.TURN_URL) {
    list.push({
      urls: process.env.TURN_URL.split(',').map(s => s.trim()),
      username: process.env.TURN_USERNAME || '',
      credential: process.env.TURN_CREDENTIAL || ''
    });
  }
  return list;
}

const online = new Map();  // socket.id -> user
const byName = new Map();  // lowercase name -> socket.id
const known = new Map();   // lowercase name -> اسم أي حد دخل قبل كده
const banned = new Set();
const lobby = [];
const pms = new Map();     // "a|b" -> { a, b, msgs }
const callLog = [];
const sessions = new Map(); // token -> lowercase name
const leaveTimers = new Map(); // lowercase name -> timer
const LEAVE_GRACE = 15000;  // لو رجع خلال 15 ثانية محدش يحس إنه خرج

const lc = s => String(s || '').toLowerCase();
const pmKey = (a, b) => [lc(a), lc(b)].sort().join('|');
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clean = t => (BAD_RE ? t.replace(BAD_RE, m => '🌸'.repeat(Math.min(m.length, 4))) : t);
const push = (arr, item) => { arr.push(item); if (arr.length > HISTORY) arr.splice(0, arr.length - HISTORY); };

function checkFile(file) {
  if (!file || typeof file !== 'object') return { error: 'الملف مش واضح' };
  const name = String(file.name || 'file').replace(/[\\/]/g, '_').slice(-80);
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (!ALLOWED_EXT.has(ext)) return { error: 'نوع الملف ده مش مسموح' };
  const data = String(file.data || '');
  if (!data.startsWith('data:')) return { error: 'الملف مش واضح' };
  const size = Math.floor((data.length - data.indexOf(',') - 1) * 0.75);
  if (size > MAX_FILE) return { error: `الملف كبير، الحد ${MAX_FILE_MB} ميجا` };
  const isImage = IMAGE_EXT.has(ext) && data.startsWith('data:image/');
  return { file: { name, data, size, isImage } };
}

function buildMsg(user, p) {
  p = p || {};
  const msg = { id: rid(), from: user.name, avatar: user.avatar, color: user.color, role: user.role, at: Date.now() };
  if (p.kind === 'sticker') {
    if (!STICKER_IDS.has(p.sticker)) return { error: 'الملصق مش موجود' };
    msg.kind = 'sticker'; msg.sticker = p.sticker;
  } else if (p.kind === 'file') {
    const r = checkFile(p.file);
    if (r.error) return r;
    msg.kind = 'file'; msg.file = r.file;
    const cap = String(p.text || '').trim().slice(0, 300);
    if (cap) msg.text = clean(cap);
  } else {
    const t = String(p.text || '').trim().slice(0, 500);
    if (!t) return { error: 'اكتب حاجة الأول' };
    msg.kind = 'text'; msg.text = clean(t);
  }
  return { msg };
}

// رسايل الدخول والخروج بتظهر للموجودين بس ومش بتتحفظ
function systemMsg(text) {
  io.to('lobby').emit('lobby:msg', { id: rid(), kind: 'system', text, at: Date.now() });
}

function announceLeave(user) {
  io.emit('user:leave', { name: user.name });
  systemMsg(`${user.avatar} ${user.name} خرج`);
}

io.on('connection', socket => {
  const me = () => socket.data.user;
  const isParent = () => me() && me().role === 'parent';

  socket.on('join', (d, cb) => {
    if (typeof cb !== 'function') return;
    if (me()) return cb({ ok: false, error: 'إنت داخل بالفعل' });
    d = d || {};
    const code = String(d.code || '').trim();
    let role;
    if (code === GROUP_CODE) role = 'kid';
    else if (code === PARENT_CODE) role = 'parent';
    else return cb({ ok: false, error: 'كود المجموعة غلط، اسأل بابا أو ماما' });

    const name = String(d.name || '').trim().replace(/\s+/g, ' ').slice(0, 20);
    if (name.length < 2) return cb({ ok: false, error: 'الاسم لازم يكون حرفين على الأقل' });
    if (!/^[\p{L}\p{N} _.-]+$/u.test(name)) return cb({ ok: false, error: 'الاسم يكون حروف وأرقام بس' });
    if (clean(name) !== name) return cb({ ok: false, error: 'اختار اسم أحلى من كده 🙂' });
    if (banned.has(lc(name))) return cb({ ok: false, error: 'الاسم ده ممنوع يدخل، كلم الأهل' });
    const ownsName = d.token && sessions.get(String(d.token)) === lc(name);
    if (byName.has(lc(name))) {
      if (!ownsName) return cb({ ok: false, error: 'الاسم ده حد تاني داخل بيه دلوقتي' });
      // نفس الشخص فتح من تاني (ريفرش أو النت رجع): نقفل القديم من غير ما نعلن خروج
      const old = io.sockets.sockets.get(byName.get(lc(name)));
      if (old) { old.data.replaced = true; old.emit('replaced'); old.disconnect(true); }
      byName.delete(lc(name));
    }
    const quiet = ownsName;
    if (leaveTimers.has(lc(name))) { clearTimeout(leaveTimers.get(lc(name))); leaveTimers.delete(lc(name)); }

    let age = null;
    if (role === 'kid') {
      age = parseInt(d.age, 10);
      if (!(age >= 5 && age <= 13)) return cb({ ok: false, error: 'اختار سنك' });
    }
    const city = clean(String(d.city || '').trim().slice(0, 30));
    const avatar = role === 'parent' ? '🦉' : (AVATARS.includes(d.avatar) ? d.avatar : AVATARS[0]);
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    const user = { name, age, city, avatar, color, role };

    const token = ownsName ? String(d.token) : rid() + rid();
    sessions.set(token, lc(name));
    socket.data.user = user;
    socket.data.token = token;
    online.set(socket.id, user);
    byName.set(lc(name), socket.id);
    known.set(lc(name), name);
    socket.join('lobby');
    if (role === 'parent') socket.join('parents');

    cb({
      ok: true, me: user, token, users: [...online.values()], lobby,
      iceServers: iceServers(), maxFileMb: MAX_FILE_MB
    });
    socket.broadcast.emit('user:join', user);
    if (!quiet) systemMsg(`${avatar} ${name} دخل الشات`);
  });

  socket.on('lobby:send', (p, cb) => {
    cb = typeof cb === 'function' ? cb : () => {};
    if (!me()) return cb({ ok: false, error: 'ادخل الأول' });
    const r = buildMsg(me(), p);
    if (r.error) return cb({ ok: false, error: r.error });
    push(lobby, r.msg);
    io.to('lobby').emit('lobby:msg', r.msg);
    cb({ ok: true });
  });

  socket.on('pm:send', (p, cb) => {
    cb = typeof cb === 'function' ? cb : () => {};
    if (!me()) return cb({ ok: false, error: 'ادخل الأول' });
    const to = known.get(lc(p && p.to));
    if (!to || lc(to) === lc(me().name)) return cb({ ok: false, error: 'الشخص ده مش موجود' });
    const r = buildMsg(me(), p);
    if (r.error) return cb({ ok: false, error: r.error });
    const key = pmKey(me().name, to);
    if (!pms.has(key)) pms.set(key, { a: me().name, b: to, msgs: [] });
    push(pms.get(key).msgs, r.msg);
    const sid = byName.get(lc(to));
    if (sid) io.to(sid).emit('pm:msg', { with: me().name, msg: r.msg });
    io.to('parents').emit('admin:pm', { key, a: pms.get(key).a, b: pms.get(key).b, msg: r.msg });
    cb({ ok: true, msg: r.msg });
  });

  socket.on('pm:history', (p, cb) => {
    if (typeof cb !== 'function' || !me()) return;
    const c = pms.get(pmKey(me().name, p && p.with));
    cb(c ? c.msgs : []);
  });

  socket.on('typing', p => {
    if (!me()) return;
    if (p && p.to) {
      const sid = byName.get(lc(p.to));
      if (sid) io.to(sid).emit('typing', { from: me().name, room: 'pm' });
    } else {
      socket.to('lobby').emit('typing', { from: me().name, room: 'lobby' });
    }
  });

  // أدوات الأهل
  socket.on('admin:conversations', (_, cb) => {
    if (typeof cb !== 'function' || !isParent()) return;
    cb({ convos: [...pms.entries()].map(([key, c]) => ({ key, ...c })), calls: callLog });
  });

  socket.on('admin:kick', p => {
    if (!isParent()) return;
    const name = known.get(lc(p && p.name));
    if (!name || lc(name) === lc(me().name)) return;
    banned.add(lc(name));
    const sid = byName.get(lc(name));
    const s = sid && io.sockets.sockets.get(sid);
    if (s) { s.emit('kicked'); setTimeout(() => s.disconnect(true), 300); }
    systemMsg(`🚪 الأهل طلعوا ${name} من الشات`);
  });

  socket.on('admin:unban', p => {
    if (!isParent()) return;
    banned.delete(lc(p && p.name));
  });

  socket.on('admin:delete', p => {
    if (!isParent()) return;
    const i = lobby.findIndex(m => m.id === (p && p.id));
    if (i >= 0) { lobby.splice(i, 1); io.emit('msg:deleted', { id: p.id }); }
  });

  // إشارات المكالمات (WebRTC): السيرفر بيوصل الكلام بين الاتنين بس
  const relay = ev => socket.on(ev, d => {
    if (!me() || !d) return;
    const sid = byName.get(lc(d.to));
    if (!sid || sid === socket.id) {
      if (ev === 'call:invite') socket.emit('call:unavailable', { callId: d.callId });
      return;
    }
    const out = { from: me().name, callId: String(d.callId || '').slice(0, 40) };
    if (ev === 'call:invite') {
      out.kind = d.kind === 'video' ? 'video' : 'audio';
      out.avatar = me().avatar;
      const entry = { from: me().name, to: known.get(lc(d.to)), kind: out.kind, at: Date.now() };
      push(callLog, entry);
      io.to('parents').emit('admin:call', entry);
    }
    if (ev === 'call:signal') out.data = d.data;
    io.to(sid).emit(ev, out);
  });
  ['call:invite', 'call:accept', 'call:reject', 'call:busy', 'call:signal', 'call:end'].forEach(relay);

  socket.on('logout', () => {
    if (!me()) return;
    sessions.delete(socket.data.token);
    socket.data.loggedOut = true;
    socket.disconnect(true);
  });

  socket.on('disconnect', () => {
    const u = me();
    if (!u) return;
    online.delete(socket.id);
    if (socket.data.replaced) return;
    if (byName.get(lc(u.name)) === socket.id) byName.delete(lc(u.name));
    if (banned.has(lc(u.name))) return io.emit('user:leave', { name: u.name });
    if (socket.data.loggedOut) return announceLeave(u);
    const k = lc(u.name);
    clearTimeout(leaveTimers.get(k));
    leaveTimers.set(k, setTimeout(() => {
      leaveTimers.delete(k);
      if (!byName.has(k)) announceLeave(u);
    }, LEAVE_GRACE));
  });
});

server.listen(PORT, () => {
  console.log(`دردشة الأصحاب شغالة على http://localhost:${PORT}`);
  if (!process.env.GROUP_CODE || !process.env.PARENT_CODE) {
    console.log('تنبيه: بتستخدم الأكواد الافتراضية، غيرها من GROUP_CODE و PARENT_CODE');
  }
});
