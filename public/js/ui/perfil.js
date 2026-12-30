// Janela "Perfil": missões do dia, classificação (melhores vidas na Sala Geral) e as tuas estatísticas.
import { $, lingua, fmtN, fmtT, fmtDur } from '../util.js';
import { A } from '../estado.js';
import { api } from '../api.js';
import { SFX } from '../som.js';
import { paintSkin } from '../desenho/criaturas.js';
import { h, icon, toast } from './dom.js';
import { registarJanela, openModal, crachaMenu } from './janelas.js';
import { setUser, logout } from './conta.js';

let aba = 'missoes';

export function crachaMissoes() {
  const n = (A.user && A.user.missoes && A.user.missoes.prontas) || 0, b = $('pbadge');
  b.textContent = n || ''; b.classList.toggle('hidden', !n); crachaMenu();
}
// aviso do servidor: uma vida na Sala Geral avançou as missões
export function missoesMudaram(d) {
  if (!A.user || !A.user.missoes) return;
  if (d.prontas > A.user.missoes.prontas) toast('\u{1F3C6} Missão concluída! Recebe o prémio no Perfil.');
  A.user.missoes.prontas = d.prontas; crachaMissoes();
  if (A.modal === 'perfil') desenhar();
}

const semConta = texto => [h('p', null, texto), h('div', { class: 'addrow' }, h('button', { class: 'btn green', onclick: () => openModal('auth', 'register') }, 'Criar conta'), h('button', { class: 'btn', onclick: () => openModal('auth', 'login') }, 'Entrar'))];
const horas = s => { const hh = Math.floor(s / 3600), mm = Math.ceil(s % 3600 / 60); return hh ? hh + ' h ' + mm + ' min' : mm + ' min'; };

function linhaMissao(m) {
  const feita = m.feito >= m.meta, valor = v => (m.tempo ? fmtT(v) : fmtN(v));
  const botao = m.recebida ? h('span', { class: 'mok' }, '✓ Recebida')
    : feita ? h('button', { class: 'btn sm green', onclick: async e => {
      e.currentTarget.disabled = true; const r = await api('/api/missoes/receber', 'POST', { id: m.id });
      if (r.status === 401) return logout(true);
      if (r.ok) { SFX.play('coin'); toast('+' + r.d.premio + ' moedas'); setUser(r.d.user); } else toast(r.d.error || 'Erro.');
      if (A.modal === 'perfil') desenhar();
    } }, 'Receber +' + m.premio)
      : h('span', { class: 'mpremio' }, icon('coin'), String(m.premio));
  return h('li', { class: 'mis' + (feita && !m.recebida ? ' pronta' : '') },
    h('div', { class: 'mtxt' }, h('b', null, m.texto), h('div', { class: 'mbar', role: 'progressbar', 'aria-valuenow': String(m.feito), 'aria-valuemax': String(m.meta) }, h('i', { style: 'width:' + Math.round(100 * m.feito / m.meta) + '%' })), h('small', null, valor(m.feito) + ' / ' + valor(m.meta))),
    botao);
}

const abas = {
  async missoes() {
    if (!A.user) return semConta('Com uma conta tens três missões novas por dia, com prémios em moedas.');
    const r = await api('/api/me'); if (!r.ok) return [h('p', { class: 'err' }, r.d.error || 'Erro.')];
    setUser(r.d.user); const m = r.d.user.missoes;
    return [h('ul', { class: 'mlist' }, m.lista.map(linhaMissao)), h('p', { class: 'phint' }, 'Só contam as vidas na Sala Geral. Novas missões em ' + horas(m.espera) + '.')];
  },
  async top() {
    const r = await api('/api/classificacao'); if (!r.ok) return [h('p', { class: 'err' }, r.d.error || 'Erro.')];
    if (!r.d.lugares.length) return [h('p', null, 'Ainda ninguém está na classificação. Joga na Sala Geral com uma conta para seres o primeiro.')];
    return [h('ol', { class: 'toplist' }, r.d.lugares.map((l, i) => {
      const av = h('canvas', { width: 56, height: 56 }); paintSkin(av, l.skin);
      return h('li', { class: A.user && A.user.username === l.nome ? 'me' : '' }, h('i', null, String(i + 1)), av, h('span', null, l.nome), h('b', null, fmtN(l.melhor)));
    })), h('p', { class: 'phint' }, 'Melhor pontuação numa só vida na Sala Geral. Atualiza de 15 em 15 segundos.')];
  },
  async eu() {
    if (!A.user) return semConta('Com uma conta guardas as tuas estatísticas.');
    const r = await api('/api/perfil'); if (!r.ok) return [h('p', { class: 'err' }, r.d.error || 'Erro.')];
    const p = r.d.perfil, itens = [
      ['Nível', p.nivel], ['Para o próximo nível', fmtN(p.faltam) + ' pontos'], ['UID', A.user.uid],
      ['Melhor na Sala Geral', fmtN(p.best_geral)], ['Melhor de sempre', fmtN(p.best)], ['Partidas', p.games], ['Mortes', p.deaths],
      ['Tempo a jogar', fmtDur(p.play_secs)], ['Peixes comidos', p.eaten], ['Média de pontos', p.games ? fmtN(p.total_pts / p.games) : 0],
      ['Skins', p.skins + ' de ' + p.totalSkins], ['Amigos', p.amigos], ['Conta criada', new Date(+p.criado).toLocaleDateString(lingua === 'en' ? 'en-GB' : 'pt-PT')],
    ];
    return [h('div', { class: 'astats' }, itens.map(([k, v]) => h('div', { class: 'ast' }, h('span', { class: 'sl' }, k), h('b', null, String(v)))))];
  },
};

let pedido = 0;
async function desenhar() {
  const corpo = $('pbody'); if (!corpo) return; const n = ++pedido;
  for (const t of document.querySelectorAll('#mbody .shead .tab')) t.classList.toggle('on', t.dataset.aba === aba);
  const conteudo = await abas[aba](); if (n !== pedido || !corpo.isConnected) return; // entretanto mudou de separador ou fechou
  corpo.textContent = ''; corpo.append(...conteudo);
}
function renderPerfil() {
  const tab = (id, t) => h('button', { class: 'tab', type: 'button', 'data-aba': id, onclick: () => { aba = id; $('pbody').textContent = ''; desenhar(); } }, t);
  $('mbody').append(h('div', { class: 'shead' }, h('h2', { id: 'mtitle' }, 'Perfil'), h('div', { class: 'tabs' }, tab('missoes', 'Missões'), tab('top', 'Top 10'), tab('eu', 'Estatísticas'))), h('div', { id: 'pbody' }));
  desenhar();
}
export function iniciarPerfil() {
  registarJanela('perfil', renderPerfil);
  $('bPerfil').onclick = () => openModal('perfil');
}
