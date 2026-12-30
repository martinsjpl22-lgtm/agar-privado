// Cliente de transporte: uma ligação WebSocket binária em /ws, no máximo uma de cada vez.
// Faz o papel de "TCPSocketClient", mas não é um socket TCP cru: o servidor só fala WebSocket (que já corre sobre TCP).
// Não conhece o jogo nem volta a ligar sozinho; isso é da sessao.js.
export class ErroDeRede extends Error {
  constructor(codigo, mensagem) { super(mensagem); this.name = 'ErroDeRede'; this.codigo = codigo; } // endereco, ocupado, timeout, recusada, cancelada
}
const MAX_INVALIDAS = 5; // tramas ilegíveis seguidas até desistir da ligação

export function enderecoWs(host, port, { seguro = false, base = '' } = {}) {
  if (!/^([\w.-]+|\[[0-9a-f:.]+\])$/i.test(host || '')) throw new ErroDeRede('endereco', 'servidor inválido: ' + host);
  const semPorta = port === undefined || port === null || port === '';
  if (!semPorta && !(/^\d+$/.test(port) && +port >= 1 && +port <= 65535)) throw new ErroDeRede('endereco', 'porta inválida: ' + port);
  return (seguro ? 'wss://' : 'ws://') + host + (semPorta ? '' : ':' + port) + base + '/ws';
}

export class WebSocketClient {
  // ler(bytes) → mensagens    aoMensagem(mensagem)    aoCair(): fechou depois de ter aberto
  constructor({ ler, aoMensagem, aoCair, WebSocket = globalThis.WebSocket, limiteMs = 15000 }) {
    Object.assign(this, { ler, aoMensagem, aoCair, WebSocket, limiteMs });
    this.socket = null; this.recusar = null; this.timer = null; this.invalidas = 0;
  }
  get ocupado() { return !!this.socket; }
  get aberto() { return !!this.socket && this.socket.readyState === 1; }

  // Equivale a connectToHost:port:error: — a promessa cumpre-se quando abre; o erro é um ErroDeRede com código.
  connectToHost(host, port, opcoes) {
    return new Promise((cumprir, recusar) => {
      const s = this.acquireSocket(enderecoWs(host, port, opcoes)); // uma exceção aqui recusa a promessa
      this.recusar = recusar;
      const falhar = (codigo, mensagem) => { if (this.socket !== s) return; this.recusar = null; this.releaseSocket(); recusar(new ErroDeRede(codigo, mensagem)); };
      this.timer = setTimeout(() => falhar('timeout', 'o servidor não respondeu a tempo'), this.limiteMs);
      s.onopen = () => {
        clearTimeout(this.timer); this.recusar = null;
        s.onclose = () => { if (this.socket === s) this.cair(); };
        cumprir();
      };
      s.onmessage = e => this.receiveOnSocket(s, e.data);
      s.onclose = () => falhar('recusada', 'não foi possível ligar');
    });
  }
  // cria o socket; recusa um segundo enquanto o primeiro não for largado
  acquireSocket(url) {
    if (this.socket) throw new ErroDeRede('ocupado', 'já há uma ligação');
    let s; try { s = new this.WebSocket(url); } catch (e) { throw new ErroDeRede('endereco', e.message); }
    s.binaryType = 'arraybuffer'; this.invalidas = 0;
    return (this.socket = s);
  }
  // larga o socket já, sem avisar aoCair; uma abertura a meio é recusada com 'cancelada'
  releaseSocket() {
    const s = this.socket, recusar = this.recusar; if (!s) return;
    clearTimeout(this.timer); this.socket = null; this.recusar = null;
    s.onopen = s.onmessage = s.onclose = null; s.close();
    if (recusar) recusar(new ErroDeRede('cancelada', 'ligação cancelada'));
  }
  cair() { this.releaseSocket(); this.aoCair(); }
  // uma trama pode trazer várias mensagens; as ilegíveis são ignoradas, mas muitas seguidas derrubam a ligação
  receiveOnSocket(s, dados) {
    if (this.socket !== s) return;
    let lista;
    try { if (typeof dados === 'string') throw new Error('trama de texto'); lista = this.ler(new Uint8Array(dados)); } catch (e) {
      console.error('mensagem inválida', e);
      if (++this.invalidas >= MAX_INVALIDAS) this.cair();
      return;
    }
    this.invalidas = 0;
    for (const m of lista) { if (this.socket !== s) return; this.aoMensagem(m); }
  }
  enviar(bytes) { if (!this.aberto) return false; this.socket.send(bytes); return true; }
}
