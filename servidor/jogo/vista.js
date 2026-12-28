// O que cada jogador vê (área de interesse) e o envio do estado. Métodos acrescentados à Room.
import { rad } from './constantes.js';

export const vista = {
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
      if (p.send(this.codificar(msg))) { for (const q of pa) p.known.add(q[0]); for (const id of pr) p.known.delete(id); }
    }
  },
};
