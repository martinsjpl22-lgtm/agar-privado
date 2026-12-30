// "Ver": depois de seres comido, a câmara segue o maior da sala enquanto decides se voltas.
import { $, fmtN } from '../util.js';
import { S, players } from '../estado.js';
import { enviar } from '../rede.js';
import { meuCorpo } from '../mundo.js';
import { leaveRoom } from '../jogar.js';

let relogio = 0;
function escrever() {
  const p = players.get(S.seguir), c = meuCorpo(S.seguir);
  $('vnome').textContent = p ? p.n || 'Sem nome' : ''; $('vpts').textContent = c.n ? fmtN(c.massa) : '';
}
function ver() {
  if (!S.inRoom || S.alive || S.vendo) return;
  enviar('ver'); S.vendo = true; S.seguir = 0;
  document.body.classList.add('vendo'); $('menu').classList.add('hidden'); $('vbar').classList.remove('hidden');
  escrever(); relogio = setInterval(escrever, 250);
}
export function pararVer() {
  if (!S.vendo) return;
  S.vendo = false; clearInterval(relogio); document.body.classList.remove('vendo'); $('vbar').classList.add('hidden');
}
export function iniciarVer() { $('ver').onclick = ver; $('vjogar').onclick = () => $('play').click(); $('vsair').onclick = leaveRoom; }
