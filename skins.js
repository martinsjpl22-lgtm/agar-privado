'use strict';
// Catálogo de estilos de criaturas marinhas (só metadados; as cores e padrões estão em public/game.js).
// Saldos de dinheiro e ADN são infinitos por agora: comprar só regista o estilo como teu.
const SKINS = [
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
  { id: 'abissal', name: 'Abissal', price: 60, cur: 'dna' },
  { id: 'recife', name: 'Recife', price: 80, cur: 'dna' },
  { id: 'polar', name: 'Polar', price: 100, cur: 'dna' },
  { id: 'magma', name: 'Magma', price: 120, cur: 'dna' },
  { id: 'eletrico', name: 'Elétrico', price: 150, cur: 'dna' },
  { id: 'bioluz', name: 'Bioluz', price: 250, cur: 'dna' },
];
const byId = new Map(SKINS.map(s => [s.id, s]));
module.exports = { SKINS, byId };
