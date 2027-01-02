// Testes de carga: uma sala à parte, só com bots, e as medidas do servidor.
// Só os administradores lhe chegam (quem confirma o papel é contas/api.js).
import { RAPIDA } from './matchmaking.js';

export const CARGA = 'CARGA', MAX_CARGA = 500, DURACAO_CARGA_MS = 5 * 60 * 1000;

export function criarCarga({ no, sessoes, contadores, skins = [], duracaoMs = DURACAO_CARGA_MS }) {
  let fim = 0, temporizador = null, cpu = process.cpuUsage(), cpuT = performance.now(), cpuPct = 0;
  // as medidas antigas já não dizem nada sobre a carga nova
  const recomecarMedidas = () => { no.tempos.length = 0; no.temposEnvio.length = 0; };

  function desligar() {
    clearTimeout(temporizador); fim = 0;
    const sala = no.obter(CARGA); if (!sala) return;
    // quem lá estiver a ver passa para a Sala Geral (a sala vai desaparecer)
    for (const s of sessoes) if (s.sala === sala) { const nome = s.p && s.p.name; s.sairDaSala(); s.entrar(no.obter('GERAL'), nome); }
    no.remover(CARGA); recomecarMedidas();
  }
  // bots: 0 desliga. Devolve false se o número não serve.
  function ligar(bots, nivel) {
    const n = Number(bots);
    if (!Number.isInteger(n) || n < 0 || n > MAX_CARGA) return false;
    if (!n) { desligar(); return true; }
    let sala = no.obter(CARGA);
    if (!sala) {
      sala = no.criarSala(CARGA, { permanente: true, maxBots: MAX_CARGA, bots: n, level: nivel, skins });
      sala.soAdmin = true; sala.sempreAtiva = true; // simula mesmo sem ninguém lá dentro
    } else { sala.setBots(n); if (nivel) sala.setLevel(nivel); }
    recomecarMedidas();
    clearTimeout(temporizador); temporizador = setTimeout(desligar, duracaoMs); temporizador.unref(); fim = Date.now() + duracaoMs;
    return true;
  }
  function estado() {
    const agora = performance.now();
    if (agora - cpuT > 500) { const d = process.cpuUsage(cpu); cpuPct = Math.round((d.user + d.system) / 10 / (agora - cpuT)); cpu = process.cpuUsage(); cpuT = agora; }
    const sala = no.obter(CARGA);
    return {
      ...no.metricas(), cpu: cpuPct, memoriaMB: Math.round(process.memoryUsage.rss() / 1048576), ligadoHa: Math.round(process.uptime()),
      ligacoes: sessoes.size, antiBatota: { ...contadores },
      salas: [...no.salas.values()].filter(s => s.sempreAtiva || s.humans() || s.code === 'GERAL' || s.code === RAPIDA)
        .map(s => ({ codigo: s.code, jogadores: s.ocupados(), bots: s.botTarget, celulas: s.all.length, ativa: !!(s.sempreAtiva || s.humans()) })),
      totalSalas: no.salas.size, nivelBots: no.obter('GERAL').level,
      carga: { bots: sala ? sala.botTarget : 0, restam: sala ? Math.max(0, Math.ceil((fim - Date.now()) / 1000)) : 0, max: MAX_CARGA },
    };
  }
  return { ligar, desligar, estado };
}
