// "Entrar com Google" de ponta a ponta, com uma Google de mentira (chave RSA gerada aqui).
import assert from 'node:assert';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { criarServidor } from '../servidor/app.js';
import { nomeBase } from '../servidor/contas/google.js';

let n = 0; const ok = m => { n++; console.log('  ✔', m); };
const CLIENTE = 'teste.apps.googleusercontent.com';
const par = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const meu = par(), outro = par();
const jwk = { ...meu.publicKey.export({ format: 'jwk' }), kid: 'k1' };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const sha = t => crypto.createHash('sha256').update(t).digest('base64url');
const idToken = (dados, chave = meu.privateKey, cab = { alg: 'RS256', kid: 'k1' }) => {
  const corpo = b64(cab) + '.' + b64(dados);
  return corpo + '.' + crypto.sign('RSA-SHA256', Buffer.from(corpo), chave).toString('base64url');
};

(async () => {
  const cfg = { porta: 0, tickHz: 25, envioHz: 25, botsGeral: 0, segredo: 'teste', admins: new Set(['chefe@ex.pt']), databaseUrl: '' };
  const app = criarServidor({ ...cfg, dataFile: path.join(os.tmpdir(), 'fish-google-' + process.pid + '.json'), googleClientId: CLIENTE, googleChaves: async () => [jwk] });
  await app.pronto; await new Promise(r => app.server.listen(0, r)); const base = 'http://127.0.0.1:' + app.server.address().port;
  const api = async (p, body, tok) => { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, d: await r.json() }; };

  assert.strictEqual((await api('/api/google')).d.ativo, true);
  // começa o pedido e devolve o que a Google receberia
  const inicio = async (extra = '') => {
    const verificador = crypto.randomBytes(32).toString('base64url');
    const r = await fetch(base + '/api/google/inicio?desafio=' + sha(verificador) + extra, { redirect: 'manual' });
    assert.strictEqual(r.status, 302);
    return { verificador, url: new URL(r.headers.get('location')) };
  };
  const retorno = async campos => { const r = await fetch(base + '/api/google/retorno', { method: 'POST', redirect: 'manual', body: new URLSearchParams(campos) }); assert.strictEqual(r.status, 303); return r.headers.get('location'); };
  const pessoa = (p, q, mais = {}) => ({ iss: 'https://accounts.google.com', aud: CLIENTE, exp: Math.floor(Date.now() / 1000) + 3600, nonce: q.get('nonce'), sub: p.sub, email: p.email, email_verified: true, given_name: p.nome, ...mais });
  // fluxo completo de uma pessoa: devolve a resposta da troca do código
  const entrar = async p => {
    const { verificador, url } = await inicio(), q = url.searchParams;
    const volta = await retorno({ state: q.get('state'), id_token: idToken(pessoa(p, q)) });
    const m = /^\/#google=([A-Za-z0-9_-]+)$/.exec(volta); assert(m, volta);
    return api('/api/google/trocar', { codigo: m[1], verificador });
  };

  { const { url } = await inicio(), q = url.searchParams;
    assert.strictEqual(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
    assert.deepStrictEqual([q.get('client_id'), q.get('response_type'), q.get('response_mode'), q.get('redirect_uri')], [CLIENTE, 'id_token', 'form_post', base + '/api/google/retorno']);
    assert(q.get('nonce') && q.get('state'));
    assert.strictEqual((await api('/api/me', null, q.get('state'))).s, 401);
    assert.strictEqual((await fetch(base + '/api/google/inicio?desafio=curto', { redirect: 'manual' })).status, 400); ok('início: manda para a Google com os dados certos'); }

  const joana = { sub: '111', email: 'Joana@ex.pt', nome: 'Joana' };
  let r = await entrar(joana); assert(r.s === 200 && r.d.user.username === 'Joana' && r.d.user.email === 'joana@ex.pt' && r.d.user.coins === 300 && !r.d.user.admin, JSON.stringify(r)); const id = r.d.user.id;
  assert.strictEqual((await api('/api/me', null, r.d.token)).s, 200); ok('pessoa nova: cria conta com 300 moedas e sessão válida');
  r = await entrar({ ...joana, email: 'mudou@ex.pt' }); assert.strictEqual(r.d.user.id, id); ok('segunda vez: a mesma conta');
  assert.strictEqual((await api('/api/login', { login: 'Joana', password: 'qualquer-coisa' })).s, 401); ok('conta só Google não entra com senha');
  r = await entrar({ sub: '222', email: 'j2@ex.pt', nome: 'Joana' }); assert.strictEqual(r.d.user.username, 'Joana2'); ok('nome repetido ganha um número');

  { const reg = await api('/api/register', { email: 'rui@ex.pt', username: 'Rui', password: 'senha-do-rui-1' });
    r = await entrar({ sub: '333', email: 'RUI@ex.pt', nome: 'Rodrigo' }); assert(r.s === 200 && r.d.user.id === reg.d.user.id && r.d.user.username === 'Rui');
    assert.strictEqual((await api('/api/login', { login: 'Rui', password: 'senha-do-rui-1' })).s, 200); ok('conta antiga com o mesmo email: entra nela e a senha continua a dar');
    r = await entrar({ sub: '444', email: 'chefe@ex.pt', nome: 'Chefe' }); assert.strictEqual(r.d.user.admin, true); ok('o administrador continua administrador'); }

  { const p = { sub: '555', email: 'mal@ex.pt', nome: 'Mal' };
    const tentar = async (fazer, esperado) => { const { url } = await inicio(), q = url.searchParams; const volta = await retorno(fazer(q)); assert.strictEqual(volta, '/#google-erro=' + esperado); };
    const com = mais => q => ({ state: q.get('state'), id_token: idToken(pessoa(p, q, mais)) });
    await tentar(com({ aud: 'outra-app' }), 'recusado'); await tentar(com({ iss: 'https://mau.example' }), 'recusado'); await tentar(com({ exp: 1 }), 'recusado');
    await tentar(com({ nonce: 'outro' }), 'recusado'); await tentar(com({ email_verified: false }), 'recusado');
    await tentar(q => ({ state: q.get('state'), id_token: idToken(pessoa(p, q), outro.privateKey) }), 'recusado');
    await tentar(q => ({ state: q.get('state'), id_token: idToken(pessoa(p, q), meu.privateKey, { alg: 'none', kid: 'k1' }) }), 'recusado');
    await tentar(q => ({ state: q.get('state') + 'x', id_token: idToken(pessoa(p, q)) }), 'expirou');
    await tentar(q => ({ state: q.get('state'), error: 'access_denied' }), 'cancelado');
    assert.strictEqual(await app.db.findByEmail('mal@ex.pt') || null, null); ok('tokens falsos, expirados ou de outra app são recusados e não criam conta'); }

  { const { verificador, url } = await inicio(), q = url.searchParams;
    const codigo = (await retorno({ state: q.get('state'), id_token: idToken(pessoa(joana, q)) })).split('=')[1];
    assert.strictEqual((await api('/api/google/trocar', { codigo, verificador: 'x'.repeat(43) })).s, 400);
    assert.strictEqual((await api('/api/google/trocar', { codigo, verificador })).s, 400); ok('o código só serve a quem começou o pedido, e uma única vez'); }

  { const { url } = await inicio('&app=1'), q = url.searchParams;
    assert(/^fishio:\/\/google\?codigo=[A-Za-z0-9_-]+$/.test(await retorno({ state: q.get('state'), id_token: idToken(pessoa(joana, q)) }))); ok('na app iOS o código volta para a app'); }

  assert.deepStrictEqual(['João Pedro', 'Zé', '  Ana-Maria  ', '李', 'a'.repeat(30)].map(nomeBase), ['Joao_Pedro', 'Peixe', 'AnaMaria', 'Peixe', 'a'.repeat(12)]); ok('nomes: sem acentos nem espaços, sempre válidos');
  app.fechar();

  const sem = criarServidor({ ...cfg, dataFile: path.join(os.tmpdir(), 'fish-google2-' + process.pid + '.json') });
  await sem.pronto; await new Promise(res => sem.server.listen(0, res)); const b2 = 'http://127.0.0.1:' + sem.server.address().port;
  assert.strictEqual((await (await fetch(b2 + '/api/google')).json()).ativo, false);
  assert.strictEqual((await fetch(b2 + '/api/google/inicio?desafio=' + sha('a'), { redirect: 'manual' })).status, 404); ok('sem ID de cliente: não há botão nem rotas');
  sem.fechar();
  console.log(n + ' verificações OK'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
