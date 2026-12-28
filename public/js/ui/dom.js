// Pequenos construtores de interface.
import { $ } from '../util.js';

export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (props) for (const k in props) { const v = props[k]; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
export const icon = cur => h('span', { class: 'ic ic-' + cur });
let toastT = null;
export function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2600); }
export function showMsg(msg, good) { $('msg').textContent = msg || ''; $('msg').classList.toggle('good', !!good); }
let bannerT = null;
export function banner(msg) { const t = $('banner'); t.textContent = msg; t.classList.add('show'); clearTimeout(bannerT); bannerT = setTimeout(() => t.classList.remove('show'), 2200); }
export const menuOpen = () => !$('menu').classList.contains('hidden');
