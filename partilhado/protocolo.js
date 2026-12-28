// O protocolo do jogo, usado pelos dois lados. Quem muda o .proto de forma incompatível sobe a VERSAO.
import { carregar } from './pb.js';

export const VERSAO = 1;

export function criarProtocolo(fonteProto) {
  const pb = carregar(fonteProto);
  return {
    pb,
    doCliente: m => pb.codificarTrama('DoCliente', m),
    doServidor: m => pb.codificarTrama('DoServidor', m),
    lerCliente: b => pb.descodificarTramas('DoCliente', b),
    lerServidor: b => pb.descodificarTramas('DoServidor', b),
  };
}
