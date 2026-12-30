// Grupo (party): criar ou entrar com código e ver quem está. Ao jogar, o servidor põe todos na mesma sala.
import { $, params, nomeDaSala } from '../util.js';
import { S, G } from '../estado.js';
import { enviar, quandoLigado } from '../rede.js';
import { nick, joinRoom } from '../jogar.js';
import { h, toast } from './dom.js';
import { openModal, registarJanela } from './janelas.js';

const guardado = () => { try { return JSON.parse(sessionStorage.getItem('fish_grupo')); } catch (e) { return null; } };
const guardar = v => { try { v ? sessionStorage.setItem('fish_grupo', JSON.stringify(v)) : sessionStorage.removeItem('fish_grupo'); } catch (e) {} };
let convidado = (params.get('grupo') || '').toUpperCase().slice(0, 6), erro = '';

const entrar = (codigo, chave) => quandoLigado(() => enviar('grupoEntrar', { codigo, chave: chave || '', nome: nick() }));

// repete o pedido sem mal: quem já está no grupo fica como estava
export function voltarAoGrupo() { const g = guardado(); if (g) enviar('grupoEntrar', { codigo: g.codigo, chave: g.chave, nome: nick() }); }

function crachá() {
  const n = G.membros.length, b = $('gbadge'); b.textContent = n || ''; b.classList.toggle('hidden', !n);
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

function copiar(botao) {
  const link = location.origin + '/?grupo=' + G.codigo;
  (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => (botao.textContent = 'Copiado!'), () => prompt('Link de convite:', link));
  setTimeout(() => (botao.textContent = 'Copiar convite'), 1500);
}

function semGrupo() {
  const codigo = h('input', { id: 'gcode', type: 'text', maxlength: 6, placeholder: 'ABC234', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Código do grupo' });
  const ir = () => { if (codigo.value.trim().length !== 6) { erro = 'O código tem 6 letras ou números.'; return desenhar(); } entrar(codigo.value.trim().toUpperCase()); };
  codigo.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ir(); } };
  return [
    h('p', { class: 'phint' }, 'Com um grupo, tu e os teus amigos jogam sempre na mesma sala.'),
    h('button', { class: 'btn green full', type: 'button', onclick: () => quandoLigado(() => enviar('grupoCriar', { nome: nick() })) }, 'Criar grupo'),
    h('h3', { class: 'shsec' }, 'Entrar num grupo'),
    h('div', { class: 'addrow' }, codigo, h('button', { class: 'btn', type: 'button', 'data-en': 'Join', onclick: ir }, 'Entrar')),
  ];
}
function comGrupo() {
  const lista = h('ul', { class: 'flist glist' }, G.membros.map(m => h('li', { class: 'frow' },
    h('span', { class: 'nm' }, m.nome + (m.id === G.eu ? ' (tu)' : ''), h('small', null, m.ausente ? 'sem ligação…' : m.sala ? 'Na sala ' + nomeDaSala(m.sala) : 'No menu')))));
  const copia = h('button', { class: 'btn sm', type: 'button', onclick: () => copiar(copia) }, 'Copiar convite');
  return [
    h('div', { class: 'gtop' }, h('b', { id: 'gcodigo' }, G.codigo), copia, h('button', { class: 'btn sm gray', type: 'button', onclick: () => enviar('grupoSair') }, 'Sair do grupo')),
    h('div', { class: 'xgrid' },
      h('div', { class: 'xcol' }, h('h3', { class: 'shsec' }, 'Membros (' + G.membros.length + ')'), lista),
      h('div', { class: 'xcol' }, h('h3', { class: 'shsec' }, 'Jogar em grupo'), h('p', { class: 'phint' }, 'Cada um entra quando quiser. Quem escolher o mesmo modo fica na mesma sala.'),
        h('button', { class: 'btn green full', id: 'gjogar', type: 'button', onclick: () => joinRoom() }, 'Jogar'),
        h('button', { class: 'btn full', id: 'grapida', type: 'button', onclick: () => joinRoom('RAPIDA') }, 'Relâmpago'))),
  ];
}
function desenhar() {
  const corpo = $('gbody'); if (!corpo) return; corpo.textContent = '';
  corpo.append(...(G.codigo ? comGrupo() : semGrupo()));
  if (erro) corpo.append(h('p', { class: 'err', role: 'alert' }, erro));
}
export function iniciarGrupo() {
  registarJanela('grupo', () => { erro = S.inRoom ? '' : erro; $('mbody').append(h('div', { class: 'shead janela' }, h('h2', { id: 'mtitle' }, 'Grupo')), h('div', { id: 'gbody' })); desenhar(); });
  $('bGrupo').onclick = () => openModal('grupo');
}
