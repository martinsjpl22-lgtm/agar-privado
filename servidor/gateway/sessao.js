// Gateway: uma sessão por ligação. Valida o que o cliente pede e encaminha para as contas, as salas ou o jogo.
import { clean } from '../jogo/constantes.js';
import { parseOwned, packOwned } from '../contas/catalogo.js';
import { eAdmin } from '../contas/papeis.js';

const MAX_MSGS_SEG = 150;

export class Sessao {
  constructor(ligacao, ctx) {
    this.ligacao = ligacao; this.ctx = ctx; this.sala = null; this.p = null; this.user = null; this.admin = false; this.msgs = 0; this.fechada = false;
    ligacao.aoMensagem = dados => this.receber(dados);
    ligacao.aoFechar = () => this.encerrar();
    ctx.sessoes.add(this);
  }
  send(dados, force) { return this.ligacao.enviar(dados, { descartavel: !force }); }
  responder(obj) { this.send(JSON.stringify(obj), true); }
  err(m) { this.responder({ t: 'err', m }); }
  setUser(u) {
    if (this.user) this.ctx.presenca.sair(this.user.id, this);
    this.user = u;
    if (u) this.ctx.presenca.entrar(u.id, this);
  }
  avisarPresenca() { if (this.user) this.ctx.presencaMudou(this.user.id); }
  encerrar() {
    if (this.fechada) return; this.fechada = true; this.ctx.sessoes.delete(this);
    this.sairDaSala();
    const u = this.user; this.setUser(null); if (u) this.ctx.presencaMudou(u.id);
  }
  sairDaSala() { if (this.sala && this.p) this.sala.removePlayer(this.p.id); this.p = null; this.sala = null; }
  receber(dados) {
    if (++this.msgs > MAX_MSGS_SEG) return this.ligacao.fechar();
    let m; try { m = JSON.parse(dados.toString()); } catch (e) { return; }
    try { this.tratar(m); } catch (e) { console.error('sessao', e); }
  }
  tratar(m) {
    const { matchmaking, contas, db } = this.ctx, p = this.p, sala = this.sala;
    const num = v => (Number.isFinite(+v) ? Math.max(-1e5, Math.min(1e5, +v)) : 0);
    switch (m.t) {
      case 'auth': {
        const id = contas() && contas().verificarToken(m.token);
        if (!id) return this.responder({ t: 'autherr' });
        contas().utilizador(id).then(u => {
          if (!u || this.fechada) return;
          this.setUser({ id: u.id, username: u.username, skin: u.skin, inv: parseOwned(u.owned).inv }); this.admin = eAdmin(u);
          this.responder({ t: 'authok' }); this.avisarPresenca();
          db().touch(u.id).catch(e => console.error('touch', e.message));
        }).catch(e => console.error('auth', e.message));
        break;
      }
      case 'logout': { const u = this.user; this.setUser(null); if (this.admin && p) sala.setMinions(p, false); this.admin = false; if (u) this.ctx.presencaMudou(u.id); break; }
      case 'join': {
        if (p) return;
        let r;
        if (m.create) {
          r = matchmaking.criar({ bots: m.bots, pub: m.pub, level: m.level });
          if (!r) return this.err('Servidor cheio de salas. Tenta mais tarde.');
        } else {
          r = matchmaking.procurar(m.room);
          if (!r) return this.err('Essa sala não existe.');
        }
        if (matchmaking.cheia(r)) return this.err('Sala cheia.');
        this.entrar(r, m.name); break;
      }
      case 'pw': {
        const id = String(m.id), inv = this.user && this.user.inv;
        if (p && sala && inv && inv[id] > 0 && sala.usePower(p, id)) {
          inv[id]--; const uid = this.user.id; this.responder({ t: 'inv', inv });
          db().findById(uid).then(u => { const o = parseOwned(u.owned), cur = Math.max(0, (o.inv[id] || 0) - 1); o.inv[id] = cur; return db().updateUser(uid, { owned: packOwned(o.items, o.inv) }); })
            .then(u => this.ctx.contaMudou(uid, { inv: parseOwned(u.owned).inv })).catch(e => console.error('pw', e.message));
        }
        break;
      }
      case 'rooms': this.responder({ t: 'rooms', list: matchmaking.publicas() }); break;
      case 'm': if (p) { p.tx = num(m.x); p.ty = num(m.y); } break;
      case 'sp': if (p) sala.split(p); break;
      case 'w': if (p) sala.eject(p); break;
      case 'v': if (p) { p.w = Math.max(320, Math.min(4096, +m.w || 1920)); p.h = Math.max(240, Math.min(4096, +m.h || 1080)); } break;
      case 'respawn': if (p && !p.alive) { const n = clean(m.name); if (n && n !== p.name) { p.name = n; sala.bc({ t: 'pl', p: [p.id, p.name, p.hue, p.skin] }); } sala.spawn(p); } break;
      case 'cfg': if (p && sala.hostId === p.id && !sala.isDefault) { if (m.bots !== undefined) sala.setBots(m.bots); if (m.level) sala.setLevel(String(m.level)); } break;
      case 'restart': if (p && sala.hostId === p.id) sala.restart(); break;
      case 'minions': if (p && this.admin) this.responder({ t: 'minions', ...sala.setMinions(p, m.on === undefined ? null : !!m.on, String(m.mode || '')) }); break;
      case 'leave': if (p) { this.sairDaSala(); this.avisarPresenca(); } break;
    }
  }
  entrar(sala, nome) {
    this.sala = sala; this.p = sala.addHuman((s, f) => this.send(s, f), nome || (this.user && this.user.username), this.user ? this.user.skin : '');
    this.p.onEnd = st => { const u = this.user, db = this.ctx.db(); if (u && db) db.addGame(u.id, st).then(coins => { if (st.coins && coins != null) this.ctx.contaMudou(u.id, { coins, won: st.coins }); }).catch(e => console.error('stats', e.message)); };
    this.avisarPresenca();
  }
}
