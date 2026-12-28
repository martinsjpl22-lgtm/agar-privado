// Pedidos HTTP ao serviço de contas (com o token da sessão, se houver).
import { A } from './estado.js';

export async function api(path, method = 'GET', body) {
  try {
    const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', ...(A.token ? { Authorization: 'Bearer ' + A.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    let d = {}; try { d = await r.json(); } catch (e) {} return { ok: r.ok, status: r.status, d };
  } catch (e) { return { ok: false, status: 0, d: { error: 'Sem ligação ao servidor.' } }; }
}
