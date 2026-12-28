// Testes do motor (o tick do servidor) e do ciclo de passo fixo.
import assert from 'node:assert';
import fs from 'node:fs';
import { Room } from '../servidor/jogo/sala.js';
import { CFG } from '../servidor/jogo/constantes.js';
import { criarCiclo } from '../servidor/jogo/ciclo.js';
import { NoDeJogo } from '../servidor/jogo/no.js';
import { Matchmaking } from '../servidor/salas/matchmaking.js';
import { protocolo } from '../servidor/protocolo.js';
const rad = m => 10 * Math.sqrt(m);
let ok = 0; const t = (n, f) => { f(); ok++; console.log('  ✔', n); };
const mk = (bots = 0) => { const r = new Room('T', { bots }); r.fill(); r.pCount = 0; r.grid.clear(); r.viruses = []; r.vTarget = 0; return r; };
const human = (r, name) => r.addHuman(() => true, name);
const place = (p, x, y, m) => { p.cells.length = 1; Object.assign(p.cells[0], { x, y, m, bx: 0, by: 0, merge: 0 }); p.tx = x; p.ty = y; p.cx = x; p.cy = y; };
const tick = (r, n = 1) => { for (let i = 0; i < n; i++) r.step(0.04); };

console.log('Motor:');
t('sala vazia há mais de 30 min desaparece (e uma recente não)', () => {
  const mm = new Matchmaking(new NoDeJogo(), { botsGeral: 0 }); const a = mm.criar({ bots: 0 }), b = mm.criar({ bots: 0 });
  a.emptySince = Date.now() - 31 * 60 * 1000; b.emptySince = Date.now() - 60 * 1000; mm.limpar();
  assert(!mm.procurar(a.code) && mm.procurar(b.code) && mm.procurar('GERAL'));
});
t('rede: lançada na direção do rato prende o adversário 5 s (não anda nem divide) e depois solta', () => {
  const r = mk(); const a = human(r, 'A'), b = human(r, 'B'); place(a, 1000, 1000, 80); place(b, 1500, 1000, 80);
  a.tx = 3000; a.ty = 1000; b.tx = 1500; b.ty = 3000; assert(r.usePower(a, 'rede')); assert(!r.usePower(a, 'rede'), 'em recarga');
  for (let i = 0; i < 20 && !(b.fx.net > r.agora); i++) r.step(0.04);
  assert(b.fx.net > r.agora + 4000, 'B preso'); const y0 = b.cells[0].y; tick(r, 10); assert(Math.abs(b.cells[0].y - y0) < 1, 'B parado');
  b.lastSplit = 0; r.split(b); assert.strictEqual(b.cells.length, 1, 'preso não divide');
  b.fx.net = 0; tick(r, 10); assert(b.cells[0].y > y0 + 5, 'B volta a mexer-se');
});
t('rede falha se o alvo tem escudo de bolha; escudo impede ser comido', () => {
  const r = mk(); const a = human(r, 'A'), b = human(r, 'B'); place(a, 1000, 1000, 80); place(b, 1400, 1000, 80); a.tx = 3000; a.ty = 1000;
  b.fx.shield = r.agora + 4000; r.usePower(a, 'rede'); tick(r, 20); assert(!(b.fx.net > r.agora), 'escudo bloqueia a rede');
  const c = human(r, 'C'), d = human(r, 'D'); place(c, 4000, 4000, 200); place(d, 4005, 4000, 50); d.fx.shield = r.agora + 4000; tick(r); assert(d.alive, 'escudo: não é comido');
  d.fx.shield = 0; tick(r); assert(!d.alive, 'sem escudo é comido');
});
t('jato acelera 80% e íman apanha plâncton ao dobro da distância', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 1000, 1000, 100); a.tx = 5000; a.ty = 1000; tick(r, 10); const d0 = a.cells[0].x - 1000;
  place(a, 1000, 1000, 100); a.tx = 5000; a.ty = 1000; r.usePower(a, 'jato'); tick(r, 10); const d1 = a.cells[0].x - 1000; assert(d1 > d0 * 1.6, 'jato: ' + d0 + ' → ' + d1);
  const b = human(r, 'B'); place(b, 3000, 3000, 100); const pe = { id: 9999, x: 3000 + 140, y: 3000, col: 0 }; const k = Math.floor(pe.x / 200) * 100 + Math.floor(pe.y / 200); if (!r.grid.has(k)) r.grid.set(k, new Set()); r.grid.get(k).add(pe); r.pCount++;
  r.step(0.04); assert(r.grid.get(k).has(pe), 'sem íman não apanha (raio 96)'); r.usePower(b, 'iman'); r.step(0.04); assert(!r.grid.get(k).has(pe), 'com íman apanha');
});
t('concha aparece (20 s) e é recolhida → cardume de 100 peixes entra e é comido', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 3000, 3000, 50); a.w = 1920; a.h = 1080;
  assert(!r.shell); for (let i = 0; i < 520; i++) { a.tx = a.cells[0].x; a.ty = a.cells[0].y; r.step(0.04); if (r.shell) break; } assert(r.shell, 'concha devia aparecer');
  const msgs = []; a.send = s => { msgs.push(s); return true; };
  place(a, r.shell.x, r.shell.y, 50); r.step(0.04);
  assert(!r.shell && a.shoalQ >= 0 && msgs.some(m => m.evento && m.evento.tipo === 'shell'), 'recolhida');
  let max = 0, m0 = a.cells[0].m; for (let i = 0; i < 400; i++) { r.step(0.04); max = Math.max(max, r.shoal.length); }
  assert(max >= 60, 'muitos peixes em simultâneo: ' + max); assert.strictEqual(r.shoal.length, 0, 'todos comidos ou expirados');
  assert(a.cells[0].m > m0 + 500, 'cresceu ~600: ' + (a.cells[0].m - m0));
});
t('concha só de 60 em 60 s e só há uma', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 100, 100, 50); r.shellT = 0.01; r.step(0.04); const first = r.shell; assert(first);
  r.shellT = 0.01; r.step(0.04); assert(r.shell && r.shell.id !== first.id); assert.strictEqual(r.shellT > 59, true);
});
t('bots não recolhem conchas', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 100, 100, 50); const b = r.makePlayer('B', true, null, ''); r.spawn(b); r.shell = { id: 1, x: b.cells[0].x, y: b.cells[0].y }; r.step(0.04); assert(r.shell);
});
t('comer célula menor (>25% mais massa) e crescer', () => {
  const r = mk(); const a = human(r, 'A'), b = human(r, 'B');
  place(a, 1000, 1000, 100); place(b, 1005, 1000, 50); tick(r);
  assert(!b.alive, 'B devia morrer'); assert(a.cells[0].m > 148, 'A absorve massa'); assert.strictEqual(b.killer, 'A');
});
t('não come célula de tamanho parecido', () => {
  const r = mk(); const a = human(r, 'A'), b = human(r, 'B');
  place(a, 1000, 1000, 100); place(b, 1003, 1000, 90); tick(r); assert(a.alive && b.alive);
});
t('comer pellets', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 2000, 2000, 20);
  for (let i = 0; i < 5; i++) { const pe = { id: 9000 + i, x: 2000 + i, y: 2000, col: 0 }; const k = Math.floor(pe.x / 200) * 100 + Math.floor(pe.y / 200); if (!r.grid.has(k)) r.grid.set(k, new Set()); r.grid.get(k).add(pe); r.pCount++; }
  const before = a.cells[0].m; r.step(0.04); assert(a.cells[0].m > before + 4.5);
});
t('dividir (ESPAÇO): 2 células, massa conservada, impulso', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 3000, 3000, 100); a.tx = 4000; a.ty = 3000;
  r.split(a, r.agora + 1000); assert.strictEqual(a.cells.length, 2);
  assert(Math.abs(a.cells[0].m + a.cells[1].m - 100) < 1e-9); tick(r, 10);
  assert(Math.abs(a.cells[1].x - a.cells[0].x) > 60, 'células separam-se');
});
t('não divide abaixo da massa mínima nem acima de 16 células', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 3000, 3000, 30); r.split(a, r.agora + 1000); assert.strictEqual(a.cells.length, 1);
  place(a, 3000, 3000, 20000); for (let i = 1; i < 8; i++) r.split(a, r.agora + 1000 + i * 200); assert(a.cells.length <= 16);
});
t('ejetar massa (W): perde 16, cria bola de 12 e fica a mover-se', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 3000, 3000, 100); a.tx = 4000; a.ty = 3000;
  r.eject(a, r.agora + 1000); assert.strictEqual(a.cells[0].m, 84); assert.strictEqual(r.ejects.length, 1);
  const x0 = r.ejects[0].x; tick(r, 5); assert(r.ejects[0].x > x0 + 50);
});
t('alimentar vírus 7x cria novo vírus', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 100, 100, 20); r.addVirus(3000, 3000);
  for (let i = 0; i < 7; i++) r.ejects.push({ id: 700 + i, x: 3000, y: 2900, m: 12, bx: 0, by: 400, hue: 1, born: 0, o: 99, dead: false });
  r.vTarget = 2; tick(r, 2); assert.strictEqual(r.viruses.length, 2, 'novo vírus (havia menos do que o número fixo)');
});
t('vírus: explode um → aparece logo outro; alimentado → sai um novo que conta (fica a mais, sem reposição)', () => {
  const r = mk(); r.vTarget = 3; tick(r); assert.strictEqual(r.viruses.length, 3);
  const a = human(r, 'A'); const v = r.viruses[0]; place(a, v.x, v.y, 400); tick(r); assert.strictEqual(r.viruses.length, 3, 'reposto logo'); assert(!r.viruses.includes(v));
  const w = r.viruses[0]; for (let i = 0; i < 7; i++) r.ejects.push({ id: 900 + i, x: w.x, y: w.y - 100, m: 12, bx: 0, by: 400, hue: 1, born: 0, o: 99, dead: false });
  tick(r, 2); assert.strictEqual(r.viruses.length, 4, 'o novo conta: 4'); assert(r.viruses.includes(w) && !w.bx && !w.by, 'o alimentado fica no sítio');
  const nv = r.viruses.find(x => x !== w && (x.bx || x.by)); assert(nv, 'saiu um vírus novo'); const n0 = r.viruses.length; tick(r, 30); assert.strictEqual(r.viruses.length, n0, 'não aparecem mais enquanto houver vírus a mais');
});
t('vírus explode célula grande em várias', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 3000, 3000, 400); r.addVirus(3000, 3000); tick(r);
  assert(a.cells.length > 5, 'células: ' + a.cells.length); assert.strictEqual(r.viruses.length, 0);
  const tot = a.cells.reduce((s, c) => s + c.m, 0); assert(tot > 390 && tot <= 400);
});
t('célula pequena passa pelo vírus sem explodir', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 3000, 3000, 60); r.addVirus(3000, 3000); tick(r); assert.strictEqual(a.cells.length, 1); assert.strictEqual(r.viruses.length, 1);
});
t('células próprias separam-se durante o cooldown e unem-se depois', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 3000, 3000, 200); r.split(a, r.agora + 1000);
  a.tx = a.cells[0].x; a.ty = a.cells[0].y; a.cells.forEach(c => { c.x = 3000; c.y = 3000; c.bx = c.by = 0; }); tick(r, 3);
  assert.strictEqual(a.cells.length, 2); assert(Math.hypot(a.cells[0].x - a.cells[1].x, a.cells[0].y - a.cells[1].y) > 20, 'empurradas');
  a.cells.forEach(c => (c.merge = 0)); tick(r, 80); assert.strictEqual(a.cells.length, 1); assert(Math.abs(a.cells[0].m - 200) < 5);
});
t('limites da arena', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 10, 10, 100); a.tx = -500; a.ty = -500; tick(r, 100);
  assert(a.cells[0].x >= 0 && a.cells[0].y >= 0); a.tx = 99999; a.ty = 99999; tick(r, 800); assert(a.cells[0].x <= CFG.W);
});
t('célula maior é mais lenta', () => {
  const r = mk(); const a = human(r, 'A'), b = human(r, 'B'); place(a, 1000, 1000, 10); place(b, 1000, 4000, 2000); a.tx = b.tx = 6000; a.ty = 1000; b.ty = 4000;
  tick(r, 25); assert(a.cells[0].x - 1000 > (b.cells[0].x - 1000) * 2);
});
t('respawn após morrer', () => {
  const r = mk(); const a = human(r, 'A'), b = human(r, 'B'); place(a, 1000, 1000, 100); place(b, 1005, 1000, 50); tick(r); assert(!b.alive);
  r.spawn(b); assert(b.alive && b.cells.length === 1);
});
// bots do administrador (servos)
const runFake = (r, n) => tick(r, n);
const mins = (r, o) => [...r.players.values()].filter(p => p.minion && p.owner === o.id);
t('servos: ligar 40, não contam como bots nem na classificação, desligar', () => {
  const r = mk(5); const a = human(r, 'A'); place(a, 5000, 5000, 500);
  const st = r.setMinions(a, true, 'track'); assert.deepStrictEqual(st, { on: true, mode: 'track', n: 40 }); assert.strictEqual(mins(r, a).length, 40);
  assert(mins(r, a).every(m => m.cells[0].m === 100 && m.hue === a.hue)); r.setBots(5); assert.strictEqual([...r.players.values()].filter(p => p.bot && !p.minion).length, 5);
  r.dropMinion(mins(r, a)[0], true); assert.deepStrictEqual(r.setMinions(a, null, 'farm'), { on: true, mode: 'farm', n: 39 }); r.dropMinion(mins(r, a)[0]); assert.strictEqual(mins(r, a).length, 39, 'renova: saiu 1, entrou 1'); assert(mins(r, a).every(m => m.mode === 'farm'));
  r.setMinions(a, true, 'farm'); assert.strictEqual(mins(r, a).length, 40);
  runFake(r, 25); assert(!r.lbMsg.lugares.some(x => x.nome === 'Bot'));
  assert.deepStrictEqual(r.setMinions(a, false), { on: false, mode: 'farm', n: 0 }); assert.strictEqual(mins(r, a).length, 0);
});
t('servos track: dono pequeno → dão-lhe comida, depois dividem-se para dentro dele; nunca o comem', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 5000, 5000, 40); r.setMinions(a, true, 'track'); a.minionsOn = false;
  for (const m of mins(r, a)) place(m, 5000 + 400 + Math.random() * 300, 5000 + Math.random() * 300, 100);
  let ej = 0, sp = 0; const oe = r.eject.bind(r), os = r.split.bind(r); r.eject = (p, n) => { if (p.minion) ej++; return oe(p, n); }; r.split = (p, n) => { if (p.minion) sp++; return os(p, n); };
  runFake(r, 200); assert(a.alive, 'o dono nunca é comido'); assert(ej > 0 && sp > 0, 'alimentam e dividem-se: ' + ej + '/' + sp);
  assert(a.cells.reduce((s, c) => s + c.m, 0) > 40 * 100 * 0.6, 'o dono ficou com a massa deles');
});
t('servos track: dono grande → entram/dividem-se direto, sem dar comida', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 5000, 5000, 2000); r.setMinions(a, true, 'track'); a.minionsOn = false;
  for (const m of mins(r, a)) place(m, 5000 + 800, 5000 + Math.random() * 400, 100);
  let ej = 0; const oe = r.eject.bind(r); r.eject = (p, n) => { if (p.minion) ej++; return oe(p, n); };
  runFake(r, 150); assert.strictEqual(ej, 0); assert.strictEqual(mins(r, a).length, 0);
});
t('servos comem comida e podem ser comidos por outros', () => {
  const r = mk(); const a = human(r, 'A'), b = human(r, 'B'); place(a, 5600, 6000, 50); place(b, 8000, 8000, 50); a.minionsOn = false; r.setMinions(a, true, 'track'); a.minionsOn = false;
  const m = mins(r, a)[0]; for (const q of mins(r, a).slice(1)) r.dropMinion(q, true); place(m, 6000, 6000, 100); m.mode = 'shooter';
  for (let i = 0; i < 30; i++) { const x = 6000 + 150 + i * 12, y = 6000, k = Math.floor(x / 200) * 100 + Math.floor(y / 200); let st = r.grid.get(k); if (!st) r.grid.set(k, (st = new Set())); st.add({ id: r.nid++, x, y, col: 0 }); r.pCount++; }
  const before = m.cells[0].m; runFake(r, 100); assert(m.cells.reduce((s, c) => s + c.m, 0) > before + 2, 'comeu comida');
  place(b, m.cells[0].x + 50, m.cells[0].y, 600); runFake(r, 3); assert(!r.players.has(m.id), 'foi comido por B');
});
t('servos feed: giram onde estão a soltar massa até ficarem sem e saem', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 5000, 5000, 1000); r.setMinions(a, true, 'feed'); const msgs = []; a.send = s => { msgs.push(s); return true; };
  for (const m of mins(r, a)) place(m, 9000, 9000, 200);
  const m0 = mins(r, a)[0], dirs = new Set(), m0start = 200; let ej = 0; const oe = r.eject.bind(r); r.eject = (p, now) => { if (p === m0) { ej++; dirs.add(Math.round(Math.atan2(p.ty - p.cells[0].y, p.tx - p.cells[0].x) * 2)); } return oe(p, now); };
  runFake(r, 25); assert(ej >= 3 && dirs.size >= 3, 'deve girar a soltar massa'); assert(m0.cells[0].m < m0start - 30 && m0.hold); assert(Math.hypot(m0.cells[0].x - 9000, m0.cells[0].y - 9000) < 30, 'fica onde está, longe do dono');
  runFake(r, 300); assert.strictEqual(mins(r, a).length, 40); assert(!r.players.has(m0.id), 'o primeiro ficou vazio e saiu (foi substituído)');
});
t('servos farm: atiram-se ao vírus e explodem', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 2000, 2000, 300); r.setMinions(a, true, 'farm');
  const ms = mins(r, a).slice(1); for (const m of ms) r.dropMinion(m, true); a.minionsOn = false; const m = mins(r, a)[0]; place(m, 5000, 5000, 100); r.addVirus(5400, 5000); const v0 = r.viruses[0];
  runFake(r, 60); assert(m.cells.length >= 3, 'explodiu em pedaços (mesmo com 100 de massa)'); assert(!r.viruses.includes(v0), 'o vírus foi usado');
});
t('servos shooter: alimentam o vírus e disparam-no contra quem está ao lado', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 4000, 5000, 300); const b = human(r, 'B'); r.addVirus(5000, 5000); place(b, 5000, 5000 + 100 + rad(2000) + 120, 2000);
  r.setMinions(a, true, 'shooter'); for (const [i, m] of mins(r, a).entries()) place(m, 4600 + (i % 5) * 20, 4500 + (i / 5 | 0) * 20, 100);
  const b0 = b.cells.length; let popped = false;
  for (let i = 0; i < 400 && !popped; i++) { b.tx = b.cells[0].x; b.ty = b.cells[0].y; r.step(0.04); if (b.cells.length > b0) popped = true; }
  assert(popped, 'B deve ter explodido com o vírus disparado');
});
t('servos nascem espalhados por toda a arena', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 5000, 5000, 100); r.setMinions(a, true, 'track');
  const xs = mins(r, a).map(m => m.cells[0].x), ys = mins(r, a).map(m => m.cells[0].y);
  assert(Math.max(...xs) - Math.min(...xs) > CFG.W * 0.5 && Math.max(...ys) - Math.min(...ys) > CFG.H * 0.5, 'espalhados pela arena');
  assert(mins(r, a).every(m => m.cells[0].m === 100));
});
t('servos: saem quando o dono sai da sala; reiniciar limpa-os', () => {
  const r = mk(); const a = human(r, 'A'), b = human(r, 'B'); r.setMinions(a, true); r.setMinions(b, true); assert.strictEqual(r.players.size, 82);
  r.removePlayer(a.id); assert.strictEqual(mins(r, a).length, 0); assert.strictEqual(mins(r, b).length, 40); r.restart(); assert.strictEqual(r.players.size, 1);
});
t('configurar bots 0..115 e reiniciar', () => {
  const r = mk(); human(r, 'A'); r.setBots(115); assert.strictEqual([...r.players.values()].filter(p => p.bot).length, 115);
  r.setBots(0); assert.strictEqual(r.players.size, 1); r.setBots(999); assert.strictEqual(r.botTarget, 115); r.setBots(5); r.restart();
  assert(r.pCount > 1300 && r.viruses.length === CFG.VIRUSES);
});

console.log('Simulação com 115 bots + 10 humanos (60 s de jogo):');
const r = new Room('S', { bots: 115, seed: 7, codificar: protocolo.doServidor }); const hs = []; for (let i = 0; i < 10; i++) hs.push(human(r, 'H' + i));
hs.forEach((h, i) => { h.w = 1920; h.h = 1080; });
let max = 0, sum = 0, bytes = 0, N = 1500; const t0 = process.hrtime.bigint();
for (let i = 0; i < N; i++) {
  hs.forEach(h => { if (!h.alive) r.spawn(h); else if (i % 20 === 0) { h.tx = Math.random() * CFG.W; h.ty = Math.random() * CFG.H; } if (i % 120 === 0) r.split(h); if (i % 60 === 0) r.eject(h); h.send = s => { bytes += s.length; return true; }; });
  const a = process.hrtime.bigint(); r.step(0.04); r.snapshot(); const d = Number(process.hrtime.bigint() - a) / 1e6; max = Math.max(max, d); sum += d;
}
const alive = [...r.players.values()].filter(p => p.alive && p.bot); const masses = alive.map(p => p.cells.reduce((s, c) => s + c.m, 0)).sort((a, b) => b - a);
console.log(`  tick médio ${(sum / N).toFixed(2)} ms, máx ${max.toFixed(1)} ms (orçamento 40 ms); tráfego ~${(bytes / (N / 25) / 10 / 1024).toFixed(1)} KB/s por cliente`);
console.log(`  bots vivos ${alive.length}/115, maior massa ${masses[0] | 0}, mediana ${masses[masses.length >> 1] | 0}, pellets ${r.pCount}, vírus ${r.viruses.length}`);
assert(sum / N < 20, 'tick demasiado lento'); assert(masses[0] > 60, 'bots devem crescer'); ok++;

console.log('Passo fixo e semente:');
const contar = envioMs => { let p = 0, e = 0; const c = criarCiclo({ passoMs: 40, envioMs, aoPasso: () => p++, aoEnviar: () => e++ }); c(0); for (let t2 = 7; t2 <= 10000; t2 += 7) c(t2); c(10000); return [p, e]; };
t('passo fixo: 10 s = 250 passos, seja qual for o intervalo do temporizador', () => assert.deepStrictEqual(contar(40), [250, 250]));
t('envio desligado da simulação: 12,5 Hz e 20 Hz', () => { assert.deepStrictEqual(contar(80), [250, 125]); assert.deepStrictEqual(contar(50), [250, 200]); });
t('atraso grande: no máximo 5 passos de uma vez e o resto é descartado', () => {
  let p = 0; const c = criarCiclo({ passoMs: 40, envioMs: 40, aoPasso: () => p++, aoEnviar() {} }); c(0); assert.strictEqual(c(3000), 5); assert.strictEqual(c(3040), 1); assert.strictEqual(p, 6);
});
const partida = seed => { const r = new Room('D', { bots: 30, seed }); const h = human(r, 'H'); for (let i = 0; i < 600; i++) { if (!h.alive) r.spawn(h); else { h.tx = 5000 + Math.sin(i / 30) * 3000; h.ty = 5000 + Math.cos(i / 40) * 3000; } if (i % 50 === 0) r.split(h); if (i % 7 === 0) r.eject(h); r.step(0.04); }
  return JSON.stringify([...r.players.values()].map(p => p.cells.map(c => [c.x, c.y, c.m]))) + r.pCount + ':' + r.viruses.map(v => v.x | 0); };
t('mesma semente e mesmas entradas → mesma partida; outra semente → partida diferente', () => { const a = partida(123); assert.strictEqual(partida(123), a); assert.notStrictEqual(partida(124), a); });
t('o motor não usa o relógio do servidor', () => {
  const n = ['sala.js', 'bots.js', 'servos.js', 'poderes.js', 'vista.js'].reduce((s, f) => s + (fs.readFileSync(new URL('../servidor/jogo/' + f, import.meta.url), 'utf8').match(/Date\.now\(\)/g) || []).length, 0);
  assert.strictEqual(n, 2, 'só emptySince (limpeza de salas)');
});
t('sem macros só passa uma divisão e uma bolha de cada vez; com macros passa a rajada', () => {
  for (const [r, celulas, bolhas] of [[mk(), 2, 1], [new Room('M', { bots: 0, seed: 3, macros: true }), 16, 2]]) {
    const a = human(r, 'A'); place(a, 3000, 3000, 20000); const quando = r.agora + 1000;
    for (let i = 0; i < 4; i++) r.split(a, quando);
    assert.strictEqual(a.cells.length, celulas);
    place(a, 3000, 3000, 500); r.ejects.length = 0; for (let i = 0; i < 4; i++) r.eject(a, quando);
    assert.strictEqual(r.ejects.length, bolhas);
  }
});
t('segurar o botão (um pedido a cada 100 ms) não perde bolhas, mesmo com o relógio em passos', () => {
  const r = mk(); const a = human(r, 'A'); place(a, 3000, 3000, 20000); let n = 0;
  for (let ms = 1000; ms <= 3000; ms += 100) { const antes = r.ejects.length; r.eject(a, r.agora + Math.floor(ms / 40) * 40); if (r.ejects.length > antes) n++; }
  assert.strictEqual(n, 21);
});
t('a Sala Geral nunca tem macros nem zoom livre', () => {
  assert.deepStrictEqual(new Room('GERAL', { isDefault: true, macros: true, zoomLivre: true }).flags, { macros: false, zoomLivre: false });
  const g = new Room('GERAL', { isDefault: true }); g.setFlags({ macros: true, zoomLivre: true }); assert.deepStrictEqual(g.flags, { macros: false, zoomLivre: false });
});
t('zoom livre: o servidor só envia uma área maior se a sala o permitir', () => {
  const r = new Room('Z', { bots: 0, seed: 5 }), msgs = []; const a = human(r, 'A'); place(a, 5300, 5300, 100);
  a.send = m => { msgs.push(m); return true; }; a.w = 1280; a.h = 720; a.zoom = 0.4;
  const ve = () => { a.known.clear(); r.snapshot(); return Math.max(...msgs.at(-1).instantaneo.plantonNovo.map(q => q.x)) - 5300; };
  const sem = ve(); r.setFlags({ zoomLivre: true }); const com = ve(); r.setFlags({ zoomLivre: false });
  assert(com > sem * 1.6, 'alcance sem zoom livre ' + sem + ', com ' + com); assert.strictEqual(ve(), sem);
});
t('Relâmpago: começa com mais massa e três vezes mais comida; no fim há resultados, pausa e nova partida', () => {
  const r = new Room('R', { modo: 'relampago', bots: 3, seed: 7 }), msgs = [];
  assert.strictEqual(r.pCount, CFG.PELLETS * 3);
  const a = r.addHuman(m => { msgs.push(m); return true; }, 'A');
  assert.strictEqual(a.cells[0].m, 130); assert.strictEqual(msgs[0].entrou.modo, 'relampago'); assert.strictEqual(msgs[0].entrou.restante, 180);
  place(a, 1000, 1000, 5000); a.fx.shield = r.agora + 1e9;
  tick(r, 180 * 25 + 1); const fim = msgs.find(m => m.fimPartida);
  assert(fim, 'resultados'); assert.strictEqual(fim.fimPartida.posicao, 1); assert.strictEqual(fim.fimPartida.jogadores, 4); assert.strictEqual(fim.fimPartida.intervalo, 10); assert.strictEqual(fim.fimPartida.lugares[0].id, a.id);
  assert.strictEqual(r.restante(), 0); const x = a.cells[0].x; a.tx = 3000; r.split(a); r.eject(a); tick(r, 10); assert(a.cells.length === 1 && a.cells[0].x === x && !r.ejects.length, 'parado durante os resultados');
  msgs.length = 0; let passos = 0; while (!msgs.some(m => m.reinicio) && passos++ < 400) tick(r); assert(passos > 200 && passos < 260, 'nova partida ao fim do intervalo: ' + passos); assert.strictEqual(a.cells[0].m, 130); assert.strictEqual(r.restante(), 180);
});
t('Relâmpago: como se começa quase do tamanho de rebentar, ninguém nasce colado a um ouriço', () => {
  const r = new Room('R', { modo: 'relampago', bots: 20, seed: 11 }), a = human(r, 'A'); let perto = 1e9;
  for (let i = 0; i < 300; i++) { r.spawn(a); const c = a.cells[0]; for (const v of r.viruses) perto = Math.min(perto, Math.hypot(v.x - c.x, v.y - c.y)); }
  assert(perto > 300, 'ouriço a ' + Math.round(perto));
});
t('Relâmpago parado (sem ninguém) recomeça inteiro quando alguém chega; o clássico não tem relógio', () => {
  const r = new Room('R', { modo: 'relampago', bots: 0 }); r.agora += 500000; human(r, 'A'); assert.strictEqual(r.restante(), 180);
  const c = new Room('C', { bots: 0 }); assert.strictEqual(c.restante(), null); assert.strictEqual(c.modo, 'classico'); assert.strictEqual(new Room('X', { modo: 'toString', bots: 0 }).modo, 'classico');
});
t('sala Rápida é permanente, pública, sem anfitrião nem vantagens, e não dá moedas', () => {
  const mm = new Matchmaking(new NoDeJogo(), { botsGeral: 5 }), r = mm.procurar('rapida'); assert(r && r.modo === 'relampago' && r.permanente && !r.isDefault);
  const msgs = [], a = r.addHuman(m => { msgs.push(m); return true; }, 'A'); assert.strictEqual(r.hostId, null); assert(msgs[0].entrou.geral);
  r.setFlags({ macros: true }); assert(!r.flags.macros); assert(!mm.publicas().some(s => s.codigo === 'RAPIDA'));
  a.cells[0].m = 5000; a.peak = 5000; const b = r.addHuman(() => true, 'B'); a.cells.length = 0; tick(r, 1); assert.strictEqual(msgs.find(m => m.morte).morte.moedas, undefined);
  r.emptySince = 0; r.removePlayer(a.id); r.removePlayer(b.id); r.emptySince = 0; mm.limpar(); assert(mm.procurar('RAPIDA'));
});
console.log('\nTodos os testes do motor passaram (' + ok + ').'); process.exit(0);
