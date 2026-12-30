// Keys dos bots. Quem as cria, revoga e lhes dá validade é o servidor de licenças (jpl-server); aqui só se
// pergunta se uma key serve para um UID e guarda-se a resposta na conta: { key, estado, expira, em }.
//   estado: active, expired, revoked, invalid    expira: ms, ou null sem fim    em: última confirmação
const CONFIANCA = 24 * 3600e3;      // com o servidor de licenças em baixo, a última confirmação vale este tempo
export const RECONFIRMAR = 600e3;   // com os bots ligados pergunta-se outra vez de 10 em 10 min (apanha as revogadas)

export const licencaAtiva = (l, agora = Date.now()) => !!l && l.estado === 'active' && (l.expira === null || l.expira > agora) && agora - l.em < CONFIANCA;
// o que se pode mostrar ao dono da conta (a key nunca sai inteira)
export function publico(l, agora = Date.now()) {
  if (!l) return { ativa: false, estado: 'nenhuma', fim: '', restante: null };
  const ativa = licencaAtiva(l, agora), expirou = l.estado === 'active' && l.expira !== null && l.expira <= agora;
  return { ativa, estado: expirou ? 'expired' : l.estado === 'active' && !ativa ? 'indisponivel' : l.estado, fim: l.key.slice(-4), restante: ativa && l.expira !== null ? Math.ceil((l.expira - agora) / 1000) : null };
}

export function criarLicencas({ url = '', limiteMs = 5000 } = {}) {
  let base = '';
  try {
    const u = new URL(url); // a key não pode circular sem cifra: só https, ou http dentro da própria máquina
    if (u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))) base = url.replace(/\/+$/, '');
  } catch (e) {}
  if (url && !base) console.error('LICENCAS_URL ignorado: tem de ser https:// (ou http://localhost)');
  return {
    configurado: !!base,
    // devolve { estado, expira }; 'indisponivel' se não houve uma resposta clara
    async validar(key, uid) {
      if (!base) return { estado: 'indisponivel' };
      try {
        const r = await fetch(base + '/api/licenses/validate', { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, uid }), signal: AbortSignal.timeout(limiteMs) });
        const d = await r.json();
        if (r.status === 200 && d.valid === true) {
          const expira = d.expiresAt === null ? null : Date.parse(d.expiresAt);
          if (!Number.isNaN(expira)) return { estado: 'active', expira };
        }
        if (r.status === 403 && d.valid === false && ['invalid', 'expired', 'revoked'].includes(d.status)) return { estado: d.status, expira: null };
      } catch (e) {}
      return { estado: 'indisponivel' };
    },
  };
}
