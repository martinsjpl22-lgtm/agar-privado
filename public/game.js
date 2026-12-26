(() => {
'use strict';
const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d'), TAU = Math.PI * 2;
const store = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} } };
const S = { ws: null, me: 0, inRoom: false, alive: false, W: 10600, H: 10600, host: 0, bots: 0, def: false, code: '', rk: 0 };
const A = { token: store.get('agar_token'), user: null, skins: null, fr: null, modal: '' };
const players = new Map(), cells = new Map(), viruses = new Map(), ejects = new Map(), pellets = new Map(), shoal = new Map();
let gen = 0, lbTimer = null, lb = [], vw = 0, vh = 0, dpr = 1, lastMass = -1, ejTimer = null, retry = 0, wsQueue = null, toastT = null;
S.shell = null; S.nets = [];
const cam = { x: 3500, y: 3500, s: 1 }, mouse = { x: 0, y: 0 };
const params = new URLSearchParams(location.search);
const rad = m => 10 * Math.sqrt(m);
const fmtN = n => Math.floor(n).toLocaleString('pt-PT');
const menuOpen = () => !$('menu').classList.contains('hidden');

const rnd = seed => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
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
  const bg = g.createLinearGradient(0, 0, 0, w); bg.addColorStop(0, '#e4f8ff'); bg.addColorStop(1, '#9fe0ef'); g.fillStyle = bg; g.fillRect(0, 0, w, w);
  g.translate(w * 0.5, w * 0.5); g.scale(w * 0.36, w * 0.36); g.rotate(-0.3); g.translate(0.1, 0); drawCr(g, 1, stOf(id, 195), 1.2); g.restore();
}

// ---------- utilitários de interface ----------
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (props) for (const k in props) { const v = props[k]; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
const icon = cur => h('span', { class: 'ic ic-' + cur });
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2600); }
// ---------- poderes ----------
const cdEnd = {};
const invOf = () => (A.user && A.user.inv) || {};
function renderPowerBar() {
  renderMinions(); const bar = $('pbar'), btn = $('pwBtn'); bar.textContent = '';
  const inv = invOf(), tot = Object.values(inv).reduce((a, n) => a + n, 0);
  btn.classList.toggle('hidden', !(A.user && S.inRoom)); $('pwN').textContent = tot || '';
  if (!A.user || !A.powers) return;
    const mine = A.powers.map((p, i) => [p, i]).filter(([p]) => inv[p.id] > 0);
  if (!mine.length) bar.append(h('p', { class: 'pnone' }, 'Sem poderes. Compra na Loja.'));
  mine.forEach(([p, i]) => bar.append(h('button', { class: 'pw', id: 'pw_' + p.id, title: p.name + ' (tecla ' + (i + 1) + ')', onclick: () => { usePower(p.id); bar.classList.add('hidden'); } },
    h('span', { class: 'pe' }, p.emoji), h('span', { class: 'px' }, '\u00d7' + inv[p.id]), h('span', { class: 'pcd' }))));
  tickBar();
}
let pbarT = 0;
const pbarShow = on => { $('pbar').classList.toggle('hidden', !on); clearTimeout(pbarT); if (on) pbarT = setTimeout(() => pbarShow(false), 5000); };
$('pwBtn').onclick = () => pbarShow($('pbar').classList.contains('hidden'));
$('pbar').addEventListener('pointerdown', () => pbarShow(true));
// ---------- bots do administrador (40 bots que obedecem ao dono) ----------
var MN_MODES = [['feed', '🍽️', 'Feed', 'Giram a soltar comida até ficarem vazios'], ['track', '🧲', 'Track', 'Vêm ter contigo e dividem-se para dentro de ti'], ['shooter', '🎯', 'Shooter', 'Disparam o espinho em quem está perto'], ['farm', '💥', 'Farm', 'Explodem nos espinhos']];
var MN = { on: false, mode: 'feed', n: 0 }; try { const m = localStorage.getItem('agar_mn'); if (MN_MODES.some(x => x[0] === m)) MN.mode = m; } catch (e) {}
function renderMinions() {
  if (!MN) return; // ainda a carregar
  const adm = !!(A.user && A.user.admin && S.inRoom), btn = $('mnBtn'), box = $('mnBox');
  btn.classList.toggle('hidden', !adm); btn.classList.toggle('on', MN.on); $('mnN').textContent = MN.on ? MN.n : '';
  if (!adm) { box.classList.add('hidden'); return; }
  box.textContent = ''; box.classList.toggle('info', !!MN.info);
  const sel = h('select', { class: 'mnsel', 'aria-label': 'Modo dos bots', onchange: e => { MN.mode = e.target.value; try { localStorage.setItem('agar_mn', MN.mode); } catch (x) {} if (MN.on) send({ t: 'minions', mode: MN.mode }); renderMinions(); } },
    ...MN_MODES.map(([k, e, n]) => h('option', { value: k, selected: MN.mode === k }, e + ' ' + n)));
  box.append(h('div', { class: 'mnrow' },
    h('button', { class: 'mnact' + (MN.on ? ' on' : ''), onclick: () => send({ t: 'minions', on: !MN.on, mode: MN.mode }) }, MN.on ? 'Desativar' : 'Ativar'),
    sel,
    h('button', { class: 'mninfo' + (MN.info ? ' on' : ''), 'aria-label': 'Informações dos modos', 'aria-expanded': MN.info ? 'true' : 'false', onclick: () => { MN.info = !MN.info; renderMinions(); } }, 'i')));
  if (MN.info) box.append(h('ul', { class: 'mnlist' }, ...MN_MODES.map(([k, e, n, d]) => h('li', { class: MN.mode === k ? 'sel' : '' }, h('b', null, e + ' ' + n + ': '), d))));
}
const mnShow = on => { $('mnBox').classList.toggle('hidden', !on); $('mnBtn').setAttribute('aria-expanded', on ? 'true' : 'false'); if (on) { pbarShow(false); renderMinions(); } };
$('mnBtn').onclick = () => mnShow($('mnBox').classList.contains('hidden'));
// pausa e poderes fecham sozinhos ao fim de 5 s ou ao tocar fora
let pauseT = 0;
function pauseWatch() { clearTimeout(pauseT); if ($('menu').classList.contains('pausemode') && !$('menu').classList.contains('hidden')) pauseT = setTimeout(() => { if ($('menu').classList.contains('pausemode') && !$('menu').classList.contains('hidden')) $('play').click(); }, 5000); }
document.addEventListener('pointerdown', e => {
  const t = e.target;
  if (!$('pbar').classList.contains('hidden') && !t.closest('#pbar') && !t.closest('#pwBtn')) pbarShow(false);
  if (!$('mnBox').classList.contains('hidden') && !t.closest('#mnBox') && !t.closest('#mnBtn')) mnShow(false);
  const mn = $('menu');
  if (mn.classList.contains('pausemode') && !mn.classList.contains('hidden') && !t.closest('.center') && !t.closest('#pauseBtn') && !t.closest('#modal')) $('play').click();
}, true);
// botões de dividir / soltar bolha ficam cinzentos quando não se podem usar
function updateActBtns() {
  let n = 0, big = 0, netted = false;
  for (const c of cells.values()) if (c.o === S.me) { n++; if (c.m > big) big = c.m; if (c.f & 1) netted = true; }
  const ok = S.inRoom && S.alive && !netted && n > 0;
  $('bSplit').classList.toggle('off', !(ok && n < 16 && big >= 36));
  $('bEject').classList.toggle('off', !(ok && big >= 35));
}
setInterval(updateActBtns, 150);
function usePower(id) { if (S.inRoom && S.alive && !menuOpen() && invOf()[id] > 0) send({ t: 'pw', id }); }
function tickBar() { const n = performance.now(); for (const id in cdEnd) { const b = $('pw_' + id); if (!b) continue; const left = cdEnd[id] - n; b.classList.toggle('cd', left > 0); b.querySelector('.pcd').textContent = left > 0 ? Math.ceil(left / 1000) : ''; } }
setInterval(tickBar, 250);
async function loadCatalog() { if (A.powers) return; const r = await api('/api/skins'); if (r.ok) { A.skins = r.d.skins; A.powers = r.d.powers; renderPowerBar(); } }
let bannerT = null;
function banner(msg) { const t = $('banner'); t.textContent = msg; t.classList.add('show'); clearTimeout(bannerT); bannerT = setTimeout(() => t.classList.remove('show'), 2200); }
function onEvent(m) {
  if (m.k === 'shellspawn') banner('\u{1F41A} Concha dourada no mapa');
  else if (m.k === 'net') banner(m.id === S.me ? '\u{1F578}\uFE0F Preso 5 s' : (m.by || 'Alguém') + ' prendeu ' + (m.name || 'alguém'));
  else if (m.k === 'shell') banner(m.id === S.me ? '\u{1F41F} +100 peixes' : (m.name || 'Alguém') + ' apanhou a concha');
}
function showMsg(msg, good) { $('msg').textContent = msg || ''; $('msg').classList.toggle('good', !!good); }
async function api(path, method = 'GET', body) {
  try {
    const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', ...(A.token ? { Authorization: 'Bearer ' + A.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    let d = {}; try { d = await r.json(); } catch (e) {} return { ok: r.ok, status: r.status, d };
  } catch (e) { return { ok: false, status: 0, d: { error: 'Sem ligação ao servidor.' } }; }
}

// ---------- rede ----------
function send(o) { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(o)); }
function openWs() {
  if (S.ws && S.ws.readyState <= 1) return;
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); S.ws = ws;
  ws.onopen = () => { retry = 0; if (A.token) send({ t: 'auth', token: A.token }); if (wsQueue) { const f = wsQueue; wsQueue = null; showMsg(''); f(); } };
  ws.onmessage = e => onMsg(JSON.parse(e.data));
  ws.onclose = () => {
    if (S.ws !== ws) return; S.ws = null; const was = S.inRoom; S.inRoom = false; S.alive = false; $('hud').classList.add('hidden');
    if (was) { cells.clear(); pellets.clear(); showMenu('Ligação perdida. Tenta novamente.'); }
    setTimeout(openWs, Math.min(8000, 1000 * ++retry));
  };
}
function whenOpen(f) { if (S.ws && S.ws.readyState === 1) f(); else { wsQueue = f; showMsg('A ligar ao servidor...'); openWs(); } }
function onMsg(m) {
  switch (m.t) {
    case 'init': SFX.game(true); SFX.play('start'); mySt.n = 0; MN.on = false; MN.n = 0; for (const k in cdEnd) delete cdEnd[k];
      S.me = m.id; S.W = m.W; S.H = m.H; S.host = m.host; S.bots = m.bots; S.def = m.def; S.pub = m.pub; S.level = m.level || 'normal'; S.code = m.code; S.inRoom = true; S.alive = true; S.rk = 0;
      players.clear(); cells.clear(); viruses.clear(); ejects.clear(); pellets.clear();
      m.players.forEach(p => players.set(p[0], { n: p[1], h: p[2], s: p[3] || '' }));
      closeModal(); renderPowerBar(); invite = ''; $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); updateHud(); updateFriendsHud();
      history.replaceState(null, '', '?sala=' + S.code); sendView(); break;
    case 'pl': players.set(m.p[0], { n: m.p[1], h: m.p[2], s: m.p[3] || '' }); break;
    case 'rm': players.delete(m.id); break;
    case 'room': S.host = m.host; S.bots = m.bots; updateHud(); break;
    case 'restart': S.alive = true; if ($('menu').classList.contains('deadmode')) $('menu').classList.add('hidden'); for (const k in cdEnd) delete cdEnd[k]; tickBar(); break;
    case 'dead': S.alive = false; SFX.play('dead'); for (const k in cdEnd) delete cdEnd[k]; tickBar(); showMenu('Foste comido por ' + (m.by || 'alguém')); showStats(m); break;
    case 'lvl': S.level = m.level; $('hlvl').value = m.level; break;
    case 'err': if (A.modal === 'extra' && $('xmsg')) $('xmsg').textContent = m.m; else showMenu(m.m); break;
    case 'rooms': S.rooms = m.list; if (A.modal === 'extra') fillRooms(); break;
    case 'autherr': if (A.token) logout(true); break;
    case 'fchg': refreshFriends(); break;
    case 's': snapshot(m); break;
    case 'ev': SFX.play('event'); onEvent(m); break;
    case 'pw': if (m.no) { banner('\u{1F578}\uFE0F Sem alvo ao alcance'); break; } SFX.play('power'); cdEnd[m.id] = performance.now() + m.cd; tickBar(); break;
    case 'inv': if (A.user) { A.user.inv = m.inv; renderPowerBar(); } break;
    case 'minions': MN.on = m.on; MN.n = m.n; if (m.mode) MN.mode = m.mode; renderMinions(); break;
    case 'coins': if (A.user) { const d = m.coins - A.user.coins; A.user.coins = m.coins; if (d > 0) SFX.play('coin'); renderProfile(); if (A.modal === 'shop') renderShop(); const w = $('wonN');
      if (m.won && w && $('menu').classList.contains('deadmode')) w.textContent = '+' + fmtN(m.won); else if (m.won) toast('Ganhaste ' + fmtN(m.won) + ' moedas'); else if (d > 0) toast('Recebeste ' + fmtN(d) + ' moedas!'); } break;
  }
}
let lastSnap = 0, snapT = 0, showMass = !!store.get('agar_mass');
// efeitos curtos: a comida (e quem é comido) encolhe para dentro de quem o comeu
const fx = [];
// sons da tua criatura: dividir, rebentar num espinho e subir de fase
const mySt = { n: 0, lv: 0 }; let splitAt = -1e9;
function mySounds() {
  let n = 0, tot = 0, big = 0; for (const c of cells.values()) if (c.o === S.me) { n++; tot += c.m; if (c.m > big) big = c.m; }
  const lv = tierLv(big);
  if (mySt.n && n > mySt.n) SFX.play(performance.now() - splitAt < 600 ? 'split' : 'burst');
  if (mySt.n && lv > mySt.lv) { SFX.play('level'); mySt.lv = lv; } else if (!mySt.n) mySt.lv = lv;
  mySt.n = n;
}
function eater(x, y, pad, min) { let b = null, bd = 0; for (const c of cells.values()) { if (c.g !== gen || c.r <= min) continue; const d = Math.hypot(c.x - x, c.y - y) - c.r - pad; if (d < bd) { bd = d; b = c; } } return b; }
const DBG = new URLSearchParams(location.search).has('debug'); const dbg = { iv: [], fr: [], el: null };
if (DBG) { dbg.el = document.createElement('div'); dbg.el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;font:12px monospace;background:#000a;color:#0f0;padding:4px 6px;border-radius:4px;pointer-events:none;white-space:pre'; document.body.append(dbg.el);
  setInterval(() => { const a = dbg.iv.splice(0), f = dbg.fr.splice(0); if (!a.length) return; a.sort((x, y) => x - y); f.sort((x, y) => x - y); const q = (v, p) => v[Math.floor(v.length * p)] | 0;
    dbg.el.textContent = 'snap/s ' + a.length + '  intervalo ms p50 ' + q(a, .5) + ' p90 ' + q(a, .9) + ' max ' + a[a.length - 1] + '\nfps ' + f.length + '  frame ms p50 ' + q(f, .5) + ' max ' + f[f.length - 1] + '  células ' + cells.size + ' bolinhas ' + pellets.size; }, 2000); }
function snapshot(m) {
  gen++; const tn = performance.now(), dtS = lastSnap ? Math.min(0.25, (tn - lastSnap) / 1000) : 0; if (DBG && lastSnap) dbg.iv.push(tn - lastSnap); lastSnap = tn; snapT = tn;
  for (const c of m.c) {
    const tr = rad(c[4]); let e = cells.get(c[0]);
    if (!e) { e = { x: c[2], y: c[3], r: tr, vx: 0, vy: 0, ang: Math.random() * TAU, lx: c[2], ly: c[3], ph: Math.random() * 6 }; cells.set(c[0], e); }
    else if (dtS > 0.005) { const a = Math.min(1, dtS * 8); e.vx += ((c[2] - e.tx) / dtS - e.vx) * a; e.vy += ((c[3] - e.ty) / dtS - e.vy) * a; }
    e.o = c[1]; e.tx = c[2]; e.ty = c[3]; e.tr = tr; e.m = c[4]; e.f = c[5] || 0; e.g = gen;
  }
  for (const v of m.v) { let e = viruses.get(v[0]); if (!e) { e = { x: v[1], y: v[2], r: rad(v[3]) }; viruses.set(v[0], e); } e.tx = v[1]; e.ty = v[2]; e.tr = rad(v[3]); e.g = gen; }
  for (const v of m.e) { let e = ejects.get(v[0]); if (!e) { e = { x: v[1], y: v[2] }; ejects.set(v[0], e); } e.tx = v[1]; e.ty = v[2]; e.h = v[3]; e.g = gen; }
  for (const [id, e] of cells) if (e.g !== gen) { cells.delete(id); const t = eater(e.tx, e.ty, e.r * 0.4, e.r); if (t && t.o === S.me && e.o !== S.me) SFX.play('eat', e.r / 700); else if (t && e.o === S.me && t.o !== S.me) SFX.play('hurt'); if (t && fx.length < 80) fx.push({ e, t, x: e.x, y: e.y, a: 0, d: 0.2 }); }
  for (const [id, e] of viruses) if (e.g !== gen) viruses.delete(id);
  for (const [id, e] of ejects) if (e.g !== gen) ejects.delete(id);
  S.shell = m.sl || null; S.nets = m.nt || [];
  for (const f of m.sh || []) { let e = shoal.get(f[0]); if (!e) { e = { x: f[1], y: f[2], ang: 0, lx: f[1], ly: f[2], ph: Math.random() * 6, st: f[0] % 3 }; shoal.set(f[0], e); } e.tx = f[1]; e.ty = f[2]; e.g = gen; }
  for (const [id, e] of shoal) if (e.g !== gen) shoal.delete(id);
  for (const p of m.pa) pellets.set(p[0], p);
  mySounds();
  for (const id of m.pr) { const p = pellets.get(id); if (!p) continue; pellets.delete(id); if (fx.length < 60) { const t = eater(p[1], p[2], 30, 0); if (t && t.o === S.me) SFX.play('pellet'); if (t) fx.push({ c: PEL[p[3]], t, x: p[1], y: p[2], a: 0, d: 0.12 }); } }
  if (m.lb) { lb = m.lb; S.rk = m.rk || 0; if ($('lb').classList.contains('open')) renderLb(); setCount(m.n); }
}

// ---------- classificação retrátil (abre ao clicar, fecha em 5 s) ----------
function renderLb() {
  const ol = $('lbl'); ol.textContent = '';
  const add = (pos, name, tot, cls) => ol.append(h('li', cls ? { class: cls } : null, pos ? [h('i', null, String(pos)), h('span', null, name), tot == null ? null : h('em', null, fmtN(tot))] : null));
  let inTop = false;
  lb.slice(0, 5).forEach((r, i) => { const me = r[0] === S.me; if (me) inTop = true; add(i + 1, r[1] || 'Sem nome', r[2], me ? 'me' : ''); });
  if (!inTop && S.alive && S.rk > 0) { add(0, '', null, 'gap'); const p = players.get(S.me); add(S.rk, (p && p.n) || 'Tu', lastMass, 'me'); }
}
function setLb(open) {
  clearTimeout(lbTimer); $('lb').classList.toggle('open', open); $('lbBtn').setAttribute('aria-expanded', open);
  if (open) { renderLb(); lbTimer = setTimeout(() => setLb(false), 5000); }
}
$('lbBtn').onclick = () => setLb(!$('lb').classList.contains('open'));
$('pauseBtn').onclick = () => { if (!S.inRoom) return; if (!$('menu').classList.contains('hidden') && $('menu').classList.contains('pausemode')) $('play').click(); else showMenu(''); };

// ---------- menu ----------
const isTouch = matchMedia('(pointer:coarse)').matches;
function lockLandscape() { try { if (isTouch && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }
let invite = (params.get('sala') || '').toUpperCase().slice(0, 12);
function fmtT(s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function showStats(m) {
  const el = $('stats'); el.textContent = ''; el.classList.toggle('hidden', !m);
  if (m) el.append(h('div', { class: 'st' }, h('b', null, fmtT(m.secs || 0)), h('span', { class: 'sl' }, 'Tempo')), h('div', { class: 'st' }, h('b', null, String(m.eaten || 0)), h('span', { class: 'sl' }, 'Comidos')), h('div', { class: 'st' }, h('b', null, fmtN(m.peak || 0)), h('span', { class: 'sl' }, 'Pontos')),
    // com conta, o ganho só aparece depois de gravado no servidor
    m.coins === undefined ? '' : h('div', { class: 'st won' }, h('b', A.user ? { id: 'wonN' } : null, A.user && m.coins ? '…' : fmtN(m.coins || 0)), h('span', { class: 'sl' }, A.user ? 'Moedas' : 'Moedas (com conta)')));
}
function sndLabel() { $('snd').textContent = SFX.silent() ? 'Ligar o som' : 'Desligar o som'; }
$('snd').onclick = () => { SFX.toggle(); sndLabel(); };
function showMenu(msg) {
  sndLabel(); $('snd').classList.toggle('hidden', !(S.inRoom && S.alive)); if (!S.inRoom) SFX.game(false);
  setLb(false); closeModal(); showMsg(msg); if (!msg || msg.indexOf('comido') < 0) showStats(null);
  $('menu').classList.remove('hidden');
  $('play').textContent = S.inRoom ? (S.alive ? 'Continuar' : 'Jogar de novo') : (invite ? 'Entrar na sala ' + invite : 'Jogar');
  $('extra').classList.toggle('hidden', S.inRoom); $('menu').classList.toggle('pausemode', S.inRoom && S.alive); $('menu').classList.toggle('deadmode', S.inRoom && !S.alive); pauseWatch();
  $('leave').classList.toggle('hidden', !S.inRoom);
}
function updateHud() {
  $('rcode').textContent = S.code + (S.def ? '' : S.pub ? ' \u00b7 p\u00fablica' : ' \u00b7 privada');
  $('host').classList.toggle('hidden', !(S.host === S.me && !S.def));
  $('copy').classList.toggle('hidden', !!S.def);
  $('hlvl').value = S.level || 'normal'; $('hbots').value = S.bots; $('hbv').textContent = S.bots; $('count').textContent = ''; $('rbox').classList.toggle('hidden', !!S.def); $('info').classList.toggle('hidden', !!S.def);
}
const ICO_PL = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z"/></svg>';
const ICO_FR = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.8 3-6 7-6s7 2.2 7 6z"/><circle cx="17.5" cy="9" r="2.8"/><path d="M17 14c3.2 0 5.5 1.8 5.5 5H18c0-2-.4-3.6-1-5z"/></svg>';
function setCount(n) { const el = $('count'); el.textContent = ''; el.insertAdjacentHTML('beforeend', ICO_PL); el.append(String(n)); }
function updateFriendsHud() {
  const el = $('fhud'); if (!A.user || !A.fr) { el.textContent = ''; return; }
  const n = A.fr.friends.filter(f => f.room && f.room === S.code).length; el.textContent = ''; el.insertAdjacentHTML('beforeend', ICO_FR); if (n) el.append(String(n)); else el.textContent = '';
}
const nick = () => { const n = $('nick').value.trim(); store.set('agar_nick', n); return n; };
function joinRoom(create, code, opts = {}) {
  const name = nick();
  whenOpen(() => {
    if (S.inRoom) { send({ t: 'leave' }); S.inRoom = false; }
    send(create ? { t: 'join', create: true, bots: opts.bots, pub: !!opts.pub, level: opts.level, name } : { t: 'join', room: code || 'GERAL', name });
  });
}
$('play').onclick = () => {
  if (S.inRoom) { if (!S.alive) { send({ t: 'respawn', name: nick() }); S.alive = true; } $('menu').classList.add('hidden'); }
  else joinRoom(false, invite || 'GERAL');
};
$('extra').onclick = () => openModal('extra');
$('leave').onclick = () => { send({ t: 'leave' }); S.inRoom = false; S.alive = false; $('hud').classList.add('hidden'); history.replaceState(null, '', location.pathname); invite = ''; cells.clear(); pellets.clear(); renderPowerBar(); showMenu(''); };
$('hbots').oninput = e => ($('hbv').textContent = e.target.value);
$('hlvl').onchange = e => send({ t: 'cfg', level: e.target.value });
$('hbots').onchange = e => send({ t: 'cfg', bots: +e.target.value });
$('restart').onclick = () => { if (confirm('Reiniciar a partida para todos?')) send({ t: 'restart' }); };
$('copy').onclick = () => {
  const link = location.origin + '/?sala=' + S.code;
  (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => ($('copy').textContent = 'Copiado!'), () => prompt('Link de convite:', link));
  setTimeout(() => ($('copy').textContent = 'Copiar convite'), 1500);
};
$('clearNick').onclick = () => { $('nick').value = ''; store.set('agar_nick', ''); $('nick').focus(); };
for (const b of document.querySelectorAll('[data-plus]')) b.onclick = () => openModal('auth');
$('nick').value = store.get('agar_nick');
if (invite) showMsg('Convite para a sala ' + invite, true);
$('nick').addEventListener('keydown', e => { if (e.key === 'Enter') $('play').click(); });

// ---------- conta ----------
function renderProfile() { paintSkin($('avc'), A.user && A.user.skin); $('coins').textContent = fmtN(A.user ? A.user.coins : 0); for (const b of document.querySelectorAll('[data-plus]')) b.classList.toggle('hidden', !!A.user); $('bAdmin').classList.toggle('hidden', !(A.user && A.user.admin)); renderMinions(); }
// ---------- recompensa diária ----------
let dailyT = 0, dailyShown = false;
function syncDaily() {
  const d = A.user && A.user.daily; $('dbadge').classList.toggle('hidden', !(d && d.ready)); clearTimeout(dailyT);
  if (d && !d.ready) dailyT = setTimeout(loadMe, (d.wait + 5) * 1000); // à meia-noite volta a haver prémio
}
async function loadMe() { if (!A.token) return; const r = await api('/api/me'); if (r.ok) setUser(r.d.user); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && A.user && !A.user.daily.ready) loadMe(); });
// abre sozinha uma vez por visita, só no menu e se houver prémio
function offerDaily() { if (dailyShown || invite || S.inRoom || A.modal || !A.user || !A.user.daily.ready) return; dailyShown = true; openModal('daily'); }
$('bDaily').onclick = () => openModal(A.user ? 'daily' : 'auth');
function renderDaily() {
  const body = $('mbody'), d = A.user.daily, msg = h('p', { class: 'phint' }); body.textContent = '';
  msg.textContent = d.ready ? 'Entra todos os dias para receberes mais. Se falhares um dia, recomeça no dia 1.' : 'Volta amanhã para receberes ' + d.amounts[d.done % 7] + ' moedas.';
  const claim = async e => {
    const b = e.currentTarget; b.disabled = true; const r = await api('/api/daily', 'POST', {});
    if (r.status === 401) return logout(true);
    if (r.ok) { SFX.play('coin'); setUser(r.d.user); toast('+' + r.d.amount + ' moedas'); } else { toast(r.d.error || 'Erro.'); await loadMe(); }
    if (A.modal === 'daily') renderDaily();
  };
  body.append(h('h2', { id: 'mtitle' }, 'Recompensa diária'), msg,
    h('ol', { class: 'days' }, d.amounts.map((n, i) => h('li', { class: i < d.done ? 'done' : d.ready && i === d.done ? 'now' : '' }, h('span', null, 'Dia ' + (i + 1)), i < d.done ? h('i', { 'aria-label': 'recebido' }, '✓') : icon('coin'), h('b', null, String(n))))),
    d.ready ? h('button', { class: 'btn green full', onclick: claim }, 'Receber ' + d.amounts[d.done] + ' moedas') : h('button', { class: 'btn full', onclick: closeModal }, 'Fechar'));
}
function setUser(u) { A.user = u; syncDaily(); renderProfile(); if (A.modal === 'settings') { $('mbody').textContent = ''; renderSettings(); } renderPowerBar(); if (S.inRoom) updateFriendsHud(); }
async function loadMe() {
  if (!A.token) { renderProfile(); return; }
  const r = await api('/api/me');
  if (r.ok) { setUser(r.d.user); refreshFriends(); if (!$('nick').value) $('nick').value = r.d.user.username; offerDaily(); }
  else if (r.status === 401) logout(true); else renderProfile();
}
function onAuthed(d) {
  A.token = d.token; store.set('agar_token', d.token); setUser(d.user); send({ t: 'auth', token: d.token });
  if (!$('nick').value) $('nick').value = d.user.username; refreshFriends(); closeModal(); toast('Bem-vindo, ' + d.user.username + '!'); offerDaily();
}
function logout(silent) {
  A.token = ''; store.set('agar_token', ''); A.fr = null; setUser(null); send({ t: 'logout' }); renderBadge(); updateFriendsHud();
  if (!silent) toast('Sessão terminada.'); else showMsg('A tua sessão expirou. Entra outra vez.');
  if (A.modal) openModal('auth');
}

// ---------- amigos ----------
async function refreshFriends() {
  if (!A.token) { A.fr = null; renderBadge(); return; }
  const r = await api('/api/friends');
  if (r.ok) { A.fr = r.d; renderBadge(); updateFriendsHud(); if (A.modal === 'friends') renderFriends(); } else if (r.status === 401) logout(true);
}
function renderBadge() {
  const b = $('fbadge'); const inc = A.fr ? A.fr.incoming.length : 0, on = A.fr ? A.fr.friends.filter(f => f.online).length : 0;
  b.classList.toggle('hidden', !(inc || on)); b.classList.toggle('green', !inc); b.textContent = inc || on;
}
setInterval(() => { if (A.token) refreshFriends(); }, 45000);

// ---------- janelas ----------
function closeModal() { SFX.demo(false); A.modal = ''; $('modal').classList.add('hidden'); }
function openModal(kind, arg) {
  A.modal = kind; $('modal').classList.remove('hidden'); const body = $('mbody'); body.textContent = '';
  ({ auth: renderAuth, extra: renderExtra, friends: renderFriends, shop: renderShop, settings: renderSettings, admin: renderAdmin, daily: renderDaily })[kind](arg);
  const f = body.querySelector('input,button'); (isTouch ? $('mclose') : f || $('mclose')).focus({ preventScroll: true }); body.scrollTop = 0;
}
$('mclose').onclick = closeModal; $('mback').onclick = closeModal;
$('bFriends').onclick = () => { openModal('friends'); refreshFriends(); };
$('bShop').onclick = $('avatar').onclick = () => openModal('shop');
$('bSet').onclick = () => openModal('settings');
$('bAdmin').onclick = () => openModal('admin');

// Painel de administrador (só aparece para contas de administrador; o servidor volta a confirmar).
const fmtDur = s => { s = +s || 0; const hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60); return hh ? hh + ' h ' + mm + ' min' : mm ? mm + ' min ' + (s % 60) + ' s' : (s % 60) + ' s'; };
const fmtDate = t => { if (!t) return '—'; const d = new Date(+t), dd = Math.floor((Date.now() - d) / 864e5);
  return d.toLocaleDateString('pt-PT') + ' ' + d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) + (dd === 0 ? ' (hoje)' : dd === 1 ? ' (ontem)' : ' (há ' + dd + ' dias)'); };
async function renderAdmin(tab) {
  tab = tab || A.admTab || 'coins'; A.admTab = tab;
  const body = $('mbody'); body.textContent = '';
  const sel = h('select', { class: 'admsel', 'aria-label': 'Jogador' }, h('option', { value: '' }, 'A carregar jogadores…'));
  const tabs = h('div', { class: 'tabs' }, ...[['coins', 'Moedas'], ['stats', 'Estatísticas']].map(([k, t]) => h('button', { class: 'tab' + (k === tab ? ' on' : ''), onclick: () => renderAdmin(k) }, t)));
  const pane = h('div', { class: 'adm' }), msg = h('p', { class: 'err', role: 'alert' });
  body.append(h('h2', { id: 'mtitle' }, 'Administrador'), tabs, h('div', { class: 'addrow' }, sel), pane, msg);
  const r = await api('/api/admin/users'); if (A.modal !== 'admin') return;
  if (!r.ok) { if (r.status === 401) return logout(true); msg.textContent = r.d.error || 'Erro.'; return; }
  sel.textContent = ''; sel.append(h('option', { value: '' }, 'Escolhe um jogador (' + r.d.users.length + ')'), ...r.d.users.map(n => h('option', { value: n }, n)));
  if (A.admSel && r.d.users.includes(A.admSel)) sel.value = A.admSel;
  const call = async (path, data) => {
    msg.textContent = ''; if (!sel.value) { msg.textContent = 'Escolhe um jogador.'; return null; }
    const x = await api(path, 'POST', { username: sel.value, ...data }); if (x.ok) return x.d;
    if (x.status === 401) logout(true); else msg.textContent = x.d.error || 'Erro.'; return null;
  };
  if (tab === 'coins') {
    const amt = h('input', { type: 'number', inputmode: 'numeric', placeholder: 'Moedas', 'aria-label': 'Quantidade de moedas' }), who = h('p', { class: 'who' });
    const show = p => { who.textContent = p.username + ': ' + p.coins + ' moedas'; if (A.user && p.username === A.user.username) { A.user.coins = p.coins; renderProfile(); } };
    const look = async () => { who.textContent = ''; const d = sel.value && await call('/api/admin/lookup', {}); if (d) show(d.player); };
    const give = async sign => { const n = Math.round(Math.abs(+amt.value)); if (!n) { msg.textContent = 'Escreve quantas moedas.'; return; }
      const d = await call('/api/admin/coins', { amount: sign * n }); if (d) { show(d.player); toast((sign > 0 ? 'Dadas ' : 'Tiradas ') + n + ' moedas a ' + d.player.username + '.'); } };
    sel.onchange = () => { A.admSel = sel.value; look(); };
    pane.append(h('div', { class: 'addrow' }, amt, ...[100, 1000, 10000].map(n => h('button', { class: 'btn gray q', onclick: () => { amt.value = n; } }, String(n)))),
      h('div', { class: 'quick' }, h('button', { class: 'btn green', onclick: () => give(1) }, 'Dar'), h('button', { class: 'btn red', onclick: () => give(-1) }, 'Tirar')), who);
    look();
  } else {
    const grid = h('div', { class: 'astats' });
    const load = async () => {
      grid.textContent = ''; if (!sel.value) return;
      const d = await call('/api/admin/stats', {}); if (!d || A.modal !== 'admin') return; const s = d.stats;
      const pw = Object.entries(s.powers || {}).filter(([, n]) => n > 0), pe = id => ((A.powers || []).find(p => p.id === id) || {}).emoji || id;
      const items = [
        ['Estado', s.online ? (s.room ? 'Online · sala ' + (s.room === 'GERAL' ? 'Geral' : s.room) : 'Online · no menu') : 'Offline'],
        ['Moedas', d.player.coins], ['Partidas', s.games], ['Mortes', s.deaths],
        ['Tempo a jogar', fmtDur(s.play_secs)], ['Pessoas comidas', s.eaten],
        ['Melhor pontuação', s.best], ['Média de pontos', s.games ? Math.round(s.total_pts / s.games) : 0],
        ['Skins', s.skins], ['Amigos', s.friends],
        ['Poderes', pw.length ? pw.map(([k, n]) => pe(k) + ' ' + n).join('  ') : 'Nenhum'],
        ['Última vez', fmtDate(s.last_seen)], ['Conta criada', fmtDate(s.created)],
      ];
      grid.append(...items.map(([k, v]) => h('div', { class: 'ast' }, h('span', { class: 'sl' }, k), h('b', null, String(v)))));
    };
    sel.onchange = () => { A.admSel = sel.value; load(); };
    pane.append(grid, h('p', { class: 'anote' }, 'Partidas, mortes, tempo, comidas e pontos contam a partir de 22/12/2026.'));
    if (!A.powers) api('/api/skins').then(x => { if (x.ok) { A.skins = x.d.skins; A.powers = x.d.powers; } load(); }); else load();
  }
}

// ---------- Extra: entrar com código, salas públicas, criar sala ----------
function fillRooms() {
  const ul = $('xrooms'); if (!ul) return; ul.textContent = '';
  const l = S.rooms || [];
  if (!l.length) { ul.append(h('li', { class: 'frow' }, h('span', { class: 'nm' }, 'Ainda não há salas públicas.', h('small', null, 'Cria a primeira ao lado!')))); return; }
  for (const r of l) ul.append(h('li', { class: 'frow' }, h('span', { class: 'nm' }, 'Sala ' + r.c, h('small', null, r.n + (r.n === 1 ? ' jogador' : ' jogadores') + ' \u00b7 ' + r.b + ' bots')), h('button', { class: 'btn sm green', onclick: () => joinRoom(false, r.c) }, 'Entrar')));
}
function renderExtra() {
  const body = $('mbody'); let pub = A.xpub !== false;
  const msg = h('p', { class: 'err', id: 'xmsg', role: 'alert' });
  const code = h('input', { id: 'xcode', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4, placeholder: '0000', autocomplete: 'off', 'aria-label': 'C\u00f3digo da sala (4 d\u00edgitos)' });
  code.oninput = () => { code.value = code.value.replace(/\D/g, '').slice(0, 4); };
  const enter = () => { if (!/^\d{4}$/.test(code.value)) { msg.textContent = 'O c\u00f3digo tem 4 d\u00edgitos.'; return; } msg.textContent = ''; joinRoom(false, code.value); };
  code.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); enter(); } };
  const lvl = h('select', { class: 'sel' }, [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']].map(([v, t]) => h('option', { value: v, selected: v === (store.get('agar_lvl') || 'normal') }, t)));
  const bots = h('input', { type: 'range', min: 0, max: 115, value: 23 }), bv = h('b', null, '23'); bots.oninput = () => (bv.textContent = bots.value);
  const hint = h('p', { class: 'phint' }), bPub = h('button', { class: 'tab', type: 'button' }, 'P\u00fablica'), bPri = h('button', { class: 'tab', type: 'button' }, 'Privada');
  const sync = () => { A.xpub = pub; bPub.classList.toggle('on', pub); bPri.classList.toggle('on', !pub); hint.textContent = pub ? 'Entra qualquer pessoa. Não dá moedas.' : 'S\u00f3 entra com c\u00f3digo. Não dá moedas.'; };
  bPub.onclick = () => { pub = true; sync(); }; bPri.onclick = () => { pub = false; sync(); }; sync();
  const colA = h('div', { class: 'xcol' },
    h('h3', { class: 'shsec' }, 'Entrar com c\u00f3digo'), h('div', { class: 'addrow' }, code, h('button', { class: 'btn green', type: 'button', onclick: enter }, 'Entrar')),
    h('h3', { class: 'shsec' }, 'Salas p\u00fablicas ', h('button', { class: 'btn sm gray', type: 'button', onclick: () => send({ t: 'rooms' }) }, 'Atualizar')), h('ul', { class: 'flist', id: 'xrooms' }));
  const colB = h('div', { class: 'xcol' },
    h('h3', { class: 'shsec' }, 'Criar sala'), h('div', { class: 'tabs' }, bPub, bPri), hint,
    h('label', { class: 'row' }, 'Bots', bv, bots),
    h('label', { class: 'row' }, 'N\u00edvel dos bots', lvl),
    h('button', { class: 'btn green full', type: 'button', style: 'margin-top:8px', onclick: () => joinRoom(true, null, { pub, bots: +bots.value, level: lvl.value }) }, 'Criar sala'));
  body.append(h('h2', { id: 'mtitle' }, 'Salas'), msg, h('div', { class: 'xgrid' }, colA, colB));
  fillRooms(); send({ t: 'rooms' });
}
function renderSettings() {
  const body = $('mbody'), c = h('input', { type: 'checkbox', id: 'showmass' }), u = A.user;
  c.checked = !!store.get('agar_mass'); c.onchange = () => { showMass = c.checked; store.set('agar_mass', showMass ? '1' : ''); };
  // dois volumes; se o som foi desligado no jogo aparecem a 0, e mexer num volta a ligar
  const sl = (k, t) => h('input', { type: 'range', min: 0, max: 100, step: 5, value: SFX.st.mute ? 0 : SFX.st[k], 'aria-label': t }), vr = sl('vol', 'Sons de ação'), br = sl('bg', 'Som de fundo');
  const move = (k, r, k2) => () => { if (SFX.st.mute && +r.value > 0) SFX.set(k2, 0); SFX.set(k, r.value); };
  vr.oninput = move('vol', vr, 'bg'); vr.onchange = () => SFX.play('eat', 0.3);
  br.oninput = () => { move('bg', br, 'vol')(); SFX.demo(true); };
  const av = h('canvas', { width: 88, height: 88 }); paintSkin(av, u && u.skin);
  const acc = u
    ? h('div', { class: 'accbox' }, av, h('div', { class: 'accinfo' }, h('b', null, u.username), h('small', null, u.email)), h('button', { class: 'btn red sm', onclick: () => logout() }, 'Terminar sessão'))
    : h('div', { class: 'accbox guest' }, h('p', null, 'Entra para guardares skins, poderes e amigos.'), h('div', { class: 'addrow' }, h('button', { class: 'btn green', onclick: () => openModal('auth', 'login') }, 'Entrar'), h('button', { class: 'btn blue', onclick: () => openModal('auth', 'register') }, 'Criar conta')));
  let nameBox = null;
  if (u) {
    const inp = h('input', { type: 'text', value: u.username, maxlength: 15, autocomplete: 'off', 'aria-label': 'Nome de utilizador' }), msg = h('p', { class: 'err', role: 'alert' });
    nameBox = h('form', { class: 'namebox', novalidate: true, onsubmit: async e => {
      e.preventDefault(); msg.className = 'err'; msg.textContent = ''; const v = inp.value.trim(); if (v === u.username) return;
      const r = await api('/api/username', 'POST', { username: v });
      if (r.ok) { const old = u.username; setUser(r.d.user); if ($('nick').value === old) { $('nick').value = r.d.user.username; nick(); } toast('Nome alterado para ' + r.d.user.username); refreshFriends(); }
      else if (r.status === 401) logout(true); else msg.textContent = r.d.error || 'Erro.';
    } }, h('label', { class: 'field' }, h('span', null, 'Mudar de nome'), h('div', { class: 'addrow' }, inp, h('button', { class: 'btn green', type: 'submit' }, 'Guardar'))), msg);
  }
  const inRoomHost = S.inRoom && !S.def && S.host === S.me;
  const lvlSel = h('select', { class: 'sel' }, [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']].map(([v, t]) => h('option', { value: v, selected: v === (inRoomHost ? S.level : (store.get('agar_lvl') || 'normal')) }, t)));
  lvlSel.onchange = () => { store.set('agar_lvl', lvlSel.value); if (inRoomHost) send({ t: 'cfg', level: lvlSel.value }); toast('Nível dos bots: ' + lvlSel.options[lvlSel.selectedIndex].text); };
  const lvlBox = h('div', null, h('label', { class: 'row' }, 'Nível dos bots', lvlSel), h('p', { class: 'phint' }, inRoomHost ? 'Muda já nesta sala.' : S.inRoom && !S.def ? 'Só o anfitrião da sala pode mudar. Fica guardado para as salas que criares.' : 'Vale para as salas que criares. A Sala Geral é sempre Normal.'));
  body.append(h('h2', { id: 'mtitle' }, 'Opções'), h('h3', { class: 'shsec' }, 'Conta'), acc, ...(nameBox ? [nameBox] : []), h('h3', { class: 'shsec' }, 'Jogo'), lvlBox, h('label', { class: 'chk' }, c, 'Mostrar os pontos dos outros jogadores'),
    h('h3', { class: 'shsec' }, 'Som'), h('label', { class: 'row vol' }, h('span', null, 'Sons de ação'), vr), h('label', { class: 'row vol' }, h('span', null, 'Som de fundo'), br),
    isTouch ? '' : h('p', null, 'Controlos: rato para mover · Espaço para dividir · W para soltar bolha · 1-5 para usar poderes · Esc para o menu.'));
}
function renderAuth(mode = 'login') {
  const body = $('mbody'), reg = mode === 'register', err = h('p', { class: 'err', role: 'alert' });
  const inp = (label, type, name, extra) => h('label', { class: 'field' }, h('span', null, label), h('input', { type, name, required: true, autocomplete: type === 'password' ? (reg ? 'new-password' : 'current-password') : (name === 'email' ? 'email' : 'username'), ...extra }));
  const form = h('form', { novalidate: true, onsubmit: async e => {
    e.preventDefault(); err.textContent = ''; const v = n => form.elements[n].value.trim(); const sub = form.querySelector('button[type=submit]'); sub.disabled = true;
    const r = reg ? await api('/api/register', 'POST', { email: v('email'), username: v('username'), password: form.elements.password.value })
                  : await api('/api/login', 'POST', { login: v('login'), password: form.elements.password.value });
    sub.disabled = false; if (r.ok) onAuthed(r.d); else err.textContent = r.d.error || 'Algo correu mal.';
  } },
    reg ? inp('Email', 'email', 'email') : inp('Email ou nome de utilizador', 'text', 'login'),
    reg ? inp('Nome de utilizador (3 a 15 letras, números ou _)', 'text', 'username', { maxlength: 15 }) : null,
    inp(reg ? 'Senha (mínimo 8 caracteres)' : 'Senha', 'password', 'password', { maxlength: 128 }), err,
    h('button', { class: 'btn green full', type: 'submit' }, reg ? 'Criar conta' : 'Entrar'));
  body.append(h('h2', { id: 'mtitle' }, reg ? 'Criar conta' : 'Entrar'),
    h('div', { class: 'tabs' }, h('button', { class: 'tab' + (reg ? '' : ' on'), type: 'button', onclick: () => { body.textContent = ''; renderAuth('login'); } }, 'Entrar'), h('button', { class: 'tab' + (reg ? ' on' : ''), type: 'button', onclick: () => { body.textContent = ''; renderAuth('register'); } }, 'Criar conta')),
    form, h('p', null, 'Com conta guardas as tuas skins, adicionas amigos e vês quem está online.'));
}
function friendRow(skin, name, sub, dotOn, actions) {
  const c = h('canvas', { width: 84, height: 84 }); paintSkin(c, skin);
  return h('li', { class: 'frow' }, dotOn === undefined ? null : h('span', { class: 'dot' + (dotOn ? ' on' : ''), title: dotOn ? 'Online' : 'Offline' }), c, h('div', { class: 'nm' }, name, sub ? h('small', null, sub) : null), actions);
}
function renderFriends() {
  const body = $('mbody'), old = body.querySelector('form.addrow input'), keep = old ? { v: old.value, f: document.activeElement === old } : null; body.textContent = '';
  body.append(h('h2', { id: 'mtitle' }, 'Amigos'));
  if (!A.user) { body.append(h('p', null, 'Entra na tua conta para adicionar amigos e ver quem está online.'), h('button', { class: 'btn green full', onclick: () => openModal('auth') }, 'Entrar / Criar conta')); return; }
  const msg = h('p', { role: 'status' }), inp = h('input', { type: 'text', maxlength: 15, placeholder: 'Nome de utilizador do amigo', 'aria-label': 'Nome de utilizador do amigo', autocomplete: 'off' });
  const act = async (path, name, ok) => { const r = await api(path, 'POST', { username: name }); if (r.ok) { if (ok) toast(ok(r.d)); refreshFriends(); } else { msg.className = 'err'; msg.textContent = r.d.error || 'Erro.'; } return r.ok; };
  body.append(h('form', { class: 'addrow', onsubmit: async e => { e.preventDefault(); const n = inp.value.trim(); if (!n) return; msg.className = ''; msg.textContent = ''; if (await act('/api/friends/add', n, d => d.status === 'accepted' ? 'Agora são amigos!' : 'Pedido enviado a ' + n + '.')) inp.value = ''; } }, inp, h('button', { class: 'btn green', type: 'submit' }, 'Adicionar')), msg);
  if (keep) { inp.value = keep.v; if (keep.f) inp.focus(); }
  const fr = A.fr; if (!fr) { body.append(h('p', null, 'A carregar...')); return; }
  if (fr.incoming.length) body.append(h('h3', null, 'Pedidos recebidos'), h('ul', { class: 'flist' }, fr.incoming.map(f => friendRow(f.skin, f.username, 'quer ser teu amigo', undefined,
    h('div', { class: 'addrow' }, h('button', { class: 'btn sm green', onclick: () => act('/api/friends/accept', f.username, () => f.username + ' é agora teu amigo!') }, 'Aceitar'), h('button', { class: 'btn sm gray', onclick: () => act('/api/friends/remove', f.username) }, 'Recusar'))))));
  body.append(h('h3', null, 'Amigos (' + fr.friends.length + ')'));
  if (!fr.friends.length) body.append(h('p', null, 'Ainda não tens amigos. Escreve acima o nome de utilizador de alguém.'));
  else body.append(h('ul', { class: 'flist' }, fr.friends.map(f => friendRow(f.skin, f.username, f.online ? (f.room ? 'Na sala ' + f.room : 'Online no menu') : 'Offline', f.online,
    h('div', { class: 'addrow' }, f.online && f.room ? h('button', { class: 'btn sm blue', onclick: () => { closeModal(); joinRoom(false, f.room); } }, 'Entrar') : null,
      h('button', { class: 'btn sm gray', 'aria-label': 'Remover ' + f.username, onclick: () => { if (confirm('Remover ' + f.username + ' dos amigos?')) act('/api/friends/remove', f.username, () => 'Amigo removido.'); } }, '✕'))))));
  if (fr.outgoing.length) body.append(h('h3', null, 'Pedidos enviados'), h('ul', { class: 'flist' }, fr.outgoing.map(f => friendRow('', f.username, 'a aguardar resposta', undefined, h('button', { class: 'btn sm gray', onclick: () => act('/api/friends/remove', f.username, () => 'Pedido cancelado.') }, 'Cancelar')))));
}
const RAR = [['lendaria', 'Lendárias'], ['epica', 'Épicas'], ['rara', 'Raras'], ['comum', 'Comuns']];
// na loja, as skins com efeitos mexem-se (só as que estão à vista)
if (!matchMedia('(prefers-reduced-motion:reduce)').matches) setInterval(() => { if (A.modal !== 'shop') return; for (const c of document.querySelectorAll('canvas[data-fx]')) { const r = c.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) paintSkin(c, c.dataset.fx); } }, 50);
async function renderShop() {
  const body = $('mbody'), top = body.querySelector('.sgrid') ? body.scrollTop : 0; body.textContent = '';
  const tab = A.shopTab === 'poderes' ? 'poderes' : 'skins', go = t => () => { A.shopTab = t; body.scrollTop = 0; renderShop(); };
  body.append(h('div', { class: 'shead' }, h('h2', { id: 'mtitle' }, 'Loja'), h('div', { class: 'tabs' }, h('button', { class: 'tab' + (tab === 'skins' ? ' on' : ''), onclick: go('skins') }, 'Skins'), h('button', { class: 'tab' + (tab === 'poderes' ? ' on' : ''), onclick: go('poderes') }, 'Poderes')),
    h('div', { class: 'pill' }, icon('coin'), h('b', null, fmtN(A.user ? A.user.coins : 0)))));
  if (!A.skins) { const r = await api('/api/skins'); if (A.modal !== 'shop') return; if (!r.ok) { body.append(h('p', { class: 'err' }, 'Não foi possível carregar a loja.')); return; } A.skins = r.d.skins; A.powers = r.d.powers; }
  const u = A.user, msg = h('p', { class: 'err', role: 'alert' });
  const upd = async (path, id, ok) => { msg.textContent = ''; const r = await api(path, 'POST', { id }); if (r.ok) { if (path.endsWith('buy')) SFX.play('coin'); setUser(r.d.user); if (ok) toast(ok); renderShop(); return true; } if (r.status === 401) { logout(true); return false; } toast(r.d.error || 'Erro.'); return false; };
  const card = (s) => {
    const have = u && u.owned.includes(s.id), eq = u && u.skin === s.id, c = h('canvas', { width: 168, height: 168 }); paintSkin(c, s.id); if (SK[s.id] && SK[s.id].rare) c.dataset.fx = s.id;
    let btn;
    if (!u) btn = h('button', { class: 'btn sm blue', onclick: () => openModal('auth') }, 'Entrar');
    else if (eq) btn = h('button', { class: 'btn sm gray', disabled: true }, 'Em uso');
    else if (have) btn = h('button', { class: 'btn sm green', onclick: () => upd('/api/skin/equip', s.id, s.name + ' equipada!') }, 'Equipar');
    else if (u.coins < s.price) btn = h('button', { class: 'btn sm', 'aria-label': s.name + ': ' + s.price + ' moedas', onclick: () => toast('Faltam-te ' + fmtN(s.price - u.coins) + ' moedas') }, icon(s.cur), fmtN(s.price)); // ainda não chega
    else btn = h('button', { class: 'btn sm coral', 'aria-label': 'Comprar ' + s.name + ' por ' + s.price + ' moedas', onclick: async () => { if (await upd('/api/skin/buy', s.id)) upd('/api/skin/equip', s.id, s.name + ' comprada e equipada!'); } }, [icon(s.cur), fmtN(s.price)]);
    return h('div', { class: 'scard' + (eq ? ' eq' : '') }, c, h('div', { class: 'sname' }, s.name), btn);
  };
  const none = h('div', { class: 'scard' + (u && !u.skin ? ' eq' : '') }, (() => { const c = h('canvas', { width: 168, height: 168 }); paintSkin(c, ''); return c; })(), h('div', { class: 'sname' }, 'Sem skin'),
    !u ? h('button', { class: 'btn sm blue', onclick: () => openModal('auth') }, 'Entrar') : (!u.skin ? h('button', { class: 'btn sm gray', disabled: true }, 'Em uso') : h('button', { class: 'btn sm green', onclick: () => upd('/api/skin/equip', '', 'Skin removida.') }, 'Equipar')));
  const pcard = p => {
    const have = u && (u.inv || {})[p.id] > 0; let btn;
    if (!u) btn = h('button', { class: 'btn sm blue', onclick: () => openModal('auth') }, 'Entrar');
    else btn = h('button', { class: 'btn sm coral', 'aria-label': 'Comprar ' + p.name + ' por ' + p.price + ' moedas', onclick: () => upd('/api/skin/buy', p.id, p.name + ' +1!') }, icon(p.cur), fmtN(p.price));
    return h('div', { class: 'scard pcard' + (have ? ' eq' : '') }, h('div', { class: 'pemoji' }, p.emoji), h('div', { class: 'sname' }, p.name + (have ? ' \u00d7' + u.inv[p.id] : '')), h('div', { class: 'pdesc' }, p.desc.replace(/\s*Cada compra = 1 uso\.?/, '') + ' Recarga: ' + p.cd + ' s.'), btn);
  };
  body.append(msg);
  if (tab === 'skins') for (const [k, t] of RAR) {
    const l = A.skins.filter(s => (s.rar || 'comum') === k); if (!l.length) continue;
    body.append(h('h3', { class: 'rar ' + k }, t, h('small', null, u ? l.filter(s => u.owned.includes(s.id)).length + ' de ' + l.length : String(l.length))), h('div', { class: 'sgrid ' + k }, k === 'comum' ? none : '', l.map(card)));
  }
  else body.append(h('p', { class: 'phint' }, isTouch ? 'Ganhas moedas na Sala Geral. Cada compra dá 1 uso. No jogo, toca no raio para os usar.' : 'Ganhas moedas na Sala Geral. Cada compra dá 1 uso. No jogo, clica no raio ou usa as teclas 1-5.'), h('div', { class: 'sgrid pgrid' }, (A.powers || []).map(pcard)));
  body.scrollTop = top;
  if (!u) body.append(h('p', null, 'Podes ver tudo, mas precisas de uma conta para usar skins e poderes.'));
}

// ---------- entrada (rato, teclado, toque) ----------
addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
cv.addEventListener('touchstart', e => { const t = e.targetTouches[0]; mouse.x = t.clientX; mouse.y = t.clientY; }, { passive: true });
cv.addEventListener('touchmove', e => { const t = e.targetTouches[0]; mouse.x = t.clientX; mouse.y = t.clientY; e.preventDefault(); }, { passive: false });
const split = () => { splitAt = performance.now(); send({ t: 'sp' }); }, eject = () => { if (S.inRoom && S.alive && !$('bEject').classList.contains('off')) SFX.play('eject'); send({ t: 'w' }); };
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
const ejStop = () => { if (ejTimer) { clearInterval(ejTimer); ejTimer = null; } };
const ejStart = e => { e.preventDefault(); if (!ejTimer) { eject(); ejTimer = setInterval(eject, 100); } };
$('bEject').addEventListener('touchstart', ejStart, { passive: false });
['touchend', 'touchcancel'].forEach(t => $('bEject').addEventListener(t, ejStop));
$('bEject').addEventListener('mousedown', ejStart); addEventListener('mouseup', ejStop); addEventListener('blur', ejStop);
setInterval(() => { if (S.inRoom && S.alive && !menuOpen()) send({ t: 'm', x: cam.x + (mouse.x - vw / 2) / cam.s, y: cam.y + (mouse.y - vh / 2) / cam.s }); }, 40);
function sendView() { send({ t: 'v', w: vw, h: vh }); }
// Tamanho do canvas. No iPhone, ao rodar, o evento 'resize' chega muitas vezes antes de as medidas mudarem;
// por isso mede-se o próprio canvas (tamanho real no ecrã), repete-se a medição pouco depois de rodar
// e cada imagem confirma que o canvas ainda tem o tamanho certo (senão a imagem fica esticada e desfocada).
function resize() {
  const r = cv.getBoundingClientRect(), w = Math.round(r.width) || innerWidth, hh = Math.round(r.height) || innerHeight;
  const d = Math.min(devicePixelRatio || 1, matchMedia("(pointer:coarse)").matches ? 2 : 1.25);
  if (w === vw && hh === vh && d === dpr && cv.width === Math.round(w * d)) return;
  dpr = d; vw = w; vh = hh; cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); sendView();
}
let resizeT = [];
function resizeSoon() { resize(); for (const t of resizeT) clearTimeout(t); resizeT = [60, 200, 450, 900].map(ms => setTimeout(resize, ms)); }
addEventListener('resize', resizeSoon); addEventListener('orientationchange', resizeSoon);
if (window.visualViewport) visualViewport.addEventListener('resize', resizeSoon);
if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', resizeSoon);
resize();

// ---------- desenho ----------
const col = (hue, l) => 'hsl(' + hue + ',90%,' + l + '%)';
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
const list = [], pelB = PEL.map(() => []);
let wasPlaying = false, last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (DBG) dbg.fr.push(now - last);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const k = 1 - Math.exp(-dt * 14);
  const ex = Math.min(0.12, (now - snapT) / 1000);
  for (const c of cells.values()) { c.x += (c.tx + c.vx * ex - c.x) * k; c.y += (c.ty + c.vy * ex - c.y) * k; c.r += (c.tr - c.r) * k; }
  for (const v of viruses.values()) { v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; v.r += (v.tr - v.r) * k; }
  for (const v of ejects.values()) { v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; }
  const kh = 1 - Math.exp(-dt * 7), aim = (e, pv) => {
    const mx = e.x - e.lx, my = e.y - e.ly; e.lx = e.x; e.ly = e.y; const mv = Math.hypot(mx, my);
    if (mv > 0.35) { let d = Math.atan2(my, mx) - e.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); e.ang += d * kh; }
    e.ph += dt * (3 + Math.min(9, mv / Math.max(dt, 0.001) / (pv || 90)));
  };
  for (const c of cells.values()) aim(c, 40 + c.r * 0.6);
  for (const f of shoal.values()) { f.x += (f.tx - f.x) * k; f.y += (f.ty - f.y) * k; aim(f, 60); }
  let sx = 0, sy = 0, n = 0, sr = 0, mass = 0;
  for (const c of cells.values()) if (c.o === S.me) { sx += c.x; sy += c.y; n++; sr += c.r; mass += c.m; }
  if (n) {
    cam.x += (sx / n - cam.x) * (1 - Math.exp(-dt * 12)); cam.y += (sy / n - cam.y) * (1 - Math.exp(-dt * 12));
    const ts = Math.pow(Math.min(64 / sr, 1), 0.4) * Math.max(vw / 1920, vh / 1080);
    cam.s += (ts - cam.s) * (1 - Math.exp(-dt * 3));
  } else if (!S.inRoom) { cam.x += (S.W / 2 - cam.x) * 0.02; cam.y += (S.H / 2 - cam.y) * 0.02; cam.s += (0.35 * Math.max(vw / 1920, vh / 1080) - cam.s) * 0.02; }
  const m = Math.floor(mass); if (m !== lastMass) { lastMass = m; $('mass').textContent = fmtN(m); let big = 0; for (const c of cells.values()) if (c.o === S.me && c.m > big) big = c.m; $('tier').textContent = big ? TIERS[tierLv(big)][0] : ''; }
  const T = now / 1000;
  { const pl = S.inRoom && !menuOpen(); if (pl !== wasPlaying) { wasPlaying = pl; document.body.classList.toggle('playing', pl); if (pl) lockLandscape(); } }

  if (cv.clientWidth !== vw || cv.clientHeight !== vh || cv.width !== Math.round(vw * dpr)) resize(); // rodou e o tamanho mudou
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, 0, vh); bg.addColorStop(0, '#e3f7fc'); bg.addColorStop(1, '#aee3ef'); ctx.fillStyle = bg; ctx.fillRect(0, 0, vw, vh);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; // raios de luz vindos da superfície
  for (let i = 0; i < 6; i++) {
    const w0 = vw * (0.05 + 0.03 * ((i * 7) % 3)), L = vw + 300, x = ((((i * 0.21 + 0.05) * vw - cam.x * 0.04 + Math.sin(T * 0.15 + i) * 40) % L) + L) % L - 150;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w0, 0); ctx.lineTo(x + w0 - vh * 0.45, vh); ctx.lineTo(x - vh * 0.45, vh); ctx.fill();
  }
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,' + (S.inRoom ? 0.28 : 0.6) + ')'; ctx.fillStyle = 'rgba(255,255,255,.1)'; // bolhas (discretas a jogar, para não parecerem comida)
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
  ctx.lineWidth = 1 / cam.s; ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.stroke();
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(14, 4 / cam.s); ctx.strokeStyle = '#fff'; ctx.strokeRect(0, 0, S.W, S.H); // limite da arena
  for (const b of pelB) b.length = 0; // comida: um só preenchimento por cor (mais leve do que um por bolinha)
  for (const p of pellets.values()) pelB[p[3]].push(p);
  const pr = Math.max(10, 1.7 / cam.s);
  for (let i = 0; i < pelB.length; i++) { if (!pelB[i].length) continue; ctx.fillStyle = PEL[i]; ctx.beginPath(); for (const p of pelB[i]) { ctx.moveTo(p[1] + pr, p[2]); ctx.arc(p[1], p[2], pr, 0, TAU); } ctx.fill(); }
  for (const n of S.nets) netMesh(ctx, n[0], n[1], 30);
  if (S.shell) drawShell(ctx, S.shell[0], S.shell[1], 1.25 + Math.sin(T * 3) * 0.08, T);
  list.length = 0;
  for (const e of ejects.values()) list.push({ k: 0, e, r: 34 });
  for (const e of cells.values()) list.push({ k: 1, e, r: e.r });
  for (const e of viruses.values()) list.push({ k: 2, e, r: e.r });
  for (const e of shoal.values()) list.push({ k: 3, e, r: 12 });
  list.sort((a, b) => a.r - b.r);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(7,70,100,.1)'; // sombra suave por baixo, para dar profundidade
  for (const it of list) if (it.k === 1 || it.k === 2) { const e = it.e; if (it.k === 1) { const o = players.get(e.o); if (o && o.s === 'cristal') continue; } const q = it.k === 2 ? 1 : 0.66; ctx.beginPath(); ctx.ellipse(e.x + e.r * 0.1, e.y + e.r * 0.22, e.r * (it.k === 2 ? 1.05 : 0.95), e.r * q, e.ang || 0, 0, TAU); ctx.fill(); }
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.a += dt / f.d; if (f.a >= 1) { fx.splice(i, 1); continue; }
    const q = f.a * f.a, x = f.x + (f.t.x - f.x) * q, y = f.y + (f.t.y - f.y) * q, z = 1 - q;
    if (f.c) { ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(x, y, pr * z, 0, TAU); ctx.fill(); }
    else { const pl = players.get(f.e.o), s = f.e.r * 1.15 * z; ctx.save(); ctx.globalAlpha = z; ctx.translate(x, y); ctx.rotate(f.e.ang); ctx.scale(s, s); drawCr(ctx, tierOf(f.e.m), stOf(pl && pl.s, pl ? pl.h : 0), f.e.ph); ctx.restore(); }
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
      const pl = players.get(e.o), st = stOf(pl && pl.s, pl ? pl.h : 0), sc = e.r * 1.15;
      const f = e.f | 0;
      if (f & 8) { ctx.save(); ctx.setLineDash([14, 10]); ctx.lineDashOffset = -T * 40; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,90,170,.65)'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 2.2, 0, TAU); ctx.stroke(); ctx.restore(); }
      if (f & 4) { ctx.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 3; i++) { const d = e.r * (1.4 + 0.5 * i); ctx.beginPath(); ctx.ellipse(e.x - Math.cos(e.ang) * d, e.y - Math.sin(e.ang) * d, e.r * (0.55 - 0.1 * i), e.r * 0.16, e.ang, 0, TAU); ctx.fill(); } }
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.ang); ctx.scale(sc, sc); drawCr(ctx, tierOf(e.m), st, e.ph); ctx.restore();
      if (f & 2) { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.22, 0, TAU); ctx.fill(); ctx.lineWidth = Math.max(3, e.r * 0.05); ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.stroke(); ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.05, Math.PI * 1.1, Math.PI * 1.4); ctx.stroke(); }
      if (f & 1) netMesh(ctx, e.x, e.y, e.r * 1.15);
      if (e.r * cam.s > 14) {
        const fs = Math.max(e.r * 0.3, 11 / cam.s);
        if (pl && pl.n) label(pl.n, e.x, e.y, fs);
        if ((showMass || e.o === S.me) && fs * 0.62 * cam.s > 8) label(fmtN(e.m), e.x, e.y + (pl && pl.n ? fs * 0.9 : 0), fs * 0.62);
      }
    }
  }
  ctx.restore();
  if (S.shell && S.inRoom && !menuOpen()) { // seta a apontar para a concha quando está fora do ecrã
    const rx = (S.shell[0] - cam.x) * cam.s + vw / 2, ry = (S.shell[1] - cam.y) * cam.s + vh / 2, pad = 46;
    if (rx < pad || rx > vw - pad || ry < pad || ry > vh - pad) {
      const a = Math.atan2(ry - vh / 2, rx - vw / 2), px = Math.min(vw - pad, Math.max(pad, rx)), py = Math.min(vh - pad, Math.max(pad, ry));
      ctx.save(); ctx.translate(px, py); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(0, 0, 30, 0, TAU); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#ff9ec7'; ctx.stroke();
      drawShell(ctx, 0, 4, 0.36, T); ctx.rotate(a); ctx.fillStyle = '#e0558f'; ctx.beginPath(); ctx.moveTo(42, 0); ctx.lineTo(30, -9); ctx.lineTo(30, 9); ctx.fill(); ctx.restore();
    }
  }
  if (!S.inRoom) for (let i = 0; i < deco.length; i++) { // peixinhos a nadar no menu
    const d = deco[i], dir = i % 2 ? 1 : -1, x = ((((d[0] + T * 0.012 * dir * (0.5 + d[3] / 10)) % 1) + 1) % 1) * (vw + 160) - 80, y = d[1] * vh + Math.sin(T * 0.7 + i) * 12, s = d[3] * 3.2;
    ctx.save(); ctx.translate(x, y); ctx.rotate(dir > 0 ? 0 : Math.PI); ctx.scale(s, s); drawCr(ctx, d[3] > 9 ? 1 : 0, hueStyle(d[2]), T * 5 + i); ctx.restore();
  }
}
// mini-mapa: a tua posição, o que vês e a concha
const mp = $('map').getContext('2d');
setInterval(() => {
  if (!S.inRoom || menuOpen() && !$('menu').classList.contains('pausemode')) return;
  const p = 12, w = 120, k = w / S.W, X = v => p + Math.min(S.W, Math.max(0, v)) * k, x0 = X(cam.x - vw / 2 / cam.s), x1 = X(cam.x + vw / 2 / cam.s), y0 = X(cam.y - vh / 2 / cam.s), y1 = X(cam.y + vh / 2 / cam.s);
  mp.clearRect(0, 0, 144, 144); mp.lineWidth = 3; mp.strokeStyle = 'rgba(11,74,99,.22)'; mp.strokeRect(p, p, w, w); mp.fillStyle = 'rgba(255,255,255,.6)'; mp.beginPath(); mp.roundRect(x0, y0, x1 - x0, y1 - y0, 5); mp.fill();
  if (S.shell) { mp.fillStyle = '#ee5c9c'; mp.beginPath(); mp.arc(X(S.shell[0]), X(S.shell[1]), 6, 0, TAU); mp.fill(); }
  mp.fillStyle = '#0b4a63'; mp.beginPath(); mp.arc(X(cam.x), X(cam.y), 7, 0, TAU); mp.fill();
}, 120);
requestAnimationFrame(frame);
showMenu($('msg').textContent); if (invite) showMsg('Convite para a sala ' + invite, true);
renderProfile(); openWs(); loadMe(); loadCatalog();
})();
