// Grupos (parties): código, lista em direto, voltar após cair a ligação e ficar todos na mesma sala.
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
  g.desligou(a); assert(a.grupo === null && b.msgs.at(-1).membros[0].ausente);
  t += GRACA_MS - 1; g.limpar(); assert.strictEqual(b.msgs.at(-1).membros.length, MAX_MEMBROS);
  t += 2; g.limpar(); const ult = b.msgs.at(-1); assert.strictEqual(ult.membros.length, MAX_MEMBROS - 1);
  feito('quem cai guarda o lugar 60 s; depois sai');
  const s = new Grupos({ agora: () => t }), c = sessao(); s.criar(c, 'C'); s.desligou(c); t += GRACA_MS + 1; s.limpar(); assert.strictEqual(s.mapa.size, 0); feito('grupo sem ninguém desaparece');
}

(async () => {
  const app = criarServidor({ porta: 0, tickHz: 25, envioHz: 25, botsGeral: 4, segredo: 'teste', admins: new Set(), databaseUrl: '', dataFile: path.join(os.tmpdir(), 'fish-grupos-' + process.pid + '.json') });
  await app.pronto; await new Promise(res => app.server.listen(0, res));
  const port = app.server.address().port, ult = ws => de(ws, 'grupo').at(-1);
  const a = await abrir(port), b = await abrir(port);
  a.enviar({ grupoCriar: { nome: 'Ana' } }); await wait(150);
  const codigo = ult(a).codigo; assert(codigo && ult(a).membros.length === 1);
  b.enviar({ grupoEntrar: { codigo, nome: 'Rui' } }); await wait(150);
  assert.deepStrictEqual(ult(a).membros.map(m => m.nome), ['Ana', 'Rui']); assert.strictEqual(ult(b).codigo, codigo); feito('convite por código; a lista chega a todos');

  const geral = app.no.salas.get('GERAL'), encher = n => { while (geral.ocupados() < n) geral.addHuman(() => true, 'x', ''); }, onde = ws => de(ws, 'entrou').at(-1).sala, joga = async (ws, sala) => { ws.enviar({ sair: {} }); ws.enviar({ entrar: { sala, nome: 'x' } }); await wait(200); return onde(ws); };
  assert.strictEqual(de(a, 'entrou').length, 0); feito('criar ou entrar num grupo não entra em jogo');
  encher(59); const so = await abrir(port); assert.strictEqual(await joga(a, 'GERAL'), 'GERAL2'); assert.deepStrictEqual(ult(b).membros.map(m => m.sala), ['GERAL', '']);
  assert.strictEqual(await joga(so, 'GERAL'), 'GERAL'); assert.strictEqual(await joga(b, 'GERAL'), 'GERAL2'); assert(de(b, 'entrou').at(-1).geral && app.no.salas.get('GERAL2').isDefault); feito('só há lugar para um: o grupo vai junto para outra sala; quem está sozinho fica com a vaga');
  assert.strictEqual(await joga(a, 'RAPIDA'), 'RAPIDA'); assert.strictEqual(await joga(b, 'RAPIDA'), 'RAPIDA'); const amigo = await abrir(port); amigo.enviar({ entrar: { sala: 'GERAL', nome: 'y', exata: true } }); await wait(150); assert(/cheia/.test(de(amigo, 'erro')[0].mensagem)); feito('no Relâmpago também; ir ter com um amigo a uma sala cheia dá erro');
  so.close(); amigo.close();

  const { chave, eu } = ult(b); b.close(); await wait(200);
  assert(ult(a).membros[1].ausente); const b2 = await abrir(port); b2.enviar({ grupoEntrar: { codigo, nome: 'Rui', chave } }); await wait(200);
  assert(ult(a).membros.length === 2 && !ult(a).membros[1].ausente && ult(b2).eu === eu); feito('depois de cair a ligação volta ao mesmo lugar com a chave');

  a.enviar({ grupoSair: {} }); await wait(200);
  assert.strictEqual(ult(a).codigo, ''); assert.strictEqual(ult(b2).membros.length, 1); feito('quem sai desaparece da lista dos outros');

  a.close(); b2.close(); await wait(100); app.fechar();
  console.log('Todos os testes de grupos passaram (' + ok + ').'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
