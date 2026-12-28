// IA dos bots do servidor (níveis em constantes.js). Métodos acrescentados à Room.
import { CFG, rad, clamp, MINION, LEVELS } from './constantes.js';

export const bots = {
  // quem está a jogar sozinho decide o que fazer (bots normais e servos)
  pensarBots(now) {
    for (const p of this.players.values()) {
      if (!p.bot) continue;
      if (p.minion) { if (p.alive && now >= p.nextThink) { p.nextThink = now + MINION.THINK; this.thinkMinion(p, now); } continue; }
      if (!p.alive) { if (now >= p.respawnAt) this.spawn(p, now); }
      else if (now >= p.nextThink) { const lv = LEVELS[this.level]; p.nextThink = now + lv.ev[0] + this.rnd() * lv.ev[1]; this.think(p, now); }
    }
  },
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
  },
};
