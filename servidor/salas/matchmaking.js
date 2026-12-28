// Matchmaking e registo de salas: escolhe, cria e limpa salas no nó de jogo.
import { SKINS } from '../contas/catalogo.js';

export const SALA_INATIVA_MS = 30 * 60 * 1000; // sala sem ninguém durante 30 min desaparece
export const MAX_SALAS = 40, MAX_HUMANOS = 60;
const SKINS_BOTS = SKINS.filter(s => s.rar === 'comum' || s.rar === 'rara').map(s => s.id); // épicas e lendárias são só de jogadores

export class Matchmaking {
  constructor(no, { botsGeral = 23 } = {}) {
    this.no = no;
    no.criarSala('GERAL', { isDefault: true, skins: SKINS_BOTS, bots: botsGeral });
  }
  codigoNovo() { let c; do { c = String((Math.random() * 10000) | 0).padStart(4, '0'); } while (this.no.obter(c)); return c; }
  // Sala nova pedida por um jogador (ou null se o servidor está cheio).
  criar({ bots, pub, level, macros, zoomLivre } = {}) {
    if (this.no.salas.size >= MAX_SALAS) return null;
    return this.no.criarSala(this.codigoNovo(), { bots, skins: SKINS_BOTS, pub: !!pub, level, macros, zoomLivre });
  }
  procurar(codigo) { return this.no.obter(String(codigo || 'GERAL').toUpperCase().trim().slice(0, 12)); }
  cheia(sala) { return sala.humans() >= MAX_HUMANOS; }
  publicas() { // as privadas só se entra com o código
    return [...this.no.salas.values()].filter(s => s.pub && !s.isDefault).map(s => ({ codigo: s.code, jogadores: s.humans(), bots: s.botTarget, maximo: MAX_HUMANOS })).sort((a, b) => b.jogadores - a.jogadores).slice(0, 30);
  }
  limpar(agora = Date.now()) {
    for (const [codigo, s] of this.no.salas) if (!s.isDefault && s.humans() === 0 && agora - s.emptySince > SALA_INATIVA_MS) this.no.remover(codigo);
  }
}
