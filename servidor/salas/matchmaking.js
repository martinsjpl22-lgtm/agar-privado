// Matchmaking e registo de salas: escolhe, cria e limpa salas no nó de jogo.
import { SKINS } from '../contas/catalogo.js';
import { LEVELS } from '../jogo/constantes.js';

export const SALA_INATIVA_MS = 30 * 60 * 1000; // sala a mais sem ninguém durante 30 min desaparece
export const MAX_SALAS = 40, MAX_HUMANOS = 60;
export const RAPIDA = 'RAPIDA', BOTS_RAPIDA = 20; // salas abertas do modo Relâmpago
const SKINS_BOTS = SKINS.filter(s => s.rar === 'comum' || s.rar === 'rara').map(s => s.id); // épicas e lendárias são só de jogadores

// Há uma sala Geral e uma Rápida que nunca desaparecem. Quando enchem, abrem-se outras iguais (GERAL2, GERAL3...).
export class Matchmaking {
  constructor(no, { botsGeral = 23 } = {}) {
    this.no = no; this.skinsBots = SKINS_BOTS;
    this.tipos = {
      GERAL: { isDefault: true, skins: SKINS_BOTS, bots: botsGeral },
      [RAPIDA]: { permanente: true, pub: true, modo: 'relampago', skins: SKINS_BOTS, bots: Math.min(BOTS_RAPIDA, botsGeral) },
    };
    for (const tipo in this.tipos) this.abrir(tipo, tipo);
  }
  abrir(tipo, codigo) { const sala = this.no.criarSala(codigo, this.tipos[tipo]); sala.tipo = tipo; return sala; }
  // Sala para quem quer jogar. grupo: salas onde já estão os outros membros; lugares: quantos ainda vão entrar.
  // Quem tem grupo vai sempre ter com ele, mesmo que a sala tenha enchido entretanto. Devolve null sem sala possível.
  escolher(tipo, { grupo = [], lugares = 1 } = {}) {
    const conta = new Map(); for (const s of grupo) if (s && s.tipo === tipo) conta.set(s, (conta.get(s) || 0) + 1);
    if (conta.size) return [...conta].sort((a, b) => b[1] - a[1])[0][0];
    // a mais cheia onde cabem todos, para não espalhar os jogadores
    const livre = [...this.no.salas.values()].filter(s => s.tipo === tipo && s.humans() + lugares <= MAX_HUMANOS).sort((a, b) => b.humans() - a.humans())[0];
    if (livre || this.no.salas.size >= MAX_SALAS) return livre || null;
    let n = 2; while (this.no.obter(tipo + n)) n++;
    const nova = this.abrir(tipo, tipo + n); nova.extra = true; return nova;
  }
  // nível dos bots de todas as salas abertas, incluindo as que se abrirem depois (só um administrador o muda)
  mudarNivel(nivel) {
    if (!Object.hasOwn(LEVELS, String(nivel))) return false;
    for (const t of Object.values(this.tipos)) t.level = nivel;
    for (const s of this.no.salas.values()) if (s.tipo) s.setLevel(nivel);
    return true;
  }
  procurar(codigo) { return this.no.obter(String(codigo || 'GERAL').toUpperCase().trim().slice(0, 12)); }
  cheia(sala) { return sala.humans() >= MAX_HUMANOS; }
  limpar(agora = Date.now()) {
    for (const [codigo, s] of this.no.salas) if ((s.extra || !s.permanente) && s.humans() === 0 && agora - s.emptySince > SALA_INATIVA_MS) this.no.remover(codigo);
  }
}
