// Testes de rede: servidor completo, WebSocket real e ficheiros estáticos.
import assert from 'node:assert';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { criarServidor } from '../servidor/app.js';
import { abrir, de, criarSala, juntar } from './cliente-ws.js';

const app = criarServidor({ porta: 0, tickHz: 25, envioHz: 25, botsGeral: 23, segredo: 'teste', admins: new Set(), databaseUrl: '', dataFile: path.join(os.tmpdir(), 'fish-rede-' + process.pid + '.json') });
const { server } = app, rooms = app.no.salas;
let ok = 0; const feito = (...m) => { ok++; console.log('  ✔', ...m); };
console.log('Rede (WebSocket real):');
(async () => {
  await app.pronto;
  await new Promise(res => server.listen(0, res)); const port = server.address().port;
  const open = () => abrir(port);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const a = await open(); const init = await criarSala(a, 'Ana', { bots: 5 });
  assert.strictEqual(de(a, 'bemVindo')[0].envioHz, 25);
  assert( /^\d{4}$/.test(init.sala) && init.anfitriao === init.id); feito('olá com a versão; sala do grupo, código', init.sala, 'anfitrião');
  const b = await open(); const ib = await juntar(b, init, 'Rui'); await wait(400); assert(ib && ib.sala === init.sala && ib.anfitriao === init.id); assert(de(a, 'jogador').some(j => j.nome === 'Rui')); feito('amigo entra no grupo e na sala; Ana é avisada');
  const snaps = de(b, 'instantaneo'); assert(snaps.length > 5 && snaps[0].plantonNovo.length > 0 && snaps.at(-1).celulas.some(c => c.jogador === ib.id) && snaps.at(-1).tempo > snaps[0].tempo); feito('instantâneos a chegar (', snaps.length, 'em 0.4s ), plâncton enviado por diferenças');
  a.enviar({ configurarSala: { bots: 12 } }); b.enviar({ configurarSala: { bots: 0 } }); await wait(150);
  assert.strictEqual(rooms.get(init.sala).botTarget, 12); feito('só o anfitrião muda o nº de bots');
  const c = await open(); c.enviar({ entrar: { sala: 'NAOEXISTE', nome: 'x' } }); await wait(150); assert(de(c, 'erro').length); feito('sala inexistente devolve erro');
  const g = await open(); g.enviar({ entrar: { sala: 'GERAL', nome: 'Geral' } }); await wait(200); assert(de(g, 'entrou')[0].geral); feito('Sala Geral pública');
  const sr = rooms.get(init.sala), pb = sr.players.get(ib.id); pb.cells.length = 1; pb.cells[0].m = 200;
  b.enviar({ entrada: { dx: 600, dy: 600 } }); b.enviar({ dividir: {} }); b.enviar({ ejetar: {} }); await wait(500);
  const last = de(b, 'instantaneo').at(-1); assert(last.celulas.filter(x => x.jogador === ib.id).length >= 2);
  assert(pb.cells.every(c => c.merge < sr.agora + 120000), 'os temporizadores usam o relógio do jogo'); feito('direção/dividir/ejetar processados no servidor, no relógio do jogo');
  { // depois de morrer: 'ver' segue o maior da sala até reaparecer
    const [x, y, z] = [...sr.players.values()].filter(p => p.bot && p.alive), por = (p, m) => { p.cells.length = 1; p.cells[0].m = m; }, seg = () => de(b, 'instantaneo').at(-1).seguir;
    b.enviar({ ver: {} }); await wait(100); assert.strictEqual(seg(), 0, 'vivo não segue ninguém'); por(x, 3000); por(y, 1000); sr.die(pb, sr.agora); pb.cells = []; await wait(100); assert.strictEqual(seg(), 0);
    b.enviar({ ver: {} }); await wait(150); assert.strictEqual(seg(), x.id); assert(de(b, 'instantaneo').at(-1).celulas.some(c => c.jogador === x.id));
    por(y, 3200); await wait(120); assert.strictEqual(seg(), x.id, 'não salta por pouco'); por(y, 5000); await wait(120); assert.strictEqual(seg(), y.id);
    b.enviar({ reaparecer: {} }); await wait(150); assert(seg() === 0 && pb.alive && z); feito('depois de morrer dá para seguir o maior da sala; ao voltar acaba'); }
  a.enviar({ reiniciar: {} }); await wait(200); assert(de(b, 'reinicio').length); feito('anfitrião reinicia a partida');
  a.close(); await wait(200); const rr = rooms.get(init.sala); assert.strictEqual(rr.hostId, ib.id); feito('anfitrião sai → Rui passa a anfitrião');
  // protocolo: versão errada, mensagens antes do olá e texto são recusados
  const fechou = ws => new Promise(res => { ws.onclose = () => res(true); setTimeout(() => res(false), 1000); });
  const v = await abrir(port, { ola: false }); let f = fechou(v); v.enviar({ ola: { versao: 999 } }); assert(await f); assert.strictEqual(de(v, 'erro')[0].codigo, 'versao');
  const w = await abrir(port, { ola: false }); f = fechou(w); w.enviar({ entrar: { sala: 'GERAL' } }); assert(await f); assert.strictEqual(de(w, 'entrou').length, 0);
  const x = await open(); f = fechou(x); x.send('{"t":"join"}'); assert(await f); feito('versão errada, falta do olá ou texto: ligação fechada');
  const http = await fetch('http://127.0.0.1:' + port + '/'); assert(http.ok && (await http.text()).includes('fish.io'));
  for (const u of ['/proto/jogo.proto', '/partilhado/pb.js', '/partilhado/protocolo.js', '/js/main.js', '/js/desenho/criaturas.js', '/js/api-mods.js', '/mods/exemplo.js']) assert((await fetch('http://127.0.0.1:' + port + u)).ok, u);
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
