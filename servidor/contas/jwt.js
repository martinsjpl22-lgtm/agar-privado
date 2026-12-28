// JSON Web Token (HS256) sem dependências. Só aceita o algoritmo com que assina (nunca "none").
import crypto from 'node:crypto';

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const CABECALHO = b64({ alg: 'HS256', typ: 'JWT' });
const hmac = (texto, segredo) => crypto.createHmac('sha256', segredo).update(texto).digest('base64url');

export function assinar(dados, segredo, validadeSeg, agora = Date.now()) {
  const iat = Math.floor(agora / 1000);
  const corpo = CABECALHO + '.' + b64({ ...dados, iat, exp: iat + validadeSeg });
  return corpo + '.' + hmac(corpo, segredo);
}

// Sessões do jogo antigo ("id.validade.assinatura"): continuam válidas até expirarem. Devolve o id, ou 0.
export function verificarAntigo(token, segredo, agora = Date.now()) {
  const p = String(token || '').split('.');
  if (p.length !== 3 || !/^\d+$/.test(p[0]) || !/^\d+$/.test(p[1]) || !(+p[0] > 0) || !(+p[1] > agora)) return 0;
  const a = Buffer.from(hmac(p[0] + '.' + p[1], segredo)), b = Buffer.from(p[2]);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? +p[0] : 0;
}

// Devolve o conteúdo do token, ou null se for inválido, adulterado ou tiver expirado.
export function verificar(token, segredo, agora = Date.now()) {
  const p = String(token || '').split('.');
  if (p.length !== 3 || p[0] !== CABECALHO) return null;
  const a = Buffer.from(hmac(p[0] + '.' + p[1], segredo)), b = Buffer.from(p[2]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const dados = JSON.parse(Buffer.from(p[1], 'base64url').toString());
    return dados && dados.exp * 1000 > agora ? dados : null;
  } catch (e) { return null; }
}
