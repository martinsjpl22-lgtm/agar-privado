'use strict';
// Ciclo de jogo com passo fixo. A simulação anda sempre em passos iguais (passoMs), seja qual for o atraso do
// temporizador; o envio de estado tem o seu próprio ritmo (envioMs), desligado do da simulação.
function criarCiclo({ passoMs, envioMs, aoPasso, aoEnviar, maxPassos = 5 }) {
  let ultimo = null, acumulado = 0, porEnviar = 0;
  return function avancar(agora) {
    if (ultimo === null) { ultimo = agora; return 0; }
    acumulado += Math.max(0, agora - ultimo); ultimo = agora;
    let n = 0;
    while (acumulado >= passoMs - 1e-6 && n < maxPassos) { aoPasso(); acumulado -= passoMs; n++; }
    if (acumulado >= passoMs) acumulado %= passoMs; // servidor muito atrasado: salta em vez de tentar recuperar tudo
    porEnviar += n * passoMs;
    if (n && porEnviar >= envioMs - 1e-6) { porEnviar %= envioMs; if (porEnviar > envioMs - 1e-6) porEnviar = 0; aoEnviar(); }
    return n;
  };
}
module.exports = { criarCiclo };
