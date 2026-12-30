# Arquitetura do fish.io

Servidor autoritativo em Node 22 (sem dependências além de `pg`) e cliente em módulos ES, sem passo de compilação. Os três serviços (contas, salas, jogo) correm no mesmo processo mas são módulos separados.

```
                    Browser (public/js)
   entrada.js ──► rede.js ◄──► mensagens.js ──► estado.js / mundo.js ──► desenho/, hud.js, ui/
        │            │ WebSocket binário (proto/jogo.proto)        │
        │            │                          interpolacao.js ◄──┘
        └── api.js ──┼── HTTP + JWT
═════════════════════╪════════════════════════════════════════════════
                     ▼            servidor/  (app.js liga as peças)
   transporte/websocket.js ──► gateway/sessao.js (uma por ligação)
   estatico.js                    │            │              │
   contas/ (HTTP + JWT) ◄─────────┘            ▼              ▼
     api · jwt · senhas · papeis        salas/matchmaking   jogo/no.js (nó de jogo)
     db (Postgres ou ficheiro)          salas/presenca        ├─ ciclo.js  passo fixo 25 Hz
     catalogo · diaria · missoes        salas/grupos · carga  └─ sala.js (+ modos, bots, poderes, vista)
                                        salas/frotas ◄── jpl-server (bots das contas, por WebSocket)
```

## Quem decide o quê
O cliente envia **só entradas e pedidos** (direção, dividir, ejetar, usar poder, entrar...). Massa, colisões, vírus, comida, moedas, inventário e permissões são decididos no servidor.

## Simulação e envio
- `jogo/ciclo.js`: passo fixo de 40 ms. O temporizador corre a cada 8 ms e acumula; se atrasar muito, faz no máximo 5 passos e descarta o resto.
- Cada sala tem o **seu relógio** (`room.agora`) e o seu gerador com semente (`jogo/rng.js`): mesma semente e mesmas entradas = mesma partida.
- O envio de estado (`ENVIO_HZ`, 5 a 25) é independente da simulação. Cada jogador recebe só a sua área de interesse (`jogo/vista.js`).
- Salas sem jogadores ficam em pausa; ao fim de 30 min são apagadas (a Geral e a Rápida nunca).
- `jogo/modos.js`: regras por modo (duração, massa inicial, comida, pausa entre rondas). As rondas contam no relógio da sala.

## Cliente
| Módulo | Papel |
|---|---|
| `main.js` | Arranque e ciclo de imagens |
| `rede.js` | Fachada da rede: junta `rede/` ao browser, `?debug=1` |
| `rede/endpoints.js` | Regiões: lista, escolha guardada, alternativa |
| `rede/websocket-client.js` | Transporte: um único WebSocket binário, com timeout |
| `rede/sessao.js` | Handshake, novas tentativas, mudança de região, envio |
| `mensagens.js` | Uma função por mensagem do servidor |
| `estado.js`, `mundo.js` | Estado da sessão; entidades e efeitos |
| `interpolacao.js` | Relógio e fila de estados (testado em Node) |
| `entrada.js` | Rato, toque e teclado → pedidos (não desenha) |
| `camara.js`, `desenho/` | Zoom dinâmico, cena, minimapa, criaturas |
| `hud.js`, `ui/` | HUD, menus e janelas |
| `traducao.js` | Inglês: um observador troca os textos portugueses que entram na página |
| `bus.js`, `api-mods.js` | Eventos entre módulos e API pública dos mods (`MODS.md`) |
| `gravacao.js`, `ui/rever.js` | Guarda os últimos 15 s de estados e volta a desenhá-los (replay, só na memória do aparelho) |

**Interpolação:** o mundo é desenhado cerca de 80 ms atrás do servidor, entre dois estados. Se o seguinte se atrasar, extrapola até 100 ms e aumenta a folga (até 200 ms), voltando ao normal quando a rede estabiliza.

## Rede do cliente
`rede/` não toca no browser (recebe `fetch`, `WebSocket` e armazenamento de fora) e é testada em Node (`testes/cliente-rede.test.js`).

| Operação | Onde | O que faz |
|---|---|---|
| `loadEndpoints` | `Endpoints` | `GET /api/regioes` (8 s no máximo). Sem resposta válida devolve só este servidor, e a chamada seguinte volta a pedir. |
| `setEndPoint` | `Endpoints` | Guarda a escolha do jogador. Só aceita regiões anunciadas pelo servidor. |
| `maybeSetAlternativeConnectionHost` | `SessaoDeRede` | À 3.ª falha seguida passa à região seguinte da lista. |
| `connectToHost(host, port, { seguro, base })` | `WebSocketClient` | Abre `ws(s)://host:port/base/ws`. Promessa; o erro é um `ErroDeRede` com `codigo`: `endereco`, `ocupado`, `timeout`, `recusada` ou `cancelada`. |
| `acquireSocket` / `releaseSocket` | `WebSocketClient` | Criam e largam o único socket. Um segundo é recusado enquanto houver um. |
| `receiveOnSocket` | `WebSocketClient` | Descodifica cada trama e entrega as mensagens a `mensagens.js`. |
| `sendVector(dx, dy)` | `SessaoDeRede` | Mensagem `entrada`, arredondada e limitada a ±100 000. |

`WebSocketClient` faz o papel de um `TCPSocketClient`, mas **não é um socket TCP cru**: o servidor só fala WebSocket.

**Região alternativa:** só com a escolha automática. Quem escolheu uma região nas Opções (mesmo a deste servidor), está num grupo ou tem convite para um grupo ou sala com código não muda. Cada região é tentada uma vez; esgotadas, o jogo insiste na inicial. A mudança dura até recarregar a página e não fica guardada. Uma alternativa com outra versão ou outro `SESSION_SECRET` é posta de parte.

**App iOS:** a rede fica no JavaScript do `WKWebView`. Um cliente nativo obrigaria a passar 25 estados por segundo para a página que os desenha, a repetir o protocolo em Objective-C e a coordenar duas ligações, sem ganho. A app não muda: recebe esta camada com a página.

## Progressão e regiões
No fim de cada vida na Sala Geral o servidor soma-a às estatísticas e às missões do dia (`contas/missoes.js`), através da fila da conta, para não pagar nem perder nada quando há pedidos ao mesmo tempo. As contas vivem num só servidor; uma região extra é só um nó de jogo para onde o WebSocket liga (`REGIOES`), com o mesmo segredo e a mesma base de dados.

## Medidas e carga
`salas/carga.js` cria a sala `CARGA` (só bots, simula mesmo vazia, só entra um administrador) e junta as medidas do nó: tempo de cada passo e envio, processador, memória, ligações. `ferramentas/carga.js` faz o outro lado: ligações reais que jogam pelo protocolo.

Medido numa máquina de 2 processadores (não no Render): 500 bots gastam 2,7 ms por passo a meio e 5,7 ms no percentil 99, de 40 ms disponíveis, com cerca de 9% de um processador; 150 jogadores a fingir recebem 25 estados/s e 3,3 KB/s cada.

## Contas e segredos
Senhas com scrypt; sessões JWT HS256 (`contas/jwt.js`); papel `jogador`/`admin` na base de dados, confirmado em cada pedido. `DATABASE_URL`, `SESSION_SECRET` e `ADMIN_EMAILS` vêm só das variáveis de ambiente.

## Correr e testar
```
npm install
npm start      # http://localhost:3000
npm test
```
