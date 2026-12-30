// Camada de rede do cliente (public/js/rede/), sem browser: regiões, transporte e sessão.
import assert from 'node:assert';
import os from 'node:os';
import path from 'node:path';
import { criarServidor } from '../servidor/app.js';
import { protocolo, VERSAO } from '../servidor/protocolo.js';
import { Endpoints, PADRAO } from '../public/js/rede/endpoints.js';
import { WebSocketClient, enderecoWs } from '../public/js/rede/websocket-client.js';
import { SessaoDeRede } from '../public/js/rede/sessao.js';

let ok = 0; const feito = m => { ok++; console.log('  ✔ ' + m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function ate(f, oque, ms = 4000) { const fim = Date.now() + ms; while (!f()) { if (Date.now() > fim) throw new Error('não aconteceu: ' + oque); await wait(5); } }
console.error = () => {}; // as tramas inválidas dos testes são de propósito

const guardaFalsa = (ini = {}) => { const m = new Map(Object.entries(ini)); return { m, get: k => m.get(k) || '', set: (k, v) => (v ? m.set(k, v) : m.delete(k)) }; };
const json = (corpo, status = 200) => new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { status });
const LOCAL = { hostname: 'casa', port: '3000', seguro: false };
const DUAS = [{ nome: 'Europa', url: '' }, { nome: 'América', url: 'wss://am.exemplo' }];
const TRES = [...DUAS, { nome: 'Ásia', url: 'wss://as.exemplo:8443/no' }];
const criarEndpoints = ({ regioes = DUAS, guarda = guardaFalsa(), pagina = LOCAL, fetch = async () => json({ regioes }), limiteMs = 50 } = {}) => new Endpoints({ fetch, guarda, pagina, limiteMs });

// WebSocket controlado pelo teste
let sockets = [];
class Falso {
  constructor(url) { this.url = url; this.readyState = 0; this.saida = []; this.fechos = 0; sockets.push(this); }
  send(b) { this.saida.push(...protocolo.lerCliente(b)); }
  close() { this.fechos++; this.readyState = 3; }
  abre() { this.readyState = 1; this.onopen(); }
  diz(...m) { const t = m.map(x => protocolo.doServidor(x)), b = Buffer.concat(t); this.onmessage({ data: new Uint8Array(b).buffer }); }
  cai() { this.readyState = 3; if (this.onclose) this.onclose(); }
}
const ultimo = () => sockets.at(-1);
const vivos = () => sockets.filter(s => s.readyState <= 1).length;
const BEMVINDO = { bemVindo: { versao: VERSAO, tickHz: 25, envioHz: 25 } };
function criarSessao(o = {}) {
  sockets = []; const visto = [], conta = { fechado: 0, ligado: 0, aLigar: 0 };
  const s = new SessaoDeRede({
    endpoints: o.endpoints || criarEndpoints(), versao: VERSAO, token: () => o.token || '', WebSocket: o.WebSocket || Falso,
    carregarProtocolo: o.carregarProtocolo || (async () => protocolo),
    tempos: { passo: 4, maximo: 12, ligar: 60, ola: 60, estavel: 30, ...o.tempos },
    avisos: { mensagem: (t, d) => visto.push([t, d]), aLigar: () => conta.aLigar++, ligado: () => conta.ligado++, fechado: () => conta.fechado++, podeMudarDeRegiao: () => o.podeMudar !== false, regiaoAlternativa: n => visto.push(['alternativa', n]) },
  });
  return { s, visto, conta };
}
// deixa a ligação em curso falhar e espera pela tentativa seguinte
async function falhar() { const n = sockets.length; ultimo().cai(); await ate(() => sockets.length > n, 'nova tentativa'); }

async function regioes() {
  let pedidos = 0; const e = criarEndpoints({ fetch: async u => { pedidos++; assert.strictEqual(u, '/api/regioes'); return json({ regioes: DUAS }); } });
  const [a, b] = await Promise.all([e.loadEndpoints(), e.loadEndpoints()]); assert.deepStrictEqual(a, DUAS); assert.strictEqual(a, b); await e.loadEndpoints(); assert.strictEqual(pedidos, 1);
  feito('loadEndpoints: um só pedido, mesmo com chamadas ao mesmo tempo');

  const nunca = (u, { signal }) => new Promise((r, x) => signal.addEventListener('abort', () => x(signal.reason)));
  for (const fetch of [async () => json('', 500), async () => json('<html>'), async () => json({}), async () => json({ regioes: [{ nome: 'X', url: 'http://x' }, null] }), async () => { throw new TypeError('sem rede'); }, nunca])
    assert.strictEqual(await criarEndpoints({ fetch }).loadEndpoints(), PADRAO);
  let falha = true; const r = criarEndpoints({ fetch: async () => (falha ? json('', 503) : json({ regioes: DUAS })) });
  await r.loadEndpoints(); assert.strictEqual(r.lista, null); falha = false; assert.deepStrictEqual(await r.loadEndpoints(), DUAS);
  feito('loadEndpoints: HTTP 5xx, JSON errado, sem rede ou sem resposta → só este servidor, e volta a pedir depois');

  const g = guardaFalsa(), s = criarEndpoints({ guarda: g }); await s.loadEndpoints();
  assert(!s.setEndPoint('wss://outro.exemplo')); assert.strictEqual(g.m.size, 0); assert(s.setEndPoint('wss://am.exemplo'));
  const outra = criarEndpoints({ guarda: g }); assert.strictEqual(outra.url, 'wss://am.exemplo'); assert(outra.explicita);
  await outra.loadEndpoints(); assert(outra.setEndPoint('')); const volta = criarEndpoints({ guarda: g }); assert(volta.url === '' && volta.explicita, 'escolher este servidor também é uma escolha');
  feito('setEndPoint: só regiões anunciadas; fica guardada, incluindo a deste servidor');

  const v = criarEndpoints({ guarda: guardaFalsa({ agar_regiao: 'wss://velha.exemplo' }) }); assert(!v.esquecerSeSaiu(), 'sem lista não se esquece nada');
  await v.loadEndpoints(); assert(v.esquecerSeSaiu()); assert(v.url === '' && !v.explicita && v.guarda.m.size === 0);
  assert.strictEqual(criarEndpoints({ guarda: guardaFalsa({ agar_regiao: 'javascript:1' }) }).url, '');
  const https = criarEndpoints({ pagina: { hostname: 'casa', port: '', seguro: true }, regioes: [...DUAS, { nome: 'Insegura', url: 'ws://x' }] });
  assert.deepStrictEqual(await https.loadEndpoints(), DUAS); assert.strictEqual(https.resolver('wss://u:p@x'), null);
  feito('região guardada que saiu da lista é esquecida; endereços inválidos e ws:// em https são recusados');
}

async function transporte() {
  assert.strictEqual(enderecoWs('casa', 3000), 'ws://casa:3000/ws'); assert.strictEqual(enderecoWs('am.exemplo', '', { seguro: true, base: '/no' }), 'wss://am.exemplo/no/ws'); assert.strictEqual(enderecoWs('[::1]', 80), 'ws://[::1]:80/ws');
  for (const [h, p] of [['', 1], ['a/b', 1], ['a@b', 1], ['a', 0], ['a', 70000], ['a', '1x']]) assert.throws(() => enderecoWs(h, p), { codigo: 'endereco' });
  feito('connectToHost: endereço com /ws; servidor ou porta inválidos são recusados');

  sockets = []; let caiu = 0; const lidas = [];
  const c = new WebSocketClient({ ler: protocolo.lerServidor, aoMensagem: m => lidas.push(m.msg), aoCair: () => caiu++, WebSocket: Falso, limiteMs: 20 });
  await assert.rejects(c.connectToHost('a b'), { codigo: 'endereco' }); assert(!c.ocupado);
  await assert.rejects(c.connectToHost('casa', 1), { codigo: 'timeout' }); assert(ultimo().fechos === 1 && !c.ocupado);
  let p = c.connectToHost('casa', 1); await assert.rejects(c.connectToHost('casa', 2), { codigo: 'ocupado' }); assert.strictEqual(sockets.length, 2);
  ultimo().cai(); await assert.rejects(p, { codigo: 'recusada' });
  p = c.connectToHost('casa', 1); c.releaseSocket(); await assert.rejects(p, { codigo: 'cancelada' }); assert.strictEqual(caiu, 0);
  feito('connectToHost: timeout, recusada, cancelada e segunda ligação recusada; o socket é sempre largado');

  p = c.connectToHost('casa', 1); ultimo().abre(); await p; await wait(30); assert(c.aberto && ultimo().binaryType === 'arraybuffer', 'o timeout acaba quando abre');
  ultimo().diz({ pong: { n: 1 } }, { reinicio: {} }); assert.deepStrictEqual(lidas, ['pong', 'reinicio']);
  const mau = new Uint8Array([5, 1]).buffer, s = ultimo(); for (let i = 0; i < 4; i++) s.onmessage({ data: mau }); s.diz({ pong: { n: 2 } }); assert(c.aberto && lidas.length === 3);
  for (let i = 0; i < 4; i++) s.onmessage({ data: 'texto' }); assert(c.aberto); s.onmessage({ data: mau }); assert(!c.ocupado && caiu === 1 && s.fechos === 1);
  feito('receiveOnSocket: várias mensagens por trama; ignora as ilegíveis e desiste à 5.ª seguida');
}

async function sessoes() {
  { const { s, visto, conta } = criarSessao({ token: 'abc' }); let correu = 0;
    s.quandoLigado(() => correu++); s.abrir(); s.abrir(); await ate(() => sockets.length, 'ligar'); await wait(10); assert.strictEqual(sockets.length, 1);
    assert.strictEqual(ultimo().url, 'ws://casa:3000/ws'); assert(!s.enviar('sair'), 'ainda não há ligação');
    ultimo().abre(); await wait(1); assert.deepStrictEqual(ultimo().saida[0].ola, { versao: VERSAO, token: 'abc' }); assert(correu === 1 && conta.aLigar === 1 && conta.ligado === 1);
    ultimo().diz(BEMVINDO); assert.strictEqual(visto[0][0], 'bemVindo');
    s.sendVector(10.6, -3.2); s.sendVector(1e9, -1e9); assert(!s.sendVector(NaN, 1) && !s.sendVector(1, Infinity));
    assert.deepStrictEqual(ultimo().saida.filter(m => m.msg === 'entrada').map(m => m.entrada), [{ dx: 11, dy: -3 }, { dx: 1e5, dy: -1e5 }]);
    feito('sessão: uma só ligação, olá em primeiro lugar, sendVector arredonda e limita');
    const velho = ultimo(); await falhar(); assert(conta.fechado === 1 && vivos() === 1 && velho.fechos === 1); s.fechar(); await wait(30); assert(sockets.length === 2 && vivos() === 0);
    feito('queda → avisa e volta a ligar; fechar() larga o socket e cancela o que estava pendente'); }

  { let soltar; const { s } = criarSessao({ carregarProtocolo: () => new Promise(r => { soltar = r; }) }); s.abrir(); s.fechar(); soltar(protocolo); await wait(20); assert.strictEqual(sockets.length, 0);
    let n = 0; const b = criarSessao({ carregarProtocolo: async () => { if (++n < 3) throw new Error('HTTP 503'); return protocolo; } }); b.s.abrir(); await ate(() => sockets.length, 'ligar'); assert(n === 3 && b.s.endpoints.url === ''); b.s.fechar();
    feito('protocolo que falha a carregar é pedido de novo; fechar() a meio não abre nada'); }

  { const { s } = criarSessao({ tempos: { estavel: 40 } }), esperas = []; const real = s.tentarDeNovo.bind(s); s.tentarDeNovo = () => { real(); esperas.push(Math.min(12, 4 * s.tentativas)); };
    s.abrir(); await ate(() => sockets.length, 'ligar'); for (let i = 0; i < 4; i++) { ultimo().abre(); await wait(1); ultimo().diz(BEMVINDO); await falhar(); }
    assert.deepStrictEqual(esperas, [4, 8, 12, 12]); ultimo().abre(); await wait(1); ultimo().diz(BEMVINDO); await wait(60); assert(s.tentativas === 0 && s.falhas === 0); s.fechar();
    feito('servidor que aceita e fecha logo: a espera cresce na mesma e só volta ao início com a ligação estável'); }

  { const { s, conta } = criarSessao({ tempos: { ola: 15 } }); s.abrir(); await ate(() => sockets.length, 'ligar'); ultimo().abre(); await ate(() => sockets.length === 2, 'tentar de novo'); assert.strictEqual(conta.fechado, 1); s.fechar();
    const v = criarSessao(); v.s.abrir(); await ate(() => sockets.length, 'ligar'); ultimo().abre(); await wait(1); ultimo().diz({ erro: { mensagem: 'x', codigo: 'versao' } }); ultimo().cai(); await wait(40);
    assert(sockets.length === 1 && v.visto[0][1].codigo === 'versao'); v.s.quandoLigado(() => {}); await ate(() => sockets.length === 2, 'tentar à mão'); v.s.fechar();
    feito('sem bemVindo desiste e tenta de novo; versão incompatível avisa e não insiste'); }
}

async function alternativas() {
  { const endpoints = criarEndpoints({ regioes: TRES }); await endpoints.loadEndpoints(); const { s, visto } = criarSessao({ endpoints });
    s.abrir(); await ate(() => sockets.length, 'ligar'); for (let i = 0; i < 9; i++) await falhar();
    assert.deepStrictEqual(sockets.map(x => x.url.split('/')[2]), ['casa:3000', 'casa:3000', 'casa:3000', 'am.exemplo', 'as.exemplo:8443', ...Array(5).fill('casa:3000')]);
    assert.strictEqual(sockets[4].url, 'wss://as.exemplo:8443/no/ws'); assert.strictEqual(visto.length, 0); assert.strictEqual(endpoints.guarda.m.size, 0); s.fechar();
    feito('maybeSetAlternativeConnectionHost: à 3.ª falha tenta cada região uma vez e volta à inicial, sem ciclos'); }

  for (const [nome, o] of [['escolha do jogador', { guarda: guardaFalsa({ agar_regiao: 'wss://am.exemplo' }) }], ['escolha deste servidor', { guarda: guardaFalsa({ agar_regiao_fixa: '1' }) }], ['grupo ou convite', { podeMudar: false }], ['mesma região com outro nome', { regioes: [DUAS[0], { nome: 'Cópia', url: 'ws://casa:3000/' }] }]]) {
    const endpoints = criarEndpoints(o); await endpoints.loadEndpoints(); const { s } = criarSessao({ endpoints, podeMudar: o.podeMudar });
    s.abrir(); await ate(() => sockets.length, 'ligar'); for (let i = 0; i < 5; i++) await falhar(); assert.strictEqual(new Set(sockets.map(x => x.url)).size, 1, nome); s.fechar();
  }
  feito('não muda de região com escolha explícita, grupo ou convite, nem para o mesmo endereço');

  for (const m of [{ erro: { mensagem: 'x', codigo: 'versao' } }, { sessao: { ok: false } }]) {
    const endpoints = criarEndpoints(); await endpoints.loadEndpoints(); const { s, visto } = criarSessao({ endpoints, token: 'abc' });
    s.abrir(); await ate(() => sockets.length, 'ligar'); for (let i = 0; i < 3; i++) await falhar(); assert.strictEqual(endpoints.nome, 'América');
    ultimo().abre(); await wait(1); ultimo().diz(m); assert(!visto.some(x => x[0] === 'erro' || x[0] === 'sessao')); await ate(() => sockets.length === 5, 'voltar'); assert.strictEqual(ultimo().url, 'ws://casa:3000/ws'); s.fechar();
  }
  feito('alternativa com outra versão ou outro segredo é posta de parte, sem recarregar nem terminar a sessão');
}

async function servidorReal() {
  const criar = async nome => { const app = criarServidor({ porta: 0, tickHz: 25, envioHz: 25, botsGeral: 2, segredo: 'teste', admins: new Set(), databaseUrl: '', dataFile: path.join(os.tmpdir(), `fish-${nome}-${process.pid}.json`) }); await app.pronto; await new Promise(r => app.server.listen(0, '127.0.0.1', r)); return app; };
  const casa = await criar('casa'), america = await criar('america'), porta = a => a.server.address().port, urlAm = 'ws://127.0.0.1:' + porta(america);
  const base = 'http://127.0.0.1:' + porta(casa);
  assert.deepStrictEqual(await criarEndpoints({ fetch: (u, o) => fetch(base + u, o), limiteMs: 3000 }).loadEndpoints(), [{ nome: 'Europa', url: '' }]);
  const endpoints = criarEndpoints({ pagina: { hostname: '127.0.0.1', port: String(porta(casa)), seguro: false }, regioes: [DUAS[0], { nome: 'América', url: urlAm }] }); await endpoints.loadEndpoints();
  const { s, visto, conta } = criarSessao({ endpoints, WebSocket: globalThis.WebSocket, tempos: { passo: 20, maximo: 60, ligar: 2000, ola: 2000 } });
  const de = t => visto.filter(v => v[0] === t).map(v => v[1]);
  s.quandoLigado(() => s.enviar('entrar', { sala: 'GERAL', nome: 'Ana' })); await ate(() => de('instantaneo').length > 3, 'estados');
  const sala = casa.no.salas.get('GERAL'), p = sala.players.get(de('entrou')[0].id); p.cells[0].x = 5000; p.cells[0].y = 5000;
  assert(s.sendVector(700, -300)); await wait(400); assert(p.cells[0].x > 5010 && p.cells[0].y < 4995, 'o servidor move para onde se aponta');
  feito('servidor real: entrar na sala, receber estados e enviar a direção');
  casa.fechar(); casa.server.closeAllConnections?.(); await new Promise(r => casa.server.close(r));
  await ate(() => de('alternativa').length, 'mudar de região'); assert(conta.fechado === 1 && de('alternativa')[0] === 'América' && endpoints.url === urlAm && s.ligado);
  s.quandoLigado(() => s.enviar('entrar', { sala: 'GERAL', nome: 'Ana' })); await ate(() => [...america.no.salas.get('GERAL').players.values()].some(x => x.name === 'Ana'), 'entrar na alternativa');
  s.fechar(); await ate(() => ![...america.no.salas.get('GERAL').players.values()].some(x => x.name === 'Ana'), 'o servidor largar o jogador');
  feito('servidor real em baixo: passa à região alternativa e joga lá; ao sair o jogador desaparece'); america.fechar();
}

console.log('Rede do cliente:');
(async () => {
  await regioes(); await transporte(); await sessoes(); await alternativas(); await servidorReal();
  console.log('Todos os testes da rede do cliente passaram (' + ok + ').'); process.exit(0);
})().catch(e => { console.log('FALHOU', e); process.exit(1); });
