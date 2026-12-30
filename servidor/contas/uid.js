// UID público de cada conta: 9 algarismos, sempre o mesmo e sem repetições. Sai do id interno por uma
// multiplicação reversível, por isso não ocupa a base de dados. É um identificador, não um segredo.
const N = 900000000n, FATOR = 556321987n; // FATOR não tem divisores comuns com N: ids diferentes dão UIDs diferentes
export const uidDe = id => String(100000000n + (BigInt(id) * FATOR) % N);
