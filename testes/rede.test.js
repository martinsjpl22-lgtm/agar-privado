// Testes de rede: servidor completo, WebSocket real e ficheiros estáticos.
import assert from 'node:assert';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { criarServidor } from '../servidor/app.js';

const app = criarServidor({ porta: 0, tickHz: 25, envioHz: 25, botsGeral: 23, segredo: 'teste', admins: new Set(), databaseUrl: '', dataFile: path.join(os.tmpdir(), 'fish-rede-' + process.pid + '.json') });
const { server } = app, rooms = app.no.salas;
let ok = 0; const feito = (...m) => { ok++; console.log('  ✔', ...m); };
console.log('Rede (WebSocket real):');
(async () => {
  await app.pronto;
  await new Promise(res => server.listen(0, res)); const port = server.address().port;
  const open = () => new Promise((res, rej) => { const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws'); ws.msgs = []; ws.onmessage = e => ws.msgs.push(JSON.parse(e.data)); ws.onopen = () => res(ws); ws.onerror = rej; });
  const wait = ms => new Promise(r => setTimeout(r, ms)); const get = (ws, t) => ws.msgs.filter(m => m.t === t);
  const a = await open(); a.send(JSON.stringify({ t: 'join', create: true, bots: 5, name: 'Ana' })); await wait(300);
  const init = get(a, 'init')[0]; assert(init && /^\d{4}$/.test(init.code) && init.host === init.id); feito('criar sala privada, código', init.code, 'host');
  const b = await open(); b.send(JSON.stringify({ t: 'join', room: init.code.toLowerCase(), name: 'Rui' })); await wait(400);
  const ib = get(b, 'init')[0]; assert(ib && ib.code === init.code && ib.host === init.id); assert(get(a, 'pl').some(m => m.p[1] === 'Rui')); feito('amigo entra pelo código; Ana é avisada');
  const snaps = get(b, 's'); assert(snaps.length > 5 && snaps[0].pa.length > 0 && snaps.at(-1).c.some(c => c[1] === ib.id)); feito('snapshots a chegar (', snaps.length, 'em 0.4s ), pellets enviados por delta');
  a.send(JSON.stringify({ t: 'cfg', bots: 12 })); b.send(JSON.stringify({ t: 'cfg', bots: 0 })); await wait(150);
  assert.strictEqual(rooms.get(init.code).botTarget, 12); feito('só o host muda o nº de bots');
  const c = await open(); c.send(JSON.stringify({ t: 'join', room: 'NAOEXISTE', name: 'x' })); await wait(150); assert(get(c, 'err').length); feito('sala inexistente devolve erro');
  const g = await open(); g.send(JSON.stringify({ t: 'join', room: 'GERAL', name: 'Geral' })); await wait(200); assert(get(g, 'init')[0].def); feito('Sala Geral pública');
  const sr = rooms.get(init.code), pb = sr.players.get(ib.id); pb.cells.length = 1; pb.cells[0].m = 200;
  b.send(JSON.stringify({ t: 'm', x: 6000, y: 6000 })); b.send(JSON.stringify({ t: 'sp' })); b.send(JSON.stringify({ t: 'w' })); await wait(500);
  const last = get(b, 's').at(-1); assert(last.c.filter(x => x[1] === ib.id).length >= 2);
  assert(pb.cells.every(c => c.merge < sr.agora + 120000), 'os temporizadores usam o relógio do jogo'); feito('rato/split/eject processados no servidor, no relógio do jogo');
  a.send(JSON.stringify({ t: 'restart' })); await wait(200); assert(get(b, 'restart').length); feito('host reinicia a partida');
  a.close(); await wait(200); const rr = rooms.get(init.code); assert.strictEqual(rr.hostId, ib.id); feito('host sai → Rui passa a host');
  const http = await fetch('http://127.0.0.1:' + port + '/'); assert(http.ok && (await http.text()).includes('fish.io')); const js = await fetch('http://127.0.0.1:' + port + '/game.js'); assert(js.ok);
  assert([403, 404].includes((await fetch('http://127.0.0.1:' + port + '/..%2fservidor%2fapp.js')).status), 'não sai das pastas públicas');
  feito('ficheiros estáticos servidos (e nada fora das pastas públicas)');
  const raw = path => new Promise(res => { const s = net.connect(port, '127.0.0.1', () => s.write('GET ' + path + ' HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n')); let d = ''; s.on('data', x => (d += x)); s.on('close', () => res(d.split('\r\n')[0])); });
  assert(/ 400 /.test(await raw('/%'))); assert(/ 400 /.test(await raw('/%00'))); assert((await fetch('http://127.0.0.1:' + port + '/health')).ok); feito('endereços mal formados não derrubam o servidor');
  const rawWs = () => new Promise(res => { const s = net.connect(port, '127.0.0.1', () => s.write('GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n')); s.on('error', () => {}); s.once('data', () => res(s)); });
  const rawFrame = (op, len, fin) => { const h = Buffer.from([(fin ? 0x80 : 0) | op, 0x80 | 126, len >> 8, len & 255, 0, 0, 0, 0]); return Buffer.concat([h, Buffer.alloc(len, 97)]); }; // máscara a zeros
  const fa = await rawWs(); let shut = false; fa.on('close', () => (shut = true)); fa.resume(); fa.write(rawFrame(1, 16000, false)); fa.write(rawFrame(0, 16000, false)); await wait(300); assert(shut, 'fragmentos sem fim deviam fechar a ligação');
  const fb = await rawWs(); shut = false; fb.on('close', () => (shut = true)); fb.resume(); for (let i = 0; i < 40; i++) fb.write(rawFrame(i ? 0 : 1, 1 + 200, false)); await wait(300); assert(shut, 'fragmentos a mais'); feito('mensagem em fragmentos tem limite');
  const fc = await rawWs(); shut = false; fc.on('close', () => (shut = true)); fc.pause(); const ping = rawFrame(9, 16000, true);
  for (let i = 0; i < 4000 && !shut && fc.writable; i++) if (!fc.write(ping)) await new Promise(r => { const done = () => { fc.off('drain', done); fc.off('close', done); clearTimeout(to); r(); }; const to = setTimeout(done, 1000); fc.on('drain', done); fc.on('close', done); });
  await wait(300); assert(shut || !fc.writable, 'quem não lê as respostas é desligado'); fc.destroy(); feito('quem não lê as respostas é desligado');
  console.log('\nTodos os testes de rede passaram (' + ok + ').'); app.fechar(); process.exit(0);
})().catch(e => { console.error('FALHOU', e); process.exit(1); });
