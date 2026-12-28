'use strict';
const { criarRng } = require('./rng');
// Motor de jogo autoritativo (servidor). Uma instância de Room = uma arena.
// Arena: a célula no máximo (MAX_MASS 22 500 → raio 1500) ocupa 1/16 da área (π·1500² ≈ 10 600² / 16).
// Comida e vírus escalam com a área (antes: 7000², 1400 e 18) para manter a mesma densidade.
const CFG = { W: 10600, H: 10600, PELLETS: 3200, VIRUSES: 41, START: 40, MAX_CELLS: 16,
  MIN_SPLIT: 36, MIN_EJECT: 35, EJ_LOSS: 16, EJ_MASS: 12, MAX_MASS: 22500, V_MASS: 100, V_MAX: 150, EJ_SPEED: 1200, V_SHOOT: 1400,
  NET_SPEED: 1100, NET_RANGE: 800, NET_TIME: 5000, TURBO_TIME: 4000, TURBO_MULT: 1.8, SHIELD_TIME: 4000, MAGNET_TIME: 8000, MAGNET_MULT: 2.2,
  SHELL_FIRST: 20, SHELL_EVERY: 60, SHOAL_N: 100, SHOAL_M: 6, SHOAL_LIFE: 40, SHOAL_SPEED: 420 };
const GS = 200;
const rad = m => 10 * Math.sqrt(m);
const speedOf = r => 1135 * Math.pow(r, -0.439);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// Bots escalados com a área da arena (×2,3 desde 7000²): defeito 18, máximo 115.
const MAX_BOTS = 115;
// Bots do administrador ("servos"): jogam com as mesmas regras dos outros (comem comida e bolhas, podem ser comidos),
// mas nunca comem o dono nem uns aos outros, e obedecem ao dono. feed: giram onde estão a soltar massa até ficarem vazios e saem;
// track: vão ter com o dono e dividem-se para dentro dele (se o dono for pequeno, primeiro dão-lhe comida); shooter: alimentam um vírus para o disparar contra quem está perto;
// farm: atiram-se aos vírus e explodem (os pedaços pequenos vão ter com o dono).
// Nascem em sítios aleatórios de toda a arena e há sempre 40: quando um morre ou sai, entra outro.
const MINION = { N: 40, MASS: 100, THINK: 110, MODES: ['feed', 'track', 'shooter', 'farm'] };
// nível dos bots: tempo de reação, alcance de visão, limiar de fuga, divisões e perseguição
const LEVELS = { facil: { ev: [380, 260], rg: 0.6, thr: 1.2, split: false, chase: 0.5 }, normal: { ev: [120, 100], rg: 1, thr: 0.3, split: true, chase: 1 }, dificil: { ev: [70, 50], rg: 1.5, thr: 0.15, split: true, chase: 1 } };
const POWER_CD = { rede: 25000, jato: 20000, bolha: 40000, iman: 30000, concha: 60000 };
const mergeDelay = m => 12000 + m * 20;
const NAMES = ['Nemo','Dory','Bolha','Coral','Tubarão','Mini','Polvo','Zé','Concha','Maré','Kiko','Lumi','Rex','Onda','Tigre','Pipoca','Pérola','Lince','Bacalhau','Sardinha','Fado','Atum','Robalo','Garoupa','Baleia','Golfinho','Caranguejo','Estrela','Faísca','Ciclone'];
const clean = n => String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 15);

// Moedas ganhas numa vida (só na Sala Geral): 1 por cada 100 pontos acima dos 40 iniciais + 1 por peixe comido, até 100.
const coinsFor = (peak, eaten) => Math.min(100, Math.floor(Math.max(0, (peak || 0) - 40) / 100) + (eaten || 0));
class Room {
  constructor(code, o = {}) {
    // relógio próprio (ms de jogo) e gerador com semente: a simulação não depende do relógio do servidor
    this.agora = 1e6; this.seed = (o.seed === undefined ? (Math.random() * 4294967296) : o.seed) >>> 0; this.rnd = criarRng(this.seed);
    this.skins = o.skins || []; this.pub = !!o.pub; this.level = LEVELS[o.level] ? o.level : 'normal'; this.code = code; this.isDefault = !!o.isDefault; this.hostId = null;
    this.botTarget = clamp(Math.floor(o.bots == null ? 18 : o.bots), 0, MAX_BOTS);
    this.players = new Map(); this.grid = new Map(); this.pCount = 0;
    this.viruses = []; this.ejects = []; this.all = []; this.vTarget = CFG.VIRUSES; // número de vírus, sempre igual
    this.nid = 1; this.tickN = 0; this.shell = null; this.shellT = CFG.SHELL_FIRST; this.shoal = []; this.nets = []; this.lbMsg = null; this.emptySince = Date.now();
    this.fill(); this.setBots(this.botTarget, true);
  }
  setLevel(l) { if (LEVELS[l]) { this.level = l; this.bc({ t: 'lvl', level: l }); } }
  humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }
  bc(obj, except) { const s = JSON.stringify(obj); for (const p of this.players.values()) if (!p.bot && p !== except) p.send(s, true); }
  ctl(p, obj) { if (!p.bot) p.send(JSON.stringify(obj), true); }
  // ---------- mundo ----------
  fill() {
    this.grid.clear(); this.pCount = 0; this.viruses = []; this.ejects = [];
    for (let i = 0; i < CFG.PELLETS; i++) this.addPellet();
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
    const p = { id: this.nid++, name, skin: skin || '', hue: (this.rnd() * 360) | 0, bot, send, alive: false, cells: [], tx: 0, ty: 0, w: 1920, h: 1080,
      cx: CFG.W / 2, cy: CFG.H / 2, known: new Set(), lastSplit: 0, lastEject: 0, respawnAt: 0, peak: 0, nextThink: 0, wander: null, wanderAt: 0, killer: '', cd: {}, fx: { net: 0, turbo: 0, shield: 0, magnet: 0 } };
    this.players.set(p.id, p); return p;
  }
  addHuman(send, name, skin) {
    const p = this.makePlayer(clean(name) || 'Peixe', false, send, skin);
    if (this.hostId === null && !this.isDefault) this.hostId = p.id;
    this.ctl(p, { t: 'init', id: p.id, code: this.code, pub: this.pub, level: this.level, W: CFG.W, H: CFG.H, host: this.hostId, bots: this.botTarget, def: this.isDefault,
      players: [...this.players.values()].map(q => [q.id, q.name, q.hue, q.skin]) });
    this.bc({ t: 'pl', p: [p.id, p.name, p.hue, p.skin] }, p);
    this.spawn(p); return p;
  }
  removePlayer(id) {
    const p = this.players.get(id); if (!p) return;
    if (!p.bot) for (const q of [...this.players.values()]) if (q.minion && q.owner === id) this.dropMinion(q, true);
    if (p.alive) this.endLife(p, this.agora, false);
    this.players.delete(id); this.bc({ t: 'rm', id });
    if (this.hostId === id) { this.hostId = null; if (!this.isDefault) for (const q of this.players.values()) if (!q.bot) { this.hostId = q.id; break; } this.bc({ t: 'room', host: this.hostId, bots: this.botTarget }); }
    if (this.humans() === 0) this.emptySince = Date.now();
  }
  setBots(n, silent) {
    this.botTarget = clamp(Math.floor(+n || 0), 0, MAX_BOTS);
    let bots = [...this.players.values()].filter(p => p.bot && !p.minion);
    while (bots.length < this.botTarget) {
      const sk = this.skins.length && this.rnd() < 0.6 ? this.skins[(this.rnd() * this.skins.length) | 0] : '';
      const p = this.makePlayer(NAMES[(this.rnd() * NAMES.length) | 0], true, null, sk);
      bots.push(p); this.spawn(p); if (!silent) this.bc({ t: 'pl', p: [p.id, p.name, p.hue, p.skin] });
    }
    while (bots.length > this.botTarget) { const p = bots.pop(); this.players.delete(p.id); if (!silent) this.bc({ t: 'rm', id: p.id }); }
    if (!silent) this.bc({ t: 'room', host: this.hostId, bots: this.botTarget });
  }
  restart() {
    for (const p of [...this.players.values()]) if (p.minion) this.dropMinion(p, true);
    this.fill(); this.shell = null; this.shellT = CFG.SHELL_FIRST; this.shoal = []; this.nets = [];
    const now = this.agora;
    for (const p of this.players.values()) { if (p.alive) this.endLife(p, now, false); p.cells = []; p.alive = false; this.spawn(p); }
    this.bc({ t: 'restart' });
  }
  spawn(p, now = this.agora) {
    let best = null, bd = -1;
    for (let i = 0; i < 8; i++) {
      const x = 200 + this.rnd() * (CFG.W - 400), y = 200 + this.rnd() * (CFG.H - 400);
      let md = 1e9; for (const c of this.all) { if (c.dead) continue; const d = Math.hypot(c.x - x, c.y - y) - rad(c.m); if (d < md) md = d; }
      if (md > bd) { bd = md; best = [x, y]; }
    }
    p.cd = {}; p.cells = []; p.fx.net = p.fx.turbo = p.fx.shield = p.fx.magnet = 0; const c = this.newCell(p, best[0], best[1], CFG.START);
    p.alive = true; p.tx = c.x; p.ty = c.y; p.cx = c.x; p.cy = c.y; p.peak = CFG.START; p.killer = ''; p.eaten = 0; p.born = now; p.lastSplit = now; this.all.push(c);
  }
  die(p, now) {
    p.alive = false;
    if (p.minion) { p.gone = true; return; }
    if (p.bot) p.respawnAt = now + 3000 + this.rnd() * 4000;
    else { this.ctl(p, { t: 'dead', by: p.killer, peak: Math.floor(p.peak), secs: Math.round((now - (p.born || now)) / 1000), eaten: p.eaten || 0, coins: this.isDefault ? coinsFor(p.peak, p.eaten) : undefined }); this.endLife(p, now, true); }
  }
  // Fim de uma vida (morte, sair da sala, recomeçar): avisa quem estiver à escuta (estatísticas da conta).
  endLife(p, now, died) {
    if (p.bot || !p.onEnd || !p.born) return;
    const st = { died, secs: Math.round((now - p.born) / 1000), eaten: p.eaten || 0, peak: Math.floor(p.peak || 0), coins: this.isDefault ? coinsFor(p.peak, p.eaten) : 0 }; p.born = 0;
    try { p.onEnd(st); } catch (e) { console.error('onEnd', e.message); }
  }
  split(p, now = this.agora) {
    if (!p.alive || now < p.fx.net || now - p.lastSplit < 150) return; p.lastSplit = now;
    for (const c of [...p.cells].sort((a, b) => b.m - a.m)) {
      if (p.cells.length >= CFG.MAX_CELLS) break; if (c.m < CFG.MIN_SPLIT) continue;
      c.m /= 2; let dx = p.tx - c.x, dy = p.ty - c.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const n = this.newCell(p, c.x, c.y, c.m), v = 600 + 4 * rad(c.m);
      n.bx = dx * v; n.by = dy * v; n.merge = c.merge = now + mergeDelay(c.m);
    }
  }
  eject(p, now = this.agora) {
    if (!p.alive || now < p.fx.net || now - p.lastEject < 90) return; p.lastEject = now;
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
  // ---------- poderes ----------
  usePower(p, id, now = this.agora) {
    if (!p.alive || !p.cells.length || !POWER_CD[id] || now < (p.cd[id] || 0)) return false;
    if (now < p.fx.net && id !== 'bolha') return false; // preso: só o escudo ajuda
    if (id === 'rede') {
      let L = p.cells[0]; for (const c of p.cells) if (c.m > L.m) L = c;
      // alvo automático: o peixe adversário mais próximo e maior ao alcance (sem escudo nem já preso)
      let tg = null, best = 0;
      for (const o of this.players.values()) {
        if (o === p || !o.alive || now < o.fx.shield || now < o.fx.net) continue;
        for (const c of o.cells) { const dd = Math.hypot(c.x - L.x, c.y - L.y); if (dd > CFG.NET_RANGE) continue; const sc = c.m / (dd + 150); if (sc > best) { best = sc; tg = c; } }
      }
      if (!tg) { this.ctl(p, { t: 'pw', id, no: 1 }); return false; }
      let dx = tg.x - L.x, dy = tg.y - L.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      this.nets.push({ id: this.nid++, o: p.id, x: L.x + dx * rad(L.m), y: L.y + dy * rad(L.m), dx, dy, dist: 0 });
    } else if (id === 'jato') p.fx.turbo = now + CFG.TURBO_TIME;
    else if (id === 'bolha') { p.fx.shield = now + CFG.SHIELD_TIME; p.fx.net = 0; }
    else if (id === 'iman') p.fx.magnet = now + CFG.MAGNET_TIME;
    else if (id === 'concha') { p.shoalQ = (p.shoalQ || 0) + CFG.SHOAL_N; this.bc({ t: 'ev', k: 'shell', name: p.name, id: p.id }); }
    p.cd[id] = now + POWER_CD[id]; this.ctl(p, { t: 'pw', id, cd: POWER_CD[id] });
    return true;
  }
  // ---------- simulação ----------
  step(dt) {
    this.agora += dt * 1000; const now = this.agora, W = CFG.W, H = CFG.H; this.tickN++;
    for (const p of this.players.values()) {
      if (!p.bot) continue;
      if (p.minion) { if (p.alive && now >= p.nextThink) { p.nextThink = now + MINION.THINK; this.thinkMinion(p, now); } continue; }
      if (!p.alive) { if (now >= p.respawnAt) this.spawn(p, now); }
      else if (now >= p.nextThink) { const lv = LEVELS[this.level]; p.nextThink = now + lv.ev[0] + this.rnd() * lv.ev[1]; this.think(p, now); }
    }
    const all = this.all; all.length = 0; const f = Math.exp(-4.5 * dt);
    for (const p of this.players.values()) {
      if (!p.alive) continue; const cs = p.cells;
      for (const c of cs) {
        const r = rad(c.m), dx = p.tx - c.x, dy = p.ty - c.y, d = Math.hypot(dx, dy);
        const frozen = now < p.fx.net || p.hold; if (frozen) c.bx = c.by = 0;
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
        if (c.dead || (c.m <= v.m * 1.33 && !(c.p.minion && c.p.mode === 'farm' && c.m >= MINION.MASS * 0.8))) continue;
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
        // servos: nunca comem o dono nem uns aos outros (o dono come-os pelas regras normais)
        if (big.p.minion && (big.p.owner === sm.p.id || (sm.p.minion && sm.p.owner === big.p.owner))) continue;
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
      if (tot > p.peak) p.peak = tot; if (needLb && !p.minion) rows.push([p.id, p.name, Math.floor(tot)]);
    }
    for (const p of [...this.players.values()]) if (p.gone) this.dropMinion(p);
    if (needLb) { rows.sort((a, b) => b[2] - a[2]); this.ranks = new Map(rows.map((r, i) => [r[0], i + 1])); this.lbMsg = { lb: rows.slice(0, 10), n: this.players.size, h: this.humans() }; }
    // ---------- redes lançadas ----------
    if (this.nets.length) {
      const keep = [];
      for (const n of this.nets) {
        const st = CFG.NET_SPEED * dt; n.x += n.dx * st; n.y += n.dy * st; n.dist += st; let hit = false;
        for (const c of all) {
          if (c.dead || c.p.id === n.o || now < c.p.fx.shield) continue; const ex = c.x - n.x, ey = c.y - n.y, rr = rad(c.m) + 16;
          if (ex * ex + ey * ey < rr * rr) { c.p.fx.net = Math.max(c.p.fx.net, now + CFG.NET_TIME); const o = this.players.get(n.o); this.bc({ t: 'ev', k: 'net', id: c.p.id, name: c.p.name, by: o ? o.name : '' }); hit = true; break; }
        }
        if (!hit && n.dist < CFG.NET_RANGE && n.x > 0 && n.x < W && n.y > 0 && n.y < H) keep.push(n);
      }
      this.nets = keep;
    }
    // ---------- bónus: concha (de 60 em 60 s) -> cardume de 100 peixes ----------
    if (this.humans() > 0) {
      this.shellT -= dt;
      if (this.shellT <= 0) {
        this.shellT = CFG.SHELL_EVERY;
        this.shell = { id: this.nid++, x: 400 + this.rnd() * (W - 800), y: 400 + this.rnd() * (H - 800) };
        this.bc({ t: 'ev', k: 'shellspawn' });
      }
    }
    if (this.shell) {
      const sh = this.shell;
      for (const c of all) {
        if (c.dead || c.p.bot) continue; const dx = c.x - sh.x, dy = c.y - sh.y, rr = rad(c.m) + 26;
        if (dx * dx + dy * dy < rr * rr) { this.shell = null; c.p.shoalQ = (c.p.shoalQ || 0) + CFG.SHOAL_N; this.bc({ t: 'ev', k: 'shell', name: c.p.name, id: c.p.id }); break; }
      }
    }
    for (const p of this.players.values()) {
      if (p.bot) continue;
      if (p.shoalQ > 0 && p.alive) { // os peixes entram pelos 4 lados do ecrã
        const sc = Math.pow(Math.min(64 / Math.max(10 * Math.sqrt(p.cells.reduce((s, c) => s + c.m, 0) || 10), 1), 1), 0.4) * Math.max(p.w / 1920, p.h / 1080);
        const hw = p.w / 2 / sc * 1.1 + 120, hh = p.h / 2 / sc * 1.1 + 120;
        for (let k = Math.min(5, p.shoalQ); k > 0; k--, p.shoalQ--) {
          const side = (this.rnd() * 4) | 0, u = this.rnd() * 2 - 1;
          let x = p.cx + (side < 2 ? u * hw : (side === 2 ? -hw : hw)), y = p.cy + (side < 2 ? (side === 0 ? -hh : hh) : u * hh);
          this.shoal.push({ id: this.nid++, o: p.id, x: clamp(x, 10, W - 10), y: clamp(y, 10, H - 10), life: CFG.SHOAL_LIFE, ph: this.rnd() * 6.28 });
        }
      } else if (p.shoalQ > 0 && !p.alive) p.shoalQ = 0;
    }
    if (this.shoal.length) {
      const keep = [];
      for (const f of this.shoal) {
        const p = this.players.get(f.o); f.life -= dt;
        if (!p || !p.alive || !p.cells.length || f.life <= 0) continue;
        let tx = 0, ty = 0, tm = 0; for (const c of p.cells) { tx += c.x * c.m; ty += c.y * c.m; tm += c.m; } tx /= tm; ty /= tm;
        f.ph += dt * 5; const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy) || 1, sp = CFG.SHOAL_SPEED * dt;
        f.x += dx / d * sp - dy / d * Math.sin(f.ph) * sp * 0.5; f.y += dy / d * sp + dx / d * Math.sin(f.ph) * sp * 0.5;
        let eaten = false;
        for (const c of p.cells) { const ex = f.x - c.x, ey = f.y - c.y, rr = rad(c.m); if (ex * ex + ey * ey < rr * rr) { c.m = Math.min(CFG.MAX_MASS, c.m + CFG.SHOAL_M); eaten = true; break; } }
        if (!eaten) keep.push(f);
      }
      this.shoal = keep;
    }
    // reposição
    for (let k = Math.min(CFG.PELLETS - this.pCount, 10); k > 0; k--) this.addPellet();
    while (this.viruses.length < this.vTarget) this.addVirus(); // explodiu um → aparece logo outro
  }
  // ---------- bots do administrador ----------
  minionsOf(id) { let n = 0; for (const p of this.players.values()) if (p.minion && p.owner === id && !p.gone) n++; return n; }
  // Liga/desliga e muda o modo dos servos de um dono. Devolve o estado para enviar ao dono.
  setMinions(o, on, mode) {
    if (MINION.MODES.includes(mode)) o.minionMode = mode;
    const md = o.minionMode || 'feed';
    if (on === null) { let n = 0; for (const p of this.players.values()) if (p.minion && p.owner === o.id && !p.gone) { p.mode = md; p.hold = false; n++; } return { on: n > 0, mode: md, n }; } // só muda o modo
    if (!on) { o.minionsOn = false; for (const p of [...this.players.values()]) if (p.minion && p.owner === o.id) this.dropMinion(p, true); return { on: false, mode: md, n: 0 }; }
    o.minionsOn = true;
    let n = 0; for (const p of this.players.values()) if (p.minion && p.owner === o.id && !p.gone) { p.mode = md; p.hold = false; n++; }
    for (; n < MINION.N; n++) this.spawnMinion(o);
    return { on: true, mode: md, n };
  }
  // Um servo novo num sítio aleatório da arena (como os outros jogadores: longe de células grandes).
  spawnMinion(o) {
    const p = this.makePlayer('Bot', true, null, o.skin); p.hue = o.hue; p.minion = true; p.owner = o.id; p.mode = o.minionMode || 'feed'; p.ang = this.rnd() * 6.28;
    this.spawn(p); p.cells[0].m = MINION.MASS; p.peak = MINION.MASS;
    this.bc({ t: 'pl', p: [p.id, p.name, p.hue, p.skin] }); return p;
  }
  dropMinion(p, quiet) {
    if (!this.players.has(p.id)) return;
    for (const c of p.cells) c.dead = true; p.cells = []; p.alive = false;
    this.players.delete(p.id); this.bc({ t: 'rm', id: p.id });
    const o = this.players.get(p.owner);
    if (!quiet && o && o.minionsOn && this.minionsOf(o.id) < MINION.N) this.spawnMinion(o); // morreu/saiu um → entra outro
  }
  // Plano do modo "shooter" (um por dono, recalculado de 300 em 300 ms): o vírus com alguém grande mesmo ao lado.
  shootPlan(o, x, y, now) {
    if (o.plan && now < o.plan.at) return o.plan;
    let best = null, bs = 1e9;
    for (const v of this.viruses) {
      if (v.bx || v.by || Math.hypot(v.x - x, v.y - y) > 3000) continue; const vr = rad(v.m);
      for (const c of this.all) {
        if (c.dead || c.p.id === o.id || c.p.minion || c.m <= CFG.V_MASS * 1.33) continue;
        const d = Math.hypot(c.x - v.x, c.y - v.y) - rad(c.m) - vr; if (d > 280 || d >= bs) continue; bs = d; best = { v, t: c };
      }
    }
    o.plan = { v: best && best.v, t: best && best.t, at: now + 300 }; return o.plan;
  }
  // Vai buscar a comida mais próxima (quando não há ordem para cumprir). Devolve false se não houver.
  seekFood(p, L) {
    let bp = null, bd = 1e9;
    this.eachPellet(L.x - 700, L.y - 700, L.x + 700, L.y + 700, pe => { const d = (pe.x - L.x) ** 2 + (pe.y - L.y) ** 2; if (d < bd) { bd = d; bp = pe; } });
    if (!bp) { if (!p.wander || Math.hypot(p.wander[0] - L.x, p.wander[1] - L.y) < 100) p.wander = [this.rnd() * CFG.W, this.rnd() * CFG.H]; p.tx = p.wander[0]; p.ty = p.wander[1]; return false; }
    p.tx = bp.x; p.ty = bp.y; return true;
  }
  thinkMinion(p, now) {
    const o = this.players.get(p.owner); if (!o) { p.gone = true; return; }
    const cs = p.cells; if (!cs.length) return;
    let L = cs[0], tot = 0; for (const c of cs) { tot += c.m; if (c.m > L.m) L = c; }
    let oc = null; if (o.alive) for (const c of o.cells) if (!oc || c.m > oc.m) oc = c;
    const aim = (x, y) => { p.tx = clamp(x, 0, CFG.W); p.ty = clamp(y, 0, CFG.H); }, r = rad(L.m);
    p.hold = false;
    if (p.mode === 'feed') {
      if (L.m < CFG.MIN_EJECT) { p.gone = true; return; } // ficou sem comida: sai da sala
      // gira e solta comida onde está (não precisa de ir ter com o dono)
      p.hold = true; p.ang = (p.ang || 0) + 0.8; aim(L.x + Math.cos(p.ang) * 300, L.y + Math.sin(p.ang) * 300); if (now >= (p.nextEj || 0)) { p.nextEj = now + 250; this.eject(p, now); } return;
    }
    if (p.mode === 'track') {
      if (!o.alive || !o.cells.length) { this.seekFood(p, L); return; }
      let tc = o.cells[0], td = 1e9; for (const c of o.cells) { const d = Math.hypot(c.x - L.x, c.y - L.y); if (d < td) { td = d; tc = c; } } // célula do dono mais perto
      aim(tc.x, tc.y); const tr = rad(tc.m);
      if (td > tr + r * 2.4 + 120) return; // ainda longe: aproxima-se
      if (tc.m > L.m * 1.25) return; // o dono já o come inteiro: entra
      if (L.m >= CFG.MIN_SPLIT && tc.m > L.m / 2 * 1.25) { if (now - p.lastSplit > 500) this.split(p, now); return; } // divide-se para dentro do dono
      if (L.m >= CFG.MIN_EJECT) this.eject(p, now); // o dono é pequeno: primeiro dá-lhe comida
      return;
    }
    if (p.mode === 'farm') {
      if (L.m >= MINION.MASS * 0.8) {
        let nv = null, nd = 1e9; for (const v of this.viruses) { const d = Math.hypot(v.x - L.x, v.y - L.y); if (d < nd) { nd = d; nv = v; } }
        if (nv) { aim(nv.x, nv.y); return; }
      }
      if (oc) aim(oc.x, oc.y); else this.seekFood(p, L); return; // pedaços pequenos vão ter com o dono
    }
    // shooter
    const plan = this.shootPlan(o, oc ? oc.x : L.x, oc ? oc.y : L.y, now), v = plan.v, t = plan.t;
    if (!v || !t || t.dead || !this.viruses.includes(v)) { if (oc && Math.hypot(oc.x - L.x, oc.y - L.y) > rad(oc.m) + r + 900) aim(oc.x, oc.y); else this.seekFood(p, L); return; } // sem alvo: come perto do dono
    const vr = rad(v.m); let ux = t.x - v.x, uy = t.y - v.y; const ud = Math.hypot(ux, uy) || 1; ux /= ud; uy /= ud;
    const sx = v.x - ux * (vr + r + 90), sy = v.y - uy * (vr + r + 90), dv = Math.hypot(L.x - v.x, L.y - v.y);
    if (dv < vr + r + 30) { aim(L.x + (L.x - v.x), L.y + (L.y - v.y)); return; } // perto demais do vírus: afasta-se
    if (Math.hypot(sx - L.x, sy - L.y) > 70) {
      // contorna o vírus se o caminho passar por cima dele
      const mx = sx - L.x, my = sy - L.y, ml = Math.hypot(mx, my) || 1, k = clamp(((v.x - L.x) * mx + (v.y - L.y) * my) / (ml * ml), 0, 1);
      const px = L.x + mx * k - v.x, py = L.y + my * k - v.y, pd = Math.hypot(px, py) || 1;
      if (pd < vr + r + 40 && k > 0 && k < 1) aim(v.x + px / pd * (vr + r + 160), v.y + py / pd * (vr + r + 160)); else aim(sx, sy);
      return;
    }
    p.hold = true; aim(v.x, v.y); if (L.m >= CFG.MIN_EJECT) this.eject(p, now);
  }
  // ---------- IA dos bots ----------
  think(p, now) {
    const cs = p.cells; if (!cs.length) return;
    let L = cs[0]; for (const c of cs) if (c.m > L.m) L = c;
    const lv = LEVELS[this.level], r = rad(L.m), range = (500 + r * 3) * lv.rg, r2 = range * range;
    let fx = 0, fy = 0, threat = 0, prey = null, ps = 1e9;
    for (const o of this.all) {
      if (o.p === p || o.dead) continue;
      const dx = o.x - L.x, dy = o.y - L.y, d2 = dx * dx + dy * dy; if (d2 > r2) continue;
      const d = Math.sqrt(d2) || 1, or = rad(o.m);
      if (o.m > L.m * 1.15) {
        if (d < or + r + 450) { const w = Math.min(3, (or + r + 150) / d); threat += w; fx -= dx / d * w; fy -= dy / d * w; }
      } else if (L.m > o.m * 1.25) { const sc = d / Math.sqrt(o.m); if (sc < ps) { ps = sc; prey = o; } }
    }
    let nv = null, nvd = 1e9;
    for (const v of this.viruses) {
      const dx = v.x - L.x, dy = v.y - L.y, d = Math.hypot(dx, dy) || 1;
      if (d < nvd) { nvd = d; nv = v; }
      if (L.m > v.m * 1.33 && d < r + rad(v.m) + 130) { fx -= dx / d * 2; fy -= dy / d * 2; threat += 1; }
    }
    const aim = (x, y) => { p.tx = clamp(x, 0, CFG.W); p.ty = clamp(y, 0, CFG.H); };
    if (threat > lv.thr) {
      const d = Math.hypot(fx, fy) || 1; let ux = fx / d, uy = fy / d;
      const nx = L.x + ux * 700, ny = L.y + uy * 700;
      if (nx < 0 || nx > CFG.W || ny < 0 || ny > CFG.H) { const t = ux; ux = -uy; uy = t; } // desliza ao longo da parede
      aim(L.x + ux * 700, L.y + uy * 700); return;
    }
    if (prey && this.rnd() < lv.chase) {
      aim(prey.x, prey.y); const d = Math.hypot(prey.x - L.x, prey.y - L.y);
      if (lv.split && L.m >= 80 && cs.length <= 3 && L.m / 2 > prey.m * 1.25 && d < r * 2.4 && d > r * 0.8 && now - p.lastSplit > 2500) this.split(p, now);
      return;
    }
    if (nv && L.m > 160 && L.m > nv.m * 1.33 && nvd < 420 && this.rnd() < 0.12) { // alimenta vírus (ejeta massa)
      aim(nv.x, nv.y); this.eject(p, now); aim(L.x - (nv.y - L.y), L.y + (nv.x - L.x)); return;
    }
    let bp = null, bd = 1e9;
    this.eachPellet(L.x - 700, L.y - 700, L.x + 700, L.y + 700, pe => { const d = (pe.x - L.x) ** 2 + (pe.y - L.y) ** 2; if (d < bd) { bd = d; bp = pe; } });
    if (bp) { aim(bp.x, bp.y); return; }
    if (!p.wander || now > p.wanderAt || Math.hypot(p.wander[0] - L.x, p.wander[1] - L.y) < 100) { p.wander = [this.rnd() * CFG.W, this.rnd() * CFG.H]; p.wanderAt = now + 6000; }
    aim(p.wander[0], p.wander[1]);
  }
  // ---------- rede: estado por cliente ----------
  snapshot() {
    const all = this.all, now = this.agora, lbm = this.tickN % 25 === 0 ? this.lbMsg : null;
    for (const p of this.players.values()) {
      if (p.bot) continue;
      let sumR = 0;
      if (p.alive && p.cells.length) { let sx = 0, sy = 0; for (const c of p.cells) { sx += c.x; sy += c.y; sumR += rad(c.m); } p.cx = sx / p.cells.length; p.cy = sy / p.cells.length; }
      const scale = Math.pow(Math.min(64 / Math.max(sumR, 1), 1), 0.4) * Math.max(p.w / 1920, p.h / 1080);
      const hw = p.w / 2 / scale * 1.25 + 250, hh = p.h / 2 / scale * 1.25 + 250;
      const x0 = p.cx - hw, x1 = p.cx + hw, y0 = p.cy - hh, y1 = p.cy + hh;
      const c = [], v = [], e = [], pa = [], vis = new Set();
      for (const o of all) if (o.x > x0 - 300 && o.x < x1 + 300 && o.y > y0 - 300 && o.y < y1 + 300) c.push([o.id, o.p.id, Math.round(o.x), Math.round(o.y), Math.round(o.m * 10) / 10, (now < o.p.fx.net ? 1 : 0) | (now < o.p.fx.shield ? 2 : 0) | (now < o.p.fx.turbo ? 4 : 0) | (now < o.p.fx.magnet ? 8 : 0)]);
      for (const o of this.viruses) if (o.x > x0 - 150 && o.x < x1 + 150 && o.y > y0 - 150 && o.y < y1 + 150) v.push([o.id, Math.round(o.x), Math.round(o.y), Math.round(o.m)]);
      for (const o of this.ejects) if (o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1) e.push([o.id, Math.round(o.x), Math.round(o.y), o.hue]);
      this.eachPellet(x0, y0, x1, y1, pe => { vis.add(pe.id); if (!p.known.has(pe.id)) pa.push([pe.id, Math.round(pe.x), Math.round(pe.y), pe.col]); });
      const pr = []; for (const id of p.known) if (!vis.has(id)) pr.push(id);
      const msg = { t: 's', c, v, e, pa, pr };
      if (this.nets.length) msg.nt = this.nets.map(n => [Math.round(n.x), Math.round(n.y), n.dist | 0]);
      if (this.shell) msg.sl = [Math.round(this.shell.x), Math.round(this.shell.y)];
      if (this.shoal.length) { const sh = []; for (const f of this.shoal) if (f.o === p.id) sh.push([f.id, Math.round(f.x), Math.round(f.y)]); if (sh.length) msg.sh = sh; } if (lbm) { msg.lb = lbm.lb; msg.n = lbm.n; msg.h = lbm.h; msg.rk = (this.ranks && this.ranks.get(p.id)) || 0; }
      if (p.send(JSON.stringify(msg))) { for (const q of pa) p.known.add(q[0]); for (const id of pr) p.known.delete(id); }
    }
  }
}
module.exports = { coinsFor, Room, CFG, clean, MINION };
