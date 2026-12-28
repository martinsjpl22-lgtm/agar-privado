// Ligação ao servidor: protocolo binário (proto/jogo.proto), novas tentativas e registo para depuração.
// O resto do cliente só usa enviar(), quandoLigado() e os avisos configurados em ligarRede().
import { criarProtocolo, VERSAO } from '/partilhado/protocolo.js';
import { params, store } from './util.js';
import { A } from './estado.js';

export const DEPURAR = params.has('debug');
let ws = null, tentativas = 0, emEspera = null, protocolo = null, aCarregar = null, avisos = {};

// nó de jogo escolhido em Opções → Região (vazio = este servidor). As contas ficam sempre neste endereço.
export const regiao = () => { const u = store.get('agar_regiao'); return /^wss?:\/\//.test(u) ? u : ''; };
const endereco = () => (regiao() || (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host) + '/ws';

export function ligarRede(a) { avisos = a; return abrir(); }
export const ligado = () => !!ws && ws.readyState === 1;
export const tiposDeCliente = () => (protocolo ? protocolo.pb.tipos.get('DoCliente').campos.map(c => c.nome) : []);
const registar = (seta, tipo, dados) => console.log(seta + ' ' + tipo, dados);

function carregarProtocolo() {
  aCarregar = aCarregar || fetch('/proto/jogo.proto').then(r => { if (!r.ok) throw new Error('proto ' + r.status); return r.text(); })
    .then(texto => { protocolo = criarProtocolo(texto); }).catch(e => { aCarregar = null; throw e; });
  return aCarregar;
}
const tentarDeNovo = () => setTimeout(abrir, Math.min(8000, 1000 * ++tentativas));

export async function abrir() {
  if (ws && ws.readyState <= 1) return;
  try { await carregarProtocolo(); } catch (e) { return void tentarDeNovo(); }
  if (ws && ws.readyState <= 1) return; // outra chamada abriu entretanto
  const s = ws = new WebSocket(endereco());
  s.binaryType = 'arraybuffer';
  s.onopen = () => {
    tentativas = 0; enviar('ola', { versao: VERSAO, token: A.token });
    if (emEspera) { const f = emEspera; emEspera = null; avisos.ligado(); f(); }
  };
  s.onmessage = e => {
    let lista;
    try { lista = protocolo.lerServidor(new Uint8Array(e.data)); } catch (x) { return console.error('mensagem inválida', x); }
    for (const m of lista) { if (DEPURAR) registar('↓', m.msg, m[m.msg]); avisos.mensagem(m.msg, m[m.msg]); }
  };
  s.onclose = () => { if (ws !== s) return; ws = null; avisos.fechado(); tentarDeNovo(); };
}
export function enviar(tipo, dados = {}) {
  if (!ws || ws.readyState !== 1) return false;
  if (DEPURAR) registar('↑', tipo, dados);
  ws.send(protocolo.doCliente({ [tipo]: dados })); return true;
}
// corre f já, ou assim que houver ligação
export function quandoLigado(f) { if (ws && ws.readyState === 1) f(); else { emEspera = f; avisos.aLigar(); abrir(); } }
