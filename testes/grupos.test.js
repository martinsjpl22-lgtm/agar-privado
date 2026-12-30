// Grupos (parties): código, lista em direto, líder, voltar após cair a ligação e partida em conjunto.
import assert from 'node:assert';
import os from 'node:os';
import path from 'node:path';
import { criarServidor } from '../servidor/app.js';
import { Grupos, MAX_MEMBROS, GRACA_MS } from '../servidor/salas/grupos.js';
import { abrir, de } from './cliente-ws.js';

let ok = 0; const feito = (...m) => { ok++; console.log('  ✔', ...m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
console.log('Grupos:');

{ // relógio simulado
  let t = 0; const g = new Grupos({ agora: () => t });
  const sessao = () => { const s = { msgs: [], grupo: null, responder: m => s.msgs.push(m.grupo) }; return s; };
  const a = sessao(), b = sessao(); g.criar(a, 'Ana'); const codigo = a.msgs.at(-1).codigo;
  assert(/^[A-HJ-NP-Z2-9]{6}$/.test(codigo)); assert.strictEqual(g.entrar(b, codigo.toLowerCase(), 'Rui'), undefined);
  assert.strictEqual(g.entrar(sessao(), 'ZZZZZZ', 'x'), 'Esse grupo não existe.');
  for (let i = 2; i < MAX_MEMBROS; i++) g.entrar(sessao(), codigo, 'm' + i);
  assert.strictEqual(g.entrar(sessao(), codigo, 'a mais'), 'O grupo está cheio.'); feito('código de 6 letras, sem maiúsculas obrigatórias; no máximo', MAX_MEMBROS);
  g.desligou(a); assert(a.grupo === null && b.msgs.at(-1).membros[0].ausente && b.msgs.at(-1).membros[0].lider);
  t += GRACA_MS - 1; g.limpar(); assert.strictEqual(b.msgs.at(-1).membros.length, MAX_MEMBROS);
  t += 2; g.limpar(); const ult = b.msgs.at(-1); assert.strictEqual(ult.membros.length, MAX_MEMBROS - 1); assert(ult.membros.find(m => m.id === ult.eu).lider);
  feito('quem cai guarda o lugar 60 s; depois sai e a liderança passa ao seguinte');
  const s = new Grupos({ agora: () => t }), c = sessao(); s.criar(c, 'C'); s.desligou(c); t += GRACA_MS + 1; s.limpar(); assert.strictEqual(s.mapa.size, 0); feito('grupo sem ninguém desaparece');
}

(async () => {
  const app = criarServidor({ porta: 0, tickHz: 25, envioHz: 25, botsGeral: 4, segredo: 'teste', admins: new Set(), databaseUrl: '', dataFile: path.join(os.tmpdir(), 'fish-grupos-' + process.pid + '.json') });
  await app.pronto; await new Promise(res => app.server.listen(0, res));
  const port = app.server.address().port, ult = ws => de(ws, 'grupo').at(-1);
  const a = await abrir(port), b = await abrir(port);
  a.enviar({ grupoCriar: { nome: 'Ana' } }); await wait(150);
  const codigo = ult(a).codigo; assert(codigo && ult(a).membros.length === 1 && ult(a).membros[0].lider);
  b.enviar({ grupoEntrar: { codigo, nome: 'Rui' } }); await wait(150);
  assert.deepStrictEqual(ult(a).membros.map(m => m.nome), ['Ana', 'Rui']); assert.strictEqual(ult(b).codigo, codigo); feito('convite por código; a lista chega a todos');

  b.enviar({ grupoIniciar: { modo: 'classico' } }); await wait(150);
  assert.strictEqual(de(b, 'erro').at(-1).codigo, 'grupo'); assert.strictEqual(de(b, 'entrou').length, 0); feito('só o líder começa');

  a.enviar({ grupoIniciar: { modo: 'relampago' } }); await wait(300);
  const ea = de(a, 'entrou').at(-1), eb = de(b, 'entrou').at(-1);
  assert(ea && eb && ea.sala === eb.sala && ea.modo === 'relampago' && /^\d{4}$/.test(ea.sala) && !ea.publica); assert.strictEqual(eb.anfitriao, ea.id); feito('o líder leva o grupo para a mesma sala nova (', ea.sala, ') e fica anfitrião');

  a.enviar({ grupoIniciar: { modo: 'classico' } }); await wait(300); const nova = de(a, 'entrou').at(-1).sala;
  assert(nova !== ea.sala && de(b, 'entrou').at(-1).sala === nova && ult(b).sala === nova); assert.strictEqual(app.no.salas.get(ea.sala).humans(), 0); feito('começar outra leva todos para uma sala nova; saem da anterior');

  const { chave, eu } = ult(b); b.close(); await wait(200);
  assert(ult(a).membros[1].ausente); const b2 = await abrir(port); b2.enviar({ grupoEntrar: { codigo, nome: 'Rui', chave } }); await wait(200);
  assert(ult(a).membros.length === 2 && !ult(a).membros[1].ausente && ult(b2).eu === eu); feito('depois de cair a ligação volta ao mesmo lugar com a chave');

  a.enviar({ grupoSair: {} }); await wait(200);
  assert.strictEqual(ult(a).codigo, ''); assert(ult(b2).membros.length === 1 && ult(b2).membros[0].lider); feito('o líder sai e o outro passa a líder');

  a.close(); b2.close(); await wait(100); app.fechar();
  console.log('Todos os testes de grupos passaram (' + ok + ').'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
