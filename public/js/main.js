// Arranque do cliente: liga os módulos entre si e corre o ciclo de imagens.
// Módulos: rede (protocolo) → mensagens → estado/mundo (interpolação) → cena/HUD/menus; entrada separada.
import { S } from './estado.js';
import { ligarRede } from './rede.js';
import { atualizarMundo, animar } from './mundo.js';
import { confirmarTamanho, seguirCamara, iniciarCamara } from './camara.js';
import { desenhar } from './desenho/cena.js';
import { iniciarMinimapa } from './desenho/minimapa.js';
import { atualizarMassa, iniciarHud } from './hud.js';
import { iniciarEntrada } from './entrada.js';
import { ligacao } from './mensagens.js';
import { menuOpen } from './ui/dom.js';
import { iniciarMenu, lockLandscape } from './ui/menu.js';
import { iniciarJanelas } from './ui/janelas.js';
import { iniciarPoderes, loadCatalog } from './ui/poderes.js';
import { iniciarServos } from './ui/servos.js';
import { iniciarConta, loadMe, renderProfile } from './ui/conta.js';
import { iniciarAmigos } from './ui/amigos.js';
import { iniciarAdmin } from './ui/admin.js';
import { iniciarSalas } from './ui/salas.js';
import { iniciarLoja } from './ui/loja.js';
import { iniciarDepuracao, medirImagem } from './depuracao.js';

let antes = performance.now(), aJogar = false;
function imagem(agora) {
  requestAnimationFrame(imagem);
  medirImagem(agora - antes);
  const dt = Math.min(0.1, Math.max(0, agora - antes) / 1000); antes = agora;
  atualizarMundo(agora);
  animar(dt);
  seguirCamara(dt);
  atualizarMassa();
  const jogar = S.inRoom && !menuOpen();
  if (jogar !== aJogar) { aJogar = jogar; document.body.classList.toggle('playing', jogar); if (jogar) lockLandscape(); }
  confirmarTamanho();
  desenhar(agora, dt);
}

iniciarJanelas(); iniciarPoderes(); iniciarServos(); iniciarHud(); iniciarMinimapa();
iniciarConta(); iniciarAmigos(); iniciarAdmin(); iniciarSalas(); iniciarLoja();
iniciarCamara(); iniciarEntrada(); iniciarMenu(); iniciarDepuracao();
requestAnimationFrame(imagem);
renderProfile(); ligarRede(ligacao); loadMe(); loadCatalog();
