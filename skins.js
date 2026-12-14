'use strict';
// Catálogo de skins (só metadados; os desenhos estão em public/game.js).
// Saldos de dinheiro e ADN são infinitos por agora: comprar só regista a skin como tua.
const SKINS = [
  { id: 'sorriso', name: 'Sorriso', price: 0, cur: 'coin' },
  { id: 'listras', name: 'Listras', price: 0, cur: 'coin' },
  { id: 'xadrez', name: 'Xadrez', price: 150, cur: 'coin' },
  { id: 'alvo', name: 'Alvo', price: 150, cur: 'coin' },
  { id: 'sol', name: 'Sol', price: 250, cur: 'coin' },
  { id: 'melancia', name: 'Melancia', price: 250, cur: 'coin' },
  { id: 'pizza', name: 'Pizza', price: 300, cur: 'coin' },
  { id: 'gato', name: 'Gato', price: 400, cur: 'coin' },
  { id: 'panda', name: 'Panda', price: 400, cur: 'coin' },
  { id: 'coracao', name: 'Coração', price: 500, cur: 'coin' },
  { id: 'olho', name: 'Olho', price: 60, cur: 'dna' },
  { id: 'arcoiris', name: 'Arco-íris', price: 80, cur: 'dna' },
  { id: 'gelo', name: 'Gelo', price: 100, cur: 'dna' },
  { id: 'lava', name: 'Lava', price: 120, cur: 'dna' },
  { id: 'raio', name: 'Raio', price: 150, cur: 'dna' },
  { id: 'galaxia', name: 'Galáxia', price: 250, cur: 'dna' },
];
const byId = new Map(SKINS.map(s => [s.id, s]));
module.exports = { SKINS, byId };
