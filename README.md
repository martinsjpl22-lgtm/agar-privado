# Agar Privado

Servidor multiplayer privado inspirado no Agar.io. Node.js >= 18, **zero dependências** (HTTP + WebSocket próprios).

## Executar
    npm start            # abre http://localhost:3000  (PORT=8080 npm start para mudar a porta)
    npm test             # testes do motor + rede

## Jogar com amigos
- **Sala Geral**: quem abrir o endereço público entra na mesma arena.
- **Sala privada**: "Criar sala privada" gera um código de 5 letras; "Copiar convite" dá o link `https://O-TEU-SITE/?sala=CODIGO`. O criador é o host: define os bots (0-50) e reinicia a partida.
- Controlos: rato (mover), Espaço (dividir), W (ejetar, pode segurar), Esc (menu).

## Alojamento (Node + WebSockets)
- **Render**: Git -> New Web Service (usa o render.yaml; start: `node server.js`).
- **Railway/Fly/Heroku**: deteta `npm start`; a porta vem de `PORT`.
- **VPS**: `PORT=80 node server.js` (ou pm2). Para HTTPS, proxy Nginx/Caddy com Upgrade em `/ws`.

Variáveis: `PORT`, `DEFAULT_BOTS` (bots da Sala Geral, defeito 10).
