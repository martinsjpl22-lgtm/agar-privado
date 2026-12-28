// Poderes comprados, redes lançadas, concha dourada e cardume. Métodos acrescentados à Room.
import { CFG, rad, clamp, POWER_CD } from './constantes.js';

export const poderes = {
  // ---------- poderes ----------
  usePower(p, id, now = this.agora) {
    if (this.pausaAte || !p.alive || !p.cells.length || !Object.hasOwn(POWER_CD, id) || now < (p.cd[id] || 0)) return false;
    if (now < p.fx.net && id !== 'bolha') return false; // preso: só o escudo ajuda
    if (id === 'rede') {
      let L = p.cells[0]; for (const c of p.cells) if (c.m > L.m) L = c;
      // alvo automático: o peixe adversário mais próximo e maior ao alcance (sem escudo nem já preso)
      let tg = null, best = 0;
      for (const o of this.players.values()) {
        if (o === p || !o.alive || now < o.fx.shield || now < o.fx.net) continue;
        for (const c of o.cells) { const dd = Math.hypot(c.x - L.x, c.y - L.y); if (dd > CFG.NET_RANGE) continue; const sc = c.m / (dd + 150); if (sc > best) { best = sc; tg = c; } }
      }
      if (!tg) { this.ctl(p, { poder: { poder: id, semAlvo: true } }); return false; }
      let dx = tg.x - L.x, dy = tg.y - L.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      this.nets.push({ id: this.nid++, o: p.id, x: L.x + dx * rad(L.m), y: L.y + dy * rad(L.m), dx, dy, dist: 0 });
    } else if (id === 'jato') p.fx.turbo = now + CFG.TURBO_TIME;
    else if (id === 'bolha') { p.fx.shield = now + CFG.SHIELD_TIME; p.fx.net = 0; }
    else if (id === 'iman') p.fx.magnet = now + CFG.MAGNET_TIME;
    else if (id === 'concha') { p.shoalQ = (p.shoalQ || 0) + CFG.SHOAL_N; this.bc({ evento: { tipo: 'shell', id: p.id, nome: p.name } }); }
    p.cd[id] = now + POWER_CD[id]; this.ctl(p, { poder: { poder: id, recargaMs: POWER_CD[id] } });
    return true;
  },
  passoRedes(dt, all, now) {
    const W = CFG.W, H = CFG.H;
    // ---------- redes lançadas ----------
    if (this.nets.length) {
      const keep = [];
      for (const n of this.nets) {
        const st = CFG.NET_SPEED * dt; n.x += n.dx * st; n.y += n.dy * st; n.dist += st; let hit = false;
        for (const c of all) {
          if (c.dead || c.p.id === n.o || now < c.p.fx.shield) continue; const ex = c.x - n.x, ey = c.y - n.y, rr = rad(c.m) + 16;
          if (ex * ex + ey * ey < rr * rr) { c.p.fx.net = Math.max(c.p.fx.net, now + CFG.NET_TIME); const o = this.players.get(n.o); this.bc({ evento: { tipo: 'net', id: c.p.id, nome: c.p.name, por: o ? o.name : '' } }); hit = true; break; }
        }
        if (!hit && n.dist < CFG.NET_RANGE && n.x > 0 && n.x < W && n.y > 0 && n.y < H) keep.push(n);
      }
      this.nets = keep;
    }
  },
  passoConcha(dt, all, now) {
    const W = CFG.W, H = CFG.H;
    // ---------- bónus: concha (de 60 em 60 s) -> cardume de 100 peixes ----------
    if (this.humans() > 0) {
      this.shellT -= dt;
      if (this.shellT <= 0) {
        this.shellT = CFG.SHELL_EVERY;
        this.shell = { id: this.nid++, x: 400 + this.rnd() * (W - 800), y: 400 + this.rnd() * (H - 800) };
        this.bc({ evento: { tipo: 'shellspawn' } });
      }
    }
    if (this.shell) {
      const sh = this.shell;
      for (const c of all) {
        if (c.dead || c.p.bot) continue; const dx = c.x - sh.x, dy = c.y - sh.y, rr = rad(c.m) + 26;
        if (dx * dx + dy * dy < rr * rr) { this.shell = null; c.p.shoalQ = (c.p.shoalQ || 0) + CFG.SHOAL_N; this.bc({ evento: { tipo: 'shell', id: c.p.id, nome: c.p.name } }); break; }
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
  },
};
