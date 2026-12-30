// Painel de administrador (só aparece para contas de administrador; o servidor volta a confirmar).
import { $, fmtN, fmtT, fmtDur, fmtDate, nomeDaSala } from '../util.js';
import { A } from '../estado.js';
import { api } from '../api.js';
import { renderProfile, logout } from './conta.js';
import { h, toast } from './dom.js';
import { registarJanela, closeModal } from './janelas.js';
import { joinRoom } from '../jogar.js';

async function renderAdmin(tab) {
  tab = tab || A.admTab || 'users'; A.admTab = tab;
  const body = $('mbody'); body.textContent = '';
  const tabs = h('div', { class: 'tabs' }, ...[['users', 'Gerir users'], ['server', 'Servidor']].map(([k, t]) => h('button', { class: 'tab' + (k === tab ? ' on' : ''), onclick: () => renderAdmin(k) }, t)));
  if (tab === 'server') return renderServidor(body, tabs);
  renderUsers(body, tabs);
}

// escolhe-se a conta (lista, nome ou UID) e aparece tudo sobre ela: moedas, Mod e estatísticas
async function renderUsers(body, tabs) {
  const busca = h('input', { type: 'search', id: 'admq', placeholder: 'Nome ou UID', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Procurar por nome ou UID' });
  const sel = h('select', { class: 'admsel', 'aria-label': 'Jogador' }, h('option', { value: '' }, 'A carregar jogadores…'));
  const ficha = h('div', { class: 'adm' }), msg = h('p', { class: 'err', role: 'alert' });
  body.append(h('div', { class: 'shead' }, h('h2', { id: 'mtitle' }, 'Administrador'), tabs), h('div', { class: 'addrow' }, busca, sel), ficha, msg);
  const r = await api('/api/admin/users'); if (!ficha.isConnected) return;
  if (!r.ok) { if (r.status === 401) return logout(true); msg.textContent = r.d.error || 'Erro.'; return; }
  const pedir = async (path, data = {}) => {
    msg.textContent = ''; const x = await api(path, 'POST', { username: sel.value, ...data }); if (x.ok) return x.d;
    if (x.status === 401) logout(true); else msg.textContent = x.d.error || 'Erro.'; return null;
  };
  let volta = 0;
  const abrir = async () => {
    A.admSel = sel.value; msg.textContent = ''; const n = ++volta; if (!sel.value) { ficha.textContent = ''; return; }
    if (!A.powers) { const x = await api('/api/skins'); if (x.ok) { A.skins = x.d.skins; A.powers = x.d.powers; } }
    const d = await pedir('/api/admin/stats'); if (!d || n !== volta || !ficha.isConnected) return; // entretanto escolheu outra
    ficha.textContent = ''; ficha.append(...fichaDe(d, pedir));
  };
  // a busca filtra a lista; se só sobrar uma conta, abre-a
  const filtrar = () => {
    const q = busca.value.trim().toLowerCase(), l = r.d.users.filter(u => !q || u.username.toLowerCase().includes(q) || u.uid.startsWith(q)), antes = sel.value;
    sel.textContent = ''; sel.append(h('option', { value: '' }, l.length ? 'Escolhe um jogador (' + l.length + ')' : 'Ninguém com esse nome ou UID'), ...l.map(u => h('option', { value: u.username }, u.username)));
    sel.value = q && l.length === 1 ? l[0].username : l.some(u => u.username === antes) ? antes : ''; if (sel.value !== antes) abrir();
  };
  filtrar(); busca.oninput = filtrar; sel.onchange = abrir;
  if (r.d.users.some(u => u.username === A.admSel)) { sel.value = A.admSel; abrir(); }
}
function fichaDe({ player, stats: s }, pedir) {
  const saldo = h('b', { id: 'admsaldo' }, fmtN(player.coins)), amt = h('input', { type: 'number', inputmode: 'numeric', placeholder: 'Moedas', 'aria-label': 'Quantidade de moedas' });
  const dar = async sinal => {
    const n = Math.round(Math.abs(+amt.value)); if (!n) return toast('Escreve quantas moedas.');
    const d = await pedir('/api/admin/coins', { username: player.username, amount: sinal * n }); if (!d) return;
    saldo.textContent = fmtN(d.player.coins); if (A.user && player.username === A.user.username) { A.user.coins = d.player.coins; renderProfile(); }
    toast((sinal > 0 ? 'Dadas ' : 'Tiradas ') + n + ' moedas a ' + player.username + '.');
  };
  const mod = h('button', { class: 'btn', id: 'admmod', type: 'button', onclick: async () => {
    mod.disabled = true; const d = await pedir('/api/admin/mod', { username: player.username, ativo: !s.mod }); mod.disabled = false; if (!d) return;
    s.mod = d.mod; marcar(); toast('Mod ' + (d.mod ? 'ligado' : 'desligado') + ' para ' + player.username + '.');
  } });
  const marcar = () => { mod.textContent = s.mod ? 'Mod: ON' : 'Mod: OFF'; mod.setAttribute('aria-pressed', s.mod); mod.classList.toggle('green', s.mod); mod.classList.toggle('gray', !s.mod); }; marcar();
  const pw = Object.entries(s.powers || {}).filter(([, n]) => n > 0), pe = id => ((A.powers || []).find(p => p.id === id) || {}).emoji || id;
  const itens = [
    ['Estado', s.online ? (s.room ? 'Online · sala ' + nomeDaSala(s.room) : 'Online · no menu') : 'Offline'],
    ['Key dos bots', s.bots.ativa ? (s.bots.restante === null ? 'Sem limite' : fmtDur(s.bots.restante)) : 'Sem key válida'],
    ['Nível', s.nivel], ['Partidas', s.games], ['Mortes', s.deaths], ['Tempo a jogar', fmtDur(s.play_secs)], ['Pessoas comidas', s.eaten],
    ['Melhor pontuação', s.best], ['Média de pontos', s.games ? Math.round(s.total_pts / s.games) : 0], ['Skins', s.skins], ['Amigos', s.friends],
    ['Poderes', pw.length ? pw.map(([k, n]) => pe(k) + ' ' + n).join('  ') : 'Nenhum'], ['Última vez', fmtDate(s.last_seen)], ['Conta criada', fmtDate(s.created)],
  ];
  return [
    h('p', { class: 'who' }, h('span', { translate: 'no' }, player.username), h('small', null, ' UID ' + s.uid)),
    h('div', { class: 'admlinha' }, h('span', null, 'Moedas'), saldo, amt,
      ...[100, 1000].map(n => h('button', { class: 'btn gray', type: 'button', onclick: () => { amt.value = n; } }, String(n))),
      h('button', { class: 'btn green', type: 'button', onclick: () => dar(1) }, 'Dar'), h('button', { class: 'btn red', type: 'button', onclick: () => dar(-1) }, 'Tirar'), mod),
    h('div', { class: 'astats compacta' }, itens.map(([k, v]) => h('div', { class: 'ast' }, h('span', { class: 'sl' }, k), h('b', null, String(v))))),
    h('p', { class: 'anote' }, 'Partidas, mortes, tempo, comidas e pontos contam a partir de 22/12/2026.'),
  ];
}

// medidas do servidor e teste de carga (uma sala só de bots, que se desliga sozinha)
let volta = 0;
function renderServidor(body, tabs) {
  const n = ++volta, grid = h('div', { class: 'astats compacta' }), salas = h('p', { class: 'anote' }), estado = h('p', { class: 'who' }), msg = h('p', { class: 'err', role: 'alert' });
  const ver = h('button', { class: 'btn sm hidden', type: 'button', onclick: () => { closeModal(); joinRoom('CARGA'); } }, 'Ver a sala');
  const num = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '500', value: '100', 'aria-label': 'Bots do teste de carga' });
  const nivel = h('select', { class: 'sel', id: 'admnivel', onchange: async () => { nivel.blur(); const t = nivel.selectedOptions[0].text; await pedir('/api/admin/nivel', 'POST', { nivel: nivel.value }); if (!msg.textContent) toast('Nível dos bots: ' + t); } },
    [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']].map(([v, t]) => h('option', { value: v }, t)));
  const aberto = () => n === volta && grid.isConnected && A.modal === 'admin';
  const mostrar = d => {
    const ms = v => String(v).replace('.', ',') + ' ms';
    const itens = [
      ['Passo (metade)', ms(d.passoP50)], ['Passo (99%)', ms(d.passoP99) + ' de ' + d.orcamentoMs], ['Envio (99%)', ms(d.envioP99)],
      ['Processador', d.cpu + '%'], ['Memória', d.memoriaMB + ' MB'], ['Ligações', d.ligacoes], ['Salas', d.totalSalas], ['Ligado há', fmtDur(d.ligadoHa)],
      ['Anti-batota', d.antiBatota.ignoradas + ' ignoradas, ' + d.antiBatota.cortadas + ' cortes'],
    ];
    grid.textContent = ''; grid.append(...itens.map(([k, v]) => h('div', { class: 'ast' }, h('span', { class: 'sl' }, k), h('b', null, String(v)))));
    salas.textContent = d.salas.map(s => nomeDaSala(s.codigo) + ': ' + s.jogadores + ' jog. e ' + s.bots + ' bots' + (s.ativa ? '' : ' (em pausa)')).join(' · ');
    estado.textContent = d.carga.bots ? 'A testar com ' + d.carga.bots + ' bots; desliga-se em ' + fmtT(d.carga.restam) + '.' : 'Teste desligado.';
    ver.classList.toggle('hidden', !d.carga.bots); if (document.activeElement !== nivel) nivel.value = d.nivelBots;
  };
  const pedir = async (path, method, data) => {
    const r = await api(path, method, data); if (!aberto()) return;
    if (r.ok) { if (method) msg.textContent = ''; return mostrar(r.d); } // a atualização periódica não apaga o erro de um pedido
    if (r.status === 401) return logout(true); msg.textContent = r.d.error || 'Erro.';
  };
  const carga = bots => pedir('/api/admin/carga', 'POST', { bots });
  body.append(h('div', { class: 'shead' }, h('h2', { id: 'mtitle' }, 'Administrador'), tabs), h('label', { class: 'row' }, 'Nível dos bots nas salas abertas', nivel), grid, salas,
    h('h3', { class: 'shsec' }, 'Teste de carga'),
    h('div', { class: 'adm' }, h('div', { class: 'addrow' }, num, h('button', { class: 'btn green', onclick: () => carga(Math.round(+num.value)) }, 'Ligar'), h('button', { class: 'btn red', onclick: () => carga(0) }, 'Desligar')), estado, ver),
    msg, h('p', { class: 'anote' }, 'Corre neste mesmo servidor: enquanto durar, o jogo pode ficar mais lento para todos. Desliga-se sozinho ao fim de 5 minutos.'));
  const ciclo = async () => { if (!aberto()) return; await pedir('/api/admin/servidor'); if (aberto()) setTimeout(ciclo, 2000); };
  pedir('/api/admin/servidor').then(() => { if (aberto()) setTimeout(ciclo, 2000); });
}

export function iniciarAdmin() { registarJanela('admin', renderAdmin); }
