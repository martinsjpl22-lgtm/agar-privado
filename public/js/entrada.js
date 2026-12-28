// Entrada do jogador (rato, toque, teclado) convertida em pedidos ao servidor. Não desenha nada.
import { $ } from './util.js';
import { S, A, cam, ecra } from './estado.js';
import { enviar } from './rede.js';
import { SFX } from './som.js';
import { meuCorpo, marcarDivisao } from './mundo.js';
import { menuOpen } from './ui/dom.js';
import { showMenu } from './ui/menu.js';
import { closeModal } from './ui/janelas.js';
import { usePower } from './ui/poderes.js';

const mouse = { x: 0, y: 0, visto: false };
const apontar = (x, y) => { mouse.x = x; mouse.y = y; mouse.visto = true; };
let ejTimer = null;
export const split = () => { marcarDivisao(); enviar('dividir'); };
export const eject = () => { if (S.inRoom && S.alive && !$('bEject').classList.contains('off')) SFX.play('eject'); enviar('ejetar'); };
const ejStop = () => { if (ejTimer) { clearInterval(ejTimer); ejTimer = null; } };
const ejStart = e => { e.preventDefault(); if (!ejTimer) { eject(); ejTimer = setInterval(eject, 100); } };

// direção: o ponto apontado, relativo ao centro das tuas células como as vês
function enviarDirecao() {
  if (!S.inRoom || !S.alive || menuOpen()) return;
  const c = meuCorpo(); if (!c.n) return;
  const dx = mouse.visto ? cam.x + (mouse.x - ecra.w / 2) / cam.s - c.x : 0, dy = mouse.visto ? cam.y + (mouse.y - ecra.h / 2) / cam.s - c.y : 0;
  enviar('entrada', { dx: Math.round(dx), dy: Math.round(dy) });
}

export function iniciarEntrada() {
  const cv = $('cv');
  addEventListener('mousemove', e => { apontar(e.clientX, e.clientY); });
  cv.addEventListener('touchstart', e => { const t = e.targetTouches[0]; apontar(t.clientX, t.clientY); }, { passive: true });
  cv.addEventListener('touchmove', e => { const t = e.targetTouches[0]; apontar(t.clientX, t.clientY); e.preventDefault(); }, { passive: false });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (A.modal) { closeModal(); return; } if (S.inRoom) { menuOpen() ? (S.alive && $('menu').classList.add('hidden')) : showMenu(''); } return; }
    if (menuOpen() || !S.inRoom) return;
    if (e.key >= '1' && e.key <= '9' && A.powers && A.powers[+e.key - 1]) { usePower(A.powers[+e.key - 1].id); return; }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) split(); }
    else if (e.key === 'w' || e.key === 'W') { if (!ejTimer) { eject(); ejTimer = setInterval(eject, 100); } }
  });
  addEventListener('keyup', e => { if ((e.key === 'w' || e.key === 'W') && ejTimer) { clearInterval(ejTimer); ejTimer = null; } });
  addEventListener('blur', () => { if (ejTimer) { clearInterval(ejTimer); ejTimer = null; } });
  $('bSplit').addEventListener('touchstart', e => { e.preventDefault(); split(); });
  $('bEject').addEventListener('touchstart', ejStart, { passive: false });
  ['touchend', 'touchcancel'].forEach(t => $('bEject').addEventListener(t, ejStop));
  $('bEject').addEventListener('mousedown', ejStart); addEventListener('mouseup', ejStop); addEventListener('blur', ejStop);
  setInterval(enviarDirecao, 40);
}
