// Grupo (party): criar ou entrar com código e ver quem está. Ao jogar, o servidor põe todos na mesma sala.
import { $, params, nomeDaSala } from '../util.js';
import { A, S, G } from '../estado.js';
import { enviar, quandoLigado } from '../rede.js';
import { nick, joinRoom } from '../jogar.js';
import { drawCr, stOf } from '../desenho/criaturas.js';
import { h, toast } from './dom.js';
import { openModal, registarJanela } from './janelas.js';

const guardado = () => { try { return JSON.parse(sessionStorage.getItem('fish_grupo')); } catch (e) { return null; } };
const guardar = v => { try { v ? sessionStorage.setItem('fish_grupo', JSON.stringify(v)) : sessionStorage.removeItem('fish_grupo'); } catch (e) {} };
let convidado = (params.get('grupo') || '').toUpperCase().slice(0, 6), erro = '';

const entrar = (codigo, chave) => quandoLigado(() => enviar('grupoEntrar', { codigo, chave: chave || '', nome: nick() }));

// repete o pedido sem mal: quem já está no grupo fica como estava
export function voltarAoGrupo() { const g = guardado(); if (g) enviar('grupoEntrar', { codigo: g.codigo, chave: g.chave, nome: nick() }); }

const MAX = 100; // pessoas e bots (o servidor volta a confirmar)
const total = () => G.membros.reduce((n, m) => n + 1 + (m.bots || 0), 0);
function crachá() {
  const n = total(), b = $('gbadge'); b.textContent = n || ''; b.classList.toggle('hidden', !n);
}

// chamada por mensagens.js
export function aoGrupo(d) {
  Object.assign(G, { codigo: d.codigo, eu: d.eu, membros: d.membros || [] });
  erro = '';
  guardar(G.codigo ? { codigo: G.codigo, chave: d.chave } : null);
  crachá(); if ($('modal').classList.contains('hidden') === false && $('gbody')) desenhar();
}
export function erroGrupo(mensagem) {
  erro = mensagem;
  if (guardado() && !G.codigo) guardar(null); // o grupo já não existe
  if ($('gbody')) desenhar(); else toast(mensagem);
}
// o grupo só existe no servidor onde foi criado: enquanto houver um (ou um convite) não se muda de região
export const temGrupo = () => !!(G.codigo || convidado || guardado());
// depois de (re)ligar: volta ao grupo em que estavas, ou entra no do convite
export function aoLigar() {
  const g = guardado();
  if (convidado) { const c = convidado; convidado = ''; history.replaceState(null, '', location.pathname); entrar(c, g && g.codigo === c ? g.chave : ''); openModal('grupo'); }
  else if (g) entrar(g.codigo, g.chave);
}

function convidar() {
  const link = location.origin + '/?grupo=' + G.codigo;
  (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => toast('Convite copiado. Envia-o aos teus amigos.'), () => prompt('Link de convite:', link));
}

// o cardume: cada membro é um peixe a nadar, com o nome e onde está
function peixe(cor, skin) {
  const c = h('canvas', { width: 132, height: 88, 'aria-hidden': 'true' }), g = c.getContext('2d');
  g.translate(66, 44); g.scale(36, 36); drawCr(g, 1, stOf(skin, cor), 1.2); return c;
}
// peixes do desenho ao lado de Criar grupo: [cor, esquerda, cima]
const MAR = [[200, 112, 84], [18, 56, 40], [48, 62, 84], [285, 56, 128], [150, 8, 84]];

function semGrupo() {
  const codigo = h('input', { id: 'gcode', type: 'text', maxlength: 6, placeholder: 'ABC234', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Código do grupo' });
  const ir = () => { if (codigo.value.trim().length !== 6) { erro = 'O código tem 6 letras ou números.'; return desenhar(); } entrar(codigo.value.trim().toUpperCase()); };
  codigo.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ir(); } };
  const mar = h('div', { class: 'mar', 'aria-hidden': 'true' }, MAR.map(([cor, x, y]) => { const c = peixe(cor); c.style.left = x + 'px'; c.style.top = y + 'px'; return c; }));
  return [h('div', { class: 'gnovo' }, mar, h('div', { class: 'lado' },
    h('h2', { id: 'mtitle' }, 'Jogar em grupo'), h('p', null, 'Tu e os teus amigos sempre na mesma sala.'),
    h('button', { class: 'btn green full', type: 'button', onclick: () => quandoLigado(() => enviar('grupoCriar', { nome: nick() })) }, 'Criar grupo'),
    h('div', { class: 'addrow' }, codigo, h('button', { class: 'btn', type: 'button', 'data-en': 'Join', onclick: ir }, 'Entrar')),
    erro && h('p', { class: 'err', role: 'alert' }, erro)))];
}
function comGrupo() {
  return [
    h('div', { class: 'shead' }, h('h2', { id: 'mtitle' }, 'Grupo'), h('b', { id: 'gcodigo', translate: 'no', 'aria-label': 'Código do grupo' }, G.codigo), h('small', { id: 'gtotal' }, total() + ' de ' + MAX)),
    h('ul', { class: 'cardume' }, G.membros.map(m => [h('li', { class: (m.id === G.eu ? 'eu' : '') + (m.ausente ? ' fora' : '') }, peixe(m.id * 67 % 360, m.id === G.eu && A.user ? A.user.skin : ''),
      h('b', { translate: 'no' }, m.nome), h('small', null, m.ausente ? 'sem ligação…' : m.sala ? nomeDaSala(m.sala) : 'No menu')),
      m.bots ? h('li', null, h('span', { class: 'trio' }, [0, 1, 2].map(() => peixe(m.id * 67 % 360))), h('b', null, m.bots + ' bots'), h('small', { translate: 'no' }, m.nome)) : null]).flat(),
    total() < MAX && h('li', null, h('button', { class: 'gmais', id: 'gconvidar', type: 'button', onclick: convidar }, h('i', { 'aria-hidden': 'true' }, '+'), h('b', null, 'Convidar')))),
    h('div', { class: 'addrow' }, h('button', { class: 'btn green', id: 'gjogar', type: 'button', onclick: () => joinRoom() }, 'Clássico'), h('button', { class: 'btn', id: 'goutros', type: 'button', onclick: () => openModal('modos') }, 'Não clássico')),
    h('div', { class: 'gfim' }, h('small', null, 'Quem escolher o mesmo modo fica na mesma sala.'), h('button', { class: 'btn sm red', type: 'button', onclick: () => enviar('grupoSair') }, 'Sair do grupo')),
  ];
}
function desenhar() {
  const corpo = $('gbody'); if (!corpo) return; corpo.textContent = '';
  corpo.append(...(G.codigo ? comGrupo() : semGrupo()));
  if (erro && G.codigo) corpo.append(h('p', { class: 'err', role: 'alert' }, erro));
}
export function iniciarGrupo() {
  registarJanela('grupo', () => { erro = S.inRoom ? '' : erro; $('mbody').append(h('div', { id: 'gbody' })); desenhar(); });
  $('bGrupo').onclick = () => openModal('grupo');
}
