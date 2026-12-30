// Cliente WebSocket dos testes: fala o protocolo binário como o jogo.
import { protocolo, VERSAO } from '../servidor/protocolo.js';

export function abrir(porta, { ola = true, bilhete = '' } = {}) {
  return new Promise((res, rej) => {
    const ws = new WebSocket('ws://127.0.0.1:' + porta + '/ws', bilhete ? { headers: { 'x-bilhete': bilhete } } : undefined); ws.binaryType = 'arraybuffer'; ws.msgs = [];
    ws.onmessage = e => ws.msgs.push(...protocolo.lerServidor(new Uint8Array(e.data)));
    ws.enviar = obj => ws.send(protocolo.doCliente(obj));
    ws.onopen = () => { if (ola) ws.enviar({ ola: { versao: VERSAO } }); res(ws); }; ws.onerror = rej;
  });
}
export const de = (ws, tipo) => ws.msgs.filter(m => m.msg === tipo).map(m => m[tipo]);
