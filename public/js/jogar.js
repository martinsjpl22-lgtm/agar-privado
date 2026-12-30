// Entrar e sair das salas.
import { $, store } from './util.js';
import { S } from './estado.js';
import { emit } from './bus.js';
import { enviar, quandoLigado } from './rede.js';
import { limparMundo } from './mundo.js';
import { renderPowerBar } from './ui/poderes.js';
import { showMenu } from './ui/menu.js';
import { novaVida } from './ui/rever.js';

export const nick = () => { const n = $('nick').value.trim(); store.set('agar_nick', n); return n; };
export function joinRoom(sala = 'GERAL') {
  const name = nick();
  quandoLigado(() => {
    if (S.inRoom) { enviar('sair'); S.inRoom = false; }
    enviar('entrar', { sala, nome: name });
  });
}
export function leaveRoom() {
  enviar('sair'); S.inRoom = false; S.alive = false; $('hud').classList.add('hidden');
  S.flags = { macros: false, zoomLivre: false }; S.restante = null; novaVida(); limparMundo(); renderPowerBar(); emit('sala', null); showMenu('');
}
