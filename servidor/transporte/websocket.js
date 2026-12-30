// Transporte WebSocket (RFC 6455), sem dependências.
// O resto do servidor só conhece uma "ligação" com esta forma:
//   ligacao.enviar(dados, { descartavel })  → false se não foi enviado
//   ligacao.fechar()                        → já
//   ligacao.terminar()                      → depois de entregar o que está na fila
//   ligacao.aoMensagem = (dados, binario) => {}    ligacao.aoFechar = () => {}
//   ligacao.ip
// Para trocar por UDP ou WebRTC, basta outro módulo que entregue objetos iguais (descartavel = canal sem garantias).
import crypto from 'node:crypto';
import { ipDoCliente } from './ip.js';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
export const LIMITES = {
  maxMensagem: 4096,           // bytes de uma mensagem vinda do cliente
  maxFragmentos: 32,
  maxPendente: 1024 * 1024,    // respostas por ler: acima disto a ligação é cortada
  maxDescartavel: 256 * 1024,  // cliente lento: acima disto saltam-se os estados
  maxPorIp: 16,                // ligações ao mesmo tempo por endereço
  maxLigacoes: 500,            // ligações ao mesmo tempo no total
};

export function quadro(dados, op) {
  const pl = typeof dados === 'string' ? Buffer.from(dados) : Buffer.from(dados.buffer, dados.byteOffset, dados.byteLength);
  const len = pl.length; let h;
  if (len < 126) { h = Buffer.alloc(2); h[1] = len; }
  else if (len < 65536) { h = Buffer.alloc(4); h[1] = 126; h.writeUInt16BE(len, 2); }
  else { h = Buffer.alloc(10); h[1] = 127; h.writeBigUInt64BE(BigInt(len), 2); }
  h[0] = op; return Buffer.concat([h, pl]);
}

class LigacaoWebSocket {
  constructor(sock, ip, limites) {
    this.sock = sock; this.ip = ip; this.limites = limites; this.viva = true; this.aberta = true;
    this.buf = Buffer.alloc(0); this.frag = []; this.fragLen = 0; this.binario = false;
    this.aoMensagem = () => {}; this.aoFechar = () => {};
    sock.setNoDelay(true);
    sock.on('data', d => this.receber(d)); sock.on('close', () => this.fechar()); sock.on('error', () => this.fechar());
  }
  inundada() { // o cliente não lê o que lhe mandamos
    if (this.sock.writableLength <= this.limites.maxPendente) return false;
    this.sock.destroy(); return true; // o resto da limpeza corre no evento 'close'
  }
  enviar(dados, { descartavel = false } = {}) {
    if (!this.aberta || this.inundada()) return false;
    if (descartavel && this.sock.writableLength > this.limites.maxDescartavel) return false;
    this.sock.write(quadro(dados, typeof dados === 'string' ? 0x81 : 0x82)); return true;
  }
  fechar() {
    if (!this.aberta) return; this.aberta = false;
    try { this.aoFechar(); } finally { this.sock.destroy(); }
  }
  terminar() { // fecha depois de entregar o que já está na fila (ex.: aviso de versão errada)
    if (!this.aberta) return; this.aberta = false;
    this.sock.end(quadro('', 0x88)); setTimeout(() => this.sock.destroy(), 1000).unref();
    this.aoFechar();
  }
  receber(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    while (this.aberta) {
      const b = this.buf; if (b.length < 2) return;
      const fin = b[0] & 0x80, op = b[0] & 0x0f, masked = b[1] & 0x80; let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
      if (len > this.limites.maxMensagem || !masked) return this.fechar();
      if (b.length < off + 4 + len) return;
      const mask = b.subarray(off, off + 4), pl = Buffer.allocUnsafe(len);
      for (let i = 0; i < len; i++) pl[i] = b[off + 4 + i] ^ mask[i & 3];
      this.buf = b.subarray(off + 4 + len);
      if (op === 8) { this.sock.write(quadro('', 0x88)); return this.fechar(); }
      if (op === 9) { if (this.inundada()) return; this.sock.write(quadro(pl, 0x8a)); continue; }
      if (op === 10) { this.viva = true; continue; }
      if (op !== 0 && op !== 1 && op !== 2) return this.fechar();
      if (op !== 0) this.binario = op === 2;
      this.frag.push(pl); this.fragLen += len;
      if (this.fragLen > this.limites.maxMensagem || this.frag.length > this.limites.maxFragmentos) return this.fechar(); // mensagem que nunca mais acaba
      if (!fin) continue;
      const dados = this.frag.length === 1 ? this.frag[0] : Buffer.concat(this.frag); this.frag = []; this.fragLen = 0;
      this.aoMensagem(dados, this.binario);
    }
  }
}

export function ligarWebSocket(server, { caminho = '/ws', aoLigar, bilhetes = null, limites = LIMITES, keepAliveMs = 25000, confiarProxy = false }) {
  const ligacoes = new Set(), porIp = new Map();
  server.on('upgrade', (req, sock) => {
    sock.on('error', () => sock.destroy()); // uma ligação cortada a meio não pode derrubar o servidor
    const key = req.headers['sec-websocket-key'];
    if ((req.url || '').split('?')[0] !== caminho || !key) return sock.destroy();
    const { ip, fiavel } = ipDoCliente(req, confiarProxy);
    // convidados de uma frota (salas/frotas.js): vêm todos do mesmo endereço, por isso o bilhete dispensa esse limite
    const bilhete = req.headers['x-bilhete'], frota = bilhete && bilhetes ? bilhetes(bilhete) : null;
    if (bilhete && !frota) return sock.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    if (ligacoes.size >= limites.maxLigacoes || (!frota && fiavel && (porIp.get(ip) || 0) >= limites.maxPorIp)) {
      return sock.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    }
    const aceita = crypto.createHash('sha1').update(key + GUID).digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + aceita + '\r\n\r\n');
    const l = new LigacaoWebSocket(sock, ip, limites);
    l.ipFiavel = fiavel; l.frota = frota;
    ligacoes.add(l); if (!frota) porIp.set(ip, (porIp.get(ip) || 0) + 1); aoLigar(l);
    const fechar = l.aoFechar;
    l.aoFechar = () => {
      if (ligacoes.delete(l) && !frota) { const n = porIp.get(ip) - 1; if (n > 0) porIp.set(ip, n); else porIp.delete(ip); }
      fechar();
    };
  });
  const timer = setInterval(() => {
    for (const l of ligacoes) { if (!l.viva) { l.fechar(); continue; } l.viva = false; try { l.sock.write(quadro('', 0x89)); } catch (e) {} }
  }, keepAliveMs);
  timer.unref();
  return { ligacoes, fechar() { clearInterval(timer); for (const l of [...ligacoes]) l.fechar(); } };
}
