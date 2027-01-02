# Registo de alterações

Qualquer etapa corre com `npm install`, `npm start` (http://localhost:3000) e `npm test`. Cada uma tem os seus commits: para ver o jogo como estava, `git log --oneline` e `git checkout <commit>`.

## Bots contam nos limites, e nomes dos modos
- Os bots das contas ocupam lugar como as pessoas: 60 por sala e 100 por grupo (eram 10 pessoas). Sem lugar esperam; se a sala enche, um bot do grupo dá o lugar a quem é do grupo. A janela Grupo mostra-os.
- A Sala Geral chama-se **Clássico**. **Não clássico** abre a lista dos outros modos: Relâmpago e, no futuro, mais.

## Janela Grupo mais pequena
- Criar ou entrar: desenho de um lado, botões do outro.
- Os membros aparecem como um cardume (um peixe cada um, com o nome e onde está). O **+** copia o convite.

## NPC e bots
- Os peixes do sistema passam a chamar-se **NPC** nos textos; **bots** são só os da key.

## Grupos simples, tema escuro e menus arrumados
- **Grupo** serve só para jogar junto: criar um não começa a partida. Cada um escolhe Jogar ou Relâmpago e fica na sala onde já estiver alguém do grupo. Acabaram o líder e as salas privadas.
- Sala cheia (60 pessoas): abre-se outra do mesmo tipo (Geral 2…), apagada ao fim de 30 min vazia.
- Os bots da key entram em qualquer sala, desde que o dono esteja num grupo; ao sair do grupo param.
- **Nível dos bots** saiu das Opções: só o administrador o muda (Administrador → Servidor), para todas as salas abertas, e fica guardado.
- **Tema** nas Opções: igual ao sistema, claro ou escuro. Vale para os menus, as janelas e o jogo.
- Saiu o Perfil: **Missões** é um ícone no ecrã inicial, **Top 10** um separador em Amigos e **Estatísticas** um botão em Opções → Conta.
- Protocolo: `grupoIniciar` saiu; `entrar` ganhou `exata` e cada membro do grupo ganhou `sala`.
- Testar: `npm test`.

## Administrador mais compacto
- Gerir users cabe num ecrã de telemóvel deitado; o Mod é um botão ON/OFF. Os administradores têm o Mod de origem, mas já o podem desligar.
- Corrigido: *Ver a sala* do teste de carga não abria a sala certa.

## Criar grupo entra logo na sala
- Sem *Sala só para o grupo*: criar o grupo começa a partida na sala dele, e quem entra com o código ou o convite vai direto para lá. O grupo já não vai junto para a Geral.

## Registo de sessões de bots
- Ao pedir bots, o jogo passa a dizer ao jpl-server o nome e o IP de quem os ligou, para o separador Bots da app do servidor.

## Ver depois de morrer, e ecrã mais limpo
- **Ver**, ao lado de Rever: a câmara segue o maior da sala enquanto se decide voltar (`public/js/ui/ver.js`, `aSeguir` em `servidor/jogo/vista.js`).
- Saiu o painel da sala do grupo (código, bots, nível, reiniciar). O nível dos bots escolhe-se nas Opções; o convite, na janela Grupo do menu principal.
- A pausa ficou só com Continuar e Sair da sala. O som muda-se nas Opções.
- Testar: `npm test`.

## Só grupos, e bots só na sala do grupo
- Acabaram as salas avulsas (lista pública, código de 4 dígitos, criar sala, `/?sala=`). Joga-se na Sala Geral, no Relâmpago ou na sala de um grupo, onde só entram os membros.
- **Grupo** tem botão próprio no menu principal, com o número de membros. Quem chega depois de começar toca em *Entrar na partida do grupo*.
- Os bots da key só entram na sala de um grupo. Noutra sala, tentar ligá-los dá um aviso; quem sai do grupo para a Geral fica com eles parados.
- Testar: `npm test`.

## Mais opções, nível e inglês
- **Nível** de cada conta, a partir dos pontos de todas as vidas (`contas/nivel.js`): vê-se por cima do nome no jogo, no Perfil e em Gerir users. As contas antigas já têm o seu.
- **Inglês** (Opções → Idioma): `public/js/traducao.js` troca os textos da página. Um texto novo precisa da sua linha em `EN` ou `PADROES`.
- Opções: posição dos botões (esquerda, cantos, direita), parar ao soltar o dedo, mostrar nomes, skins e nível, fundo escuro. Ficam guardadas no aparelho.
- Privacidade: esconder aos amigos o estado online, e eliminar a conta.
- Testar: `npm test` (inclui `testes/traducao.test.js`).

## Macros e zoom livre na janela Bots
- Saíram de Criar sala e das opções do anfitrião. Cada conta com Mod liga-os para si na janela Bots, em qualquer sala (também na Geral), e ficam guardados. Não precisam de key.
- Testar: `npm test`.

## Gerir users e Mod
- Administrador: **Gerir users** junta moedas, Mod e estatísticas. Escolhe-se a conta na lista, pelo nome ou pelo UID.
- **Mod** (sim ou não) dá o menu dos bots a uma conta. Os administradores têm-no sempre; quem joga sem conta nunca. A key continua a ser precisa.
- A janela Bots passou a um só ecrã.
- Testar: `npm test`.

## Bots como convidados, comandados pelo jpl-server
- Os bots de uma conta deixam de ser peças da sala: são 40 convidados que o `jpl-server` liga ao jogo e comanda. Entram na sala do dono, seguem-no e mudam de modo na hora.
- Sem nome escolhido, cada um tem o seu. Aparecem na classificação como qualquer jogador.
- A key já não se faz para um UID: fica presa à primeira conta que a usar. Há keys especiais, que só gastam tempo com os bots ligados.
- **Bots** saiu do menu inicial (fica no botão do robô, durante o jogo) e o UID aparece no botão Menu.
- Testar: `npm test`; com o `jpl-server` ligado, iniciar bots na Sala Geral.

## Bots com key e UID de cada conta
- Cada conta tem um UID de 9 algarismos (botão Menu, Perfil → Estatísticas, Bots → Gerir e painel de administrador).
- **Botão do robô, durante o jogo**: iniciar/parar, modo e nome; em **Gerir**, adicionar key e ver o tempo restante.
- Os bots só funcionam com uma key válida para o UID da conta, administrador incluído. Quando expira ou é revogada, param.
- As keys são criadas no `jpl-server`; o endereço dele vai em `LICENCAS_URL`. Substitui a autorização `POST /api/admin/bots`, que deixou de existir.
- Testar: `npm test`.

## Camada de rede do cliente
- `public/js/rede.js` dividido em regiões, transporte e sessão (`public/js/rede/`). O protocolo, o servidor e a app iOS não mudam.
- Se o servidor não responder, o jogo passa sozinho a outra região de `REGIOES`, a não ser que tenhas escolhido uma, estejas num grupo ou tenhas um convite. Com uma só região nada muda.
- Limites de tempo na ligação, no olá e nos pedidos; a espera entre tentativas já não volta a 1 s quando o servidor aceita e fecha logo.
- Testar: `npm test` (inclui `testes/cliente-rede.test.js`).

## Bots de administrador ligam-se sozinhos; autorizar amigos sem os tornar administradores
- A preferência (ligado/desligado e o modo) fica guardada na conta. Sempre que a pessoa entra numa sala (qualquer uma, incluindo ao mudar de sala com um grupo), os bots aparecem sozinhos no mesmo estado em que ficaram — não é preciso carregar outra vez no botão.
- O administrador pode autorizar outra conta a comandar os seus próprios bots (`POST /api/admin/bots { username, permitido }`), sem lhe dar os outros poderes de administrador. Tirar a autorização desliga os bots dessa pessoa na hora.
- Também dá para ligar/desligar por fora do jogo com `GET`/`POST /api/servos` (autenticado com o login normal) — ver `ferramentas/servos.js`.
- Não se ligam sozinhos na sala de testes de carga (`CARGA`), para não falsear as medidas.
- Testar: `npm test` (inclui os casos em `testes/contas.test.js`).

## Menu principal mais simples
- Ecrã principal só com **Menu**, moedas, Jogar, Relâmpago e Loja.
- O **Menu** junta Amigos, Perfil, Opções e Administrador. **Salas** e **Grupo** passaram para separadores dentro de Amigos.
- O presente diário está dentro das moedas, com uma cor para cada dia da semana: um toque e recebes. Deixou de abrir uma janela sozinho.
- A app iOS não precisa de atualização.
- Testar: `npm test`; abrir o jogo na horizontal, tocar no presente e no botão Menu.

## Entrar com Google
- Botão **Entrar com Google** (site, PWA e app iOS 1.2), visível quando há um ID de cliente configurado. Conta com o mesmo email: entra nela; senão cria uma nova com 300 moedas.
- Testar: `npm test` (inclui `testes/google.test.js`, com uma Google de mentira).

## No endereço do jogo antigo
- Publicada em https://agar-privado.onrender.com com as contas que já existiam (moedas, skins, poderes, amigos, administrador). As sessões abertas continuam válidas.
- A app iOS passa a abrir este endereço (versão 1.1).
- Repor a versão antiga: voltar ao commit `d96a67a` (a base de dados continua compatível).
- Testar: `npm test` (inclui `testes/migracao.test.js`).

## App iOS
- `ios/`: app que abre o jogo em ecrã inteiro; o `.ipa` é compilado num Mac do GitHub.
- Testar: instalar o `fish-io.ipa` no iPhone com o Sideloadly.

## Publicação
- Online em https://fish-io-2.onrender.com (Render) com base de dados própria no Neon.
- Sem `SESSION_SECRET`, o servidor cria o segredo uma vez e guarda-o na base de dados: reiniciar já não termina as sessões.
- Testar: `npm test` (inclui `testes/sessao.test.js`).

## Etapa 9: carga e verificação
- Painel de administrador: separador **Servidor** (tempo por passo, processador, memória, ligações, salas) e **teste de carga** com uma sala à parte de até 500 bots, que se desliga sozinha ao fim de 5 minutos.
- `npm run carga`: mete jogadores a fingir pelo protocolo real e mede estados por segundo, tráfego e ping.
- Relâmpago: já não se nasce colado a um ouriço (como se começa com 130, rebentava-se quase logo).
- Testar: `npm test` (inclui `testes/carga.test.js`); com o servidor a correr, `npm run carga -- --clientes 10 --segundos 20`.

## Etapa 8: perfil e progressão
- Janela **Perfil** (botão da taça): três **missões** por dia com prémio em moedas, **Top 10** das melhores vidas na Sala Geral e as tuas estatísticas. Só contam as vidas na Sala Geral; o prémio é pago uma única vez, confirmado no servidor.
- Loja: separador **Inventário** (as tuas skins e poderes).
- Fim de vida: mostra também o melhor lugar e tem **Rever**, que volta a passar os últimos 15 s (fica só na memória do aparelho).
- Opções: **Região** (só há Europa; para juntar outra, `REGIOES="Nome|wss://endereço;..."` num servidor com o mesmo `SESSION_SECRET` e a mesma base de dados).
- Base de dados: colunas novas `missions` e `best_geral`, criadas sozinhas no arranque.
- Testar: `npm test` (inclui `testes/gravacao.test.js`); jogar uma vida na Sala Geral com conta, abrir o Perfil e tocar em Rever.

## Etapa 7: modos e grupos
- Modo **Relâmpago**: rondas de 3 minutos (começas com 130 de massa, há o triplo do plâncton); no fim há resultados, 10 s de pausa e nova ronda. Sala pública permanente "Rápida" (botão no menu) e opção ao criar sala. A Sala Geral continua a ser o Clássico e é a única que dá moedas.
- **Grupos**: código de 6 letras e números, líder, lista em direto e convite `/?grupo=CODIGO`. Quem perde a ligação guarda o lugar 60 s. O líder leva todos para a mesma sala, mesmo a meio de um jogo.
- O menu de pausa já não se sobrepõe ao painel da sala nem ao minimapa.
- Testar: `npm test` (inclui `testes/grupos.test.js`); criar um grupo num aparelho e abrir o convite noutro.

## Etapa 6: anti-trapaça
- Ritmo máximo por tipo de mensagem, mensagens até 4 KB, ligações e salas vazias limitadas por endereço.
- Endereço real no Render (`CF-Connecting-IP`); antes os limites do registo e do login podiam ser partilhados por toda a gente.
- Compras e poderes usados passam por uma fila por conta: já não se perdem nem se duplicam quando acontecem ao mesmo tempo, e um poder não se gasta duas vezes em dois separadores.
- Nível dos bots e poderes só aceitam valores da lista.
- Testar: `npm test` (inclui `testes/antitrapaca.test.js`).

## Etapa 5: API de mods e vantagens controladas pelo anfitrião
- `window.Game` (`on`, `off`, `send`, `state` só de leitura) e `window.__GAME__`; `?mod=nome` carrega `public/mods/nome.js`. Ver `MODS.md`.
- O anfitrião de uma sala pode ligar **macros** (D = 2×, F = 4×, E = ejeção rápida; botões no telemóvel) e **zoom livre** (roda ou dois dedos). O servidor confirma e limita o ritmo; a Sala Geral nunca as tem.
- Testar: `npm test`; criar uma sala com as duas caixas marcadas e abrir `/?mod=exemplo`.

## Etapa 4: cliente em módulos com interpolação
- `public/game.js` e `sound.js` passam a módulos em `public/js/` (rede, mensagens, mundo, entrada, câmara, desenho, HUD e janelas).
- O mundo é desenhado entre dois estados do servidor (cerca de 80 ms atrás), com folga que se adapta à rede.
- A direção é enviada relativa às tuas células, por isso o atraso de desenho não a desvia.
- Testar: `npm test` (inclui `testes/interpolacao.test.js`) e `npm start`; com `?debug=1` vês o ritmo dos estados.

## Etapa 3: protocolo binário próprio
- `proto/jogo.proto` com tamanho à frente de cada mensagem e versão no primeiro contacto; acabou o JSON no WebSocket. Documentado em `PROTOCOLO.md`.
- `?debug=1` mostra cada mensagem descodificada na consola.
- Testar: `npm test`.

## Etapa 2: módulos do servidor
- Servidor separado em `contas/`, `salas/`, `jogo/`, `transporte/` e `gateway/` (módulos ES, Node 22). Arranque: `npm start`.
- Sessões passam a ser JWT (HS256). O papel (`jogador`/`admin`) fica na base de dados e é confirmado no servidor; os administradores vêm de `ADMIN_EMAILS` (deixou de haver email no código).
- Corrigido um erro da etapa 1: o servidor passava o relógio real ao motor em dividir, ejetar, poderes e reaparecer (as células nunca voltavam a unir-se). Passa a haver teste.
- Testes em `testes/`, com `node --test`.
- Testar: `npm test` e `npm start`, entrar na Sala Geral.

## Etapa 1: simulação
- Passo fixo de 40 ms com relógio de jogo próprio; o envio tem ritmo à parte (`ENVIO_HZ`).
- Gerador com semente: a mesma semente e as mesmas entradas dão a mesma partida.
- Testar: `npm test`; nesse ponto os testes do motor estavam num só ficheiro na raiz.

## Etapa 0: projeto novo
- Cópia do fish.io para um projeto à parte (o jogo original não muda).
- Inclui as correções de endereço mal formado e de memória sem limite numa ligação.
- Testar: `npm install`, `npm test`, `npm start`.
