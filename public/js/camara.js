// Tamanho do canvas e câmara (segue o centro das tuas células e afasta-se quando cresces).
import { $, isTouch, limitar } from './util.js';
import { S, cam, ecra } from './estado.js';
import { enviar } from './rede.js';
import { meuCorpo } from './mundo.js';

// zoom escolhido pelo jogador: só conta com o zoom livre ligado (contas com Mod; o servidor confirma)
let zoom = 1, porEnviar = 0;
export const zoomAtual = () => (S.flags.zoomLivre ? zoom : 1);
export const enviarEcra = () => enviar('ecra', { largura: ecra.w, altura: ecra.h, zoom: Math.round(zoomAtual() * 100) });
export function mudarZoom(fator) {
  if (!S.flags.zoomLivre) return;
  zoom = limitar(zoom * fator, 0.4, 1.6);
  if (!porEnviar) porEnviar = setTimeout(() => { porEnviar = 0; enviarEcra(); }, 150);
}
export function reporZoom() { if (zoom === 1) return; zoom = 1; enviarEcra(); }
// No iPhone, ao rodar, o evento 'resize' chega muitas vezes antes de as medidas mudarem;
// por isso mede-se o próprio canvas, repete-se a medição pouco depois de rodar
// e cada imagem confirma que o canvas ainda tem o tamanho certo (senão a imagem fica desfocada).
export function resize() {
  const cv = $('cv');
  const r = cv.getBoundingClientRect(), w = Math.round(r.width) || innerWidth, hh = Math.round(r.height) || innerHeight;
  const d = Math.min(devicePixelRatio || 1, isTouch ? 2 : 1.25);
  if (w === ecra.w && hh === ecra.h && d === ecra.dpr && cv.width === Math.round(w * d)) return;
  ecra.dpr = d; ecra.w = w; ecra.h = hh; cv.width = Math.round(w * d); cv.height = Math.round(hh * d); enviarEcra();
}
let resizeT = [];
function resizeSoon() { resize(); for (const t of resizeT) clearTimeout(t); resizeT = [60, 200, 450, 900].map(ms => setTimeout(resize, ms)); }
export function confirmarTamanho() {
  const cv = $('cv');
  if (cv.clientWidth !== ecra.w || cv.clientHeight !== ecra.h || cv.width !== Math.round(ecra.w * ecra.dpr)) resize(); // rodou e o tamanho mudou
}
export function seguirCamara(dt) {
  const c = meuCorpo(S.vendo ? S.seguir : S.me), vw = ecra.w, vh = ecra.h;
  if (c.n) {
    if (S.vendo && Math.hypot(c.x - cam.x, c.y - cam.y) > 1500) { cam.x = c.x; cam.y = c.y; } // outro peixe, longe: salta para lá
    cam.x += (c.x - cam.x) * (1 - Math.exp(-dt * 12)); cam.y += (c.y - cam.y) * (1 - Math.exp(-dt * 12));
    const ts = Math.pow(Math.min(64 / c.raios, 1), 0.4) * Math.max(vw / 1920, vh / 1080) * zoomAtual();
    cam.s += (ts - cam.s) * (1 - Math.exp(-dt * 3));
  } else if (!S.inRoom) { cam.x += (S.W / 2 - cam.x) * 0.02; cam.y += (S.H / 2 - cam.y) * 0.02; cam.s += (0.35 * Math.max(vw / 1920, vh / 1080) - cam.s) * 0.02; }
}
export function iniciarCamara() {
  addEventListener('resize', resizeSoon); addEventListener('orientationchange', resizeSoon);
  if (window.visualViewport) visualViewport.addEventListener('resize', resizeSoon);
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', resizeSoon);
  resize();
}
