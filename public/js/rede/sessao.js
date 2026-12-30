// Sessão de rede: handshake, novas tentativas e região alternativa, por cima de um único WebSocketClient.
// Sem browser: tudo o que é da página vem de fora (testado em Node).
import { WebSocketClient } from './websocket-client.js';

const TEMPOS = {
  passo: 1000, maximo: 8000, // espera entre tentativas: 1 s, 2 s, ... até 8 s
  ligar: 15000,              // abrir o WebSocket
  ola: 10000,                // receber o bemVindo
  estavel: 5000,             // só depois disto a espera volta ao início
};
const FALHAS_ATE_MUDAR = 3;  // falhas seguidas antes de procurar outra região
const MAX_VETOR = 1e5;       // o limite do servidor para dx e dy

export class SessaoDeRede {
  // avisos: mensagem(tipo, dados), aLigar(), ligado(), fechado(), podeMudarDeRegiao(), regiaoAlternativa(nome)
  constructor({ endpoints, carregarProtocolo, versao, token, avisos, registar = null, tempos = {}, WebSocket }) {
    Object.assign(this, { endpoints, carregarProtocolo, versao, token, avisos, registar });
    this.tempos = { ...TEMPOS, ...tempos };
    this.cliente = new WebSocketClient({ ler: b => this.protocolo.lerServidor(b), aoMensagem: m => this.receber(m.msg, m[m.msg]), aoCair: () => this.caiu(), WebSocket, limiteMs: this.tempos.ligar });
    this.protocolo = null; this.emEspera = null; this.aAbrir = false; this.ronda = 0; // ronda: ignora o que ficou de uma abertura cancelada
    this.tentativas = 0; this.falhas = 0; this.incompativel = false; this.avisada = null;
    this.tEspera = null; this.tSessao = null;
  }
  get ligado() { return this.cliente.aberto; }

  async abrir() {
    if (this.aAbrir || this.cliente.ocupado) return;
    clearTimeout(this.tEspera); this.aAbrir = true; this.incompativel = false;
    const ronda = ++this.ronda;
    try {
      if (!this.protocolo) {
        let p; try { p = await this.carregarProtocolo(); } catch (e) { if (ronda === this.ronda) { this.aAbrir = false; this.tentarDeNovo(); } return; }
        if (ronda !== this.ronda) return;
        this.protocolo = p;
      }
      const e = this.endpoints.atual;
      await this.cliente.connectToHost(e.host, e.port, e);
    } catch (e) {
      if (ronda !== this.ronda) return;
      if (this.registar) this.registar('✕', e.codigo || 'erro', e.message);
      this.aAbrir = false; return this.falhou();
    }
    if (ronda !== this.ronda) return;
    this.aAbrir = false;
    this.tSessao = setTimeout(() => this.cliente.cair(), this.tempos.ola);
    this.enviar('ola', { versao: this.versao, token: this.token() });
    if (this.emEspera) { const f = this.emEspera; this.emEspera = null; this.avisos.ligado(); f(); }
  }
  // larga a ligação e cancela o que estiver pendente; só abrir() ou quandoLigado() voltam a ligar
  fechar() {
    this.ronda++; this.aAbrir = false; this.emEspera = null;
    clearTimeout(this.tEspera); clearTimeout(this.tSessao); this.cliente.releaseSocket();
  }
  caiu() { clearTimeout(this.tSessao); this.avisos.fechado(); if (!this.incompativel) this.falhou(); }
  falhou() { if (++this.falhas >= FALHAS_ATE_MUDAR) this.maybeSetAlternativeConnectionHost(); this.tentarDeNovo(); }
  tentarDeNovo() {
    clearTimeout(this.tEspera);
    this.tEspera = setTimeout(() => this.abrir(), Math.min(this.tempos.maximo, this.tempos.passo * ++this.tentativas));
  }
  // Passa a outra região, se o jogador não escolheu nenhuma e nada o prende a este servidor (grupo, sala com código).
  maybeSetAlternativeConnectionHost() {
    return this.avisos.podeMudarDeRegiao() && this.endpoints.usarAlternativa();
  }

  receber(tipo, dados) {
    if (this.registar) this.registar('↓', tipo, dados);
    if (tipo === 'bemVindo') this.bemVindo();
    const versaoErrada = tipo === 'erro' && dados.codigo === 'versao';
    // Uma alternativa com outra versão ou outro segredo não serve. Não se passa o aviso: recarregar a página
    // ou terminar a sessão do jogador não resolvia nada, porque o problema é dessa região.
    if (this.endpoints.temporaria !== null && (versaoErrada || (tipo === 'sessao' && !dados.ok && this.token()))) {
      this.falhas = FALHAS_ATE_MUDAR; return this.cliente.cair();
    }
    if (versaoErrada) this.incompativel = true; // insistir não muda a versão
    this.avisos.mensagem(tipo, dados);
  }
  bemVindo() {
    clearTimeout(this.tSessao);
    this.tSessao = setTimeout(() => { this.tentativas = 0; this.falhas = 0; this.endpoints.novaRonda(); }, this.tempos.estavel);
    const t = this.endpoints.temporaria;
    if (t !== null && t !== this.avisada) this.avisos.regiaoAlternativa(this.endpoints.nome);
    this.avisada = t;
  }

  enviar(tipo, dados = {}) {
    if (!this.ligado) return false;
    if (this.registar) this.registar('↑', tipo, dados);
    return this.cliente.enviar(this.protocolo.doCliente({ [tipo]: dados }));
  }
  // direção relativa ao centro das células do jogador: é tudo o que o cliente diz sobre movimento
  sendVector(dx, dy) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
    const v = n => Math.round(Math.max(-MAX_VETOR, Math.min(MAX_VETOR, n)));
    return this.enviar('entrada', { dx: v(dx), dy: v(dy) });
  }
  // corre f já, ou assim que houver ligação (só a última fica à espera)
  quandoLigado(f) {
    if (this.ligado) return f();
    this.emEspera = f; this.endpoints.novaRonda(); this.avisos.aLigar(); this.abrir();
  }
}
