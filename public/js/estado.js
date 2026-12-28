// Estado do cliente partilhado pelos módulos (o que não vem nos instantâneos; esse está em mundo.js).
import { store, params } from './util.js';

export const S = { me: 0, inRoom: false, alive: false, W: 10600, H: 10600, host: 0, bots: 0, def: false, pub: false, level: 'normal', code: '', rk: 0, rooms: [] };
export const A = { token: store.get('agar_token'), user: null, skins: null, powers: null, fr: null, modal: '' };
export const players = new Map(); // id → { n: nome, h: matiz, s: skin }
export const cam = { x: 3500, y: 3500, s: 1 };
export const ecra = { w: 0, h: 0, dpr: 1 }; // tamanho do canvas no ecrã
export const opcoes = { mostrarPontos: !!store.get('agar_mass') };
export const convite = { sala: (params.get('sala') || '').toUpperCase().slice(0, 12) };
