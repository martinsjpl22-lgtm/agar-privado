// O que cada jogador vê (área de interesse) e o envio do estado. Métodos acrescentados à Room.
import { CFG, rad, FROTA, ZOOM_MIN } from './constantes.js';

const pos = v => Math.max(0, Math.round(v)); // as posições seguem sem sinal

export const vista = {
  // Um convidado de uma frota recebe só o que o modo dele usa: são 40 por conta e o tráfego do servidor é limitado.
  estadoDoConvidado(p) {
    const o = this.players.get(p.owner); if (!o || !p.alive || !p.cells.length) return;
    const modo = o.modoBots || '', eu = p.cells[0], perto = (q, d) => Math.abs(q.x - eu.x) < d && Math.abs(q.y - eu.y) < d;
    let m = null; if (o.alive) for (const c of o.cells) if (!m || c.m > m.m) m = c;
    const s = { celulas: [], virus: [], plantonNovo: [], dono: { id: o.id, modo, vivo: !!m, x: m ? pos(m.x) : 0, y: m ? pos(m.y) : 0, massa: m ? Math.round(m.m) : 0 } };
    const ver = c => s.celulas.push({ id: c.id, jogador: c.p.id, x: pos(c.x), y: pos(c.y), massa10: Math.round(c.m * 10) });
    p.cells.forEach(ver);
    if (modo === 'track') { for (const c of o.cells) if (perto(c, 1700)) ver(c); }
    if (modo === 'shooter') for (const c of this.all) if (!c.dead && c.p !== o && c.p.owner !== o.id && c.m > CFG.V_MASS * 1.33 && perto(c, 1700)) ver(c); // alvos
    if (modo === 'shooter' || modo === 'farm') {
      let vs = this.viruses.filter(v => perto(v, 1700));
      if (modo === 'farm') vs = vs.sort((a, b) => Math.hypot(a.x - eu.x, a.y - eu.y) - Math.hypot(b.x - eu.x, b.y - eu.y)).slice(0, 1);
      for (const v of vs) s.virus.push({ id: v.id, x: pos(v.x), y: pos(v.y), massa: Math.round(v.m) });
    }
    if (modo === 'shooter' || (!m && modo !== 'feed')) { // só estes procuram comida: basta a mais próxima
      let bp = null, bd = 1e9; this.eachPellet(eu.x - 700, eu.y - 700, eu.x + 700, eu.y + 700, pe => { const d = (pe.x - eu.x) ** 2 + (pe.y - eu.y) ** 2; if (d < bd) { bd = d; bp = pe; } });
      if (bp) s.plantonNovo.push({ id: bp.id, x: pos(bp.x), y: pos(bp.y) });
    }
    p.send(this.codificar({ instantaneo: s }));
  },
  // Quem foi comido e pediu para ver: segue o maior da sala. Só troca quando esse morre ou outro o passa bem.
  aSeguir(p) {
    const massa = q => q.cells.reduce((s, c) => s + c.m, 0), vivo = q => !!q && q.alive && q.cells.length > 0;
    let m = null, mm = 0; for (const q of this.players.values()) if (vivo(q)) { const t = massa(q); if (t > mm) { m = q; mm = t; } }
    const antes = this.players.get(p.seguir); if (vivo(antes) && mm < massa(antes) * 1.15) m = antes;
    p.seguir = m ? m.id : 0; return m;
  },
  // ---------- rede: estado por cliente ----------
  snapshot() {
    const all = this.all, now = this.agora, lbm = this.tickN % 25 === 0 ? this.lbMsg : null;
    for (const p of this.players.values()) {
      if (p.bot) continue;
      if (p.owner) { if ((p.volta = (p.volta || 0) + 1) % FROTA.ENVIO === 0) this.estadoDoConvidado(p); continue; }
      let sumR = 0; const de = !p.alive && p.aVer ? this.aSeguir(p) : p;
      if (de && de.alive && de.cells.length) { let sx = 0, sy = 0; for (const c of de.cells) { sx += c.x; sy += c.y; sumR += rad(c.m); } p.cx = sx / de.cells.length; p.cy = sy / de.cells.length; }
      const zoom = p.flags.zoomLivre ? Math.max(ZOOM_MIN, Math.min(1, p.zoom)) : 1; // afastar a câmara só com zoom livre (contas com Mod)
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
      if (de && de !== p) s.seguir = de.id;
      if (this.fimEm) s.restante = this.restante(now);
      if (lbm) s.classificacao = { lugares: lbm.lugares, jogadores: lbm.jogadores, posicao: (this.ranks && this.ranks.get(p.id)) || 0 };
      // o plâncton só conta como conhecido se a mensagem seguiu mesmo (um cliente lento salta estados)
      if (p.send(this.codificar({ instantaneo: s }))) { for (const q of s.plantonNovo) p.known.add(q.id); for (const id of s.plantonFora) p.known.delete(id); }
    }
  },
};
