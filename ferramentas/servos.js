// "Servidor de bots": programa à parte que liga/desliga os teus bots por fora do jogo.
// Só funciona na tua conta, e ela precisa de uma key válida (no jogo: botão do robô → Gerir). Entra com o teu email e senha,
// como o próprio jogo faz, e usa o token que isso dá (a mesma ideia do agar_token guardado no browser).
//
//   node ferramentas/servos.js --url https://agar-privado.onrender.com --email tu@exemplo.com --senha '...' --ligar track
//   node ferramentas/servos.js --url https://agar-privado.onrender.com --email tu@exemplo.com --senha '...' --desligar
//   node ferramentas/servos.js --url https://agar-privado.onrender.com --email tu@exemplo.com --senha '...' --estado
//
// Por segurança, a senha não fica no código nem no histórico do terminal: usa AGAR_EMAIL e AGAR_SENHA
// como variáveis de ambiente em vez de --email/--senha, ou cola-a quando o programa pedir.
import readline from 'node:readline';

function flag(nome) { const i = process.argv.indexOf('--' + nome); return i >= 0 ? process.argv[i + 1] : undefined; }
function perguntar(msg) {
  return new Promise(res => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(msg, r => { rl.close(); res(r); });
  });
}

async function pedir(url, caminho, opts = {}) {
  const r = await fetch(url.replace(/\/+$/, '') + caminho, { ...opts, headers: { 'Content-Type': 'application/json', ...opts.headers } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
  return d;
}

async function main() {
  const url = flag('url') || process.env.AGAR_URL || 'https://agar-privado.onrender.com';
  const email = flag('email') || process.env.AGAR_EMAIL || await perguntar('Email: ');
  const senha = flag('senha') || process.env.AGAR_SENHA || await perguntar('Senha: ');

  const { token } = await pedir(url, '/api/login', { method: 'POST', body: JSON.stringify({ login: email, password: senha }) });
  const auth = { Authorization: 'Bearer ' + token };

  if (flag('estado') !== undefined || process.argv.includes('--estado')) {
    const s = await pedir(url, '/api/servos', { headers: auth });
    console.log(s.ligado ? `Ligados, modo ${s.modo}.` : 'Desligados.'); return;
  }
  if (process.argv.includes('--desligar')) {
    await pedir(url, '/api/servos', { method: 'POST', headers: auth, body: JSON.stringify({ ligado: false }) });
    console.log('Bots desligados.'); return;
  }
  const modo = flag('ligar');
  if (modo) {
    if (!['feed', 'track', 'shooter', 'farm'].includes(modo)) throw new Error('Modo inválido: feed, track, shooter ou farm.');
    const s = await pedir(url, '/api/servos', { method: 'POST', headers: auth, body: JSON.stringify({ ligado: true, modo }) });
    console.log(`Bots ligados, modo ${s.modo}. Aparecem na próxima sala em que entrares (ou já, se estiveres a jogar).`); return;
  }
  console.log('Usa --ligar <feed|track|shooter|farm>, --desligar ou --estado.');
}

main().catch(e => { console.error('Erro:', e.message); process.exitCode = 1; });
