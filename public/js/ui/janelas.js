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
  const f = body.querySelector('input,button'); (isTouch ? $('mclose') : f || $('mclose')).focus({ preventScroll: true }); body.scrollTop = 0;
}

export function iniciarJanelas() {
  $('mclose').onclick = closeModal; $('mback').onclick = closeModal;
  $('bShop').onclick = $('avatar').onclick = () => openModal('shop');
  $('bSet').onclick = () => openModal('settings');
  $('bAdmin').onclick = () => openModal('admin');
}
