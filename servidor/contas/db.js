// Camada de dados. Com DATABASE_URL usa PostgreSQL (ex.: Neon); sem ela usa um ficheiro JSON local.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as daily from './diaria.js';
// Saldo das contas novas. OLD_COINS é o saldo das contas criadas antes de existirem moedas (não mudar: protege quem já tem conta).
export const START_COINS = 300, OLD_COINS = 9999, MAX_COINS = 999999999;
// Estatísticas por conta. best_geral é o melhor só na Sala Geral (é o que conta para a classificação).
const STATS = ['games', 'deaths', 'play_secs', 'eaten', 'best', 'total_pts', 'last_seen', 'best_geral'];
const statsOf = r => Object.fromEntries(STATS.map(k => [k, Number(r[k]) || 0]));
export class DbError extends Error { constructor(code) { super(code); this.code = code; } }
const pair = (a, b) => (a < b ? [a, b] : [b, a]);
const lerJson = t => { try { return t ? JSON.parse(t) : null; } catch (e) { return null; } };
const clone = o => (o ? JSON.parse(JSON.stringify(o)) : null);

export class FileDb {
  constructor(file) {
    this.file = file; this.timer = null; this.d = { users: [], fr: [], next: 1 };
    try { this.d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {}
  }
  async init() {}
  // segredo do servidor: se ainda não existe, é criado com criar() e fica guardado
  async segredo(nome, criar) {
    const s = this.d.segredos || (this.d.segredos = {});
    if (!s[nome]) { s[nome] = criar(); this.flush(); }
    return s[nome];
  }
  // valores do servidor que não são de nenhuma conta ('' se nunca foi guardado)
  async ler(nome) { return (this.d.segredos || {})[nome] || ''; }
  async guardar(nome, valor) { (this.d.segredos || (this.d.segredos = {}))[nome] = valor; this.flush(); }
  save() {
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; this.flush(); }, 200); this.timer.unref();
  }
  flush() {
    try { const tmp = this.file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(this.d)); fs.renameSync(tmp, this.file); } catch (e) { console.error('db save:', e.message); }
  }
  async createUser({ email, username, pass, google = '' }) {
    if (google && this.d.users.some(u => u.google === google)) throw new DbError('google_taken');
    if (this.d.users.some(u => u.email === email)) throw new DbError('email_taken');
    const lc = username.toLowerCase(); if (this.d.users.some(u => u.lc === lc)) throw new DbError('name_taken');
    const u = { id: this.d.next++, email, username, lc, pass, google, skin: '', owned: [], coins: START_COINS, role: 'jogador', created: Date.now() };
    this.d.users.push(u); this.save(); return clone(u);
  }
  async findByEmail(e) { return clone(this.d.users.find(u => u.email === e)); }
  async findByGoogle(g) { return (g && clone(this.d.users.find(u => u.google === g))) || null; }
  async findByName(n) { const l = String(n).toLowerCase(); return clone(this.d.users.find(u => u.lc === l)); }
  async findById(id) { const u = clone(this.d.users.find(u => u.id === id)); if (u && u.coins == null) u.coins = OLD_COINS; return u; }
  async findByIds(ids) { const s = new Set(ids); return this.d.users.filter(u => s.has(u.id)).map(clone); }
  async updateUser(id, f) {
    const u = this.d.users.find(x => x.id === id); if (!u) return null;
    if ('username' in f) { const lc = f.username.toLowerCase(); if (this.d.users.some(x => x.id !== id && x.lc === lc)) throw new DbError('name_taken'); u.username = f.username; u.lc = lc; }
    if ('skin' in f) u.skin = f.skin; if ('owned' in f) u.owned = f.owned.slice(); if ('role' in f) u.role = f.role; if ('google' in f) u.google = f.google;
    if ('minions' in f) u.minions = f.minions;
    if ('licenca' in f) u.licenca = f.licenca;
    if ('mod' in f) u.mod = !!f.mod;
    if ('semMod' in f) u.semMod = !!f.semMod;
    if ('oculto' in f) u.oculto = !!f.oculto;
    this.save(); return clone(u);
  }
  async deleteUser(id) { this.d.users = this.d.users.filter(u => u.id !== id); this.d.fr = this.d.fr.filter(r => r.a !== id && r.b !== id); this.flush(); }
  // Recompensa diária: devolve { user, amount } ou null se hoje já foi recebida.
  async claimDaily(id, today) {
    const u = this.d.users.find(x => x.id === id); if (!u || (u.dailyDay || 0) >= today) return null;
    const n = daily.next(u.dailyDay || 0, u.dailyStreak || 0, today);
    u.dailyDay = today; u.dailyStreak = n.streak; u.coins = Math.min(MAX_COINS, (u.coins ?? OLD_COINS) + n.amount); this.save(); return { user: clone(u), amount: n.amount };
  }
  // Compra atómica: desconta o preço e grava o inventário só se houver moedas suficientes (senão devolve null).
  async buy(id, price, owned) {
    const u = this.d.users.find(x => x.id === id); if (!u) return null;
    const c = u.coins ?? OLD_COINS; if (c < price) return null;
    u.coins = c - price; u.owned = owned.slice(); this.save(); return clone(u);
  }
  async addGame(id, st) {
    const u = this.d.users.find(x => x.id === id); if (!u) return;
    const s = u.stats || (u.stats = statsOf({}));
    s.games++; s.deaths += st.died ? 1 : 0; s.play_secs += st.secs; s.eaten += st.eaten; s.best = Math.max(s.best, st.peak); s.total_pts += st.peak; s.last_seen = Date.now();
    if (st.geral) s.best_geral = Math.max(s.best_geral || 0, st.peak);
    u.coins = Math.min(MAX_COINS, (u.coins ?? OLD_COINS) + (st.coins || 0)); this.save(); return u.coins;
  }
  // missões: f recebe o estado guardado e devolve { estado, moedas? } para gravar, ou null para não mudar nada
  async missoes(id, f) {
    const u = this.d.users.find(x => x.id === id); if (!u) return null;
    const r = f(clone(u.missions) || null); if (!r) return null;
    u.missions = r.estado; if (r.moedas) u.coins = Math.min(MAX_COINS, (u.coins ?? OLD_COINS) + r.moedas);
    this.save(); return clone(u);
  }
  async top(n) {
    return this.d.users.filter(u => u.stats && u.stats.best_geral > 0).sort((a, b) => b.stats.best_geral - a.stats.best_geral || a.id - b.id).slice(0, n)
      .map(u => ({ nome: u.username, melhor: u.stats.best_geral, skin: u.skin }));
  }
  async touch(id) { const u = this.d.users.find(x => x.id === id); if (u) { (u.stats || (u.stats = statsOf({}))).last_seen = Date.now(); this.save(); } }
  async listUsers() { return this.d.users.map(u => ({ id: u.id, username: u.username })); }
  async getStats(id) { const u = this.d.users.find(x => x.id === id); return u ? statsOf(u.stats || {}) : null; }
  async addCoins(id, delta) {
    const u = this.d.users.find(x => x.id === id); if (!u) return null;
    u.coins = Math.min(MAX_COINS, Math.max(0, (u.coins ?? OLD_COINS) + delta)); this.save(); return clone(u);
  }
  async listFriendships(id) { return this.d.fr.filter(r => r.a === id || r.b === id).map(r => ({ other: r.a === id ? r.b : r.a, requester: r.requester, status: r.status })); }
  async getFriendship(x, y) { const [a, b] = pair(x, y); const r = this.d.fr.find(r => r.a === a && r.b === b); return r ? { requester: r.requester, status: r.status } : null; }
  async createFriendship(x, y, requester) {
    const [a, b] = pair(x, y); if (this.d.fr.some(r => r.a === a && r.b === b)) throw new DbError('exists');
    this.d.fr.push({ a, b, requester, status: 'pending' }); this.save();
  }
  async acceptFriendship(x, y) { const [a, b] = pair(x, y); const r = this.d.fr.find(r => r.a === a && r.b === b); if (r) { r.status = 'accepted'; this.save(); } }
  async deleteFriendship(x, y) { const [a, b] = pair(x, y); this.d.fr = this.d.fr.filter(r => !(r.a === a && r.b === b)); this.save(); }
}

export class PgDb {
  constructor(pool) { this.pool = pool; }
  async init() {
    await this.pool.query(`CREATE TABLE IF NOT EXISTS users(
      id SERIAL PRIMARY KEY, email TEXT NOT NULL, username TEXT NOT NULL, lc TEXT NOT NULL,
      pass TEXT NOT NULL, skin TEXT NOT NULL DEFAULT '', owned TEXT NOT NULL DEFAULT '', created BIGINT NOT NULL,
      CONSTRAINT users_email_key UNIQUE(email), CONSTRAINT users_lc_key UNIQUE(lc))`);
    await this.pool.query(`CREATE TABLE IF NOT EXISTS friendships(
      a INT NOT NULL, b INT NOT NULL, requester INT NOT NULL, status TEXT NOT NULL, PRIMARY KEY(a,b))`);
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS coins INT NOT NULL DEFAULT ${OLD_COINS}`);
    await this.pool.query('ALTER TABLE users ' + STATS.map(k => `ADD COLUMN IF NOT EXISTS ${k} BIGINT NOT NULL DEFAULT 0`).join(', '));
    await this.pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_day INT NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS daily_streak INT NOT NULL DEFAULT 0');
    await this.pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'jogador'");
    await this.pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS missions TEXT NOT NULL DEFAULT ''");
    await this.pool.query('CREATE INDEX IF NOT EXISTS friendships_b ON friendships(b)');
    await this.pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS google TEXT NOT NULL DEFAULT ''"); // conta Google ligada
    await this.pool.query("CREATE UNIQUE INDEX IF NOT EXISTS users_google ON users(google) WHERE google <> ''");
    await this.pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS minions TEXT NOT NULL DEFAULT ''"); // bots: ligam-se sozinhos ao entrar numa sala
    await this.pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS licenca TEXT NOT NULL DEFAULT ''"); // key dos bots e a última resposta sobre ela (licencas.js)
    await this.pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS mod BOOLEAN NOT NULL DEFAULT false'); // um administrador deu a esta conta o menu dos bots
    await this.pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS sem_mod BOOLEAN NOT NULL DEFAULT false'); // administrador que desligou o seu Mod
    await this.pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS oculto BOOLEAN NOT NULL DEFAULT false'); // não mostra aos amigos quando está online
    await this.pool.query('CREATE TABLE IF NOT EXISTS segredos(nome TEXT PRIMARY KEY, valor TEXT NOT NULL)');
  }
  // o primeiro a gravar ganha; todos os servidores ficam com o mesmo valor
  async segredo(nome, criar) {
    await this.pool.query('INSERT INTO segredos(nome,valor) VALUES($1,$2) ON CONFLICT (nome) DO NOTHING', [nome, criar()]);
    return (await this.pool.query('SELECT valor FROM segredos WHERE nome=$1', [nome])).rows[0].valor;
  }
  async ler(nome) { const r = await this.pool.query('SELECT valor FROM segredos WHERE nome=$1', [nome]); return r.rows.length ? r.rows[0].valor : ''; }
  async guardar(nome, valor) { await this.pool.query('INSERT INTO segredos(nome,valor) VALUES($1,$2) ON CONFLICT (nome) DO UPDATE SET valor=$2', [nome, valor]); }
  row(r) { return r ? { id: r.id, email: r.email, username: r.username, pass: r.pass, skin: r.skin, owned: r.owned ? r.owned.split(',').filter(Boolean) : [], coins: r.coins ?? OLD_COINS, role: r.role || 'jogador', created: Number(r.created) || 0, dailyDay: r.daily_day || 0, dailyStreak: r.daily_streak || 0, missions: lerJson(r.missions), google: r.google || '', minions: lerJson(r.minions), licenca: lerJson(r.licenca), mod: !!r.mod, semMod: !!r.sem_mod, oculto: !!r.oculto, total_pts: Number(r.total_pts) || 0 } : null; }
  async createUser({ email, username, pass, google = '' }) {
    try {
      const r = await this.pool.query('INSERT INTO users(email,username,lc,pass,created,coins,google) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *', [email, username, username.toLowerCase(), pass, Date.now(), START_COINS, google]);
      return this.row(r.rows[0]);
    } catch (e) {
      if (e.code === '23505') {
        if (/users_google|\(google\)/.test(e.constraint || e.detail || e.message)) throw new DbError('google_taken');
        const k = /Key \((\w+)\)/.exec(String(e.detail || e.message)); // "Key (email)=(...) already exists"
        const col = e.constraint ? (/email/.test(e.constraint) ? 'email' : 'lc') : (k && k[1]);
        throw new DbError(col === 'email' ? 'email_taken' : 'name_taken');
      }
      throw e;
    }
  }
  async one(sql, p) { return this.row((await this.pool.query(sql, p)).rows[0]); }
  findByEmail(e) { return this.one('SELECT * FROM users WHERE email=$1', [e]); }
  async findByGoogle(g) { return g ? this.one('SELECT * FROM users WHERE google=$1', [g]) : null; }
  findByName(n) { return this.one('SELECT * FROM users WHERE lc=$1', [String(n).toLowerCase()]); }
  findById(id) { return this.one('SELECT * FROM users WHERE id=$1', [id]); }
  async findByIds(ids) {
    if (!ids.length) return [];
    const r = await this.pool.query('SELECT * FROM users WHERE id IN (' + ids.map((_, i) => '$' + (i + 1)).join(',') + ')', ids);
    return r.rows.map(x => this.row(x));
  }
  async updateUser(id, f) {
    if ('username' in f) {
      try { await this.pool.query('UPDATE users SET username=$1, lc=$2 WHERE id=$3', [f.username, f.username.toLowerCase(), id]); }
      catch (e) { if (e.code === '23505') throw new DbError('name_taken'); throw e; }
    }
    if ('skin' in f) await this.pool.query('UPDATE users SET skin=$1 WHERE id=$2', [f.skin, id]);
    if ('owned' in f) await this.pool.query('UPDATE users SET owned=$1 WHERE id=$2', [f.owned.join(','), id]);
    if ('role' in f) await this.pool.query('UPDATE users SET role=$1 WHERE id=$2', [f.role, id]);
    if ('google' in f) await this.pool.query('UPDATE users SET google=$1 WHERE id=$2', [f.google, id]);
    if ('minions' in f) await this.pool.query('UPDATE users SET minions=$1 WHERE id=$2', [JSON.stringify(f.minions), id]);
    if ('oculto' in f) await this.pool.query('UPDATE users SET oculto=$1 WHERE id=$2', [!!f.oculto, id]);
    if ('mod' in f) await this.pool.query('UPDATE users SET mod=$1 WHERE id=$2', [!!f.mod, id]);
    if ('semMod' in f) await this.pool.query('UPDATE users SET sem_mod=$1 WHERE id=$2', [!!f.semMod, id]);
    if ('licenca' in f) await this.pool.query('UPDATE users SET licenca=$1 WHERE id=$2', [JSON.stringify(f.licenca), id]);
    return this.findById(id);
  }
  async deleteUser(id) { await this.pool.query('DELETE FROM friendships WHERE a=$1 OR b=$1', [id]); await this.pool.query('DELETE FROM users WHERE id=$1', [id]); }
  async claimDaily(id, today) {
    const u = await this.findById(id); if (!u || u.dailyDay >= today) return null;
    const n = daily.next(u.dailyDay, u.dailyStreak, today);
    // 'daily_day=$5' garante que dois pedidos ao mesmo tempo só pagam uma vez
    const r = await this.one('UPDATE users SET coins=LEAST($6::int, coins+$1::int), daily_day=$2, daily_streak=$3 WHERE id=$4 AND daily_day=$5 RETURNING *', [n.amount, today, n.streak, id, u.dailyDay, MAX_COINS]);
    return r && { user: r, amount: n.amount };
  }
  async buy(id, price, owned) {
    return this.one('UPDATE users SET coins=coins-$1, owned=$2 WHERE id=$3 AND coins>=$1 RETURNING *', [price, owned.join(','), id]);
  }
  async addGame(id, st) {
    const r = await this.pool.query('UPDATE users SET games=games+1, deaths=deaths+$2, play_secs=play_secs+$3, eaten=eaten+$4, best=GREATEST(best,$5), total_pts=total_pts+$5, last_seen=$6, coins=LEAST($8::int, coins+$7::int), best_geral=GREATEST(best_geral,$9) WHERE id=$1 RETURNING coins',
      [id, st.died ? 1 : 0, st.secs, st.eaten, st.peak, Date.now(), st.coins || 0, MAX_COINS, st.geral ? st.peak : 0]);
    return r.rows[0] ? r.rows[0].coins : null;
  }
  async missoes(id, f) {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const antes = (await this.pool.query('SELECT missions FROM users WHERE id=$1', [id])).rows[0]; if (!antes) return null;
      const r = f(lerJson(antes.missions)); if (!r) return null;
      // 'missions=$5' garante que o mesmo prémio não é pago duas vezes por dois pedidos ao mesmo tempo
      const u = await this.one('UPDATE users SET missions=$1, coins=LEAST($3::int, coins+$2::int) WHERE id=$4 AND missions=$5 RETURNING *', [JSON.stringify(r.estado), r.moedas || 0, MAX_COINS, id, antes.missions]);
      if (u) return u;
    }
    return null;
  }
  async top(n) {
    const r = await this.pool.query('SELECT username, skin, best_geral FROM users WHERE best_geral > 0 ORDER BY best_geral DESC, id LIMIT $1', [n]);
    return r.rows.map(x => ({ nome: x.username, melhor: Number(x.best_geral), skin: x.skin }));
  }
  async touch(id) { await this.pool.query('UPDATE users SET last_seen=$2 WHERE id=$1', [id, Date.now()]); }
  async listUsers() { return (await this.pool.query('SELECT id, username FROM users')).rows; }
  async getStats(id) { const r = (await this.pool.query('SELECT ' + STATS.join(',') + ' FROM users WHERE id=$1', [id])).rows[0]; return r ? statsOf(r) : null; }
  addCoins(id, delta) { return this.one('UPDATE users SET coins=LEAST($2::int, GREATEST(0, coins+$1::int)) WHERE id=$3 RETURNING *', [delta, MAX_COINS, id]); }
  async listFriendships(id) {
    const r = await this.pool.query('SELECT * FROM friendships WHERE a=$1 OR b=$1', [id]);
    return r.rows.map(x => ({ other: x.a === id ? x.b : x.a, requester: x.requester, status: x.status }));
  }
  async getFriendship(x, y) {
    const [a, b] = pair(x, y); const r = (await this.pool.query('SELECT * FROM friendships WHERE a=$1 AND b=$2', [a, b])).rows[0];
    return r ? { requester: r.requester, status: r.status } : null;
  }
  async createFriendship(x, y, requester) {
    const [a, b] = pair(x, y);
    try { await this.pool.query("INSERT INTO friendships(a,b,requester,status) VALUES($1,$2,$3,'pending')", [a, b, requester]); }
    catch (e) { if (e.code === '23505') throw new DbError('exists'); throw e; }
  }
  async acceptFriendship(x, y) { const [a, b] = pair(x, y); await this.pool.query("UPDATE friendships SET status='accepted' WHERE a=$1 AND b=$2", [a, b]); }
  async deleteFriendship(x, y) { const [a, b] = pair(x, y); await this.pool.query('DELETE FROM friendships WHERE a=$1 AND b=$2', [a, b]); }
}

export async function openDb({ databaseUrl, dataFile } = {}) {
  let db, kind;
  if (databaseUrl) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: databaseUrl, max: 5, idleTimeoutMillis: 20000, connectionTimeoutMillis: 15000 });
    pool.on('error', e => console.error('pg pool:', e.message)); // ligações inativas fechadas pelo Neon não podem derrubar o servidor
    db = new PgDb(pool); kind = 'PostgreSQL';
  } else { db = new FileDb(dataFile || fileURLToPath(new URL('../../data.json', import.meta.url))); kind = 'ficheiro local (os dados perdem-se no Render gratuito!)'; }
  await db.init(); db.kind = kind; return db;
}
