// Entrada do jogador (rato, toque, teclado) convertida em pedidos ao servidor. Não desenha nada.
import { $ } from './util.js';
import { S, A, cam, ecra, opcoes } from './estado.js';
import { mudarZoom } from './camara.js';
import { enviar, sendVector } from './rede.js';
import { SFX } from './som.js';
import { meuCorpo, marcarDivisao } from './mundo.js';
import { menuOpen } from './ui/dom.js';
import { showMenu } from './ui/menu.js';
import { closeModal, fecharNav } from './ui/janelas.js';
import { usePower } from './ui/poderes.js';

const mouse = { x: 0, y: 0, visto: false };
const apontar = (x, y) => { mouse.x = x; mouse.y = y; mouse.visto = true; };
let ejTimer = null;
export const split = () => { marcarDivisao(); enviar('dividir'); };
// macros (contas com Mod, ligadas na janela Bots): dividir várias vezes de seguida
export const dividirVarias = n => { if (!S.flags.macros) return; for (let i = 0; i < n; i++) split(); };
export const eject = () => { if (S.inRoom && S.alive && !$('bEject').classList.contains('off')) SFX.play('eject'); enviar('ejetar'); };
const ejStop = () => { if (ejTimer) { clearInterval(ejTimer); ejTimer = null; } };
const ejComecar = ms => { if (!ejTimer) { eject(); ejTimer = setInterval(eject, ms); } };
const distancia = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
let pinca = 0; // distância entre os dois dedos (zoom livre)

// direção: o ponto apontado, relativo ao centro das tuas células como as vês
function enviarDirecao() {
  if (!S.inRoom || !S.alive || menuOpen()) return;
  const c = meuCorpo(); if (!c.n) return;
  const dx = mouse.visto ? cam.x + (mouse.x - ecra.w / 2) / cam.s - c.x : 0, dy = mouse.visto ? cam.y + (mouse.y - ecra.h / 2) / cam.s - c.y : 0;
  sendVector(dx, dy);
}

function teclas() {
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (A.modal) { closeModal(); return; } if (fecharNav()) return; if (S.inRoom) { menuOpen() ? (S.alive && $('menu').classList.add('hidden')) : showMenu(''); } return; }
    if (menuOpen() || A.modal || !S.inRoom || e.ctrlKey || e.metaKey) return;
    if (e.key >= '1' && e.key <= '9' && A.powers && A.powers[+e.key - 1]) { usePower(A.powers[+e.key - 1].id); return; }
    const k = e.key.toLowerCase();
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) split(); }
    else if (k === 'w') ejComecar(100);
    else if (k === 'e' && S.flags.macros) ejComecar(40);
    else if (k === 'd' && !e.repeat) dividirVarias(2);
    else if (k === 'f' && !e.repeat) dividirVarias(4);
  });
  addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (k === 'w' || k === 'e') ejStop(); });
  addEventListener('blur', ejStop); addEventListener('mouseup', ejStop);
}
function botoes() {
  $('bSplit').addEventListener('touchstart', e => { e.preventDefault(); split(); });
  $('bM2').addEventListener('touchstart', e => { e.preventDefault(); dividirVarias(2); });
  $('bM4').addEventListener('touchstart', e => { e.preventDefault(); dividirVarias(4); });
  const carregar = e => { e.preventDefault(); ejComecar(S.flags.macros ? 40 : 100); };
  $('bEject').addEventListener('touchstart', carregar, { passive: false });
  ['touchend', 'touchcancel'].forEach(t => $('bEject').addEventListener(t, ejStop));
  $('bEject').addEventListener('mousedown', carregar);
}
function apontarNoEcra(cv) {
  let toque = -1e4; // depois de um toque o browser simula um movimento do rato no mesmo sítio: não conta
  for (const t of ['touchstart', 'touchend']) addEventListener(t, () => { toque = performance.now(); }, { capture: true, passive: true });
  addEventListener('mousemove', e => { if (performance.now() - toque > 1000) apontar(e.clientX, e.clientY); });
  cv.addEventListener('touchstart', e => {
    if (e.targetTouches.length === 2 && S.flags.zoomLivre) { pinca = distancia(e.targetTouches); return; }
    const t = e.targetTouches[0]; apontar(t.clientX, t.clientY);
  }, { passive: true });
  cv.addEventListener('touchmove', e => {
    e.preventDefault();
    if (pinca && e.targetTouches.length >= 2) { const d = distancia(e.targetTouches); if (d > 0) { mudarZoom(d / pinca); pinca = d; } return; }
    const t = e.targetTouches[0]; apontar(t.clientX, t.clientY);
  }, { passive: false });
  ['touchend', 'touchcancel'].forEach(n => cv.addEventListener(n, e => { if (e.targetTouches.length < 2) pinca = 0; if (opcoes.pararAoSoltar && !e.targetTouches.length) mouse.visto = false; }));
  cv.addEventListener('wheel', e => { if (!S.flags.zoomLivre) return; e.preventDefault(); mudarZoom(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
}

export function iniciarEntrada() {
  apontarNoEcra($('cv')); teclas(); botoes();
  setInterval(enviarDirecao, 40);
}
