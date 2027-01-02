# Protocolo de rede do fish.io (versão 1)

Protocolo próprio, binário, definido em [`proto/jogo.proto`](proto/jogo.proto). O mesmo ficheiro é lido pelo servidor (`servidor/protocolo.js`) e pelo browser (`public/js/rede.js`, com as peças em `public/js/rede/`), com o codificador de `partilhado/pb.js` (subconjunto de Protocol Buffers proto3, sem dependências). O teste `testes/protocolo.test.js` compara-o com a biblioteca oficial `protobufjs`.

## Transporte e tramas
- WebSocket em `/ws`, só tramas **binárias**. Uma trama leva uma ou mais mensagens, cada uma precedida do seu **tamanho em varint**.
- Cliente → servidor: `DoCliente`. Servidor → cliente: `DoServidor`. Ambos são um `oneof msg`: o nome do campo é o tipo da mensagem.
- O transporte está isolado em `servidor/transporte/websocket.js` (interface `enviar`, `fechar`, `terminar`, `aoMensagem`, `aoFechar`, `ip`). Para UDP/WebRTC basta outro módulo com a mesma forma; os estados (`instantaneo`) são enviados como **descartáveis**.

## Ligação (handshake)
1. O cliente abre a ligação e envia **primeiro** `ola { versao, token }`.
2. Versão diferente: o servidor responde `erro { codigo: "versao" }` e fecha. O cliente recarrega a página uma vez.
3. Versão igual: `bemVindo { versao, tickHz, envioHz }`; com `token` válido segue `sessao { ok: true }`.
4. O cliente espera até 15 s pela abertura e 10 s pelo `bemVindo`. Se falhar ou cair, tenta de novo ao fim de 1 s, 2 s, 3 s... até 8 s; a espera só volta ao início com 5 s de ligação estável.
5. À 3.ª falha seguida pode passar a outra região de `/api/regioes` (ver `ARQUITETURA.md`). Se a versão continuar errada depois de recarregar, avisa e deixa de insistir.
- O cliente ignora tramas de texto ou mal formadas; à 5.ª seguida larga a ligação e tenta de novo.
- **Bots de uma conta:** o `jpl-server` liga-se com o cabeçalho `x-bilhete`, dado pelo jogo a cada arranque (403 se já não vale). O bilhete dispensa o limite de ligações por endereço. Depois do `ola` o servidor põe o convidado na sala do dono; ele só pode enviar `entrada`, `dividir`, `ejetar`, `reaparecer`, `sair` (volta logo como outro) e `ping`. `erro { codigo: "bots" }` = parar.
- Qualquer outra mensagem antes do `ola`, texto, ou bytes mal formados: a ligação é fechada.

**Regra de versões:** acrescentar campos ou mensagens é compatível (campos desconhecidos são ignorados). Mudar o significado, o tipo ou o número de um campo obriga a subir `VERSAO` em `partilhado/protocolo.js`.

## Limites (anti-trapaça)
| Limite | Valor |
|---|---|
| Mensagem do cliente | 4 096 bytes |
| Mensagens por segundo e por ligação | 150 (acima disto a ligação é cortada) |
| Fila por ler antes de cortar a ligação | 1 MB |
| Fila a partir da qual se saltam estados | 256 KB |
| Ligações ao mesmo tempo | 16 por endereço (`MAX_LIGACOES_IP`), 500 no total |
| Salas vazias por endereço | 3 (a criação seguinte apaga a mais antiga) |
| Grupos | 200 ao mesmo tempo, 100 lugares cada (pessoas e bots delas) |

Ritmo por tipo (`servidor/gateway/limites.js`), em fichas por segundo e rajada: `entrada` 40/60, `dividir` 25/12, `ejetar` 30/25, `ecra` 10/20, `usarPoder` 5/8, `entrar` 2/4, `ping` 5/10, os restantes juntos 10/20. O excesso é **ignorado**; quem acumula mais de 200 mensagens ignoradas (perdoam-se 20 por segundo) é desligado.

O que o servidor nunca aceita do cliente: posição, velocidade, massa ou tempos de recarga. A área enviada a cada jogador depende só da proporção do ecrã e da massa (um ecrã "maior" não vê mais mundo).

## Vantagens e ritmo das ações
`macros` e `zoomLivre` são de cada conta com Mod, em qualquer sala: liga-as em `POST /api/servos` e é o servidor que as aplica. Os outros jogadores não as têm. `dividir` e `ejetar` têm um balde de fichas por jogador (uma ficha a cada X ms, até uma rajada): pedidos a mais são ignorados.

| Ação | Normal | Com macros |
|---|---|---|
| `dividir` | 130 ms, rajada 1,5 | 40 ms, rajada 4 |
| `ejetar` | 90 ms, rajada 1,5 | 40 ms, rajada 2,5 |

## Cliente → servidor
| Mensagem | Campos | Quando / o que o servidor faz |
|---|---|---|
| `ola` | `versao`, `token` | Primeira mensagem. `token` = JWT (vazio = convidado). |
| `autenticar` | `token` | Sessão iniciada depois de ligado. |
| `terminarSessao` | — | Passa a convidado; desliga os bots da conta. |
| `entrar` | `sala`, `nome`, `exata?` | `GERAL` (também se vier vazio) ou `RAPIDA` (Relâmpago): o servidor escolhe a sala desse tipo, a do teu grupo se lá houver algum membro, senão a mais cheia com lugar, senão uma nova (`GERAL2`…). Com `exata`, ou com outro código, entra nessa sala (amigos). Resposta: `entrou` ou `erro`. |
| `sair` | — | Sai da sala. |
| `entrada` | `dx`, `dy` (sint32, limitados a ±100 000) | Para onde o jogador aponta, **relativo ao centro das suas células**. ~25 por segundo. |
| `dividir` | — | O servidor confirma massa mínima, máximo de células e rede. |
| `ejetar` | — | Idem. |
| `ecra` | `largura`, `altura`, `zoom` | Tamanho do ecrã, para escolher o que enviar (limitado a 320–4096 × 240–4096). `zoom` em % (0 = 100) só conta em salas com zoom livre, e nunca mostra mais do que 2,5× a largura e a altura normais. |
| `usarPoder` | `poder` | Só com o poder no inventário da conta e fora de recarga. |
| `reaparecer` | `nome` | Volta a nascer depois de morrer. |
| `ver` | — | Só depois de morrer: os estados passam a seguir o maior da sala (`seguir` = id dele) até `reaparecer`. |
| `configurarSala` | `bots?`, `nivel` | Só o anfitrião, nunca na Sala Geral. |
| `reiniciar` | — | Só o anfitrião. |
| `servos` | `ligado?`, `modo` | Bots da conta (`feed`, `track`, `shooter`, `farm`). Só com Mod e key válida (a key também é precisa aos administradores). |
| `grupoCriar` | `nome` | Cria um grupo (e sai do anterior). Resposta: `grupo`. |
| `grupoEntrar` | `codigo`, `nome`, `chave` | Entra pelo código. Com a `chave` recebida antes, volta ao mesmo lugar depois de a ligação cair. |
| `grupoSair` | — | Sai do grupo. |
| `ping` | `n` | Resposta `pong { n }`. |

## Servidor → cliente
| Mensagem | Campos | Quando |
|---|---|---|
| `bemVindo` | `versao`, `tickHz`, `envioHz` | Resposta ao `ola`. |
| `erro` | `mensagem`, `codigo` | Pedido recusado. `codigo = "versao"` obriga a recarregar. |
| `entrou` | `id`, `sala`, `publica`, `nivel`, `largura`, `altura`, `anfitriao`, `bots`, `geral`, `jogadores[]`, `macros`, `zoomLivre`, `modo`, `restante` | Entrada na sala (também quando mudas de sala). `anfitriao = 0`: ninguém. `geral` = sala permanente, sem anfitrião. `restante` = segundos que faltam (0 no Clássico). |
| `jogador` | `id`, `nome`, `matiz`, `skin`, `nivel` | Jogador novo, ou mudou o nome, a skin ou o nível (0 = sem conta). |
| `jogadorSaiu` | `id` | |
| `estadoSala` | `anfitriao?`, `bots?`, `nivel`, `macros?`, `zoomLivre?` | Só vêm os campos que mudaram. `macros` e `zoomLivre` vão só ao próprio jogador. |
| `reinicio` | — | A partida recomeçou. |
| `morte` | `por`, `pico`, `segundos`, `comidos`, `moedas?` | Foste comido. `moedas` só na Sala Geral. |
| `sessao` | `ok` | Resultado da autenticação. |
| `evento` | `tipo` (`shellspawn`, `shell`, `net`), `id`, `nome`, `por` | Acontecimentos para todos na sala. |
| `poder` | `poder`, `recargaMs`, `semAlvo` | Poder usado (ou sem alvo ao alcance). |
| `inventario` | `itens[] { poder, quantidade }` | Depois de gastar um poder. |
| `moedas` | `moedas`, `ganhas` | Saldo da conta mudou. |
| `missoes` | `prontas` | Uma vida na Sala Geral mexeu nas missões: quantas têm o prémio por receber. |
| `estadoServos` | `ligado`, `modo`, `n` | Resposta a `servos`; também quando a key acaba e os bots param. |
| `grupo` | `codigo`, `eu`, `chave`, `membros[] { id, nome, ausente, sala, bots }` | A cada mudança no grupo. `sala` do membro = `GERAL`, `RAPIDA` ou vazio (no menu); `bots` = quantos tem a jogar. `codigo` vazio = já não estás em nenhum. A `chave` é só tua. |
| `fimPartida` | `lugares[]`, `posicao`, `jogadores`, `massa`, `pico`, `comidos`, `intervalo` | Acabou o tempo (Relâmpago). Ao fim de `intervalo` s vem `reinicio`. |
| `contaMudou` | — | Um administrador ligou ou desligou o Mod: pedir `/api/me`. |
| `amigosMudaram` | — | Algum amigo mudou de estado: pedir `/api/friends`. |
| `pong` | `n` | |
| `instantaneo` | ver abaixo | `envioHz` vezes por segundo. |

### `instantaneo`
Só o que está perto de cada jogador (área de interesse calculada pelo tamanho do ecrã e da criatura).

| Campo | Conteúdo |
|---|---|
| `tick`, `tempo` | Passo e relógio do jogo em ms (cada sala tem o seu). Base da interpolação. |
| `celulas[]` | `id`, `jogador`, `x`, `y`, `massa10` (massa × 10), `estados` (bits: 1 preso na rede, 2 escudo, 4 jato, 8 íman) |
| `virus[]` | `id`, `x`, `y`, `massa` |
| `bolhas[]` | massa ejetada: `id`, `x`, `y`, `matiz` |
| `plantonNovo[]`, `plantonFora[]` | **Diferenças**: plâncton que passou a ver-se (`id`, `x`, `y`, `cor`) e ids que desapareceram. O servidor só os dá por conhecidos se a trama seguiu. |
| `redes[]`, `concha?` | Poderes no mapa (`x`, `y`). |
| `cardume[]` | Peixes da concha que vêm para este jogador (`id`, `x`, `y`). |
| `classificacao?` | Uma vez por segundo: `lugares[] { id, nome, massa }` (10 primeiros), `jogadores`, `posicao`. |
| `restante?` | Só nos modos por tempo: segundos que faltam. |
| `dono?` | Só para os bots de uma conta: `id`, `modo`, `vivo`, `x`, `y`, `massa` do dono. Recebem 1 em cada 8 estados, só com o que o modo usa e com o plâncton mais próximo (sem diferenças). |

As posições são inteiros sem sinal (unidades do mundo, 0 a 10 600).

## HTTP (contas)
Fora deste protocolo: `/api/...` com JSON e `Authorization: Bearer <JWT>` (registo, login, perfil, loja, amigos, recompensa diária, administração). Ver `servidor/contas/api.js`.

| Pedido | Sessão | Resposta |
|---|---|---|
| `GET /api/regioes` | não | `regioes[] { nome, url }`; `url` vazio = este servidor. |
| `GET /api/classificacao` | não | `lugares[] { nome, melhor, skin }`: 10 melhores vidas na Sala Geral (guardado 15 s). |
| `GET /api/me` | sim | `user`, com `missoes { lista[] { id, texto, meta, feito, premio, tempo, recebida }, prontas, espera }`. |
| `GET /api/perfil` | sim | `perfil`: estatísticas, número de skins e de amigos, data de criação, missões. |
| `POST /api/privacidade { mostrarOnline }` | sim | `user`. Com `false`, os amigos veem a conta sempre offline. |
| `POST /api/conta/eliminar { username, password? }` | sim | Apaga a conta para sempre. Pede o nome e, se a conta tiver uma, a senha. |
| `POST /api/missoes/receber { id }` | sim | `user`, `premio`. 409 se não está feita, já foi recebida ou não é de hoje. |

Só para administradores (o papel é confirmado em cada pedido; os outros levam 403):

| Pedido | Resposta |
|---|---|
| `GET /api/admin/users` | `users[] { username, uid }`: todas as contas. |
| `POST /api/admin/mod { username, ativo }` | Liga ou desliga o Mod (o menu dos bots) de uma conta. Os administradores têm-no de origem e também o podem desligar. `player`, `mod`. |
| `POST /api/admin/lookup { username }` | `player { username, coins }`. |
| `POST /api/admin/stats { username }` | `player`, `stats`. |
| `POST /api/admin/coins { username, amount }` | Dá ou tira moedas. `player`. |
| `GET /api/admin/servidor` | Medidas: `passoP50`, `passoP99`, `passoMax`, `envioP50`, `envioP99` (ms, último minuto), `orcamentoMs`, `cpu`, `memoriaMB`, `ligacoes`, `salas[]`, `nivelBots`, `antiBatota`, `carga`. |
| `POST /api/admin/nivel { nivel }` | Nível dos NPC (`facil`, `normal`, `dificil`) de todas as salas abertas, guardado para os próximos arranques. Devolve as medidas. |
| `POST /api/admin/carga { bots, nivel? }` | Teste de carga: 1 a 500 bots na sala `CARGA` durante 5 min; 0 desliga. |

Bots da conta (administradores e contas com Mod; os outros levam 403; ver `servidor/contas/licencas.js`):

| Pedido | Resposta |
|---|---|
| `GET /api/servos` | `ligado`, `modo`, `nome`, `macros`, `zoomLivre`, `uid`, `key { ativa, estado, especial, fim, restante }`. `especial`: só gasta tempo com os bots ligados. `restante` em segundos, `null` sem limite. `estado`: `nenhuma`, `active`, `expired`, `revoked`, `invalid` ou `indisponivel`. |
| `POST /api/servos { ligado?, modo?, nome?, macros?, zoomLivre? }` | Para `macros` e `zoomLivre` basta o Mod. Liga, desliga ou muda os bots. Aplica-se já, se estiver num grupo e numa sala; no menu fica guardado para a próxima. 403 sem key válida ou a jogar sem grupo (parar pode-se sempre); 503 se o `jpl-server` não responde. Ver `ferramentas/servos.js`. |
| `POST /api/servos/key { key }` | Confirma a key no servidor de licenças e guarda-a na conta. 400 com o motivo se não serve, 503 se o servidor não responde. |

## Ver as mensagens
Abre o jogo com `?debug=1`: cada mensagem sai descodificada na consola (`↑` enviada, `↓` recebida) e aparece uma caixa com o ritmo dos estados e das imagens.
