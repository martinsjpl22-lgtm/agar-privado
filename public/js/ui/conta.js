// Conta: perfil no menu, recompensa diária, opções, entrar e criar conta.
import { $, store, fmtN, isTouch } from '../util.js';
import { S, A, convite, opcoes } from '../estado.js';
import { api } from '../api.js';
import { enviar, regiao } from '../rede.js';
import { SFX } from '../som.js';
import { paintSkin } from '../desenho/criaturas.js';
import { updateFriendsHud } from '../hud.js';
import { h, icon, toast, showMsg } from './dom.js';
import { registarJanela, openModal, closeModal } from './janelas.js';
import { renderPowerBar } from './poderes.js';
import { renderMinions } from './servos.js';
import { refreshFriends, renderBadge } from './amigos.js';
import { nick } from '../jogar.js';
import { crachaMissoes } from './perfil.js';

export function renderProfile() { paintSkin($('avc'), A.user && A.user.skin); $('coins').textContent = fmtN(A.user ? A.user.coins : 0); for (const b of document.querySelectorAll('[data-plus]')) b.classList.toggle('hidden', !!A.user); $('bAdmin').classList.toggle('hidden', !(A.user && A.user.admin)); renderMinions(); crachaMissoes(); }
// ---------- recompensa diária ----------
let dailyT = 0, dailyShown = false;
function syncDaily() {
  const d = A.user && A.user.daily; $('dbadge').classList.toggle('hidden', !(d && d.ready)); clearTimeout(dailyT);
  if (d && !d.ready) dailyT = setTimeout(loadMe, (d.wait + 5) * 1000); // à meia-noite volta a haver prémio
}
// abre sozinha uma vez por visita, só no menu e se houver prémio
function offerDaily() { if (dailyShown || convite.sala || S.inRoom || A.modal || !A.user || !A.user.daily.ready) return; dailyShown = true; openModal('daily'); }
function renderDaily() {
  const body = $('mbody'), d = A.user.daily, msg = h('p', { class: 'phint' }); body.textContent = '';
  msg.textContent = d.ready ? 'Entra todos os dias para receberes mais. Se falhares um dia, recomeça no dia 1.' : 'Volta amanhã para receberes ' + d.amounts[d.done % 7] + ' moedas.';
  const claim = async e => {
    const b = e.currentTarget; b.disabled = true; const r = await api('/api/daily', 'POST', {});
    if (r.status === 401) return logout(true);
    if (r.ok) { SFX.play('coin'); setUser(r.d.user); toast('+' + r.d.amount + ' moedas'); } else { toast(r.d.error || 'Erro.'); await loadMe(); }
    if (A.modal === 'daily') renderDaily();
  };
  body.append(h('h2', { id: 'mtitle' }, 'Recompensa diária'), msg,
    h('ol', { class: 'days' }, d.amounts.map((n, i) => h('li', { class: i < d.done ? 'done' : d.ready && i === d.done ? 'now' : '' }, h('span', null, 'Dia ' + (i + 1)), i < d.done ? h('i', { 'aria-label': 'recebido' }, '✓') : icon('coin'), h('b', null, String(n))))),
    d.ready ? h('button', { class: 'btn green full', onclick: claim }, 'Receber ' + d.amounts[d.done] + ' moedas') : h('button', { class: 'btn full', onclick: closeModal }, 'Fechar'));
}
export function setUser(u) { A.user = u; syncDaily(); renderProfile(); if (A.modal === 'settings') { $('mbody').textContent = ''; renderSettings(); } renderPowerBar(); if (S.inRoom) updateFriendsHud(); }
export async function loadMe() {
  if (!A.token) { renderProfile(); return; }
  const r = await api('/api/me');
  if (r.ok) { setUser(r.d.user); refreshFriends(); if (!$('nick').value) $('nick').value = r.d.user.username; offerDaily(); }
  else if (r.status === 401) logout(true); else renderProfile();
}
function onAuthed(d) {
  A.token = d.token; store.set('agar_token', d.token); setUser(d.user); enviar('autenticar', { token: d.token });
  if (!$('nick').value) $('nick').value = d.user.username; refreshFriends(); closeModal(); toast('Bem-vindo, ' + d.user.username + '!'); offerDaily();
}
export function logout(silent) {
  A.token = ''; store.set('agar_token', ''); A.fr = null; setUser(null); enviar('terminarSessao'); renderBadge(); updateFriendsHud();
  if (!silent) toast('Sessão terminada.'); else showMsg('A tua sessão expirou. Entra outra vez.');
  if (A.modal) openModal('auth');
}

// ---------- entrar com Google ----------
let temGoogle = null; // o botão só aparece se o servidor o tiver configurado
const perguntarGoogle = () => temGoogle || (temGoogle = api('/api/google').then(r => r.ok && r.d.ativo === true));
const b64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function entrarComGoogle() {
  const v = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const desafio = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  store.set('agar_gv', v); location.href = '/api/google/inicio?desafio=' + desafio;
}
const ERROS_GOOGLE = { cancelado: 'Entrada com o Google cancelada.', expirou: 'Demorou demasiado. Tenta outra vez.', recusado: 'A Google não confirmou a conta. Tenta outra vez.', falhou: 'Não foi possível entrar com o Google. Tenta outra vez.' };
// regresso da Google: o endereço traz #google=código (ou #google-erro=motivo). Devolve true se entrou.
export async function voltaDoGoogle() {
  const m = /^#google(-erro)?=([A-Za-z0-9_-]+)$/.exec(location.hash); if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  const verificador = store.get('agar_gv'); store.set('agar_gv', '');
  if (m[1]) { showMsg(ERROS_GOOGLE[m[2]] || ERROS_GOOGLE.falhou); return false; }
  const r = await api('/api/google/trocar', 'POST', { codigo: m[2], verificador });
  if (!r.ok) { showMsg(r.d.error || ERROS_GOOGLE.falhou); return false; }
  showMsg(''); onAuthed(r.d); return true;
}

// ---------- opções e sessão ----------
function renderSettings() {
  const body = $('mbody'), c = h('input', { type: 'checkbox', id: 'showmass' }), u = A.user;
  c.checked = opcoes.mostrarPontos; c.onchange = () => { opcoes.mostrarPontos = c.checked; store.set('agar_mass', c.checked ? '1' : ''); };
  // dois volumes; se o som foi desligado no jogo aparecem a 0, e mexer num volta a ligar
  const sl = (k, t) => h('input', { type: 'range', min: 0, max: 100, step: 5, value: SFX.st.mute ? 0 : SFX.st[k], 'aria-label': t }), vr = sl('vol', 'Sons de ação'), br = sl('bg', 'Som de fundo');
  const move = (k, r, k2) => () => { if (SFX.st.mute && +r.value > 0) SFX.set(k2, 0); SFX.set(k, r.value); };
  vr.oninput = move('vol', vr, 'bg'); vr.onchange = () => SFX.play('eat', 0.3);
  br.oninput = () => { move('bg', br, 'vol')(); SFX.demo(true); };
  const av = h('canvas', { width: 88, height: 88 }); paintSkin(av, u && u.skin);
  const acc = u
    ? h('div', { class: 'accbox' }, av, h('div', { class: 'accinfo' }, h('b', null, u.username), h('small', null, u.email)), h('button', { class: 'btn red sm', onclick: () => logout() }, 'Terminar sessão'))
    : h('div', { class: 'accbox guest' }, h('p', null, 'Entra para guardares skins, poderes e amigos.'), h('div', { class: 'addrow' }, h('button', { class: 'btn green', onclick: () => openModal('auth', 'login') }, 'Entrar'), h('button', { class: 'btn blue', onclick: () => openModal('auth', 'register') }, 'Criar conta')));
  let nameBox = null;
  if (u) {
    const inp = h('input', { type: 'text', value: u.username, maxlength: 15, autocomplete: 'off', 'aria-label': 'Nome de utilizador' }), msg = h('p', { class: 'err', role: 'alert' });
    nameBox = h('form', { class: 'namebox', novalidate: true, onsubmit: async e => {
      e.preventDefault(); msg.className = 'err'; msg.textContent = ''; const v = inp.value.trim(); if (v === u.username) return;
      const r = await api('/api/username', 'POST', { username: v });
      if (r.ok) { const old = u.username; setUser(r.d.user); if ($('nick').value === old) { $('nick').value = r.d.user.username; nick(); } toast('Nome alterado para ' + r.d.user.username); refreshFriends(); }
      else if (r.status === 401) logout(true); else msg.textContent = r.d.error || 'Erro.';
    } }, h('label', { class: 'field' }, h('span', null, 'Mudar de nome'), h('div', { class: 'addrow' }, inp, h('button', { class: 'btn green', type: 'submit' }, 'Guardar'))), msg);
  }
  const inRoomHost = S.inRoom && !S.def && S.host === S.me;
  const lvlSel = h('select', { class: 'sel' }, [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']].map(([v, t]) => h('option', { value: v, selected: v === (inRoomHost ? S.level : (store.get('agar_lvl') || 'normal')) }, t)));
  lvlSel.onchange = () => { store.set('agar_lvl', lvlSel.value); if (inRoomHost) enviar('configurarSala', { nivel: lvlSel.value }); toast('Nível dos bots: ' + lvlSel.options[lvlSel.selectedIndex].text); };
  // região: só se escolhe quando o servidor anuncia mais do que uma
  const regSel = h('select', { class: 'sel', disabled: true, 'aria-label': 'Região' }, h('option', null, 'Europa'));
  carregarRegioes().then(l => {
    regSel.textContent = ''; regSel.append(...l.map(r => h('option', { value: r.url, selected: r.url === regiao() }, r.nome))); regSel.disabled = l.length < 2;
  });
  regSel.onchange = () => { store.set('agar_regiao', regSel.value); location.reload(); };
  const lvlBox = h('div', null, h('label', { class: 'row' }, 'Região', regSel), h('label', { class: 'row' }, 'Nível dos bots', lvlSel), h('p', { class: 'phint' }, inRoomHost ? 'Muda já nesta sala.' : S.inRoom && !S.def ? 'Só o anfitrião da sala pode mudar. Fica guardado para as salas que criares.' : 'Vale para as salas que criares. A Sala Geral é sempre Normal.'));
  body.append(h('h2', { id: 'mtitle' }, 'Opções'), h('h3', { class: 'shsec' }, 'Conta'), acc, ...(nameBox ? [nameBox] : []), h('h3', { class: 'shsec' }, 'Jogo'), lvlBox, h('label', { class: 'chk' }, c, 'Mostrar os pontos dos outros jogadores'),
    h('h3', { class: 'shsec' }, 'Som'), h('label', { class: 'row vol' }, h('span', null, 'Sons de ação'), vr), h('label', { class: 'row vol' }, h('span', null, 'Som de fundo'), br),
    isTouch ? '' : h('p', null, 'Controlos: rato para mover · Espaço para dividir · W para soltar bolha · 1-5 para usar poderes · Esc para o menu.'));
}
function renderAuth(mode = 'login') {
  const body = $('mbody'), reg = mode === 'register', err = h('p', { class: 'err', role: 'alert' });
  const inp = (label, type, name, extra) => h('label', { class: 'field' }, h('span', null, label), h('input', { type, name, required: true, autocomplete: type === 'password' ? (reg ? 'new-password' : 'current-password') : (name === 'email' ? 'email' : 'username'), ...extra }));
  const form = h('form', { novalidate: true, onsubmit: async e => {
    e.preventDefault(); err.textContent = ''; const v = n => form.elements[n].value.trim(); const sub = form.querySelector('button[type=submit]'); sub.disabled = true;
    const r = reg ? await api('/api/register', 'POST', { email: v('email'), username: v('username'), password: form.elements.password.value })
                  : await api('/api/login', 'POST', { login: v('login'), password: form.elements.password.value });
    sub.disabled = false; if (r.ok) onAuthed(r.d); else err.textContent = r.d.error || 'Algo correu mal.';
  } },
    reg ? inp('Email', 'email', 'email') : inp('Email ou nome de utilizador', 'text', 'login'),
    reg ? inp('Nome de utilizador (3 a 15 letras, números ou _)', 'text', 'username', { maxlength: 15 }) : null,
    inp(reg ? 'Senha (mínimo 8 caracteres)' : 'Senha', 'password', 'password', { maxlength: 128 }), err,
    h('button', { class: 'btn green full', type: 'submit' }, reg ? 'Criar conta' : 'Entrar'));
  const google = h('div', { class: 'gbox hidden' }, h('button', { class: 'btn full gbtn', type: 'button', onclick: entrarComGoogle }, 'Entrar com Google'), h('p', { class: 'ou' }, 'ou'));
  perguntarGoogle().then(sim => google.classList.toggle('hidden', !sim));
  body.append(h('h2', { id: 'mtitle' }, reg ? 'Criar conta' : 'Entrar'),
    h('div', { class: 'tabs' }, h('button', { class: 'tab' + (reg ? '' : ' on'), type: 'button', onclick: () => { body.textContent = ''; renderAuth('login'); } }, 'Entrar'), h('button', { class: 'tab' + (reg ? ' on' : ''), type: 'button', onclick: () => { body.textContent = ''; renderAuth('register'); } }, 'Criar conta')),
    google, form, h('p', null, 'Com conta guardas as tuas skins, adicionas amigos e vês quem está online.'));
}

let regioes = null;
async function carregarRegioes() {
  if (!regioes) { const r = await api('/api/regioes'); if (r.ok) regioes = r.d.regioes; }
  return regioes || [{ nome: 'Europa', url: '' }];
}
export function iniciarConta() {
  // uma região guardada que deixou de existir impediria de ligar
  if (regiao()) carregarRegioes().then(l => { if (regioes && !l.some(r => r.url === regiao())) { store.set('agar_regiao', ''); location.reload(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && A.user && !A.user.daily.ready) loadMe(); });
  $('bDaily').onclick = () => openModal(A.user ? 'daily' : 'auth');
  addEventListener('hashchange', voltaDoGoogle); // na app iOS o código chega sem recarregar a página
  registarJanela('daily', renderDaily); registarJanela('settings', renderSettings); registarJanela('auth', renderAuth);
}
