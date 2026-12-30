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

// Salas de grupo, como no jogo: criarSala cria o grupo e começa; juntar entra no grupo e depois na sala dele.
async function proxima(ws, tipo, pedir) {
  const n = de(ws, tipo).length; pedir();
  for (let i = 0; i < 100; i++) { if (de(ws, tipo).length > n) return de(ws, tipo).at(-1); await new Promise(r => setTimeout(r, 20)); }
  throw new Error('sem resposta: ' + tipo);
}
export async function criarSala(ws, nome = '', { bots, modo = 'classico' } = {}) {
  const { codigo } = await proxima(ws, 'grupo', () => ws.enviar({ grupoCriar: { nome } }));
  const entrou = await proxima(ws, 'entrou', () => ws.enviar({ grupoIniciar: { modo, privada: true } }));
  if (bots !== undefined) ws.enviar({ configurarSala: { bots } });
  return { ...entrou, grupo: codigo };
}
export async function juntar(ws, { grupo, sala }, nome = '') {
  await proxima(ws, 'grupo', () => ws.enviar({ grupoEntrar: { codigo: grupo, nome } }));
  return proxima(ws, 'entrou', () => ws.enviar({ entrar: { sala, nome } }));
}
