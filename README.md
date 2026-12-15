# fish.io

Jogo multiplayer privado do fundo do mar: tu és uma criatura marinha que cresce ao comer (girino → peixinho → caranguejo → peixe → lula → tartaruga → raia → tubarão → orca → baleia). Node.js >= 18. Contas com email e senha, amigos com presença online, skins e loja (saldos de dinheiro infinito por agora).

## Executar localmente
    npm install
    npm start            # http://localhost:3000  (sem DATABASE_URL guarda as contas em data.json)
    npm test

## Variáveis de ambiente
- `DATABASE_URL`: ligação PostgreSQL (ex.: Neon). Sem ela, as contas ficam num ficheiro local que o Render gratuito apaga.
- `SESSION_SECRET`: texto aleatório longo que assina as sessões. Sem ele, todos têm de entrar de novo sempre que o servidor reinicia.
- `PORT`, `DEFAULT_BOTS` (bots da Sala Geral, defeito 10).

## Render
Build Command: `npm install` · Start Command: `node server.js` · Health Check: `/health`

## Jogar
- Menu inicial: **Jogar** (Sala Geral) e **Extra** (entrar com código de 4 dígitos, lista de salas públicas, criar sala pública ou privada). Link de convite: `/?sala=CODIGO`. Salas sem jogadores há 30 min são apagadas (`ROOM_IDLE_MS` em `server.js`).
- Rato: mover · Espaço: dividir · W: ejetar massa · Esc: menu.


## Tema e bónus
- Cada célula é desenhada conforme a sua massa; ao dividir, cada parte passa a ser a criatura do seu tamanho (uma baleia divide-se em tartarugas, etc.).
- Os vírus são ouriços-do-mar; a massa ejetada (W) são bolhas de comida; as bolinhas são plâncton.
- **Concha de bónus:** aparece num sítio aleatório do mapa 20 s depois de alguém entrar e depois de 60 em 60 s (só há uma de cada vez; uma seta mostra onde está). Quem a apanha recebe um cardume de 100 peixes que entra pelos quatro lados do ecrã e nada até ele (+6 de massa cada, desaparecem ao fim de 40 s). Configuração em `CFG` no `engine.js` (`SHELL_*`, `SHOAL_*`).
- Skins = estilos de cor e padrão das criaturas (16 no catálogo).
- Mede lag: abre o jogo com `?debug=1`.
