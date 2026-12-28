// Interpolação do cliente (public/js/interpolacao.js), sem browser.
import assert from 'node:assert';
import { Interpolador } from '../public/js/interpolacao.js';

let ok = 0; const feito = m => { ok++; console.log('  ✔ ' + m); };
const PASSO = 40, VEL = 0.5; // um corpo que anda 0,5 unidades por ms
const inst = tempo => ({ tempo, x: tempo * VEL });

// corre uma simulação: instantâneos a cada 40 ms chegam com o atraso dado; desenha-se a 60 imagens/s
function correr(atrasoDe, n = 200) {
  const it = new Interpolador(25), chegadas = [];
  for (let i = 0; i < n; i++) { const tempo = 1000 + i * PASSO; chegadas.push({ quando: i * PASSO + atrasoDe(i), s: inst(tempo) }); }
  chegadas.sort((a, b) => a.quando - b.quando);
  const aplicados = [], xs = [], extras = [];
  for (let agora = 0; agora < n * PASSO; agora += 1000 / 60) {
    while (chegadas.length && chegadas[0].quando <= agora) { const c = chegadas.shift(); it.receber(c.s, c.quando); }
    const q = it.quadro(agora); if (!q.atual) continue;
    aplicados.push(...q.novos.map(s => s.tempo));
    const x = q.seguinte ? q.atual.x + (q.seguinte.x - q.atual.x) * q.alfa : q.atual.x + VEL * q.extra;
    xs.push(x); extras.push(q.extra);
  }
  return { it, aplicados, passos: xs.slice(1).map((x, i) => x - xs[i]), extras };
}
const emOrdem = l => l.every((v, i) => !i || v === l[i - 1] + PASSO);

{ const { aplicados, passos } = correr(() => 50);
  assert(emOrdem(aplicados) && aplicados.length > 190);
  const medio = VEL * 1000 / 60, estaveis = passos.slice(20, -10);
  assert(estaveis.every(p => Math.abs(p - medio) < 0.5), 'passo por imagem ' + Math.min(...estaveis) + ' a ' + Math.max(...estaveis));
  feito('rede regular: movimento constante e todos os estados aplicados por ordem'); }

{ let r = 7; const acaso = () => (r = (r * 48271) % 2147483647) / 2147483647;
  const { aplicados, passos } = correr(() => 50 + acaso() * 35);
  assert(emOrdem(aplicados));
  const estaveis = passos.slice(60, -10), maximo = VEL * 1000 / 60 * 2;
  assert(estaveis.every(p => p >= -1 && p < maximo), 'saltos: ' + Math.min(...estaveis) + ' a ' + Math.max(...estaveis));
  feito('rede irregular (±35 ms): sem saltos nem recuos visíveis'); }

{ const { it, extras, aplicados } = correr(i => (i >= 100 && i < 106 ? 50 + (106 - i) * PASSO : 50));
  assert(emOrdem(aplicados)); assert(Math.max(...extras) > 0 && Math.max(...extras) <= 100);
  assert(it.atraso >= it.base && it.atraso <= 200);
  feito('falha de 240 ms: extrapola no máximo 100 ms e recupera'); }

{ const it = new Interpolador(25); for (let i = 0; i < 500; i++) it.receber(inst(1000 + i * PASSO), i * PASSO);
  const velhos = it.excesso(40); assert.strictEqual(velhos.length, 460); assert.strictEqual(it.fila.length, 40);
  assert.strictEqual(it.atual, velhos.at(-1)); feito('separador em segundo plano: a fila não cresce sem limite'); }

{ const it = new Interpolador(25); it.receber(inst(5_000_000), 0); it.receber(inst(1000), 40); // outra sala, outro relógio
  assert.strictEqual(it.desvio, 960); it.reiniciar(10); assert.strictEqual(it.base, 200); assert.strictEqual(it.atual, null);
  feito('relógio de outra sala e ritmo de envio diferente'); }

console.log('Todos os testes da interpolação passaram (' + ok + ').'); process.exit(0);
