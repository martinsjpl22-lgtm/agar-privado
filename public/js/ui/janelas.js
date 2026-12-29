// A janela por cima do menu. Cada módulo regista o que sabe desenhar.
import { $, isTouch } from '../util.js';
import { A, G } from '../estado.js';
import { SFX } from '../som.js';
import { h } from './dom.js';

const janelas = {};
export const registarJanela = (nome, desenhar) => { janelas[nome] = desenhar; };
export function closeModal() { SFX.demo(false); A.modal = ''; $('modal').classList.add('hidden'); }
// cabeçalho igual em todas as janelas: título, separadores e o que mais for preciso
export const cabecalho = (titulo, ...resto) => h('div', { class: 'shead' }, h('h2', { id: 'mtitle' }, titulo), ...resto);
export const separadores = (lista, ativo, escolher) => h('div', { class: 'tabs' }, lista.map(([k, t]) => h('button', { class: 'tab' + (k === ativo ? ' on' : ''), type: 'button', 'data-aba': k, onclick: () => escolher(k) }, t)));
export const nomeGrupo = () => 'Grupo' + (G.membros.length ? ' (' + G.membros.length + ')' : '');
// Amigos, Grupo e Salas são três separadores da mesma janela (cada um continua a ter o seu nome)
export const cabecalhoAmigos = ativo => cabecalho('Amigos', separadores([['friends', 'Lista'], ['grupo', nomeGrupo()], ['extra', 'Salas']], ativo, k => openModal(k)));
export function openModal(kind, arg) {
  A.modal = kind; $('modal').classList.remove('hidden'); $('modal').dataset.janela = kind; const body = $('mbody'); body.textContent = '';
  janelas[kind](arg);
  const f = body.querySelector('input') || body.querySelector('button'); (isTouch ? $('mclose') : f || $('mclose')).focus({ preventScroll: true }); body.scrollTop = 0;
}

export function iniciarJanelas() {
  $('mclose').onclick = closeModal; $('mback').onclick = closeModal;
  $('bShop').onclick = $('bShop2').onclick = () => { A.shopTab = 'skins'; openModal('shop'); };
  $('avatar').onclick = () => { A.shopTab = A.user ? 'inventario' : 'skins'; openModal('shop'); };
  $('bSet').onclick = () => openModal('settings');
  $('bAdmin').onclick = () => openModal('admin');
}
