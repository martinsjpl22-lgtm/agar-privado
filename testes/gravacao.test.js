// A gravação dos replays: janela de 15 s e o plâncton que se via em cada ponta.
import assert from 'node:assert';
import { Gravacao } from '../public/js/gravacao.js';

const s = (tempo, novo = [], fora = []) => ({ tempo, plantonNovo: novo.map(id => ({ id, x: id, y: id, cor: 0 })), plantonFora: fora });
const ids = m => [...m.keys()].sort();
let n = 0; const ok = m => { n++; console.log('  ✔', m); };
console.log('Replays:');
const g = new Gravacao(1000);
g.gravar(s(0, [1, 2])); g.gravar(s(500, [3], [1])); g.gravar(s(1000, [4]));
assert.strictEqual(g.copiar().estados.length, 3); assert.strictEqual(g.copiar().planton.size, 0);
g.gravar(s(1600, [], [2]));
const c = g.copiar();
assert.deepStrictEqual(c.estados.map(e => e.tempo), [1000, 1600]); assert.deepStrictEqual(ids(c.planton), [2, 3]); ok('a janela desliza e sabe o plâncton que se via no início');
assert.deepStrictEqual(ids(g.agora), [3, 4]); ok('e o que se vê agora, para voltar ao presente');
g.gravar(s(3000)); assert.strictEqual(c.estados.length, 2); assert.deepStrictEqual(ids(c.planton), [2, 3]); ok('a cópia não muda com os estados novos');
g.limpar(); assert.strictEqual(g.copiar().estados.length + g.agora.size, 0); ok('mudar de sala apaga tudo');
console.log('Todos os testes de replays passaram (' + n + ').');
