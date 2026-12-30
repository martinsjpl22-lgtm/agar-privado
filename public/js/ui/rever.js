// "Rever": depois de seres comido, volta a passar os últimos segundos tal como chegaram do servidor.
import { $ } from '../util.js';
import { S, cam } from '../estado.js';
import { pararVer } from './ver.js';
import { comecarReplay, acabarReplay, copiarGravacao, progressoReplay, aRever } from '../mundo.js';

let copia = null, espera = 0, relogio = 0, camAntes = null;

// morreste: guarda a gravação um instante depois, para se ver quem te comeu
export function guardarMorte() {
  esquecerReplay(); espera = setTimeout(() => { copia = copiarGravacao(); $('rever').disabled = false; }, 600);
}
// vida nova, sala nova ou saída: o que estava gravado já não serve
export function novaVida() { S.melhorRk = 0; pararVer(); esquecerReplay(); }
function esquecerReplay() { clearTimeout(espera); copia = null; camAntes = null; parar(); $('rever').disabled = true; }

// onde começa a câmara: o centro das tuas células no primeiro estado em que aparecem
function meuInicio(estados) {
  for (const s of estados) {
    const minhas = s.celulas.filter(c => c.jogador === S.me);
    if (minhas.length) return { x: minhas.reduce((a, c) => a + c.x, 0) / minhas.length, y: minhas.reduce((a, c) => a + c.y, 0) / minhas.length };
  }
  return null;
}
function rever() {
  if (!copia || aRever()) return;
  const antes = { ...cam }, p = meuInicio(copia.estados);
  if (!comecarReplay(copia)) return;
  camAntes = antes; if (p) Object.assign(cam, p);
  document.body.classList.add('replaying'); $('rbar').classList.remove('hidden'); $('rprog').style.width = '0';
  relogio = setInterval(() => {
    const q = progressoReplay(); $('rprog').style.width = Math.round(q * 100) + '%';
    if (q >= 1) { clearInterval(relogio); relogio = setTimeout(parar, 1500); }
  }, 100);
}
export function parar() {
  if (!document.body.classList.contains('replaying')) return;
  clearTimeout(relogio); acabarReplay(); if (camAntes) Object.assign(cam, camAntes);
  document.body.classList.remove('replaying'); $('rbar').classList.add('hidden');
}
export function iniciarRever() {
  $('rever').onclick = rever; $('rstop').onclick = parar;
  addEventListener('keydown', e => { if (e.key === 'Escape') parar(); });
}
