// Desenho de cada imagem: fundo, arena, comida, criaturas, efeitos e setas. Só lê o estado.
import { $, TAU, rnd, fmtN } from '../util.js';
import { S, players, cam, ecra, opcoes } from '../estado.js';
import { cells, viruses, ejects, pellets, shoal, mundo } from '../mundo.js';
import { menuOpen } from '../ui/dom.js';
import { tierOf, hueStyle, stOf, SHOAL_ST, drawCr, drawShell } from './criaturas.js';

const cv = $('cv'), ctx = cv.getContext('2d');
const PEL = ['#ff7d92', '#ffb13d', '#22c39a', '#35aee2', '#a486e8', '#ff9266', '#5fcf83', '#ee5c9c', '#f5c52f', '#2fbcd3', '#f56a6a', '#1fae9f'];
const deco = (() => { const r = rnd(42); return Array.from({ length: 11 }, () => [r(), 0.08 + r() * 0.84, (r() * 360) | 0, 5 + r() * 7]); })();
const bubbles = (() => { const r = rnd(7); return Array.from({ length: 20 }, () => [r(), r(), 2 + r() * 8, 0.5 + r(), r() * 6]); })();
function netMesh(g, x, y, r) {
  g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.strokeStyle = 'rgba(112,78,36,.95)'; g.lineWidth = Math.max(2, r * 0.045); g.beginPath(); const st = r / 3;
  for (let i = -6; i <= 6; i++) { g.moveTo(x + i * st - r, y - r); g.lineTo(x + i * st + r, y + r); g.moveTo(x + i * st + r, y - r); g.lineTo(x + i * st - r, y + r); }
  g.stroke(); g.restore(); g.lineWidth = Math.max(3, r * 0.06); g.strokeStyle = 'rgba(112,78,36,.95)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
}
// ouriço-do-mar: rebenta células grandes, como os vírus (desenhado uma vez e reutilizado)
const urchin = (() => {
  const c = document.createElement('canvas'), n = 22, R = 128; c.width = c.height = 320; const g = c.getContext('2d'); g.translate(160, 160); g.lineJoin = 'round';
  for (const [k, off, colr] of [[1.2, 0.5, '#4a2f86'], [1.16, 0, '#6843b0']]) {
    g.fillStyle = colr; g.beginPath();
    for (let i = 0; i < n; i++) { const a = (i + off) * TAU / n, w = TAU / n * 0.42; g.lineTo(Math.cos(a - w) * R * 0.86, Math.sin(a - w) * R * 0.86); g.lineTo(Math.cos(a) * R * k, Math.sin(a) * R * k); g.lineTo(Math.cos(a + w) * R * 0.86, Math.sin(a + w) * R * 0.86); }
    g.closePath(); g.fill();
  }
  const gr = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.08, 0, 0, R * 0.92); gr.addColorStop(0, '#b79af2'); gr.addColorStop(0.55, '#8659d2'); gr.addColorStop(1, '#6540ab');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R * 0.88, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.22)'; for (let j = 1; j < 3; j++) for (let i = 0; i < j * 6; i++) { const a = i * TAU / (j * 6) + j; g.beginPath(); g.arc(Math.cos(a) * R * 0.29 * j, Math.sin(a) * R * 0.29 * j, 5, 0, TAU); g.fill(); }
  return c;
})();
function drawVirus(x, y, r, T) {
  const s = r * 2.5 * (1 + Math.sin(T * 1.6 + x) * 0.012); ctx.save(); ctx.translate(x, y); ctx.drawImage(urchin, -s / 2, -s / 2, s, s); ctx.restore();
}
function label(text, x, y, fs) {
  ctx.font = '700 ' + fs + "px 'Baloo 2',system-ui,sans-serif"; ctx.lineWidth = fs * 0.18; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(8,48,68,.82)'; ctx.strokeText(text, x, y); ctx.fillStyle = '#fff'; ctx.fillText(text, x, y);
}
const pele = pl => (opcoes.mostrarSkins && pl ? pl.s : ''); // skins desligadas: todos com o peixe simples
const list = [], pelB = PEL.map(() => []);

export function desenhar(now, dt) {
  const { w: vw, h: vh, dpr } = ecra, T = now / 1000, escuro = opcoes.fundoEscuro;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, 0, vh); bg.addColorStop(0, escuro ? '#0d3145' : '#e3f7fc'); bg.addColorStop(1, escuro ? '#051722' : '#aee3ef'); ctx.fillStyle = bg; ctx.fillRect(0, 0, vw, vh);
  ctx.fillStyle = escuro ? 'rgba(255,255,255,.025)' : 'rgba(255,255,255,.12)'; // raios de luz vindos da superfície
  for (let i = 0; i < 6; i++) {
    const w0 = vw * (0.05 + 0.03 * ((i * 7) % 3)), L = vw + 300, x = ((((i * 0.21 + 0.05) * vw - cam.x * 0.04 + Math.sin(T * 0.15 + i) * 40) % L) + L) % L - 150;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w0, 0); ctx.lineTo(x + w0 - vh * 0.45, vh); ctx.lineTo(x - vh * 0.45, vh); ctx.fill();
  }
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,' + (S.inRoom ? 0.28 : 0.6) * (escuro ? 0.4 : 1) + ')'; ctx.fillStyle = 'rgba(255,255,255,.1)'; // bolhas (discretas a jogar, para não parecerem comida)
  for (const b of bubbles) {
    const Hh = vh + 40, y = ((((b[1] * vh - T * b[3] * 30 - cam.y * 0.05 * b[2]) % Hh) + Hh) % Hh) - 20, x = (((b[0] * vw + Math.sin(T * 0.8 + b[4]) * 16 - cam.x * 0.04 * b[2]) % vw) + vw) % vw;
    ctx.beginPath(); ctx.arc(x, y, b[2], 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.save(); ctx.translate(vw / 2, vh / 2); ctx.scale(cam.s, cam.s); ctx.translate(-cam.x, -cam.y);
  const x0 = cam.x - vw / 2 / cam.s, x1 = cam.x + vw / 2 / cam.s, y0 = cam.y - vh / 2 / cam.s, y1 = cam.y + vh / 2 / cam.s;
  ctx.fillStyle = 'rgba(8,88,130,.22)'; ctx.beginPath(); ctx.rect(x0 - 50, y0 - 50, x1 - x0 + 100, y1 - y0 + 100); ctx.rect(0, 0, S.W, S.H); ctx.fill('evenodd');
  ctx.beginPath(); let step = 80; while (step * cam.s < 34) step *= 2; const gx0 = Math.max(0, Math.floor(x0 / step) * step), gx1 = Math.min(S.W, x1), gy0 = Math.max(0, Math.floor(y0 / step) * step), gy1 = Math.min(S.H, y1);
  for (let x = gx0; x <= gx1; x += step) { ctx.moveTo(x, Math.max(0, y0)); ctx.lineTo(x, gy1); }
  for (let y = gy0; y <= gy1; y += step) { ctx.moveTo(Math.max(0, x0), y); ctx.lineTo(gx1, y); }
  ctx.lineWidth = 1 / cam.s; ctx.strokeStyle = escuro ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.34)'; ctx.stroke();
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(14, 4 / cam.s); ctx.strokeStyle = escuro ? '#5f8ea3' : '#fff'; ctx.strokeRect(0, 0, S.W, S.H); // limite da arena
  for (const b of pelB) b.length = 0; // comida: um só preenchimento por cor (mais leve do que um por bolinha)
  for (const p of pellets.values()) pelB[p.cor].push(p);
  const pr = Math.max(10, 1.7 / cam.s);
  for (let i = 0; i < pelB.length; i++) { if (!pelB[i].length) continue; ctx.fillStyle = PEL[i]; ctx.beginPath(); for (const p of pelB[i]) { ctx.moveTo(p.x + pr, p.y); ctx.arc(p.x, p.y, pr, 0, TAU); } ctx.fill(); }
  for (const n of mundo.nets) netMesh(ctx, n.x, n.y, 30);
  const shell = mundo.shell;
  if (shell) drawShell(ctx, shell.x, shell.y, 1.25 + Math.sin(T * 3) * 0.08, T);
  list.length = 0;
  for (const e of ejects.values()) list.push({ k: 0, e, r: 34 });
  for (const e of cells.values()) list.push({ k: 1, e, r: e.r });
  for (const e of viruses.values()) list.push({ k: 2, e, r: e.r });
  for (const e of shoal.values()) list.push({ k: 3, e, r: 12 });
  list.sort((a, b) => a.r - b.r);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(7,70,100,.1)'; // sombra suave por baixo, para dar profundidade
  for (const it of list) if (it.k === 1 || it.k === 2) { const e = it.e; if (it.k === 1) { const o = players.get(e.o); if (pele(o) === 'cristal') continue; } const q = it.k === 2 ? 1 : 0.66; ctx.beginPath(); ctx.ellipse(e.x + e.r * 0.1, e.y + e.r * 0.22, e.r * (it.k === 2 ? 1.05 : 0.95), e.r * q, e.ang || 0, 0, TAU); ctx.fill(); }
  for (let i = mundo.fx.length - 1; i >= 0; i--) {
    const f = mundo.fx[i]; f.a += dt / f.d; if (f.a >= 1) { mundo.fx.splice(i, 1); continue; }
    const q = f.a * f.a, x = f.x + (f.t.x - f.x) * q, y = f.y + (f.t.y - f.y) * q, z = 1 - q;
    if (f.cor !== undefined) { ctx.fillStyle = PEL[f.cor]; ctx.beginPath(); ctx.arc(x, y, pr * z, 0, TAU); ctx.fill(); }
    else { const pl = players.get(f.e.o), s = f.e.r * 1.15 * z; ctx.save(); ctx.globalAlpha = z; ctx.translate(x, y); ctx.rotate(f.e.ang); ctx.scale(s, s); drawCr(ctx, tierOf(f.e.m), stOf(pele(pl), pl ? pl.h : 0), f.e.ph); ctx.restore(); }
  }
  for (const it of list) {
    const e = it.e;
    if (it.k === 0) { // bolha de comida
      ctx.fillStyle = 'hsla(' + e.h + ',85%,72%,.6)'; ctx.beginPath(); ctx.arc(e.x, e.y, 30, 0, TAU); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(e.x - 9, e.y - 10, 7, 0, TAU); ctx.fill();
    }
    else if (it.k === 2) drawVirus(e.x, e.y, e.r, T);
    else if (it.k === 3) { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.ang); ctx.scale(14, 14); drawCr(ctx, 0, SHOAL_ST[e.st], e.ph * 2); ctx.restore(); }
    else {
      const pl = players.get(e.o), st = stOf(pele(pl), pl ? pl.h : 0), sc = e.r * 1.15;
      const f = e.f | 0;
      if (f & 8) { ctx.save(); ctx.setLineDash([14, 10]); ctx.lineDashOffset = -T * 40; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,90,170,.65)'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 2.2, 0, TAU); ctx.stroke(); ctx.restore(); }
      if (f & 4) { ctx.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 3; i++) { const d = e.r * (1.4 + 0.5 * i); ctx.beginPath(); ctx.ellipse(e.x - Math.cos(e.ang) * d, e.y - Math.sin(e.ang) * d, e.r * (0.55 - 0.1 * i), e.r * 0.16, e.ang, 0, TAU); ctx.fill(); } }
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.ang); ctx.scale(sc, sc); drawCr(ctx, tierOf(e.m), st, e.ph); ctx.restore();
      if (f & 2) { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.22, 0, TAU); ctx.fill(); ctx.lineWidth = Math.max(3, e.r * 0.05); ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.stroke(); ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.05, Math.PI * 1.1, Math.PI * 1.4); ctx.stroke(); }
      if (f & 1) netMesh(ctx, e.x, e.y, e.r * 1.15);
      if (e.r * cam.s > 14) {
        const fs = Math.max(e.r * 0.3, 11 / cam.s);
        const nome = opcoes.mostrarNomes && pl && pl.n;
        if (nome) label(nome, e.x, e.y, fs);
        if (opcoes.mostrarNivel && pl && pl.l) { const fn = Math.max(fs * 0.6, 9.5 / cam.s); label('\u2605 ' + pl.l, e.x, e.y - fs * 0.5 - fn * 0.6, fn); }
        if ((opcoes.mostrarPontos || e.o === S.me) && fs * 0.62 * cam.s > 8) label(fmtN(e.m), e.x, e.y + (nome ? fs * 0.9 : 0), fs * 0.62);
      }
    }
  }
  ctx.restore();
  if (shell && S.inRoom && !menuOpen()) { // seta a apontar para a concha quando está fora do ecrã
    const rx = (shell.x - cam.x) * cam.s + vw / 2, ry = (shell.y - cam.y) * cam.s + vh / 2, pad = 46;
    if (rx < pad || rx > vw - pad || ry < pad || ry > vh - pad) {
      const a = Math.atan2(ry - vh / 2, rx - vw / 2), px = Math.min(vw - pad, Math.max(pad, rx));
      // nos cantos de baixo estão os botões e o mini-mapa: a seta fica por cima deles
      const py = Math.min(vh - (px > vw - (opcoes.botoes === 'esquerda' ? 150 : 270) || px < (opcoes.botoes === 'direita' ? 150 : 270) ? 170 : pad), Math.max(pad, ry));
      ctx.save(); ctx.translate(px, py); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(0, 0, 30, 0, TAU); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#ff9ec7'; ctx.stroke();
      drawShell(ctx, 0, 4, 0.36, T); ctx.rotate(a); ctx.fillStyle = '#e0558f'; ctx.beginPath(); ctx.moveTo(42, 0); ctx.lineTo(30, -9); ctx.lineTo(30, 9); ctx.fill(); ctx.restore();
    }
  }
  if (!S.inRoom) for (let i = 0; i < deco.length; i++) { // peixinhos a nadar no menu
    const d = deco[i], dir = i % 2 ? 1 : -1, x = ((((d[0] + T * 0.012 * dir * (0.5 + d[3] / 10)) % 1) + 1) % 1) * (vw + 160) - 80, y = d[1] * vh + Math.sin(T * 0.7 + i) * 12, s = d[3] * 3.2;
    ctx.save(); ctx.translate(x, y); ctx.rotate(dir > 0 ? 0 : Math.PI); ctx.scale(s, s); drawCr(ctx, d[3] > 9 ? 1 : 0, hueStyle(d[2]), T * 5 + i); ctx.restore();
  }
}
