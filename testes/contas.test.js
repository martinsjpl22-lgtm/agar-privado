// Testes de contas, skins, amigos, presença, sessões (JWT) e papéis.
import assert from 'node:assert';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { FileDb, PgDb } from '../servidor/contas/db.js';
import * as D from '../servidor/contas/diaria.js';
import { assinar } from '../servidor/contas/jwt.js';
import { coinsFor } from '../servidor/jogo/constantes.js';
import { criarServidor } from '../servidor/app.js';
import { contratoDb } from './contrato-db.js';
import * as missoes from '../servidor/contas/missoes.js';
import { lerRegioes } from '../servidor/contas/api.js';
import { abrir, de } from './cliente-ws.js';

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
    assert.deepStrictEqual(lerRegioes('Europa|;América|wss://us.exemplo.com/;má|http://x'), [{ nome: 'Europa', url: '' }, { nome: 'América', url: 'wss://us.exemplo.com' }]); ok('regiões: só endereços ws(s) entram'); }
  console.log('API + WebSocket:');
  const app = criarServidor({ porta: 0, tickHz: 25, envioHz: 25, botsGeral: 23, segredo: 'teste-secreto', admins: new Set(['chefe@ex.pt']), databaseUrl: '', dataFile: tmp });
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
  wa.enviar({ autenticar: { token: ta } }); wr.enviar({ autenticar: { token: tr } }); await wait(300);
  assert(de(wa, 'sessao')[0].ok && de(wr, 'sessao')[0].ok); const w2 = await wsOpen(); w2.enviar({ autenticar: { token: 'lixo' } }); await wait(150); assert.strictEqual(de(w2, 'sessao')[0].ok, false); ok('autenticação no WebSocket (token válido e inválido)');
  wr.msgs.length = 0; r = await call('/api/friends/accept', 'POST', { username: 'Ana' }, tr); assert.strictEqual(r.d.status, 'accepted'); await wait(200);
  assert(de(wa, 'amigosMudaram').length && de(wr, 'amigosMudaram').length); ok('aceitar → ambos recebem aviso em tempo real');
  r = await call('/api/friends', 'GET', null, ta); assert(r.d.friends[0].username === 'Rui' && r.d.friends[0].online === true && r.d.friends[0].room === ''); ok('amigo aparece online');
  wa.msgs.length = 0; wr.enviar({ entrar: { criar: true, bots: 0 } }); await wait(300);
  const initR = de(wr, 'entrou')[0]; assert(/^\d{4}$/.test(initR.sala)); assert(de(wa, 'amigosMudaram').length); r = await call('/api/friends', 'GET', null, ta); assert.strictEqual(r.d.friends[0].room, initR.sala); ok('amigo entra numa sala → Ana vê o código da sala');
  assert(rooms.get(initR.sala).players.get(initR.id).name === 'Rui'); ok('sem nickname usa o nome da conta');
  wa.enviar({ entrar: { sala: initR.sala, nome: 'Ana' } }); await wait(300);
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
  { const rm = rooms.get(initR.sala), cnt = () => [...rm.players.values()].filter(q => q.minion).length;
    wa.msgs.length = 0; wa.enviar({ servos: { ligado: true, modo: 'track' } }); await wait(200); assert(!de(wa, 'estadoServos').length && cnt() === 0); ok('jogador normal não consegue ligar bots de administrador');
    const wc = await wsOpen(); wc.enviar({ autenticar: { token: tcAdm } }); await wait(200); wc.enviar({ entrar: { sala: initR.sala } }); await wait(250);
    wc.enviar({ servos: { ligado: true, modo: 'shooter' } }); await wait(250); assert.deepStrictEqual(de(wc, 'estadoServos').pop(), { ligado: true, modo: 'shooter', n: 40 }); assert.strictEqual(cnt(), 40);
    wc.enviar({ servos: { modo: 'feed' } }); await wait(200); assert(de(wc, 'estadoServos').pop().modo === 'feed' && cnt() === 40);
    wc.close(); await wait(300); assert.strictEqual(cnt(), 0); ok('administrador liga 40 bots, muda o modo, e os bots saem com ele'); }
  { const rm = rooms.get(initR.sala), cnt = () => [...rm.players.values()].filter(q => q.minion).length;
    const wd = await wsOpen(); wd.enviar({ autenticar: { token: tcAdm } }); await wait(200); wd.enviar({ entrar: { sala: initR.sala } }); await wait(250);
    assert.deepStrictEqual(de(wd, 'estadoServos').pop(), { ligado: true, modo: 'feed', n: 40 }); assert.strictEqual(cnt(), 40);
    ok('administrador volta a entrar: os bots ligam-se sozinhos (ficou guardado na conta)');
    wd.enviar({ servos: { ligado: false } }); await wait(200); wd.close(); await wait(200); assert.strictEqual(cnt(), 0); }
  { const rm = rooms.get(initR.sala), cnt = () => [...rm.players.values()].filter(q => q.minion).length;
    let r = await call('/api/servos', 'POST', { ligado: true, modo: 'track' }, tr); assert.strictEqual(r.s, 403); ok('só administrador liga bots por /api/servos');
    const we = await wsOpen(); we.enviar({ autenticar: { token: tcAdm } }); await wait(200); we.enviar({ entrar: { sala: initR.sala } }); await wait(250);
    we.msgs.length = 0;
    r = await call('/api/servos', 'POST', { ligado: true, modo: 'farm' }, tcAdm); assert.deepStrictEqual(r.d, { ligado: true, modo: 'farm' }); await wait(200);
    assert.strictEqual(cnt(), 40); assert.deepStrictEqual(de(we, 'estadoServos').pop(), { ligado: true, modo: 'farm', n: 40 });
    ok('/api/servos liga os bots já na sala onde o administrador está, sem precisar do WebSocket');
    r = await call('/api/servos', 'GET', null, tcAdm); assert.deepStrictEqual(r.d, { ligado: true, modo: 'farm' }); ok('/api/servos devolve o estado guardado');
    r = await call('/api/servos', 'POST', { ligado: false }, tcAdm); await wait(200); assert.strictEqual(cnt(), 0);
    we.close(); await wait(200); }
  { const rm = rooms.get(initR.sala), minsOf = oid => [...rm.players.values()].filter(q => q.minion && q.owner === oid).length;
    const ridRui = de(wr, 'entrou').pop().id; wr.msgs.length = 0; // o Rui já está nesta sala desde antes
    let r = await call('/api/admin/bots', 'POST', { username: 'Rui', permitido: true }, tcAdm); assert.strictEqual(r.d.botAccess, true);
    r = await call('/api/servos', 'POST', { ligado: true, modo: 'track' }, tr); assert.deepStrictEqual(r.d, { ligado: true, modo: 'track' }); await wait(200);
    assert.deepStrictEqual(de(wr, 'estadoServos').pop(), { ligado: true, modo: 'track', n: 40 }); assert.strictEqual(minsOf(ridRui), 40);
    ok('administrador autoriza o Rui a comandar os seus próprios bots (aplica-se logo, sem sair da sala), sem o tornar administrador');
    const wadm = await wsOpen(); wadm.enviar({ autenticar: { token: tcAdm } }); await wait(200); wadm.enviar({ entrar: { sala: initR.sala } }); await wait(250);
    const ridAdm = de(wadm, 'entrou').pop().id;
    wadm.enviar({ servos: { ligado: true, modo: 'feed' } }); await wait(200);
    assert.strictEqual(minsOf(ridRui), 40); assert.strictEqual(minsOf(ridAdm), 40);
    ok('cada um tem os seus 40 bots, independentes dos do outro');
    r = await call('/api/admin/bots', 'POST', { username: 'Rui', permitido: false }, tcAdm); await wait(200);
    assert.strictEqual(minsOf(ridRui), 0); assert.strictEqual(minsOf(ridAdm), 40);
    assert.strictEqual((await call('/api/servos', 'GET', null, tr)).s, 403);
    wr.msgs.length = 0; wr.enviar({ servos: { ligado: true, modo: 'track' } }); await wait(200);
    assert(!de(wr, 'estadoServos').length && minsOf(ridRui) === 0);
    ok('revogar tira a autorização e desliga os bots do Rui na hora; o administrador continua com os seus');
    wadm.enviar({ servos: { ligado: false } }); await wait(200); wadm.close(); await wait(200); }
  { const pu = await wsOpen(), pr = await wsOpen(), q = await wsOpen();
    pu.enviar({ entrar: { criar: true, publica: true, bots: 0, nome: 'P' } }); pr.enviar({ entrar: { criar: true, bots: 0, nome: 'R' } }); await wait(300);
    const cu = de(pu, 'entrou')[0], cr = de(pr, 'entrou')[0]; assert(/^\d{4}$/.test(cu.sala) && /^\d{4}$/.test(cr.sala) && cu.publica === true && cr.publica === false);
    q.enviar({ listarSalas: {} }); await wait(200); const lst = de(q, 'listaSalas')[0].salas; assert(lst.some(x => x.codigo === cu.sala && x.jogadores === 1) && !lst.some(x => x.codigo === cr.sala)); ok('salas públicas aparecem na lista, as privadas não (código de 4 dígitos)');
    q.enviar({ entrar: { sala: cr.sala, nome: 'Q' } }); await wait(200); assert(de(q, 'entrou').length === 1); ok('sala privada: entra-se com o código'); q.close(); pu.close(); pr.close(); }
  const guest = await wsOpen(); guest.enviar({ entrar: { sala: initR.sala, nome: 'Visitante' } }); await wait(200); assert.strictEqual(de(wr, 'jogador').find(j => j.nome === 'Visitante').skin, ''); ok('visitante sem conta joga sem skin');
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
