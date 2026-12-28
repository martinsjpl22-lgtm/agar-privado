// Sem SESSION_SECRET o segredo fica na base de dados, por isso um reinício do servidor não termina as sessões.
// Ficheiro à parte: o limite de registos por endereço é partilhado dentro do mesmo processo.
import assert from 'node:assert';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { criarServidor } from '../servidor/app.js';

const ficheiro = path.join(os.tmpdir(), 'fish-reinicio-' + process.pid + '.json');
const ligar = async () => {
  const a = criarServidor({ porta: 0, tickHz: 25, envioHz: 25, botsGeral: 0, segredo: '', admins: new Set(), databaseUrl: '', dataFile: ficheiro });
  await a.pronto; await new Promise(r => a.server.listen(0, r)); return a;
};
const pedir = (a, p, o) => fetch('http://127.0.0.1:' + a.server.address().port + p, o);

let a = await ligar();
const r = await pedir(a, '/api/register', { method: 'POST', body: JSON.stringify({ email: 'eva@ex.pt', username: 'Eva', password: 'senha-forte-9' }) });
assert.strictEqual(r.status, 200);
const { token } = await r.json(); a.fechar();
a = await ligar();
assert.strictEqual((await pedir(a, '/api/me', { headers: { Authorization: 'Bearer ' + token } })).status, 200);
a.fechar(); fs.rmSync(ficheiro, { force: true });
console.log('  ✔ a sessão continua válida depois de reiniciar, sem SESSION_SECRET');
process.exit(0);
