// Keys dos bots. Quem as cria, revoga e lhes dá validade é o servidor de licenças (jpl-server); aqui só se
// pergunta se uma key serve para um UID e guarda-se a resposta na conta: { key, estado, expira, em, uso? }.
// A key fica presa ao UID da primeira conta que a usa.
//   estado: active, expired, revoked, invalid    expira: ms, ou null sem fim    em: última confirmação
//   uso: nas keys especiais, os ms que faltam gastar (só se gastam com os bots ligados)
const CONFIANCA = 24 * 3600e3;      // com o servidor de licenças em baixo, a última confirmação vale este tempo
export const RECONFIRMAR = 600e3;   // com os bots ligados pergunta-se outra vez de 10 em 10 min (apanha as revogadas)

export const licencaAtiva = (l, agora = Date.now()) => !!l && l.estado === 'active' && (l.expira === null || l.expira > agora) && !(l.uso <= 0) && agora - l.em < CONFIANCA;
// o que se pode mostrar ao dono da conta (a key nunca sai inteira)
export function publico(l, agora = Date.now()) {
  if (!l) return { ativa: false, estado: 'nenhuma', especial: false, fim: '', restante: null };
  const ativa = licencaAtiva(l, agora), expirou = l.estado === 'active' && l.expira !== null && l.expira <= agora;
  return { ativa, estado: expirou ? 'expired' : l.estado === 'active' && !ativa ? 'indisponivel' : l.estado, especial: l.uso !== undefined, fim: l.key.slice(-4), restante: !ativa ? null : l.uso !== undefined ? Math.ceil(l.uso / 1000) : l.expira !== null ? Math.ceil((l.expira - agora) / 1000) : null };
}

export function criarLicencas({ url = '', limiteMs = 5000 } = {}) {
  let base = '';
  try {
    const u = new URL(url); // a key não pode circular sem cifra: só https, ou http dentro da própria máquina
    if (u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))) base = url.replace(/\/+$/, '');
  } catch (e) {}
  if (url && !base) console.error('LICENCAS_URL ignorado: tem de ser https:// (ou http://localhost)');
  const pedir = (caminho, dados) => fetch(base + caminho, { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados), signal: AbortSignal.timeout(limiteMs) });
  return {
    // pede ao jpl-server que ponha os bots no jogo. Devolve '' ou a mensagem de erro
    async iniciarBots(pedido) { // { key, uid, ticket, name, ip }; os dois últimos são só para o registo do jpl-server
      if (!base) return 'Os bots ainda não estão ligados a este servidor.';
      try {
        const r = await pedir('/api/bots/start', pedido), d = await r.json();
        if (r.status === 200 && d.started === true) return '';
        if (r.status === 403 && d.valid === false) return 'A tua key já não é válida.';
        if (r.status === 503) return 'O servidor dos bots está cheio. Tenta mais tarde.';
      } catch (e) {}
      return 'O servidor dos bots não responde. Tenta daqui a pouco.';
    },
    configurado: !!base,
    // devolve { estado, expira }; 'indisponivel' se não houve uma resposta clara
    async validar(key, uid) {
      if (!base) return { estado: 'indisponivel' };
      try {
        const r = await pedir('/api/licenses/validate', { key, uid });
        const d = await r.json();
        if (r.status === 200 && d.valid === true) {
          const expira = d.expiresAt === null ? null : Date.parse(d.expiresAt);
          if (!Number.isNaN(expira)) return { estado: 'active', expira, ...(Number.isFinite(d.remainingSeconds) ? { uso: d.remainingSeconds * 1000 } : {}) };
        }
        if (r.status === 403 && d.valid === false && ['invalid', 'expired', 'revoked'].includes(d.status)) return { estado: d.status, expira: null };
      } catch (e) {}
      return { estado: 'indisponivel' };
    },
  };
}
