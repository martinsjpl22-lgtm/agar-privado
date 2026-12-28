// Menu principal, menu de pausa e de fim de partida.
import { $, store, fmtN, fmtT, isTouch } from '../util.js';
import { S, A, convite, G } from '../estado.js';
import { enviar } from '../rede.js';
import { SFX } from '../som.js';
import { joinRoom, leaveRoom, nick } from '../jogar.js';
import { setLb } from '../hud.js';
import { h, showMsg, menuOpen } from './dom.js';
import { openModal, closeModal } from './janelas.js';
import { pbarShow } from './poderes.js';
import { mnShow } from './servos.js';
import { novaVida } from './rever.js';

export function lockLandscape() { try { if (isTouch && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }
export function showStats(m) {
  const el = $('stats'); el.textContent = ''; el.classList.toggle('hidden', !m);
  if (m) el.append(h('div', { class: 'st' }, h('b', null, fmtT(m.secs || 0)), h('span', { class: 'sl' }, 'Tempo')), h('div', { class: 'st' }, h('b', null, String(m.eaten || 0)), h('span', { class: 'sl' }, 'Comidos')), h('div', { class: 'st' }, h('b', null, fmtN(m.peak || 0)), h('span', { class: 'sl' }, 'Pontos')),
    m.lugar ? h('div', { class: 'st' }, h('b', null, m.lugar + 'º'), h('span', { class: 'sl' }, 'Melhor lugar')) : '',
    // com conta, o ganho só aparece depois de gravado no servidor
    m.coins === undefined ? '' : h('div', { class: 'st won' }, h('b', A.user ? { id: 'wonN' } : null, A.user && m.coins ? '…' : fmtN(m.coins || 0)), h('span', { class: 'sl' }, A.user ? 'Moedas' : 'Moedas (com conta)')));
}
function sndLabel() { $('snd').textContent = SFX.silent() ? 'Ligar o som' : 'Desligar o som'; }
export function showMenu(msg) {
  sndLabel(); $('snd').classList.toggle('hidden', !(S.inRoom && S.alive)); $('pgrupo').classList.toggle('hidden', !(S.inRoom && S.alive && G.codigo)); if (!S.inRoom) SFX.game(false);
  setLb(false); closeModal(); showMsg(msg); if (!msg || msg.indexOf('comido') < 0) showStats(null);
  $('menu').classList.remove('hidden');
  $('play').textContent = S.inRoom ? (S.alive ? 'Continuar' : 'Jogar de novo') : (convite.sala ? 'Entrar na sala ' + convite.sala : 'Jogar');
  $('extra').classList.toggle('hidden', S.inRoom); $('rapida').classList.toggle('hidden', S.inRoom || !!convite.sala); $('menu').classList.toggle('pausemode', S.inRoom && S.alive); $('menu').classList.toggle('deadmode', S.inRoom && !S.alive); pauseWatch();
  $('leave').classList.toggle('hidden', !S.inRoom); $('rever').classList.toggle('hidden', !(S.inRoom && !S.alive));
}
// a pausa fecha sozinha ao fim de 5 s
let pauseT = 0;
function pauseWatch() { clearTimeout(pauseT); if ($('menu').classList.contains('pausemode') && !$('menu').classList.contains('hidden')) pauseT = setTimeout(() => { if ($('menu').classList.contains('pausemode') && !$('menu').classList.contains('hidden')) $('play').click(); }, 5000); }

export function iniciarMenu() {
  // pausa, poderes e bots fecham ao tocar fora
  document.addEventListener('pointerdown', e => {
    const t = e.target;
    if (!$('pbar').classList.contains('hidden') && !t.closest('#pbar') && !t.closest('#pwBtn')) pbarShow(false);
    if (!$('mnBox').classList.contains('hidden') && !t.closest('#mnBox') && !t.closest('#mnBtn')) mnShow(false);
    const mn = $('menu');
    if (mn.classList.contains('pausemode') && !mn.classList.contains('hidden') && !t.closest('.center') && !t.closest('#pauseBtn') && !t.closest('#modal')) $('play').click();
  }, true);
  $('pauseBtn').onclick = () => { if (!S.inRoom) return; if (!$('menu').classList.contains('hidden') && $('menu').classList.contains('pausemode')) $('play').click(); else showMenu(''); };
  $('snd').onclick = () => { SFX.toggle(); sndLabel(); };
  $('play').onclick = () => {
    if (S.inRoom) { if (!S.alive) { novaVida(); enviar('reaparecer', { nome: nick() }); S.alive = true; } $('menu').classList.add('hidden'); }
    else joinRoom(false, convite.sala || 'GERAL');
  };
  $('rapida').onclick = () => joinRoom(false, 'RAPIDA');
  $('extra').onclick = () => openModal('extra');
  $('leave').onclick = leaveRoom;
  $('hbots').oninput = e => ($('hbv').textContent = e.target.value);
  $('hlvl').onchange = e => enviar('configurarSala', { nivel: e.target.value });
  $('hbots').onchange = e => enviar('configurarSala', { bots: +e.target.value });
  $('hmacros').onchange = e => enviar('configurarSala', { macros: e.target.checked });
  $('hzoom').onchange = e => enviar('configurarSala', { zoomLivre: e.target.checked });
  $('restart').onclick = () => { if (confirm('Reiniciar a partida para todos?')) enviar('reiniciar'); };
  $('copy').onclick = () => {
    const link = location.origin + '/?sala=' + S.code;
    (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => ($('copy').textContent = 'Copiado!'), () => prompt('Link de convite:', link));
    setTimeout(() => ($('copy').textContent = 'Copiar convite'), 1500);
  };
  $('clearNick').onclick = () => { $('nick').value = ''; store.set('agar_nick', ''); $('nick').focus(); };
  for (const b of document.querySelectorAll('[data-plus]')) b.onclick = () => openModal('auth');
  $('nick').value = store.get('agar_nick');
  if (convite.sala) showMsg('Convite para a sala ' + convite.sala, true);
  $('nick').addEventListener('keydown', e => { if (e.key === 'Enter') $('play').click(); });
  if (menuOpen() && !S.inRoom) showMenu($('msg').textContent);
  if (convite.sala) showMsg('Convite para a sala ' + convite.sala, true);
}
