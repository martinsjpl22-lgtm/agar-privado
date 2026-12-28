// Barramento de eventos do cliente: avisa quem quiser saber (HUD, mods) sem os módulos dependerem deles.
const ouvintes = new Map();

export function on(evento, fn) {
  let l = ouvintes.get(evento); if (!l) ouvintes.set(evento, l = new Set());
  l.add(fn); return () => off(evento, fn);
}
export function off(evento, fn) { const l = ouvintes.get(evento); if (l) l.delete(fn); }
export function emit(evento, dados) {
  const l = ouvintes.get(evento); if (!l) return;
  for (const fn of l) { try { fn(dados); } catch (e) { console.error('evento ' + evento, e); } }
}
