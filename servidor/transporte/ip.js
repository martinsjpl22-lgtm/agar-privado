// Endereço de quem liga. No Render os pedidos passam pela Cloudflare, que escreve o endereço real em
// CF-Connecting-IP (o cliente não o consegue forjar). Fora de um proxy não se confia em cabeçalhos.
// `fiavel` diz se o endereço é mesmo o da pessoa: só nesse caso serve para limitar.
export function ipDoCliente(req, confiarProxy = false) {
  const direto = (req.socket && req.socket.remoteAddress) || '';
  if (!confiarProxy) return { ip: direto, fiavel: true };
  const cf = String(req.headers['cf-connecting-ip'] || '').trim();
  if (cf) return { ip: cf.slice(0, 45), fiavel: true };
  // o último X-Forwarded-For é o do proxy e pode ser igual para toda a gente
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
  return { ip: xff.slice(0, 45) || direto, fiavel: false };
}
