// Bots de uma conta ("frota"): convidados que entram com ligações verdadeiras, abertas pelo jpl-server a nosso pedido.
// Lá decide-se o que cada um faz; aqui diz-se quem pode entrar (bilhete), em que sala (a do dono) e em que modo.
import crypto from 'node:crypto';
import { FROTA, NAMES, clean } from '../jogo/constantes.js';

const SEM_CONVIDADOS = 25000; // chamada aceite mas não aparece ninguém (ou caíram todos)
const SEM_DONO = 30000;       // o dono saiu da sala e não voltou a entrar noutra

export class Frotas {
  // cabe(dono) → há lugar na sala e no grupo dele para mais um bot    mudaram(dono): mudou o número de bots a jogar
  // chamar(conta, bilhete, ip do dono) → '' se o jpl-server aceitou, ou a mensagem de erro    acabou(id): os bots pararam sozinhos
  constructor({ presenca, chamar, acabou, cabe, mudaram }) { Object.assign(this, { presenca, chamar, acabou, cabe, mudaram }); this.contas = new Map(); this.bilhetes = new Map(); }
  de(id) { return this.contas.get(id); }
  // frota de um pedido de ligação com bilhete (null se já não vale ou está completa)
  porBilhete(b) { const f = this.bilhetes.get(String(b)); return f && f.sessoes.size < FROTA.N ? f : null; }
  donoDe(id) { // o separador que entrou há menos tempo numa sala, estando num grupo (sem grupo não há bots)
    let d = null; for (const s of this.presenca.sessoes(id)) if (s.p && s.sala && s.grupo && !s.sala.soAdmin && (!d || s.entrouEm > d.entrouEm)) d = s; return d;
  }

  // Liga (ou ajusta) os bots de uma conta que está numa sala. Devolve '' ou a mensagem de erro.
  async ligar(conta, modo, nome) {
    let f = this.de(conta.id);
    if (f) { this.mudar(conta.id, modo, nome); return f.chamada; }
    f = { id: conta.id, bilhete: crypto.randomBytes(24).toString('base64url'), modo, nome: clean(nome), sessoes: new Set(), dono: null, vazia: Date.now(), semDono: 0, dito: '', vistos: 0 };
    this.contas.set(f.id, f); this.bilhetes.set(f.bilhete, f); this.mudouSala(f.id); // antes do pedido: podem chegar logo
    f.chamada = this.chamar(conta, f.bilhete, f.dono ? f.dono.ligacao.ip : ''); const erro = await f.chamada;
    if (erro && this.de(f.id) === f) this.desligar(f.id);
    return erro;
  }
  mudar(id, modo, nome) {
    const f = this.de(id); if (!f) return;
    if (FROTA.MODOS.includes(modo)) f.modo = modo;
    if (nome !== undefined && clean(nome) !== f.nome) {
      f.nome = clean(nome);
      for (const s of f.sessoes) if (s.p) { s.p.name = this.nomeDe(f); s.sala.bc({ jogador: s.sala.fichaDe(s.p) }); }
    }
    if (f.dono && f.dono.p) f.dono.p.modoBots = f.modo;
    this.contar(f);
  }
  desligar(id) {
    const f = this.de(id); if (!f) return;
    this.contas.delete(id); this.bilhetes.delete(f.bilhete);
    for (const s of [...f.sessoes]) { s.erro('Os bots foram parados.', 'bots'); s.ligacao.terminar(); }
    this.contar(f, false);
  }
  nomeDe(f) { return f.nome || NAMES[(Math.random() * NAMES.length) | 0]; } // sem nome escolhido, cada um tem o seu
  aJogar(f) { let n = 0; for (const s of f.sessoes) if (s.p) n++; return n; }
  botsDe(sessao) { const f = sessao.user && this.de(sessao.user.id); return f && f.dono === sessao ? this.aJogar(f) : 0; }
  // uma pessoa do grupo chega à sala e ela está cheia: um bot do grupo dá-lhe o lugar
  ceder(sala, grupo) {
    for (const f of this.contas.values()) if (f.dono && f.dono.grupo && f.dono.grupo.grupo === grupo)
      for (const s of f.sessoes) if (s.p && s.sala === sala) { s.sairDaSala(); return true; }
    return false;
  }
  // diz ao dono e ao grupo quantos estão a jogar (só quando muda)
  contar(f, ligado = true) {
    const n = ligado ? this.aJogar(f) : 0, dito = [ligado, f.modo, n].join(); if (dito === f.dito) return; f.dito = dito;
    if (n !== f.vistos) { f.vistos = n; if (f.dono) this.mudaram(f.dono); }
    for (const s of this.presenca.sessoes(f.id)) s.responder({ estadoServos: { ligado, modo: f.modo, n } });
  }

  chegou(s) { const f = s.frota; if (this.de(f.id) !== f) return s.ligacao.terminar(); f.sessoes.add(s); this.colocar(s); }
  partiu(s) { const f = s.frota; if (f.sessoes.delete(s) && !f.sessoes.size) f.vazia = Date.now(); }
  // o convidado vai para a sala do dono; sem dono numa sala, ou sem lugar, espera cá fora
  colocar(s) {
    const f = s.frota, d = f.dono;
    if (!d || !d.p) return s.sairDaSala();
    if (s.sala === d.sala && s.p) { s.p.owner = d.p.id; return; }
    s.sairDaSala(); if (this.cabe(d)) s.entrar(d.sala, this.nomeDe(f), d.p.id);
  }
  // o dono entrou, saiu ou mudou de sala
  mudouSala(id) {
    const f = this.de(id); if (!f) return;
    f.dono = this.donoDe(id); f.semDono = f.dono ? 0 : f.semDono || Date.now();
    if (f.dono) f.dono.p.modoBots = f.modo;
    for (const s of [...f.sessoes]) this.colocar(s);
  }
  vigiar(agora = Date.now()) {
    for (const f of [...this.contas.values()]) {
      const sozinha = !f.sessoes.size && agora - f.vazia > SEM_CONVIDADOS;
      if (sozinha || (f.semDono && agora - f.semDono > SEM_DONO)) { this.desligar(f.id); this.acabou(f.id); } else { if (f.dono) for (const s of f.sessoes) if (!s.p) this.colocar(s); this.contar(f); } // quem esperava lugar tenta outra vez
    }
  }
}
