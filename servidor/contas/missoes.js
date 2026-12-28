// Missões diárias: três por dia (uma de cada tipo, iguais para todos). Só contam as vidas na Sala Geral.
// O dia muda à meia-noite de Lisboa, como na recompensa diária, e é sempre o servidor que decide.
import crypto from 'node:crypto';
import { dayOf, status as estadoDiario } from './diaria.js';

export const CATALOGO = [
  { id: 'comer5', grupo: 'peixes', tipo: 'comidos', meta: 5, premio: 10, texto: 'Come 5 peixes' },
  { id: 'comer15', grupo: 'peixes', tipo: 'comidos', meta: 15, premio: 20, texto: 'Come 15 peixes' },
  { id: 'pontos500', grupo: 'pontos', tipo: 'melhor', meta: 500, premio: 10, texto: 'Chega aos 500 pontos numa vida' },
  { id: 'pontos2000', grupo: 'pontos', tipo: 'melhor', meta: 2000, premio: 20, texto: 'Chega aos 2000 pontos numa vida' },
  { id: 'soma3000', grupo: 'pontos', tipo: 'soma', meta: 3000, premio: 15, texto: 'Soma 3000 pontos em várias vidas' },
  { id: 'jogar10', grupo: 'tempo', tipo: 'segundos', meta: 600, premio: 10, texto: 'Joga 10 minutos' },
  { id: 'viver4', grupo: 'tempo', tipo: 'vida', meta: 240, premio: 20, texto: 'Sobrevive 4 minutos numa vida' },
  { id: 'vidas3', grupo: 'tempo', tipo: 'vidas', meta: 3, premio: 10, texto: 'Joga 3 vidas de pelo menos 1 minuto' },
];
const TEMPO = new Set(['segundos', 'vida']); // mostrados em minutos

const escolher = (dia, grupo) => { const l = CATALOGO.filter(m => m.grupo === grupo); return l[crypto.createHash('sha256').update(dia + ':' + grupo).digest().readUInt32BE(0) % l.length]; };
export const missoesDoDia = dia => ['peixes', 'pontos', 'tempo'].map(g => escolher(dia, g));
const vazio = dia => ({ dia, comidos: 0, melhor: 0, soma: 0, segundos: 0, vida: 0, vidas: 0, recebidas: [] });
export const doDia = (estado, dia) => (estado && estado.dia === dia ? estado : vazio(dia));

// junta uma vida que acabou ({ comidos, peak, secs } como o motor os dá)
export function juntar(estado, dia, st) {
  const e = { ...doDia(estado, dia) };
  e.comidos += st.eaten; e.melhor = Math.max(e.melhor, st.peak); e.soma += st.peak; e.segundos += st.secs; e.vida = Math.max(e.vida, st.secs); e.vidas += st.secs >= 60 ? 1 : 0;
  return e;
}
// o que o cliente mostra
export function publico(estado, agora = Date.now()) {
  const e = doDia(estado, dayOf(agora));
  const lista = missoesDoDia(e.dia).map(m => ({ id: m.id, texto: m.texto, meta: m.meta, feito: Math.min(m.meta, e[m.tipo]), premio: m.premio, tempo: TEMPO.has(m.tipo), recebida: e.recebidas.includes(m.id) }));
  return { lista, prontas: lista.filter(m => !m.recebida && m.feito >= m.meta).length, espera: estadoDiario({}, agora).wait };
}
export function receber(estado, dia, id) {
  const e = doDia(estado, dia), m = missoesDoDia(dia).find(x => x.id === id);
  if (!m) return { erro: 'Essa missão não é de hoje.' };
  if (e.recebidas.includes(id)) return { erro: 'Já recebeste este prémio.' };
  if (e[m.tipo] < m.meta) return { erro: 'Ainda não acabaste esta missão.' };
  return { estado: { ...e, recebidas: [...e.recebidas, id] }, premio: m.premio };
}
