// Estado do cliente partilhado pelos módulos (o que não vem nos instantâneos; esse está em mundo.js).
import { store, params } from './util.js';

export const S = { me: 0, inRoom: false, alive: false, W: 10600, H: 10600, host: 0, bots: 0, def: false, pub: false, level: 'normal', code: '', rk: 0, rooms: [], flags: { macros: false, zoomLivre: false }, modo: 'classico', restante: null, melhorRk: 0 };
export const G = { codigo: '', eu: 0, membros: [] }; // o teu grupo (party)
export const A = { token: store.get('agar_token'), user: null, skins: null, powers: null, fr: null, modal: '' };
export const players = new Map(); // id → { n: nome, h: matiz, s: skin, l: nível (0 = sem conta) }
export const cam = { x: 3500, y: 3500, s: 1 };
export const ecra = { w: 0, h: 0, dpr: 1 }; // tamanho do canvas no ecrã
// Opções deste aparelho. Cada uma: [chave guardada, valor de origem].
export const OPCOES = { mostrarPontos: ['agar_mass', false], mostrarNomes: ['fish_nomes', true], mostrarSkins: ['fish_skins', true], mostrarNivel: ['fish_nivel', true], fundoEscuro: ['fish_escuro', false], pararAoSoltar: ['fish_parar', false] };
export const opcoes = Object.fromEntries(Object.entries(OPCOES).map(([k, [chave, origem]]) => { const v = store.get(chave); return [k, v === '' ? origem : v === '1']; }));
opcoes.botoes = ['esquerda', 'cantos'].includes(store.get('fish_botoes')) ? store.get('fish_botoes') : 'direita'; // botões de toque
export function mudarOpcao(k, v) { opcoes[k] = v; k === 'botoes' ? store.set('fish_botoes', v) : store.set(OPCOES[k][0], v ? '1' : '0'); aplicarOpcoes(); }
export function aplicarOpcoes() { const c = document.body.classList; c.toggle('escuro', opcoes.fundoEscuro); for (const b of ['esquerda', 'cantos']) c.toggle('bt-' + b, opcoes.botoes === b); }
export const ajustes = { interpolacaoMs: null }; // preferências só deste cliente (ajustáveis por mods)
export const convite = { sala: (params.get('sala') || '').toUpperCase().slice(0, 12) };
