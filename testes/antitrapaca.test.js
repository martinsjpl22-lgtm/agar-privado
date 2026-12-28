// Testes anti-trapaça: ritmo de mensagens, limites de ligações e de salas, endereço real, inventário.
import assert from 'node:assert';
import os from 'node:os';
import path from 'node:path';
import { criarServidor } from '../servidor/app.js';
import { Ritmo, MAX_FALTAS } from '../servidor/gateway/limites.js';
import { ipDoCliente } from '../servidor/transporte/ip.js';
import { protocolo, VERSAO } from '../servidor/protocolo.js';
import { abrir, de } from './cliente-ws.js';

let ok = 0; const feito = (...m) => { ok++; console.log('  ✔', ...m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
console.log('Anti-trapaça:');

// ---------- balde de fichas (relógio simulado) ----------
{
  let t = 0; const r = new Ritmo(() => t);
  let negadas = 0;
  for (; t < 60000; t += 40) { if (!r.permite('entrada')) negadas++; if (!r.permite('ejetar')) negadas++; }
  for (; t < 90000; t += 250) for (let i = 0; i < 4; i++) if (!r.permite('dividir')) negadas++;
  assert.strictEqual(negadas, 0); feito('o jogo (entrada e ejeção a 25/s, macro 4× várias vezes por segundo) nunca é limitado');
  const q = new Ritmo(() => t); let aceites = 0;
  for (let i = 0; i < 100; i++) if (q.permite('listarSalas')) aceites++;
  assert.strictEqual(aceites, 6); t += 1000; assert(q.permite('listarSalas') && q.permite('listarSalas') && q.permite('listarSalas') && !q.permite('listarSalas'));
  assert(!q.abusivo); for (let i = 0; i < MAX_FALTAS; i++) q.permite('listarSalas'); assert(q.abusivo); feito('o excesso é ignorado, recupera com o tempo e quem insiste fica marcado');
  const p = new Ritmo(() => t); for (let i = 0; i < 20; i++) assert(p.permite('inventado' + i)); assert(!p.permite('__proto__')); feito('tipos sem limite próprio partilham o mesmo balde');
}

// ---------- endereço real ----------
{
  const req = (h, r = '10.0.0.1') => ({ headers: h, socket: { remoteAddress: r } });
  assert.deepStrictEqual(ipDoCliente(req({ 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '5.6.7.8' }), false), { ip: '10.0.0.1', fiavel: true });
  assert.deepStrictEqual(ipDoCliente(req({ 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9, 10.1.1.1' }), true), { ip: '1.2.3.4', fiavel: true });
  assert.deepStrictEqual(ipDoCliente(req({ 'x-forwarded-for': '9.9.9.9, 10.1.1.1' }), true), { ip: '10.1.1.1', fiavel: false });
  assert.deepStrictEqual(ipDoCliente(req({}), true), { ip: '10.0.0.1', fiavel: false });
  feito('sem proxy ignora cabeçalhos; no Render usa o endereço escrito pela Cloudflare e só esse conta para limites');
}

(async () => {
  const app = criarServidor({ porta: 0, tickHz: 25, envioHz: 25, botsGeral: 3, segredo: 'teste', admins: new Set(), databaseUrl: '', maxPorIp: 6, dataFile: path.join(os.tmpdir(), 'fish-trapaca-' + process.pid + '.json') });
  await app.pronto; await new Promise(res => app.server.listen(0, res));
  const port = app.server.address().port, base = 'http://127.0.0.1:' + port, rooms = app.no.salas;
  const fechou = (ws, ms = 1500) => new Promise(res => { if (ws.readyState === 3) return res(true); ws.addEventListener('close', () => res(true)); setTimeout(() => res(false), ms); });
  const pedir = async (rota, corpo, token) => (await fetch(base + rota, { method: 'POST', headers: token ? { Authorization: 'Bearer ' + token } : {}, body: JSON.stringify(corpo) })).json();
  const fecharTodos = async lista => { lista.forEach(w => w.close()); await wait(150); };

  // limite de ligações por endereço
  const seis = []; for (let i = 0; i < 6; i++) seis.push(await abrir(port));
  await assert.rejects(abrir(port)); seis.pop().close(); await wait(100); seis.push(await abrir(port));
  await fecharTodos(seis); feito('no máximo N ligações por endereço (6 neste teste); ao fechar uma, volta a haver lugar');

  // mensagem maior que o limite
  const g = await abrir(port); g.send(new Uint8Array(5000)); assert(await fechou(g)); feito('mensagem com mais de 4 KB fecha a ligação');

  // ritmo: o excesso é ignorado; insistir fecha a ligação
  const l = await abrir(port); await wait(100);
  for (let i = 0; i < 60; i++) l.enviar({ listarSalas: {} }); await wait(300);
  assert(de(l, 'listaSalas').length <= 7 && l.readyState === 1); feito('60 pedidos de salas de uma vez → só', de(l, 'listaSalas').length, 'respostas');
  l.close();
  const insiste = await abrir(port); await wait(100);
  for (let k = 0; k < 4 && insiste.readyState === 1; k++) { for (let i = 0; i < 120; i++) insiste.enviar({ listarSalas: {} }); await wait(1100); }
  assert(await fechou(insiste)); assert.strictEqual(app.contadores.cortadas, 1); feito('quem insiste (abaixo do limite de inundação) é desligado; ignoradas:', app.contadores.ignoradas);
  const inunda = await abrir(port); await wait(100);
  for (let i = 0; i < 200; i++) inunda.enviar({ entrada: { dx: 1, dy: 1 } });
  assert(await fechou(inunda)); assert.strictEqual(app.contadores.cortadas, 2); feito('mais de 150 mensagens num segundo corta logo');

  // nomes herdados de Object não são níveis
  const h = await abrir(port); h.enviar({ entrar: { criar: true, nivel: 'constructor', nome: 'H' } }); await wait(200);
  const sala = rooms.get(de(h, 'entrou')[0].sala); assert.strictEqual(sala.level, 'normal');
  h.enviar({ configurarSala: { nivel: '__proto__' } }); await wait(150); assert.strictEqual(sala.level, 'normal');
  h.enviar({ usarPoder: { poder: 'constructor' } }); await wait(100); assert.strictEqual(h.readyState, 1); h.close(); feito('nível e poder só aceitam valores da lista');

  // salas vazias por endereço
  for (let i = 0; i < 6; i++) { const c = await abrir(port); c.enviar({ entrar: { criar: true, nome: 'S' + i } }); await wait(120); c.close(); await wait(80); }
  const vazias = [...rooms.values()].filter(s => !s.permanente && !s.humans()).length;
  assert(vazias <= 3, 'vazias ' + vazias); feito('criar salas sem parar deixa no máximo 3 vazias');

  // conta: duas compras ao mesmo tempo não se atropelam
  const reg = await pedir('/api/register', { email: 't@exemplo.pt', username: 'trapaca', password: 'segredo123' });
  await app.db.addCoins(reg.user.id, 10000);
  await Promise.all([pedir('/api/skin/buy', { id: 'jato' }, reg.token), pedir('/api/skin/buy', { id: 'bolha' }, reg.token)]);
  let u = await app.db.findById(reg.user.id);
  assert.strictEqual(u.coins, 10300 - 200 - 250); assert(u.owned.includes('p:jato:1') && u.owned.includes('p:bolha:1'), u.owned.join()); feito('duas compras em simultâneo: ficam os dois poderes e o preço certo');

  // uma unidade de poder não se usa em dois separadores
  const sessao = async nome => { const w = await abrir(port, { ola: false }); w.enviar({ ola: { versao: VERSAO, token: reg.token } }); await wait(150); return w; };
  const t1 = await sessao(), t2 = await sessao();
  t1.enviar({ entrar: { criar: true, nome: 'um' } }); await wait(200);
  t2.enviar({ entrar: { sala: de(t1, 'entrou')[0].sala, nome: 'dois' } }); await wait(200);
  t1.enviar({ usarPoder: { poder: 'jato' } }); t2.enviar({ usarPoder: { poder: 'jato' } }); await wait(400);
  assert.strictEqual(de(t1, 'poder').length + de(t2, 'poder').length, 1);
  u = await app.db.findById(reg.user.id); assert(!u.owned.some(x => x.startsWith('p:jato')), u.owned.join()); feito('um só jato não se gasta duas vezes em dois separadores');

  t1.close(); t2.close(); await wait(100); app.fechar();
  console.log('Todos os testes anti-trapaça passaram (' + ok + ').');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
