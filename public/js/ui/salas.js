// Janela "Salas": entrar com código, salas públicas e criar sala.
import { $, store } from '../util.js';
import { S, A } from '../estado.js';
import { enviar } from '../rede.js';
import { joinRoom } from '../jogar.js';
import { h } from './dom.js';
import { registarJanela, cabecalhoAmigos } from './janelas.js';

export function fillRooms() {
  const ul = $('xrooms'); if (!ul) return; ul.textContent = '';
  const l = S.rooms || [];
  if (!l.length) { ul.append(h('li', { class: 'frow' }, h('span', { class: 'nm' }, 'Ainda não há salas públicas.', h('small', null, 'Cria uma ao lado.')))); return; }
  for (const r of l) ul.append(h('li', { class: 'frow' }, h('span', { class: 'nm' }, 'Sala ' + r.codigo + (r.modo === 'relampago' ? ' (3 min)' : ''), h('small', null, r.jogadores + (r.jogadores === 1 ? ' jogador' : ' jogadores') + ', ' + r.bots + ' bots')), h('button', { class: 'btn sm pri', onclick: () => joinRoom(false, r.codigo) }, 'Entrar')));
}
function renderExtra() {
  const body = $('mbody'); let pub = A.xpub !== false, modo = A.xmodo || 'classico';
  const msg = h('p', { class: 'err', id: 'xmsg', role: 'alert' });
  const code = h('input', { id: 'xcode', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4, placeholder: '0000', autocomplete: 'off', 'aria-label': 'C\u00f3digo da sala (4 d\u00edgitos)' });
  code.oninput = () => { code.value = code.value.replace(/\D/g, '').slice(0, 4); };
  const enter = () => { if (!/^\d{4}$/.test(code.value)) { msg.textContent = 'O c\u00f3digo tem 4 d\u00edgitos.'; return; } msg.textContent = ''; joinRoom(false, code.value); };
  code.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); enter(); } };
  const lvl = h('select', { class: 'sel' }, [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']].map(([v, t]) => h('option', { value: v, selected: v === (store.get('agar_lvl') || 'normal') }, t)));
  lvl.onchange = () => store.set('agar_lvl', lvl.value);
  const bots = h('input', { type: 'range', min: 0, max: 115, value: 23 }), bv = h('b', null, '23'); bots.oninput = () => (bv.textContent = bots.value);
  const macros = h('input', { type: 'checkbox', id: 'xmacros' }), zoom = h('input', { type: 'checkbox', id: 'xzoom' });
  const hint = h('p', { class: 'phint' }), bPub = h('button', { class: 'tab', type: 'button' }, 'P\u00fablica'), bPri = h('button', { class: 'tab', type: 'button' }, 'Privada');
  const sync = () => { A.xpub = pub; bPub.classList.toggle('on', pub); bPri.classList.toggle('on', !pub); hint.textContent = pub ? 'Entra qualquer pessoa. Não dá moedas.' : 'S\u00f3 entra com c\u00f3digo. Não dá moedas.'; };
  bPub.onclick = () => { pub = true; sync(); }; bPri.onclick = () => { pub = false; sync(); }; sync();
  const bCla = h('button', { class: 'tab', type: 'button' }, 'Cl\u00e1ssico'), bRel = h('button', { class: 'tab', type: 'button' }, '3 min');
  const syncModo = () => { A.xmodo = modo; bCla.classList.toggle('on', modo === 'classico'); bRel.classList.toggle('on', modo === 'relampago'); };
  bCla.onclick = () => { modo = 'classico'; syncModo(); }; bRel.onclick = () => { modo = 'relampago'; syncModo(); }; syncModo();
  const colA = h('div', { class: 'xcol' },
    h('h3', { class: 'shsec' }, 'Entrar com c\u00f3digo'), h('div', { class: 'addrow' }, code, h('button', { class: 'btn pri', type: 'button', onclick: enter }, 'Entrar')),
    h('h3', { class: 'shsec' }, 'Salas p\u00fablicas ', h('button', { class: 'btn sm quiet', type: 'button', onclick: () => enviar('listarSalas') }, 'Atualizar')), h('ul', { class: 'flist', id: 'xrooms' }));
  const colB = h('div', { class: 'xcol' },
    h('h3', { class: 'shsec' }, 'Criar sala'),
    h('div', { class: 'tabrow' }, h('div', { class: 'tabs' }, bPub, bPri), h('div', { class: 'tabs' }, bCla, bRel)), hint,
    h('label', { class: 'row' }, 'Bots', bv, bots),
    h('label', { class: 'row' }, 'N\u00edvel dos bots', lvl),
    h('div', { class: 'xflags' }, h('label', { class: 'chk' }, macros, 'Macros'), h('label', { class: 'chk' }, zoom, 'Zoom livre')),
    h('button', { class: 'btn pri full', type: 'button', style: 'margin-top:8px', onclick: () => joinRoom(true, null, { pub, modo, bots: +bots.value, level: lvl.value, macros: macros.checked, zoomLivre: zoom.checked }) }, 'Criar sala'));
  body.append(cabecalhoAmigos('extra'), msg, h('div', { class: 'xgrid' }, colA, colB));
  fillRooms(); enviar('listarSalas');
}

export function iniciarSalas() { registarJanela('extra', renderExtra); }
