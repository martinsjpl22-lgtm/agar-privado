// "Entrar com Google" sem segredo de cliente. O browser vai à Google, que devolve um id_token assinado
// (form_post) para /api/google/retorno. O servidor confirma a assinatura com as chaves públicas da Google
// e entrega um código de uso único, que só serve a quem começou o pedido (desafio = SHA-256 do verificador).
import crypto from 'node:crypto';
import { assinar, verificar } from './jwt.js';

const AUTORIZAR = 'https://accounts.google.com/o/oauth2/v2/auth';
const URL_CHAVES = 'https://www.googleapis.com/oauth2/v3/certs';
const EMISSORES = new Set(['https://accounts.google.com', 'accounts.google.com']);
const DESAFIO = /^[A-Za-z0-9_-]{43}$/; // SHA-256 em base64url
const sha = t => crypto.createHash('sha256').update(t).digest('base64url');
const lerParte = t => JSON.parse(Buffer.from(t, 'base64url').toString());

async function chavesDaGoogle() {
  const r = await fetch(URL_CHAVES, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('chaves da Google: ' + r.status);
  return (await r.json()).keys;
}

export function criarGoogle({ clientId, segredo, chaves = chavesDaGoogle }) {
  // chave própria: um "state" nunca pode servir de sessão
  const chaveEstado = crypto.createHmac('sha256', segredo).update('google-estado').digest('hex');
  const codigos = new Map(); // código → { id, desafio, ate }
  setInterval(() => { const n = Date.now(); for (const [k, v] of codigos) if (n > v.ate) codigos.delete(k); }, 60000).unref();

  let guardadas = [], pedidas = 0;
  async function chave(kid) {
    const tem = () => guardadas.find(k => k.kid === kid);
    // volta a pedir ao fim de 1 h, ou quando aparece uma chave nova (no máximo uma vez por minuto)
    if (Date.now() - pedidas > (tem() ? 3600000 : 60000)) { guardadas = await chaves(); pedidas = Date.now(); }
    return tem();
  }
  // conteúdo do id_token, só se a assinatura e os dados estiverem certos
  async function validar(token, nonce) {
    const p = String(token || '').split('.'); if (p.length !== 3) return null;
    let cab, c; try { cab = lerParte(p[0]); c = lerParte(p[1]); } catch (e) { return null; }
    if (!cab || !c || cab.alg !== 'RS256') return null;
    const jwk = await chave(cab.kid); if (!jwk) return null;
    const publica = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    if (!crypto.verify('RSA-SHA256', Buffer.from(p[0] + '.' + p[1]), publica, Buffer.from(p[2], 'base64url'))) return null;
    const certo = EMISSORES.has(c.iss) && c.aud === clientId && c.exp * 1000 > Date.now() && c.nonce === nonce
      && typeof c.sub === 'string' && c.sub && c.email && (c.email_verified === true || c.email_verified === 'true');
    return certo ? c : null;
  }

  return {
    // endereço da Google para onde mandar o browser (null se o pedido estiver mal feito)
    inicio(desafio, app, retorno) {
      if (!DESAFIO.test(desafio)) return null;
      const nonce = crypto.randomBytes(18).toString('base64url');
      const state = assinar({ d: desafio, a: app ? 1 : 0, n: nonce }, chaveEstado, 600);
      return AUTORIZAR + '?' + new URLSearchParams({ client_id: clientId, redirect_uri: retorno, response_type: 'id_token',
        response_mode: 'form_post', scope: 'openid email profile', nonce, state, prompt: 'select_account' });
    },
    lerEstado: state => verificar(state, chaveEstado),
    validar,
    novoCodigo(id, desafio) {
      const c = crypto.randomBytes(32).toString('base64url');
      codigos.set(c, { id, desafio, ate: Date.now() + 120000 }); return c;
    },
    // uma só tentativa por código; devolve o id da conta ou 0
    trocar(codigo, verificador) {
      const x = codigos.get(codigo); codigos.delete(codigo);
      return x && Date.now() < x.ate && sha(String(verificador || '')) === x.desafio ? x.id : 0;
    },
  };
}

// nome de jogador a partir do primeiro nome na Google (sobra espaço para um número até 999)
export function nomeBase(nome) {
  const t = String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_]/g, '').slice(0, 12);
  return t.length >= 3 ? t : 'Peixe';
}
