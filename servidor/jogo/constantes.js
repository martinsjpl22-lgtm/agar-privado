// Motor de jogo autoritativo (servidor). Uma instância de Room = uma arena.
// Arena: a célula no máximo (MAX_MASS 22 500 → raio 1500) ocupa 1/16 da área (π·1500² ≈ 10 600² / 16).
// Comida e vírus escalam com a área (antes: 7000², 1400 e 18) para manter a mesma densidade.
export const CFG = { W: 10600, H: 10600, PELLETS: 3200, VIRUSES: 41, START: 40, MAX_CELLS: 16,
  MIN_SPLIT: 36, MIN_EJECT: 35, EJ_LOSS: 16, EJ_MASS: 12, MAX_MASS: 22500, V_MASS: 100, V_MAX: 150, EJ_SPEED: 1200, V_SHOOT: 1400,
  NET_SPEED: 1100, NET_RANGE: 800, NET_TIME: 5000, TURBO_TIME: 4000, TURBO_MULT: 1.8, SHIELD_TIME: 4000, MAGNET_TIME: 8000, MAGNET_MULT: 2.2,
  SHELL_FIRST: 20, SHELL_EVERY: 60, SHOAL_N: 100, SHOAL_M: 6, SHOAL_LIFE: 40, SHOAL_SPEED: 420 };
export const GS = 200;
export const rad = m => 10 * Math.sqrt(m);
export const speedOf = r => 1135 * Math.pow(r, -0.439);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// Bots escalados com a área da arena (×2,3 desde 7000²): defeito 18, máximo 115.
export const MAX_BOTS = 115;
// Bots do administrador ("servos"): jogam com as mesmas regras dos outros (comem comida e bolhas, podem ser comidos),
// mas nunca comem o dono nem uns aos outros, e obedecem ao dono. feed: giram onde estão a soltar massa até ficarem vazios e saem;
// track: vão ter com o dono e dividem-se para dentro dele (se o dono for pequeno, primeiro dão-lhe comida); shooter: alimentam um vírus para o disparar contra quem está perto;
// farm: atiram-se aos vírus e explodem (os pedaços pequenos vão ter com o dono).
// Nascem em sítios aleatórios de toda a arena e há sempre 40: quando um morre ou sai, entra outro.
export const MINION = { N: 40, MASS: 100, THINK: 110, MODES: ['feed', 'track', 'shooter', 'farm'] };
// nível dos bots: tempo de reação, alcance de visão, limiar de fuga, divisões e perseguição
export const LEVELS = { facil: { ev: [380, 260], rg: 0.6, thr: 1.2, split: false, chase: 0.5 }, normal: { ev: [120, 100], rg: 1, thr: 0.3, split: true, chase: 1 }, dificil: { ev: [70, 50], rg: 1.5, thr: 0.15, split: true, chase: 1 } };
// ritmo de dividir e ejetar: [um a cada N ms, rajada]. As salas com macros deixam fazê-lo mais depressa.
export const LIMITE_ACAO = { dividir: [130, 1.5], ejetar: [90, 1.5] };
export const LIMITE_MACROS = { dividir: [40, 4], ejetar: [40, 2.5] };
export const ZOOM_MIN = 0.4; // quanto se pode afastar a câmara com zoom livre
export const POWER_CD = { rede: 25000, jato: 20000, bolha: 40000, iman: 30000, concha: 60000 };
export const mergeDelay = m => 12000 + m * 20;
export const NAMES = ['Nemo','Dory','Bolha','Coral','Tubarão','Mini','Polvo','Zé','Concha','Maré','Kiko','Lumi','Rex','Onda','Tigre','Pipoca','Pérola','Lince','Bacalhau','Sardinha','Fado','Atum','Robalo','Garoupa','Baleia','Golfinho','Caranguejo','Estrela','Faísca','Ciclone'];
export const clean = n => String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 15);

// Moedas ganhas numa vida (só na Sala Geral): 1 por cada 100 pontos acima dos 40 iniciais + 1 por peixe comido, até 100.
export const coinsFor = (peak, eaten) => Math.min(100, Math.floor(Math.max(0, (peak || 0) - 40) / 100) + (eaten || 0));
