// Configuração lida das variáveis de ambiente. Os segredos nunca ficam no código.
import crypto from 'node:crypto';
import { listaAdmins } from './contas/papeis.js';

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
export const TICK_HZ = 25; // simulação

export function lerConfig(env = process.env) {
  let segredo = env.SESSION_SECRET;
  if (!segredo) { segredo = crypto.randomBytes(32).toString('hex'); console.warn('AVISO: SESSION_SECRET não definido; as sessões terminam sempre que o servidor reinicia.'); }
  return {
    porta: +env.PORT || 3000,
    tickHz: TICK_HZ,
    envioHz: limitar(+env.ENVIO_HZ || TICK_HZ, 5, TICK_HZ), // envio de estado (desligado da simulação)
    botsGeral: env.DEFAULT_BOTS === undefined ? 23 : +env.DEFAULT_BOTS,
    segredo,
    admins: listaAdmins(env.ADMIN_EMAILS),
    databaseUrl: env.DATABASE_URL || '',
    dataFile: env.DATA_FILE || '',
    regioes: env.REGIOES || '',
    confiarProxy: !!env.RENDER || env.TRUST_PROXY === '1', // o Render define RENDER=true
    maxPorIp: +env.MAX_LIGACOES_IP || 0, // 0 = o valor do transporte
  };
}
