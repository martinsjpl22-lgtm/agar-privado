// Arranque do cliente: liga os módulos entre si e corre o ciclo de imagens.
// Módulos: rede (protocolo) → mensagens → estado/mundo (interpolação) → cena/HUD/menus; entrada separada.
import { S, aplicarOpcoes } from './estado.js';
import { params } from './util.js';
import { iniciarTraducao } from './traducao.js';
import { ligarRede } from './rede.js';
import { instalarApi, imagemDesenhada } from './api-mods.js';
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
import { iniciarConta, loadMe, renderProfile, voltaDoGoogle } from './ui/conta.js';
import { iniciarAmigos } from './ui/amigos.js';
import { iniciarAdmin } from './ui/admin.js';
import { iniciarLoja } from './ui/loja.js';
import { iniciarGrupo } from './ui/grupo.js';
import { iniciarPerfil } from './ui/perfil.js';
import { iniciarModos } from './ui/modos.js';
import { iniciarRever } from './ui/rever.js';
import { iniciarVer } from './ui/ver.js';
import { iniciarDepuracao, medirImagem } from './depuracao.js';

const ctx = document.getElementById('cv').getContext('2d');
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
  imagemDesenhada(agora, dt, ctx);
}

iniciarTraducao(); aplicarOpcoes(); iniciarJanelas(); iniciarPoderes(); iniciarServos(); iniciarHud(); iniciarMinimapa();
iniciarConta(); iniciarAmigos(); iniciarAdmin(); iniciarLoja(); iniciarGrupo(); iniciarPerfil(); iniciarModos(); iniciarRever(); iniciarVer();
iniciarCamara(); iniciarEntrada(); iniciarMenu(); iniciarDepuracao();
requestAnimationFrame(imagem);
instalarApi();
renderProfile(); ligarRede(ligacao); loadCatalog();
voltaDoGoogle().then(entrou => entrou || loadMe());
// ?mod=nome carrega public/mods/nome.js (só ficheiros desta pasta)
const mod = params.get('mod');
if (mod && /^[a-z0-9-]{1,30}$/.test(mod)) import(`/mods/${mod}.js`).catch(e => console.error('mod', e));
