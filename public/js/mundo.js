// O mundo visto pelo cliente: aplica os instantâneos (pela ordem e à hora certa), calcula as posições
// interpoladas, e produz os efeitos de quem come quem. Só o servidor decide o que existe.
import { TAU, rad, limitar } from './util.js';
import { S, ajustes } from './estado.js';
import { emit } from './bus.js';
import { SFX } from './som.js';
import { tierLv } from './desenho/criaturas.js';
import { Interpolador } from './interpolacao.js';
import { Gravacao } from './gravacao.js';

export const cells = new Map(), viruses = new Map(), ejects = new Map(), pellets = new Map(), shoal = new Map();
export const mundo = { interp: new Interpolador(), shell: null, nets: [], lb: [], fx: [] };
const gravacao = new Gravacao();
let geracao = 0, splitAt = -1e9, envio = 25, revendo = null; // revendo: replay a passar
const mySt = { n: 0, lv: 0 }; // as tuas células, para os sons de dividir, rebentar e subir de fase

export const marcarDivisao = () => { splitAt = performance.now(); };

function esvaziar() {
  for (const m of [cells, viruses, ejects, pellets, shoal]) m.clear();
  mundo.shell = null; mundo.nets = []; mundo.fx.length = 0; mySt.n = 0;
}
export function limparMundo(envioHz) {
  if (envioHz) envio = envioHz;
  esvaziar(); mundo.lb = []; revendo = null; gravacao.limpar();
  mundo.interp.reiniciar(envio);
}

// ---------- replay ----------
export const copiarGravacao = () => gravacao.copiar();
export const progressoReplay = () => (revendo ? limitar((performance.now() - revendo.t0) / revendo.duracao, 0, 1) : 0);
export const aRever = () => !!revendo;
// passa uma cópia gravada com o mesmo ritmo; enquanto dura, o presente só é gravado
export function comecarReplay(copia) {
  const l = copia.estados; if (l.length < 2) return false;
  esvaziar(); for (const [id, p] of copia.planton) pellets.set(id, p);
  const interp = new Interpolador(envio), t0 = performance.now();
  for (const s of l) interp.receber(s, t0 + (s.tempo - l[0].tempo));
  revendo = { interp, t0, duracao: l[l.length - 1].tempo - l[0].tempo + interp.atraso };
  return true;
}
export function acabarReplay() {
  if (!revendo) return;
  revendo = null; esvaziar(); for (const [id, p] of gravacao.agora) pellets.set(id, p);
  mundo.interp.reiniciar(envio); // o resto vem no próximo estado
}

const porId = l => new Map(l.map(o => [o.id, o]));
export function receberInstantaneo(s) {
  s.idx = { celulas: porId(s.celulas), virus: porId(s.virus), bolhas: porId(s.bolhas), cardume: porId(s.cardume) };
  gravacao.gravar(s);
  if (revendo) return;
  mundo.interp.receber(s, performance.now());
  for (const velho of mundo.interp.excesso()) aplicar(velho, true);
}

// quem comeu o que desapareceu em (x, y): a célula maior que min mais próxima
function eater(x, y, pad, min) {
  let b = null, bd = 0;
  for (const c of cells.values()) { if (c.g !== geracao || c.ar <= min) continue; const d = Math.hypot(c.ax - x, c.ay - y) - c.ar - pad; if (d < bd) { bd = d; b = c; } }
  return b;
}
function mySounds() {
  let n = 0, big = 0; for (const c of cells.values()) if (c.o === S.me) { n++; if (c.m > big) big = c.m; }
  const lv = tierLv(big);
  if (mySt.n && n > mySt.n) SFX.play(performance.now() - splitAt < 600 ? 'split' : 'burst');
  if (mySt.n && lv > mySt.lv) { SFX.play('level'); mySt.lv = lv; } else if (!mySt.n) mySt.lv = lv;
  mySt.n = n;
}
function atualizar(mapa, lista, novo, preencher) {
  for (const o of lista) {
    let e = mapa.get(o.id);
    if (!e) { e = novo(o); mapa.set(o.id, e); }
    e.ax = o.x; e.ay = o.y; preencher(e, o); e.g = geracao;
  }
}
const limparAusentes = mapa => { for (const [id, e] of mapa) if (e.g !== geracao) mapa.delete(id); };

// passa o instantâneo a ser o estado atual (silencioso: atrasados, sem sons nem efeitos;
// gravado: num replay há efeitos mas não há sons, e nada muda fora do mundo)
function aplicar(s, silencioso, gravado) {
  geracao++;
  atualizar(cells, s.celulas, o => ({ x: o.x, y: o.y, r: rad(o.massa10 / 10), ang: Math.random() * TAU, lx: o.x, ly: o.y, ph: Math.random() * 6 }),
    (e, o) => { e.o = o.jogador; e.m = o.massa10 / 10; e.ar = rad(e.m); e.f = o.estados; });
  atualizar(viruses, s.virus, o => ({ x: o.x, y: o.y, r: rad(o.massa) }), (e, o) => { e.ar = rad(o.massa); });
  atualizar(ejects, s.bolhas, o => ({ x: o.x, y: o.y }), (e, o) => { e.h = o.matiz; });
  atualizar(shoal, s.cardume, o => ({ x: o.x, y: o.y, ang: 0, lx: o.x, ly: o.y, ph: Math.random() * 6, st: o.id % 3 }), () => {});
  for (const [id, e] of cells) {
    if (e.g === geracao) continue;
    cells.delete(id);
    if (silencioso) continue;
    const t = eater(e.ax, e.ay, e.ar * 0.4, e.ar);
    if (!gravado && t && t.o === S.me && e.o !== S.me) SFX.play('eat', e.r / 700); else if (!gravado && t && e.o === S.me && t.o !== S.me) SFX.play('hurt');
    if (t && mundo.fx.length < 80) mundo.fx.push({ e, t, x: e.x, y: e.y, a: 0, d: 0.2 }); // encolhe para dentro de quem comeu
  }
  limparAusentes(viruses); limparAusentes(ejects); limparAusentes(shoal);
  mundo.shell = s.concha || null; mundo.nets = s.redes;
  if (s.restante !== undefined && !gravado) S.restante = s.restante;
  for (const p of s.plantonNovo) pellets.set(p.id, p);
  if (!silencioso && !gravado) mySounds();
  for (const id of s.plantonFora) {
    const p = pellets.get(id); if (!p) continue; pellets.delete(id);
    if (silencioso || mundo.fx.length >= 60) continue;
    const t = eater(p.x, p.y, 30, 0); if (!gravado && t && t.o === S.me) SFX.play('pellet'); if (t) mundo.fx.push({ cor: p.cor, t, x: p.x, y: p.y, a: 0, d: 0.12 });
  }
  if (gravado) return;
  if (!gravado) S.seguir = s.seguir || 0;
  if (s.classificacao) {
    mundo.lb = s.classificacao.lugares; S.rk = s.classificacao.posicao; emit('classificacao', s.classificacao);
    if (S.alive && S.rk > 0 && (!S.melhorRk || S.rk < S.melhorRk)) S.melhorRk = S.rk; // melhor lugar desta vida
  }
  emit('instantaneo', s);
}

// posição de cada entidade: entre o estado atual e o seguinte, ou um pouco além se o seguinte se atrasou
function mover(e, seg, ant, q, raio) {
  if (seg) {
    e.x = e.ax + (seg.x - e.ax) * q.alfa; e.y = e.ay + (seg.y - e.ay) * q.alfa;
    if (raio) e.r = e.ar + (raio(seg) - e.ar) * q.alfa;
  } else {
    const dt = ant ? q.atual.tempo - q.anterior.tempo : 0, k = dt > 0 ? q.extra / dt : 0;
    e.x = e.ax + (ant ? (e.ax - ant.x) * k : 0); e.y = e.ay + (ant ? (e.ay - ant.y) * k : 0);
    if (raio) e.r = e.ar;
  }
}
const raioCelula = o => rad(o.massa10 / 10), raioVirus = o => rad(o.massa);
export function atualizarMundo(agora) {
  const fixo = ajustes.interpolacaoMs; // atraso escolhido por um mod (ms)
  mundo.interp.fixo = Number.isFinite(fixo) ? limitar(fixo, 0, 500) : null;
  const interp = revendo ? revendo.interp : mundo.interp;
  const q = interp.quadro(agora);
  for (const s of q.novos) aplicar(s, false, !!revendo);
  if (!q.atual) return;
  const seg = q.seguinte && q.seguinte.idx, ant = !q.seguinte && q.extra > 0 && q.anterior ? q.anterior.idx : null;
  for (const [id, e] of cells) mover(e, seg && seg.celulas.get(id), ant && ant.celulas.get(id), q, raioCelula);
  for (const [id, e] of viruses) mover(e, seg && seg.virus.get(id), ant && ant.virus.get(id), q, raioVirus);
  for (const [id, e] of ejects) mover(e, seg && seg.bolhas.get(id), ant && ant.bolhas.get(id), q);
  for (const [id, e] of shoal) mover(e, seg && seg.cardume.get(id), ant && ant.cardume.get(id), q);
}

// direção e movimento do corpo de cada criatura, a partir do que se vê mexer
export function animar(dt) {
  const kh = 1 - Math.exp(-dt * 7), aim = (e, pv) => {
    const mx = e.x - e.lx, my = e.y - e.ly; e.lx = e.x; e.ly = e.y; const mv = Math.hypot(mx, my);
    if (mv > 0.35) { let d = Math.atan2(my, mx) - e.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); e.ang += d * kh; }
    e.ph += dt * (3 + Math.min(9, mv / Math.max(dt, 0.001) / (pv || 90)));
  };
  for (const c of cells.values()) aim(c, 40 + c.r * 0.6);
  for (const f of shoal.values()) aim(f, 60);
}

// células de um jogador (as tuas, se não disseres): centro para a câmara e para a direção, massa e raio somados
export function meuCorpo(id = S.me) {
  let x = 0, y = 0, n = 0, raios = 0, massa = 0, maior = 0;
  for (const c of cells.values()) if (c.o === id) { x += c.x; y += c.y; n++; raios += c.r; massa += c.m; if (c.m > maior) maior = c.m; }
  return { n, x: n ? x / n : 0, y: n ? y / n : 0, raios, massa, maior };
}
