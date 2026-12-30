// Grupo (party): criar ou entrar com código, ver quem está, e o líder leva todos para a mesma partida.
import { $, store, params } from '../util.js';
import { S, G } from '../estado.js';
import { enviar, quandoLigado } from '../rede.js';
import { nick, joinRoom } from '../jogar.js';
import { h, toast } from './dom.js';
import { openModal, registarJanela } from './janelas.js';

const guardado = () => { try { return JSON.parse(sessionStorage.getItem('fish_grupo')); } catch (e) { return null; } };
const guardar = v => { try { v ? sessionStorage.setItem('fish_grupo', JSON.stringify(v)) : sessionStorage.removeItem('fish_grupo'); } catch (e) {} };
let convidado = (params.get('grupo') || '').toUpperCase().slice(0, 6), erro = '';
let modo = store.get('agar_modo_grupo') === 'relampago' ? 'relampago' : 'classico';
let irJa = ''; // 'criar' ou 'entrar': assim que o servidor confirmar o grupo, vai-se para a sala dele

const entrar = (codigo, chave) => quandoLigado(() => enviar('grupoEntrar', { codigo, chave: chave || '', nome: nick() }));

const comecar = () => enviar('grupoIniciar', { modo, nivel: store.get('agar_lvl') || 'normal' });

function crachá() {
  const n = G.membros.length, b = $('gbadge'); b.textContent = n || ''; b.classList.toggle('hidden', !n);
}

// chamada por mensagens.js
export function aoGrupo(d) {
  Object.assign(G, { codigo: d.codigo, eu: d.eu, membros: d.membros || [], sala: d.sala || '' });
  erro = '';
  guardar(G.codigo ? { codigo: G.codigo, chave: d.chave } : null);
  crachá(); if ($('modal').classList.contains('hidden') === false && $('gbody')) desenhar();
  const ir = irJa; irJa = '';
  if (!G.codigo) return;
  if (ir === 'criar') { comecar(); toast('Código do grupo: ' + G.codigo); } else if (ir === 'entrar' && G.sala) joinRoom(G.sala);
}
export function erroGrupo(mensagem) {
  erro = mensagem;
  irJa = '';
  if (guardado() && !G.codigo) guardar(null); // o grupo já não existe
  if ($('gbody')) desenhar(); else toast(mensagem);
}
// o grupo só existe no servidor onde foi criado: enquanto houver um (ou um convite) não se muda de região
export const temGrupo = () => !!(G.codigo || convidado || guardado());
// depois de (re)ligar: volta ao grupo em que estavas, ou entra no do convite
export function aoLigar() {
  const g = guardado();
  if (convidado) { const c = convidado; convidado = ''; irJa = 'entrar'; history.replaceState(null, '', location.pathname); entrar(c, g && g.codigo === c ? g.chave : ''); openModal('grupo'); }
  else if (g) entrar(g.codigo, g.chave);
}

function copiar(botao) {
  const link = location.origin + '/?grupo=' + G.codigo;
  (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => (botao.textContent = 'Copiado!'), () => prompt('Link de convite:', link));
  setTimeout(() => (botao.textContent = 'Copiar convite'), 1500);
}

function escolherModo() {
  const aba = (v, t) => h('button', { class: 'tab' + (modo === v ? ' on' : ''), type: 'button', onclick: () => { modo = v; store.set('agar_modo_grupo', v); desenhar(); } }, t);
  return h('div', { class: 'tabs' }, aba('classico', 'Clássico'), aba('relampago', 'Relâmpago'));
}
function semGrupo() {
  const codigo = h('input', { id: 'gcode', type: 'text', maxlength: 6, placeholder: 'ABC234', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Código do grupo' });
  const ir = () => { if (codigo.value.trim().length !== 6) { erro = 'O código tem 6 letras ou números.'; return desenhar(); } irJa = 'entrar'; entrar(codigo.value.trim().toUpperCase()); };
  codigo.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ir(); } };
  return [
    h('p', { class: 'phint' }, 'Junta os teus amigos: ao criares o grupo entras logo na sala dele. Eles entram com o código ou com o convite.'),
    escolherModo(),
    h('button', { class: 'btn green full', type: 'button', onclick: () => quandoLigado(() => { irJa = 'criar'; enviar('grupoCriar', { nome: nick() }); }) }, 'Criar grupo'),
    h('h3', { class: 'shsec' }, 'Entrar num grupo'),
    h('div', { class: 'addrow' }, codigo, h('button', { class: 'btn', type: 'button', 'data-en': 'Join', onclick: ir }, 'Entrar')),
  ];
}
function comGrupo() {
  const eu = G.membros.find(m => m.id === G.eu), lider = !!eu && eu.lider;
  const lista = h('ul', { class: 'flist glist' }, G.membros.map(m => h('li', { class: 'frow' },
    h('span', { class: 'nm' }, (m.lider ? '\u{1F451} ' : '') + m.nome + (m.id === G.eu ? ' (tu)' : ''), m.ausente ? h('small', null, 'sem ligação…') : null))));
  const copia = h('button', { class: 'btn sm', type: 'button', onclick: () => copiar(copia) }, 'Copiar convite');
  const voltar = G.sala && !(S.inRoom && S.code === G.sala) ? h('button', { class: 'btn green full', id: 'gvoltar', type: 'button', onclick: () => joinRoom(G.sala) }, 'Entrar na partida do grupo') : null;
  return [
    h('div', { class: 'gtop' }, h('b', { id: 'gcodigo' }, G.codigo), copia, h('button', { class: 'btn sm gray', type: 'button', onclick: () => enviar('grupoSair') }, 'Sair do grupo')),
    h('div', { class: 'xgrid' },
      h('div', { class: 'xcol' }, h('h3', { class: 'shsec' }, 'Membros (' + G.membros.length + ')'), lista),
      h('div', { class: 'xcol' }, voltar, lider
        ? [h('h3', { class: 'shsec' }, G.sala ? 'Começar outra partida' : 'Começar partida'), escolherModo(),
          h('button', { class: 'btn green full', id: 'gstart', type: 'button', onclick: comecar }, 'Começar')]
        : G.sala ? null : [h('h3', { class: 'shsec' }, 'À espera do líder'), h('p', { class: 'phint' }, 'Quando o líder começar, entras automaticamente na partida.')])),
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
