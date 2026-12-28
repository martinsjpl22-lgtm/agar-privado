'use strict';
// Gerador de números pseudo-aleatórios com semente (mulberry32): a mesma semente dá a mesma partida.
function criarRng(semente) {
  let s = semente >>> 0;
  return function rnd() {
    s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
module.exports = { criarRng };
