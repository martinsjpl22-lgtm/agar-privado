'use strict';
// Servidor HTTP + WebSocket (RFC 6455). Única dependência: "pg" (só usada com DATABASE_URL).
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { Room } = require('./engine');
const { openDb } = require('./db');
const { criarCiclo } = require('./ciclo');
const { createApi, isAdmin } = require('./accounts');
const { SKINS, POWER_IDS, parseOwned, packOwned } = require('./skins');
const PORT = +process.env.PORT || 3000, PUB = path.join(__dirname, 'public');
const TICK_HZ = 25, ENVIO_HZ = Math.max(5, Math.min(TICK_HZ, +process.env.ENVIO_HZ || TICK_HZ)); // simulação e envio
const ROOM_IDLE_MS = 30 * 60 * 1000; // sala sem ninguém durante 30 min desaparece
const MAX_ROOMS = 40, MAX_HUMANS = 60, GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_MSG = 16384, MAX_FRAGS = 32; // tamanho e nº de fragmentos de uma mensagem vinda do cliente
const MAX_PENDING = 1024 * 1024;       // respostas por ler: acima disto a ligação é cortada
const MIME = { '.woff2': 'font/woff2',  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const SKIN_IDS = SKINS.filter(s => s.rar === 'comum' || s.rar === 'rara').map(s => s.id); // skins dos bots: épicas e lendárias são só de jogadores

const rooms = new Map();
rooms.set('GERAL', new Room('GERAL', { isDefault: true, skins: SKIN_IDS, bots: process.env.DEFAULT_BOTS === undefined ? 23 : +process.env.DEFAULT_BOTS }));
const genCode = () => { let c; do { c = String((Math.random() * 10000) | 0).padStart(4, '0'); } while (rooms.has(c)); return c; }; // código de 4 dígitos

// ---------- contas e presença (quem está online) ----------
let db = null, api = null;
const presence = new Map(); // userId -> Set<Client>
const info = id => { const s = presence.get(id); if (!s || !s.size) return { online: false, room: '' }; let room = ''; for (const c of s) if (c.room) room = c.room.code; return { online: true, room }; };
const notify = ids => { for (const id of ids) { const s = presence.get(id); if (s) for (const c of s) c.send('{"t":"fchg"}', true); } };
async function presenceChanged(id) {
  if (!db) return;
  try { notify((await db.listFriendships(id)).filter(r => r.status === 'accepted').map(r => r.other)); } catch (e) { console.error('presence', e.message); }
}
const userChanged = (id, f) => {
  const s = presence.get(id); if (!s) return;
  if ('coins' in f) for (const c of s) c.send(JSON.stringify({ t: 'coins', coins: f.coins, won: f.won }), true);
  for (const c of s) { if (c.user) Object.assign(c.user, f); if (c.p && c.room) { c.p.skin = c.user.skin; c.room.bc({ t: 'pl', p: [c.p.id, c.p.name, c.p.hue, c.p.skin] }); } }
};
const ready = (async function init() {
  for (;;) {
    try {
      db = await openDb(); api = createApi(db, { info, notify, userChanged });
      console.log('Contas: ' + db.kind); return;
    } catch (e) { console.error('Base de dados indisponível (nova tentativa em 10 s):', e.message); await new Promise(r => setTimeout(r, 10000)); }
  }
})();

const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN' };
const server = http.createServer((req, res) => {
  let url = '';
  try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch (e) {} // endereço mal formado (ex.: "/%")
  if (!url || url.includes('\0')) { res.writeHead(400, { 'Content-Type': 'text/plain' }); return res.end('400'); }
  if (url === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (url.startsWith('/api/')) {
    if (!api) { res.writeHead(503, { 'Content-Type': 'application/json' }); return res.end('{"error":"Contas indisponíveis neste momento. Tenta daqui a pouco."}'); }
    const xf = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
    return api.handle(req, res, url, xf || req.socket.remoteAddress);
  }
  const file = path.normalize(path.join(PUB, url === '/' ? '/index.html' : url));
  if (!file.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404'); }
    res.writeHead(200, { ...SEC, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': file.endsWith('.woff2') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    res.end(data);
  });
});

function frame(str, op = 0x81) {
  const pl = Buffer.from(str), len = pl.length; let h;
  if (len < 126) { h = Buffer.alloc(2); h[1] = len; }
  else if (len < 65536) { h = Buffer.alloc(4); h[1] = 126; h.writeUInt16BE(len, 2); }
  else { h = Buffer.alloc(10); h[1] = 127; h.writeBigUInt64BE(BigInt(len), 2); }
  h[0] = op; return Buffer.concat([h, pl]);
}

class Client {
  constructor(sock) {
    this.sock = sock; this.buf = Buffer.alloc(0); this.frag = []; this.fragLen = 0; this.closed = false; this.alive = true;
    this.room = null; this.p = null; this.msgs = 0; this.user = null;
    sock.setNoDelay(true);
    sock.on('data', d => this.onData(d)); sock.on('close', () => this.close()); sock.on('error', () => this.close());
  }
  send(s, force) {
    if (this.closed || this.flooded()) return false;
    if (!force && this.sock.writableLength > 262144) return false; // cliente lento: salta o snapshot
    this.sock.write(frame(s)); return true;
  }
  flooded() { // o cliente não lê o que lhe mandamos: corta antes de a memória crescer
    if (this.sock.writableLength <= MAX_PENDING) return false;
    this.sock.destroy(); return true; // o resto da limpeza corre no evento 'close'
  }
  setUser(u) {
    if (this.user) { const s = presence.get(this.user.id); if (s) { s.delete(this); if (!s.size) presence.delete(this.user.id); } }
    this.user = u;
    if (u) { if (!presence.has(u.id)) presence.set(u.id, new Set()); presence.get(u.id).add(this); }
  }
  close() {
    if (this.closed) return; this.closed = true; clients.delete(this);
    if (this.room && this.p) this.room.removePlayer(this.p.id);
    const u = this.user; this.setUser(null); if (u) presenceChanged(u.id);
    this.sock.destroy();
  }
  onData(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    for (;;) {
      const b = this.buf; if (b.length < 2) return;
      const fin = b[0] & 0x80, op = b[0] & 0x0f, masked = b[1] & 0x80; let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
      if (len > MAX_MSG || !masked) return this.close();
      if (b.length < off + 4 + len) return;
      const mask = b.subarray(off, off + 4), pl = Buffer.allocUnsafe(len);
      for (let i = 0; i < len; i++) pl[i] = b[off + 4 + i] ^ mask[i & 3];
      this.buf = b.subarray(off + 4 + len);
      if (op === 8) { try { this.sock.write(frame('', 0x88)); } catch (e) {} return this.close(); }
      if (op === 9) { if (this.flooded()) return; this.sock.write(frame(pl, 0x8a)); continue; }
      if (op === 10) { this.alive = true; continue; }
      if (op === 1 || op === 0) {
        this.frag.push(pl); this.fragLen += pl.length;
        if (this.fragLen > MAX_MSG || this.frag.length > MAX_FRAGS) return this.close(); // mensagem que nunca mais acaba
        if (!fin) continue;
        const text = Buffer.concat(this.frag).toString(); this.frag = []; this.fragLen = 0;
        if (++this.msgs > 150) return this.close();
        let m; try { m = JSON.parse(text); } catch (e) { continue; }
        try { this.handle(m); } catch (e) { console.error('handle', e); }
      }
    }
  }
  err(m) { this.send(JSON.stringify({ t: 'err', m }), true); }
  pres() { if (this.user) presenceChanged(this.user.id); }
  handle(m) {
    const p = this.p, room = this.room, now = Date.now(), num = v => (Number.isFinite(+v) ? Math.max(-1e5, Math.min(1e5, +v)) : 0);
    switch (m.t) {
      case 'auth': {
        const id = api && api.verify(m.token);
        if (!id) return this.send('{"t":"autherr"}', true);
        db.findById(id).then(u => {
          if (!u || this.closed) return;
          this.setUser({ id: u.id, username: u.username, skin: u.skin, inv: parseOwned(u.owned).inv }); this.admin = isAdmin(u); this.send('{"t":"authok"}', true); this.pres();
          db.touch(u.id).catch(e => console.error('touch', e.message));
        }).catch(e => console.error('auth', e.message));
        break;
      }
      case 'logout': { const u = this.user; this.setUser(null); if (this.admin && p) room.setMinions(p, false); this.admin = false; if (u) presenceChanged(u.id); break; }
      case 'join': {
        if (p) return;
        let r;
        if (m.create) {
          if (rooms.size >= MAX_ROOMS) return this.err('Servidor cheio de salas. Tenta mais tarde.');
          r = new Room(genCode(), { bots: m.bots, skins: SKIN_IDS, pub: !!m.pub, level: m.level }); rooms.set(r.code, r);
        } else {
          r = rooms.get(String(m.room || 'GERAL').toUpperCase().trim().slice(0, 12));
          if (!r) return this.err('Essa sala não existe.');
        }
        if (r.humans() >= MAX_HUMANS) return this.err('Sala cheia.');
        this.room = r; this.p = r.addHuman((s, f) => this.send(s, f), m.name || (this.user && this.user.username), this.user ? this.user.skin : '');
        this.p.onEnd = st => { const u = this.user; if (u && db) db.addGame(u.id, st).then(coins => { if (st.coins && coins != null) userChanged(u.id, { coins, won: st.coins }); }).catch(e => console.error('stats', e.message)); };
        this.pres(); break;
      }
      case 'pw': {
        const id = String(m.id), inv = this.user && this.user.inv;
        if (p && room && inv && inv[id] > 0 && room.usePower(p, id, now)) {
          inv[id]--; const uid = this.user.id; this.send(JSON.stringify({ t: 'inv', inv }), true);
          db.findById(uid).then(u => { const o = parseOwned(u.owned), cur = Math.max(0, (o.inv[id] || 0) - 1); o.inv[id] = cur; return db.updateUser(uid, { owned: packOwned(o.items, o.inv) }); }).then(u => userChanged(uid, { inv: parseOwned(u.owned).inv })).catch(e => console.error('pw', e.message));
        }
        break;
      }
      case 'rooms': { // salas públicas (as privadas só se entra com o código)
        const list = [...rooms.values()].filter(r => r.pub && !r.isDefault).map(r => ({ c: r.code, n: r.humans(), b: r.botTarget, m: MAX_HUMANS })).sort((a, b) => b.n - a.n).slice(0, 30);
        this.send(JSON.stringify({ t: 'rooms', list }), true); break;
      }
      case 'm': if (p) { p.tx = num(m.x); p.ty = num(m.y); } break;
      case 'sp': if (p) room.split(p, now); break;
      case 'w': if (p) room.eject(p, now); break;
      case 'v': if (p) { p.w = Math.max(320, Math.min(4096, +m.w || 1920)); p.h = Math.max(240, Math.min(4096, +m.h || 1080)); } break;
      case 'respawn': if (p && !p.alive) { const { clean } = require('./engine'); const n = clean(m.name); if (n && n !== p.name) { p.name = n; room.bc({ t: 'pl', p: [p.id, p.name, p.hue, p.skin] }); } room.spawn(p, now); } break;
      case 'cfg': if (p && room.hostId === p.id && !room.isDefault) { if (m.bots !== undefined) room.setBots(m.bots); if (m.level) room.setLevel(String(m.level)); } break;
      case 'restart': if (p && room.hostId === p.id) room.restart(); break;
      case 'minions': if (p && this.admin) this.send(JSON.stringify({ t: 'minions', ...room.setMinions(p, m.on === undefined ? null : !!m.on, String(m.mode || '')) }), true); break;
      case 'leave': if (p) { room.removePlayer(p.id); this.p = null; this.room = null; this.pres(); } break;
    }
  }
}
const clients = new Set();

server.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  if ((req.url || '').split('?')[0] !== '/ws' || !key) return sock.destroy();
  const acc = crypto.createHash('sha1').update(key + GUID).digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n\r\n');
  clients.add(new Client(sock));
});

// Ciclo de jogo: passo fixo (TICK_HZ) e envio à parte (ENVIO_HZ). Salas sem jogadores humanos ficam em pausa.
const activas = () => [...rooms.values()].filter(r => r.humans() > 0);
const avancar = criarCiclo({
  passoMs: 1000 / TICK_HZ, envioMs: 1000 / ENVIO_HZ,
  aoPasso: () => { for (const r of activas()) try { r.step(1 / TICK_HZ); } catch (e) { console.error('tick', e); } },
  aoEnviar: () => { for (const r of activas()) try { r.snapshot(); } catch (e) { console.error('envio', e); } },
});
setInterval(() => avancar(performance.now()), 8);
setInterval(() => { for (const c of clients) c.msgs = 0; }, 1000);
setInterval(() => { // limpeza de salas vazias + keep-alive
  for (const [c, r] of rooms) if (!r.isDefault && r.humans() === 0 && Date.now() - r.emptySince > ROOM_IDLE_MS) rooms.delete(c);
  for (const c of clients) { if (!c.alive) { c.close(); continue; } c.alive = false; try { c.sock.write(frame('', 0x89)); } catch (e) {} }
}, 25000);

process.on('SIGTERM', () => { if (db && db.flush) db.flush(); process.exit(0); });
if (require.main === module) server.listen(PORT, '0.0.0.0', () => console.log('fish.io a correr na porta ' + PORT));
module.exports = { server, rooms, ready };
