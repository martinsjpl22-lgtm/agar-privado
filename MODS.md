# Mods (para treinar)

O cliente expõe `window.Game` e `window.__GAME__`. Um mod só vê o que o teu browser já recebe e só pode pedir o que o jogo pede: **o servidor decide e valida tudo**.

## Carregar um mod
- Põe o ficheiro em `public/mods/nome.js` e abre `/?mod=nome` (só letras minúsculas, números e `-`).
- Ou cola o código na consola do browser.
- Exemplo pronto: `/?mod=exemplo` (painel com dados e um anel à volta das tuas células).

## `Game.on(evento, fn)`
Devolve uma função que cancela a subscrição (também há `Game.off(evento, fn)`). Um erro dentro de `fn` é escrito na consola e não pára o jogo. Os dados chegam como cópias só de leitura.

| Evento | Quando | Dados |
|---|---|---|
| `snapshot` | Cada estado aplicado (25/s) | A mensagem `instantaneo` (ver `PROTOCOLO.md`) |
| `death` | Foste comido | `{ por, pico, segundos, comidos, moedas? }` |
| `roomChange` | Entraste numa sala ou saíste | `{ codigo, geral, publica, modo }` ou `null` |
| `flags` | Ligaste ou desligaste macros ou zoom livre | `{ macros, zoomLivre }` |
| `message` | Qualquer mensagem do servidor | `{ tipo, dados }` |
| `frame` | Depois de cada imagem | `{ ctx, paraEcra(x, y), escala, agora, dt }`: desenha por cima, em píxeis CSS |

## `Game.send({ tipo: campos })`
Envia uma mensagem de `DoCliente`, com os mesmos nomes do protocolo (em camelCase):

    Game.send({ dividir: {} });
    Game.send({ entrada: { dx: 500, dy: 0 } });   // para a direita do centro das tuas células
    Game.send({ ping: { n: 1 } });

Devolve `false` se não houver ligação. O próprio cliente envia `entrada` de 40 em 40 ms, por isso um mod que queira conduzir tem de repetir os seus envios.

## `Game.state` (só leitura, cópia nova a cada acesso)
`ligado`, `sala` (`codigo`, `geral`, `publica`, `anfitriao`, `souAnfitriao`, `modo` (`classico`/`relampago`), `restante` (segundos, `null` no Clássico), `largura`, `altura`, `flags`; `null` fora de uma sala), `eu` (`id`, `vivo`, `massa`, `x`, `y`, `celulas`, `posicao`), `celulas`, `virus`, `bolhas`, `planton`, `jogadores`, `classificacao`, `camara` (`x`, `y`, `escala`, `zoom`, `largura`, `altura`).

Cada acesso faz uma cópia: dentro de `frame`, lê uma vez para uma variável e usa-a.

## `window.__GAME__`
`versao`, `protocolo`, `depurar` (há `?debug=1`), `flags` (vantagens da sala atual) e `ajustes.interpolacaoMs` (atraso de desenho em ms, `null` = automático; só muda o teu ecrã).

## Vantagens das contas com Mod
Na janela Bots, uma conta com Mod pode ligar para si, em qualquer sala:
- **Macros**: `D` divide 2×, `F` divide 4×, `E` ejeta depressa (no telemóvel: botões 2× e 4×, e o botão de ejetar fica rápido). O servidor limita o ritmo de dividir e ejetar; sem macros o limite é o normal.
- **Zoom livre**: roda do rato ou dois dedos. Sem a permissão, o servidor não envia mais mundo, seja o que for que o cliente peça.
