// Motor de jogo autoritativo. Uma instância de Room = uma arena: estado, física, colisões, massa, vírus e comida.
// Os bots, os poderes e a vista de cada jogador estão em módulos à parte (acrescentados no fim).
import { CFG, GS, rad, speedOf, clamp, MAX_BOTS, FROTA, LEVELS, mergeDelay, NAMES, clean, coinsFor, LIMITE_ACAO, LIMITE_MACROS } from './constantes.js';
import { criarRng } from './rng.js';
import { bots } from './bots.js';
import { poderes } from './poderes.js';
import { vista } from './vista.js';
import { MODOS, nomeDoModo } from './modos.js';

export class Room {
  constructor(code, o = {}) {
    // relógio próprio (ms de jogo) e gerador com semente: a simulação não depende do relógio do servidor
    this.agora = 1e6; this.seed = (o.seed === undefined ? (Math.random() * 4294967296) : o.seed) >>> 0; this.rnd = criarRng(this.seed);
    this.codificar = o.codificar || (m => m); // formato de rede, injetado pelo nó de jogo (nos testes ficam os objetos)
    this.skins = o.skins || []; this.pub = !!o.pub; this.level = Object.hasOwn(LEVELS, o.level || '') ? o.level : 'normal'; this.code = code; this.isDefault = !!o.isDefault; this.permanente = this.isDefault || !!o.permanente; this.hostId = null;
    // salas permanentes (Geral e Rápida): sem anfitrião; só a Geral (isDefault) dá moedas
    this.modo = nomeDoModo(o.modo); this.regras = MODOS[this.modo]; this.fimEm = 0; this.pausaAte = 0; // partidas por tempo
    this.maxBots = o.maxBots || MAX_BOTS; // só a sala de testes de carga vai além do máximo normal
    this.botTarget = clamp(Math.floor(o.bots == null ? 18 : o.bots), 0, this.maxBots);
    this.players = new Map(); this.grid = new Map(); this.pCount = 0;
    this.viruses = []; this.ejects = []; this.all = []; this.vTarget = CFG.VIRUSES; // número de vírus, sempre igual
    this.nid = 1; this.tickN = 0; this.shell = null; this.shellT = CFG.SHELL_FIRST; this.shoal = []; this.nets = []; this.lbMsg = null; this.emptySince = Date.now();
    this.fill(); this.setBots(this.botTarget, true); this.acertarRelogio();
  }
  acertarRelogio() { this.pausaAte = 0; this.fimEm = this.regras.duracao ? this.agora + this.regras.duracao * 1000 : 0; }
  // segundos que faltam na partida (null nos modos sem fim; 0 durante os resultados)
  restante(now = this.agora) { if (this.pausaAte) return 0; return this.fimEm ? Math.max(0, Math.ceil((this.fimEm - now) / 1000)) : null; }
  setLevel(l) { if (Object.hasOwn(LEVELS, l)) { this.level = l; this.bc({ estadoSala: { nivel: l } }); } }
  humans() { let n = 0; for (const p of this.players.values()) if (!p.bot && !p.owner) n++; return n; } // pessoas (os convidados de uma frota não contam)
  ocupados() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; } // lugares ocupados: pessoas e bots de contas (os NPC não contam)
  bc(obj, except) { const s = this.codificar(obj); for (const p of this.players.values()) if (!p.bot && !p.owner && p !== except) p.send(s, true); } // os convidados de uma frota dispensam avisos
  ctl(p, obj) { if (!p.bot) p.send(this.codificar(obj), true); }
  // macros e zoom livre são de cada jogador (contas com Mod); só ele fica a saber
  setFlags(p, { macros, zoomLivre }) {
    if (p.flags.macros === macros && p.flags.zoomLivre === zoomLivre) return;
    p.flags = { macros, zoomLivre }; this.ctl(p, { estadoSala: { macros, zoomLivre } });
  }
  // fichas por ação: tolera uma rajada curta (atrasos de rede) mas limita o ritmo médio
  podeAgir(p, acao, now) {
    const [cada, rajada] = (p.flags.macros ? LIMITE_MACROS : LIMITE_ACAO)[acao];
    const f = p.fichas[acao] || (p.fichas[acao] = { n: rajada, t: now });
    f.n = Math.min(rajada, f.n + Math.max(0, now - f.t) / cada); f.t = Math.max(f.t, now);
    if (f.n < 1) return false; f.n -= 1; return true;
  }
  modoDaFrota(p) { const o = this.players.get(p.owner); return (o && o.modoBots) || ''; }
  fichaDe(p) { return { id: p.id, nome: p.name, matiz: p.hue, skin: p.skin, nivel: p.nivel }; }
  // o jogador aponta para (dx, dy) a partir do centro das suas células
  mirar(p, dx, dy) {
    if (p.cells.length) { let x = 0, y = 0; for (const c of p.cells) { x += c.x; y += c.y; } p.cx = x / p.cells.length; p.cy = y / p.cells.length; }
    p.tx = p.cx + dx; p.ty = p.cy + dy;
  }
  // ---------- mundo ----------
  fill() {
    this.grid.clear(); this.pCount = 0; this.viruses = []; this.ejects = [];
    for (let i = 0; i < CFG.PELLETS * this.regras.comida; i++) this.addPellet();
    for (let i = 0; i < CFG.VIRUSES; i++) this.addVirus();
  }
  addPellet() {
    const pe = { id: this.nid++, x: 20 + this.rnd() * (CFG.W - 40), y: 20 + this.rnd() * (CFG.H - 40), col: (this.rnd() * 12) | 0 };
    const k = Math.floor(pe.x / GS) * 100 + Math.floor(pe.y / GS);
    let s = this.grid.get(k); if (!s) this.grid.set(k, (s = new Set())); s.add(pe); this.pCount++;
  }
  eachPellet(x0, y0, x1, y1, fn) {
    const gx0 = Math.max(0, Math.floor(x0 / GS)), gx1 = Math.min(Math.floor(CFG.W / GS), Math.floor(x1 / GS));
    const gy0 = Math.max(0, Math.floor(y0 / GS)), gy1 = Math.min(Math.floor(CFG.H / GS), Math.floor(y1 / GS));
    for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
      const s = this.grid.get(gx * 100 + gy); if (s) for (const pe of s) fn(pe, s);
    }
  }
  addVirus(x, y, bx = 0, by = 0) {
    if (x === undefined) { x = 300 + this.rnd() * (CFG.W - 600); y = 300 + this.rnd() * (CFG.H - 600); }
    this.viruses.push({ id: this.nid++, x, y, m: CFG.V_MASS, bx, by });
  }
  newCell(p, x, y, m) { const c = { id: this.nid++, p, x, y, m, bx: 0, by: 0, merge: 0, dead: false }; p.cells.push(c); return c; }
  // ---------- jogadores ----------
  makePlayer(name, bot, send, skin) {
    const p = { id: this.nid++, name, skin: skin || '', hue: (this.rnd() * 360) | 0, bot, send, owner: 0, nivel: 0, flags: { macros: false, zoomLivre: false }, alive: false, cells: [], tx: 0, ty: 0, w: 1920, h: 1080,
      cx: CFG.W / 2, cy: CFG.H / 2, known: new Set(), zoom: 1, fichas: {}, lastSplit: 0, lastEject: 0, respawnAt: 0, peak: 0, nextThink: 0, wander: null, wanderAt: 0, killer: '', cd: {}, fx: { net: 0, turbo: 0, shield: 0, magnet: 0 } };
    this.players.set(p.id, p); return p;
  }
  // dados: { flags, nivel } da conta. owner: id do jogador dono, se for um convidado da frota dele
  addHuman(send, name, skin, owner = 0, dados = {}) {
    if (!owner && this.regras.duracao && !this.humans()) this.novaRonda(); // sala parada: quem chega começa uma partida inteira
    const p = this.makePlayer(clean(name) || 'Peixe', false, send, skin); p.owner = owner; Object.assign(p, dados);
    if (!owner && this.hostId === null && !this.permanente) this.hostId = p.id;
    this.ctl(p, { entrou: { id: p.id, sala: this.code, publica: this.pub, nivel: this.level, largura: CFG.W, altura: CFG.H, anfitriao: this.hostId || 0, bots: this.botTarget, geral: this.permanente,
      jogadores: owner ? [] : [...this.players.values()].map(q => this.fichaDe(q)), macros: p.flags.macros, zoomLivre: p.flags.zoomLivre, modo: this.modo, restante: this.restante() ?? 0 } });
    this.bc({ jogador: this.fichaDe(p) }, p);
    this.spawn(p); return p;
  }
  removePlayer(id) {
    const p = this.players.get(id); if (!p) return;
    if (p.alive) this.endLife(p, this.agora, false);
    this.players.delete(id); this.bc({ jogadorSaiu: { id } });
    if (this.hostId === id) { this.hostId = null; if (!this.permanente) for (const q of this.players.values()) if (!q.bot && !q.owner) { this.hostId = q.id; break; } this.bc({ estadoSala: { anfitriao: this.hostId || 0, bots: this.botTarget } }); }
    if (this.humans() === 0) this.emptySince = Date.now();
  }
  setBots(n, silent) {
    this.botTarget = clamp(Math.floor(+n || 0), 0, this.maxBots);
    let bots = [...this.players.values()].filter(p => p.bot);
    while (bots.length < this.botTarget) {
      const sk = this.skins.length && this.rnd() < 0.6 ? this.skins[(this.rnd() * this.skins.length) | 0] : '';
      const p = this.makePlayer(NAMES[(this.rnd() * NAMES.length) | 0], true, null, sk);
      bots.push(p); this.spawn(p); if (!silent) this.bc({ jogador: this.fichaDe(p) });
    }
    while (bots.length > this.botTarget) { const p = bots.pop(); this.players.delete(p.id); if (!silent) this.bc({ jogadorSaiu: { id: p.id } }); }
    if (!silent) this.bc({ estadoSala: { anfitriao: this.hostId || 0, bots: this.botTarget } });
  }
  restart() {
    this.fill(); this.shell = null; this.shellT = CFG.SHELL_FIRST; this.shoal = []; this.nets = []; this.acertarRelogio();
    const now = this.agora;
    for (const p of this.players.values()) { if (p.alive) this.endLife(p, now, false); p.cells = []; p.alive = false; this.spawn(p); }
    this.bc({ reinicio: {} });
  }
  novaRonda() { this.restart(); }
  // fim do tempo: resultados para todos, pausa, e depois começa outra partida
  acabarPartida(now) {
    const linhas = [...this.players.values()]
      .map(p => ({ p, massa: p.alive ? Math.floor(p.cells.reduce((s, c) => s + c.m, 0)) : 0 }))
      .sort((a, b) => b.massa - a.massa || (b.p.peak || 0) - (a.p.peak || 0));
    const lugares = linhas.slice(0, 10).map(({ p, massa }) => ({ id: p.id, nome: p.name, massa }));
    linhas.forEach(({ p, massa }, i) => this.ctl(p, { fimPartida: { lugares, posicao: i + 1, jogadores: linhas.length, massa, pico: Math.floor(p.peak || 0), comidos: p.eaten || 0, intervalo: this.regras.intervalo } }));
    for (const p of this.players.values()) if (p.alive) this.endLife(p, now, false);
    this.pausaAte = now + this.regras.intervalo * 1000;
  }
  spawn(p, now = this.agora) {
    const m0 = p.owner ? FROTA.MASSA : this.regras.massaInicial;
    let best = null, bd = -Infinity;
    for (let i = 0; i < 8; i++) {
      const x = 200 + this.rnd() * (CFG.W - 400), y = 200 + this.rnd() * (CFG.H - 400);
      let md = 1e9; for (const c of this.all) { if (c.dead) continue; const d = Math.hypot(c.x - x, c.y - y) - rad(c.m); if (d < md) md = d; }
      // quem começa já quase do tamanho de rebentar não pode nascer ao pé de um ouriço
      if (m0 > CFG.V_MASS) for (const v of this.viruses) { const d = Math.hypot(v.x - x, v.y - y) - rad(v.m) - 400; if (d < md) md = d; }
      if (md > bd) { bd = md; best = [x, y]; }
    }
    p.cd = {}; p.cells = []; p.fx.net = p.fx.turbo = p.fx.shield = p.fx.magnet = 0; const c = this.newCell(p, best[0], best[1], m0);
    p.alive = true; p.aVer = false; p.seguir = 0; p.tx = c.x; p.ty = c.y; p.cx = c.x; p.cy = c.y; p.peak = m0; p.killer = ''; p.eaten = 0; p.born = now; p.lastSplit = now; p.fichas = { dividir: { n: 0, t: now } }; this.all.push(c);
  }
  die(p, now) {
    p.alive = false;
    if (p.bot) p.respawnAt = now + 3000 + this.rnd() * 4000;
    else { this.ctl(p, { morte: { por: p.killer, pico: Math.floor(p.peak), segundos: Math.round((now - (p.born || now)) / 1000), comidos: p.eaten || 0, moedas: this.isDefault ? coinsFor(p.peak, p.eaten) : undefined } }); this.endLife(p, now, true); }
  }
  // Fim de uma vida (morte, sair da sala, recomeçar): avisa quem estiver à escuta (estatísticas da conta).
  endLife(p, now, died) {
    if (p.bot || !p.onEnd || !p.born) return;
    const st = { died, secs: Math.round((now - p.born) / 1000), eaten: p.eaten || 0, peak: Math.floor(p.peak || 0), coins: this.isDefault ? coinsFor(p.peak, p.eaten) : 0, geral: this.isDefault }; p.born = 0;
    try { p.onEnd(st); } catch (e) { console.error('onEnd', e.message); }
  }
  split(p, now = this.agora) {
    if (this.pausaAte || !p.alive || now < p.fx.net || !this.podeAgir(p, 'dividir', now)) return; p.lastSplit = now;
    for (const c of [...p.cells].sort((a, b) => b.m - a.m)) {
      if (p.cells.length >= CFG.MAX_CELLS) break; if (c.m < CFG.MIN_SPLIT) continue;
      c.m /= 2; let dx = p.tx - c.x, dy = p.ty - c.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const n = this.newCell(p, c.x, c.y, c.m), v = 600 + 4 * rad(c.m);
      n.bx = dx * v; n.by = dy * v; n.merge = c.merge = now + mergeDelay(c.m);
    }
  }
  eject(p, now = this.agora) {
    if (this.pausaAte || !p.alive || now < p.fx.net || !this.podeAgir(p, 'ejetar', now)) return; p.lastEject = now;
    for (const c of p.cells) {
      if (c.m < CFG.MIN_EJECT) continue; c.m -= CFG.EJ_LOSS; const r = rad(c.m);
      let dx = p.tx - c.x, dy = p.ty - c.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      this.ejects.push({ id: this.nid++, x: c.x + dx * r, y: c.y + dy * r, m: CFG.EJ_MASS, bx: dx * CFG.EJ_SPEED, by: dy * CFG.EJ_SPEED, hue: p.hue, born: now, o: p.id, dead: false });
    }
    if (this.ejects.length > 1500) this.ejects.splice(0, this.ejects.length - 1500);
  }
  pop(c, v, now) {
    const p = c.p, slots = CFG.MAX_CELLS - p.cells.length;
    if (slots <= 0) { c.m = Math.min(CFG.MAX_MASS, c.m + v.m); return; }
    const k = Math.min(slots, 14, Math.max(1, Math.floor(c.m * 0.5 / 18))), pm = c.m * 0.5 / k;
    c.m -= pm * k; c.merge = now + mergeDelay(c.m);
    for (let i = 0; i < k; i++) {
      const a = this.rnd() * 6.2832, n = this.newCell(p, c.x, c.y, pm);
      n.bx = Math.cos(a) * 700; n.by = Math.sin(a) * 700; n.merge = now + mergeDelay(pm);
    }
  }
  // ---------- simulação ----------
  step(dt) {
    this.agora += dt * 1000; const now = this.agora, W = CFG.W, H = CFG.H; this.tickN++;
    if (this.pausaAte) { if (now >= this.pausaAte) this.novaRonda(); return; } // resultados no ecrã: tudo parado
    if (this.fimEm && now >= this.fimEm) return this.acabarPartida(now);
    this.pensarBots(now);
    const all = this.all; all.length = 0; const f = Math.exp(-4.5 * dt);
    for (const p of this.players.values()) {
      if (!p.alive) continue; const cs = p.cells;
      for (const c of cs) {
        const r = rad(c.m), dx = p.tx - c.x, dy = p.ty - c.y, d = Math.hypot(dx, dy);
        const frozen = now < p.fx.net; if (frozen) c.bx = c.by = 0;
        if (d > 1 && !frozen) { const sp = speedOf(r) * Math.min(1, d / 40) * dt * (now < p.fx.turbo ? CFG.TURBO_MULT : 1); c.x += dx / d * sp; c.y += dy / d * sp; }
        if (c.bx || c.by) { c.x += c.bx * dt; c.y += c.by * dt; c.bx *= f; c.by *= f; if (Math.abs(c.bx) + Math.abs(c.by) < 8) c.bx = c.by = 0; }
        if (c.m > 22) c.m -= c.m * 0.002 * dt;
        const rr = rad(c.m); c.x = clamp(c.x, rr * 0.6, W - rr * 0.6); c.y = clamp(c.y, rr * 0.6, H - rr * 0.6);
        all.push(c);
      }
      // separação / união das células do mesmo jogador
      for (let i = 0; i < cs.length; i++) {
        const a = cs[i]; if (a.dead) continue;
        for (let j = i + 1; j < cs.length; j++) {
          const b = cs[j]; if (b.dead) continue;
          let dx = b.x - a.x, dy = b.y - a.y; const d = Math.hypot(dx, dy) || 0.01, ra = rad(a.m), rb = rad(b.m);
          if (now < a.merge || now < b.merge) {
            const ov = ra + rb - d;
            if (ov > 0) { let nx = dx / d, ny = dy / d; if (d < 0.5) { const an = this.rnd() * 6.2832; nx = Math.cos(an); ny = Math.sin(an); }
              const ta = b.m / (a.m + b.m), tb = a.m / (a.m + b.m);
              a.x -= nx * ov * ta * 0.5; a.y -= ny * ov * ta * 0.5; b.x += nx * ov * tb * 0.5; b.y += ny * ov * tb * 0.5; }
          } else if (d < Math.max(ra, rb) * 0.75) {
            const big = a.m >= b.m ? a : b, sm = big === a ? b : a;
            big.m = Math.min(CFG.MAX_MASS, big.m + sm.m); sm.dead = true; if (sm === a) break;
          }
        }
      }
    }
    // pellets
    for (const c of all) {
      if (c.dead) continue; const r = (rad(c.m) - 4) * (now < c.p.fx.magnet ? CFG.MAGNET_MULT : 1), r2 = r * r;
      this.eachPellet(c.x - r, c.y - r, c.x + r, c.y + r, (pe, s) => {
        const dx = pe.x - c.x, dy = pe.y - c.y;
        if (dx * dx + dy * dy < r2) { s.delete(pe); this.pCount--; c.m = Math.min(CFG.MAX_MASS, c.m + 1); }
      });
    }
    // massa ejetada: movimento, ser comida, alimentar vírus
    for (const e of this.ejects) {
      if (e.bx || e.by) { e.x += e.bx * dt; e.y += e.by * dt; e.bx *= f; e.by *= f; if (Math.abs(e.bx) + Math.abs(e.by) < 8) e.bx = e.by = 0; }
      e.x = clamp(e.x, 10, W - 10); e.y = clamp(e.y, 10, H - 10);
      for (const v of this.viruses) {
        const dx = e.x - v.x, dy = e.y - v.y, vr = rad(v.m);
        if (dx * dx + dy * dy < vr * vr) {
          e.dead = true; v.m += e.m;
          if (v.m >= CFG.V_MAX) {
            v.m = CFG.V_MASS; let d = Math.hypot(e.bx, e.by) || 1; let ux = e.bx / d, uy = e.by / d;
            if (!e.bx && !e.by) { const a = this.rnd() * 6.28; ux = Math.cos(a); uy = Math.sin(a); }
            // o vírus alimentado fica e sai um vírus novo, que conta para o total (pode passar de vTarget; só se repõem vírus quando há menos)
            this.addVirus(v.x, v.y, ux * CFG.V_SHOOT, uy * CFG.V_SHOOT);
          }
          break;
        }
      }
      if (e.dead) continue;
      for (const c of all) {
        if (c.dead || c.m < e.m * 1.25 || (c.p.id === e.o && now - e.born < 250)) continue;
        const r = rad(c.m) - 10, dx = e.x - c.x, dy = e.y - c.y;
        if (r > 0 && dx * dx + dy * dy < r * r) { c.m = Math.min(CFG.MAX_MASS, c.m + e.m); e.dead = true; break; }
      }
    }
    this.ejects = this.ejects.filter(e => !e.dead);
    // vírus: movimento e explosão de células
    for (const v of this.viruses) {
      if (v.bx || v.by) { v.x = clamp(v.x + v.bx * dt, 100, W - 100); v.y = clamp(v.y + v.by * dt, 100, H - 100); v.bx *= f; v.by *= f; if (Math.abs(v.bx) + Math.abs(v.by) < 8) v.bx = v.by = 0; }
      const vr = rad(v.m);
      for (const c of all) {
        if (c.dead || (c.m <= v.m * 1.33 && !(c.m >= FROTA.FARM && c.p.owner && this.modoDaFrota(c.p) === 'farm'))) continue;
        const lim = rad(c.m) - vr * 0.4, dx = c.x - v.x, dy = c.y - v.y;
        if (lim > 0 && dx * dx + dy * dy < lim * lim) { this.pop(c, v, now); v.dead = true; break; }
      }
    }
    this.viruses = this.viruses.filter(v => !v.dead);
    // células de jogadores diferentes: quem come quem
    const n = all.length;
    for (let i = 0; i < n; i++) {
      const a = all[i]; if (a.dead) continue;
      for (let j = i + 1; j < n; j++) {
        const b = all[j]; if (b.dead || a.p === b.p) continue;
        const big = b.m > a.m ? b : a, sm = big === a ? b : a;
        // convidados de uma frota: nunca comem o dono nem uns aos outros (o dono come-os pelas regras normais)
        if (big.p.owner && (big.p.owner === sm.p.id || sm.p.owner === big.p.owner)) continue;
        if (big.m <= sm.m * 1.25 || now < sm.p.fx.shield) continue;
        const dx = a.x - b.x, dy = a.y - b.y, lim = rad(big.m) - rad(sm.m) * 0.4;
        if (lim > 0 && dx * dx + dy * dy < lim * lim) {
          big.m = Math.min(CFG.MAX_MASS, big.m + sm.m); sm.dead = true; sm.p.killer = big.p.name; big.p.eaten = (big.p.eaten || 0) + 1; if (sm === a) break;
        }
      }
    }
    // limpeza, morte, pontuação
    all.length = 0; const needLb = this.tickN % 25 === 0, rows = [];
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      p.cells = p.cells.filter(c => !c.dead);
      if (!p.cells.length) { this.die(p, now); continue; }
      let tot = 0; for (const c of p.cells) { all.push(c); tot += c.m; }
      if (tot > p.peak) p.peak = tot; if (needLb) rows.push([p.id, p.name, Math.floor(tot)]);
    }
    if (needLb) { rows.sort((a, b) => b[2] - a[2]); this.ranks = new Map(rows.map((r, i) => [r[0], i + 1])); this.lbMsg = { lugares: rows.slice(0, 10).map(([id, nome, massa]) => ({ id, nome, massa })), jogadores: this.players.size }; }
    this.passoRedes(dt, all, now);
    this.passoConcha(dt, all, now);
    // reposição
    for (let k = Math.min(CFG.PELLETS * this.regras.comida - this.pCount, 10 * this.regras.comida); k > 0; k--) this.addPellet();
    while (this.viruses.length < this.vTarget) this.addVirus(); // explodiu um → aparece logo outro
  }
}
Object.assign(Room.prototype, bots, poderes, vista);
