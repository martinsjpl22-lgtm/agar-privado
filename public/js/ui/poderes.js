// Barra de poderes comprados (botão do raio ou teclas 1-5).
import { $ } from '../util.js';
import { S, A } from '../estado.js';
import { api } from '../api.js';
import { enviar } from '../rede.js';
import { h, menuOpen } from './dom.js';
import { renderMinions } from './servos.js';
import { iconePoder } from './icones.js';

export const cdEnd = {};
export const invOf = () => (A.user && A.user.inv) || {};
export function renderPowerBar() {
  renderMinions(); const bar = $('pbar'), btn = $('pwBtn'); bar.textContent = '';
  const inv = invOf(), tot = Object.values(inv).reduce((a, n) => a + n, 0);
  btn.classList.toggle('hidden', !(A.user && S.inRoom)); $('pwN').textContent = tot || '';
  if (!A.user || !A.powers) return;
  const mine = A.powers.map((p, i) => [p, i]).filter(([p]) => inv[p.id] > 0);
  if (!mine.length) bar.append(h('p', { class: 'pnone' }, 'Sem poderes. Compra na Loja.'));
  mine.forEach(([p, i]) => bar.append(h('button', { class: 'pw', id: 'pw_' + p.id, title: p.name + ' (tecla ' + (i + 1) + ')', onclick: () => { usePower(p.id); bar.classList.add('hidden'); } },
    h('span', { class: 'pe' }, iconePoder(p.id)), h('span', { class: 'px' }, '\u00d7' + inv[p.id]), h('span', { class: 'pcd' }))));
  tickBar();
}
let pbarT = 0;
export const pbarShow = on => { $('pbar').classList.toggle('hidden', !on); clearTimeout(pbarT); if (on) pbarT = setTimeout(() => pbarShow(false), 5000); };
export function usePower(id) { if (S.inRoom && S.alive && !menuOpen() && invOf()[id] > 0) enviar('usarPoder', { poder: id }); }
export function tickBar() { const n = performance.now(); for (const id in cdEnd) { const b = $('pw_' + id); if (!b) continue; const left = cdEnd[id] - n; b.classList.toggle('cd', left > 0); b.querySelector('.pcd').textContent = left > 0 ? Math.ceil(left / 1000) : ''; } }
export async function loadCatalog() { if (A.powers) return; const r = await api('/api/skins'); if (r.ok) { A.skins = r.d.skins; A.powers = r.d.powers; renderPowerBar(); } }

export function iniciarPoderes() {
  $('pwBtn').onclick = () => pbarShow($('pbar').classList.contains('hidden'));
  $('pbar').addEventListener('pointerdown', () => pbarShow(true));
  setInterval(tickBar, 250);
}
