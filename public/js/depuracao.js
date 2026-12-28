// Com ?debug=1: caixa com o ritmo dos instantâneos e das imagens (as mensagens saem na consola, ver rede.js).
import { DEPURAR } from './rede.js';
import { on } from './bus.js';
import { cells, pellets, mundo } from './mundo.js';

const dbg = { iv: [], fr: [], ultimo: 0 };
export const medirImagem = ms => { if (DEPURAR) dbg.fr.push(ms); };

export function iniciarDepuracao() {
  if (!DEPURAR) return;
  const el = document.createElement('div');
  el.id = 'dbg'; el.style.cssText = 'position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:99;font:12px monospace;background:#000a;color:#0f0;padding:4px 6px;border-radius:4px;pointer-events:none;white-space:pre';
  document.body.append(el);
  on('sala', () => { dbg.ultimo = 0; });
  on('mensagem', ([tipo]) => { if (tipo !== 'instantaneo') return; const n = performance.now(); if (dbg.ultimo) dbg.iv.push(n - dbg.ultimo); dbg.ultimo = n; });
  setInterval(() => {
    const a = dbg.iv.splice(0), f = dbg.fr.splice(0); if (!a.length) return;
    a.sort((x, y) => x - y); f.sort((x, y) => x - y); const q = (v, p) => v[Math.floor(v.length * p)] | 0;
    el.textContent = 'snap/s ' + a.length / 2 + '  intervalo ms p50 ' + q(a, .5) + ' p90 ' + q(a, .9) + ' max ' + (a[a.length - 1] | 0) + '  atraso ' + Math.round(mundo.interp.atraso) +
      '\nfps ' + f.length / 2 + '  frame ms p50 ' + q(f, .5) + ' max ' + (f[f.length - 1] | 0) + '  células ' + cells.size + ' bolinhas ' + pellets.size;
  }, 2000);
}
