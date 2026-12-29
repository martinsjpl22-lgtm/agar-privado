// Bots do administrador (só aparece para contas de administrador; o servidor volta a confirmar).
import { $ } from '../util.js';
import { S, A } from '../estado.js';
import { enviar } from '../rede.js';
import { h } from './dom.js';
import { pbarShow } from './poderes.js';

const MN_MODES = [['feed', '🍽️', 'Feed', 'Giram a soltar comida até ficarem vazios'], ['track', '🧲', 'Track', 'Vêm ter contigo e dividem-se para dentro de ti'], ['shooter', '🎯', 'Shooter', 'Disparam o espinho em quem está perto'], ['farm', '💥', 'Farm', 'Explodem nos espinhos']];
export const MN = { on: false, mode: 'feed', n: 0 }; try { const m = localStorage.getItem('agar_mn'); if (MN_MODES.some(x => x[0] === m)) MN.mode = m; } catch (e) {}
export function renderMinions() {
  const adm = !!(A.user && A.user.admin && S.inRoom), btn = $('mnBtn'), box = $('mnBox');
  btn.classList.toggle('hidden', !adm); btn.classList.toggle('on', MN.on); $('mnN').textContent = MN.on ? MN.n : '';
  if (!adm) { box.classList.add('hidden'); return; }
  box.textContent = ''; box.classList.toggle('info', !!MN.info);
  const sel = h('select', { class: 'mnsel', 'aria-label': 'Modo dos bots', onchange: e => { MN.mode = e.target.value; try { localStorage.setItem('agar_mn', MN.mode); } catch (x) {} if (MN.on) enviar('servos', { modo: MN.mode }); renderMinions(); } },
    ...MN_MODES.map(([k, e, n]) => h('option', { value: k, selected: MN.mode === k }, e + ' ' + n)));
  box.append(h('div', { class: 'mnrow' },
    h('button', { class: 'mnact' + (MN.on ? ' on' : ''), onclick: () => enviar('servos', { ligado: !MN.on, modo: MN.mode }) }, MN.on ? 'Desativar' : 'Ativar'),
    sel,
    h('button', { class: 'mninfo' + (MN.info ? ' on' : ''), 'aria-label': 'Informações dos modos', 'aria-expanded': MN.info ? 'true' : 'false', onclick: () => { MN.info = !MN.info; renderMinions(); } }, 'i')));
  if (MN.info) box.append(h('ul', { class: 'mnlist' }, ...MN_MODES.map(([k, e, n, d]) => h('li', { class: MN.mode === k ? 'sel' : '' }, h('b', null, e + ' ' + n + ': '), d))));
}
export const mnShow = on => { $('mnBox').classList.toggle('hidden', !on); $('mnBtn').setAttribute('aria-expanded', on ? 'true' : 'false'); if (on) { pbarShow(false); renderMinions(); } };

export function iniciarServos() { $('mnBtn').onclick = () => mnShow($('mnBox').classList.contains('hidden')); }
