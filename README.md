# fish.io

Jogo multiplayer privado do fundo do mar. Node.js >= 22; única dependência: `pg`.

## Executar localmente
    npm install
    npm start            # http://localhost:3000  (sem DATABASE_URL guarda as contas em data.json)
    npm test

## Teste de carga
- No jogo, com uma conta de administrador: painel (coroa) → **Servidor** → número de bots → **Ligar**.
- Com jogadores a fingir: `MAX_LIGACOES_IP=500 npm start` e, noutro terminal, `npm run carga -- --clientes 100 --segundos 30` (`--sala GERAL`, `--por-sala 10`, `--url wss://...`). Usa só contra um servidor teu.

## Variáveis de ambiente
- `DATABASE_URL`: ligação PostgreSQL (ex.: Neon). Sem ela, as contas ficam num ficheiro local que o Render gratuito apaga.
- `SESSION_SECRET` (opcional): texto aleatório longo que assina os JWT. Sem ele, o servidor cria um no primeiro arranque e guarda-o na base de dados.
- `ADMIN_EMAILS`: emails (separados por vírgulas) que passam a administrador, além do dono (reconhecido pelo hash em `contas/papeis.js`). Regista primeiro a conta e só depois define a variável, para ninguém a registar antes de ti.
- `GOOGLE_CLIENT_ID` (ou a constante em `servidor/config.js`): ID de cliente "Aplicação Web" da Google, que é público. Com ele aparece o botão **Entrar com Google**; sem ele não. Na Google, o URI de redirecionamento autorizado é `https://<endereço do jogo>/api/google/retorno`. Não usa *client secret*.
- `PORT`, `DEFAULT_BOTS` (bots da Sala Geral, defeito 23), `ENVIO_HZ` (envios de estado por segundo, de 5 a 25).
- `LICENCAS_URL`: endereço https do servidor das keys dos bots (`jpl-server`), sem o caminho. Sem ele ninguém pode usar bots.
- `REGIOES`: lista de regiões para as Opções, `Nome|wss://endereço;...` (endereço vazio = este servidor). Todas têm de partilhar `SESSION_SECRET` e base de dados. Sem ela, só Europa.
- `MAX_LIGACOES_IP` (defeito 16). Atrás de outro proxy que escreva `CF-Connecting-IP`, `TRUST_PROXY=1`; no Render é automático.

## App iOS (.ipa)
`ios/` é uma app mínima (Objective-C) que abre o jogo em ecrã inteiro e na horizontal. Cada alteração em `ios/` é compilada num Mac do GitHub (`.github/workflows/ipa.yml`) e o `fish-io.ipa` fica no ramo `ipa`. Num Mac com Xcode: `bash ios/construir.sh`.

Para instalar no iPhone: Sideloadly (assina com o teu Apple ID; com conta gratuita dura 7 dias) e ligar o Modo de Programador no iPhone. Para inspecionar o jogo a partir do Mac: ativar o Inspetor Web do Safari no iPhone e usar o menu de programador do Safari no Mac.

## Render
Build Command: `npm install` · Start Command: `node server.js` · Health Check: `/health`

## Jogar
- Menu inicial: **Jogar** (Sala Geral), **Relâmpago** e **Grupo** (criar, ou entrar com o código de 6 letras; convite: `/?grupo=CODIGO`). O líder leva o grupo para uma sala só dele ou para a Geral. Salas sem jogadores há 30 min são apagadas (`SALA_INATIVA_MS` em `servidor/salas/matchmaking.js`).
- **Relâmpago**: rondas de 3 minutos com resultados no fim (botão no menu, ou ao começar com o grupo). Não dá moedas.
- **Grupo** (botão dos três pontos): código de convite ou `/?grupo=CODIGO`; o líder começa a partida para todos.
- **Perfil** (botão da taça): missões diárias, Top 10 da Sala Geral e estatísticas. No fim de uma vida, **Rever** passa os últimos 15 s.
- Rato: mover · Espaço: dividir · W: ejetar massa · Esc: menu.
- Contas com **Mod** (Administrador → Gerir users): na janela Bots, durante o jogo, ligam para si **macros** (D, F, E) e **zoom livre** (roda ou dois dedos), em qualquer sala.
- Mods: ver [`MODS.md`](MODS.md) (`?mod=exemplo`).


## Tema e bónus
- Cada célula é desenhada conforme a sua massa; ao dividir, cada parte passa a ser a criatura do seu tamanho (uma baleia divide-se em tartarugas, etc.).
- Os vírus são ouriços-do-mar; a massa ejetada (W) são bolhas de comida; as bolinhas são plâncton.
- **Concha de bónus:** aparece num sítio aleatório do mapa 20 s depois de alguém entrar e depois de 60 em 60 s (só há uma de cada vez; uma seta mostra onde está). Quem a apanha recebe um cardume de 100 peixes que entra pelos quatro lados do ecrã e nada até ele (+6 de massa cada, desaparecem ao fim de 40 s). Configuração em `CFG` no `servidor/jogo/constantes.js` (`SHELL_*`, `SHOAL_*`).
- Skins = estilos de cor e padrão das criaturas (28 no catálogo).
- Mede lag: abre o jogo com `?debug=1`.
