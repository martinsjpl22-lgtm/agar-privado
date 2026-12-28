// API estável para mods: window.Game e window.__GAME__ (ver MODS.md).
// Um mod lê cópias do estado (só leitura) e envia os mesmos pedidos que o jogo envia. O servidor valida
// tudo, por isso um mod não consegue nada que a sala não permita.
import { VERSAO } from '/partilhado/protocolo.js';
import { S, players, cam, ecra, ajustes } from './estado.js';
import { cells, viruses, ejects, pellets, mundo, meuCorpo } from './mundo.js';
import { on as ouvir } from './bus.js';
import { enviar, ligado, tiposDeCliente, DEPURAR } from './rede.js';
import { zoomAtual } from './camara.js';

export const VERSAO_JOGO = '2.0.0';
const publicos = new Map();

function congelar(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { for (const v of Object.values(o)) congelar(v); Object.freeze(o); } return o; }
const copia = o => (o && typeof o === 'object' ? congelar(structuredClone(o)) : o);
const tem = ev => { const l = publicos.get(ev); return !!l && l.size > 0; };
function avisar(ev, dados) { for (const fn of publicos.get(ev)) { try { fn(dados); } catch (e) { console.error('mod (' + ev + ')', e); } } }
const passar = (interno, publico, tratar = copia) => ouvir(interno, d => { if (tem(publico)) avisar(publico, tratar(d)); });

const estado = Object.freeze({
  get ligado() { return ligado(); },
  get sala() { return S.inRoom ? congelar({ codigo: S.code, geral: S.def, publica: S.pub, anfitriao: S.host, souAnfitriao: S.host === S.me, modo: S.modo, restante: S.restante, largura: S.W, altura: S.H, flags: { ...S.flags } }) : null; },
  get eu() { const c = meuCorpo(); return congelar({ id: S.me, vivo: S.alive, massa: c.massa, x: c.x, y: c.y, celulas: c.n, posicao: S.rk }); },
  get celulas() { return congelar([...cells].map(([id, c]) => ({ id, jogador: c.o, nome: (players.get(c.o) || {}).n || '', x: c.x, y: c.y, massa: c.m, raio: c.r, minha: c.o === S.me }))); },
  get virus() { return congelar([...viruses].map(([id, v]) => ({ id, x: v.x, y: v.y, raio: v.r }))); },
  get bolhas() { return congelar([...ejects].map(([id, b]) => ({ id, x: b.x, y: b.y }))); },
  get planton() { return congelar([...pellets.values()].map(p => ({ id: p.id, x: p.x, y: p.y }))); },
  get jogadores() { return congelar([...players].map(([id, p]) => ({ id, nome: p.n }))); },
  get classificacao() { return copia(mundo.lb); },
  get camara() { return congelar({ x: cam.x, y: cam.y, escala: cam.s, zoom: zoomAtual(), largura: ecra.w, altura: ecra.h }); },
});

const Game = Object.freeze({
  versao: '1',
  on(evento, fn) { let l = publicos.get(evento); if (!l) publicos.set(evento, l = new Set()); l.add(fn); return () => Game.off(evento, fn); },
  off(evento, fn) { const l = publicos.get(evento); if (l) l.delete(fn); },
  // uma mensagem do protocolo, p. ex. { dividir: {} } ou { entrada: { dx: 100, dy: 0 } }
  send(msg) {
    const chaves = msg && typeof msg === 'object' ? Object.keys(msg) : [];
    if (chaves.length !== 1 || !tiposDeCliente().includes(chaves[0])) throw new TypeError('Game.send({ tipo: campos }) com um tipo de DoCliente, p. ex. { dividir: {} }');
    const campos = msg[chaves[0]];
    if (!campos || typeof campos !== 'object') throw new TypeError('os campos de Game.send têm de ser um objeto');
    return enviar(chaves[0], campos);
  },
  get state() { return estado; },
});

export function instalarApi() {
  window.Game = Game;
  window.__GAME__ = Object.freeze({ versao: VERSAO_JOGO, protocolo: VERSAO, depurar: DEPURAR, ajustes, get flags() { return congelar({ ...S.flags }); } });
  passar('instantaneo', 'snapshot', ({ idx, ...s }) => copia(s));
  passar('morte', 'death');
  passar('sala', 'roomChange');
  passar('flags', 'flags');
  passar('mensagem', 'message', ([tipo, dados]) => copia({ tipo, dados }));
}

// chamado depois de cada imagem: os mods podem desenhar por cima (coordenadas do ecrã em píxeis CSS)
export function imagemDesenhada(agora, dt, ctx) {
  if (!tem('frame')) return;
  const paraEcra = (x, y) => ({ x: (x - cam.x) * cam.s + ecra.w / 2, y: (y - cam.y) * cam.s + ecra.h / 2 });
  ctx.save(); ctx.setTransform(ecra.dpr, 0, 0, ecra.dpr, 0, 0);
  avisar('frame', Object.freeze({ agora, dt, ctx, escala: cam.s, paraEcra })); ctx.restore();
}
