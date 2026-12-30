// Nível de uma conta: sai da soma dos pontos de todas as vidas (total_pts), por isso as contas antigas já têm o seu.
// Cada nível pede mais 500 pontos do que o anterior: 2 aos 500, 3 aos 1500, 5 aos 5000, 10 aos 22 500.
const PASSO = 500;
export const pontosPara = nivel => PASSO * nivel * (nivel - 1) / 2;
export const nivelDePontos = p => Math.floor((1 + Math.sqrt(1 + 8 * Math.max(0, p) / PASSO)) / 2);
export const pontosDe = u => Number(u.total_pts ?? (u.stats && u.stats.total_pts)) || 0; // Postgres ou ficheiro
export const nivelDe = u => nivelDePontos(pontosDe(u));
