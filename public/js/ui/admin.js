// Painel de administrador (só aparece para contas de administrador; o servidor volta a confirmar).
import { $, fmtDur, fmtDate } from '../util.js';
import { A } from '../estado.js';
import { api } from '../api.js';
import { renderProfile, logout } from './conta.js';
import { h, toast } from './dom.js';
import { registarJanela } from './janelas.js';

async function renderAdmin(tab) {
  tab = tab || A.admTab || 'coins'; A.admTab = tab;
  const body = $('mbody'); body.textContent = '';
  const sel = h('select', { class: 'admsel', 'aria-label': 'Jogador' }, h('option', { value: '' }, 'A carregar jogadores…'));
  const tabs = h('div', { class: 'tabs' }, ...[['coins', 'Moedas'], ['stats', 'Estatísticas']].map(([k, t]) => h('button', { class: 'tab' + (k === tab ? ' on' : ''), onclick: () => renderAdmin(k) }, t)));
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
        ['Estado', s.online ? (s.room ? 'Online · sala ' + (s.room === 'GERAL' ? 'Geral' : s.room) : 'Online · no menu') : 'Offline'],
        ['Moedas', d.player.coins], ['Partidas', s.games], ['Mortes', s.deaths],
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

export function iniciarAdmin() { registarJanela('admin', renderAdmin); }
