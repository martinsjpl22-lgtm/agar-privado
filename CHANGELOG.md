# Registo de alterações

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

## Etapa 1: simulação
- Passo fixo de 40 ms com relógio de jogo próprio; o envio tem ritmo à parte (`ENVIO_HZ`).
- Gerador com semente: a mesma semente e as mesmas entradas dão a mesma partida.

## Etapa 0: projeto novo
- Cópia do fish.io para um projeto à parte (o jogo original não muda).
- Inclui as correções de endereço mal formado e de memória sem limite numa ligação.
