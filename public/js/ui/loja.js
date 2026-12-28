// Loja: skins por raridade e poderes por unidade.
import { $, isTouch, fmtN } from '../util.js';
import { A } from '../estado.js';
import { api } from '../api.js';
import { SFX } from '../som.js';
import { SK, paintSkin } from '../desenho/criaturas.js';
import { h, icon, toast } from './dom.js';
import { registarJanela, openModal } from './janelas.js';
import { setUser, logout } from './conta.js';

const RAR = [['lendaria', 'Lendárias'], ['epica', 'Épicas'], ['rara', 'Raras'], ['comum', 'Comuns']];
export async function renderShop() {
  const body = $('mbody'), top = body.querySelector('.sgrid') ? body.scrollTop : 0; body.textContent = '';
  const tab = ['poderes', 'inventario'].includes(A.shopTab) ? A.shopTab : 'skins', go = t => () => { A.shopTab = t; body.scrollTop = 0; renderShop(); };
  body.append(h('div', { class: 'shead' }, h('h2', { id: 'mtitle' }, 'Loja'), h('div', { class: 'tabs' }, h('button', { class: 'tab' + (tab === 'skins' ? ' on' : ''), onclick: go('skins') }, 'Skins'), h('button', { class: 'tab' + (tab === 'poderes' ? ' on' : ''), onclick: go('poderes') }, 'Poderes'), h('button', { class: 'tab' + (tab === 'inventario' ? ' on' : ''), onclick: go('inventario') }, 'Inventário')),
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
  if (tab === 'inventario') { // só o que é teu
    if (!u) return void body.append(h('p', null, 'Cria uma conta para teres um inventário.'), h('button', { class: 'btn green', onclick: () => openModal('auth', 'register') }, 'Criar conta'));
    const minhas = RAR.flatMap(([k]) => A.skins.filter(s => (s.rar || 'comum') === k && u.owned.includes(s.id)));
    const meus = (A.powers || []).filter(p => (u.inv || {})[p.id] > 0);
    body.append(h('h3', { class: 'shsec' }, 'As tuas skins (' + minhas.length + ')'), h('div', { class: 'sgrid' }, none, minhas.map(card)),
      h('h3', { class: 'shsec' }, 'Os teus poderes'), meus.length ? h('div', { class: 'sgrid pgrid' }, meus.map(pcard)) : h('p', { class: 'phint' }, 'Ainda não tens poderes. Compram-se no separador Poderes.'));
    body.scrollTop = top; return;
  }
  if (tab === 'skins') for (const [k, t] of RAR) {
    const l = A.skins.filter(s => (s.rar || 'comum') === k); if (!l.length) continue;
    body.append(h('h3', { class: 'rar ' + k }, t, h('small', null, u ? l.filter(s => u.owned.includes(s.id)).length + ' de ' + l.length : String(l.length))), h('div', { class: 'sgrid ' + k }, k === 'comum' ? none : '', l.map(card)));
  }
  else body.append(h('p', { class: 'phint' }, isTouch ? 'Ganhas moedas na Sala Geral. Cada compra dá 1 uso. No jogo, toca no raio para os usar.' : 'Ganhas moedas na Sala Geral. Cada compra dá 1 uso. No jogo, clica no raio ou usa as teclas 1-5.'), h('div', { class: 'sgrid pgrid' }, (A.powers || []).map(pcard)));
  body.scrollTop = top;
  if (!u) body.append(h('p', null, 'Podes ver tudo, mas precisas de uma conta para usar skins e poderes.'));
}

export function iniciarLoja() {
  registarJanela('shop', renderShop);
  // as skins com efeitos mexem-se (só as que estão à vista)
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) setInterval(() => { if (A.modal !== 'shop') return; for (const c of document.querySelectorAll('canvas[data-fx]')) { const r = c.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) paintSkin(c, c.dataset.fx); } }, 50);
}
