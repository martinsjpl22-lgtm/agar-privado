// Testes de carga: a sala CARGA, a API de administrador e a ferramenta que finge jogadores.
import assert from 'node:assert';
import fs from 'node:fs';
import { criarServidor } from '../servidor/app.js';
import { correrCarga } from '../ferramentas/carga.js';
import { abrir, de } from './cliente-ws.js';

const ficheiro = '/tmp/fishio-carga-' + process.pid + '.json';
const app = criarServidor({ porta: 0, tickHz: 25, envioHz: 25, botsGeral: 5, segredo: 'x', admins: new Set(['chefe@x.pt']), databaseUrl: '', dataFile: ficheiro, maxPorIp: 100 });
await app.pronto; await new Promise(r => app.server.listen(0, r));
const porta = app.server.address().port, base = 'http://127.0.0.1:' + porta;
const espera = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const ok = m => { n++; console.log('  ✔', m); };
const pedir = async (path, { token, corpo } = {}) => {
  const r = await fetch(base + path, { method: corpo ? 'POST' : 'GET', body: corpo && JSON.stringify(corpo), headers: token ? { Authorization: 'Bearer ' + token } : {} });
  return { status: r.status, d: await r.json() };
};
const conta = async (email, username) => (await pedir('/api/register', { corpo: { email, username, password: 'senha-forte-1' } })).d.token;
console.log('Carga:');
try {
  const chefe = await conta('chefe@x.pt', 'Chefe'), outro = await conta('outro@x.pt', 'Outro');

  assert.strictEqual((await pedir('/api/admin/servidor')).status, 401);
  assert.strictEqual((await pedir('/api/admin/servidor', { token: outro })).status, 403);
  assert.strictEqual((await pedir('/api/admin/carga', { token: outro, corpo: { bots: 50 } })).status, 403);
  assert.strictEqual(app.no.obter('CARGA'), undefined); ok('medidas e carga só para administradores (confirmado no servidor)');

  for (const bots of [-1, 501, 1.5, 'muitos']) assert.strictEqual((await pedir('/api/admin/carga', { token: chefe, corpo: { bots } })).status, 400, String(bots));
  const r = await pedir('/api/admin/carga', { token: chefe, corpo: { bots: 200 } });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.d.carga.bots, 200); assert.ok(r.d.carga.restam > 290);
  await espera(600);
  const m = (await pedir('/api/admin/servidor', { token: chefe })).d;
  assert.ok(m.passoP99 > 0 && m.passoP99 < 1000); assert.ok(m.memoriaMB > 0); assert.strictEqual(m.orcamentoMs, 40);
  assert.ok(m.salas.find(s => s.codigo === 'CARGA' && s.ativa && s.celulas >= 200)); ok('a sala de carga simula 200 bots sem jogadores e aparece nas medidas');

  const visita = await abrir(porta); visita.enviar({ entrar: { sala: 'carga', nome: 'Curioso' } }); await espera(250);
  assert.strictEqual(de(visita, 'entrou').length, 0); assert.ok(de(visita, 'erro').length); ok('quem não é administrador não entra na sala de carga');
  visita.close();
  const ws = await abrir(porta); ws.enviar({ autenticar: { token: chefe } }); ws.enviar({ entrar: { sala: 'CARGA', nome: 'Chefe' } }); await espera(400);
  assert.strictEqual(de(ws, 'entrou')[0].sala, 'CARGA');
  assert.strictEqual((await pedir('/api/admin/carga', { token: chefe, corpo: { bots: 0 } })).d.carga.bots, 0); await espera(200);
  assert.strictEqual(app.no.obter('CARGA'), undefined); assert.strictEqual(de(ws, 'entrou').at(-1).sala, 'GERAL'); ok('desligar apaga a sala e leva quem lá estava para a Geral');
  ws.close();

  const res = await correrCarga({ url: 'ws://127.0.0.1:' + porta + '/ws', clientes: 6, segundos: 2, porSala: 3, bots: 2 });
  assert.strictEqual(res.dentro, 6); assert.strictEqual(res.caidos, 0); assert.deepStrictEqual(res.erros, {});
  assert.ok(res.estadosPorSegundo > 15, 'estados ' + res.estadosPorSegundo); assert.ok(res.kbPorSegundo > 0); ok('a ferramenta mete 6 jogadores em 2 salas e mede estados, tráfego e ping');
  console.log('Todos os testes de carga passaram (' + n + ').');
} finally { app.fechar(); setTimeout(() => fs.rmSync(ficheiro, { force: true }), 100); }
