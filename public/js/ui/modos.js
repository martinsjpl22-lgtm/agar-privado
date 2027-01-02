// Janela "Não clássico": os outros modos de jogo. Um modo novo é mais uma linha em MODOS (e a sala dele em servidor/salas/matchmaking.js).
import { $ } from '../util.js';
import { joinRoom } from '../jogar.js';
import { h } from './dom.js';
import { registarJanela } from './janelas.js';

const MODOS = [{ sala: 'RAPIDA', simbolo: '⚡', nome: 'Relâmpago', texto: 'Partidas de 3 minutos, com mais comida. Ganha quem tiver mais pontos.' }];
const cartao = (simbolo, nome, texto, resto) => h('button', { class: 'modo', type: 'button', ...resto }, h('i', { 'aria-hidden': 'true' }, simbolo), h('b', null, nome), h('small', null, texto));

export function iniciarModos() {
  registarJanela('modos', () => $('mbody').append(h('div', { class: 'shead' }, h('h2', { id: 'mtitle' }, 'Não clássico')),
    h('div', { class: 'modos' }, MODOS.map(m => cartao(m.simbolo, m.nome, m.texto, { onclick: () => joinRoom(m.sala) })), cartao('+', 'Em breve', 'Mais modos a caminho.', { disabled: true }))));
}
