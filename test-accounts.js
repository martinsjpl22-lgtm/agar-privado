'use strict';
// Testes de contas, skins, amigos e presença: node test-accounts.js
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const tmp = path.join(os.tmpdir(), 'agar-test-' + process.pid + '.json');
process.env.DATA_FILE = tmp; process.env.SESSION_SECRET = 'teste-secreto'; process.env.ADMIN_EMAILS = 'chefe@ex.pt'; delete process.env.DATABASE_URL;
const { FileDb, PgDb } = require('./db');
let n = 0; const ok = m => { n++; console.log('  ✔', m); };

async function dbContract(name, db) {
  console.log('Base de dados (' + name + '):');
  await db.init();
  const a = await db.createUser({ email: 'a@x.pt', username: 'Ana', pass: 'h' });
  const b = await db.createUser({ email: 'b@x.pt', username: 'Rui', pass: 'h' });
  assert(a.id !== b.id && Array.isArray(a.owned)); ok('criar utilizadores');
  await assert.rejects(db.createUser({ email: 'a@x.pt', username: 'Outro', pass: 'h' }), e => e.code === 'email_taken'); ok('email duplicado rejeitado');
  await assert.rejects(db.createUser({ email: 'c@x.pt', username: 'ANA', pass: 'h' }), e => e.code === 'name_taken'); ok('nome duplicado (sem distinguir maiúsculas) rejeitado');
  assert.strictEqual((await db.findByName('rui')).id, b.id); assert.strictEqual((await db.findByEmail('a@x.pt')).id, a.id); assert.strictEqual((await db.findByIds([a.id, b.id])).length, 2); ok('pesquisas');
  const u = await db.updateUser(a.id, { skin: 'solar', owned: ['solar', 'orca'] }); assert.strictEqual(u.skin, 'solar'); assert.deepStrictEqual((await db.findById(a.id)).owned, ['solar', 'orca']); ok('atualizar skin e skins compradas');
  await db.createFriendship(a.id, b.id, a.id); await assert.rejects(db.createFriendship(b.id, a.id, b.id), e => e.code === 'exists');
  assert.deepStrictEqual(await db.getFriendship(b.id, a.id), { requester: a.id, status: 'pending' });
  await db.acceptFriendship(b.id, a.id); assert.strictEqual((await db.listFriendships(a.id))[0].status, 'accepted'); assert.strictEqual((await db.listFriendships(b.id))[0].other, a.id); ok('pedido de amizade → aceitar');
  await db.deleteFriendship(a.id, b.id); assert.strictEqual((await db.listFriendships(a.id)).length, 0); ok('remover amizade');
  { const c0 = (await db.findById(b.id)).coins, got = []; const T = 20000;
    for (const day of [T, T + 1, T + 2, T + 3, T + 4, T + 5, T + 6, T + 7, T + 9]) got.push((await db.claimDaily(b.id, day)).amount);
    assert.deepStrictEqual(got, [10, 15, 20, 25, 30, 40, 75, 10, 10]); assert(!(await db.claimDaily(b.id, T + 9)));
    const two = await Promise.all([db.claimDaily(b.id, T + 10), db.claimDaily(b.id, T + 10)]); assert.strictEqual(two.filter(Boolean).length, 1);
    assert.strictEqual((await db.findById(b.id)).coins, c0 + 235 + 15); ok('recompensa diária: sequência, recomeço, falha de um dia e nunca paga duas vezes'); }
}

(async () => {
  await dbContract('ficheiro', new FileDb(path.join(os.tmpdir(), 'agar-db-' + process.pid + '.json')));
  try { const { newDb } = require('pg-mem'); const m = newDb(); const { Pool } = m.adapters.createPg(); await dbContract('PostgreSQL simulado', new PgDb(new Pool())); }
  catch (e) { if (e.code === 'MODULE_NOT_FOUND') console.log('  (pg-mem não instalado: teste do Postgres ignorado)'); else throw e; }

  console.log('API + WebSocket:');
  const { server, rooms, ready } = require('./server'); await ready;
  await new Promise(r => server.listen(0, r)); const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (p, method = 'GET', body, tok) => { const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, d: await r.json() }; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const wsOpen = () => new Promise((res, rej) => { const ws = new WebSocket(base.replace('http', 'ws') + '/ws'); ws.msgs = []; ws.onmessage = e => ws.msgs.push(JSON.parse(e.data)); ws.onopen = () => res(ws); ws.onerror = rej; });
  const get = (ws, t) => ws.msgs.filter(m => m.t === t);

  let r = await call('/api/register', 'POST', { email: 'ana@ex.pt', username: 'Ana', password: 'senha-forte-1' });
  assert(r.s === 200 && r.d.token && r.d.user.username === 'Ana' && !('pass' in r.d.user) && r.d.user.owned.includes('dourado')); const ta = r.d.token; ok('registar com email e senha (senha nunca devolvida)');
  r = await call('/api/register', 'POST', { email: 'ana@ex.pt', username: 'Outra', password: 'senha-forte-1' }); assert.strictEqual(r.s, 409); ok('email repetido → 409');
  r = await call('/api/register', 'POST', { email: 'x@ex.pt', username: 'ana', password: 'senha-forte-1' }); assert.strictEqual(r.s, 409); ok('nome repetido → 409');
  r = await call('/api/register', 'POST', { email: 'mau', username: 'Zé', password: '123' }); assert.strictEqual(r.s, 400); ok('dados inválidos → 400');
  r = await call('/api/register', 'POST', { email: 'rui@ex.pt', username: 'Rui', password: 'outra-senha-2' }); const tr = r.d.token;
  const tcAdm = (await call('/api/register', 'POST', { email: 'chefe@ex.pt', username: 'Chefe', password: 'senha-do-chefe-4' })).d.token;
  // contas novas têm 300; os testes de compras precisam de mais (dá 9699 → 9999)
  const topUp = username => call('/api/admin/coins', 'POST', { username, amount: 9699 }, tcAdm); await topUp('Ana');
  r = await call('/api/login', 'POST', { login: 'ANA@ex.pt', password: 'senha-forte-1' }); assert(r.s === 200 && r.d.user.username === 'Ana'); ok('login por email');
  r = await call('/api/login', 'POST', { login: 'ana', password: 'senha-forte-1' }); assert.strictEqual(r.s, 200); ok('login por nome de utilizador');
  r = await call('/api/login', 'POST', { login: 'ana@ex.pt', password: 'errada-errada' }); assert.strictEqual(r.s, 401); r = await call('/api/login', 'POST', { login: 'ninguem@ex.pt', password: 'qualquer-coisa' }); assert.strictEqual(r.s, 401); ok('senha errada / conta inexistente → 401');
  r = await call('/api/me', 'GET', null, ta); assert.strictEqual(r.d.user.email, 'ana@ex.pt'); r = await call('/api/me', 'GET', null, ta + 'x'); assert.strictEqual(r.s, 401); r = await call('/api/me'); assert.strictEqual(r.s, 401); ok('sessão válida / adulterada / ausente');
  { const D = require('./daily'), day = x => D.dayOf(Date.parse(x));
    assert.strictEqual(day('2026-07-01T22:59:00Z') + 1, day('2026-07-01T23:01:00Z')); assert.strictEqual(day('2026-12-24T23:59:00Z') + 1, day('2026-12-25T00:01:00Z')); ok('o dia muda à meia-noite de Lisboa (verão e inverno)');
    const nv = (await call('/api/register', 'POST', { email: 'dia@ex.pt', username: 'Diana', password: 'senha-da-diana' })).d; assert(nv.user.daily.ready && nv.user.daily.done === 0);
    r = await call('/api/daily', 'POST', {}); assert.strictEqual(r.s, 401); r = await call('/api/daily', 'POST', {}, nv.token); assert(r.d.amount === 10 && r.d.user.coins === 310 && !r.d.user.daily.ready && r.d.user.daily.done === 1);
    r = await call('/api/daily', 'POST', {}, nv.token); assert.strictEqual(r.s, 409); ok('recompensa diária pela API: 1 vez por dia, só com conta'); }
  r = await call('/api/skins'); assert(r.d.skins.length === 28 && r.d.skins.every(s => ['comum', 'rara', 'epica', 'lendaria'].includes(s.rar)) && new Set(r.d.skins.map(s => s.id)).size === 28); ok('catálogo com 28 skins, todas com raridade');
  r = await call('/api/skin/buy', 'POST', { id: 'ouroreal' }, tr); assert(r.s === 400 && /insuficientes/.test(r.d.error)); ok('skin lendária não se compra com o saldo inicial');
  r = await call('/api/skin/equip', 'POST', { id: 'orca' }, ta); assert.strictEqual(r.s, 403); ok('não se equipa skin por comprar');
  r = await call('/api/skin/buy', 'POST', { id: 'orca' }, ta); assert(r.d.user.owned.includes('orca')); r = await call('/api/skin/equip', 'POST', { id: 'orca' }, ta); assert.strictEqual(r.d.user.skin, 'orca');
  r = await call('/api/skin/buy', 'POST', { id: 'nao-existe' }, ta); assert.strictEqual(r.s, 404); ok('comprar e equipar skin');
  r = await call('/api/me', 'GET', null, tr); assert.strictEqual(r.d.user.coins, 300); ok('conta nova começa com 300 moedas');
  r = await call('/api/me', 'GET', null, ta); assert.strictEqual(r.d.user.coins, 9999 - 400); ok('comprar desconta o preço (Orca 400)');
  r = await call('/api/skin/buy', 'POST', { id: 'orca' }, ta); assert.strictEqual(r.d.user.coins, 9999 - 400); ok('skin já comprada não desconta outra vez');
  { const tz = (await call('/api/register', 'POST', { email: 'ze@ex.pt', username: 'Zeca', password: 'senha-do-ze-3' })).d.token;
    await topUp('Zeca'); for (let i = 0; i < 19; i++) r = await call('/api/skin/buy', 'POST', { id: 'rede' }, tz);
    assert.strictEqual(r.d.user.coins, 9999 - 19 * 500); assert.strictEqual(r.d.user.inv.rede, 19);
    r = await call('/api/skin/buy', 'POST', { id: 'rede' }, tz); assert(r.s === 400 && /insuficientes/.test(r.d.error));
    r = await call('/api/me', 'GET', null, tz); assert(r.d.user.coins === 499 && r.d.user.inv.rede === 19); ok('sem moedas suficientes → 400, nada muda'); }
  { const tc = tcAdm;
    r = await call('/api/me', 'GET', null, tc); assert.strictEqual(r.d.user.admin, true); r = await call('/api/me', 'GET', null, tr); assert(!r.d.user.admin); ok('só o administrador recebe admin: true');
    r = await call('/api/admin/coins', 'POST', { username: 'Zeca', amount: 1000 }, tr); assert.strictEqual(r.s, 403); ok('jogador normal não pode dar moedas → 403');
    r = await call('/api/admin/lookup', 'POST', { username: 'zeca' }, tc); assert.deepStrictEqual(r.d.player, { username: 'Zeca', coins: 499 }); ok('administrador vê o saldo de um jogador');
    r = await call('/api/admin/coins', 'POST', { username: 'Zeca', amount: 1000 }, tc); assert.strictEqual(r.d.player.coins, 1499);
    r = await call('/api/admin/coins', 'POST', { username: 'Zeca', amount: -200 }, tc); assert.strictEqual(r.d.player.coins, 1299);
    r = await call('/api/admin/coins', 'POST', { username: 'Zeca', amount: -999999 }, tc); assert.strictEqual(r.d.player.coins, 0); ok('dar e tirar moedas (nunca abaixo de 0)');
    for (const a of [0, 1.5, 'x', 99999999]) { r = await call('/api/admin/coins', 'POST', { username: 'Zeca', amount: a }, tc); assert.strictEqual(r.s, 400); }
    r = await call('/api/admin/coins', 'POST', { username: 'Fantasma', amount: 5 }, tc); assert.strictEqual(r.s, 404); ok('quantidade inválida → 400, jogador inexistente → 404');
    r = await call('/api/admin/users', 'GET', null, tr); assert.strictEqual(r.s, 403);
    r = await call('/api/admin/users', 'GET', null, tc); assert(['Ana', 'Chefe', 'Rui', 'Zeca'].every(n => r.d.users.includes(n))); ok('lista de nomes só para o administrador');
    r = await call('/api/admin/stats', 'POST', { username: 'Zeca' }, tr); assert.strictEqual(r.s, 403);
    r = await call('/api/admin/stats', 'POST', { username: 'Zeca' }, tc); assert(r.s === 200 && r.d.stats.games === 0 && r.d.stats.powers.rede === 19 && r.d.stats.created > 0 && r.d.stats.online === false); ok('estatísticas de um jogador (só administrador)'); }

  r = await call('/api/friends/add', 'POST', { username: 'Rui' }, ta); assert.strictEqual(r.d.status, 'sent');
  r = await call('/api/friends/add', 'POST', { username: 'Rui' }, ta); assert.strictEqual(r.s, 409);
  r = await call('/api/friends/add', 'POST', { username: 'Ana' }, ta); assert.strictEqual(r.s, 400);
  r = await call('/api/friends/add', 'POST', { username: 'Fantasma' }, ta); assert.strictEqual(r.s, 404);
  r = await call('/api/friends', 'GET', null, tr); assert.deepStrictEqual(r.d.incoming.map(x => x.username), ['Ana']);
  r = await call('/api/friends/accept', 'POST', { username: 'Rui' }, ta); assert.strictEqual(r.s, 404); // quem pediu não pode aceitar
  ok('pedido de amizade (duplicado, a si próprio, inexistente, aceitação indevida)');

  const wa = await wsOpen(), wr = await wsOpen();
  wa.send(JSON.stringify({ t: 'auth', token: ta })); wr.send(JSON.stringify({ t: 'auth', token: tr })); await wait(300);
  assert(get(wa, 'authok').length && get(wr, 'authok').length); const w2 = await wsOpen(); w2.send(JSON.stringify({ t: 'auth', token: 'lixo' })); await wait(150); assert(get(w2, 'autherr').length); ok('autenticação no WebSocket (token válido e inválido)');
  wr.msgs.length = 0; r = await call('/api/friends/accept', 'POST', { username: 'Ana' }, tr); assert.strictEqual(r.d.status, 'accepted'); await wait(200);
  assert(get(wa, 'fchg').length && get(wr, 'fchg').length); ok('aceitar → ambos recebem aviso em tempo real');
  r = await call('/api/friends', 'GET', null, ta); assert(r.d.friends[0].username === 'Rui' && r.d.friends[0].online === true && r.d.friends[0].room === ''); ok('amigo aparece online');
  wa.msgs.length = 0; wr.send(JSON.stringify({ t: 'join', create: true, bots: 0, name: '' })); await wait(300);
  const initR = get(wr, 'init')[0]; assert(/^\d{4}$/.test(initR.code)); assert(get(wa, 'fchg').length); r = await call('/api/friends', 'GET', null, ta); assert.strictEqual(r.d.friends[0].room, initR.code); ok('amigo entra numa sala → Ana vê o código da sala');
  assert(rooms.get(initR.code).players.get(initR.id).name === 'Rui'); ok('sem nickname usa o nome da conta');
  wa.send(JSON.stringify({ t: 'join', room: initR.code, name: 'Ana' })); await wait(300);
  const plA = get(wr, 'pl').find(m => m.p[1] === 'Ana'); assert(plA && plA.p[3] === 'orca'); ok('skin equipada aparece para os outros jogadores');
  wr.msgs.length = 0; await call('/api/skin/buy', 'POST', { id: 'solar' }, ta); await call('/api/skin/equip', 'POST', { id: 'solar' }, ta); await wait(200);
  assert(get(wr, 'pl').some(m => m.p[1] === 'Ana' && m.p[3] === 'solar')); ok('trocar de skin durante o jogo atualiza para todos');
  r = await call('/api/username', 'POST', { username: 'ab' }, ta); assert.strictEqual(r.s, 400); r = await call('/api/username', 'POST', { username: 'rui' }, ta); assert.strictEqual(r.s, 409);
  r = await call('/api/username', 'POST', { username: 'Ana_Maria' }, ta); assert(r.s === 200 && r.d.user.username === 'Ana_Maria'); r = await call('/api/me', 'GET', null, ta); assert.strictEqual(r.d.user.username, 'Ana_Maria');
  r = await call('/api/login', 'POST', { login: 'ana_maria', password: 'senha-forte-1' }); assert.strictEqual(r.s, 200); ok('mudar de nome (valida formato, impede nomes repetidos)');
  r = await call('/api/skins'); assert(r.d.powers.length === 5 && r.d.powers.every(p => p.cd && p.price)); ok('catálogo com 5 poderes');
  r = await call('/api/skin/equip', 'POST', { id: 'rede' }, ta); assert.strictEqual(r.s, 400); ok('poderes não se equipam como skins');
  wa.msgs.length = 0; wa.send(JSON.stringify({ t: 'pw', id: 'rede' })); await wait(150); assert.strictEqual(get(wa, 'pw').length, 0); ok('sem comprar o poder, o servidor ignora o uso');
  r = await call('/api/skin/buy', 'POST', { id: 'rede' }, ta); assert(r.d.user.inv.rede === 1); r = await call('/api/skin/buy', 'POST', { id: 'rede' }, ta); assert(r.d.user.inv.rede === 2); ok('comprar poder por unidade (2 unidades)');
  { const rm = rooms.get(initR.code); const pa = [...rm.players.values()].find(x => x.name === 'Ana'), pr = rm.players.get(initR.id); pr.cells[0].x = pa.cells[0].x + 300; pr.cells[0].y = pa.cells[0].y; }
  wa.send(JSON.stringify({ t: 'pw', id: 'rede' })); await wait(150); const pwm = get(wa, 'pw'); assert(pwm.length === 1 && pwm[0].id === 'rede' && pwm[0].cd === 25000); await wait(300); assert(get(wa, 'inv').pop().inv.rede === 1); ok('poder comprado funciona em jogo (alvo automático), gasta 1 unidade e envia a recarga');
  wa.send(JSON.stringify({ t: 'pw', id: 'rede' })); await wait(150); assert.strictEqual(get(wa, 'pw').length, 1); ok('poder em recarga não dispara outra vez');
  wa.send(JSON.stringify({ t: 'pw', id: 'jato' })); await wait(150); assert.strictEqual(get(wa, 'pw').length, 1); ok('poder não comprado continua bloqueado');
  { const { coinsFor } = require('./engine'); assert.deepStrictEqual([coinsFor(40, 0), coinsFor(812.6, 3), coinsFor(300, 0), coinsFor(22500, 50)], [0, 10, 2, 100]);
    const c0 = (await call('/api/me', 'GET', null, tr)).d.user.coins; wr.msgs.length = 0;
    const rm = rooms.get(initR.code), pr = rm.players.get(initR.id); pr.born = Date.now() - 65000; pr.eaten = 3; pr.peak = 812.6; rm.die(pr, Date.now()); pr.cells = [];
    await wait(200); let st = (await call('/api/admin/stats', 'POST', { username: 'Rui' }, tcAdm)).d.stats;
    assert(st.games === 1 && st.deaths === 1 && st.eaten === 3 && st.best === 812 && st.play_secs >= 65 && st.last_seen > 0 && st.online === true && st.room === initR.code);
    assert(!('coins' in get(wr, 'dead').pop()) && !get(wr, 'coins').length);
    rm.spawn(pr); pr.born = Date.now() - 10000; pr.peak = 300; wr.send(JSON.stringify({ t: 'leave' })); await wait(250);
    st = (await call('/api/admin/stats', 'POST', { username: 'Rui' }, tcAdm)).d.stats; assert(st.games === 2 && st.deaths === 1 && st.best === 812 && st.total_pts === 1112);
    assert.strictEqual((await call('/api/me', 'GET', null, tr)).d.user.coins, c0); ok('estatísticas gravadas ao morrer e ao sair da sala; salas criadas não dão moedas');
    wr.msgs.length = 0; wr.send(JSON.stringify({ t: 'join', room: 'GERAL', name: '' })); await wait(250);
    const g = rooms.get('GERAL'), pg = g.players.get(get(wr, 'init').pop().id); pg.eaten = 3; pg.peak = 812.6; g.die(pg, Date.now()); pg.cells = []; await wait(200);
    assert.strictEqual(get(wr, 'dead').pop().coins, 10); assert.deepStrictEqual(get(wr, 'coins').pop(), { t: 'coins', coins: c0 + 10, won: 10 });
    g.spawn(pg); pg.peak = 300; wr.send(JSON.stringify({ t: 'leave' })); await wait(250);
    assert.strictEqual((await call('/api/me', 'GET', null, tr)).d.user.coins, c0 + 12); ok('Sala Geral dá moedas ao morrer e ao sair');
    wr.send(JSON.stringify({ t: 'join', room: initR.code, name: '' })); await wait(250); }
  { const rm = rooms.get(initR.code), cnt = () => [...rm.players.values()].filter(q => q.minion).length;
    wa.msgs.length = 0; wa.send(JSON.stringify({ t: 'minions', on: true, mode: 'track' })); await wait(200); assert(!get(wa, 'minions').length && cnt() === 0); ok('jogador normal não consegue ligar bots de administrador');
    const wc = await wsOpen(); wc.send(JSON.stringify({ t: 'auth', token: tcAdm })); await wait(200); wc.send(JSON.stringify({ t: 'join', room: initR.code, name: '' })); await wait(250);
    wc.send(JSON.stringify({ t: 'minions', on: true, mode: 'shooter' })); await wait(250); assert.deepStrictEqual(get(wc, 'minions').pop(), { t: 'minions', on: true, mode: 'shooter', n: 40 }); assert.strictEqual(cnt(), 40);
    wc.send(JSON.stringify({ t: 'minions', mode: 'feed' })); await wait(200); assert(get(wc, 'minions').pop().mode === 'feed' && cnt() === 40);
    wc.close(); await wait(300); assert.strictEqual(cnt(), 0); ok('administrador liga 40 bots, muda o modo, e os bots saem com ele'); }
  { const pu = await wsOpen(), pr = await wsOpen(), q = await wsOpen();
    pu.send(JSON.stringify({ t: 'join', create: true, pub: true, bots: 0, name: 'P' })); pr.send(JSON.stringify({ t: 'join', create: true, pub: false, bots: 0, name: 'R' })); await wait(300);
    const cu = get(pu, 'init')[0], cr = get(pr, 'init')[0]; assert(/^\d{4}$/.test(cu.code) && /^\d{4}$/.test(cr.code) && cu.pub === true && cr.pub === false);
    q.send(JSON.stringify({ t: 'rooms' })); await wait(200); const lst = get(q, 'rooms')[0].list; assert(lst.some(x => x.c === cu.code && x.n === 1) && !lst.some(x => x.c === cr.code)); ok('salas públicas aparecem na lista, as privadas não (código de 4 dígitos)');
    q.send(JSON.stringify({ t: 'join', room: cr.code, name: 'Q' })); await wait(200); assert(get(q, 'init').length === 1); ok('sala privada: entra-se com o código'); q.close(); pu.close(); pr.close(); }
  const guest = await wsOpen(); guest.send(JSON.stringify({ t: 'join', room: initR.code, name: 'Visitante' })); await wait(200); assert.strictEqual(get(wr, 'pl').find(m => m.p[1] === 'Visitante').p[3], ''); ok('visitante sem conta joga sem skin');
  wa.msgs.length = 0; wr.close(); await wait(300); r = await call('/api/friends', 'GET', null, ta); assert.strictEqual(r.d.friends[0].online, false); assert(get(wa, 'fchg').length); ok('amigo sai → fica offline e Ana é avisada');
  r = await call('/api/friends/remove', 'POST', { username: 'Rui' }, ta); r = await call('/api/friends', 'GET', null, ta); assert.strictEqual(r.d.friends.length, 0); ok('remover amigo');
  await wait(500); const raw = fs.readFileSync(tmp, 'utf8'); assert(!raw.includes('senha-forte-1') && raw.includes('s1$')); ok('senhas guardadas só em hash (scrypt)');
  r = await call('/api/register', 'POST', 'x'); assert(r.s === 400 || r.s === 200 || r.s === 429); const big = await fetch(base + '/api/login', { method: 'POST', body: 'x'.repeat(10000) }); assert.strictEqual(big.status, 400); ok('corpo gigante recusado');
  console.log('\nTodos os testes de contas passaram (' + n + ').'); process.exit(0);
})().catch(e => { console.error('FALHOU', e); process.exit(1); });
