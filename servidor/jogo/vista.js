// O que cada jogador vê (área de interesse) e o envio do estado. Métodos acrescentados à Room.
import { rad, ZOOM_MIN } from './constantes.js';

const pos = v => Math.max(0, Math.round(v)); // as posições seguem sem sinal

export const vista = {
  // ---------- rede: estado por cliente ----------
  snapshot() {
    const all = this.all, now = this.agora, lbm = this.tickN % 25 === 0 ? this.lbMsg : null;
    for (const p of this.players.values()) {
      if (p.bot) continue;
      let sumR = 0;
      if (p.alive && p.cells.length) { let sx = 0, sy = 0; for (const c of p.cells) { sx += c.x; sy += c.y; sumR += rad(c.m); } p.cx = sx / p.cells.length; p.cy = sy / p.cells.length; }
      const zoom = this.flags.zoomLivre ? Math.max(ZOOM_MIN, Math.min(1, p.zoom)) : 1; // afastar a câmara só se o anfitrião deixar
      const scale = Math.pow(Math.min(64 / Math.max(sumR, 1), 1), 0.4) * Math.max(p.w / 1920, p.h / 1080) * zoom;
      const hw = p.w / 2 / scale * 1.25 + 250, hh = p.h / 2 / scale * 1.25 + 250;
      const x0 = p.cx - hw, x1 = p.cx + hw, y0 = p.cy - hh, y1 = p.cy + hh;
      const s = { tick: this.tickN, tempo: Math.round(now), celulas: [], virus: [], bolhas: [], plantonNovo: [], plantonFora: [], redes: [], cardume: [] }, vis = new Set();
      for (const o of all) if (o.x > x0 - 300 && o.x < x1 + 300 && o.y > y0 - 300 && o.y < y1 + 300) s.celulas.push({ id: o.id, jogador: o.p.id, x: pos(o.x), y: pos(o.y), massa10: Math.round(o.m * 10), estados: (now < o.p.fx.net ? 1 : 0) | (now < o.p.fx.shield ? 2 : 0) | (now < o.p.fx.turbo ? 4 : 0) | (now < o.p.fx.magnet ? 8 : 0) });
      for (const o of this.viruses) if (o.x > x0 - 150 && o.x < x1 + 150 && o.y > y0 - 150 && o.y < y1 + 150) s.virus.push({ id: o.id, x: pos(o.x), y: pos(o.y), massa: Math.round(o.m) });
      for (const o of this.ejects) if (o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1) s.bolhas.push({ id: o.id, x: pos(o.x), y: pos(o.y), matiz: o.hue });
      this.eachPellet(x0, y0, x1, y1, pe => { vis.add(pe.id); if (!p.known.has(pe.id)) s.plantonNovo.push({ id: pe.id, x: pos(pe.x), y: pos(pe.y), cor: pe.col }); });
      for (const id of p.known) if (!vis.has(id)) s.plantonFora.push(id);
      for (const n of this.nets) s.redes.push({ x: Math.round(n.x), y: Math.round(n.y) });
      if (this.shell) s.concha = { x: Math.round(this.shell.x), y: Math.round(this.shell.y) };
      for (const f of this.shoal) if (f.o === p.id) s.cardume.push({ id: f.id, x: Math.round(f.x), y: Math.round(f.y) });
      if (this.fimEm) s.restante = this.restante(now);
      if (lbm) s.classificacao = { lugares: lbm.lugares, jogadores: lbm.jogadores, posicao: (this.ranks && this.ranks.get(p.id)) || 0 };
      // o plâncton só conta como conhecido se a mensagem seguiu mesmo (um cliente lento salta estados)
      if (p.send(this.codificar({ instantaneo: s }))) { for (const q of s.plantonNovo) p.known.add(q.id); for (const id of s.plantonFora) p.known.delete(id); }
    }
  },
};
