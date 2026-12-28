// Testes da codificação das mensagens: o nosso codificador contra a biblioteca oficial (protobufjs),
// nos dois sentidos, para todas as mensagens do .proto, e entradas estragadas.
import assert from 'node:assert';
import fs from 'node:fs';
import protobuf from 'protobufjs';
import { carregar } from '../partilhado/pb.js';
import { criarRng } from '../servidor/jogo/rng.js';

const fonte = fs.readFileSync(new URL('../proto/jogo.proto', import.meta.url), 'utf8');
const nosso = carregar(fonte), oficial = protobuf.parse(fonte).root;
let ok = 0; const t = (n, f) => { f(); ok++; console.log('  ✔', n); };
const rnd = criarRng(42), de = l => l[(rnd() * l.length) | 0];
const EXEMPLOS = {
  uint32: () => de([0, 1, 127, 128, 16383, 16384, 10600, 225000, 4294967295]),
  sint32: () => de([0, -1, 1, -64, 64, -8192, 8192, -2147483648, 2147483647]),
  bool: () => de([true, false]),
  string: () => de(['', 'Ana', 'Zé 🐟', 'x'.repeat(200)]),
  float: () => de([0, 1.5, -2.25]), double: () => de([0, Math.PI, -1e300]),
};
function gerar(tipo, escolha) {
  const o = {}, grupos = {};
  for (const c of tipo.campos) {
    if (c.oneof) { (grupos[c.oneof] ||= []).push(c); continue; }
    if (c.opcional && rnd() < 0.4) continue;
    const um = () => (c.msg ? gerar(c.msg) : EXEMPLOS[c.tipo]());
    o[c.nome] = c.repetido ? Array.from({ length: (rnd() * 4) | 0 }, um) : um();
  }
  for (const [g, campos] of Object.entries(grupos)) { const c = campos.find(x => x.nome === escolha) || de(campos); o[c.nome] = c.msg ? gerar(c.msg) : EXEMPLOS[c.tipo](); o[g] = c.nome; }
  return o;
}
// tira o que cada biblioteca representa de forma diferente (ausentes como null; marcadores dos "optional")
const limpar = v => (Array.isArray(v) ? v.map(limpar) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== null && x !== undefined && !k.startsWith('_')).map(([k, x]) => [k, limpar(x)])) : v);

console.log('Protocolo:');
t('todas as mensagens: ida e volta nos dois sentidos com a biblioteca oficial', () => {
  for (const [nome, tipo] of nosso.tipos) {
    const T = oficial.lookupType('fishio.' + nome), escolhas = tipo.campos.filter(c => c.oneof).map(c => c.nome);
    for (const escolha of escolhas.length ? escolhas : ['']) for (let i = 0; i < 25; i++) {
      const obj = gerar(tipo, escolha), lerOficial = b => limpar(T.toObject(T.decode(b), { defaults: true, arrays: true, oneofs: true }));
      const meus = nosso.codificar(nome, obj), deles = T.encode(T.fromObject(obj)).finish();
      const esperado = lerOficial(deles);
      assert.deepStrictEqual(lerOficial(meus), esperado, nome + ': o oficial lê o que escrevemos');
      assert.deepStrictEqual(limpar(nosso.descodificar(nome, deles)), esperado, nome + ': lemos o que o oficial escreve');
      assert.deepStrictEqual(limpar(nosso.descodificar(nome, meus)), esperado, nome + ': ida e volta');
    }
  }
});
t('tamanho à frente: várias mensagens na mesma trama', () => {
  const a = nosso.codificarTrama('DoCliente', { dividir: {} }), b = nosso.codificarTrama('DoCliente', { entrada: { dx: -300, dy: 5000 } });
  const junta = new Uint8Array(a.length + b.length); junta.set(a); junta.set(b, a.length);
  assert.deepStrictEqual(nosso.descodificarTramas('DoCliente', junta).map(m => m.msg), ['dividir', 'entrada']);
  const grande = { erro: { mensagem: 'y'.repeat(20000), codigo: '' } }; assert.strictEqual(nosso.descodificarTramas('DoServidor', nosso.codificarTrama('DoServidor', grande))[0].erro.mensagem.length, 20000);
});
t('entradas estragadas dão erro (nunca ficam presas nem lêem fora da mensagem)', () => {
  const boa = nosso.codificarTrama('DoCliente', { entrar: { sala: 'GERAL', nome: 'Ana' } });
  for (let n = 1; n < boa.length; n++) assert.throws(() => nosso.descodificarTramas('DoCliente', boa.subarray(0, n)), /proto/);
  assert.throws(() => nosso.descodificarTramas('DoCliente', new Uint8Array([0xff, 0xff, 0xff, 0xff, 0xff, 0x01])), /proto/); // tamanho impossível
  assert.throws(() => nosso.descodificar('DoCliente', new Uint8Array([0x32, 0x7f])), /proto/); // diz ter 127 bytes e não tem
  for (let i = 0; i < 5000; i++) { const lixo = new Uint8Array((rnd() * 30) | 0).map(() => (rnd() * 256) | 0); try { nosso.descodificarTramas('DoCliente', lixo); } catch (e) { assert(/proto/.test(e.message), e.message); } }
});
t('campos desconhecidos (versões novas) são ignorados', () => {
  const novo = carregar(fonte.replace('message Dividir {}', 'message Dividir { uint32 futuro = 9; string outro = 10; double mais = 11; }'));
  const b = novo.codificar('DoCliente', { dividir: { futuro: 300, outro: 'abc', mais: 2.5 } });
  assert.deepStrictEqual(nosso.descodificar('DoCliente', b), { msg: 'dividir', dividir: {} });
});
t('o instantâneo binário é bem mais pequeno do que em JSON', () => {
  const s = { tick: 100, tempo: 1004000, celulas: Array.from({ length: 80 }, (_, i) => ({ id: 4000 + i, jogador: 900 + i, x: 5000 + i, y: 6000 - i, massa10: 1234 + i, estados: 0 })), plantonFora: Array.from({ length: 20 }, (_, i) => 3000 + i) };
  const bin = nosso.codificarTrama('DoServidor', { instantaneo: s }).length, json = JSON.stringify({ t: 's', c: s.celulas.map(c => [c.id, c.jogador, c.x, c.y, c.massa10 / 10, 0]), pr: s.plantonFora }).length;
  assert(bin < json * 0.75, bin + ' / ' + json);
});
console.log('\nTodos os testes do protocolo passaram (' + ok + ').');
