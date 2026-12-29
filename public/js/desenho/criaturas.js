// Criaturas marinhas desenhadas em canvas: skins, concha de bónus e retrato da loja. Sem estado do jogo.
import { TAU } from '../util.js';

// ---------- criaturas marinhas (desenhos originais, feitos em canvas) ----------
// Cada célula é desenhada conforme a sua massa: girino → peixinho → caranguejo → peixe → lula → tartaruga → raia → tubarão → orca → baleia.
// Ao dividir, cada parte passa a ser a criatura do seu próprio tamanho.
// [nome, massa mínima, índice do desenho em CR]  (massa máxima 22 500)
const TIERS = [['Girino', 0, 6], ['Peixinho', 200, 0], ['Caranguejo', 1000, 7], ['Peixe', 2000, 1], ['Lula', 5000, 2], ['Tartaruga', 7500, 3], ['Raia', 10000, 8], ['Tubarão', 12500, 4], ['Orca', 15000, 9], ['Baleia', 18000, 5]];
const tierLv = m => { let t = 0; for (let i = 1; i < TIERS.length; i++) if (m >= TIERS[i][1]) t = i; return t; };
const tierOf = m => TIERS[tierLv(m)][2];
// degradês para as skins raras (coordenadas do corpo, de -1 a 1)
const grad = (x0, y0, x1, y1, ...cs) => { const g = document.createElement('canvas').getContext('2d').createLinearGradient(x0, y0, x1, y1); cs.forEach((c, i) => g.addColorStop(i / (cs.length - 1), c)); return g; };
let ol = '0,40,70'; // cor do contorno da criatura que está a ser desenhada
const SK = {
  ouroreal: { a: grad(0, -0.62, 0, 0.62, '#a86200', '#f7b718', '#fff3b0', '#ffcf3a', '#e79a08', '#9a5600'), b: '#fffbe0', c: grad(-0.8, 0, 0.9, 0, '#b06a00', '#ffd75a', '#c98100'), p: 'gold', pc: '#ffffff', rare: 'gold', ol: '112,62,0' },
  limao: { a: '#cfe83a', b: '#fbffd0', c: '#7fb51e', p: 'bands', pc: 'rgba(255,255,255,.45)' },
  areia: { a: '#ecd3a0', b: '#fff6e0', c: '#c49a5c', p: 'spots', pc: 'rgba(150,104,52,.45)' },
  zebra: { a: '#fbfbf8', b: '#ffffff', c: '#2b2f38', p: 'stripes', pc: '#2b2f38' },
  leopardo: { a: '#f2b24c', b: '#ffe9bd', c: '#b8712a', p: 'leo', pc: '#5a3212' },
  koi: { a: '#fffaf2', b: '#ffffff', c: '#ff7a3c', p: 'koi', pc: '#ff5f2e' },
  neon: { a: '#171338', b: '#7d6bff', c: '#ff2fa8', p: 'neon', pc: '#2ff3ff', rare: 'neon', ol: '20,8,60' },
  galaxia: { a: grad(-0.9, -0.4, 0.9, 0.4, '#0d1238', '#3a1a78', '#7a2a9c', '#1c2a78'), b: '#b9a4ff', c: grad(-0.8, 0, 0.9, 0, '#241a66', '#8a3fd0', '#2f46b8'), p: 'galaxy', pc: '#ffffff', rare: 'galaxy', ol: '16,10,60' },
  aurora: { a: '#10395c', b: '#c8fff0', c: grad(-0.8, 0, 0.9, 0, '#3f63d8', '#27d3a2', '#7a4fe0'), p: 'aurora', pc: '#38f0b0', rare: 'aurora', ol: '6,40,80' },
  rubi: { a: grad(0, -0.62, 0, 0.62, '#7a0022', '#e3173f', '#ff6b7d', '#e0143c', '#8c0026'), b: '#ffd6dc', c: grad(-0.8, 0, 0.9, 0, '#8c0026', '#ff4a63', '#b00a30'), p: 'gem', pc: '#ffffff', rare: 'gem', ol: '90,0,28' },
  arcoiris: { a: grad(-0.2, 0, 0.6, 0, '#ff5f8a', '#ffd24d', '#4dd88a', '#4ab4ff'), b: '#ffffff', c: grad(-0.8, 0, 0.9, 0, '#ff4d6d', '#ffb13d', '#ffe94d', '#3ddc84', '#38b6ff', '#a566ff'), p: 'rain', pc: '#ffffff', rare: 'rain', ol: '60,40,110' },
  cristal: { a: 'rgba(196,242,255,.3)', b: 'rgba(255,255,255,.95)', c: 'rgba(128,214,246,.34)', p: 'glass', pc: '#ffffff', rare: 'glass', ol: '10,82,130' },
  dourado: { a: '#ffc93c', b: '#fff1b0', c: '#ff9a1f', p: '' },
  palhaco: { a: '#ff7a1a', b: '#ffd9b0', c: '#e85d04', p: 'bands', pc: '#ffffff' },
  coral: { a: '#ff6b6b', b: '#ffd0cf', c: '#d94a4a', p: 'spots', pc: '#ffe3e3' },
  esmeralda: { a: '#1fbf75', b: '#c9f7de', c: '#0e8f56', p: 'spots', pc: '#8ff0bf' },
  solar: { a: '#ffb703', b: '#fff3bf', c: '#fb8500', p: 'stripes', pc: '#fb8500' },
  tropical: { a: '#2ec4b6', b: '#e0fbf8', c: '#ff9f1c', p: 'bands', pc: '#ffbf69' },
  poente: { a: '#ff7b9c', b: '#ffe0b3', c: '#ff9f43', p: 'grad', pc: '#ffd36b' },
  manta: { a: '#5a6b8c', b: '#dfe6f2', c: '#3d4b69', p: 'spots', pc: '#8fa0c4' },
  orca: { a: '#1b1f27', b: '#ffffff', c: '#12151b', p: 'patch', pc: '#ffffff' },
  rosa: { a: '#ff9ec7', b: '#ffeaf3', c: '#e0558f', p: 'spots', pc: '#ffd1e6' },
  abissal: { a: '#2a2d6b', b: '#8b8fe0', c: '#1a1c47', p: 'spots', pc: '#7df9ff' },
  recife: { a: '#3a86ff', b: '#ffe66d', c: '#ff595e', p: 'stripes', pc: '#8ac926' },
  polar: { a: '#cfeeff', b: '#ffffff', c: '#7cc7f2', p: 'spots', pc: '#ffffff' },
  magma: { a: '#2b1111', b: '#ff9a1f', c: '#e5301a', p: 'spots', pc: '#ffcf33' },
  eletrico: { a: '#3a0ca3', b: '#b8c0ff', c: '#4cc9f0', p: 'stripes', pc: '#ffe14a' },
  bioluz: { a: '#0b3d5c', b: '#5cf0e0', c: '#7a3cff', p: 'spots', pc: '#7dffec', glow: true },
};
const hueSt = new Map();
function hueStyle(h) { h = h | 0; let s = hueSt.get(h); if (!s) { s = { a: 'hsl(' + h + ',72%,58%)', b: 'hsl(' + h + ',80%,86%)', c: 'hsl(' + h + ',65%,42%)', p: '' }; hueSt.set(h, s); } return s; }
const stOf = (skin, hue) => (skin && SK[skin]) || hueStyle(hue);
const SHOAL_ST = [{ a: '#ffe27a', b: '#fff', c: '#ffb703', p: '' }, { a: '#9be7ff', b: '#fff', c: '#3a9fd6', p: '' }, { a: '#ffb3c6', b: '#fff', c: '#e0558f', p: '' }];

const RAIN = Array.from({ length: 24 }, (_, i) => 'hsl(' + i * 15 + ',90%,64%)');
const IRI = grad(-1, -0.6, 1, 0.6, 'rgba(255,170,220,.3)', 'rgba(255,240,170,.16)', 'rgba(150,255,220,.22)', 'rgba(150,200,255,.3)', 'rgba(215,170,255,.32)');
function pattern(g, st) {
  g.fillStyle = st.pc;
  switch (st.p) {
    case 'stripes': for (let x = -1.1; x < 1.2; x += 0.42) g.fillRect(x, -1.3, 0.16, 2.6); break;
    case 'bands': g.fillRect(0.3, -1.3, 0.22, 2.6); g.fillRect(-0.2, -1.3, 0.2, 2.6); g.fillRect(-0.65, -1.3, 0.13, 2.6); break;
    case 'spots': for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(-0.95 + ((i * 0.7549 + 0.3) % 1) * 1.9, -0.55 + ((i * 0.5698 + 0.4) % 1) * 1.1, 0.065 + ((i * 7) % 3) * 0.025, 0, TAU); g.fill(); } break;
    case 'grad': { const gr = g.createLinearGradient(-1, 0, 1, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, st.pc); g.fillStyle = gr; g.fillRect(-1.6, -1.3, 3.2, 2.6); break; }
    case 'gold': { const x = (performance.now() / 2600 % 1) * 5 - 2.5; g.globalAlpha = 0.5; for (const [o, w] of [[0, 0.26], [0.42, 0.08]]) { g.beginPath(); g.moveTo(x + o, -1.2); g.lineTo(x + o + w, -1.2); g.lineTo(x + o + w - 0.9, 1.2); g.lineTo(x + o - 0.9, 1.2); g.closePath(); g.fill(); } g.globalAlpha = 1; break; } // reflexo que atravessa o corpo
    case 'leo': g.lineWidth = 0.06; g.strokeStyle = st.pc; for (let i = 0; i < 18; i++) { const x = -1 + ((i * 0.7549 + 0.3) % 1) * 2, y = -0.6 + ((i * 0.5698 + 0.4) % 1) * 1.2; g.beginPath(); g.arc(x, y, 0.085, i, i + 4.4); g.stroke(); } break; // rosetas abertas
    case 'koi': for (const [x, y, a, b, r] of [[0.6, 0.05, 0.24, 0.2, 0.3], [0.02, -0.26, 0.3, 0.2, -0.3], [-0.42, 0.18, 0.24, 0.2, 0.5], [0.12, 0.42, 0.16, 0.1, 0]]) { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill(); } break;
    case 'neon': { const t = performance.now() / 900; g.lineCap = 'round'; for (const [y, c, v] of [[-0.3, '#ff2fa8', 1], [-0.1, '#2ff3ff', -1.3], [0.12, '#b6ff3d', 1.2], [0.32, '#ff2fa8', -1]]) { g.setLineDash([0.5, 0.28]); g.lineDashOffset = -t * v; g.strokeStyle = c; for (const [w, al] of [[0.13, 0.3], [0.05, 1]]) { g.globalAlpha = al; g.lineWidth = w; g.beginPath(); g.moveTo(-1.3, y); g.quadraticCurveTo(0, y * 1.7, 1.3, y * 0.4); g.stroke(); } } g.setLineDash([]); g.globalAlpha = 1; break; }
    case 'galaxy': { const t = performance.now() / 1000; for (const [x, y, r, c] of [[-0.35, 0.12, 0.42, 'rgba(255,90,190,.28)'], [0.35, -0.14, 0.4, 'rgba(70,150,255,.32)'], [-0.3, 0.1, 0.22, 'rgba(255,190,240,.3)'], [0.38, -0.12, 0.18, 'rgba(170,220,255,.3)']]) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, r * 0.55, 0.5 + t * 0.12, 0, TAU); g.fill(); }
      g.fillStyle = '#fff'; for (let i = 0; i < 22; i++) { g.globalAlpha = 0.45 + 0.55 * Math.sin(t * 2 + i * 2.4) ** 2; g.beginPath(); g.arc(-1 + ((i * 0.7549) % 1) * 2.05, -0.62 + ((i * 0.5698) % 1) * 1.24, 0.014 + (i % 4) * 0.008, 0, TAU); g.fill(); } g.globalAlpha = 1; break; }
    case 'aurora': { const t = performance.now() / 1100; for (const [y, c, k] of [[-0.3, 'rgba(56,240,176,.62)', 0], [0.02, 'rgba(70,200,255,.5)', 2], [0.3, 'rgba(170,110,255,.6)', 4]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 12; i++) { const x = -1.5 + i * 0.25; g.lineTo(x, y + Math.sin(x * 3 + t + k) * 0.12); } for (let i = 12; i >= 0; i--) { const x = -1.5 + i * 0.25; g.lineTo(x, y + 0.2 + Math.sin(x * 2.4 + t * 1.3 + k) * 0.13); } g.closePath(); g.fill(); } break; }
    case 'gem': { const P = [[-1.2, 0], [-0.62, -0.62], [0, -0.66], [0.6, -0.6], [1.2, 0], [0.6, 0.6], [0, 0.66], [-0.62, 0.62]], Q = [[-0.5, 0], [-0.3, -0.2], [0, -0.24], [0.34, -0.18], [0.56, 0], [0.34, 0.18], [0, 0.24], [-0.3, 0.2]], t = performance.now() / 800; // facetas que cintilam
      for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, v = Math.sin(t + i * 2.3); for (const [A, B, C, o] of [[P[i], P[j], Q[j], 0], [P[i], Q[j], Q[i], 1]]) { const w = v * 0.5 + (o ? 0.35 : -0.2); g.fillStyle = w > 0 ? 'rgba(255,225,230,' + (w * 0.42).toFixed(2) + ')' : 'rgba(80,0,30,' + (-w * 0.5).toFixed(2) + ')'; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.closePath(); g.fill(); } }
      g.fillStyle = 'rgba(255,190,200,.3)'; g.beginPath(); for (const q of Q) g.lineTo(q[0], q[1]); g.closePath(); g.fill(); break; }
    case 'rain': { const o = performance.now() / 3200 % 1 * RAIN.length, w = 0.14; for (let i = 0; i < 24; i++) { g.fillStyle = RAIN[(i + (o | 0)) % RAIN.length]; const x = -1.65 + (i - o % 1) * w; g.beginPath(); g.moveTo(x, -1.3); g.lineTo(x + w + 0.02, -1.3); g.lineTo(x + w - 0.28, 1.3); g.lineTo(x - 0.3, 1.3); g.closePath(); g.fill(); } break; }
    case 'glass': // vidro: tons de arco-íris muito leves, bolhas por dentro e brilho no bordo
      g.fillStyle = IRI; g.fillRect(-1.6, -1.3, 3.2, 2.6); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 0.025;
      for (const [x, y, r] of [[-0.25, 0.14, 0.07], [-0.05, 0.24, 0.04], [-0.42, -0.08, 0.045], [0.22, 0.1, 0.05]]) { g.beginPath(); g.arc(x, y + Math.sin(performance.now() / 700 + x * 9) * 0.03, r, 0, TAU); g.stroke(); } break;
    case 'patch': for (const s of [-1, 1]) { g.beginPath(); g.ellipse(0.45, s * 0.3, 0.2, 0.09, s * 0.4, 0, TAU); g.fill(); } g.fillRect(-0.4, -0.06, 0.45, 0.12); break;
  }
}
function paint(g, st, fn, hl) {
  g.beginPath(); fn(g); g.fillStyle = st.a; g.fill();
  if (st.p) { g.save(); g.clip(); pattern(g, st); g.restore(); }
  if (hl) { g.globalAlpha = 0.4; g.fillStyle = st.b; g.beginPath(); g.ellipse(hl[0], 0, hl[1], hl[2], 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
  g.beginPath(); fn(g); g.lineWidth = 0.05; g.lineJoin = 'round'; g.strokeStyle = 'rgba(' + ol + ',.38)'; g.stroke();
}
const fishPath = (L, W) => g => { g.moveTo(L, 0); g.bezierCurveTo(L * 0.75, -W * 1.25, -L * 0.45, -W * 1.05, -L * 0.78, -W * 0.16); g.lineTo(-L * 0.78, W * 0.16); g.bezierCurveTo(-L * 0.45, W * 1.05, L * 0.75, W * 1.25, L, 0); g.closePath(); };
function eye(g, x, y, r) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = '#10202f'; g.beginPath(); g.arc(x + r * 0.3, y, r * 0.55, 0, TAU); g.fill(); }
function tail(g, st, x, w, len, sway) {
  g.save(); g.translate(x, 0); g.rotate(sway); g.beginPath(); g.moveTo(0.05, 0); g.lineTo(-len, -w); g.quadraticCurveTo(-len * 0.7, 0, -len, w); g.closePath();
  g.fillStyle = st.c; g.fill(); g.lineWidth = 0.04; g.strokeStyle = 'rgba(' + ol + ',.35)'; g.stroke(); g.restore();
}
function fin(g, st, x, y, side, len, wid, rot) {
  g.save(); g.translate(x, y * side); g.rotate(side * (Math.PI / 2 + 0.55 + rot)); g.beginPath(); g.ellipse(len / 2, 0, len / 2, wid, 0, 0, TAU);
  g.fillStyle = st.c; g.fill(); g.lineWidth = 0.04; g.strokeStyle = 'rgba(' + ol + ',.3)'; g.stroke(); g.restore();
}
const ORCA = new Path2D('M1.1 0C.8-.4-.4-.5-.88-.1L-.88.1C-.4.5.8.4 1.1 0Z');
const CR = [
  (g, st, ph) => { // peixinho
    const s = Math.sin(ph); tail(g, st, -0.7, 0.42, 0.6, s * 0.35); fin(g, st, 0.25, 0.38, 1, 0.5, 0.17, s * 0.2); fin(g, st, 0.25, 0.38, -1, 0.5, 0.17, -s * 0.2);
    paint(g, st, fishPath(1, 0.44), [0.1, 0.55, 0.14]); eye(g, 0.55, -0.2, 0.12); eye(g, 0.55, 0.2, 0.12);
  },
  (g, st, ph) => { // peixe
    const s = Math.sin(ph); tail(g, st, -0.72, 0.6, 0.75, s * 0.3); fin(g, st, 0.2, 0.52, 1, 0.7, 0.2, s * 0.2); fin(g, st, 0.2, 0.52, -1, 0.7, 0.2, -s * 0.2);
    paint(g, st, fishPath(1, 0.6), [0.1, 0.6, 0.18]);
    g.lineCap = 'round'; g.beginPath(); g.moveTo(0.1, 0); g.lineTo(-0.6, 0); g.lineWidth = 0.13; g.strokeStyle = st.c; g.stroke();
    eye(g, 0.58, -0.27, 0.14); eye(g, 0.58, 0.27, 0.14);
  },
  (g, st, ph) => { // lula: corpo em seta, barbatanas na ponta, braços curtos e 2 tentáculos
    const s = Math.sin(ph); g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const y0 = (i - 2.5) * 0.1, w = Math.sin(ph + i * 0.8) * 0.08;
      g.beginPath(); g.moveTo(-0.4, y0); g.quadraticCurveTo(-0.75, y0 * 2 + w, -0.98, y0 * 2.2 + w * 1.6); g.lineWidth = 0.11; g.strokeStyle = st.c; g.stroke();
    }
    for (const m of [-1, 1]) {
      const ty = m * 0.12 + s * 0.2;
      g.beginPath(); g.moveTo(-0.4, m * 0.05); g.quadraticCurveTo(-0.95, m * 0.22 + s * 0.08, -1.35, ty); g.lineWidth = 0.055; g.strokeStyle = st.c; g.stroke();
      g.beginPath(); g.ellipse(-1.37, ty, 0.09, 0.055, 0, 0, TAU); g.fillStyle = st.a; g.fill();
    }
    for (const m of [-1, 1]) {
      g.beginPath(); g.moveTo(0.62, m * 0.14); g.quadraticCurveTo(0.5, m * 0.9, 0.08, m * (0.62 + s * 0.05)); g.quadraticCurveTo(0.2, m * 0.32, 0.12, m * 0.2); g.closePath();
      g.fillStyle = st.c; g.fill(); g.lineWidth = 0.04; g.strokeStyle = 'rgba(' + ol + ',.3)'; g.stroke();
    }
    paint(g, st, g2 => { g2.moveTo(1.1, 0); g2.bezierCurveTo(0.8, -0.4, 0, -0.42, -0.5, -0.24); g2.lineTo(-0.5, 0.24); g2.bezierCurveTo(0, 0.42, 0.8, 0.4, 1.1, 0); g2.closePath(); }, [0.2, 0.45, 0.16]);
    eye(g, -0.3, -0.3, 0.13); eye(g, -0.3, 0.3, 0.13);
  },
  (g, st, ph) => { // tartaruga
    const s = Math.sin(ph * 0.8) * 0.25;
    fin(g, st, 0.45, 0.55, 1, 0.8, 0.2, s); fin(g, st, 0.45, 0.55, -1, 0.8, 0.2, -s); fin(g, st, -0.5, 0.45, 1, 0.5, 0.15, -s); fin(g, st, -0.5, 0.45, -1, 0.5, 0.15, s);
    g.fillStyle = st.c; g.beginPath(); g.moveTo(-0.8, -0.1); g.lineTo(-1.15, 0); g.lineTo(-0.8, 0.1); g.fill();
    g.beginPath(); g.arc(0.98, 0, 0.27, 0, TAU); g.fill(); g.lineWidth = 0.04; g.strokeStyle = 'rgba(' + ol + ',.3)'; g.stroke(); eye(g, 1.06, -0.15, 0.07); eye(g, 1.06, 0.15, 0.07);
    paint(g, st, g2 => g2.ellipse(0, 0, 0.88, 0.7, 0, 0, TAU));
    g.strokeStyle = 'rgba(0,40,60,.35)'; g.lineWidth = 0.04; g.beginPath();
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.lineTo(0.3 * Math.cos(a), 0.3 * Math.sin(a)); } g.closePath();
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.moveTo(0.3 * Math.cos(a), 0.3 * Math.sin(a)); g.lineTo(0.8 * Math.cos(a) * 1.05, 0.64 * Math.sin(a) * 1.05); } g.stroke();
  },
  (g, st, ph) => { // tubarão
    const s = Math.sin(ph) * 0.18;
    g.save(); g.translate(-0.95, 0); g.rotate(s); g.beginPath(); g.moveTo(0.15, 0); g.quadraticCurveTo(-0.2, -0.1, -0.65, -0.55); g.quadraticCurveTo(-0.45, -0.05, -0.5, 0); g.quadraticCurveTo(-0.45, 0.05, -0.65, 0.55); g.quadraticCurveTo(-0.2, 0.1, 0.15, 0); g.closePath();
    g.fillStyle = st.c; g.fill(); g.lineWidth = 0.04; g.strokeStyle = 'rgba(' + ol + ',.35)'; g.stroke(); g.restore();
    fin(g, st, 0.35, 0.3, 1, 0.9, 0.16, s); fin(g, st, 0.35, 0.3, -1, 0.9, 0.16, -s); fin(g, st, -0.4, 0.2, 1, 0.38, 0.1, 0); fin(g, st, -0.4, 0.2, -1, 0.38, 0.1, 0);
    paint(g, st, fishPath(1.2, 0.34), [0.1, 0.7, 0.1]);
    g.fillStyle = st.c; g.beginPath(); g.moveTo(0.15, 0); g.lineTo(-0.45, -0.13); g.lineTo(-0.45, 0.13); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(' + ol + ',.35)'; g.lineWidth = 0.035; g.beginPath(); for (let i = 0; i < 3; i++) for (const m of [-1, 1]) { g.moveTo(0.58 - i * 0.1, m * 0.24); g.lineTo(0.52 - i * 0.1, m * 0.1); } g.stroke();
    eye(g, 0.86, -0.15, 0.06); eye(g, 0.86, 0.15, 0.06);
  },
  (g, st, ph) => { // baleia
    const s = Math.sin(ph * 0.7) * 0.12;
    g.save(); g.translate(-1.0, 0); g.rotate(s); g.beginPath(); g.moveTo(0.2, 0); g.quadraticCurveTo(-0.1, -0.12, -0.55, -0.62); g.quadraticCurveTo(-0.4, -0.08, -0.35, 0); g.quadraticCurveTo(-0.4, 0.08, -0.55, 0.62); g.quadraticCurveTo(-0.1, 0.12, 0.2, 0); g.closePath();
    g.fillStyle = st.c; g.fill(); g.lineWidth = 0.04; g.strokeStyle = 'rgba(' + ol + ',.35)'; g.stroke(); g.restore();
    fin(g, st, 0.3, 0.45, 1, 0.95, 0.14, s); fin(g, st, 0.3, 0.45, -1, 0.95, 0.14, -s);
    paint(g, st, fishPath(1.05, 0.5), [0.05, 0.75, 0.2]);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.03; g.beginPath(); for (let i = 0; i < 5; i++) for (const m of [-1, 1]) { g.moveTo(0.6 - i * 0.18, m * 0.36); g.lineTo(0.62 - i * 0.18 - 0.1, m * 0.2); } g.stroke();
    g.fillStyle = 'rgba(0,30,50,.6)'; g.beginPath(); g.ellipse(0.42, 0, 0.05, 0.03, 0, 0, TAU); g.fill();
    eye(g, 0.7, -0.35, 0.07); eye(g, 0.7, 0.35, 0.07);
  },
  (g, st, ph) => { // girino: cabeça redonda e cauda ondulante (sem cor)
    const s = Math.sin(ph * 2);
    g.beginPath(); g.moveTo(-0.15, 0);
    g.bezierCurveTo(-0.5, -0.22 + s * 0.12, -0.9, -0.12 + s * 0.3, -1.25, s * 0.38);
    g.bezierCurveTo(-0.9, 0.12 + s * 0.3, -0.5, 0.22 + s * 0.12, -0.15, 0);
    g.fillStyle = st.rare ? st.c : '#e6e3d4'; g.fill(); g.lineWidth = 0.05; g.strokeStyle = 'rgba(90,100,110,.55)'; g.stroke();
    g.beginPath(); g.ellipse(0.25, 0, 0.62, 0.52, 0, 0, TAU); g.fillStyle = st.rare ? st.a : '#f3f1e6'; g.fill(); if (st.rare) { g.save(); g.clip(); pattern(g, st); g.restore(); g.beginPath(); g.ellipse(0.25, 0, 0.62, 0.52, 0, 0, TAU); g.lineWidth = 0.05; g.strokeStyle = 'rgba(' + ol + ',.5)'; } g.stroke();
    eye(g, 0.55, -0.22, 0.12); eye(g, 0.55, 0.22, 0.12);
  },
  (g, st, ph) => { // caranguejo
    const s = Math.sin(ph * 1.4); g.lineCap = 'round'; g.strokeStyle = st.c; g.lineWidth = 0.1;
    for (const m of [-1, 1]) for (let i = 0; i < 3; i++) { const x = 0.25 - i * 0.32, w = Math.sin(ph * 1.4 + i) * 0.08; g.beginPath(); g.moveTo(x, m * 0.4); g.lineTo(x - 0.1, m * (0.75 + w)); g.lineTo(x - 0.25, m * (0.95 + w)); g.stroke(); }
    for (const m of [-1, 1]) {
      g.beginPath(); g.moveTo(0.5, m * 0.35); g.lineTo(0.85, m * 0.62); g.lineWidth = 0.12; g.stroke();
      g.save(); g.translate(1.05, m * (0.62 - s * 0.03 * m)); g.fillStyle = st.a;
      g.rotate(-m * 0.35); g.beginPath(); g.moveTo(-0.16, 0); g.bezierCurveTo(-0.12, -0.3, 0.3, -0.34, 0.5, -0.1); g.quadraticCurveTo(0.3, -0.12, 0.16, 0); g.quadraticCurveTo(0.3, 0.1, 0.46, 0.1); g.bezierCurveTo(0.3, 0.3, -0.1, 0.27, -0.16, 0); g.closePath();
      g.fill(); g.lineWidth = 0.04; g.strokeStyle = 'rgba(' + ol + ',.35)'; g.stroke(); g.restore(); g.strokeStyle = st.c;
    }
    paint(g, st, g2 => g2.ellipse(0, 0, 0.72, 0.58, 0, 0, TAU), [0.1, 0.4, 0.25]);
    g.strokeStyle = 'rgba(' + ol + ',.25)'; g.lineWidth = 0.04; g.beginPath(); g.arc(0, 0, 0.35, -0.9, 0.9); g.stroke();
    g.fillStyle = st.c; for (const m of [-1, 1]) { g.fillRect(0.55, m * 0.2 - 0.025, 0.14, 0.05); } eye(g, 0.78, -0.2, 0.1); eye(g, 0.78, 0.2, 0.1);
  },
  (g, st, ph) => { // raia: asas largas que ondulam, cauda fina
    const f = Math.sin(ph * 0.9) * 0.14;
    g.strokeStyle = st.c; g.lineWidth = 0.07; g.lineCap = 'round'; g.beginPath(); g.moveTo(-0.5, 0); g.quadraticCurveTo(-1, f * 2, -1.55, -f * 3); g.stroke();
    paint(g, st, g2 => { g2.moveTo(1, 0); g2.bezierCurveTo(0.7, -0.45, 0.25, -(0.95 + f), -0.2, -(1.15 + f)); g2.bezierCurveTo(-0.45, -0.7, -0.6, -0.25, -0.6, 0); g2.bezierCurveTo(-0.6, 0.25, -0.45, 0.7, -0.2, 1.15 + f); g2.bezierCurveTo(0.25, 0.95 + f, 0.7, 0.45, 1, 0); g2.closePath(); }, [0.2, 0.5, 0.3]);
    eye(g, 0.72, -0.2, 0.1); eye(g, 0.72, 0.2, 0.1);
    g.fillStyle = 'rgba(0,30,50,.4)'; for (const m of [-1, 1]) { g.beginPath(); g.arc(0.5, m * 0.08, 0.025, 0, TAU); g.fill(); }
  },
  (g, st, ph) => { // orca: corpo preto e branco
    const s = Math.sin(ph * 0.8) * 0.14;
    g.save(); g.translate(-0.95, 0); g.rotate(s); g.beginPath(); g.moveTo(0.2, 0); g.quadraticCurveTo(-0.05, -0.1, -0.5, -0.5); g.quadraticCurveTo(-0.34, -0.06, -0.3, 0); g.quadraticCurveTo(-0.34, 0.06, -0.5, 0.5); g.quadraticCurveTo(-0.05, 0.1, 0.2, 0); g.closePath();
    g.fillStyle = st.rare ? st.c : '#10202f'; g.fill(); g.restore();
    for (const m of [-1, 1]) { g.save(); g.translate(0.3, m * 0.38); g.rotate(m * 0.9 + s * m); g.beginPath(); g.ellipse(0.28, 0, 0.3, 0.11, 0, 0, TAU); g.fillStyle = st.rare ? st.c : '#10202f'; g.fill(); g.restore(); }
    g.beginPath(); g.moveTo(1.1, 0); g.bezierCurveTo(0.8, -0.8 * 0.5, -0.4, -0.5, -0.88, -0.1); g.lineTo(-0.88, 0.1); g.bezierCurveTo(-0.4, 0.5, 0.8, 0.8 * 0.5, 1.1, 0); g.closePath();
    g.fillStyle = st.rare ? st.a : '#16293a'; g.fill(); if (st.rare) { g.save(); g.clip(ORCA); pattern(g, st); g.restore(); } g.lineWidth = 0.05; g.strokeStyle = 'rgba(' + ol + ',.4)'; g.stroke(ORCA);
    if (!st.rare) { g.fillStyle = st.a; g.globalAlpha = 0.16; g.fill(); g.globalAlpha = 1; }
    g.fillStyle = st.rare === 'glass' ? 'rgba(255,255,255,.6)' : st.rare ? st.b : '#f4f7fa'; for (const m of [-1, 1]) { g.beginPath(); g.ellipse(0.62, m * 0.27, 0.16, 0.07, m * 0.3, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-0.25, m * 0.3, 0.22, 0.06, -m * 0.2, 0, TAU); g.fill(); }
    g.fillStyle = '#10202f'; eye(g, 0.74, -0.2, 0.05); eye(g, 0.74, 0.2, 0.05);
  },
];
const STAR = new Set(['gold', 'glass', 'gem', 'rain']);
function drawCr(g, tier, st, ph) {
  if (st.glow) { g.fillStyle = 'rgba(125,255,236,.2)'; g.beginPath(); g.arc(0, 0, 1.4, 0, TAU); g.fill(); }
  ol = st.ol || '0,40,70'; CR[tier](g, st, ph); ol = '0,40,70';
  if (STAR.has(st.rare)) { // brilhos em estrela (lendárias)
    const t = performance.now() / 1000; g.fillStyle = st.rare === 'gold' ? '#fffbe0' : '#fff';
    for (const [x, y, o, z] of [[0.2, -0.42, 0, 0.2], [-0.45, 0.3, 1.1, 0.15], [0.55, 0.4, 2.1, 0.13]]) { const q = z * Math.max(0, Math.sin(t * 1.9 + o + 1)); if (q < 0.02) continue; const w = q * 0.2; g.beginPath(); g.moveTo(x, y - q); g.lineTo(x + w, y - w); g.lineTo(x + q, y); g.lineTo(x + w, y + w); g.lineTo(x, y + q); g.lineTo(x - w, y + w); g.lineTo(x - q, y); g.lineTo(x - w, y - w); g.closePath(); g.fill(); }
  }
}
function drawShell(g, x, y, s, T) { // concha de bónus (vieira com pérola)
  g.save(); g.translate(x, y); g.scale(s * 1.5, s * 1.5);
  const gl = g.createRadialGradient(0, 0, 10, 0, 0, 80 + Math.sin(T * 4) * 8); gl.addColorStop(0, 'rgba(255,255,190,.9)'); gl.addColorStop(1, 'rgba(255,255,190,0)'); g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 90, 0, TAU); g.fill();
  const n = 9, a0 = Math.PI * 1.02, a1 = Math.PI * 1.98, cy = 22;
  g.beginPath(); g.moveTo(-8, cy); g.lineTo(-44, cy - 6);
  for (let i = 0; i < n; i++) { const am = a0 + (i + 0.5) * (a1 - a0) / n, ae = a0 + (i + 1) * (a1 - a0) / n; g.quadraticCurveTo(Math.cos(am) * 56, cy + Math.sin(am) * 52, Math.cos(ae) * 48, cy + Math.sin(ae) * 46); }
  g.lineTo(8, cy); g.closePath(); const sg = g.createLinearGradient(0, -34, 0, 26); sg.addColorStop(0, '#ffe3ef'); sg.addColorStop(1, '#ff8fbd'); g.fillStyle = sg; g.fill();
  g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = '#d6407f'; g.stroke(); g.lineWidth = 2; g.beginPath();
  for (let i = 0; i <= n; i++) { const a = a0 + i * (a1 - a0) / n; g.moveTo(0, cy); g.lineTo(Math.cos(a) * 47, cy + Math.sin(a) * 45); } g.stroke();
  g.fillStyle = '#f2b98f'; g.beginPath(); g.roundRect(-16, cy - 2, 32, 11, 4); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 2, 12, 0, TAU); g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#a9b7ff'; g.stroke(); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(-4, -2, 4, 0, TAU); g.fill();
  const tw = (Math.sin(T * 5) + 1) / 2; g.fillStyle = 'rgba(255,255,255,' + (0.5 + tw * 0.5) + ')'; const q = 8 + tw * 9; g.beginPath(); g.moveTo(40, -36 - q); g.lineTo(43, -36); g.lineTo(40, -36 + q); g.lineTo(37, -36); g.fill(); g.beginPath(); g.moveTo(40 - q, -36); g.lineTo(40, -39); g.lineTo(40 + q, -36); g.lineTo(40, -33); g.fill();
  g.restore();
}
function paintSkin(canvas, id) {
  const g = canvas.getContext('2d'), w = canvas.width; g.clearRect(0, 0, w, w); g.save(); g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, TAU); g.clip();
  const bg = g.createLinearGradient(0, 0, 0, w); bg.addColorStop(0, '#eef4f7'); bg.addColorStop(1, '#dbe7ed'); g.fillStyle = bg; g.fillRect(0, 0, w, w);
  g.translate(w * 0.5, w * 0.5); g.scale(w * 0.36, w * 0.36); g.rotate(-0.3); g.translate(0.1, 0); drawCr(g, 1, stOf(id, 195), 1.2); g.restore();
}

// o teu peixe em grande no menu: sem fundo, virado para o botão de jogar
function paintHero(canvas, id, ph) {
  const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height; g.clearRect(0, 0, w, h); g.save();
  g.translate(w * 0.56, h * 0.5 + Math.sin(ph * 0.35) * h * 0.02); g.rotate(-0.1); g.scale(w * 0.27, w * 0.27); drawCr(g, 1, stOf(id, 195), ph); g.restore();
}

export { TIERS, tierLv, tierOf, SK, hueStyle, stOf, SHOAL_ST, drawCr, drawShell, paintSkin, paintHero };
