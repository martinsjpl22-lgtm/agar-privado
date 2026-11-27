(() => {
'use strict';
const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
const S = { ws: null, me: 0, inRoom: false, alive: false, W: 7000, H: 7000, host: 0, bots: 0, def: false, code: '' };
const players = new Map(), cells = new Map(), viruses = new Map(), ejects = new Map(), pellets = new Map();
let gen = 0, lb = [], vw = 0, vh = 0, dpr = 1, lastMass = -1, ejTimer = null;
const cam = { x: 3500, y: 3500, s: 1 }, mouse = { x: 0, y: 0 };
const params = new URLSearchParams(location.search);
const rad = m => 10 * Math.sqrt(m);
const menuOpen = () => !$('menu').classList.contains('hidden');
const store = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

// ---------- rede ----------
function send(o) { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(o)); }
function connect(then) {
  if (S.ws && S.ws.readyState === 1) return then();
  if (S.ws && S.ws.readyState === 0) return;
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  S.ws = ws;
  ws.onopen = then;
  ws.onmessage = e => onMsg(JSON.parse(e.data));
  ws.onclose = () => { if (S.ws !== ws) return; S.ws = null; S.inRoom = false; S.alive = false; $('hud').classList.add('hidden'); showMenu('Ligação perdida. Tenta novamente.'); };
}
function onMsg(m) {
  switch (m.t) {
    case 'init':
      S.me = m.id; S.W = m.W; S.H = m.H; S.host = m.host; S.bots = m.bots; S.def = m.def; S.code = m.code; S.inRoom = true; S.alive = true;
      players.clear(); cells.clear(); viruses.clear(); ejects.clear(); pellets.clear();
      m.players.forEach(p => players.set(p[0], { n: p[1], h: p[2] }));
      $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); updateHud();
      history.replaceState(null, '', '?sala=' + S.code); sendView(); break;
    case 'pl': players.set(m.p[0], { n: m.p[1], h: m.p[2] }); break;
    case 'rm': players.delete(m.id); break;
    case 'room': S.host = m.host; S.bots = m.bots; updateHud(); break;
    case 'restart': S.alive = true; break;
    case 'dead': S.alive = false; showMenu('Foste comido por ' + (m.by || 'alguém') + '. Massa máxima: ' + m.peak); break;
    case 'err': showMenu(m.m); break;
    case 's': snapshot(m); break;
  }
}
function snapshot(m) {
  gen++;
  for (const c of m.c) {
    const tr = rad(c[4]); let e = cells.get(c[0]);
    if (!e) { e = { x: c[2], y: c[3], r: tr }; cells.set(c[0], e); }
    e.o = c[1]; e.tx = c[2]; e.ty = c[3]; e.tr = tr; e.m = c[4]; e.g = gen;
  }
  for (const v of m.v) { let e = viruses.get(v[0]); if (!e) { e = { x: v[1], y: v[2], r: rad(v[3]) }; viruses.set(v[0], e); } e.tx = v[1]; e.ty = v[2]; e.tr = rad(v[3]); e.g = gen; }
  for (const v of m.e) { let e = ejects.get(v[0]); if (!e) { e = { x: v[1], y: v[2] }; ejects.set(v[0], e); } e.tx = v[1]; e.ty = v[2]; e.h = v[3]; e.g = gen; }
  for (const [id, e] of cells) if (e.g !== gen) cells.delete(id);
  for (const [id, e] of viruses) if (e.g !== gen) viruses.delete(id);
  for (const [id, e] of ejects) if (e.g !== gen) ejects.delete(id);
  for (const p of m.pa) pellets.set(p[0], p);
  for (const id of m.pr) pellets.delete(id);
  if (m.lb) { lb = m.lb; renderLb(); $('count').textContent = 'Jogadores: ' + m.n + ' (' + m.h + ' humanos)'; }
}

// ---------- UI ----------
function showMenu(msg) {
  $('msg').textContent = msg || '';
  $('menu').classList.remove('hidden');
  $('play').textContent = S.inRoom ? (S.alive ? 'Continuar' : 'Jogar de novo') : 'Jogar';
  $('leave').classList.toggle('hidden', !S.inRoom);
  $('create').classList.toggle('hidden', S.inRoom); $('icode').classList.toggle('hidden', S.inRoom);
  document.querySelector('.row').classList.toggle('hidden', S.inRoom);
}
function updateHud() {
  $('rcode').textContent = S.code;
  const isHost = S.host === S.me && !S.def;
  $('host').classList.toggle('hidden', !isHost);
  $('hbots').value = S.bots; $('hbv').textContent = S.bots;
  $('count').textContent = 'Jogadores: ...';
}
function renderLb() {
  const ol = $('lbl'); ol.textContent = '';
  lb.forEach((r, i) => {
    const li = document.createElement('li'); li.textContent = (i + 1) + '. ' + (r[1] || 'Uma célula');
    if (r[0] === S.me) li.className = 'me'; ol.appendChild(li);
  });
}
function nick() { const n = $('nick').value.trim(); store.set('agar_nick', n); return n; }
function join(create) {
  const name = nick();
  const room = $('icode').value.trim().toUpperCase();
  connect(() => send(create ? { t: 'join', create: true, bots: +$('cbots').value, name } : { t: 'join', room: room || 'GERAL', name }));
}
$('play').onclick = () => {
  if (S.inRoom) { if (!S.alive) { send({ t: 'respawn', name: nick() }); S.alive = true; } $('menu').classList.add('hidden'); }
  else join(false);
};
$('create').onclick = () => join(true);
$('leave').onclick = () => { send({ t: 'leave' }); S.inRoom = false; S.alive = false; $('hud').classList.add('hidden'); history.replaceState(null, '', location.pathname); cells.clear(); pellets.clear(); showMenu(''); };
$('cbots').oninput = e => ($('nb').textContent = e.target.value);
$('hbots').oninput = e => ($('hbv').textContent = e.target.value);
$('hbots').onchange = e => send({ t: 'cfg', bots: +e.target.value });
$('restart').onclick = () => { if (confirm('Reiniciar a partida para todos?')) send({ t: 'restart' }); };
$('showmass').onchange = e => store.set('agar_mass', e.target.checked ? '1' : '');
$('copy').onclick = () => {
  const link = location.origin + '/?sala=' + S.code;
  (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => ($('copy').textContent = 'Copiado!'), () => prompt('Link de convite:', link));
  setTimeout(() => ($('copy').textContent = 'Copiar convite'), 1500);
};
$('nick').value = store.get('agar_nick'); $('showmass').checked = !!store.get('agar_mass');
if (params.get('sala')) { $('icode').value = params.get('sala').toUpperCase(); $('msg').style.color = '#2c7a00'; $('msg').textContent = 'Convite para a sala ' + $('icode').value; }
$('nick').addEventListener('keydown', e => { if (e.key === 'Enter') $('play').click(); });
$('icode').addEventListener('keydown', e => { if (e.key === 'Enter') $('play').click(); });

// ---------- entrada ----------
function onPointer(x, y) { mouse.x = x; mouse.y = y; }
addEventListener('mousemove', e => onPointer(e.clientX, e.clientY));
cv.addEventListener('touchstart', e => { const t = e.touches[0]; onPointer(t.clientX, t.clientY); }, { passive: true });
cv.addEventListener('touchmove', e => { const t = e.touches[0]; onPointer(t.clientX, t.clientY); e.preventDefault(); }, { passive: false });
const split = () => send({ t: 'sp' }), eject = () => send({ t: 'w' });
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (S.inRoom) { menuOpen() ? (S.alive && $('menu').classList.add('hidden')) : showMenu(''); } return; }
  if (menuOpen() || !S.inRoom) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) split(); }
  else if (e.key === 'w' || e.key === 'W') { if (!ejTimer) { eject(); ejTimer = setInterval(eject, 100); } }
});
addEventListener('keyup', e => { if ((e.key === 'w' || e.key === 'W') && ejTimer) { clearInterval(ejTimer); ejTimer = null; } });
addEventListener('blur', () => { if (ejTimer) { clearInterval(ejTimer); ejTimer = null; } });
$('bSplit').addEventListener('touchstart', e => { e.preventDefault(); split(); });
$('bEject').addEventListener('touchstart', e => { e.preventDefault(); eject(); });
setInterval(() => { if (S.inRoom && S.alive && !menuOpen()) send({ t: 'm', x: cam.x + (mouse.x - vw / 2) / cam.s, y: cam.y + (mouse.y - vh / 2) / cam.s }); }, 40);

function sendView() { send({ t: 'v', w: vw, h: vh }); }
function resize() { dpr = Math.min(devicePixelRatio || 1, 2); vw = innerWidth; vh = innerHeight; cv.width = vw * dpr; cv.height = vh * dpr; sendView(); }
addEventListener('resize', resize); resize();

// ---------- desenho ----------
const col = (h, l) => 'hsl(' + h + ',90%,' + l + '%)';
const PEL = Array.from({ length: 12 }, (_, i) => col(i * 30, 58));
function drawVirus(x, y, r) {
  ctx.beginPath(); const n = 22;
  for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, rr = i % 2 ? r * 0.93 : r * 1.04; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fillStyle = '#33ff33'; ctx.fill(); ctx.lineWidth = Math.max(4, r * 0.05); ctx.strokeStyle = '#2bd62b'; ctx.stroke();
}
function label(text, x, y, fs) {
  ctx.font = '700 ' + fs + 'px Ubuntu,Helvetica,Arial,sans-serif'; ctx.lineWidth = Math.max(2, fs * 0.12); ctx.lineJoin = 'round';
  ctx.strokeStyle = '#000'; ctx.strokeText(text, x, y); ctx.fillStyle = '#fff'; ctx.fillText(text, x, y);
}
const list = [];
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const k = 1 - Math.exp(-dt * 14);
  for (const c of cells.values()) { c.x += (c.tx - c.x) * k; c.y += (c.ty - c.y) * k; c.r += (c.tr - c.r) * k; }
  for (const v of viruses.values()) { v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; v.r += (v.tr - v.r) * k; }
  for (const v of ejects.values()) { v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; }
  // câmara
  let sx = 0, sy = 0, n = 0, sr = 0, mass = 0;
  for (const c of cells.values()) if (c.o === S.me) { sx += c.x; sy += c.y; n++; sr += c.r; mass += c.m; }
  if (n) {
    cam.x += (sx / n - cam.x) * (1 - Math.exp(-dt * 12)); cam.y += (sy / n - cam.y) * (1 - Math.exp(-dt * 12));
    const ts = Math.pow(Math.min(64 / sr, 1), 0.4) * Math.max(vw / 1920, vh / 1080);
    cam.s += (ts - cam.s) * (1 - Math.exp(-dt * 3));
  } else if (!S.inRoom) { cam.x += (S.W / 2 - cam.x) * 0.02; cam.y += (S.H / 2 - cam.y) * 0.02; cam.s += (0.35 * Math.max(vw / 1920, vh / 1080) - cam.s) * 0.02; }
  const m = Math.floor(mass); if (m !== lastMass) { lastMass = m; $('mass').textContent = m; }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, vw, vh);
  ctx.save(); ctx.translate(vw / 2, vh / 2); ctx.scale(cam.s, cam.s); ctx.translate(-cam.x, -cam.y);
  const x0 = cam.x - vw / 2 / cam.s, x1 = cam.x + vw / 2 / cam.s, y0 = cam.y - vh / 2 / cam.s, y1 = cam.y + vh / 2 / cam.s;
  // fora da arena
  ctx.fillStyle = 'rgba(0,0,0,.07)'; ctx.beginPath(); ctx.rect(x0 - 50, y0 - 50, x1 - x0 + 100, y1 - y0 + 100); ctx.rect(0, 0, S.W, S.H); ctx.fill('evenodd');
  // grelha
  ctx.beginPath(); const step = 50, gx0 = Math.max(0, Math.floor(x0 / step) * step), gx1 = Math.min(S.W, x1), gy0 = Math.max(0, Math.floor(y0 / step) * step), gy1 = Math.min(S.H, y1);
  for (let x = gx0; x <= gx1; x += step) { ctx.moveTo(x, Math.max(0, y0)); ctx.lineTo(x, gy1); }
  for (let y = gy0; y <= gy1; y += step) { ctx.moveTo(Math.max(0, x0), y); ctx.lineTo(gx1, y); }
  ctx.lineWidth = 1 / cam.s; ctx.strokeStyle = 'rgba(0,0,0,.09)'; ctx.stroke();
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.strokeRect(0, 0, S.W, S.H);
  // pellets
  for (const p of pellets.values()) { ctx.fillStyle = PEL[p[3]]; ctx.beginPath(); ctx.arc(p[1], p[2], 10, 0, 6.2832); ctx.fill(); }
  // entidades por tamanho
  list.length = 0;
  for (const e of ejects.values()) list.push({ k: 0, e, r: 34 });
  for (const e of cells.values()) list.push({ k: 1, e, r: e.r });
  for (const e of viruses.values()) list.push({ k: 2, e, r: e.r });
  list.sort((a, b) => a.r - b.r);
  const showMass = $('showmass').checked; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const it of list) {
    const e = it.e;
    if (it.k === 0) { const lw = 4; ctx.fillStyle = col(e.h, 45); ctx.beginPath(); ctx.arc(e.x, e.y, 34, 0, 6.2832); ctx.fill(); ctx.fillStyle = col(e.h, 58); ctx.beginPath(); ctx.arc(e.x, e.y, 34 - lw, 0, 6.2832); ctx.fill(); }
    else if (it.k === 2) drawVirus(e.x, e.y, e.r);
    else {
      const pl = players.get(e.o), h = pl ? pl.h : 0, lw = Math.max(3, e.r * 0.045);
      ctx.fillStyle = col(h, 44); ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 6.2832); ctx.fill();
      ctx.fillStyle = col(h, 58); ctx.beginPath(); ctx.arc(e.x, e.y, e.r - lw, 0, 6.2832); ctx.fill();
      if (e.r * cam.s > 14) {
        const fs = Math.max(e.r * 0.3, 14);
        if (pl && pl.n) label(pl.n, e.x, e.y, fs);
        if (showMass || e.o === S.me) label(Math.floor(e.m), e.x, e.y + (pl && pl.n ? fs * 0.95 : 0), fs * 0.6);
      }
    }
  }
  ctx.restore();
}
requestAnimationFrame(frame);
showMenu($('msg').textContent);
})();
