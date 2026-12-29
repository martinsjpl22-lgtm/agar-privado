// Resultados de uma partida por tempo (Relâmpago), com a contagem para a próxima.
import { $, fmtN } from '../util.js';
import { S } from '../estado.js';
import { leaveRoom } from '../jogar.js';
import { h } from './dom.js';

let relogio = 0;
export function mostrarFim(d) {
  const el = $('fim'); el.textContent = '';
  let falta = d.intervalo;
  const prox = h('p', { class: 'phint' }, 'Nova partida em ' + falta + ' s');
  const linha = (l, i) => h('li', { class: l.id === S.me ? 'me' : '' }, h('i', null, String(i + 1)), h('span', null, l.nome), h('em', null, fmtN(l.massa)));
  el.append(h('div', { class: 'fimbox' },
    h('h2', null, d.posicao === 1 ? 'Ganhaste!' : 'Ficaste em ' + d.posicao + 'º de ' + d.jogadores),
    h('ol', null, d.lugares.slice(0, 5).map(linha)),
    h('div', { class: 'fimst' }, [['Massa final', d.massa], ['Melhor', d.pico], ['Comidos', d.comidos]].map(([t, v]) => h('div', null, h('b', null, fmtN(v)), h('span', null, t)))),
    prox, h('button', { class: 'btn', type: 'button', onclick: () => { esconderFim(); leaveRoom(); } }, 'Sair da sala')));
  el.classList.remove('hidden');
  clearInterval(relogio);
  relogio = setInterval(() => { falta = Math.max(0, falta - 1); prox.textContent = 'Nova partida em ' + falta + ' s'; if (!falta) clearInterval(relogio); }, 1000);
}
export function esconderFim() { clearInterval(relogio); $('fim').classList.add('hidden'); }
