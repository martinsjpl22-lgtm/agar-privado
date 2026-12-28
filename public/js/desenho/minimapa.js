// Mini-mapa: a tua posição, o que vês e a concha.
import { $, TAU } from '../util.js';
import { S, cam, ecra } from '../estado.js';
import { mundo } from '../mundo.js';
import { menuOpen } from '../ui/dom.js';

function desenharMapa(mp) {
  if (!S.inRoom || menuOpen() && !$('menu').classList.contains('pausemode')) return;
  const p = 12, w = 120, k = w / S.W, X = v => p + Math.min(S.W, Math.max(0, v)) * k, x0 = X(cam.x - ecra.w / 2 / cam.s), x1 = X(cam.x + ecra.w / 2 / cam.s), y0 = X(cam.y - ecra.h / 2 / cam.s), y1 = X(cam.y + ecra.h / 2 / cam.s);
  mp.clearRect(0, 0, 144, 144); mp.lineWidth = 3; mp.strokeStyle = 'rgba(11,74,99,.22)'; mp.strokeRect(p, p, w, w); mp.fillStyle = 'rgba(255,255,255,.6)'; mp.beginPath(); mp.roundRect(x0, y0, x1 - x0, y1 - y0, 5); mp.fill();
  if (mundo.shell) { mp.fillStyle = '#ee5c9c'; mp.beginPath(); mp.arc(X(mundo.shell.x), X(mundo.shell.y), 6, 0, TAU); mp.fill(); }
  mp.fillStyle = '#0b4a63'; mp.beginPath(); mp.arc(X(cam.x), X(cam.y), 7, 0, TAU); mp.fill();
}

export function iniciarMinimapa() { const mp = $('map').getContext('2d'); setInterval(() => desenharMapa(mp), 120); }
