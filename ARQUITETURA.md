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
     catalogo · diaria · missoes        salas/grupos · carga  └─ sala.js (+ modos, bots, servos, poderes, vista)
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
| `rede.js` | Protocolo, ligação, novas tentativas, `?debug=1` |
| `mensagens.js` | Uma função por mensagem do servidor |
| `estado.js`, `mundo.js` | Estado da sessão; entidades e efeitos |
| `interpolacao.js` | Relógio e fila de estados (testado em Node) |
| `entrada.js` | Rato, toque e teclado → pedidos (não desenha) |
| `camara.js`, `desenho/` | Zoom dinâmico, cena, minimapa, criaturas |
| `hud.js`, `ui/` | HUD, menus e janelas |
| `bus.js`, `api-mods.js` | Eventos entre módulos e API pública dos mods (`MODS.md`) |
| `gravacao.js`, `ui/rever.js` | Guarda os últimos 15 s de estados e volta a desenhá-los (replay, só na memória do aparelho) |

**Interpolação:** o mundo é desenhado cerca de 80 ms atrás do servidor, entre dois estados. Se o seguinte se atrasar, extrapola até 100 ms e aumenta a folga (até 200 ms), voltando ao normal quando a rede estabiliza.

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
