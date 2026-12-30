// Entrar e sair das salas.
import { $, store } from './util.js';
import { S } from './estado.js';
import { emit } from './bus.js';
import { enviar, quandoLigado } from './rede.js';
import { limparMundo } from './mundo.js';
import { renderPowerBar } from './ui/poderes.js';
import { showMenu } from './ui/menu.js';
import { novaVida } from './ui/rever.js';
import { voltarAoGrupo } from './ui/grupo.js';

export const nick = () => { const n = $('nick').value.trim(); store.set('agar_nick', n); return n; };
// sala: GERAL ou RAPIDA (o servidor escolhe qual, e junta o grupo); exata: essa mesma, para ir ter com um amigo
export function joinRoom(sala = 'GERAL', exata = false) {
  const name = nick();
  quandoLigado(() => {
    if (S.inRoom) { enviar('sair'); S.inRoom = false; }
    voltarAoGrupo(); // se a ligação caiu, o servidor tem de saber do grupo antes de escolher a sala
    enviar('entrar', { sala, nome: name, exata });
  });
}
export function leaveRoom() {
  enviar('sair'); S.inRoom = false; S.alive = false; $('hud').classList.add('hidden');
  S.flags = { macros: false, zoomLivre: false }; S.restante = null; novaVida(); limparMundo(); renderPowerBar(); emit('sala', null); showMenu('');
}
