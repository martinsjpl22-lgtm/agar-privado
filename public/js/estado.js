// Estado do cliente partilhado pelos módulos (o que não vem nos instantâneos; esse está em mundo.js).
import { store } from './util.js';

export const S = { me: 0, inRoom: false, alive: false, vendo: false, seguir: 0, W: 10600, H: 10600, host: 0, bots: 0, def: false, pub: false, level: 'normal', code: '', rk: 0, flags: { macros: false, zoomLivre: false }, modo: 'classico', restante: null, melhorRk: 0 };
export const G = { codigo: '', eu: 0, membros: [] }; // o teu grupo (party)
export const A = { token: store.get('agar_token'), user: null, skins: null, powers: null, fr: null, modal: '' };
export const players = new Map(); // id → { n: nome, h: matiz, s: skin, l: nível (0 = sem conta) }
export const cam = { x: 3500, y: 3500, s: 1 };
export const ecra = { w: 0, h: 0, dpr: 1 }; // tamanho do canvas no ecrã
// Opções deste aparelho. Cada uma: [chave guardada, valor de origem].
export const OPCOES = { mostrarPontos: ['agar_mass', false], mostrarNomes: ['fish_nomes', true], mostrarSkins: ['fish_skins', true], mostrarNivel: ['fish_nivel', true], pararAoSoltar: ['fish_parar', false] };
export const opcoes = Object.fromEntries(Object.entries(OPCOES).map(([k, [chave, origem]]) => { const v = store.get(chave); return [k, v === '' ? origem : v === '1']; }));
opcoes.botoes = ['esquerda', 'cantos'].includes(store.get('fish_botoes')) ? store.get('fish_botoes') : 'direita'; // botões de toque
// tema dos menus e do fundo: 'sistema' segue o aparelho. opcoes.escuro é o que está mesmo a valer
const noite = matchMedia('(prefers-color-scheme:dark)');
opcoes.tema = ['claro', 'escuro'].includes(store.get('fish_tema')) ? store.get('fish_tema') : store.get('fish_tema') === '' && store.get('fish_escuro') === '1' ? 'escuro' : 'sistema';
export function mudarOpcao(k, v) { opcoes[k] = v; k === 'botoes' || k === 'tema' ? store.set('fish_' + k, v) : store.set(OPCOES[k][0], v ? '1' : '0'); aplicarOpcoes(); }
export function aplicarOpcoes() {
  opcoes.escuro = opcoes.tema === 'escuro' || (opcoes.tema === 'sistema' && noite.matches);
  document.documentElement.classList.toggle('escuro', opcoes.escuro); document.querySelector('meta[name=theme-color]').content = opcoes.escuro ? '#0d3145' : '#c9eef6';
  const c = document.body.classList; for (const b of ['esquerda', 'cantos']) c.toggle('bt-' + b, opcoes.botoes === b);
}
noite.addEventListener('change', aplicarOpcoes);
export const ajustes = { interpolacaoMs: null }; // preferências só deste cliente (ajustáveis por mods)
