// Nó de jogo: guarda as salas que simula e corre o ciclo (passo fixo; envio de estado à parte).
import { Room } from './sala.js';
import { criarCiclo } from './ciclo.js';

export class NoDeJogo {
  constructor({ tickHz = 25, envioHz = tickHz, codificar } = {}) {
    this.tickHz = tickHz; this.envioHz = envioHz; this.codificar = codificar; this.salas = new Map(); this.timer = null;
    this.tempos = []; this.temposEnvio = []; // duração dos últimos passos e envios (ms), para o painel e os testes de carga
    this.avancar = criarCiclo({ passoMs: 1000 / tickHz, envioMs: 1000 / envioHz, aoPasso: () => this.passo(), aoEnviar: () => this.enviar() });
  }
  criarSala(codigo, opcoes) { const sala = new Room(codigo, { codificar: this.codificar, ...opcoes }); this.salas.set(codigo, sala); return sala; }
  obter(codigo) { return this.salas.get(codigo); }
  remover(codigo) { this.salas.delete(codigo); }
  *ativas() { for (const s of this.salas.values()) if (s.sempreAtiva || s.humans() > 0) yield s; } // sem jogadores, a sala fica em pausa
  passo() {
    const t0 = performance.now();
    for (const s of this.ativas()) try { s.step(1 / this.tickHz); } catch (e) { console.error('tick', e); }
    this.tempos.push(performance.now() - t0); if (this.tempos.length > 1500) this.tempos.shift();
  }
  enviar() {
    const t0 = performance.now();
    for (const s of this.ativas()) try { s.snapshot(); } catch (e) { console.error('envio', e); }
    this.temposEnvio.push(performance.now() - t0); if (this.temposEnvio.length > 1500) this.temposEnvio.shift();
  }
  iniciar() { if (!this.timer) this.timer = setInterval(() => this.avancar(performance.now()), 8); }
  parar() { clearInterval(this.timer); this.timer = null; }
  metricas() {
    const ordenar = l => [...l].sort((a, b) => a - b), q = (t, p) => +(t[Math.min(t.length - 1, Math.floor(t.length * p))] || 0).toFixed(2);
    const t = ordenar(this.tempos), e = ordenar(this.temposEnvio);
    return { tickHz: this.tickHz, envioHz: this.envioHz, passoP50: q(t, 0.5), passoP99: q(t, 0.99), passoMax: q(t, 1), envioP50: q(e, 0.5), envioP99: q(e, 0.99), orcamentoMs: 1000 / this.tickHz };
  }
}
