// API HTTP de contas, skins, amigos e administração. Sessões = JWT (HS256), sem estado no servidor.
import { SKINS, POWERS, POWER_IDS, byId, parseOwned, packOwned } from './catalogo.js';
import * as daily from './diaria.js';
import { assinar, verificar, verificarAntigo } from './jwt.js';
import { hashPw, checkPw } from './senhas.js';
import { papelDe, eAdmin, temMod } from './papeis.js';
import { criarLicencas, licencaAtiva, RECONFIRMAR, publico as licencaPublica } from './licencas.js';
import { uidDe } from './uid.js';
import { nivelDe, pontosDe, pontosPara } from './nivel.js';
import { emFila } from './fila.js';
import crypto from 'node:crypto';
import { criarGoogle, nomeBase } from './google.js';
import * as missoes from './missoes.js';
import { FROTA, clean } from '../jogo/constantes.js';

const EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
const FREE = SKINS.filter(s => s.price === 0).map(s => s.id);
const VALIDADE_SESSAO = 30 * 86400;
const hits = new Map();
function limited(key, max, win) {
  const n = Date.now(); let h = hits.get(key); if (!h || n > h.t) { h = { n: 0, t: n + win }; hits.set(key, h); } return ++h.n > max;
}
setInterval(() => { const n = Date.now(); for (const [k, h] of hits) if (n > h.t) hits.delete(k); }, 60000).unref();

function lerTexto(req, max) {
  return new Promise((res, rej) => {
    let b = '', n = 0, big = false;
    req.on('data', c => { n += c.length; if (n > max) big = true; else b += c; });
    req.on('end', () => (big ? rej(new Error('big')) : res(b)));
    req.on('error', rej);
  });
}
const readBody = async req => { const b = await lerTexto(req, 4096); return b ? JSON.parse(b) : {}; };
// "Europa|;América|wss://outro.exemplo.com": nome e endereço do nó de jogo (vazio = este servidor)
export function lerRegioes(texto) {
  const l = String(texto || '').split(';').map(t => { const [nome, url = ''] = t.split('|').map(x => x.trim()); return { nome, url: url.replace(/\/+$/, '') }; })
    .filter(r => r.nome && (r.url === '' || /^wss?:\/\/[^\s]+$/.test(r.url)));
  return l.length ? l : [{ nome: 'Europa', url: '' }];
}
const owned = u => [...new Set([...FREE, ...parseOwned(u.owned).items])];
const invOf = u => parseOwned(u.owned).inv;
const pub = u => ({ id: u.id, uid: uidDe(u.id), nivel: nivelDe(u), mostrarOnline: !u.oculto, temSenha: !!u.pass, mod: temMod(u), bots: licencaPublica(u.licenca), username: u.username, email: u.email, skin: u.skin, owned: owned(u), inv: invOf(u), coins: u.coins ?? 9999, daily: daily.status(u), missoes: missoes.publico(u.missions), ...(eAdmin(u) ? { admin: true } : {}) });

export function createApi(db, hooks, { segredo, admins = new Set(), regioes = '', googleClientId = '', googleChaves, urlPublico = '', licencasUrl = '', confiarProxy = false }) {
  const google = googleClientId ? criarGoogle({ clientId: googleClientId, segredo, chaves: googleChaves }) : null;
  const licencas = criarLicencas({ url: licencasUrl });
  let dummy = null, topo = null, topoAte = 0;
  const listaRegioes = lerRegioes(regioes);
  const sign = id => assinar({ sub: id }, segredo, VALIDADE_SESSAO);
  // id da conta de um token válido (0 se não for)
  const verificarToken = h => { const t = String(h || '').replace(/^Bearer /, ''), d = verificar(t, segredo); return d && d.sub > 0 ? d.sub : verificarAntigo(t, segredo); };
  // pergunta outra vez pela key de uma conta; sem resposta clara fica a última confirmação (e não se insiste durante 1 min)
  let calado = 0;
  async function reconfirmarKey(id) {
    const u = await db.findById(id); if (!u || !u.licenca || Date.now() < calado) return;
    const { key } = u.licenca, r = await licencas.validar(key, uidDe(id)); if (r.estado === 'indisponivel') { calado = Date.now() + 60000; return; }
    await emFila(id, async () => {
      const agora = await db.findById(id); if (!agora || !agora.licenca || agora.licenca.key !== key) return; // entretanto pôs outra
      const licenca = { key, ...r, em: Date.now() }; await db.updateUser(id, { licenca }); hooks.userChanged(id, { licenca });
    });
  }
  // conta com a key em dia: só faz esperar quem ficou sem confirmação válida (ex.: não joga há dias)
  async function comKey(u) {
    const l = u.licenca, agora = Date.now();
    if (!l || l.estado !== 'active' || (l.expira !== null && l.expira <= agora) || agora - l.em < RECONFIRMAR) return u;
    const p = reconfirmarKey(u.id).catch(e => console.error('key', e.message));
    if (licencaAtiva(l)) return u;
    await p; return db.findById(u.id);
  }
  // Liga, desliga ou muda os bots de uma conta. Se ela estiver numa sala, aplica-se já; senão, na próxima em que entrar.
  const SEM_MOD = 'A tua conta não tem os bots ativados.';
  const estadoBots = u => { const m = u.minions || {}; return { ligado: !!m.on && temMod(u) && licencaAtiva(u.licenca), modo: m.mode || 'track', nome: m.name || '', macros: temMod(u) && !!m.macros, zoomLivre: temMod(u) && !!m.zoomLivre }; };
  const mudarBots = (id, { ligado, modo, nome, macros, zoomLivre }) => emFila(id, async () => {
    const u = await db.findById(id), m = u.minions || {};
    if (ligado !== false && !temMod(u)) return { erro: SEM_MOD };
    const soVantagens = ligado === undefined && modo === undefined && nome === undefined; // macros e zoom livre só pedem Mod
    if (ligado !== false && !soVantagens && !licencaAtiva(u.licenca)) return { erro: 'Precisas de uma key válida para usar os bots.' }; // parar pode-se sempre
    if (ligado === true && hooks.foraDoGrupo(id)) return { erro: 'Os bots só funcionam em grupo. Sai da sala, cria um grupo e volta a entrar.' };
    const val = { on: ligado === undefined ? !!m.on : !!ligado, mode: FROTA.MODOS.includes(modo) ? modo : m.mode || 'track', name: nome === undefined ? m.name || '' : clean(nome),
      macros: macros === undefined ? !!m.macros : macros === true, zoomLivre: zoomLivre === undefined ? !!m.zoomLivre : zoomLivre === true };
    const erro = soVantagens ? '' : await hooks.bots(u, val); if (erro) val.on = false;
    const novo = await db.updateUser(id, { minions: val }); hooks.userChanged(id, { minions: val });
    return erro ? { erro, falhou: true } : estadoBots(novo);
  });
  // conta com o papel atualizado (promove quem está em ADMIN_EMAILS)
  async function utilizador(id) {
    const u = await db.findById(id); if (!u) return null;
    return comPapel(u);
  }
  async function comPapel(u) {
    const papel = papelDe(u, admins);
    if (papel !== u.role) { await db.updateUser(u.id, { role: papel }); u.role = papel; }
    return u;
  }
  // conta desta pessoa: a já ligada, a que tem o mesmo email (confirmado pela Google) ou uma nova
  async function contaGoogle(c) {
    const email = String(c.email).toLowerCase();
    const ligar = u => db.updateUser(u.id, { google: c.sub });
    let u = await db.findByGoogle(c.sub); if (u) return u;
    u = await db.findByEmail(email); if (u) return ligar(u);
    const base = nomeBase(c.given_name || c.name);
    for (let i = 1; i < 30; i++) {
      const username = i === 1 ? base : base + (i < 10 ? i : crypto.randomInt(100, 1000));
      try { return await db.createUser({ email, username, pass: '', google: c.sub }); }
      catch (e) {
        if (e.code === 'name_taken') continue;
        // dois pedidos ao mesmo tempo: a conta acabou de ser criada pelo outro
        u = (await db.findByGoogle(c.sub)) || (await db.findByEmail(email)); if (u) return ligar(u);
        throw e;
      }
    }
    throw new Error('sem nome livre');
  }
  // a Google devolve a pessoa aqui com o id_token; segue para o jogo (ou para a app) com um código
  async function retornoGoogle(req, redirecionar) {
    const form = new URLSearchParams(await lerTexto(req, 16384));
    const estado = google.lerEstado(form.get('state'));
    const voltar = (chave, valor) => redirecionar(303, estado && estado.a ? 'fishio://google?' + chave + '=' + valor : '/#google' + (chave === 'erro' ? '-erro' : '') + '=' + valor);
    if (!estado) return voltar('erro', 'expirou');
    if (form.get('error')) return voltar('erro', 'cancelado');
    try {
      const dados = await google.validar(form.get('id_token'), estado.n);
      if (!dados) return voltar('erro', 'recusado');
      return voltar('codigo', google.novoCodigo((await contaGoogle(dados)).id, estado.d));
    } catch (e) { console.error('google', e.message); return voltar('erro', 'falhou'); }
  }
  async function listFriends(me) {
    const rows = await db.listFriendships(me.id);
    const users = await db.findByIds(rows.map(r => r.other)); const m = new Map(users.map(u => [u.id, u]));
    const out = { friends: [], incoming: [], outgoing: [] };
    for (const r of rows) {
      const u = m.get(r.other); if (!u) continue;
      if (r.status === 'accepted') { const i = u.oculto ? { online: false, room: '' } : hooks.info(u.id); out.friends.push({ username: u.username, skin: u.skin, online: i.online, room: i.room }); }
      else if (r.requester === me.id) out.outgoing.push({ username: u.username });
      else out.incoming.push({ username: u.username, skin: u.skin });
    }
    out.friends.sort((a, b) => (b.online - a.online) || a.username.localeCompare(b.username));
    return out;
  }
  async function handle(req, res, url, ip) {
    const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
    const fail = (code, msg) => send(code, { error: msg });
    try {
      const route = req.method + ' ' + url;
      if (route === 'GET /api/skins') return send(200, { skins: SKINS, powers: POWERS });
      if (route === 'GET /api/regioes') return send(200, { regioes: listaRegioes });
      if (route === 'GET /api/classificacao') { // pública; só nomes e pontos, guardada 15 s
        if (limited('top:' + ip, 40, 60000)) return fail(429, 'Calma! Demasiados pedidos.');
        if (!topo || Date.now() > topoAte) { topo = await db.top(10); topoAte = Date.now() + 15000; }
        return send(200, { lugares: topo });
      }
      if (route === 'GET /api/google') return send(200, { ativo: !!google });
      if (url.startsWith('/api/google/')) {
        if (!google) return fail(404, 'Não encontrado.');
        if (limited('goog:' + ip, 60, 300000)) return fail(429, 'Demasiadas tentativas. Espera uns minutos.');
        const redirecionar = (code, destino) => { res.writeHead(code, { Location: destino, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); res.end(); };
        if (route === 'GET /api/google/inicio') {
          const q = new URL(req.url, 'http://x').searchParams;
          const base = urlPublico || (confiarProxy ? 'https://' : 'http://') + req.headers.host;
          const destino = google.inicio(q.get('desafio') || '', q.get('app') === '1', base + '/api/google/retorno');
          return destino ? redirecionar(302, destino) : fail(400, 'Pedido inválido.');
        }
        if (route === 'POST /api/google/retorno') return await retornoGoogle(req, redirecionar);
      }
      let body = {};
      if (req.method === 'POST') { try { body = await readBody(req); } catch (e) { return fail(400, 'Pedido inválido.'); } }

      if (route === 'POST /api/register') {
        if (limited('reg:' + ip, 8, 600000)) return fail(429, 'Demasiadas tentativas. Espera uns minutos.');
        const email = String(body.email || '').trim().toLowerCase(), username = String(body.username || '').trim(), pw = String(body.password || '');
        if (email.length > 254 || !EMAIL.test(email)) return fail(400, 'Email inválido.');
        if (!/^[A-Za-z0-9_]{3,15}$/.test(username)) return fail(400, 'Nome de utilizador: 3 a 15 letras, números ou _.');
        if (pw.length < 8 || pw.length > 128) return fail(400, 'A senha deve ter entre 8 e 128 caracteres.');
        try { const u = await comPapel(await db.createUser({ email, username, pass: await hashPw(pw) })); return send(200, { token: sign(u.id), user: pub(u) }); }
        catch (e) {
          if (e.code === 'email_taken') return fail(409, 'Esse email já está registado.');
          if (e.code === 'name_taken') return fail(409, 'Esse nome de utilizador já existe.');
          throw e;
        }
      }
      if (route === 'POST /api/login') {
        const login = String(body.login || '').trim(), pw = String(body.password || '');
        if (limited('log:' + ip, 20, 300000) || limited('acc:' + login.toLowerCase(), 10, 600000)) return fail(429, 'Demasiadas tentativas. Espera uns minutos.');
        const u = login.includes('@') ? await db.findByEmail(login.toLowerCase()) : (login ? await db.findByName(login) : null);
        if (!u) { dummy = dummy || await hashPw('x'); await checkPw(pw, dummy); return fail(401, 'Email ou senha incorretos.'); }
        if (!(await checkPw(pw, u.pass))) return fail(401, 'Email ou senha incorretos.');
        return send(200, { token: sign(u.id), user: pub(await comPapel(u)) });
      }

      if (route === 'POST /api/google/trocar') {
        const id = google ? google.trocar(String(body.codigo || ''), body.verificador) : 0;
        const u = id ? await db.findById(id) : null;
        if (!u) return fail(400, 'O início de sessão com o Google expirou. Tenta outra vez.');
        return send(200, { token: sign(u.id), user: pub(await comPapel(u)) });
      }

      const uid = verificarToken(req.headers.authorization); const me = uid ? await utilizador(uid) : null;
      if (!me) return fail(401, 'Sessão inválida. Entra outra vez.');
      if (route === 'GET /api/me') return send(200, { user: pub(await comKey(me)) });
      if (route === 'POST /api/daily') {
        const r = await db.claimDaily(me.id, daily.dayOf()); if (!r) return fail(409, 'Já recebeste a recompensa de hoje.');
        hooks.userChanged(me.id, { coins: r.user.coins }); return send(200, { user: pub(r.user), amount: r.amount });
      }

      // bots da conta: também se controlam de fora do jogo (ex.: ferramentas/servos.js)
      if (route === 'GET /api/servos') { const u = await comKey(me); return send(200, { ...estadoBots(u), uid: uidDe(u.id), key: licencaPublica(u.licenca) }); }
      if (route === 'POST /api/servos') {
        await comKey(me);
        const r = await mudarBots(me.id, body);
        return r.erro ? fail(r.falhou ? 503 : 403, r.erro) : send(200, r);
      }
      if (route === 'POST /api/servos/key') {
        if (!temMod(me)) return fail(403, SEM_MOD);
        if (limited('key:' + me.id, 10, 600000) || limited('keyip:' + ip, 20, 600000)) return fail(429, 'Demasiadas tentativas. Espera uns minutos.');
        const key = String(body.key || '').trim(); if (!key || key.length > 128) return fail(400, 'Escreve a key.');
        const r = await licencas.validar(key, uidDe(me.id));
        if (r.estado === 'indisponivel') return fail(503, licencas.configurado ? 'O servidor das keys não responde. Tenta daqui a pouco.' : 'As keys ainda não estão ligadas a este servidor.');
        if (r.estado !== 'active') return fail(400, { expired: 'Essa key já expirou.', revoked: 'Essa key foi revogada.' }[r.estado] || 'Key errada, ou feita para outra conta.');
        return await emFila(me.id, async () => {
          const licenca = { key, ...r, em: Date.now() }, u = await db.updateUser(me.id, { licenca }); hooks.userChanged(me.id, { licenca });
          return send(200, { user: pub(u) });
        });
      }

      if (route === 'GET /api/perfil') {
        const fr = await db.listFriendships(me.id);
        const pts = pontosDe(me), nivel = nivelDe(me);
        return send(200, { perfil: { nome: me.username, nivel, faltam: pontosPara(nivel + 1) - pts, skin: me.skin, criado: me.created || 0, ...(await db.getStats(me.id)),
          skins: owned(me).length, totalSkins: SKINS.length, amigos: fr.filter(r => r.status === 'accepted').length, missoes: missoes.publico(me.missions) } });
      }
      if (route === 'POST /api/missoes/receber') {
        return await emFila(me.id, async () => {
          let erro = null, premio = 0;
          const u = await db.missoes(me.id, estado => {
            const r = missoes.receber(estado, daily.dayOf(), String(body.id || ''));
            erro = r.erro || null; premio = r.premio || 0;
            return r.erro ? null : { estado: r.estado, moedas: r.premio };
          });
          if (!u) return fail(409, erro || 'Não foi possível. Tenta outra vez.');
          hooks.userChanged(me.id, { coins: u.coins, missions: u.missions });
          return send(200, { user: pub(u), premio });
        });
      }

      if (route === 'POST /api/privacidade') {
        const u = await db.updateUser(me.id, { oculto: body.mostrarOnline === false }); hooks.presenca(me.id);
        return send(200, { user: pub(u) });
      }
      if (route === 'POST /api/conta/eliminar') { // não tem volta: pede o nome e, se a conta tiver uma, a senha
        if (limited('del:' + me.id, 5, 600000)) return fail(429, 'Demasiadas tentativas. Espera uns minutos.');
        if (String(body.username || '').trim() !== me.username) return fail(400, 'O nome não é igual ao da conta.');
        if (me.pass && !(await checkPw(String(body.password || ''), me.pass))) return fail(400, 'Senha errada.');
        return await emFila(me.id, async () => { await db.deleteUser(me.id); hooks.apagada(me.id); console.log('conta eliminada', me.id); return send(200, { ok: true }); });
      }

      if (route === 'POST /api/username') {
        if (limited('nm:' + me.id, 10, 600000)) return fail(429, 'Demasiadas tentativas. Espera uns minutos.');
        const username = String(body.username || '').trim();
        if (!/^[A-Za-z0-9_]{3,15}$/.test(username)) return fail(400, 'Nome de utilizador: 3 a 15 letras, números ou _.');
        if (username === me.username) return send(200, { user: pub(me) });
        try { const u = await db.updateUser(me.id, { username }); hooks.userChanged(me.id, { username }); return send(200, { user: pub(u) }); }
        catch (e) { if (e.code === 'name_taken') return fail(409, 'Esse nome de utilizador já existe.'); throw e; }
      }
      if (route === 'POST /api/skin/buy' || route === 'POST /api/skin/equip') {
        const id = String(body.id || '');
        if (route.endsWith('equip') && id === '') { const u = await db.updateUser(me.id, { skin: '' }); hooks.userChanged(me.id, { skin: '' }); return send(200, { user: pub(u) }); }
        if (!byId.has(id)) return fail(404, 'Item desconhecido.');
        const have = owned(me);
        if (route.endsWith('equip') && POWER_IDS.has(id)) return fail(400, 'Os poderes usam-se durante o jogo (teclas 1-4), não se equipam.');
        if (route.endsWith('buy')) {
          // na fila da conta e com os dados de agora: duas compras, ou uma compra e um poder usado, não se atropelam
          return await emFila(me.id, async () => {
            const atual = await db.findById(me.id), ja = owned(atual);
            const keep = ja.filter(x => !FREE.includes(x)), inv = invOf(atual);
            if (POWER_IDS.has(id)) { // poderes compram-se por unidade
              if ((inv[id] || 0) >= 99) return fail(400, 'Já tens o máximo (99) deste poder.');
              inv[id] = (inv[id] || 0) + 1;
            } else { if (ja.includes(id)) return send(200, { user: pub(me) }); keep.push(id); }
            const price = byId.get(id).price;
            const u = await db.buy(me.id, price, packOwned(keep, inv)); // desconta as moedas (atómico)
            if (!u) return fail(400, 'Moedas insuficientes.');
            hooks.userChanged(me.id, { inv: invOf(u) });
            return send(200, { user: pub(u) });
          });
        }
        if (!have.includes(id)) return fail(403, 'Ainda não tens esta skin.');
        const u = await db.updateUser(me.id, { skin: id }); hooks.userChanged(me.id, { skin: id });
        return send(200, { user: pub(u) });
      }

      // medidas do servidor e testes de carga
      if (url === '/api/admin/servidor' || url === '/api/admin/carga' || url === '/api/admin/nivel') {
        if (!eAdmin(me)) return fail(403, 'Só para administradores.');
        if (route === 'GET /api/admin/servidor') return send(200, hooks.servidor.estado());
        if (route === 'POST /api/admin/nivel') { // dos bots das salas abertas; fica guardado para os próximos arranques
          if (!hooks.nivelBots(body.nivel)) return fail(400, 'Esse nível não existe.');
          await db.guardar('nivelBots', body.nivel); console.log('admin', me.id, 'nivel', body.nivel);
          return send(200, hooks.servidor.estado());
        }
        if (route !== 'POST /api/admin/carga') return fail(404, 'Não encontrado.');
        if (!hooks.servidor.ligar(body.bots, body.nivel)) return fail(400, 'Número de bots inválido (0 a 500).');
        console.log('admin', me.id, 'carga', Number(body.bots));
        return send(200, hooks.servidor.estado());
      }
      if (route === 'GET /api/admin/users') {
        if (!eAdmin(me)) return fail(403, 'Só para administradores.');
        return send(200, { users: (await db.listUsers()).map(u => ({ username: u.username, uid: uidDe(u.id) })).sort((a, b) => a.username.localeCompare(b.username, 'pt', { sensitivity: 'base' })) });
      }
      if (route.startsWith('POST /api/admin/')) {
        if (!eAdmin(me)) return fail(403, 'Só para administradores.');
        const t = await db.findByName(String(body.username || '').trim());
        if (!t) return fail(404, 'Jogador não encontrado (só contas registadas têm moedas).');
        const info = u => ({ username: u.username, coins: u.coins ?? 9999 });
        if (route === 'POST /api/admin/lookup') return send(200, { player: info(t) });
        if (route === 'POST /api/admin/stats') {
          const s = await db.getStats(t.id), on = hooks.info(t.id), fr = await db.listFriendships(t.id);
          return send(200, { player: info(t), stats: { ...s, uid: uidDe(t.id), nivel: nivelDe(t), mod: temMod(t), admin: eAdmin(t), bots: licencaPublica(t.licenca), created: t.created || 0, online: on.online, room: on.room,
            skins: owned(t).length, powers: invOf(t), friends: fr.filter(r => r.status === 'accepted').length } });
        }
        if (route === 'POST /api/admin/coins') {
          const amount = Number(body.amount);
          if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 10000000) return fail(400, 'Quantidade inválida (número inteiro entre -10 000 000 e 10 000 000, diferente de 0).');
          const u = await db.addCoins(t.id, amount);
          hooks.userChanged(t.id, { coins: u.coins }); console.log('admin', me.id, 'moedas', amount, '->', t.id);
          return send(200, { player: info(u) });
        }
        if (route === 'POST /api/admin/mod') { // dá ou tira o menu dos bots a uma conta (os administradores têm-no de origem; aí guarda-se só se o desligaram)
          const mod = body.ativo === true;
          const f = eAdmin(t) ? { mod: !!t.mod, semMod: !mod } : { mod };
          await db.updateUser(t.id, f); hooks.userChanged(t.id, f); console.log('admin', me.id, 'mod', mod, '->', t.id);
          return send(200, { player: info(t), mod });
        }
        return fail(404, 'Não encontrado.');
      }
      if (route === 'GET /api/friends') return send(200, await listFriends(me));
      if (route.startsWith('POST /api/friends/')) {
        if (limited('fr:' + me.id, 40, 60000)) return fail(429, 'Calma! Demasiados pedidos.');
        const t = await db.findByName(String(body.username || '').trim());
        const action = route.slice('POST /api/friends/'.length);
        if (!t) return fail(404, 'Utilizador não encontrado.');
        if (t.id === me.id) return fail(400, 'Não podes adicionar-te a ti próprio.');
        const f = await db.getFriendship(me.id, t.id); let status = 'ok';
        if (action === 'add') {
          if (f && f.status === 'accepted') return fail(409, 'Já são amigos.');
          if (f && f.requester === me.id) return fail(409, 'Pedido já enviado.');
          if (f) { await db.acceptFriendship(me.id, t.id); status = 'accepted'; }
          else { await db.createFriendship(me.id, t.id, me.id); status = 'sent'; }
        } else if (action === 'accept') {
          if (!f || f.status !== 'pending' || f.requester !== t.id) return fail(404, 'Não há pedido deste utilizador.');
          await db.acceptFriendship(me.id, t.id); status = 'accepted';
        } else if (action === 'remove') { if (f) await db.deleteFriendship(me.id, t.id); status = 'removed'; }
        else return fail(404, 'Não encontrado.');
        hooks.notify([me.id, t.id]); return send(200, { status });
      }
      return fail(404, 'Não encontrado.');
    } catch (e) { console.error('api', e); return fail(500, 'Erro interno. Tenta outra vez.'); }
  }
  return { handle, verificarToken, utilizador, reconfirmarKey, chamarBots: (u, bilhete, ip) => licencas.iniciarBots({ key: u.licenca.key, uid: uidDe(u.id), ticket: bilhete, name: u.username, ip }), mudarBots };
}
