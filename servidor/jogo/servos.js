// Bots de um jogador com key ("servos"): jogam com as regras normais e obedecem ao dono. Métodos acrescentados à Room.
import { CFG, rad, clamp, clean, MINION } from './constantes.js';

export const servos = {
  minionsOf(id) { let n = 0; for (const p of this.players.values()) if (p.minion && p.owner === id && !p.gone) n++; return n; },
  // Liga/desliga e muda o modo dos servos de um dono. Devolve o estado para enviar ao dono.
  setMinions(o, on, mode, nome) {
    if (nome !== undefined && clean(nome) !== (o.minionName || '')) {
      o.minionName = clean(nome);
      for (const p of this.players.values()) if (p.minion && p.owner === o.id) { p.name = o.minionName || 'Bot'; this.bc({ jogador: this.fichaDe(p) }); }
    }
    if (MINION.MODES.includes(mode)) o.minionMode = mode;
    const md = o.minionMode || 'feed';
    if (on === null) { let n = 0; for (const p of this.players.values()) if (p.minion && p.owner === o.id && !p.gone) { p.mode = md; p.hold = false; n++; } return { on: n > 0, mode: md, n }; } // só muda o modo
    if (!on) { o.minionsOn = false; for (const p of [...this.players.values()]) if (p.minion && p.owner === o.id) this.dropMinion(p, true); return { on: false, mode: md, n: 0 }; }
    o.minionsOn = true;
    let n = 0; for (const p of this.players.values()) if (p.minion && p.owner === o.id && !p.gone) { p.mode = md; p.hold = false; n++; }
    for (; n < MINION.N; n++) this.spawnMinion(o);
    return { on: true, mode: md, n };
  },
  // Um servo novo num sítio aleatório da arena (como os outros jogadores: longe de células grandes).
  spawnMinion(o) {
    const p = this.makePlayer(o.minionName || 'Bot', true, null, o.skin); p.hue = o.hue; p.minion = true; p.owner = o.id; p.mode = o.minionMode || 'feed'; p.ang = this.rnd() * 6.28;
    this.spawn(p); p.cells[0].m = MINION.MASS; p.peak = MINION.MASS;
    this.bc({ jogador: this.fichaDe(p) }); return p;
  },
  dropMinion(p, quiet) {
    if (!this.players.has(p.id)) return;
    for (const c of p.cells) c.dead = true; p.cells = []; p.alive = false;
    this.players.delete(p.id); this.bc({ jogadorSaiu: { id: p.id } });
    const o = this.players.get(p.owner);
    if (!quiet && o && o.minionsOn && this.minionsOf(o.id) < MINION.N) this.spawnMinion(o); // morreu/saiu um → entra outro
  },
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
  },
  // Vai buscar a comida mais próxima (quando não há ordem para cumprir). Devolve false se não houver.
  seekFood(p, L) {
    let bp = null, bd = 1e9;
    this.eachPellet(L.x - 700, L.y - 700, L.x + 700, L.y + 700, pe => { const d = (pe.x - L.x) ** 2 + (pe.y - L.y) ** 2; if (d < bd) { bd = d; bp = pe; } });
    if (!bp) { if (!p.wander || Math.hypot(p.wander[0] - L.x, p.wander[1] - L.y) < 100) p.wander = [this.rnd() * CFG.W, this.rnd() * CFG.H]; p.tx = p.wander[0]; p.ty = p.wander[1]; return false; }
    p.tx = bp.x; p.ty = bp.y; return true;
  },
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
  },
};
