// Utilitários pequenos usados em todo o cliente.
export const $ = id => document.getElementById(id);
export const TAU = Math.PI * 2;
export const store = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} } };
export const lingua = store.get('fish_lingua') === 'en' ? 'en' : 'pt'; // escolhida nas Opções (traducao.js)
const LOCAL = lingua === 'en' ? 'en-GB' : 'pt-PT';
export const params = new URLSearchParams(location.search);
export const isTouch = matchMedia('(pointer:coarse)').matches;
export const rad = m => 10 * Math.sqrt(m);
export const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
export const nomeDaSala = c => String(c).replace(/^GERAL/, 'Clássico ').replace(/^RAPIDA/, 'Relâmpago ').trim();
export const fmtN = n => Math.floor(n).toLocaleString(LOCAL);
export const fmtT = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
export const fmtDur = s => { s = +s || 0; const hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60); return hh ? hh + ' h ' + mm + ' min' : mm ? mm + ' min ' + (s % 60) + ' s' : (s % 60) + ' s'; };
export const fmtDate = t => { if (!t) return '—'; const d = new Date(+t), dd = Math.floor((Date.now() - d) / 864e5);
  return d.toLocaleDateString(LOCAL) + ' ' + d.toLocaleTimeString(LOCAL, { hour: '2-digit', minute: '2-digit' }) + (dd === 0 ? ' (hoje)' : dd === 1 ? ' (ontem)' : ' (há ' + dd + ' dias)'); };
// números aleatórios com semente (decoração que não muda de sítio entre imagens)
export const rnd = seed => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
