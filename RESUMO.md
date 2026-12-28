# Resumo da reestruturação

## O que mudou
- Servidor separado em contas, salas, nó de jogo, gateway e transporte; simulação a 25 Hz com passo fixo, relógio próprio e semente.
- Protocolo binário próprio (`proto/jogo.proto`), com tamanho à frente e versão no primeiro contacto; `?debug=1` mostra cada mensagem.
- Cliente em módulos, com interpolação entre estados; entrada separada do desenho.
- Sessões JWT, papéis na base de dados, anti-trapaça (ritmos, limites por endereço, validação no servidor).
- Modo Relâmpago, grupos com código, perfil (missões, Top 10, estatísticas), inventário, replay dos últimos 15 s.
- Para mods: `window.Game`, `window.__GAME__`, `?mod=nome`; macros e zoom livre só quando o anfitrião deixa.
- Separador Servidor no painel de administrador e teste de carga (`npm run carga`).

## O que falta
- Publicar: serviço novo no Render e base de dados nova no Neon (`DATABASE_URL`, `SESSION_SECRET`, `ADMIN_EMAILS`). O código já está no GitHub privado.
- Testar num iPhone real: sons, rotação, sensação da interpolação, macros, zoom com dois dedos, replay, Relâmpago e grupos.
- Regiões: a escolha está pronta, mas só há uma (Europa).
- Transporte UDP/WebRTC: só está preparada a separação; não há implementação.

## Riscos
- O plano gratuito do Render tem pouco processador e adormece: as medidas de carga foram feitas noutra máquina e um teste grande pode tornar o jogo lento para todos.
- Salas, grupos, replays e limites de pedidos vivem na memória de um só processo: reiniciar apaga-os, e não há mais do que um servidor de jogo.
- Um mod vê tudo o que o browser recebe e pode automatizar o que um jogador faria; o servidor só limita o que é pedido e o ritmo (não deteta bots externos).
- As sessões JWT não se podem revogar antes de expirarem (30 dias); mudar `SESSION_SECRET` termina todas.
- O codificador de Protocol Buffers é próprio e só cobre o que o `.proto` usa: antes de acrescentar tipos novos, correr `testes/protocolo.test.js`.
- O repositório original é público e o histórico dele vem junto com este projeto.
