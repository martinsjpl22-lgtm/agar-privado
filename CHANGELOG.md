# Registo de alterações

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
