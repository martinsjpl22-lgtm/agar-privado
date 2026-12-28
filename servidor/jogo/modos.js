// Modos de jogo, escolhidos por sala. duracao 0 = sem fim; intervalo = pausa com os resultados (segundos).
import { CFG } from './constantes.js';

export const MODOS = {
  classico: { nome: 'Clássico', duracao: 0, massaInicial: CFG.START, comida: 1, intervalo: 0 },
  // começa abaixo de 133, o peso com que um ouriço já te rebenta
  relampago: { nome: 'Relâmpago', duracao: 180, massaInicial: 130, comida: 3, intervalo: 10 },
};
export const nomeDoModo = m => (Object.hasOwn(MODOS, m || '') ? m : 'classico');
