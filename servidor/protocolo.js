// O .proto é lido do disco uma vez, ao arrancar.
import fs from 'node:fs';
import { criarProtocolo } from '../partilhado/protocolo.js';

export { VERSAO } from '../partilhado/protocolo.js';
export const protocolo = criarProtocolo(fs.readFileSync(new URL('../proto/jogo.proto', import.meta.url), 'utf8'));
