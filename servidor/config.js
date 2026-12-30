// Configuração lida das variáveis de ambiente. Os segredos nunca ficam no código.
import { listaAdmins } from './contas/papeis.js';

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
export const TICK_HZ = 25; // simulação
// ID de cliente "Aplicação Web" da Google. É público (vai no endereço de início de sessão). Vazio = sem botão.
const GOOGLE_CLIENT_ID = '705758363246-hr44daiq0iona21pfn6h7mglhs33gnck.apps.googleusercontent.com';

export function lerConfig(env = process.env) {
  return {
    porta: +env.PORT || 3000,
    tickHz: TICK_HZ,
    envioHz: limitar(+env.ENVIO_HZ || TICK_HZ, 5, TICK_HZ), // envio de estado (desligado da simulação)
    botsGeral: env.DEFAULT_BOTS === undefined ? 23 : +env.DEFAULT_BOTS,
    segredo: env.SESSION_SECRET || '', // vazio: o servidor cria um e guarda-o na base de dados
    admins: listaAdmins(env.ADMIN_EMAILS),
    databaseUrl: env.DATABASE_URL || '',
    dataFile: env.DATA_FILE || '',
    regioes: env.REGIOES || '',
    licencasUrl: env.LICENCAS_URL || '', // servidor das keys dos bots; vazio = ninguém liga bots
    googleClientId: env.GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID,
    urlPublico: (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, ''), // para onde a Google devolve a pessoa
    confiarProxy: !!env.RENDER || env.TRUST_PROXY === '1', // o Render define RENDER=true
    maxPorIp: +env.MAX_LIGACOES_IP || 0, // 0 = o valor do transporte
  };
}
