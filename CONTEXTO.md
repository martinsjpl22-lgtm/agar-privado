# fish.io: contexto para continuar o projeto

Jogo .io multiplayer privado, tema marinho original. É a versão reestruturada, que substituiu a antiga no mesmo endereço (a antiga é o commit `d96a67a`). O dono fala português (Portugal, Maia/Porto), usa Mac + Chrome e iPhone (Safari, sempre em horizontal). Responder em português, curto, e testar antes de dizer que está pronto.

## Onde está
- GitHub `martinsjpl22-lgtm/agar-privado` (público), branch `main`. Cada push para `main` publica sozinho.
- Render: serviço `agar-privado`, https://agar-privado.onrender.com (arranca com `node server.js`). Neon: projeto `agar`. Só mexer no Render ou no Neon quando o dono pedir de forma explícita.
- App iOS em `ios/`; o GitHub compila o `.ipa` para o ramo `ipa` e tira fotografias num simulador.
- `fish-io-2` (repositório privado, serviço no Render e base de dados no Neon) foi o ensaio; já não é usado.
- Segredos (`DATABASE_URL`, `SESSION_SECRET`) só em variáveis de ambiente. Nunca mostrar nem imprimir. Não escrever emails de administrador no repositório (`ADMIN_EMAILS`).

## Trabalhar
`npm install`, `npm test`, `npm start` (porta 3000). Ler: `ARQUITETURA.md`, `PROTOCOLO.md`, `MODS.md`, `CHANGELOG.md`, `RESUMO.md`.

## Entrar com Google
`contas/google.js`. O ID de cliente (público) está na constante `GOOGLE_CLIENT_ID` de `config.js`. Na Google Cloud a app fica em "Testando": só pede nome e email, por isso não precisa de ser publicada. O URI de redirecionamento é `https://agar-privado.onrender.com/api/google/retorno`. Liga à conta que tiver o mesmo email. Na app iOS o passo da Google corre no Safari do sistema (`ASWebAuthenticationSession`).

## Regras do jogo (onde estão)
- **Moedas** (`contas/db.js`, `jogo/constantes.js`): conta nova começa com 300. Só a Sala Geral dá moedas, no fim de cada vida: 1 por cada 100 pontos acima de 40 + 1 por peixe comido, até 100 (`coinsFor`).
- **Recompensa diária** (`contas/diaria.js`): 10, 15, 20, 25, 30, 40, 75 em 7 dias seguidos; falhar um dia recomeça. Muda à meia-noite de Lisboa. No menu é o presente dentro das moedas: uma cor por dia da semana, um toque e recebe (não há janela).
- **Missões** (`contas/missoes.js`): três por dia, só Sala Geral, prémios de 10 a 20.
- **Loja** (`contas/catalogo.js`): 28 skins por raridade (comum, rara, épica, lendária) e poderes por unidade. Os bots só usam comuns e raras. Desenho das skins em `public/js/desenho/criaturas.js` (`SK`).
- **Criaturas por massa** (`TIERS`): Girino 40, Peixinho 200, Caranguejo 1 000, Peixe 2 000, Lula 5 000, Tartaruga 7 500, Raia 10 000, Tubarão 12 500, Orca 15 000, Baleia 18 000; máximo 22 500.
- **Arena** 10 600 × 10 600, 3200 de plâncton, 41 ouriços (quando um rebenta aparece outro), Sala Geral com 23 bots em nível Normal.
- **Concha de bónus**: 20 s depois de alguém entrar e depois de 60 em 60 s; traz 100 peixinhos só para quem a apanha.
- **Salas** (`salas/matchmaking.js`): nos textos **Clássico** e **Não clássico** (Relâmpago, 3 min; os próximos modos entram em `ui/modos.js`), no código `GERAL` e `RAPIDA`, abertas a todos. Com 60 lugares ocupados abre-se outra do mesmo tipo (`GERAL2`…), apagada após 30 min vazia. O **grupo** só garante que os membros que escolham o mesmo modo ficam na mesma sala; não há salas privadas nem líder. Os peixes do sistema chamam-se **NPC** nos textos (no código, `bots`); **bots** são só os da key, que vêm de fora. O nível dos NPC das salas abertas muda-se em Administrador → Servidor e fica na base de dados. `CARGA` é a sala dos testes, só para administradores.
- **Bots com key** (`salas/frotas.js`, `contas/licencas.js`): 40 convidados por conta, modos feed, track, shooter e farm. **Correm no `jpl-server`** (projeto à parte, no Mac do dono) e entram com ligações verdadeiras: o jogo pede-os com a key, o UID e um bilhete; põe-nos na sala do dono (qualquer uma, mas só se o dono estiver num grupo, regra do dono do jogo), segue-o quando muda e diz-lhes o modo; os movimentos decidem-se lá (`src/brain.js`). Contam como jogadores normais, mas não comem o dono nem uns aos outros, não ficam anfitriões. Ocupam lugar como as pessoas: 60 por sala e 100 por grupo; sem lugar, esperam cá fora, e cedem o lugar a quem é do grupo. Só para quem tem **Mod** (ligado em Administrador → Gerir users; os administradores têm-no sempre) e uma key válida, administrador incluído. Quem não tem Mod nem vê o botão do robô. Na mesma janela o Mod liga **macros** e **zoom livre** só para si, em qualquer sala e sem key. As keys criam-se no `jpl-server`, sem UID, e ficam presas à primeira conta que as usar (`contas/uid.js`, visível no botão Menu, nas Estatísticas e na janela Bots): por tempo, ou especiais (só gastam com os bots ligados). Com o Mac desligado não há bots. O endereço vem de `LICENCAS_URL`; o túnel tem de expor `/api/licenses/validate` e `/api/bots/start`. **Tráfego:** o Render gratuito traz 5 GB por mês; por isso os convidados recebem só o essencial (`estadoDoConvidado` em `jogo/vista.js`, 6 a 20 KB/s por conta).
- **Poderes** (`jogo/poderes.js`): Rede, Jato, Escudo de bolha, Íman, Concha do cardume.

## Interface (para não estragar)
- O jogo escreve-se em português; cada texto novo precisa de tradução em `public/js/traducao.js` (o teste apanha os erros do servidor e o `index.html`; os outros veem-se em `faltas`).
- Menu principal (escolhido pelo dono): botão **Menu** em cima à esquerda (Amigos com o Top 10, Opções com as Estatísticas na conta, Administrador e o UID; os bots não entram aqui, só no botão do robô durante o jogo) e ao lado a taça das **Missões**; moedas com o presente em cima à direita, nome + Clássico e Não clássico ao meio, Grupo e Loja em baixo à direita. Tema: igual ao sistema, claro ou escuro (variáveis em `:root` e `:root.escuro` no `style.css`; cores novas só por variável).
- O dono não gostou do redesenho "claro e minimalista" (dezembro 2026, revertido): manter o aspeto atual.
- `public/style.css`: variáveis no topo, letra Baloo 2 local; alterar a regra certa, não empilhar no fim.
- `#hud div` tem `pointer-events:none`: só botões, campos e `#mnBox` recebem toques (sem isto as listas não abrem no iPhone).
- O canvas confirma o tamanho em cada imagem (o iPhone desfocava ao rodar). Só horizontal no telemóvel.
- No telemóvel as janelas não focam campos sozinhas (não abre o teclado).
- Som sintetizado em `public/js/som.js`: volumes separados no menu (ação e fundo); no jogo só ligar/desligar.

## Por testar
- No iPhone real: sons, rotação, replay, macros, zoom com dois dedos, Relâmpago e grupos.
