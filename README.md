# Agar Privado

Servidor multiplayer privado inspirado no Agar.io. Node.js >= 18. Contas com email e senha, amigos com presença online, skins e loja (saldos de dinheiro e ADN infinitos por agora).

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
- Sala Geral pública ou sala privada com código e link de convite (`/?sala=CODIGO`).
- Rato: mover · Espaço: dividir · W: ejetar massa · Esc: menu.
