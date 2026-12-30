// A janela por cima do menu. Cada módulo regista o que sabe desenhar.
import { $, isTouch } from '../util.js';
import { A } from '../estado.js';
import { SFX } from '../som.js';

const janelas = {};
export const registarJanela = (nome, desenhar) => { janelas[nome] = desenhar; };
export function closeModal() { SFX.demo(false); A.modal = ''; $('modal').classList.add('hidden'); }
export function openModal(kind, arg) {
  A.modal = kind; $('modal').classList.remove('hidden'); const body = $('mbody'); body.textContent = '';
  janelas[kind](arg);
  const f = body.querySelector('input,button:not(.tab)'); (isTouch ? $('mclose') : f || $('mclose')).focus({ preventScroll: true }); body.scrollTop = 0;
}

// lista do botão Menu (fecha ao escolher ou ao tocar fora)
function abrirNav(abrir) { $('navm').classList.toggle('hidden', !abrir); $('bMenu').setAttribute('aria-expanded', String(abrir)); }
export function fecharNav() { const aberta = !$('navm').classList.contains('hidden'); abrirNav(false); return aberta; }
export function crachaMenu() {
  const n = (A.fr ? A.fr.incoming.length : 0) + ((A.user && A.user.missoes && A.user.missoes.prontas) || 0), b = $('mbadge');
  b.textContent = n || ''; b.classList.toggle('hidden', !n);
}

export function iniciarJanelas() {
  $('bMenu').onclick = () => abrirNav($('navm').classList.contains('hidden'));
  $('navm').onclick = fecharNav;
  $('mclose').onclick = closeModal; $('mback').onclick = closeModal;
  $('bShop').onclick = $('avatar').onclick = () => openModal('shop');
  $('bSet').onclick = () => openModal('settings');
  $('bAdmin').onclick = () => openModal('admin');
}
