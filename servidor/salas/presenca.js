// Quem está online: conta → sessões abertas (pode ter várias).
export class Presenca {
  constructor() { this.mapa = new Map(); }
  entrar(id, sessao) { let s = this.mapa.get(id); if (!s) this.mapa.set(id, (s = new Set())); s.add(sessao); }
  sair(id, sessao) { const s = this.mapa.get(id); if (!s) return; s.delete(sessao); if (!s.size) this.mapa.delete(id); }
  sessoes(id) { return this.mapa.get(id) || []; }
  info(id) {
    const s = this.mapa.get(id); if (!s) return { online: false, room: '' };
    let room = ''; for (const c of s) if (c.sala) room = c.sala.code;
    return { online: true, room };
  }
}
