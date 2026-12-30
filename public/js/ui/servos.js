// Bots da conta: caixa rápida durante o jogo e janela Bots (iniciar, modo, nome, key). Só com key válida; o servidor volta a confirmar.
import { $, fmtDur } from '../util.js';
import { S, A } from '../estado.js';
import { enviar } from '../rede.js';
import { api } from '../api.js';
import { h, toast } from './dom.js';
import { registarJanela, openModal } from './janelas.js';
import { setUser, loadMe, logout, copiarUid } from './conta.js';
import { pbarShow } from './poderes.js';

const MN_MODES = [['feed', '🍽️', 'Feed', 'Giram a soltar comida até ficarem vazios'], ['track', '🧲', 'Track', 'Vêm ter contigo e dividem-se para dentro de ti'], ['shooter', '🎯', 'Shooter', 'Disparam o espinho em quem está perto'], ['farm', '💥', 'Farm', 'Explodem nos espinhos']];
export const MN = { on: false, mode: 'feed', n: 0 }; try { const m = localStorage.getItem('agar_mn'); if (MN_MODES.some(x => x[0] === m)) MN.mode = m; } catch (e) {}
// O tempo que falta conta-se desde que a conta chegou (não depende do relógio do aparelho).
// Uma key especial só gasta tempo com os bots ligados.
export function receberKey(u) { if (u) u.bots.desde = performance.now(); }
function falta() { const b = A.user.bots; return !b.ativa ? 0 : b.restante === null ? Infinity : b.especial && !MN.on ? b.restante : Math.max(0, b.restante - (performance.now() - b.desde) / 1000); }
export function contarKey() { if (A.user && Number.isFinite(falta())) { A.user.bots.restante = falta(); A.user.bots.desde = performance.now(); } } // antes de ligar ou desligar
const keyAtiva = () => !!A.user && falta() > 0;
const tempo = () => { const s = Math.round(falta()); return s === Infinity ? 'Sem limite' : s >= 86400 ? Math.floor(s / 86400) + ' d ' + Math.floor(s % 86400 / 3600) + ' h' : fmtDur(s); };
const ESTADOS = { nenhuma: 'Sem key', expired: 'Key expirada', revoked: 'Key revogada', invalid: 'Key inválida', indisponivel: 'Key por confirmar' };

export function renderMinions() {
  const ver = !!A.user && S.inRoom, adm = ver && keyAtiva(), btn = $('mnBtn'), box = $('mnBox');
  btn.classList.toggle('hidden', !ver); btn.classList.toggle('on', MN.on); $('mnN').textContent = MN.on ? MN.n : '';
  if (!adm) { box.classList.add('hidden'); return; }
  box.textContent = ''; box.classList.toggle('info', !!MN.info);
  const sel = h('select', { class: 'mnsel', 'aria-label': 'Modo dos bots', onchange: e => { MN.mode = e.target.value; try { localStorage.setItem('agar_mn', MN.mode); } catch (x) {} if (MN.on) enviar('servos', { modo: MN.mode }); renderMinions(); } },
    ...MN_MODES.map(([k, e, n]) => h('option', { value: k, selected: MN.mode === k }, e + ' ' + n)));
  box.append(h('div', { class: 'mnrow' },
    h('button', { class: 'mnact' + (MN.on ? ' on' : ''), onclick: () => enviar('servos', { ligado: !MN.on, modo: MN.mode }) }, MN.on ? 'Desativar' : 'Ativar'),
    sel,
    h('button', { class: 'mninfo' + (MN.info ? ' on' : ''), 'aria-label': 'Informações dos modos', 'aria-expanded': MN.info ? 'true' : 'false', onclick: () => { MN.info = !MN.info; renderMinions(); } }, 'i'),
    h('button', { class: 'mninfo', 'aria-label': 'Gerir bots', onclick: () => { mnShow(false); openModal('bots'); } }, '\u2699')));
  if (MN.info) box.append(h('ul', { class: 'mnlist' }, ...MN_MODES.map(([k, e, n, d]) => h('li', { class: MN.mode === k ? 'sel' : '' }, h('b', null, e + ' ' + n + ': '), d))));
}
export const mnShow = on => { $('mnBox').classList.toggle('hidden', !on); $('mnBtn').setAttribute('aria-expanded', on ? 'true' : 'false'); if (on) { pbarShow(false); renderMinions(); } };

// o servidor desligou os bots: a key pode ter acabado
export async function botsMudaram(antes) {
  if (!antes || MN.on) return;
  const tinha = keyAtiva() || (A.user && A.user.bots.ativa); await loadMe();
  if (tinha && A.user && !keyAtiva()) toast('Bots parados: ' + ESTADOS[A.user.bots.estado].toLowerCase() + '.');
}

// ---------- janela Bots ----------
let aba = 'iniciar';
async function renderBots(qual) {
  if (qual) aba = qual;
  const body = $('mbody'); body.textContent = '';
  if (!A.user) return void body.append(h('h2', { id: 'mtitle' }, 'Bots'), h('p', null, 'Entra na tua conta para usares os bots.'));
  if (!qual && !keyAtiva()) aba = 'gerir';
  const tab = (id, t) => h('button', { class: 'tab' + (aba === id ? ' on' : ''), type: 'button', onclick: () => renderBots(id) }, t);
  const pane = h('div', { id: 'btpane' }), msg = h('p', { class: 'err', role: 'alert' });
  body.append(h('div', { class: 'shead' }, h('h2', { id: 'mtitle' }, 'Bots'), h('div', { class: 'tabs' }, tab('iniciar', 'Iniciar'), tab('gerir', 'Gerir'))), pane, msg);
  const r = await api('/api/servos'); if (!pane.isConnected) return; // entretanto mudou de separador ou fechou
  if (r.status === 401) return logout(true);
  if (!r.ok) { msg.textContent = r.d.error || 'Erro.'; return; }
  A.user.bots = r.d.key; receberKey(A.user); renderMinions();
  (aba === 'gerir' ? painelGerir : painelIniciar)(pane, msg, r.d);
}
function painelIniciar(pane, msg, d) {
  const pode = keyAtiva();
  const modo = h('select', { class: 'sel', id: 'btmodo', disabled: !pode }, MN_MODES.map(([k, e, n]) => h('option', { value: k, selected: k === d.modo }, e + ' ' + n)));
  const nome = h('input', { type: 'text', id: 'btnome', maxlength: 15, value: d.nome, placeholder: 'Nomes variados', autocomplete: 'off', disabled: !pode });
  const dica = h('p', { class: 'phint' }), explicar = () => { dica.textContent = MN_MODES.find(x => x[0] === modo.value)[3] + '.'; }; explicar();
  const pedir = async (dados, aviso) => {
    msg.textContent = ''; const r = await api('/api/servos', 'POST', dados);
    if (r.status === 401) return logout(true);
    if (!r.ok) { msg.textContent = r.d.error || 'Erro.'; return; }
    MN.mode = r.d.modo; toast(aviso); if (pane.isConnected) renderBots('iniciar');
  };
  modo.onchange = () => { explicar(); if (d.ligado) pedir({ modo: modo.value }, 'Modo mudado.'); };
  nome.onchange = () => { if (d.ligado) pedir({ nome: nome.value }, 'Nome mudado.'); };
  pane.append(h('label', { class: 'row' }, 'Modo', modo), dica, h('label', { class: 'field' }, h('span', null, 'Nome dos bots'), nome),
    d.ligado ? h('button', { class: 'btn red full', id: 'btligar', type: 'button', onclick: () => pedir({ ligado: false }, 'Bots parados.') }, 'Parar bots')
      : h('button', { class: 'btn green full', id: 'btligar', type: 'button', disabled: !pode, onclick: () => pedir({ ligado: true, modo: modo.value, nome: nome.value }, S.inRoom ? 'Bots iniciados.' : 'Prontos: entram contigo na próxima sala.') }, 'Iniciar bots'),
    pode ? '' : h('p', { class: 'phint' }, 'Precisas de uma key válida. Adiciona-a em Gerir.'));
}
function painelGerir(pane, msg, d) {
  const estado = h('b', { id: 'btempo' }), atualizar = () => { estado.textContent = keyAtiva() ? tempo() : ESTADOS[d.key.ativa ? 'expired' : d.key.estado]; };
  atualizar(); const t = setInterval(() => (pane.isConnected && A.modal === 'bots' ? atualizar() : clearInterval(t)), 1000);
  const copia = h('button', { class: 'btn sm', type: 'button', onclick: copiarUid }, 'Copiar');
  const key = h('input', { type: 'text', id: 'btkey', maxlength: 128, placeholder: 'JPL-…', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Key' });
  const botao = h('button', { class: 'btn green', type: 'submit' }, 'Adicionar');
  pane.append(h('div', { class: 'row' }, 'Tempo restante', estado), d.key.fim ? h('div', { class: 'row' }, 'Key', h('b', null, '…' + d.key.fim)) : '',
    h('div', { class: 'row' }, 'O teu UID', h('b', { id: 'btuid' }, d.uid), copia),
    h('h3', { class: 'shsec' }, 'Adicionar key'),
    h('form', { class: 'addrow', novalidate: true, onsubmit: async e => {
      e.preventDefault(); msg.textContent = ''; botao.disabled = true;
      const r = await api('/api/servos/key', 'POST', { key: key.value }); botao.disabled = false;
      if (r.status === 401) return logout(true);
      if (!r.ok) { msg.textContent = r.d.error || 'Erro.'; return; }
      setUser(r.d.user); toast('Key adicionada.'); if (pane.isConnected) renderBots('gerir');
    } }, key, botao),
    h('p', { class: 'phint' }, (d.key.especial ? 'Key especial: só gasta tempo com os bots ligados. ' : '') + 'A key fica presa à tua conta quando a adicionas. Uma key nova substitui a anterior.'));
}

export function iniciarServos() {
  registarJanela('bots', renderBots);
  $('mnBtn').onclick = () => (!keyAtiva() ? openModal('bots') : mnShow($('mnBox').classList.contains('hidden')));
}
