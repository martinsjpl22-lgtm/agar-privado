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
- **Salas**: código de 4 dígitos; vazias há 30 min são apagadas. Geral e Rápida (Relâmpago: 3 min) são permanentes. `CARGA` é a sala dos testes, só para administradores.
- **Bots do administrador** (`jogo/servos.js`, `MINION`): 40 bots de 100 de massa que se repõem, modos feed, track, shooter e farm; nunca comem o dono. Cada um segue e obedece a quem os ligou (não só o administrador): o administrador pode dar essa autorização a outras contas com `POST /api/admin/bots { username, permitido }`, sem as tornar administradoras — e tirar a qualquer momento (desliga os bots dessa pessoa na hora, mesmo a meio de uma partida). O estado (ligado/desligado, modo) fica guardado em cada conta (`contas/db.js`, campos `minions` e `botAccess`) e volta a ligar-se sozinho em qualquer sala em que a pessoa entre depois (menos na `CARGA`). Também dá para ligar/desligar por fora do jogo, com `GET`/`POST /api/servos` (autenticado com o login da própria conta, nunca por UID nem por uma chave à parte) — `node ferramentas/servos.js --ligar track` é um exemplo de "servidor de bots" à parte.
- **Poderes** (`jogo/poderes.js`): Rede, Jato, Escudo de bolha, Íman, Concha do cardume.

## Interface (para não estragar)
- Menu principal (escolhido pelo dono): botão **Menu** em cima à esquerda (Amigos, Perfil, Opções, Administrador), moedas com o presente em cima à direita, nome + Jogar e Relâmpago ao meio, Loja em baixo à direita. Salas e Grupo são separadores da janela Amigos.
- O dono não gostou do redesenho "claro e minimalista" (dezembro 2026, revertido): manter o aspeto atual.
- `public/style.css`: variáveis no topo, letra Baloo 2 local; alterar a regra certa, não empilhar no fim.
- `#hud div` tem `pointer-events:none`: só botões, campos e `#mnBox` recebem toques (sem isto as listas não abrem no iPhone).
- O canvas confirma o tamanho em cada imagem (o iPhone desfocava ao rodar). Só horizontal no telemóvel.
- No telemóvel as janelas não focam campos sozinhas (não abre o teclado).
- Som sintetizado em `public/js/som.js`: volumes separados no menu (ação e fundo); no jogo só ligar/desligar.

## Por testar
- No iPhone real: sons, rotação, replay, macros, zoom com dois dedos, Relâmpago e grupos.
