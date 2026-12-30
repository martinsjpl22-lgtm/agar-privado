// Gateway: uma sessão por ligação. Descodifica o protocolo, confirma o que o cliente pede e encaminha
// para as contas, as salas ou o jogo. O cliente só envia entradas e pedidos; quem decide é o servidor.
import * as missoes from '../contas/missoes.js';
import { dayOf } from '../contas/diaria.js';
import { clean, ZOOM_MIN } from '../jogo/constantes.js';
import { parseOwned, packOwned } from '../contas/catalogo.js';
import { eAdmin } from '../contas/papeis.js';
import { licencaAtiva } from '../contas/licencas.js';
import { nivelDePontos, pontosDe } from '../contas/nivel.js';
import { protocolo, VERSAO } from '../protocolo.js';
import { Ritmo } from './limites.js';
import { emFila } from '../contas/fila.js';
import { RAPIDA } from '../salas/matchmaking.js';

const MAX_MSGS_SEG = 150;
const DE_CONVIDADO = new Set(['entrada', 'dividir', 'ejetar', 'reaparecer', 'sair', 'ping']); // o que um bot com bilhete pode pedir
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

export class Sessao {
  constructor(ligacao, ctx) {
    this.ligacao = ligacao; this.ctx = ctx; this.sala = null; this.p = null; this.user = null; this.admin = false;
    this.ola = false; this.aAutenticar = null; this.msgs = 0; this.fechada = false; this.ritmo = new Ritmo(); this.grupo = null; this.frota = ligacao.frota || null; this.entrouEm = 0;
    ligacao.aoMensagem = (dados, binario) => this.receber(dados, binario);
    ligacao.aoFechar = () => this.encerrar();
    ctx.sessoes.add(this);
  }
  get temMod() { return !!this.user && (this.admin || !!this.user.mod); }
  // macros e zoom livre que a conta escolheu (janela Bots); sem Mod não há
  get vantagens() { const m = (this.temMod && this.user.minions) || {}; return { macros: !!m.macros, zoomLivre: !!m.zoomLivre }; }
  get podeBots() { return !!this.user && this.temMod && licencaAtiva(this.user.licenca); } // Mod ligado e key válida (a key também é precisa aos administradores)
  // liga, desliga ou muda os bots da conta; fica guardado e a sala seguinte já começa assim
  async mudarBots({ ligado, modo, nome }) {
    const u = this.user, r = await this.ctx.bots.mudar(u.id, { ligado, modo, nome });
    if (r.erro) this.erro(r.erro, 'bots');
  }
  send(dados, force) { return this.ligacao.enviar(dados, { descartavel: !force }); }
  responder(obj) { this.send(protocolo.doServidor(obj), true); }
  erro(mensagem, codigo = '') { this.responder({ erro: { mensagem, codigo } }); }
  setUser(u) {
    if (this.user) this.ctx.presenca.sair(this.user.id, this);
    this.user = u;
    if (u) this.ctx.presenca.entrar(u.id, this);
  }
  avisarPresenca() { if (this.user) this.ctx.presencaMudou(this.user.id); }
  encerrar() {
    if (this.fechada) return; this.fechada = true; this.ctx.sessoes.delete(this);
    this.sairDaSala(); this.ctx.grupos.desligou(this); if (this.frota) this.ctx.frotas.partiu(this);
    const u = this.user; this.setUser(null); if (u) this.ctx.presencaMudou(u.id);
  }
  sairDaSala() {
    if (this.sala && this.p) this.sala.removePlayer(this.p.id); this.p = null; this.sala = null;
    if (this.user) this.ctx.frotas.mudouSala(this.user.id);
  }
  receber(dados, binario) {
    let lista;
    try { if (!binario) throw new Error('texto'); lista = protocolo.lerCliente(dados); } catch (e) { return this.ligacao.fechar(); }
    for (const m of lista) {
      if (++this.msgs > MAX_MSGS_SEG) return this.cortar('inundação');
      if (this.fechada) return;
      if (this.ola && !this.ritmo.permite(m.msg)) { this.ctx.contadores.ignoradas++; if (this.ritmo.abusivo) return this.cortar('ritmo'); continue; }
      try { this.tratar(m); } catch (e) { console.error('sessao', e); }
    }
  }
  cortar(motivo) { this.ctx.contadores.cortadas++; console.warn('anti-trapaça: ligação fechada (' + motivo + ')', this.user ? 'conta ' + this.user.id : 'convidado'); this.ligacao.fechar(); }
  autenticar(token) {
    const { contas, db } = this.ctx, id = contas() && contas().verificarToken(token);
    if (!id) return this.responder({ sessao: { ok: false } });
    this.aAutenticar = contas().utilizador(id).then(u => {
      if (!u || this.fechada) return;
      this.setUser({ id: u.id, username: u.username, skin: u.skin, inv: parseOwned(u.owned).inv, minions: u.minions || null, licenca: u.licenca || null, mod: !!u.mod, pontos: pontosDe(u) }); this.admin = eAdmin(u);
      if (this.p) this.sala.setFlags(this.p, this.vantagens);
      this.responder({ sessao: { ok: true } }); this.avisarPresenca();
      db().touch(u.id).catch(e => console.error('touch', e.message));
    }).catch(e => console.error('auth', e.message)).finally(() => { this.aAutenticar = null; });
  }
  tratar(m) {
    if (!this.ola) { // a primeira mensagem tem de ser o "olá" com a versão do protocolo
      if (m.msg !== 'ola') return this.ligacao.fechar();
      if (m.ola.versao !== VERSAO) { this.erro('O jogo foi atualizado. Recarrega a página.', 'versao'); return this.ligacao.terminar(); }
      this.ola = true;
      this.responder({ bemVindo: { versao: VERSAO, tickHz: this.ctx.cfg.tickHz, envioHz: this.ctx.cfg.envioHz } });
      if (this.frota) return this.ctx.frotas.chegou(this);
      if (m.ola.token) this.autenticar(m.ola.token);
      return;
    }
    if (this.frota) {
      if (!DE_CONVIDADO.has(m.msg)) return;
      if (m.msg === 'sair') { this.sairDaSala(); return this.ctx.frotas.colocar(this); } // ficou sem comida: volta como um convidado novo
    }
    const { matchmaking, db } = this.ctx, p = this.p, sala = this.sala, d = m[m.msg];
    switch (m.msg) {
      case 'autenticar': this.autenticar(d.token); break;
      case 'terminarSessao': { const u = this.user; this.setUser(null); this.admin = false; if (p) sala.setFlags(p, this.vantagens); if (u && ![...this.ctx.presenca.sessoes(u.id)].length) this.ctx.frotas.desligar(u.id); else if (u) this.ctx.frotas.mudouSala(u.id); if (u) this.ctx.presencaMudou(u.id); break; }
      case 'entrar': {
        // espera pela sessão, para entrar já com o nome e a skin da conta
        if (this.aAutenticar) { this.aAutenticar.then(() => { if (!this.fechada) this.tratar(m); }); return; }
        if (p) return;
        const r = matchmaking.procurar(d.sala), g = this.grupo && this.grupo.grupo;
        if (!r && g && g.sala === d.sala) this.ctx.grupos.naSala(g, ''); // já foi apagada
        if (!r || (r.soAdmin && !this.admin)) return this.erro('Essa sala não existe.');
        if (r.grupo && !(g && g.codigo === r.grupo)) return this.erro('Essa sala é só para o grupo.');
        if (matchmaking.cheia(r)) return this.erro('Sala cheia.');
        this.entrar(r, d.nome); break;
      }
      case 'sair': if (p) { this.sairDaSala(); this.avisarPresenca(); } break;
      case 'entrada': if (p) sala.mirar(p, limitar(d.dx, -1e5, 1e5), limitar(d.dy, -1e5, 1e5)); break;
      case 'dividir': if (p) sala.split(p); break;
      case 'ejetar': if (p) sala.eject(p); break;
      case 'ecra': if (p) { p.w = limitar(d.largura || 1920, 320, 4096); p.h = limitar(d.altura || 1080, 240, 4096); p.zoom = limitar((d.zoom || 100) / 100, ZOOM_MIN, 2); } break;
      case 'usarPoder': {
        const id = d.poder, inv = this.user && this.user.inv;
        if (p && inv && Object.hasOwn(inv, id) && inv[id] > 0 && sala.usePower(p, id)) {
          const uid = this.user.id;
          // desconta já em todos os separadores da conta, para a mesma unidade não se usar duas vezes
          for (const s of this.ctx.presenca.sessoes(uid)) if (s.user && s.user.inv && s.user.inv[id] > 0) s.user.inv[id]--;
          this.responder({ inventario: { itens: itens(this.user.inv) } });
          emFila(uid, () => db().findById(uid)
            .then(u => { const o = parseOwned(u.owned); o.inv[id] = Math.max(0, (o.inv[id] || 0) - 1); return db().updateUser(uid, { owned: packOwned(o.items, o.inv) }); })
            .then(u => this.ctx.contaMudou(uid, { inv: parseOwned(u.owned).inv }))).catch(e => console.error('pw', e.message));
        }
        break;
      }
      case 'reaparecer': if (p && !p.alive) { const n = clean(d.nome); if (n && n !== p.name) { p.name = n; sala.bc({ jogador: sala.fichaDe(p) }); } sala.spawn(p); } break;
      case 'ver': if (p && !p.alive) { p.aVer = true; p.seguir = 0; } break;
      case 'configurarSala': if (p && sala.hostId === p.id && !sala.permanente) { if (d.bots !== undefined) sala.setBots(d.bots); if (d.nivel) sala.setLevel(d.nivel); } break;
      case 'reiniciar': if (p && sala.hostId === p.id) sala.restart(); break;
      case 'servos': if (p && this.user && (this.podeBots || d.ligado === false)) this.mudarBots({ ligado: d.ligado, modo: d.modo }).catch(e => console.error('bots', e.message)); break;
      case 'ping': this.responder({ pong: { n: d.n } }); break;
      case 'grupoCriar': this.avisoGrupo(this.ctx.grupos.criar(this, d.nome || (this.user && this.user.username))); break;
      case 'grupoEntrar':
        // espera pela sessão, para aparecer no grupo com o nome da conta
        if (this.aAutenticar) { this.aAutenticar.then(() => { if (!this.fechada) this.tratar(m); }); return; }
        this.avisoGrupo(this.ctx.grupos.entrar(this, d.codigo, d.nome || (this.user && this.user.username), d.chave)); break;
      case 'grupoSair': this.ctx.grupos.sair(this); break;
      case 'grupoIniciar': this.iniciarGrupo(d); break;
    }
  }
  // bots ligados: vão contigo para a sala do grupo; nas outras param
  async botsNaSala(sala) {
    const { frotas } = this.ctx, { id } = this.user;
    if (sala.grupo) { if (!frotas.de(id)) await this.mudarBots({ ligado: true }); return; }
    if (frotas.donoDe(id)) return; // noutro separador está na sala do grupo
    await this.mudarBots({ ligado: false }); this.erro('Bots parados: só entram na sala de um grupo.', 'bots');
  }
  criador() { return this.ligacao.ipFiavel ? this.ligacao.ip : ''; }
  avisoGrupo(erro) { if (erro) this.erro(erro, 'grupo'); }
  // o líder leva o grupo: cada membro presente sai de onde está e entra na mesma sala
  iniciarGrupo({ modo, privada, nivel }) {
    const { grupos, matchmaking } = this.ctx;
    if (!grupos.eLider(this)) return this.avisoGrupo('Só o líder pode começar.');
    const rapida = modo === 'relampago', { grupo } = this.grupo;
    const sala = privada ? matchmaking.criar({ grupo: grupo.codigo, level: nivel, modo: rapida ? 'relampago' : 'classico', criador: this.criador() }) : matchmaking.procurar(rapida ? RAPIDA : 'GERAL');
    if (!sala) return this.avisoGrupo('Servidor cheio de salas. Tenta mais tarde.');
    // o líder entra primeiro, para ser o anfitrião da sala nova
    const membros = [this.grupo.m, ...grupo.membros.filter(m => m !== this.grupo.m)];
    for (const m of membros) {
      const s = m.sessao; if (!s || s.sala === sala) continue;
      if (matchmaking.cheia(sala)) { s.erro('Sala cheia.', 'grupo'); continue; }
      s.sairDaSala(); s.entrar(sala, m.nome);
    }
    grupos.naSala(grupo, privada ? sala.code : '');
  }
  // fim de uma vida numa conta: estatísticas e moedas; na Sala Geral conta também para as missões do dia
  async gravarVida(db, id, st) {
    const coins = await db.addGame(id, st);
    if (coins == null) return; // a conta foi eliminada entretanto
    if (this.user && this.user.id === id) { // só avisa quando sobe de nível
      const pontos = this.user.pontos + st.peak, subiu = nivelDePontos(pontos) > nivelDePontos(this.user.pontos); this.user.pontos = pontos;
      if (subiu) this.ctx.contaMudou(id, { pontos });
    }
    if (st.coins && coins != null) this.ctx.contaMudou(id, { coins, won: st.coins });
    if (!st.geral) return;
    const u = await emFila(id, () => db.missoes(id, e => ({ estado: missoes.juntar(e, dayOf(), st) })));
    if (u) this.ctx.contaMudou(id, { missions: u.missions });
  }
  entrar(sala, nome, dono = 0) {
    this.sala = sala; this.entrouEm = Date.now(); this.p = sala.addHuman((s, f) => this.send(s, f), nome || (this.user && this.user.username), this.user ? this.user.skin : '', dono, { flags: this.vantagens, nivel: this.user ? nivelDePontos(this.user.pontos) : 0 });
    if (this.frota) return;
    this.p.onEnd = st => { const u = this.user, db = this.ctx.db(); if (u && db) this.gravarVida(db, u.id, st).catch(e => console.error('stats', e.message)); };
    if (this.podeBots && this.user.minions && this.user.minions.on) this.botsNaSala(sala).catch(e => console.error('bots', e.message));
    if (this.user) this.ctx.frotas.mudouSala(this.user.id);
    this.avisarPresenca();
  }
}
const itens = inv => Object.entries(inv).map(([poder, quantidade]) => ({ poder, quantidade }));
