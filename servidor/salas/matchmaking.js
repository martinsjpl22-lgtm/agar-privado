// Matchmaking e registo de salas: escolhe, cria e limpa salas no nó de jogo.
import { SKINS } from '../contas/catalogo.js';
import { nomeDoModo } from '../jogo/modos.js';

export const SALA_INATIVA_MS = 30 * 60 * 1000; // sala sem ninguém durante 30 min desaparece
export const MAX_SALAS = 40, MAX_HUMANOS = 60;
export const MAX_VAZIAS_POR_CRIADOR = 3;
export const RAPIDA = 'RAPIDA', BOTS_RAPIDA = 20; // sala pública permanente do modo Relâmpago
const SKINS_BOTS = SKINS.filter(s => s.rar === 'comum' || s.rar === 'rara').map(s => s.id); // épicas e lendárias são só de jogadores

export class Matchmaking {
  constructor(no, { botsGeral = 23 } = {}) {
    this.no = no; this.skinsBots = SKINS_BOTS;
    no.criarSala('GERAL', { isDefault: true, skins: SKINS_BOTS, bots: botsGeral });
    no.criarSala(RAPIDA, { permanente: true, pub: true, modo: 'relampago', skins: SKINS_BOTS, bots: Math.min(BOTS_RAPIDA, botsGeral) });
  }
  codigoNovo() { let c; do { c = String((Math.random() * 10000) | 0).padStart(4, '0'); } while (this.no.obter(c)); return c; }
  // Sala nova pedida por um jogador (ou null se o servidor está cheio).
  criar({ bots, pub, level, macros, zoomLivre, modo, criador = '' } = {}) {
    // ninguém enche o servidor de salas: cada endereço deixa no máximo 3 vazias, e se faltar lugar sai a vazia há mais tempo
    const vazias = [...this.no.salas.values()].filter(s => !s.permanente && !s.humans()).sort((a, b) => a.emptySince - b.emptySince);
    if (criador) { const minhas = vazias.filter(s => s.criador === criador); if (minhas.length >= MAX_VAZIAS_POR_CRIADOR) this.no.remover(minhas[0].code); }
    if (this.no.salas.size >= MAX_SALAS) { const v = vazias.find(s => this.no.salas.has(s.code)); if (!v) return null; this.no.remover(v.code); }
    const sala = this.no.criarSala(this.codigoNovo(), { bots, skins: SKINS_BOTS, pub: !!pub, level, macros, zoomLivre, modo: nomeDoModo(modo) });
    sala.criador = criador; return sala;
  }
  procurar(codigo) { return this.no.obter(String(codigo || 'GERAL').toUpperCase().trim().slice(0, 12)); }
  cheia(sala) { return sala.humans() >= MAX_HUMANOS; }
  publicas() { // as privadas só se entra com o código
    return [...this.no.salas.values()].filter(s => s.pub && !s.permanente).map(s => ({ codigo: s.code, jogadores: s.humans(), bots: s.botTarget, maximo: MAX_HUMANOS, modo: s.modo })).sort((a, b) => b.jogadores - a.jogadores).slice(0, 30);
  }
  limpar(agora = Date.now()) {
    for (const [codigo, s] of this.no.salas) if (!s.permanente && s.humans() === 0 && agora - s.emptySince > SALA_INATIVA_MS) this.no.remover(codigo);
  }
}
