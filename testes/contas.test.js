// Testes de contas, skins, amigos, presença, sessões (JWT) e papéis.
import assert from 'node:assert';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { FileDb, PgDb } from '../servidor/contas/db.js';
import * as D from '../servidor/contas/diaria.js';
import { assinar } from '../servidor/contas/jwt.js';
import { coinsFor } from '../servidor/jogo/constantes.js';
import { criarServidor } from '../servidor/app.js';
import { contratoDb } from './contrato-db.js';
import * as missoes from '../servidor/contas/missoes.js';
import { hashPw } from '../servidor/contas/senhas.js';
import { uidDe } from '../servidor/contas/uid.js';
import { criarLicencas } from '../servidor/contas/licencas.js';
import { lerRegioes } from '../servidor/contas/api.js';
import { abrir, de, criarSala, juntar } from './cliente-ws.js';

const tmp = path.join(os.tmpdir(), 'fish-test-' + process.pid + '.json');
let n = 0; const ok = m => { n++; console.log('  ✔', m); };

(async () => {
  await contratoDb('ficheiro', new FileDb(path.join(os.tmpdir(), 'fish-db-' + process.pid + '.json')), ok);
  const pgmem = await import('pg-mem').catch(() => null);
  if (!pgmem) console.log('  (pg-mem não instalado: teste do Postgres ignorado)');
  else { const { Pool } = (pgmem.default || pgmem).newDb().adapters.createPg(); await contratoDb('PostgreSQL simulado', new PgDb(new Pool()), ok); }

  { const dia = 20000, m = missoes.missoesDoDia(dia); assert.deepStrictEqual(m.map(x => x.grupo), ['peixes', 'pontos', 'tempo']); assert.deepStrictEqual(missoes.missoesDoDia(dia), m);
    let e = missoes.juntar(null, dia, { eaten: 2, peak: 700, secs: 90 }); e = missoes.juntar(e, dia, { eaten: 3, peak: 400, secs: 30 });
    assert.deepStrictEqual([e.comidos, e.melhor, e.soma, e.segundos, e.vida, e.vidas], [5, 700, 1100, 120, 90, 1]);
    assert.strictEqual(missoes.juntar(e, dia + 1, { eaten: 1, peak: 10, secs: 5 }).comidos, 1); ok('missões: três por dia, o progresso soma e recomeça no dia seguinte');
    assert.deepStrictEqual(lerRegioes('Europa|;América|wss://us.exemplo.com/;má|http://x'), [{ nome: 'Europa', url: '' }, { nome: 'América', url: 'wss://us.exemplo.com' }]); ok('regiões: só endereços ws(s) entram');
    const erro = console.error; console.error = () => {}; assert.deepStrictEqual(['', 'http://192.168.1.5:3000', 'xpto', 'https://k.exemplo/', 'http://localhost:3000'].map(url => criarLicencas({ url }).configurado), [false, false, false, true, true]); console.error = erro; ok('servidor de licenças: só https, ou http na própria máquina'); }
  console.log('API + WebSocket:');
  const keys = new Map(), convidados = [], N = 5; let licencasEmBaixo = false, botsEmBaixo = false, pedidosKey = 0, iniciados = 0; // jpl-server falso, com as respostas do verdadeiro
  const licencas = http.createServer(async (req, res) => {
    let t = ''; for await (const c of req) t += c; const { key, uid, ticket, name, ip } = JSON.parse(t), k = keys.get(key), bots = req.url === '/api/bots/start'; if (!bots) pedidosKey++;
    const dizer = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (bots ? botsEmBaixo : licencasEmBaixo || req.url !== '/api/licenses/validate') return dizer(502, {});
    if (k && !k.uid) k.uid = uid;
    if (!k || k.uid !== uid) return dizer(403, { valid: false, status: 'invalid' });
    if (k.estado) return dizer(403, { valid: false, status: k.estado });
    if (bots) { iniciados++; assert(/^\w{3,15}$/.test(name) && /127\.0\.0\.1$/.test(ip)); dizer(200, { started: true, bots: N }); for (let i = 0; i < N; i++) { const c = await abrir(server.address().port, { bilhete: ticket }).catch(() => null); if (!c) break; convidados.push(c); } return; }
    dizer(200, { valid: true, status: 'active', expiresAt: k.expira ? new Date(k.expira).toISOString() : null, ...(k.uso ? { remainingSeconds: k.uso } : {}) });
  });
  await new Promise(r => licencas.listen(0, '127.0.0.1', r));
  const app = criarServidor({ licencasUrl: 'http://127.0.0.1:' + licencas.address().port, porta: 0, tickHz: 25, envioHz: 25, botsGeral: 23, segredo: 'teste-secreto', admins: new Set(['chefe@ex.pt']), databaseUrl: '', dataFile: tmp });
  const { server } = app, rooms = app.no.salas; await app.pronto;
  await new Promise(r => server.listen(0, r)); const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (p, method = 'GET', body, tok) => { const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, d: await r.json() }; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const wsOpen = () => abrir(server.address().port);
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
  { const day = x => D.dayOf(Date.parse(x));
    assert.strictEqual(day('2026-07-01T22:59:00Z') + 1, day('2026-07-01T23:01:00Z')); assert.strictEqual(day('2026-12-24T23:59:00Z') + 1, day('2026-12-25T00:01:00Z')); ok('o dia muda à meia-noite de Lisboa (verão e inverno)');
    const nv = (await call('/api/register', 'POST', { email: 'dia@ex.pt', username: 'Diana', password: 'senha-da-diana' })).d; assert(nv.user.daily.ready && nv.user.daily.done === 0);
    r = await call('/api/daily', 'POST', {}); assert.strictEqual(r.s, 401); r = await call('/api/daily', 'POST', {}, nv.token); assert(r.d.amount === 10 && r.d.user.coins === 310 && !r.d.user.daily.ready && r.d.user.daily.done === 1);
    r = await call('/api/daily', 'POST', {}, nv.token); assert.strictEqual(r.s, 409); ok('recompensa diária pela API: 1 vez por dia, só com conta'); }
  { const [h, corpo, sig] = ta.split('.'), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
    for (const mau of [h + '.' + b64({ sub: 1, exp: 9e9 }) + '.' + sig, b64({ alg: 'none' }) + '.' + corpo + '.', assinar({ sub: 1 }, 'outro-segredo', 60), assinar({ sub: 1 }, 'teste-secreto', -1)]) { r = await call('/api/me', 'GET', null, mau); assert.strictEqual(r.s, 401); }
    ok('JWT adulterado, sem assinatura, de outro segredo ou expirado → 401');
    assert.strictEqual((await app.db.findByName('Chefe')).role, 'admin'); assert.strictEqual((await app.db.findByName('Rui')).role, 'jogador'); ok('o papel fica gravado na conta (ADMIN_EMAILS promove)'); }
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
    r = await call('/api/admin/users', 'GET', null, tc); assert(['Ana', 'Chefe', 'Rui', 'Zeca'].every(n => r.d.users.some(u => u.username === n && /^\d{9}$/.test(u.uid)))); ok('lista de nomes só para o administrador');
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
  wa.enviar({ autenticar: { token: ta } }); wr.enviar({ autenticar: { token: tr } }); await wait(300);
  assert(de(wa, 'sessao')[0].ok && de(wr, 'sessao')[0].ok); const w2 = await wsOpen(); w2.enviar({ autenticar: { token: 'lixo' } }); await wait(150); assert.strictEqual(de(w2, 'sessao')[0].ok, false); ok('autenticação no WebSocket (token válido e inválido)');
  wr.msgs.length = 0; r = await call('/api/friends/accept', 'POST', { username: 'Ana' }, tr); assert.strictEqual(r.d.status, 'accepted'); await wait(200);
  assert(de(wa, 'amigosMudaram').length && de(wr, 'amigosMudaram').length); ok('aceitar → ambos recebem aviso em tempo real');
  r = await call('/api/friends', 'GET', null, ta); assert(r.d.friends[0].username === 'Rui' && r.d.friends[0].online === true && r.d.friends[0].room === ''); ok('amigo aparece online');
  wa.msgs.length = 0; const initR = await criarSala(app.no, wr, '', { bots: 0 }); await wait(300);
  assert(/^\d{4}$/.test(initR.sala)); assert(de(wa, 'amigosMudaram').length); r = await call('/api/friends', 'GET', null, ta); assert.strictEqual(r.d.friends[0].room, initR.sala); ok('amigo entra numa sala → Ana vê o código da sala');
  assert(rooms.get(initR.sala).players.get(initR.id).name === 'Rui'); ok('sem nickname usa o nome da conta');
  await juntar(wa, initR, 'Ana'); await wait(300);
  const plA = de(wr, 'jogador').find(j => j.nome === 'Ana'); assert(plA && plA.skin === 'orca'); ok('skin equipada aparece para os outros jogadores');
  wr.msgs.length = 0; await call('/api/skin/buy', 'POST', { id: 'solar' }, ta); await call('/api/skin/equip', 'POST', { id: 'solar' }, ta); await wait(200);
  assert(de(wr, 'jogador').some(j => j.nome === 'Ana' && j.skin === 'solar')); ok('trocar de skin durante o jogo atualiza para todos');
  r = await call('/api/username', 'POST', { username: 'ab' }, ta); assert.strictEqual(r.s, 400); r = await call('/api/username', 'POST', { username: 'rui' }, ta); assert.strictEqual(r.s, 409);
  r = await call('/api/username', 'POST', { username: 'Ana_Maria' }, ta); assert(r.s === 200 && r.d.user.username === 'Ana_Maria'); r = await call('/api/me', 'GET', null, ta); assert.strictEqual(r.d.user.username, 'Ana_Maria');
  r = await call('/api/login', 'POST', { login: 'ana_maria', password: 'senha-forte-1' }); assert.strictEqual(r.s, 200); ok('mudar de nome (valida formato, impede nomes repetidos)');
  r = await call('/api/skins'); assert(r.d.powers.length === 5 && r.d.powers.every(p => p.cd && p.price)); ok('catálogo com 5 poderes');
  r = await call('/api/skin/equip', 'POST', { id: 'rede' }, ta); assert.strictEqual(r.s, 400); ok('poderes não se equipam como skins');
  wa.msgs.length = 0; wa.enviar({ usarPoder: { poder: 'rede' } }); await wait(150); assert.strictEqual(de(wa, 'poder').length, 0); ok('sem comprar o poder, o servidor ignora o uso');
  r = await call('/api/skin/buy', 'POST', { id: 'rede' }, ta); assert(r.d.user.inv.rede === 1); r = await call('/api/skin/buy', 'POST', { id: 'rede' }, ta); assert(r.d.user.inv.rede === 2); ok('comprar poder por unidade (2 unidades)');
  { const rm = rooms.get(initR.sala); const pa = [...rm.players.values()].find(x => x.name === 'Ana'), pr = rm.players.get(initR.id); pr.cells[0].x = pa.cells[0].x + 300; pr.cells[0].y = pa.cells[0].y; }
  wa.enviar({ usarPoder: { poder: 'rede' } }); await wait(150); const pwm = de(wa, 'poder'); assert(pwm.length === 1 && pwm[0].poder === 'rede' && pwm[0].recargaMs === 25000);
  { const rm = rooms.get(initR.sala), pa = [...rm.players.values()].find(x => x.name === 'Ana'); assert(pa.cd.rede <= rm.agora + 25000, 'a recarga usa o relógio do jogo'); } await wait(300); assert(de(wa, 'inventario').pop().itens.find(i => i.poder === 'rede').quantidade === 1); ok('poder comprado funciona em jogo (alvo automático), gasta 1 unidade e envia a recarga');
  wa.enviar({ usarPoder: { poder: 'rede' } }); await wait(150); assert.strictEqual(de(wa, 'poder').length, 1); ok('poder em recarga não dispara outra vez');
  wa.enviar({ usarPoder: { poder: 'jato' } }); await wait(150); assert.strictEqual(de(wa, 'poder').length, 1); ok('poder não comprado continua bloqueado');
  { assert.deepStrictEqual([coinsFor(40, 0), coinsFor(812.6, 3), coinsFor(300, 0), coinsFor(22500, 50)], [0, 10, 2, 100]);
    const c0 = (await call('/api/me', 'GET', null, tr)).d.user.coins; wr.msgs.length = 0;
    const rm = rooms.get(initR.sala), pr = rm.players.get(initR.id); pr.born = rm.agora - 65000; pr.eaten = 3; pr.peak = 812.6; rm.die(pr, rm.agora); pr.cells = [];
    await wait(200); let st = (await call('/api/admin/stats', 'POST', { username: 'Rui' }, tcAdm)).d.stats;
    assert(st.games === 1 && st.deaths === 1 && st.eaten === 3 && st.best === 812 && st.play_secs >= 65 && st.last_seen > 0 && st.online === true && st.room === initR.sala);
    assert(de(wr, 'morte').pop().moedas === undefined && !de(wr, 'moedas').length);
    rm.spawn(pr); pr.born = rm.agora - 10000; pr.peak = 300; wr.enviar({ sair: {} }); await wait(250);
    st = (await call('/api/admin/stats', 'POST', { username: 'Rui' }, tcAdm)).d.stats; assert(st.games === 2 && st.deaths === 1 && st.best === 812 && st.total_pts === 1112);
    assert.strictEqual((await call('/api/me', 'GET', null, tr)).d.user.coins, c0); ok('estatísticas gravadas ao morrer e ao sair da sala; salas criadas não dão moedas');
    wr.msgs.length = 0; wr.enviar({ entrar: { sala: 'GERAL' } }); await wait(250);
    const g = rooms.get('GERAL'), pg = g.players.get(de(wr, 'entrou').pop().id); pg.eaten = 3; pg.peak = 812.6; g.die(pg, g.agora); pg.cells = []; await wait(200);
    assert.strictEqual(de(wr, 'morte').pop().moedas, 10); assert.deepStrictEqual(de(wr, 'moedas').pop(), { moedas: c0 + 10, ganhas: 10 });
    g.spawn(pg); pg.peak = 300; wr.enviar({ sair: {} }); await wait(250);
    assert.strictEqual((await call('/api/me', 'GET', null, tr)).d.user.coins, c0 + 12); ok('Sala Geral dá moedas ao morrer e ao sair');
    wr.enviar({ entrar: { sala: initR.sala } }); await wait(250); }
  { // bots: só com key válida, confirmada no servidor de licenças (aqui um falso)
    const rm = rooms.get(initR.sala), bots = id => [...rm.players.values()].filter(q => q.owner === id), user = async nome => app.db.findByName(nome);
    const key = (k, tok) => call('/api/servos/key', 'POST', { key: k }, tok), servos = (d, tok) => call('/api/servos', 'POST', d, tok), ver = async tok => (await call('/api/servos', 'GET', null, tok)).d;
    const entrar = async tok => { const w = await wsOpen(); w.enviar({ autenticar: { token: tok } }); await wait(150); const { id } = await juntar(w, initR); await wait(100); return { w, id }; };
    const uAdm = (await call('/api/me', 'GET', null, tcAdm)).d.user, uRui = (await call('/api/me', 'GET', null, tr)).d.user;
    assert(/^\d{9}$/.test(uAdm.uid) && uAdm.uid !== uRui.uid && uAdm.uid === uidDe(uAdm.id)); assert.strictEqual(new Set(Array.from({ length: 50000 }, (_, i) => uidDe(i + 1))).size, 50000);
    assert.strictEqual((await call('/api/admin/stats', 'POST', { username: 'Rui' }, tcAdm)).d.stats.uid, uRui.uid); ok('cada conta tem um UID único, visível ao dono e ao administrador');

    const a = await entrar(tcAdm); a.w.enviar({ servos: { ligado: true, modo: 'track' } }); await wait(150); assert(!de(a.w, 'estadoServos').length && !bots(a.id).length);
    assert.strictEqual((await servos({ ligado: true }, tcAdm)).s, 403); assert.strictEqual((await ver(tcAdm)).key.estado, 'nenhuma'); assert.strictEqual((await call('/api/servos')).s, 401); ok('sem key ninguém liga bots, nem o administrador');

    keys.set('JPL-boa', { expira: Date.now() + 3600e3 }); keys.set('JPL-velha', { estado: 'expired' }); keys.set('JPL-fim', { estado: 'revoked' });
    for (const [k, erro] of [['JPL-nada', /errada/], ['JPL-velha', /expirou/], ['JPL-fim', /revogada/], ['', /Escreve/]]) { const x = await key(k, tcAdm); assert(x.s === 400 && erro.test(x.d.error), k); }
    licencasEmBaixo = true; assert.strictEqual((await key('JPL-boa', tcAdm)).s, 503); licencasEmBaixo = false; ok('key errada, expirada, revogada ou sem resposta: recusada com o motivo');
    let x = await key(' JPL-boa ', tcAdm); assert(x.s === 200 && x.d.user.bots.ativa && x.d.user.bots.restante > 3590 && x.d.user.bots.restante <= 3600); assert(!JSON.stringify(x.d).includes('JPL-boa'), 'a key não volta ao cliente');
    { // Mod: dado por um administrador; sem ele nem com key se usam os bots
      const mod = (username, ativo, tok = tcAdm) => call('/api/admin/mod', 'POST', { username, ativo }, tok);
      assert(uAdm.mod === true && uRui.mod === false); assert.strictEqual((await key('JPL-boa', tr)).s, 403); assert.strictEqual((await mod('Rui', true, tr)).s, 403); { const eu = async () => (await call('/api/me', 'GET', null, tcAdm)).d.user.mod; assert.strictEqual((await mod('Chefe', false)).d.mod, false); assert(!(await eu()) && (await servos({ ligado: true }, tcAdm)).s === 403); assert.strictEqual((await mod('Chefe', true)).d.mod, true); assert(await eu()); }
      assert.strictEqual((await mod('Rui', true)).d.mod, true); await wait(100); assert.strictEqual(de(wr, 'contaMudou').length, 1); assert.strictEqual((await call('/api/me', 'GET', null, tr)).d.user.mod, true); assert.strictEqual((await call('/api/admin/stats', 'POST', { username: 'Rui' }, tcAdm)).d.stats.mod, true);
      ok('Mod: só um administrador o liga; a conta fica logo a saber'); }
    x = await key('JPL-boa', tr); assert(x.s === 400 && /outra conta/.test(x.d.error)); ok('a key fica presa à primeira conta que a usa');

    botsEmBaixo = true; x = await servos({ ligado: true }, tcAdm); assert(x.s === 503 && /não responde/.test(x.d.error) && !(await ver(tcAdm)).ligado && !app.frotas.de(uAdm.id)); botsEmBaixo = false; ok('servidor dos bots em baixo: diz porquê e não fica nada ligado');
    x = await servos({ ligado: true, modo: 'farm', nome: ' <Cardume> ' }, tcAdm); assert.deepStrictEqual(x.d, { ligado: true, modo: 'farm', nome: 'Cardume', macros: false, zoomLivre: false }); await wait(1300);
    assert(bots(a.id).length === N && bots(a.id).every(b => !b.bot && b.name === 'Cardume') && rm.players.get(a.id).modoBots === 'farm'); assert.deepStrictEqual(de(a.w, 'estadoServos').pop(), { ligado: true, modo: 'farm', n: N });
    const g0 = convidados[0]; assert.strictEqual(de(g0, 'instantaneo').at(-1).dono.modo, 'farm'); ok('com key: os convidados ligam-se com o bilhete e entram na sala do dono, com o nome e o modo pedidos');
    const nada = convidados.length; await assert.rejects(abrir(server.address().port, { bilhete: 'inventado' })); g0.enviar({ entrar: { sala: 'GERAL' } }); g0.enviar({ configurarSala: { bots: 0 } }); g0.enviar({ grupoCriar: { nome: 'x' } }); await wait(150); assert(bots(a.id).length === N && !de(g0, 'grupo').length && convidados.length === nada); ok('bilhete inventado recusado; um convidado só joga, não muda salas nem grupos');
    { const antes = de(g0, 'entrou').at(-1).id; g0.enviar({ sair: {} }); await wait(150); assert(de(g0, 'entrou').at(-1).id !== antes && bots(a.id).length === N); ok('convidado sem comida sai e volta como outro'); }
    x = await servos({ nome: '' }, tcAdm); assert(x.d.ligado && new Set(bots(a.id).map(b => b.name)).size > 1); await servos({ nome: 'Trupe' }, tcAdm);
    a.w.enviar({ servos: { modo: 'feed' } }); await wait(150); assert.deepStrictEqual(await ver(tcAdm).then(({ ligado, modo, nome }) => [ligado, modo, nome]), [true, 'feed', 'Trupe']); assert.strictEqual(rm.players.get(a.id).modoBots, 'feed'); ok('mudar o modo no jogo não perde o nome; sem nome, cada um tem o seu');
    a.w.enviar({ sair: {} }); await wait(150); assert.strictEqual([...rm.players.values()].filter(p => p.owner).length, 0); a.w.enviar({ entrar: { sala: initR.sala } }); await wait(200);
    assert.strictEqual(bots(de(a.w, 'entrou').at(-1).id).length, N); assert.strictEqual(iniciados, 1, 'os mesmos convidados, sem os chamar outra vez'); ok('seguem o dono quando sai e volta');
    a.w.close(); await wait(200); const b = await entrar(tcAdm); assert(bots(b.id).length === N && iniciados === 1); ok('a ligação do dono cai e volta: os bots esperam por ele');
    { // sem grupo não há bots; com grupo entram em qualquer sala
      const so = /só funcionam em grupo/, erros = () => de(b.w, 'erro').filter(e => e.codigo === 'bots' && so.test(e.mensagem)).length, nenhum = () => !app.frotas.de(uAdm.id) && ![...rooms.values()].some(s => [...s.players.values()].some(p => p.owner));
      b.w.enviar({ sair: {} }); b.w.enviar({ entrar: { sala: 'GERAL' } }); await wait(300); const g = rooms.get('GERAL'), idG = de(b.w, 'entrou').at(-1).id; assert.strictEqual([...g.players.values()].filter(p => p.owner === idG).length, N); assert.strictEqual(erros(), 0); ok('em grupo, os bots vão com o dono para a Sala Geral');
      { // os bots ocupam lugares na sala e no grupo
        const meus = () => [...g.players.values()].filter(p => p.owner === idG).length, grupoDele = () => de(b.w, 'grupo').at(-1); await wait(1100);
        assert.strictEqual(grupoDele().membros.find(m => m.id === grupoDele().eu).bots, N); const ids = []; while (g.ocupados() < 60) ids.push(g.addHuman(() => true, 'x', '').id); assert(app.matchmaking.cheia(g));
        const so1 = await wsOpen(), amigo = await wsOpen(); so1.enviar({ entrar: { sala: 'GERAL', nome: 's' } }); await wait(150); assert.strictEqual(de(so1, 'entrou')[0].sala, 'GERAL2');
        amigo.enviar({ grupoEntrar: { codigo: grupoDele().codigo, nome: 'Amigo' } }); amigo.enviar({ entrar: { sala: 'GERAL', nome: 'a' } }); await wait(1200);
        assert.strictEqual(de(amigo, 'entrou')[0].sala, 'GERAL'); assert(g.ocupados() === 60 && meus() === N - 1, [g.ocupados(), meus()].join()); assert.deepStrictEqual(de(b.w, 'estadoServos').pop().n, N - 1);
        ok('os bots ocupam lugares: a sala cheia manda os outros para a Geral 2, e um bot dá o lugar a quem é do grupo');
        for (const i of ids) g.removePlayer(i); await wait(1200); assert.strictEqual(meus(), N); amigo.close(); so1.close(); await wait(100);
        const gr = [...app.grupos.mapa.values()].find(x => x.codigo === grupoDele().codigo), meu = gr.membros.length; while (!app.grupos.cheio(gr)) gr.membros.push({ id: 9e5 + gr.membros.length, nome: 'f', chave: '', sessao: null, ausenteDesde: Date.now() });
        assert(gr.membros.length + N === 100); const tarde = await wsOpen(); tarde.enviar({ grupoEntrar: { codigo: gr.codigo, nome: 't' } }); await wait(100); assert(/cheio/.test(de(tarde, 'erro')[0].mensagem)); tarde.close(); gr.membros.length = meu;
        ok('há lugar livre: o bot volta a entrar; o grupo leva 100, a contar com os bots'); }
      b.w.enviar({ grupoSair: {} }); await wait(200); assert(nenhum() && erros() === 1 && !(await ver(tcAdm)).ligado); assert.strictEqual(de(b.w, 'estadoServos').pop().ligado, false);
      x = await servos({ ligado: true }, tcAdm); assert(x.s === 403 && so.test(x.d.error)); b.w.enviar({ servos: { ligado: true } }); await wait(150); assert(nenhum() && erros() === 2);
      b.w.enviar({ sair: {} }); b.id = (await juntar(b.w, initR)).id; assert(!bots(b.id).length); x = await servos({ ligado: true }, tcAdm); assert.strictEqual(x.s, 200); await wait(1300); assert.strictEqual(bots(b.id).length, N); ok('sair do grupo pára os bots e sem grupo não se ligam, com aviso; de volta a um grupo já dá'); }

    keys.set('JPL-rui', { uso: 7200 }); x = await key('JPL-rui', tr); assert(x.d.user.bots.especial && x.d.user.bots.restante === 7200); const idRui = de(wr, 'entrou').pop().id; await servos({ ligado: true, modo: 'track' }, tr); await wait(200);
    assert(bots(idRui).length === N && bots(b.id).length === N); ok('uma conta normal com key especial tem os seus próprios bots');
    await call('/api/admin/mod', 'POST', { username: 'Rui', ativo: false }, tcAdm); await wait(200); assert(!bots(idRui).length && bots(b.id).length === N); assert.strictEqual((await servos({ ligado: true }, tr)).s, 403); assert.strictEqual((await ver(tr)).ligado, false);
    await call('/api/admin/mod', 'POST', { username: 'Rui', ativo: true }, tcAdm); await servos({ ligado: true }, tr); await wait(200); assert.strictEqual(bots(idRui).length, N); ok('tirar o Mod pára logo os bots dessa conta');
    { const v = (d, tok) => call('/api/servos', 'POST', d, tok), dela = () => rm.players.get(idRui).flags, nenhuma = { macros: false, zoomLivre: false }; wr.msgs.length = 0; wa.msgs.length = 0;
      await servos({ ligado: false }, tr); x = await v({ macros: true, zoomLivre: true }, tr); assert(x.d.macros && x.d.zoomLivre && !x.d.ligado); await wait(100); assert.deepStrictEqual(dela(), { macros: true, zoomLivre: true });
      assert(de(wr, 'estadoSala').some(e => e.macros && e.zoomLivre) && !de(wa, 'estadoSala').some(e => e.macros)); assert([...rm.players.values()].every(p => p.id === idRui || !p.flags.macros)); assert.strictEqual((await v({ macros: true }, ta)).s, 403);
      await servos({ ligado: true, modo: 'feed' }, tr); assert((await ver(tr)).macros, 'mexer nos bots não as apaga'); await call('/api/admin/mod', 'POST', { username: 'Rui', ativo: false }, tcAdm); await wait(100); assert.deepStrictEqual(dela(), nenhuma);
      await call('/api/admin/mod', 'POST', { username: 'Rui', ativo: true }, tcAdm); await servos({ ligado: true }, tr); await wait(150); assert(dela().macros); ok('macros e zoom livre: só para a conta com Mod que as liga, sem precisar de key'); }
    const envelhecer = async (nome, ms) => { const u = await user(nome), licenca = { ...u.licenca, em: Date.now() - ms }; await app.db.updateUser(u.id, { licenca }); for (const s of app.presenca.sessoes(u.id)) s.user.licenca = licenca; };
    pedidosKey = 0; await app.reconfirmarKeys(); assert.strictEqual(pedidosKey, 0, 'confirmadas há pouco'); keys.get('JPL-rui').estado = 'revoked'; await envelhecer('Rui', 11 * 60e3); await app.reconfirmarKeys(); await wait(200);
    assert(pedidosKey === 1 && !bots(idRui).length && bots(b.id).length === N); assert.strictEqual(de(wr, 'estadoServos').pop().ligado, false); assert.strictEqual((await ver(tr)).key.estado, 'revoked'); assert.strictEqual((await servos({ ligado: true }, tr)).s, 403); assert.strictEqual((await servos({ ligado: false }, tr)).s, 200);
    ok('key revogada: os bots param a meio da partida, sem mexer nos dos outros');

    keys.set('JPL-curta', { expira: Date.now() + 1500 }); await key('JPL-curta', tcAdm); await wait(2700); assert.strictEqual(bots(b.id).length, 0); assert.strictEqual((await ver(tcAdm)).key.estado, 'expired'); assert(!(await ver(tcAdm)).ligado); ok('a key expira: os bots param sozinhos');
    keys.set('JPL-nova', { expira: null }); await key('JPL-nova', tcAdm); await servos({ ligado: true }, tcAdm); await wait(200); assert.strictEqual(bots(b.id).length, N); await servos({ ligado: false }, tcAdm); await wait(200); assert(!bots(b.id).length && convidados.every(c => c.readyState === 3 || de(c, 'entrou').length === 0 || c.readyState !== 1)); assert(de(convidados.at(-1), 'erro').some(e => e.codigo === 'bots')); ok('parar desliga os convidados e diz-lhes que acabou');
    await servos({ ligado: true }, tcAdm); await wait(200); b.w.enviar({ sair: {} }); await wait(100); app.frotas.vigiar(Date.now() + 31000); assert(!app.frotas.de(uAdm.id)); b.w.close(); await servos({ ligado: false }, tcAdm); ok('dono fora da sala há 30 s: os convidados vão-se embora');
    await envelhecer('Chefe', 25 * 3600e3); assert((await ver(tcAdm)).key.ativa); ok('quem não joga há dias é confirmado ao entrar'); }
  { // nível, estado online e eliminar a conta
    const n = await import('../servidor/contas/nivel.js'); assert.deepStrictEqual([0, 499, 500, 1499, 1500, 5000, 22500].map(n.nivelDePontos), [1, 1, 2, 2, 3, 5, 10]); for (let i = 1; i < 200; i++) assert(n.nivelDePontos(n.pontosPara(i)) === i && n.nivelDePontos(n.pontosPara(i + 1) - 1) === i);
    const novo = async nome => { const u = await app.db.createUser({ email: nome + '@ex.pt', username: nome, pass: await hashPw('senha-de-teste') }), token = assinar({ sub: u.id }, 'teste-secreto', 600); return { token, user: (await call('/api/me', 'GET', null, token)).d.user }; },  L = await novo('Lia'), T = await novo('Tomas'); assert(L.user.nivel === 1 && L.user.mostrarOnline && L.user.temSenha);
    const w = await wsOpen(); w.enviar({ autenticar: { token: L.token } }); await wait(150); w.enviar({ entrar: { sala: 'GERAL' } }); await wait(200); const g = rooms.get('GERAL'), id = de(w, 'entrou')[0].id, p = g.players.get(id); assert.strictEqual(p.nivel, 1);
    assert.strictEqual(de(w, 'entrou')[0].jogadores.find(j => j.id !== id).nivel, 0); p.peak = 1600; g.die(p, g.agora); p.cells = []; await wait(200); assert(p.nivel === 3 && de(w, 'jogador').some(j => j.id === id && j.nivel === 3)); assert.strictEqual((await call('/api/me', 'GET', null, L.token)).d.user.nivel, 3); assert.strictEqual((await call('/api/perfil', 'GET', null, L.token)).d.perfil.faltam, 1400); ok('nível: sai dos pontos, sobe a meio do jogo e todos o veem');
    await call('/api/friends/add', 'POST', { username: 'Tomas' }, L.token); await call('/api/friends/accept', 'POST', { username: 'Lia' }, T.token); const ve = async () => (await call('/api/friends', 'GET', null, T.token)).d.friends[0]; assert((await ve()).online);
    assert.strictEqual((await call('/api/privacidade', 'POST', { mostrarOnline: false }, L.token)).d.user.mostrarOnline, false); assert.deepStrictEqual([(await ve()).online, (await ve()).room], [false, '']); assert((await call('/api/admin/stats', 'POST', { username: 'Lia' }, tcAdm)).d.stats.online); ok('estado online escondido dos amigos, não do administrador');
    const apagar = d => call('/api/conta/eliminar', 'POST', d, L.token); assert.strictEqual((await apagar({ username: 'Outra', password: 'senha-de-teste' })).s, 400); assert.strictEqual((await apagar({ username: 'Lia', password: 'errada' })).s, 400); assert.strictEqual((await call('/api/me', 'GET', null, L.token)).s, 200);
    assert.strictEqual((await apagar({ username: 'Lia', password: 'senha-de-teste' })).s, 200); await wait(100); assert.strictEqual((await call('/api/me', 'GET', null, L.token)).s, 401); assert.strictEqual((await call('/api/friends', 'GET', null, T.token)).d.friends.length, 0); assert.strictEqual(de(w, 'sessao').at(-1).ok, false); assert.strictEqual(await app.db.findByName('Lia'), null);
    assert.notStrictEqual((await novo('Lia')).user.uid, L.user.uid); w.close(); await wait(100); ok('eliminar a conta: pede nome e senha, apaga tudo e o UID não volta a ser usado'); }
  { const nivel = (n, tok) => call('/api/admin/nivel', 'POST', { nivel: n }, tok); assert.strictEqual((await nivel('dificil', tr)).s, 403); assert.strictEqual((await nivel('constructor', tcAdm)).s, 400); assert.strictEqual((await nivel('dificil', tcAdm)).d.nivelBots, 'dificil');
    assert(['GERAL', 'RAPIDA'].every(c => rooms.get(c).level === 'dificil')); assert.strictEqual(app.matchmaking.abrir('GERAL', 'GERAL9').level, 'dificil'); rooms.delete('GERAL9'); assert.strictEqual(await app.db.ler('nivelBots'), 'dificil'); ok('nível dos bots das salas abertas: só o administrador, vale para as novas e fica guardado'); }
  const guest = await wsOpen(); await juntar(guest, initR, 'Visitante'); await wait(200); assert.strictEqual(de(wr, 'jogador').find(j => j.nome === 'Visitante').skin, ''); ok('visitante sem conta joga sem skin');
  wa.msgs.length = 0; wr.close(); await wait(300); r = await call('/api/friends', 'GET', null, ta); assert.strictEqual(r.d.friends[0].online, false); assert(de(wa, 'amigosMudaram').length); ok('amigo sai → fica offline e Ana é avisada');
  r = await call('/api/friends/remove', 'POST', { username: 'Rui' }, ta); r = await call('/api/friends', 'GET', null, ta); assert.strictEqual(r.d.friends.length, 0); ok('remover amigo');
  await wait(500); const raw = fs.readFileSync(tmp, 'utf8'); assert(!raw.includes('senha-forte-1') && raw.includes('s1$')); ok('senhas guardadas só em hash (scrypt)');
  r = await call('/api/register', 'POST', 'x'); assert(r.s === 400 || r.s === 200 || r.s === 429); const big = await fetch(base + '/api/login', { method: 'POST', body: 'x'.repeat(10000) }); assert.strictEqual(big.status, 400); ok('corpo gigante recusado');
  { // missões, perfil, classificação e regiões
    r = await call('/api/perfil', 'GET', null, tr); assert(r.s === 200 && r.d.perfil.best_geral === 812 && r.d.perfil.eaten === 6 && r.d.perfil.games === 5, JSON.stringify(r.d));
    assert(r.d.perfil.missoes.lista.length === 3 && r.d.perfil.missoes.lista[0].feito === 3, JSON.stringify(r.d.perfil.missoes)); ok('perfil: estatísticas de todas as salas; as missões só contam a Sala Geral');
    r = await call('/api/classificacao'); assert(r.s === 200 && r.d.lugares.some(x => x.nome === 'Rui' && x.melhor === 812) && !JSON.stringify(r.d).includes('@'), JSON.stringify(r.d)); ok('classificação pública, sem emails');
    assert.deepStrictEqual((await call('/api/regioes')).d.regioes, [{ nome: 'Europa', url: '' }]); ok('uma região por defeito');
    const g = rooms.get('GERAL'), w = await wsOpen(); w.enviar({ autenticar: { token: tr } }); await wait(200); w.enviar({ entrar: { sala: 'GERAL', nome: 'Missoes' } }); await wait(250);
    const p = [...g.players.values()].find(q => q.name === 'Missoes'); p.born = g.agora - 700000; p.peak = 4000; p.eaten = 20; w.enviar({ sair: {} }); await wait(300);
    const aviso = de(w, 'missoes').pop(); assert(aviso && aviso.prontas >= 2, 'aviso: ' + JSON.stringify(aviso)); ok('uma vida na Sala Geral avança as missões e o jogador é avisado');
    r = await call('/api/me', 'GET', null, tr); const m = r.d.user.missoes.lista.find(x => !x.recebida && x.feito >= x.meta), antes = r.d.user.coins;
    const dois = await Promise.all([call('/api/missoes/receber', 'POST', { id: m.id }, tr), call('/api/missoes/receber', 'POST', { id: m.id }, tr)]);
    assert.deepStrictEqual(dois.map(x => x.s).sort(), [200, 409]); assert.strictEqual((await call('/api/me', 'GET', null, tr)).d.user.coins, antes + m.premio); ok('missão recebida uma só vez, mesmo com dois pedidos ao mesmo tempo');
    assert.strictEqual((await call('/api/missoes/receber', 'POST', { id: 'nao-existe' }, tr)).s, 409); assert.strictEqual((await call('/api/missoes/receber', 'POST', { id: m.id })).s, 401); ok('missões: só com sessão e só as de hoje');
    w.close(); }
  console.log('\nTodos os testes de contas passaram (' + n + ').'); app.fechar(); process.exit(0);
})().catch(e => { console.error('FALHOU', e); process.exit(1); });
