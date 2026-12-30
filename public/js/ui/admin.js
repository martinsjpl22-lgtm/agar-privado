// Painel de administrador (só aparece para contas de administrador; o servidor volta a confirmar).
import { $, fmtT, fmtDur, fmtDate, nomeDaSala } from '../util.js';
import { A } from '../estado.js';
import { api } from '../api.js';
import { renderProfile, logout } from './conta.js';
import { h, toast } from './dom.js';
import { registarJanela, closeModal } from './janelas.js';
import { joinRoom } from '../jogar.js';

async function renderAdmin(tab) {
  tab = tab || A.admTab || 'coins'; A.admTab = tab;
  const body = $('mbody'); body.textContent = '';
  const sel = h('select', { class: 'admsel', 'aria-label': 'Jogador' }, h('option', { value: '' }, 'A carregar jogadores…'));
  const tabs = h('div', { class: 'tabs' }, ...[['coins', 'Moedas'], ['stats', 'Estatísticas'], ['server', 'Servidor']].map(([k, t]) => h('button', { class: 'tab' + (k === tab ? ' on' : ''), onclick: () => renderAdmin(k) }, t)));
  if (tab === 'server') return renderServidor(body, tabs);
  const pane = h('div', { class: 'adm' }), msg = h('p', { class: 'err', role: 'alert' });
  body.append(h('h2', { id: 'mtitle' }, 'Administrador'), tabs, h('div', { class: 'addrow' }, sel), pane, msg);
  const r = await api('/api/admin/users'); if (A.modal !== 'admin') return;
  if (!r.ok) { if (r.status === 401) return logout(true); msg.textContent = r.d.error || 'Erro.'; return; }
  sel.textContent = ''; sel.append(h('option', { value: '' }, 'Escolhe um jogador (' + r.d.users.length + ')'), ...r.d.users.map(n => h('option', { value: n }, n)));
  if (A.admSel && r.d.users.includes(A.admSel)) sel.value = A.admSel;
  const call = async (path, data) => {
    msg.textContent = ''; if (!sel.value) { msg.textContent = 'Escolhe um jogador.'; return null; }
    const x = await api(path, 'POST', { username: sel.value, ...data }); if (x.ok) return x.d;
    if (x.status === 401) logout(true); else msg.textContent = x.d.error || 'Erro.'; return null;
  };
  if (tab === 'coins') {
    const amt = h('input', { type: 'number', inputmode: 'numeric', placeholder: 'Moedas', 'aria-label': 'Quantidade de moedas' }), who = h('p', { class: 'who' });
    const show = p => { who.textContent = p.username + ': ' + p.coins + ' moedas'; if (A.user && p.username === A.user.username) { A.user.coins = p.coins; renderProfile(); } };
    const look = async () => { who.textContent = ''; const d = sel.value && await call('/api/admin/lookup', {}); if (d) show(d.player); };
    const give = async sign => { const n = Math.round(Math.abs(+amt.value)); if (!n) { msg.textContent = 'Escreve quantas moedas.'; return; }
      const d = await call('/api/admin/coins', { amount: sign * n }); if (d) { show(d.player); toast((sign > 0 ? 'Dadas ' : 'Tiradas ') + n + ' moedas a ' + d.player.username + '.'); } };
    sel.onchange = () => { A.admSel = sel.value; look(); };
    pane.append(h('div', { class: 'addrow' }, amt, ...[100, 1000, 10000].map(n => h('button', { class: 'btn gray q', onclick: () => { amt.value = n; } }, String(n)))),
      h('div', { class: 'quick' }, h('button', { class: 'btn green', onclick: () => give(1) }, 'Dar'), h('button', { class: 'btn red', onclick: () => give(-1) }, 'Tirar')), who);
    look();
  } else {
    const grid = h('div', { class: 'astats' });
    const load = async () => {
      grid.textContent = ''; if (!sel.value) return;
      const d = await call('/api/admin/stats', {}); if (!d || A.modal !== 'admin') return; const s = d.stats;
      const pw = Object.entries(s.powers || {}).filter(([, n]) => n > 0), pe = id => ((A.powers || []).find(p => p.id === id) || {}).emoji || id;
      const items = [
        ['Estado', s.online ? (s.room ? 'Online · sala ' + nomeDaSala(s.room) : 'Online · no menu') : 'Offline'],
        ['UID', s.uid], ['Bots', s.bots.ativa ? (s.bots.restante === null ? 'Key sem limite' : 'Key: ' + fmtDur(s.bots.restante)) : 'Sem key válida'], ['Moedas', d.player.coins], ['Partidas', s.games], ['Mortes', s.deaths],
        ['Tempo a jogar', fmtDur(s.play_secs)], ['Pessoas comidas', s.eaten],
        ['Melhor pontuação', s.best], ['Média de pontos', s.games ? Math.round(s.total_pts / s.games) : 0],
        ['Skins', s.skins], ['Amigos', s.friends],
        ['Poderes', pw.length ? pw.map(([k, n]) => pe(k) + ' ' + n).join('  ') : 'Nenhum'],
        ['Última vez', fmtDate(s.last_seen)], ['Conta criada', fmtDate(s.created)],
      ];
      grid.append(...items.map(([k, v]) => h('div', { class: 'ast' }, h('span', { class: 'sl' }, k), h('b', null, String(v)))));
    };
    sel.onchange = () => { A.admSel = sel.value; load(); };
    pane.append(grid, h('p', { class: 'anote' }, 'Partidas, mortes, tempo, comidas e pontos contam a partir de 22/12/2026.'));
    if (!A.powers) api('/api/skins').then(x => { if (x.ok) { A.skins = x.d.skins; A.powers = x.d.powers; } load(); }); else load();
  }
}

// medidas do servidor e teste de carga (uma sala só de bots, que se desliga sozinha)
let volta = 0;
function renderServidor(body, tabs) {
  const n = ++volta, grid = h('div', { class: 'astats compacta' }), salas = h('p', { class: 'anote' }), estado = h('p', { class: 'who' }), msg = h('p', { class: 'err', role: 'alert' });
  const ver = h('button', { class: 'btn sm hidden', type: 'button', onclick: () => { closeModal(); joinRoom(false, 'CARGA'); } }, 'Ver a sala');
  const num = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '500', value: '100', 'aria-label': 'Bots do teste de carga' });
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
    ver.classList.toggle('hidden', !d.carga.bots);
  };
  const pedir = async (path, method, data) => {
    const r = await api(path, method, data); if (!aberto()) return;
    if (r.ok) { if (method) msg.textContent = ''; return mostrar(r.d); } // a atualização periódica não apaga o erro de um pedido
    if (r.status === 401) return logout(true); msg.textContent = r.d.error || 'Erro.';
  };
  const carga = bots => pedir('/api/admin/carga', 'POST', { bots });
  body.append(h('h2', { id: 'mtitle' }, 'Administrador'), tabs, grid, salas,
    h('h3', { class: 'shsec' }, 'Teste de carga'),
    h('div', { class: 'adm' }, h('div', { class: 'addrow' }, num, h('button', { class: 'btn green', onclick: () => carga(Math.round(+num.value)) }, 'Ligar'), h('button', { class: 'btn red', onclick: () => carga(0) }, 'Desligar')), estado, ver),
    msg, h('p', { class: 'anote' }, 'Corre neste mesmo servidor: enquanto durar, o jogo pode ficar mais lento para todos. Desliga-se sozinho ao fim de 5 minutos.'));
  const ciclo = async () => { if (!aberto()) return; await pedir('/api/admin/servidor'); if (aberto()) setTimeout(ciclo, 2000); };
  pedir('/api/admin/servidor').then(() => { if (aberto()) setTimeout(ciclo, 2000); });
}

export function iniciarAdmin() { registarJanela('admin', renderAdmin); }
