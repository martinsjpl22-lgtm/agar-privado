# fish.io: contexto para continuar o projeto

Jogo .io multiplayer privado (começou como Agar.io, agora com tema marinho original). O dono fala português (Portugal, Maia/Porto), usa Mac + Chrome e iPhone (Safari, sempre em horizontal). Responder em português, curto, e testar antes de dizer que está pronto.

## Onde está
- Jogo: https://agar-privado.onrender.com (Render, plano gratuito, serviço `agar-privado`; adormece parado, a primeira abertura demora ~1 min).
- Deploy automático do GitHub `martinsjpl22-lgtm/agar-privado`, branch `main`.
- Contas no Neon Postgres (projeto `nameless-bird-61108129`; tabelas `users`, `friendships`).
- `DATABASE_URL` e `SESSION_SECRET` estão só no Render. **Nunca mostrar nem imprimir.** Só mexer no Render/Neon quando o dono pedir de forma explícita.

## Como trabalhar
1. Clonar o repositório (ou usar a ferramenta de adicionar repositório) e trabalhar diretamente no clone. Não é preciso uma segunda cópia.
2. `npm install` e `npm test` (motor + contas; passam todos. O teste do cardume da concha é aleatório e falha às vezes: repetir).
3. Testar no navegador com Playwright num script à parte, com o servidor no próprio processo (`require('./server.js')` exporta `{server, rooms, ready}`).
4. Alterar, `git commit` e `git push origin main`; o Render publica em ~1 min.

Ficheiros: `server.js` (HTTP + WebSocket), `engine.js` (motor, 25 ticks/s), `accounts.js`, `db.js` (FileDb ou PgDb), `skins.js` (skins e poderes), `public/index.html`, `public/game.js` (cliente, criaturas desenhadas em canvas), `public/style.css`, `test.js`, `test-accounts.js`.

## O que o jogo tem
- **Contas**: email e senha, amigos com presença online, loja de skins (28, só moedas; campo `rar`: comum 0-250, rara 300-450, épica 500-1500, lendária 2500-4000; a loja agrupa por raridade; as cores e efeitos estão em `SK`/`pattern` de `public/game.js`, e `rare` aí significa que a skin também se vê no girino e na orca; os bots só usam comuns e raras). Cada conta nova começa com 300 moedas (`START_COINS` em `db.js`, gravado ao criar a conta; as contas anteriores a 24/12/2026 começaram com 9999 e mantêm o saldo); comprar desconta o preço e sem saldo dá "Moedas insuficientes". Ganham-se moedas só na Sala Geral, no fim de cada vida (morrer, sair ou reiniciar): 1 por cada 100 pontos acima de 40 + 1 por peixe comido, até 100 (`coinsFor` em `engine.js`; gravadas em `addGame`, na mesma operação das estatísticas). Sem conta não se ganha.
- **Recompensa diária** (`daily.js`): 10, 15, 20, 25, 30, 40 e 75 moedas em 7 dias seguidos, depois recomeça; falhar um dia volta ao dia 1. O dia muda à meia-noite de Lisboa (servidor). `POST /api/daily`, colunas `daily_day` e `daily_streak`; botão do presente no menu, e a janela abre sozinha uma vez por visita se houver prémio.
- **Administrador**: botão dourado com coroa no menu (só para a conta do dono; no código fica só o hash SHA-256 do email em `ADMIN_HASHES`, `accounts.js`; `ADMIN_EMAILS` no Render acrescenta mais). Painel com lista (drop-down) de todos os jogadores (`/api/admin/users`) e 2 separadores: **Moedas** (ver saldo, dar e tirar; `/api/admin/lookup`, `/api/admin/coins`; nunca abaixo de 0; o jogador vê o saldo atualizar na hora) e **Estatísticas** (`/api/admin/stats`: estado online/sala, moedas, partidas, mortes, tempo a jogar, pessoas comidas, melhor pontuação, média, skins, amigos, poderes, última vez, conta criada). As estatísticas gravam-se em colunas de `users` (`games`, `deaths`, `play_secs`, `eaten`, `best`, `total_pts`, `last_seen`) no fim de cada vida (morrer, sair da sala, recomeçar; `endLife` em `engine.js`) e contam a partir de 22/12/2026, mudar de nome em Opções; login/logout em Opções.
- **Menu**: skin e nome, **Jogar** (Sala Geral) e **Extra** (2 colunas lado a lado): entrar com código de 4 dígitos, lista de salas públicas, criar sala pública (aparece na lista) ou privada (só por código), com bots e nível dos bots.
- **Salas** vazias há 30 min são apagadas (`ROOM_IDLE_MS` em `server.js`); a Sala Geral nunca. Sala Geral sempre em nível Normal.
- **Nível dos bots** Fácil/Normal/Difícil (`LEVELS` em `engine.js`); muda-se ao criar a sala, em Opções e no painel do anfitrião.
- **Criaturas por massa de cada parte** (máx. 22 500; `TIERS` em `public/game.js`): Girino 40 (início, sem cor), Peixinho 200, Caranguejo 1 000, Peixe 2 000, Lula 5 000, Tartaruga 7 500, Raia 10 000, Tubarão 12 500, Orca 15 000, Baleia 18 000. Os valores de Tartaruga, Raia, Tubarão e Orca são palpites e podem mudar. Massa inicial: `START: 40` em `engine.js`.
- **Concha dourada**: aparece 20 s após o primeiro jogador entrar e depois de 60 em 60 s, com seta fora do ecrã; ao apanhar vêm 100 peixinhos pelos 4 lados (só o dono os come). Bots não apanham.
- **Poderes** comprados por unidade (1 uso por compra, máx. 99), guardados em `owned` como `p:rede:3`; recarga zera ao morrer, reiniciar ou entrar numa sala:

| Poder | Preço | Recarga | Efeito |
|---|---|---|---|
| Rede | 500 | 25 s | Lança-se sozinha no peixe adversário mais próximo e maior (raio 800); prende 5 s; sem alvo não gasta o uso |
| Jato | 200 | 20 s | +80% velocidade, 4 s |
| Escudo de bolha | 250 | 40 s | Ninguém te come nem prende, 4 s |
| Íman de plâncton | 250 | 30 s | Alcance de plâncton ×2,2, 8 s |
| Concha do cardume | 600 | 60 s | 100 peixinhos na hora (preço e recarga são palpites) |

- **Bots do administrador** (só a conta adm): botão com ícone de robô no jogo (no telemóvel por cima do botão Bolha; no PC ao lado do ⚡) abre painel compacto: botão Ativar/Desativar, lista (drop-down) com os 4 modos (guardado em `agar_mn`) e botão (i) que mostra as explicações. Servidor: mensagem WS `{t:'minions', on, mode}` (só aceita se `isAdmin`; sem `on` só muda o modo); `setMinions`/`thinkMinion` em `engine.js` (`MINION`: 40 bots de 100 de massa, nome "Bot", cor/skin do dono; nascem em sítios aleatórios de toda a arena (`spawnMinion`, usa `spawn`) e há sempre 40: quando um morre ou sai, entra outro). Jogam com as regras normais (comem comida e bolhas, podem ser comidos; sem ordem para cumprir vão buscar comida), mas nunca comem o dono nem uns aos outros; não contam nos bots da sala nem na classificação; saem quando o dono sai da sala, faz logout ou a partida reinicia. Modos: **feed** (giram onde estão a soltar massa de 250 em 250 ms, sem ir ter com o dono, e saem quando ficam vazios, sendo substituídos), **track** (vão ter com o dono e, perto dele, dividem-se para dentro dele; se o dono for pequeno demais para comer as metades, primeiro dão-lhe comida), **shooter** (escolhem um vírus com alguém grande a ≤280 do bordo, contornam o vírus, põem-se do lado oposto e alimentam-no até o disparar contra a pessoa), **farm** (atiram-se ao vírus mais próximo e explodem, mesmo com só 100 de massa; os pedaços pequenos vão ter com o dono).
- **Proteções do servidor** (`server.js`): endereço mal formado devolve 400 (antes derrubava o processo); uma mensagem em fragmentos tem no máximo `MAX_MSG` bytes e `MAX_FRAGS` pedaços; quem não lê as respostas é desligado acima de `MAX_PENDING` (1 MB).
- **Arena**: 10 600 × 10 600 (`CFG.W/H` em `engine.js`), para que a célula no máximo (22 500 de massa, raio 1500) ocupe 1/16 da área. Comida (3200) e vírus (41) escalados com a área. Número de vírus (`vTarget`): quando há menos do que 41 aparece logo outro; alimentar um vírus dispara um vírus novo que conta para o total (pode ficar acima de 41, e aí não aparecem outros até descer) (antes 7000², 1400 e 18). Bots também ×2,3: Sala Geral 23 (`DEFAULT_BOTS`, antes 10), salas novas 23 no Extra (18 por defeito no servidor), máximo 115 (`MAX_BOTS`, antes 50).
- **Interface**: botão ⚡ abre grelha só com ícones e quantidades (fecha em 5 s ou ao tocar fora; teclas 1–5 no PC). Pausa: caixa pequena por baixo do botão de pausa com Continuar/Sair da sala (fecha em 5 s ou ao tocar fora). Botões Dividir e Bolha com ícones, cinzentos quando indisponíveis; manter a bolha premida solta continuamente. Bolhas e espinhos disparados vão mais longe (`EJ_SPEED` 1200, `V_SHOOT` 1400). Classificação top 5, fecha sozinha. Avisos pequenos e discretos. HUD só com ícones e números. Ao morrer: tempo vivo, pessoas comidas, pontos.
- **Toques no HUD**: `#hud div` tem `pointer-events:none`; só botões, inputs, selects, labels e `#mnBox` recebem toques (sem isto as listas não abrem no iPhone).
- **Mobile**: o canvas confirma o tamanho em cada imagem e volta a medir-se depois de rodar (o iPhone dava imagem esticada/desfocada). A app inteira só em horizontal (aviso "Roda o telemóvel" na vertical). Ícone de ecrã principal do iPhone (peixe-palhaço).

## Por testar / pendente
- No iPhone/Safari reais: menu Extra com o teclado aberto; botão ⚡ junto dos botões de dividir e bolha.
- Equilíbrio da escala de tamanhos e dos níveis dos bots a jogar.
- O lag só acontecia no computador; deixou de ser prioridade (no telemóvel está bem).

## Som
- `public/sound.js` (`SFX`): sons sintetizados com Web Audio, sem ficheiros. `SFX.play(nome)`; dois volumes nas Opções do menu principal, `agar_vol` (sons de ação) e `agar_bg` (som de fundo); durante o jogo só há ligar/desligar na pausa (`agar_mute`, vale para os dois). No iPhone o som só arranca depois do primeiro toque, e o interruptor de silêncio do telemóvel também o cala.

## Visual (revisto em 24/12/2026)
- `public/style.css` foi reescrito do zero: variáveis no topo (`--pri` azul-mar, `--coral` só para compras, `--panel`, `--fill`), uma só letra (Baloo 2, servida de `public/fonts`, sem Google Fonts). Não voltar a empilhar regras no fim: alterar a regra certa.
- `viewport-fit=cover`: o fundo ocupa a zona do entalhe; os controlos usam `--el/--er/--et/--eb` (margem mínima + área segura).
- Estados do menu: `pausemode` (caixa pequena) e `deadmode` (resultado + Jogar de novo; esconde o HUD). O botão "Extra" chama-se agora "Salas" (id continua `extra`).
- Canvas: comida desenhada por cor, ouriço em imagem pronta (`urchin`), sombras, efeito de comer (`fx`), grelha adapta-se ao zoom, mini-mapa (`#map`).
- Toque: a direção usa `targetTouches` (só dedos no mapa). No telemóvel as janelas não focam o campo sozinhas (não abre o teclado).
