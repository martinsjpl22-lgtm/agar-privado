// Passagem do jogo antigo para este: as sessões antigas continuam válidas e o administrador é reconhecido por hash.
import assert from 'node:assert';
import crypto from 'node:crypto';
import { verificarAntigo } from '../servidor/contas/jwt.js';
import { listaAdmins, papelDe } from '../servidor/contas/papeis.js';

const assinarAntigo = (id, validade, segredo) => { const b = id + '.' + validade; return b + '.' + crypto.createHmac('sha256', segredo).update(b).digest('base64url'); };
const amanha = Date.now() + 864e5;

assert.strictEqual(verificarAntigo(assinarAntigo(7, amanha, 's'), 's'), 7);
assert.strictEqual(verificarAntigo(assinarAntigo(7, amanha, 'outro'), 's'), 0);
assert.strictEqual(verificarAntigo(assinarAntigo(7, Date.now() - 1, 's'), 's'), 0);
assert.strictEqual(verificarAntigo(assinarAntigo(7, amanha, 's').replace(/^7/, '8'), 's'), 0);
assert.strictEqual(verificarAntigo('a.b.c', 's'), 0);
console.log('  ✔ sessão do jogo antigo aceite; adulterada ou expirada recusada');

const admins = listaAdmins(crypto.createHash('sha256').update('dono@ex.pt').digest('hex'));
assert.strictEqual(papelDe({ email: 'Dono@ex.pt' }, admins), 'admin');
assert.strictEqual(papelDe({ email: 'outro@ex.pt', role: 'jogador' }, admins), 'jogador');
assert.strictEqual(listaAdmins('').size, 1);
console.log('  ✔ administrador reconhecido pelo hash do email');
