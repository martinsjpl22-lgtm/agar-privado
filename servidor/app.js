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
import { Sessao } from './gateway/sessao.js';
import { ligarWebSocket, LIMITES } from './transporte/websocket.js';
import { servirFicheiro } from './estatico.js';
import { ipDoCliente } from './transporte/ip.js';
import { protocolo } from './protocolo.js';
import { publico as missoesDe } from './contas/missoes.js';
import { RECONFIRMAR } from './contas/licencas.js';

export function criarServidor(cfg = lerConfig()) {
  let db = null, contas = null;
  const no = new NoDeJogo({ ...cfg, codificar: protocolo.doServidor });
  const matchmaking = new Matchmaking(no, cfg);
  const presenca = new Presenca();
  const grupos = new Grupos();
  const sessoes = new Set();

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
      if (s.p && s.sala) { s.p.skin = s.user.skin; s.sala.bc({ jogador: s.sala.fichaDe(s.p) }); }
      // bots mudados de fora (/api/servos): aplica já, se estiver a jogar
      if ('minions' in f && s.p && s.sala && !s.sala.soAdmin && (s.podeBots || !f.minions.on)) s.mudarBots(f.minions.on, f.minions.mode, f.minions.name);
      if ('licenca' in f) s.vigiarBots(); // key revogada ou expirada: param na hora
    }
  }
  const contadores = { ignoradas: 0, cortadas: 0 }; // anti-trapaça
  const carga = criarCarga({ no, sessoes, contadores, skins: matchmaking.skinsBots });
  const ctx = { cfg, matchmaking, presenca, grupos, sessoes, contadores, presencaMudou, contaMudou, contas: () => contas, db: () => db };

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
  const ws = ligarWebSocket(server, { aoLigar: l => new Sessao(l, ctx), confiarProxy: cfg.confiarProxy, limites: { ...LIMITES, maxPorIp: cfg.maxPorIp || LIMITES.maxPorIp } });

  let parado = false;
  const pronto = (async () => {
    while (!parado) {
      try {
        const aberta = await openDb(cfg);
        const segredo = cfg.segredo || await aberta.segredo('sessao', () => crypto.randomBytes(32).toString('hex'));
        db = aberta; contas = createApi(db, { info: id => presenca.info(id), notify: avisarAmigos, userChanged: contaMudou, servidor: carga }, { ...cfg, segredo });
        console.log('Contas: ' + db.kind); return;
      } catch (e) { console.error('Base de dados indisponível (nova tentativa em 10 s):', e.message); await new Promise(r => setTimeout(r, 10000)); }
    }
  })();

  // keys de quem tem bots ligados: poucas de cada vez, porque o servidor de licenças só aceita 30 pedidos por minuto
  async function reconfirmarKeys() {
    const ids = new Set(); for (const s of sessoes) if (s.user && s.p && s.p.minionsOn && Date.now() - s.user.licenca.em > RECONFIRMAR) ids.add(s.user.id);
    for (const id of [...ids].slice(0, 20)) await contas.reconfirmarKey(id).catch(e => console.error('key', e.message));
  }
  const timers = [setInterval(() => { for (const s of sessoes) { s.msgs = 0; s.vigiarBots(); } }, 1000), setInterval(reconfirmarKeys, 60000), setInterval(() => { matchmaking.limpar(); grupos.limpar(); }, 25000)];
  for (const t of timers) t.unref();
  no.iniciar();

  function fechar() { parado = true; carga.desligar(); no.parar(); timers.forEach(clearInterval); ws.fechar(); server.close(); if (db && db.flush) db.flush(); }
  return { server, no, matchmaking, presenca, grupos, carga, contadores, pronto, fechar, reconfirmarKeys, get db() { return db; } };
}
