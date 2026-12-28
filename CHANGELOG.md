# Registo de alterações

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
