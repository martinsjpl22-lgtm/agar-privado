// Amigos: pedidos, quem está online e entrar na sala deles.
import { $, nomeDaSala } from '../util.js';
import { A } from '../estado.js';
import { api } from '../api.js';
import { paintSkin } from '../desenho/criaturas.js';
import { updateFriendsHud } from '../hud.js';
import { joinRoom } from '../jogar.js';
import { h, toast } from './dom.js';
import { registarJanela, openModal, closeModal, crachaMenu } from './janelas.js';
import { logout } from './conta.js';
import { desenhar } from './perfil.js';

let aba = 'amigos'; // ou 'top' (Top 10)

export async function refreshFriends() {
  if (!A.token) { A.fr = null; renderBadge(); return; }
  const r = await api('/api/friends');
  if (r.ok) { A.fr = r.d; renderBadge(); updateFriendsHud(); if (A.modal === 'friends' && aba === 'amigos') renderFriends(); } else if (r.status === 401) logout(true);
}
export function renderBadge() {
  const b = $('fbadge'); const inc = A.fr ? A.fr.incoming.length : 0, on = A.fr ? A.fr.friends.filter(f => f.online).length : 0;
  b.classList.toggle('hidden', !(inc || on)); b.classList.toggle('green', !inc); b.textContent = inc || on; crachaMenu();
}
function friendRow(skin, name, sub, dotOn, actions) {
  const c = h('canvas', { width: 84, height: 84 }); paintSkin(c, skin);
  return h('li', { class: 'frow' }, dotOn === undefined ? null : h('span', { class: 'dot' + (dotOn ? ' on' : ''), title: dotOn ? 'Online' : 'Offline' }), c, h('div', { class: 'nm' }, h('span', { translate: 'no' }, name), sub ? h('small', null, sub) : null), actions);
}
function renderFriends() {
  const body = $('mbody'), old = body.querySelector('form.addrow input'), keep = old ? { v: old.value, f: document.activeElement === old } : null; body.textContent = '';
  body.append(h('div', { class: 'shead janela' }, h('h2', { id: 'mtitle' }, 'Amigos'), h('div', { class: 'tabs' }, [['amigos', 'Amigos'], ['top', 'Top 10']].map(([k, t]) => h('button', { class: 'tab' + (k === aba ? ' on' : ''), type: 'button', onclick: () => { aba = k; renderFriends(); } }, t)))));
  if (aba === 'top') { body.append(h('div', { id: 'pbody' })); desenhar('top'); return; }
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
  else body.append(h('ul', { class: 'flist' }, fr.friends.map(f => friendRow(f.skin, f.username, f.online ? (f.room ? 'Na sala ' + nomeDaSala(f.room) : 'Online no menu') : 'Offline', f.online,
    h('div', { class: 'addrow' }, f.online && f.room && f.room !== 'CARGA' ? h('button', { class: 'btn sm blue', 'data-en': 'Join', onclick: () => { closeModal(); joinRoom(f.room, true); } }, 'Entrar') : null,
      h('button', { class: 'btn sm gray', 'aria-label': 'Remover ' + f.username, onclick: () => { if (confirm('Remover ' + f.username + ' dos amigos?')) act('/api/friends/remove', f.username, () => 'Amigo removido.'); } }, '✕'))))));
  if (fr.outgoing.length) body.append(h('h3', null, 'Pedidos enviados'), h('ul', { class: 'flist' }, fr.outgoing.map(f => friendRow('', f.username, 'a aguardar resposta', undefined, h('button', { class: 'btn sm gray', onclick: () => act('/api/friends/remove', f.username, () => 'Pedido cancelado.') }, 'Cancelar')))));
}

export function iniciarAmigos() {
  registarJanela('friends', renderFriends);
  $('bFriends').onclick = () => { aba = 'amigos'; openModal('friends'); refreshFriends(); };
  setInterval(() => { if (A.token) refreshFriends(); }, 45000);
}
