// O que qualquer base de dados tem de cumprir (ficheiro JSON e PostgreSQL correm exatamente o mesmo).
import assert from 'node:assert';
import { pontosDe } from '../servidor/contas/nivel.js';

export async function contratoDb(name, db, ok) {
  console.log('Base de dados (' + name + '):');
  await db.init();
  assert.strictEqual(await db.segredo('t', () => 'um'), 'um'); assert.strictEqual(await db.segredo('t', () => 'dois'), 'um'); ok('segredo do servidor: criado uma vez e sempre o mesmo');
  assert.strictEqual(await db.ler('nivelBots'), ''); await db.guardar('nivelBots', 'facil'); await db.guardar('nivelBots', 'dificil'); assert.strictEqual(await db.ler('nivelBots'), 'dificil'); ok('valores do servidor: guardar e voltar a ler');
  const a = await db.createUser({ email: 'a@x.pt', username: 'Ana', pass: 'h' });
  const b = await db.createUser({ email: 'b@x.pt', username: 'Rui', pass: 'h' });
  assert(a.id !== b.id && Array.isArray(a.owned)); ok('criar utilizadores');
  await assert.rejects(db.createUser({ email: 'a@x.pt', username: 'Outro', pass: 'h' }), e => e.code === 'email_taken'); ok('email duplicado rejeitado');
  await assert.rejects(db.createUser({ email: 'c@x.pt', username: 'ANA', pass: 'h' }), e => e.code === 'name_taken'); ok('nome duplicado (sem distinguir maiúsculas) rejeitado');
  assert.strictEqual((await db.findByName('rui')).id, b.id); assert.strictEqual((await db.findByEmail('a@x.pt')).id, a.id); assert.strictEqual((await db.findByIds([a.id, b.id])).length, 2); ok('pesquisas');
  assert.strictEqual((await db.findById(a.id)).role, 'jogador'); await db.updateUser(a.id, { role: 'admin' }); assert.strictEqual((await db.findById(a.id)).role, 'admin'); ok('papel guardado na conta');
  await db.updateUser(a.id, { licenca: { key: 'k', estado: 'active', expira: null, em: 5 } }); assert.deepStrictEqual((await db.findById(a.id)).licenca, { key: 'k', estado: 'active', expira: null, em: 5 }); assert(!(await db.findById(b.id)).licenca); ok('key dos bots guardada na conta');
  assert.strictEqual((await db.findById(a.id)).mod || false, false); await db.updateUser(a.id, { mod: true }); assert.strictEqual((await db.findById(a.id)).mod, true); assert(!(await db.findById(b.id)).mod); await db.updateUser(a.id, { semMod: true }); assert.strictEqual((await db.findById(a.id)).semMod, true); assert(!(await db.findById(b.id)).semMod); ok('Mod guardado na conta');
  const u = await db.updateUser(a.id, { skin: 'solar', owned: ['solar', 'orca'] }); assert.strictEqual(u.skin, 'solar'); assert.deepStrictEqual((await db.findById(a.id)).owned, ['solar', 'orca']); ok('atualizar skin e skins compradas');
  await db.createFriendship(a.id, b.id, a.id); await assert.rejects(db.createFriendship(b.id, a.id, b.id), e => e.code === 'exists');
  assert.deepStrictEqual(await db.getFriendship(b.id, a.id), { requester: a.id, status: 'pending' });
  await db.acceptFriendship(b.id, a.id); assert.strictEqual((await db.listFriendships(a.id))[0].status, 'accepted'); assert.strictEqual((await db.listFriendships(b.id))[0].other, a.id); ok('pedido de amizade → aceitar');
  { assert.strictEqual(await db.findByGoogle('g-1'), null); assert.strictEqual(await db.findByGoogle(''), null);
    await db.updateUser(a.id, { google: 'g-1' }); assert.strictEqual((await db.findByGoogle('g-1')).id, a.id);
    await assert.rejects(db.createUser({ email: 'g@x.pt', username: 'Gil', pass: '', google: 'g-1' }), e => e.code === 'google_taken');
    const g = await db.createUser({ email: 'h@x.pt', username: 'Hugo', pass: '', google: 'g-2' }); assert.strictEqual((await db.findByGoogle('g-2')).id, g.id); ok('contas ligadas ao Google'); }
  await db.deleteFriendship(a.id, b.id); assert.strictEqual((await db.listFriendships(a.id)).length, 0); ok('remover amizade');
  { const c0 = (await db.findById(b.id)).coins, got = []; const T = 20000;
    for (const day of [T, T + 1, T + 2, T + 3, T + 4, T + 5, T + 6, T + 7, T + 9]) got.push((await db.claimDaily(b.id, day)).amount);
    assert.deepStrictEqual(got, [10, 15, 20, 25, 30, 40, 75, 10, 10]); assert(!(await db.claimDaily(b.id, T + 9)));
    const two = await Promise.all([db.claimDaily(b.id, T + 10), db.claimDaily(b.id, T + 10)]); assert.strictEqual(two.filter(Boolean).length, 1);
    assert.strictEqual((await db.findById(b.id)).coins, c0 + 235 + 15); ok('recompensa diária: sequência, recomeço, falha de um dia e nunca paga duas vezes'); }
  { const c0 = (await db.findById(a.id)).coins;
    assert.strictEqual(await db.missoes(a.id, () => null), null);
    let u = await db.missoes(a.id, e => { assert(!e); return { estado: { dia: 1, recebidas: [] } }; }); assert.deepStrictEqual(u.missions, { dia: 1, recebidas: [] });
    const pagar = () => db.missoes(a.id, e => (e.recebidas.includes('m') ? null : { estado: { ...e, recebidas: ['m'] }, moedas: 10 }));
    const dois = await Promise.all([pagar(), pagar()]); assert.strictEqual(dois.filter(Boolean).length, 1);
    assert.strictEqual((await db.findById(a.id)).coins, c0 + 10); ok('missões: guardadas na conta, e o mesmo prémio nunca é pago duas vezes'); }
  await db.addGame(a.id, { died: true, secs: 10, eaten: 1, peak: 900, coins: 0 });
  await db.addGame(a.id, { died: true, secs: 10, eaten: 1, peak: 300, coins: 0, geral: true });
  await db.addGame(b.id, { died: false, secs: 10, eaten: 0, peak: 500, coins: 0, geral: true });
  assert.deepStrictEqual((await db.top(10)).map(x => [x.nome, x.melhor]), [['Rui', 500], ['Ana', 300]]);
  assert.strictEqual((await db.getStats(a.id)).best, 900); assert.strictEqual(pontosDe(await db.findById(a.id)), 1200); await db.updateUser(b.id, { oculto: true }); assert((await db.findById(b.id)).oculto); await db.createFriendship(a.id, b.id, a.id); await db.deleteUser(b.id); assert(!(await db.findById(b.id)) && !(await db.listFriendships(a.id)).length && (await db.findById(a.id))); ok('classificação: só o melhor feito na Sala Geral');
}
