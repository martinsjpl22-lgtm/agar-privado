// Monta o servidor: contas (HTTP + JWT), matchmaking/salas e nó de jogo, ligados por um WebSocket.
// Correm no mesmo processo, mas só falam uns com os outros pelas funções que aparecem aqui.
import http from 'node:http';
import crypto from 'node:crypto';
import { lerConfig } from './config.js';
import { openDb } from './contas/db.js';
import { createApi } from './contas/api.js';
import { NoDeJogo } from './jogo/no.js';
import { Matchmaking } from './salas/matchmaking.js';
import { criarCarga } from './salas/carga.js';
import { Presenca } from './salas/presenca.js';
import { Grupos } from './salas/grupos.js';
import { Frotas } from './salas/frotas.js';
import { Sessao } from './gateway/sessao.js';
import { ligarWebSocket, LIMITES } from './transporte/websocket.js';
import { servirFicheiro } from './estatico.js';
import { ipDoCliente } from './transporte/ip.js';
import { protocolo } from './protocolo.js';
import { publico as missoesDe } from './contas/missoes.js';
import { nivelDePontos } from './contas/nivel.js';
import { RECONFIRMAR } from './contas/licencas.js';

export function criarServidor(cfg = lerConfig()) {
  let db = null, contas = null;
  const no = new NoDeJogo({ ...cfg, codificar: protocolo.doServidor });
  const matchmaking = new Matchmaking(no, cfg);
  const presenca = new Presenca();
  const grupos = new Grupos({ bots: s => frotas.botsDe(s) });
  const sessoes = new Set();
  // os bots pararam: pergunta quanto falta da key (2 s depois, para o jpl-server já ter feito as contas)
  const saberKey = id => { setTimeout(() => contas.reconfirmarKey(id).catch(e => console.error('key', e.message)), 2000).unref(); };
  const frotas = new Frotas({ presenca, chamar: (u, bilhete, ip) => contas.chamarBots(u, bilhete, ip), acabou: saberKey, cabe: d => !matchmaking.cheia(d.sala) && !!d.grupo && !grupos.cheio(d.grupo.grupo), mudaram: d => grupos.mudouSala(d) });
  // a jogar sem estar num grupo: aí os bots não entram
  const foraDoGrupo = id => !frotas.donoDe(id) && [...presenca.sessoes(id)].some(s => s.p);
  // aplica à frota o que a conta escolheu: '' ou a mensagem de erro
  async function aplicarBots(u, { on, mode, name }) {
    if (!on) { const havia = frotas.de(u.id); frotas.desligar(u.id); if (havia) saberKey(u.id); return ''; }
    return frotas.donoDe(u.id) ? frotas.ligar(u, mode, name) : '';
  }

  const avisarAmigos = ids => { for (const id of ids) for (const s of presenca.sessoes(id)) s.responder({ amigosMudaram: {} }); };
  async function presencaMudou(id) {
    if (!db) return;
    try { avisarAmigos((await db.listFriendships(id)).filter(r => r.status === 'accepted').map(r => r.other)); } catch (e) { console.error('presenca', e.message); }
  }
  // a conta mudou (moedas, inventário, skin, nome): atualiza quem estiver a jogar com ela
  function contaMudou(id, f) {
    for (const s of presenca.sessoes(id)) {
      if ('coins' in f) s.responder({ moedas: { moedas: f.coins, ganhas: f.won || 0 } });
      if ('missions' in f) s.responder({ missoes: { prontas: missoesDe(f.missions).prontas } });
      if (s.user) Object.assign(s.user, f);
      if (s.p && s.sala && ('mod' in f || 'minions' in f)) s.sala.setFlags(s.p, s.vantagens);
      if (s.p && s.sala) { s.p.skin = s.user.skin; s.p.nivel = nivelDePontos(s.user.pontos); s.sala.bc({ jogador: s.sala.fichaDe(s.p) }); }
    }
    if ('licenca' in f || 'mod' in f) vigiarBots();
    if ('mod' in f) for (const s of presenca.sessoes(id)) s.responder({ contaMudou: {} });
  }
  // conta eliminada: quem estiver a jogar com ela continua como convidado
  function contaApagada(id) {
    frotas.desligar(id);
    for (const s of [...presenca.sessoes(id)]) { s.setUser(null); s.admin = false; if (s.p) s.sala.setFlags(s.p, s.vantagens); s.responder({ sessao: { ok: false } }); }
  }
  // key revogada ou expirada, ou Mod tirado: os bots dessa conta param na hora
  function vigiarBots() {
    for (const f of [...frotas.contas.values()]) { const s = [...presenca.sessoes(f.id)][0]; if (s && s.user && !s.podeBots) frotas.desligar(f.id); }
    frotas.vigiar();
  }
  const contadores = { ignoradas: 0, cortadas: 0 }; // anti-trapaça
  const carga = criarCarga({ no, sessoes, contadores, skins: matchmaking.skinsBots });
  const ctx = { cfg, matchmaking, presenca, grupos, frotas, sessoes, contadores, presencaMudou, contaMudou, contas: () => contas, db: () => db, bots: { mudar: (id, o) => contas.mudarBots(id, o) } };

  const server = http.createServer((req, res) => {
    let url = '';
    try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch (e) {} // endereço mal formado (ex.: "/%")
    if (!url.startsWith('/') || url.includes('\0')) { res.writeHead(400, { 'Content-Type': 'text/plain' }); return res.end('400'); }
    if (url === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
    if (url.startsWith('/api/')) {
      if (!contas) { res.writeHead(503, { 'Content-Type': 'application/json' }); return res.end('{"error":"Contas indisponíveis neste momento. Tenta daqui a pouco."}'); }
      return contas.handle(req, res, url, ipDoCliente(req, cfg.confiarProxy).ip);
    }
    servirFicheiro(url, res);
  });
  const ws = ligarWebSocket(server, { aoLigar: l => new Sessao(l, ctx), bilhetes: b => frotas.porBilhete(b), confiarProxy: cfg.confiarProxy, limites: { ...LIMITES, maxPorIp: cfg.maxPorIp || LIMITES.maxPorIp } });

  let parado = false;
  const pronto = (async () => {
    while (!parado) {
      try {
        const aberta = await openDb(cfg);
        const segredo = cfg.segredo || await aberta.segredo('sessao', () => crypto.randomBytes(32).toString('hex'));
        matchmaking.mudarNivel(await aberta.ler('nivelBots'));
        db = aberta; contas = createApi(db, { info: id => presenca.info(id), notify: avisarAmigos, userChanged: contaMudou, presenca: presencaMudou, apagada: contaApagada, bots: aplicarBots, foraDoGrupo, servidor: carga, nivelBots: n => matchmaking.mudarNivel(n) }, { ...cfg, segredo });
        console.log('Contas: ' + db.kind); return;
      } catch (e) { console.error('Base de dados indisponível (nova tentativa em 10 s):', e.message); await new Promise(r => setTimeout(r, 10000)); }
    }
  })();

  // keys de quem tem bots ligados: poucas de cada vez, porque o servidor de licenças só aceita 30 pedidos por minuto
  async function reconfirmarKeys() {
const ids = new Set(); for (const id of frotas.contas.keys()) for (const s of presenca.sessoes(id)) if (s.user && s.user.licenca && Date.now() - s.user.licenca.em > RECONFIRMAR) ids.add(id);
    for (const id of [...ids].slice(0, 20)) await contas.reconfirmarKey(id).catch(e => console.error('key', e.message));
  }
  const timers = [setInterval(() => { for (const s of sessoes) s.msgs = 0; vigiarBots(); }, 1000), setInterval(reconfirmarKeys, 60000), setInterval(() => { matchmaking.limpar(); grupos.limpar(); }, 25000)];
  for (const t of timers) t.unref();
  no.iniciar();

  function fechar() { parado = true; carga.desligar(); no.parar(); timers.forEach(clearInterval); ws.fechar(); server.close(); if (db && db.flush) db.flush(); }
  return { server, no, matchmaking, presenca, grupos, frotas, carga, contadores, pronto, fechar, reconfirmarKeys, get db() { return db; } };
}
