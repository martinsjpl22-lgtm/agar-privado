// O que fazer com cada mensagem do servidor (nomes de proto/jogo.proto, DoServidor).
import { $, fmtN } from './util.js';
import { S, A, players, convite } from './estado.js';
import { emit } from './bus.js';
import { SFX } from './som.js';
import { limparMundo, receberInstantaneo } from './mundo.js';
import { enviarEcra, reporZoom } from './camara.js';
import { showMsg, toast, banner } from './ui/dom.js';
import { showMenu, showStats } from './ui/menu.js';
import { closeModal } from './ui/janelas.js';
import { cdEnd, renderPowerBar, tickBar } from './ui/poderes.js';
import { MN, renderMinions, botsMudaram, contarKey } from './ui/servos.js';
import { updateHud, updateFriendsHud, onEvent } from './hud.js';
import { fillRooms } from './ui/salas.js';
import { logout, loadMe, renderProfile } from './ui/conta.js';
import { refreshFriends } from './ui/amigos.js';
import { renderShop } from './ui/loja.js';
import { aoGrupo, erroGrupo, aoLigar, temGrupo } from './ui/grupo.js';
import { missoesMudaram } from './ui/perfil.js';
import { guardarMorte, novaVida } from './ui/rever.js';
import { mostrarFim, esconderFim } from './ui/fim.js';

let envioHz = 25;
const guardar = (k, v) => { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} };
const lido = k => { try { return sessionStorage.getItem(k); } catch (e) { return '1'; } };
const esquecerRecargas = () => { for (const k in cdEnd) delete cdEnd[k]; };
function ficha(p) {
  const antes = players.get(p.id); players.set(p.id, { n: p.nome, h: p.matiz, s: p.skin, l: p.nivel });
  if (p.id === S.me && antes && antes.l && p.nivel > antes.l) { SFX.play('level'); toast('Subiste ao nível ' + p.nivel + '!'); loadMe(); }
}
function mudarFlags(f) { Object.assign(S.flags, f); if (!S.flags.zoomLivre) reporZoom(); emit('flags', { ...S.flags }); }

const tratadores = {
  bemVindo(d) { envioHz = d.envioHz || 25; guardar('fish_recarregou', null); aoLigar(); },
  grupo: aoGrupo,
  missoes: missoesMudaram,
  fimPartida(d) { SFX.play(d.posicao === 1 ? 'level' : 'event'); mostrarFim(d); },
  erro(d) {
    if (d.codigo === 'versao') { // o servidor foi atualizado: recarrega uma vez para buscar o cliente novo
      if (!lido('fish_recarregou')) { guardar('fish_recarregou', '1'); return location.reload(); }
    }
    if (d.codigo === 'bots') return toast(d.mensagem);
    if (d.codigo === 'grupo') return erroGrupo(d.mensagem);
    if (A.modal === 'extra' && $('xmsg')) $('xmsg').textContent = d.mensagem; else showMenu(d.mensagem);
  },
  entrou(d) {
    SFX.game(true); SFX.play('start'); MN.on = false; MN.n = 0; esquecerRecargas();
    Object.assign(S, { me: d.id, W: d.largura, H: d.altura, host: d.anfitriao, bots: d.bots, def: d.geral, pub: d.publica, level: d.nivel || 'normal', code: d.sala, inRoom: true, alive: true, rk: 0 });
    mudarFlags({ macros: d.macros, zoomLivre: d.zoomLivre });
    S.modo = d.modo || 'classico'; S.restante = S.modo === 'classico' ? null : d.restante; esconderFim();
    novaVida(); limparMundo(envioHz); players.clear(); d.jogadores.forEach(ficha);
    closeModal(); renderPowerBar(); convite.sala = ''; $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); updateHud(); updateFriendsHud();
    const u = new URLSearchParams(location.search); u.set('sala', S.code); history.replaceState(null, '', '?' + u); enviarEcra();
    emit('sala', { codigo: S.code, geral: S.def, publica: S.pub, modo: S.modo });
  },
  jogador: ficha,
  jogadorSaiu(d) { players.delete(d.id); },
  estadoSala(d) {
    if (d.anfitriao !== undefined) S.host = d.anfitriao;
    if (d.bots !== undefined) S.bots = d.bots;
    if (d.nivel) { S.level = d.nivel; $('hlvl').value = d.nivel; }
    const f = {}; if (d.macros !== undefined) f.macros = d.macros; if (d.zoomLivre !== undefined) f.zoomLivre = d.zoomLivre;
    if (Object.keys(f).length) mudarFlags(f);
    updateHud();
  },
  instantaneo: receberInstantaneo,
  reinicio() { novaVida(); S.alive = true; esconderFim(); if ($('menu').classList.contains('deadmode')) $('menu').classList.add('hidden'); esquecerRecargas(); tickBar(); },
  morte(d) {
    S.alive = false; SFX.play('dead'); esquecerRecargas(); tickBar(); emit('morte', d);
    guardarMorte(); showMenu('Foste comido por ' + (d.por || 'alguém')); showStats({ secs: d.segundos, eaten: d.comidos, peak: d.pico, coins: d.moedas, lugar: S.melhorRk });
  },
  sessao(d) { if (!d.ok && A.token) logout(true); },
  evento(d) { SFX.play('event'); onEvent(d); },
  poder(d) {
    if (d.semAlvo) return banner('\u{1F578}\uFE0F Sem alvo ao alcance');
    SFX.play('power'); cdEnd[d.poder] = performance.now() + d.recargaMs; tickBar();
  },
  inventario(d) { if (A.user) { A.user.inv = Object.fromEntries(d.itens.map(i => [i.poder, i.quantidade])); renderPowerBar(); } },
  moedas(d) {
    if (!A.user) return;
    const dif = d.moedas - A.user.coins; A.user.coins = d.moedas; if (dif > 0) SFX.play('coin'); renderProfile(); if (A.modal === 'shop') renderShop();
    const w = $('wonN');
    if (d.ganhas && w && $('menu').classList.contains('deadmode')) w.textContent = '+' + fmtN(d.ganhas); else if (d.ganhas) toast('Ganhaste ' + fmtN(d.ganhas) + ' moedas'); else if (dif > 0) toast('Recebeste ' + fmtN(dif) + ' moedas!');
  },
  estadoServos(d) { const antes = MN.on; if (antes !== d.ligado) contarKey(); MN.on = d.ligado; MN.n = d.n; if (d.modo) MN.mode = d.modo; renderMinions(); botsMudaram(antes); },
  listaSalas(d) { S.rooms = d.salas; if (A.modal === 'extra') fillRooms(); },
  amigosMudaram() { refreshFriends(); },
  contaMudou() { loadMe(); },
};

export function tratarMensagem(tipo, dados) { emit('mensagem', [tipo, dados]); const f = tratadores[tipo]; if (f) f(dados); }

// avisos da ligação
export const ligacao = {
  mensagem: tratarMensagem,
  aLigar: () => showMsg('A ligar ao servidor...'),
  ligado: () => showMsg(''),
  podeMudarDeRegiao: () => !temGrupo() && !/^\d{4}$/.test(convite.sala), // as salas com código também são de um só servidor
  regiaoAlternativa: nome => toast('A tua região não responde. Ligado a: ' + nome),
  fechado() {
    const estava = S.inRoom; S.inRoom = false; S.alive = false; $('hud').classList.add('hidden');
    esconderFim(); novaVida();
    if (estava) { S.flags = { macros: false, zoomLivre: false }; limparMundo(envioHz); emit('sala', null); showMenu('Ligação perdida. Tenta novamente.'); }
  },
};
