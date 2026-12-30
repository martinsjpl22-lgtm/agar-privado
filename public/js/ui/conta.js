// Conta: perfil no menu, recompensa diária, opções, entrar e criar conta.
import { $, store, fmtN, isTouch } from '../util.js';
import { S, A, opcoes, mudarOpcao } from '../estado.js';
import { lingua, mudarLingua } from '../traducao.js';
import { api } from '../api.js';
import { enviar, regiao, loadEndpoints, setEndPoint, esquecerRegiaoSeSaiu } from '../rede.js';
import { SFX } from '../som.js';
import { paintSkin } from '../desenho/criaturas.js';
import { updateFriendsHud } from '../hud.js';
import { h, toast, showMsg } from './dom.js';
import { registarJanela, openModal, closeModal } from './janelas.js';
import { renderPowerBar } from './poderes.js';
import { renderMinions, receberKey } from './servos.js';
import { refreshFriends, renderBadge } from './amigos.js';
import { nick } from '../jogar.js';
import { crachaMissoes } from './perfil.js';

export const copiarUid = () => (navigator.clipboard ? navigator.clipboard.writeText(A.user.uid) : Promise.reject()).then(() => toast('UID copiado.'), () => prompt('O teu UID:', A.user.uid));
export function renderProfile() { $('bUid').classList.toggle('hidden', !A.user); $('uid').textContent = A.user ? A.user.uid : ''; paintSkin($('avc'), A.user && A.user.skin); $('coins').textContent = fmtN(A.user ? A.user.coins : 0); for (const b of document.querySelectorAll('[data-plus]')) b.classList.toggle('hidden', !!A.user); $('bAdmin').classList.toggle('hidden', !(A.user && A.user.admin)); renderMinions(); crachaMissoes(); }
// ---------- presente diário: está dentro das moedas e muda de cor todos os dias ----------
const CORES_DIA = ['#e5484d', '#f2711c', '#12a150', '#0e9aa7', '#2f6fed', '#8b5cf6', '#e0457b'];
const diaLisboa = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(Date.now()).map(x => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day) / 864e5; };
let dailyT = 0;
function syncDaily() {
  const d = A.user && A.user.daily, ha = !!(d && d.ready), b = $('bDaily'); clearTimeout(dailyT);
  b.classList.toggle('hidden', !ha); $('saldo').classList.toggle('pronto', ha);
  if (d && !d.ready) dailyT = setTimeout(loadMe, (d.wait + 5) * 1000); // à meia-noite volta a haver presente
  if (!ha) return;
  b.style.background = CORES_DIA[diaLisboa() % CORES_DIA.length];
  $('dqtd').textContent = '+' + d.amounts[d.done]; b.setAttribute('aria-label', 'Receber o presente de hoje: ' + d.amounts[d.done] + ' moedas');
}
async function receberPresente() {
  const b = $('bDaily'); if (b.disabled || !A.user || !A.user.daily.ready) return;
  b.disabled = true; const r = await api('/api/daily', 'POST', {}); b.disabled = false;
  if (r.status === 401) return logout(true);
  if (!r.ok) { toast(r.d.error || 'Erro.'); return loadMe(); }
  SFX.play('coin'); setUser(r.d.user);
  const d = r.d.user.daily; toast('+' + r.d.amount + ' moedas. Amanhã há mais ' + d.amounts[d.done % 7] + '.');
}
export function setUser(u) { receberKey(u); A.user = u; syncDaily(); renderProfile(); if (A.modal === 'settings') { $('mbody').textContent = ''; renderSettings(); } renderPowerBar(); if (S.inRoom) updateFriendsHud(); }
export async function loadMe() {
  if (!A.token) { renderProfile(); return; }
  const r = await api('/api/me');
  if (r.ok) { setUser(r.d.user); refreshFriends(); if (!$('nick').value) $('nick').value = r.d.user.username; }
  else if (r.status === 401) logout(true); else renderProfile();
}
function onAuthed(d) {
  A.token = d.token; store.set('agar_token', d.token); setUser(d.user); enviar('autenticar', { token: d.token });
  if (!$('nick').value) $('nick').value = d.user.username; refreshFriends(); closeModal(); toast('Bem-vindo, ' + d.user.username + '!');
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
  const body = $('mbody'), u = A.user;
  const caixa = (k, t) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: opcoes[k], onchange: e => mudarOpcao(k, e.target.checked) }), t);
  const escolha = (t, opcoesDela, atual, aoMudar) => { const s = h('select', { class: 'sel' }, opcoesDela.map(([v, n]) => h('option', { value: v, selected: v === atual }, n))); s.onchange = () => aoMudar(s.value); return h('label', { class: 'row' }, t, s); };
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
  loadEndpoints().then(l => {
    regSel.textContent = ''; regSel.append(...l.map(r => h('option', { value: r.url, selected: r.url === regiao() }, r.nome))); regSel.disabled = l.length < 2;
  });
  regSel.onchange = () => { if (setEndPoint(regSel.value)) location.reload(); };
  const lvlBox = h('div', null, h('label', { class: 'row' }, 'Região', regSel), h('label', { class: 'row' }, 'Nível dos bots', lvlSel), h('p', { class: 'phint' }, inRoomHost ? 'Muda já nesta sala.' : S.inRoom && !S.def ? 'Só o anfitrião da sala pode mudar. Fica guardado para quando fores tu a começar.' : 'Vale para a sala do grupo, quando és tu a começar. A Sala Geral é sempre Normal.'));
  body.append(h('h2', { id: 'mtitle' }, 'Opções'), h('h3', { class: 'shsec' }, 'Conta'), acc, ...(nameBox ? [nameBox] : []), h('h3', { class: 'shsec' }, 'Jogo'), lvlBox, escolha('Idioma', [['pt', 'Português'], ['en', 'English']], lingua, v => { mudarLingua(v); location.reload(); }),
    isTouch ? h('div', null, escolha('Posição dos botões', [['esquerda', 'Esquerda'], ['cantos', 'Cantos'], ['direita', 'Direita']], opcoes.botoes, v => mudarOpcao('botoes', v)), caixa('pararAoSoltar', 'Parar ao soltar o dedo')) : '',
    h('h3', { class: 'shsec' }, 'Ecrã'), h('div', { class: 'opgrid' }, caixa('mostrarNomes', 'Mostrar nomes'), caixa('mostrarSkins', 'Mostrar skins'), caixa('mostrarNivel', 'Mostrar nível'), caixa('mostrarPontos', 'Mostrar os pontos dos outros'), caixa('fundoEscuro', 'Fundo escuro')),
    h('h3', { class: 'shsec' }, 'Som'), h('label', { class: 'row vol' }, h('span', null, 'Sons de ação'), vr), h('label', { class: 'row vol' }, h('span', null, 'Som de fundo'), br),
    isTouch ? '' : h('p', null, 'Controlos: rato para mover · Espaço para dividir · W para soltar bolha · 1-5 para usar poderes · Esc para o menu.'));
  if (u) body.append(privacidade(u));
}
// estado online e eliminar a conta
function privacidade(u) {
  const online = h('input', { type: 'checkbox', checked: u.mostrarOnline, onchange: async () => {
    const r = await api('/api/privacidade', 'POST', { mostrarOnline: online.checked }); if (r.ok) { u.mostrarOnline = online.checked; return; }
    if (r.status === 401) return logout(true); online.checked = !online.checked; toast(r.d.error || 'Erro.');
  } });
  const nome = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', required: true }), senha = h('input', { type: 'password', autocomplete: 'current-password', maxlength: 128 }), msg = h('p', { class: 'err', role: 'alert' });
  const form = h('form', { class: 'hidden', novalidate: true, onsubmit: async e => {
    e.preventDefault(); msg.textContent = ''; const r = await api('/api/conta/eliminar', 'POST', { username: nome.value.trim(), password: senha.value });
    if (r.ok) { logout(); closeModal(); return showMsg('A tua conta foi eliminada.'); }
    if (r.status === 401) return logout(true); msg.textContent = r.d.error || 'Erro.';
  } }, h('p', null, 'Apaga para sempre a conta, as moedas, as skins, os poderes e os amigos. Não há volta.'),
    h('label', { class: 'field' }, h('span', null, 'Escreve o teu nome de utilizador para confirmar'), nome), u.temSenha ? h('label', { class: 'field' }, h('span', null, 'Senha'), senha) : null, msg,
    h('button', { class: 'btn red full', type: 'submit' }, 'Eliminar para sempre'));
  return h('div', null, h('h3', { class: 'shsec' }, 'Privacidade'), h('label', { class: 'chk' }, online, 'Mostrar aos amigos quando estou online'),
    h('button', { class: 'btn sm red', id: 'opeliminar', type: 'button', onclick: e => { e.target.classList.add('hidden'); form.classList.remove('hidden'); form.scrollIntoView({ block: 'nearest' }); } }, 'Eliminar conta'), form);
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

export function iniciarConta() {
  // uma região guardada que deixou de existir impediria de ligar
  if (regiao()) loadEndpoints().then(() => { if (esquecerRegiaoSeSaiu()) location.reload(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && A.user && !A.user.daily.ready) loadMe(); });
  $('bUid').onclick = copiarUid;
  $('saldo').onclick = e => { if (!e.target.closest('.plus')) receberPresente(); };
  addEventListener('hashchange', voltaDoGoogle); // na app iOS o código chega sem recarregar a página
  registarJanela('settings', renderSettings); registarJanela('auth', renderAuth);
}
