// Anti-trapaça: ritmo máximo por tipo de mensagem, com um balde de fichas por ligação.
// O que passar do ritmo é ignorado; quem insiste muito é desligado. O jogo nunca chega a estes valores.
export const RITMOS = { // [fichas por segundo, rajada]
  entrada: [40, 60],     // o cliente envia 25/s
  dividir: [25, 12],     // as macros mandam 4 de seguida
  ejetar: [30, 25],      // com macros são 25/s
  ecra: [10, 20],
  usarPoder: [5, 8],
  entrar: [2, 4],
  listarSalas: [3, 6],
  ping: [5, 10],
  outras: [10, 20],      // partilhado por todos os outros tipos
};
export const MAX_FALTAS = 200, PERDAO_SEG = 20; // mensagens ignoradas toleradas e quantas se perdoam por segundo

export class Ritmo {
  constructor(agora = Date.now) { this.agora = agora; this.baldes = new Map(); this.faltas = 0; this.tFaltas = agora(); }
  // true se a mensagem pode ser tratada
  permite(tipo) {
    const nome = Object.hasOwn(RITMOS, tipo) ? tipo : 'outras', [porSeg, rajada] = RITMOS[nome], t = this.agora();
    let b = this.baldes.get(nome);
    if (!b) this.baldes.set(nome, b = { n: rajada, t });
    b.n = Math.min(rajada, b.n + (t - b.t) / 1000 * porSeg); b.t = t;
    if (b.n >= 1) { b.n--; return true; }
    this.faltas = Math.max(0, this.faltas - (t - this.tFaltas) / 1000 * PERDAO_SEG) + 1; this.tFaltas = t;
    return false;
  }
  get abusivo() { return this.faltas > MAX_FALTAS; }
}
