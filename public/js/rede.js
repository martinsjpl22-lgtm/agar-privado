// Ligação ao servidor: junta as peças de rede/ ao browser. É a única ligação da partida, também na app iOS.
// O resto do cliente só usa enviar(), sendVector(), quandoLigado(), as regiões e os avisos dados em ligarRede().
import { criarProtocolo, VERSAO } from '/partilhado/protocolo.js';
import { params, store } from './util.js';
import { A } from './estado.js';
import { Endpoints, buscar } from './rede/endpoints.js';
import { SessaoDeRede } from './rede/sessao.js';

export const DEPURAR = params.has('debug');
const pedir = (url, o) => fetch(url, o);
const endpoints = new Endpoints({ fetch: pedir, guarda: store, pagina: { hostname: location.hostname, port: location.port, seguro: location.protocol === 'https:' } });
const sessao = new SessaoDeRede({
  endpoints, versao: VERSAO, token: () => A.token,
  carregarProtocolo: async () => criarProtocolo(await buscar(pedir, '/proto/jogo.proto', r => r.text())),
  registar: DEPURAR ? (seta, tipo, dados) => console.log(seta + ' ' + tipo, dados) : null,
});

// nó de jogo em uso (vazio = este servidor). As contas ficam sempre neste endereço.
export const regiao = () => endpoints.url;
export const loadEndpoints = () => endpoints.loadEndpoints();
export const setEndPoint = url => endpoints.setEndPoint(url);
export const esquecerRegiaoSeSaiu = () => endpoints.esquecerSeSaiu();

export function ligarRede(avisos) {
  sessao.avisos = avisos;
  loadEndpoints(); // já, enquanto este servidor responde: se ele falhar, é daqui que sai a alternativa
  addEventListener('pagehide', () => sessao.fechar());
  addEventListener('pageshow', e => { if (e.persisted) { avisos.fechado(); sessao.abrir(); } }); // voltou com "retroceder"
  return sessao.abrir();
}
export const ligado = () => sessao.ligado;
export const tiposDeCliente = () => (sessao.protocolo ? sessao.protocolo.pb.tipos.get('DoCliente').campos.map(c => c.nome) : []);
export const enviar = (tipo, dados) => sessao.enviar(tipo, dados);
export const sendVector = (dx, dy) => sessao.sendVector(dx, dy);
export const quandoLigado = f => sessao.quandoLigado(f);
