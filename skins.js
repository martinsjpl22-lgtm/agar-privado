'use strict';
// Catálogo de estilos de criaturas marinhas (só metadados; as cores e padrões estão em public/game.js).
// Cada conta começa com 300 moedas (START_COINS em db.js); comprar desconta o preço.
const SKINS = [
  { id: 'ouroreal', name: 'Ouro Real', price: 3000, cur: 'coin', rare: true },
  { id: 'cristal', name: 'Cristal', price: 2500, cur: 'coin', rare: true },
  { id: 'dourado', name: 'Dourado', price: 0, cur: 'coin' },
  { id: 'palhaco', name: 'Palhaço', price: 0, cur: 'coin' },
  { id: 'coral', name: 'Coral', price: 150, cur: 'coin' },
  { id: 'esmeralda', name: 'Esmeralda', price: 150, cur: 'coin' },
  { id: 'solar', name: 'Solar', price: 250, cur: 'coin' },
  { id: 'tropical', name: 'Tropical', price: 250, cur: 'coin' },
  { id: 'poente', name: 'Pôr do sol', price: 300, cur: 'coin' },
  { id: 'manta', name: 'Manta', price: 400, cur: 'coin' },
  { id: 'orca', name: 'Orca', price: 400, cur: 'coin' },
  { id: 'rosa', name: 'Rosa', price: 500, cur: 'coin' },
  { id: 'abissal', name: 'Abissal', price: 200, cur: 'coin' },
  { id: 'recife', name: 'Recife', price: 250, cur: 'coin' },
  { id: 'polar', name: 'Polar', price: 300, cur: 'coin' },
  { id: 'magma', name: 'Magma', price: 350, cur: 'coin' },
  { id: 'eletrico', name: 'Elétrico', price: 450, cur: 'coin' },
  { id: 'bioluz', name: 'Bioluz', price: 600, cur: 'coin' },
];
// Poderes: consumíveis de habilidade com tempo de recarga (cd, em s). Compram-se na loja e usam-se em jogo com as teclas 1-4.
const POWERS = [
  { id: 'rede', name: 'Rede', emoji: '\u{1F578}\uFE0F', desc: 'Lança uma rede automática no peixe mais próximo e maior. Quem for apanhado fica preso 5 s (não se mexe nem divide). Cada compra = 1 uso.', price: 500, cur: 'coin', cd: 25 },
  { id: 'jato', name: 'Jato', emoji: '\u26A1', desc: 'Nadas 80% mais depressa durante 4 s. Cada compra = 1 uso.', price: 200, cur: 'coin', cd: 20 },
  { id: 'bolha', name: 'Escudo de bolha', emoji: '\u{1FAE7}', desc: 'Ninguém te consegue comer durante 4 s (e as redes não te apanham). Cada compra = 1 uso.', price: 250, cur: 'coin', cd: 40 },
  { id: 'iman', name: 'Íman de plâncton', emoji: '\u{1F9F2}', desc: 'Apanhas plâncton a mais do dobro da distância durante 8 s. Cada compra = 1 uso.', price: 250, cur: 'coin', cd: 30 },
  { id: 'concha', name: 'Concha do cardume', emoji: '\u{1F41A}', desc: 'Chama já 100 peixinhos que entram pelos 4 lados do ecrã e te enchem (como a concha dourada). Cada compra = 1 uso.', price: 600, cur: 'coin', cd: 60 },
];
const POWER_IDS = new Set(POWERS.map(p => p.id));
const skinById = new Map(SKINS.map(s => [s.id, s]));
const byId = new Map([...SKINS, ...POWERS].map(s => [s.id, s])); // tudo o que se pode comprar
// 'owned' guarda skins (id) e poderes por unidade ('p:rede:3'); um id de poder simples (formato antigo) conta como 1 unidade.
function parseOwned(arr) {
  const items = [], inv = {};
  for (const t of arr || []) {
    const m = /^p:([a-z]+):(\d+)$/.exec(t);
    if (m && POWER_IDS.has(m[1])) inv[m[1]] = (inv[m[1]] || 0) + (+m[2]);
    else if (POWER_IDS.has(t)) inv[t] = (inv[t] || 0) + 1;
    else if (skinById.has(t)) items.push(t);
  }
  return { items: [...new Set(items)], inv };
}
const packOwned = (items, inv) => [...items, ...Object.entries(inv).filter(([, n]) => n > 0).map(([k, n]) => 'p:' + k + ':' + n)];
module.exports = { SKINS, POWERS, POWER_IDS, skinById, byId, parseOwned, packOwned };
