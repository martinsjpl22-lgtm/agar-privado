// O que aparece por cima do jogo: pontos, classificação, botões de ação, código da sala e amigos.
import { $, fmtN, fmtT } from './util.js';
import { S, A, players } from './estado.js';
import { on } from './bus.js';
import { cells, mundo, meuCorpo } from './mundo.js';
import { h, banner } from './ui/dom.js';
import { TIERS, tierLv } from './desenho/criaturas.js';

let lastMass = -1;
let ultimoT;
function atualizarTempo() {
  const t = S.restante; if (t === ultimoT) return; ultimoT = t;
  const el = $('timer'), ha = t !== null && t !== undefined;
  el.classList.toggle('hidden', !ha); el.classList.toggle('low', ha && t <= 10); document.body.classList.toggle('timed', ha);
  if (ha) el.textContent = fmtT(t);
}
export function atualizarMassa() {
  atualizarTempo();
  const c = meuCorpo(), m = Math.floor(c.massa);
  if (m === lastMass) return;
  lastMass = m; $('mass').textContent = fmtN(m); $('tier').textContent = c.maior ? TIERS[tierLv(c.maior)][0] : '';
}
// botões de dividir / soltar bolha ficam cinzentos quando não se podem usar
function updateActBtns() {
  let n = 0, big = 0, netted = false;
  for (const c of cells.values()) if (c.o === S.me) { n++; if (c.m > big) big = c.m; if (c.f & 1) netted = true; }
  const ok = S.inRoom && S.alive && !netted && n > 0;
  $('bSplit').classList.toggle('off', !(ok && n < 16 && big >= 36));
  $('bEject').classList.toggle('off', !(ok && big >= 35));
}
export function onEvent(m) {
  if (m.tipo === 'shellspawn') banner('\u{1F41A} Concha dourada no mapa');
  else if (m.tipo === 'net') banner(m.id === S.me ? '\u{1F578}\uFE0F Preso 5 s' : (m.por || 'Alguém') + ' prendeu ' + (m.nome || 'alguém'));
  else if (m.tipo === 'shell') banner(m.id === S.me ? '\u{1F41F} +100 peixes' : (m.nome || 'Alguém') + ' apanhou a concha');
}

// classificação retrátil (abre ao clicar, fecha em 5 s)
let lbTimer = null;
function renderLb() {
  const ol = $('lbl'); ol.textContent = '';
  const add = (pos, name, tot, cls) => ol.append(h('li', cls ? { class: cls } : null, pos ? [h('i', null, String(pos)), h('span', null, name), tot == null ? null : h('em', null, fmtN(tot))] : null));
  let inTop = false;
  mundo.lb.slice(0, 5).forEach((r, i) => { const me = r.id === S.me; if (me) inTop = true; add(i + 1, r.nome || 'Sem nome', r.massa, me ? 'me' : ''); });
  if (!inTop && S.alive && S.rk > 0) { add(0, '', null, 'gap'); const p = players.get(S.me); add(S.rk, (p && p.n) || 'Tu', lastMass, 'me'); }
}
export function setLb(open) {
  clearTimeout(lbTimer); $('lb').classList.toggle('open', open); $('lbBtn').setAttribute('aria-expanded', open);
  if (open) { renderLb(); lbTimer = setTimeout(() => setLb(false), 5000); }
}

export function updateHud() {
  $('rcode').textContent = S.code + (S.def ? '' : S.pub ? ' \u00b7 p\u00fablica' : ' \u00b7 privada') + (S.flags.macros ? ' \u00b7 macros' : '') + (S.flags.zoomLivre ? ' \u00b7 zoom' : '');
  $('hmacros').checked = S.flags.macros; $('hzoom').checked = S.flags.zoomLivre;
  $('bM2').classList.toggle('hidden', !S.flags.macros); $('bM4').classList.toggle('hidden', !S.flags.macros);
  $('host').classList.toggle('hidden', !(S.host === S.me && !S.def));
  $('copy').classList.toggle('hidden', !!S.def);
  $('hlvl').value = S.level || 'normal'; $('hbots').value = S.bots; $('hbv').textContent = S.bots; $('count').textContent = ''; $('rbox').classList.toggle('hidden', !!S.def); $('info').classList.toggle('hidden', !!S.def);
}
const ICO_PL = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z"/></svg>';
const ICO_FR = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.8 3-6 7-6s7 2.2 7 6z"/><circle cx="17.5" cy="9" r="2.8"/><path d="M17 14c3.2 0 5.5 1.8 5.5 5H18c0-2-.4-3.6-1-5z"/></svg>';
export function setCount(n) { const el = $('count'); el.textContent = ''; el.insertAdjacentHTML('beforeend', ICO_PL); el.append(String(n)); }
export function updateFriendsHud() {
  const el = $('fhud'); if (!A.user || !A.fr) { el.textContent = ''; return; }
  const n = A.fr.friends.filter(f => f.room && f.room === S.code).length; el.textContent = ''; el.insertAdjacentHTML('beforeend', ICO_FR); if (n) el.append(String(n)); else el.textContent = '';
}

export function iniciarHud() {
  setInterval(updateActBtns, 150);
  $('lbBtn').onclick = () => setLb(!$('lb').classList.contains('open'));
  on('classificacao', c => { if ($('lb').classList.contains('open')) renderLb(); setCount(c.jogadores); });
}
