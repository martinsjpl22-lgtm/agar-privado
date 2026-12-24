'use strict';
// API HTTP de contas, skins e amigos. Sessões = token assinado (HMAC), sem estado no servidor.
const crypto = require('crypto');
const { SKINS, POWERS, POWER_IDS, skinById, byId, parseOwned, packOwned } = require('./skins');

const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET) console.warn('AVISO: SESSION_SECRET não definido; as sessões terminam sempre que o servidor reinicia.');
const EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
// Administradores: hash SHA-256 do email (minúsculas), para o email não ficar no código. ADMIN_EMAILS (opcional) acrescenta mais, separados por vírgulas.
const ADMIN_HASHES = new Set(['0dfcae5f57d731dd4f93bcf9afd986f32e35fd35b5b9313a519a837b19e82620',
  ...String(process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean).map(e => crypto.createHash('sha256').update(e).digest('hex'))]);
const isAdmin = u => !!u && ADMIN_HASHES.has(crypto.createHash('sha256').update(String(u.email).toLowerCase()).digest('hex'));
const FREE = SKINS.filter(s => s.price === 0).map(s => s.id);

const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 32, (e, k) => (e ? rej(e) : res(k))));
async function hashPw(pw) { const salt = crypto.randomBytes(16); const k = await scrypt(pw, salt); return 's1$' + salt.toString('base64') + '$' + k.toString('base64'); }
async function checkPw(pw, stored) {
  const [v, s, h] = String(stored).split('$'); if (v !== 's1' || !s || !h) return false;
  const k = await scrypt(pw, Buffer.from(s, 'base64')), hb = Buffer.from(h, 'base64');
  return hb.length === k.length && crypto.timingSafeEqual(hb, k);
}
let dummy = null;
const hmac = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
const sign = id => { const b = id + '.' + (Date.now() + 30 * 864e5); return b + '.' + hmac(b); };
function verify(h) {
  const p = String(h || '').replace(/^Bearer /, '').split('.'); if (p.length !== 3) return 0;
  const id = +p[0], exp = +p[1]; if (!(id > 0) || !(exp > Date.now())) return 0;
  const a = Buffer.from(hmac(p[0] + '.' + p[1])), b = Buffer.from(p[2]);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? id : 0;
}
const hits = new Map();
function limited(key, max, win) {
  const n = Date.now(); let h = hits.get(key); if (!h || n > h.t) { h = { n: 0, t: n + win }; hits.set(key, h); } return ++h.n > max;
}
setInterval(() => { const n = Date.now(); for (const [k, h] of hits) if (n > h.t) hits.delete(k); }, 60000).unref();

function readBody(req) {
  return new Promise((res, rej) => {
    let b = '', n = 0, big = false;
    req.on('data', c => { n += c.length; if (n > 4096) big = true; else b += c; });
    req.on('end', () => { if (big) return rej(new Error('big')); try { res(b ? JSON.parse(b) : {}); } catch (e) { rej(e); } });
    req.on('error', rej);
  });
}
const owned = u => [...new Set([...FREE, ...parseOwned(u.owned).items])];
const invOf = u => parseOwned(u.owned).inv;
const daily = require('./daily');
const pub = u => ({ id: u.id, username: u.username, email: u.email, skin: u.skin, owned: owned(u), inv: invOf(u), coins: u.coins ?? 9999, daily: daily.status(u), ...(isAdmin(u) ? { admin: true } : {}) });

function createApi(db, hooks) {
  async function listFriends(me) {
    const rows = await db.listFriendships(me.id);
    const users = await db.findByIds(rows.map(r => r.other)); const m = new Map(users.map(u => [u.id, u]));
    const out = { friends: [], incoming: [], outgoing: [] };
    for (const r of rows) {
      const u = m.get(r.other); if (!u) continue;
      if (r.status === 'accepted') { const i = hooks.info(u.id); out.friends.push({ username: u.username, skin: u.skin, online: i.online, room: i.room }); }
      else if (r.requester === me.id) out.outgoing.push({ username: u.username });
      else out.incoming.push({ username: u.username, skin: u.skin });
    }
    out.friends.sort((a, b) => (b.online - a.online) || a.username.localeCompare(b.username));
    return out;
  }
  async function handle(req, res, url, ip) {
    const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
    const fail = (code, msg) => send(code, { error: msg });
    try {
      const route = req.method + ' ' + url;
      if (route === 'GET /api/skins') return send(200, { skins: SKINS, powers: POWERS });
      let body = {};
      if (req.method === 'POST') { try { body = await readBody(req); } catch (e) { return fail(400, 'Pedido inválido.'); } }

      if (route === 'POST /api/register') {
        if (limited('reg:' + ip, 8, 600000)) return fail(429, 'Demasiadas tentativas. Espera uns minutos.');
        const email = String(body.email || '').trim().toLowerCase(), username = String(body.username || '').trim(), pw = String(body.password || '');
        if (email.length > 254 || !EMAIL.test(email)) return fail(400, 'Email inválido.');
        if (!/^[A-Za-z0-9_]{3,15}$/.test(username)) return fail(400, 'Nome de utilizador: 3 a 15 letras, números ou _.');
        if (pw.length < 8 || pw.length > 128) return fail(400, 'A senha deve ter entre 8 e 128 caracteres.');
        try { const u = await db.createUser({ email, username, pass: await hashPw(pw) }); return send(200, { token: sign(u.id), user: pub(u) }); }
        catch (e) {
          if (e.code === 'email_taken') return fail(409, 'Esse email já está registado.');
          if (e.code === 'name_taken') return fail(409, 'Esse nome de utilizador já existe.');
          throw e;
        }
      }
      if (route === 'POST /api/login') {
        const login = String(body.login || '').trim(), pw = String(body.password || '');
        if (limited('log:' + ip, 20, 300000) || limited('acc:' + login.toLowerCase(), 10, 600000)) return fail(429, 'Demasiadas tentativas. Espera uns minutos.');
        const u = login.includes('@') ? await db.findByEmail(login.toLowerCase()) : (login ? await db.findByName(login) : null);
        if (!u) { dummy = dummy || await hashPw('x'); await checkPw(pw, dummy); return fail(401, 'Email ou senha incorretos.'); }
        if (!(await checkPw(pw, u.pass))) return fail(401, 'Email ou senha incorretos.');
        return send(200, { token: sign(u.id), user: pub(u) });
      }

      const uid = verify(req.headers.authorization); const me = uid ? await db.findById(uid) : null;
      if (!me) return fail(401, 'Sessão inválida. Entra outra vez.');
      if (route === 'GET /api/me') return send(200, { user: pub(me) });
      if (route === 'POST /api/daily') {
        const r = await db.claimDaily(me.id, daily.dayOf()); if (!r) return fail(409, 'Já recebeste a recompensa de hoje.');
        hooks.userChanged(me.id, { coins: r.user.coins }); return send(200, { user: pub(r.user), amount: r.amount });
      }

      if (route === 'POST /api/username') {
        if (limited('nm:' + me.id, 10, 600000)) return fail(429, 'Demasiadas tentativas. Espera uns minutos.');
        const username = String(body.username || '').trim();
        if (!/^[A-Za-z0-9_]{3,15}$/.test(username)) return fail(400, 'Nome de utilizador: 3 a 15 letras, números ou _.');
        if (username === me.username) return send(200, { user: pub(me) });
        try { const u = await db.updateUser(me.id, { username }); hooks.userChanged(me.id, { username }); return send(200, { user: pub(u) }); }
        catch (e) { if (e.code === 'name_taken') return fail(409, 'Esse nome de utilizador já existe.'); throw e; }
      }
      if (route === 'POST /api/skin/buy' || route === 'POST /api/skin/equip') {
        const id = String(body.id || '');
        if (route.endsWith('equip') && id === '') { const u = await db.updateUser(me.id, { skin: '' }); hooks.userChanged(me.id, { skin: '' }); return send(200, { user: pub(u) }); }
        if (!byId.has(id)) return fail(404, 'Item desconhecido.');
        const have = owned(me);
        if (route.endsWith('equip') && POWER_IDS.has(id)) return fail(400, 'Os poderes usam-se durante o jogo (teclas 1-4), não se equipam.');
        if (route.endsWith('buy')) {
          const keep = have.filter(x => !FREE.includes(x)), inv = invOf(me);
          if (POWER_IDS.has(id)) { // poderes compram-se por unidade
            if ((inv[id] || 0) >= 99) return fail(400, 'Já tens o máximo (99) deste poder.');
            inv[id] = (inv[id] || 0) + 1;
          } else { if (have.includes(id)) return send(200, { user: pub(me) }); keep.push(id); }
          const price = byId.get(id).price;
          const u = await db.buy(me.id, price, packOwned(keep, inv)); // desconta as moedas (atómico)
          if (!u) return fail(400, 'Moedas insuficientes.');
          hooks.userChanged(me.id, { inv: invOf(u) });
          return send(200, { user: pub(u) });
        }
        if (!have.includes(id)) return fail(403, 'Ainda não tens esta skin.');
        const u = await db.updateUser(me.id, { skin: id }); hooks.userChanged(me.id, { skin: id });
        return send(200, { user: pub(u) });
      }

      if (route === 'GET /api/admin/users') {
        if (!isAdmin(me)) return fail(403, 'Só para administradores.');
        return send(200, { users: (await db.listUsers()).map(u => u.username).sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' })) });
      }
      if (route.startsWith('POST /api/admin/')) {
        if (!isAdmin(me)) return fail(403, 'Só para administradores.');
        const t = await db.findByName(String(body.username || '').trim());
        if (!t) return fail(404, 'Jogador não encontrado (só contas registadas têm moedas).');
        const info = u => ({ username: u.username, coins: u.coins ?? 9999 });
        if (route === 'POST /api/admin/lookup') return send(200, { player: info(t) });
        if (route === 'POST /api/admin/stats') {
          const s = await db.getStats(t.id), on = hooks.info(t.id), fr = await db.listFriendships(t.id);
          return send(200, { player: info(t), stats: { ...s, created: t.created || 0, online: on.online, room: on.room,
            skins: owned(t).length, powers: invOf(t), friends: fr.filter(r => r.status === 'accepted').length } });
        }
        if (route === 'POST /api/admin/coins') {
          const amount = Number(body.amount);
          if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 10000000) return fail(400, 'Quantidade inválida (número inteiro entre -10 000 000 e 10 000 000, diferente de 0).');
          const u = await db.addCoins(t.id, amount);
          hooks.userChanged(t.id, { coins: u.coins }); console.log('admin', me.id, 'moedas', amount, '->', t.id);
          return send(200, { player: info(u) });
        }
        return fail(404, 'Não encontrado.');
      }
      if (route === 'GET /api/friends') return send(200, await listFriends(me));
      if (route.startsWith('POST /api/friends/')) {
        if (limited('fr:' + me.id, 40, 60000)) return fail(429, 'Calma! Demasiados pedidos.');
        const t = await db.findByName(String(body.username || '').trim());
        const action = route.slice('POST /api/friends/'.length);
        if (!t) return fail(404, 'Utilizador não encontrado.');
        if (t.id === me.id) return fail(400, 'Não podes adicionar-te a ti próprio.');
        const f = await db.getFriendship(me.id, t.id); let status = 'ok';
        if (action === 'add') {
          if (f && f.status === 'accepted') return fail(409, 'Já são amigos.');
          if (f && f.requester === me.id) return fail(409, 'Pedido já enviado.');
          if (f) { await db.acceptFriendship(me.id, t.id); status = 'accepted'; }
          else { await db.createFriendship(me.id, t.id, me.id); status = 'sent'; }
        } else if (action === 'accept') {
          if (!f || f.status !== 'pending' || f.requester !== t.id) return fail(404, 'Não há pedido deste utilizador.');
          await db.acceptFriendship(me.id, t.id); status = 'accepted';
        } else if (action === 'remove') { if (f) await db.deleteFriendship(me.id, t.id); status = 'removed'; }
        else return fail(404, 'Não encontrado.');
        hooks.notify([me.id, t.id]); return send(200, { status });
      }
      return fail(404, 'Não encontrado.');
    } catch (e) { console.error('api', e); return fail(500, 'Erro interno. Tenta outra vez.'); }
  }
  return { handle, verify };
}
module.exports = { createApi, verify, sign, isAdmin };
