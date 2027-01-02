// Inglês: os textos fixos da página, os erros do servidor, as missões e o catálogo têm de ter tradução.
import assert from 'node:assert';
import fs from 'node:fs';
import { CATALOGO } from '../servidor/contas/missoes.js';
import { SKINS, POWERS } from '../servidor/contas/catalogo.js';

globalThis.localStorage = { getItem: () => null }; globalThis.location = { search: '' }; globalThis.matchMedia = () => ({ matches: false });
const { traduzir, faltas } = await import('../public/js/traducao.js');
const ler = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const verificar = (oque, textos, iguais = []) => { faltas.clear(); textos.forEach(t => traduzir(t)); assert.deepStrictEqual([...faltas].filter(t => !iguais.includes(t)), [], oque + ' sem tradução'); console.log('  ✔ ' + oque + ' (' + textos.length + ')'); };

const erros = ['servidor/contas/api.js', 'servidor/contas/licencas.js', 'servidor/contas/missoes.js', 'servidor/gateway/sessao.js', 'servidor/salas/grupos.js']
  .flatMap(f => [...ler(f).matchAll(/(?:fail\(\d+, (?:erro \|\| )?|erro: |erro\(|avisoGrupo\(|return |SEM_MOD = |: |\? )'([A-ZÀ-Ú][^'\n]* [^'\n]*\.)'/g)].map(m => m[1]));
assert(erros.length > 50); verificar('erros do servidor', erros);
const html = ler('public/index.html').replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, '').replace(/&middot;/g, '·').replace(/&times;/g, '×');
const pagina = html.slice(html.indexOf('<body'));
verificar('página', [...[...pagina.matchAll(/>([^<>]+)</g)].map(m => m[1]), ...[...pagina.matchAll(/(?:aria-label|title|placeholder)="([^"]+)"/g)].map(m => m[1])], ['fish', '.io', 'Menu', 'UID', '⟲ Replay', 'Bots:']);
verificar('missões', CATALOGO.map(m => m.texto)); verificar('skins e poderes', [...SKINS, ...POWERS].map(s => s.name));
verificar('descrições dos poderes', POWERS.map(p => p.desc.replace(/\s*Cada compra = 1 uso\.?/, '') + ' Recarga: ' + p.cd + ' s.'));

for (const [pt, en] of [['Nova partida em 9 s', 'New match in 9 s'], ['Foste comido por $1 & Zé', 'You were eaten by $1 & Zé'], ['Ouro Real comprada e equipada!', 'Royal Gold bought and equipped!'], ['Na sala Relâmpago', 'In room Blitz'], ['Online · sala Clássico 2', 'Online · room Classic 2'], [' Jogar ', ' Play '], ['A testar com 100 NPC; desliga-se em 4:59.', 'Testing with 100 NPCs; turns off in 4:59.'], ['Clássico: 1 jog. e 23 NPC · 1234: 0 jog. e 5 NPC (em pausa)', 'Classic: 1 players and 23 NPC · 1234: 0 players and 5 NPC (paused)'], ['Bots parados: key expirada.', 'Bots stopped: key expired.']]) assert.strictEqual(traduzir(pt), en);
console.log('  ✔ frases com nomes e números'); console.log('Todos os testes da tradução passaram.');
