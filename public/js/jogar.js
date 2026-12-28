// Entrar e sair das salas.
import { $, store } from './util.js';
import { S, convite } from './estado.js';
import { emit } from './bus.js';
import { enviar, quandoLigado } from './rede.js';
import { limparMundo } from './mundo.js';
import { renderPowerBar } from './ui/poderes.js';
import { showMenu } from './ui/menu.js';

export const nick = () => { const n = $('nick').value.trim(); store.set('agar_nick', n); return n; };
export function joinRoom(create, code, opts = {}) {
  const name = nick();
  quandoLigado(() => {
    if (S.inRoom) { enviar('sair'); S.inRoom = false; }
    enviar('entrar', create ? { criar: true, bots: opts.bots, publica: !!opts.pub, nivel: opts.level, nome: name } : { sala: code || 'GERAL', nome: name });
  });
}
export function leaveRoom() {
  enviar('sair'); S.inRoom = false; S.alive = false; $('hud').classList.add('hidden'); history.replaceState(null, '', location.pathname); convite.sala = '';
  limparMundo(); renderPowerBar(); emit('sala', null); showMenu('');
}
