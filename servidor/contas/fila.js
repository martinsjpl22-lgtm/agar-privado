// Uma alteração de cada vez por conta: ler e gravar o inventário (compras e poderes usados) não se atropelam.
const filas = new Map();
export function emFila(id, f) {
  const p = (filas.get(id) || Promise.resolve()).then(f, f);
  filas.set(id, p);
  const limpar = () => { if (filas.get(id) === p) filas.delete(id); };
  p.then(limpar, limpar);
  return p;
}
