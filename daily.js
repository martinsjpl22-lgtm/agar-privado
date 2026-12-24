'use strict';
// Recompensa diária: 7 dias seguidos, cada um dá mais; depois do 7.º recomeça. Falhar um dia volta ao dia 1.
// O dia muda à meia-noite de Lisboa e é sempre decidido pelo servidor.
const AMOUNTS = [10, 15, 20, 25, 30, 40, 75];
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const parts = now => Object.fromEntries(fmt.formatToParts(now).map(p => [p.type, +p.value]));
const dayOf = (now = Date.now()) => { const p = parts(now); return Date.UTC(p.year, p.month - 1, p.day) / 864e5; };
// Próximo prémio de uma conta (day: último dia recebido; streak: dias seguidos já recebidos).
function next(day, streak, today) {
  const n = day === today - 1 ? streak + 1 : 1; return { streak: n, amount: AMOUNTS[(n - 1) % 7] };
}
// Estado para o cliente: done = quantos dos 7 já estão recebidos nesta volta.
function status(u, now = Date.now()) {
  const today = dayOf(now), day = u.dailyDay || 0, st = u.dailyStreak || 0, ready = day < today, p = parts(now);
  const done = !ready ? (st - 1) % 7 + 1 : day === today - 1 ? st % 7 : 0;
  return { ready, done, amounts: AMOUNTS, wait: Math.max(60, 86400 - p.hour * 3600 - p.minute * 60 - p.second) };
}
module.exports = { AMOUNTS, dayOf, next, status };
