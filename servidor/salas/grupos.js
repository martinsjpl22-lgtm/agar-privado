// Grupos (parties): juntar amigos com um código, ver a lista em direto e jogar sempre na mesma sala
// (quem a escolhe é o matchmaking, que põe cada um onde já estão os outros).
// Quem perde a ligação guarda o lugar durante um minuto (no telemóvel basta mudar de aplicação).
import crypto from 'node:crypto';
import { clean } from '../jogo/constantes.js';

export const MAX_MEMBROS = 100, MAX_GRUPOS = 200, GRACA_MS = 60000;
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O nem 1/I

export class Grupos {
  // bots(sessao) → quantos bots essa pessoa tem a jogar (também ocupam lugar no grupo)
  constructor({ agora = Date.now, bots = () => 0 } = {}) { this.mapa = new Map(); this.agora = agora; this.bots = bots; this.seq = 1; }
  botsDe(m) { return m.sessao ? this.bots(m.sessao) : 0; }
  cheio(grupo) { return grupo.membros.reduce((n, m) => n + 1 + this.botsDe(m), 0) >= MAX_MEMBROS; }
  codigoNovo() { let c; do { c = Array.from({ length: 6 }, () => LETRAS[crypto.randomInt(LETRAS.length)]).join(''); } while (this.mapa.has(c)); return c; }
  membro(sessao, nome) { return { id: this.seq++, nome: clean(nome) || 'Peixe', chave: crypto.randomBytes(12).toString('hex'), sessao, ausenteDesde: 0 }; }
  ligar(grupo, m, sessao) { m.sessao = sessao; m.ausenteDesde = 0; sessao.grupo = { grupo, m }; this.avisar(grupo); }
  criar(sessao, nome) {
    this.sair(sessao);
    if (this.mapa.size >= MAX_GRUPOS) return 'Há demasiados grupos. Tenta mais tarde.';
    const grupo = { codigo: this.codigoNovo(), membros: [] }, m = this.membro(sessao, nome);
    grupo.membros.push(m); this.mapa.set(grupo.codigo, grupo); this.ligar(grupo, m, sessao);
  }
  // devolve uma mensagem de erro, ou nada se correu bem
  entrar(sessao, codigo, nome, chave) {
    const grupo = this.mapa.get(String(codigo || '').toUpperCase().trim());
    if (!grupo) return 'Esse grupo não existe.';
    let m = chave ? grupo.membros.find(x => x.chave === chave) : null;
    if (sessao.grupo && sessao.grupo.grupo === grupo) return void this.avisar(grupo);
    if (!m && this.cheio(grupo)) return 'O grupo está cheio.';
    this.sair(sessao);
    if (m) { if (m.sessao) m.sessao.grupo = null; } else { m = this.membro(sessao, nome); grupo.membros.push(m); }
    this.ligar(grupo, m, sessao);
  }
  sair(sessao) {
    const g = sessao.grupo; if (!g) return;
    sessao.grupo = null; this.tirar(g.grupo, g.m);
    sessao.responder({ grupo: { codigo: '' } });
  }
  tirar(grupo, m) {
    grupo.membros = grupo.membros.filter(x => x !== m);
    if (!grupo.membros.length) return void this.mapa.delete(grupo.codigo);
    this.avisar(grupo);
  }
  // a ligação caiu: o lugar fica reservado durante um minuto
  desligou(sessao) {
    const g = sessao.grupo; if (!g) return;
    sessao.grupo = null; g.m.sessao = null; g.m.ausenteDesde = this.agora(); this.avisar(g.grupo);
  }
  limpar() {
    const t = this.agora();
    for (const grupo of [...this.mapa.values()]) for (const m of [...grupo.membros]) if (!m.sessao && t - m.ausenteDesde > GRACA_MS) this.tirar(grupo, m);
  }
  avisar(grupo) {
    const membros = grupo.membros.map(m => ({ id: m.id, nome: m.nome, ausente: !m.sessao, sala: (m.sessao && m.sessao.sala && m.sessao.sala.tipo) || '', bots: this.botsDe(m) }));
    for (const m of grupo.membros) if (m.sessao) m.sessao.responder({ grupo: { codigo: grupo.codigo, eu: m.id, chave: m.chave, membros } });
  }
  // um membro entrou ou saiu de uma sala
  mudouSala(sessao) { if (sessao.grupo) this.avisar(sessao.grupo.grupo); }
  // para o matchmaking: as salas dos outros membros e quantos (contando com este) ainda não estão a jogar
  paraEscolher(sessao) {
    if (!sessao.grupo) return {};
    const outros = sessao.grupo.grupo.membros.map(m => m.sessao).filter(s => s && s !== sessao);
    return { grupo: outros.map(s => s.sala), lugares: 1 + outros.filter(s => !s.sala).length };
  }
}
