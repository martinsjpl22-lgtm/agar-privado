// Regiões (nós de jogo): lista, escolha do jogador e alternativa quando a ligação falha.
// Sem browser: fetch, armazenamento e endereço da página vêm de fora (testado em Node).
export const PADRAO = Object.freeze([Object.freeze({ nome: 'Europa', url: '' })]); // url vazio = o servidor da página
const ESCOLHA = 'agar_regiao', FIXA = 'agar_regiao_fixa';

// pedido HTTP com limite de tempo, que inclui a leitura da resposta
export async function buscar(fetch, url, ler, limiteMs = 8000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), limiteMs);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) throw new Error(url + ': HTTP ' + r.status);
    return await ler(r);
  } finally { clearTimeout(t); }
}

export class Endpoints {
  // guarda: { get(chave), set(chave, valor) }    pagina: { hostname, port, seguro }
  constructor({ fetch, guarda, pagina, limiteMs = 8000 }) {
    Object.assign(this, { fetch, guarda, pagina, limiteMs });
    this.lista = null; this.aCarregar = null; // lista = null: o servidor ainda não respondeu
    this.temporaria = null;                   // alternativa em uso, só até recarregar a página
    this.falhados = new Set();
    const u = guarda.get(ESCOLHA);
    this.escolha = u && this.resolver(u) ? u : '';
    this.explicita = !!this.escolha || guarda.get(FIXA) === '1';
  }
  // endereço de uma região em partes, ou null se não serve
  resolver(url) {
    if (url === '') return { host: this.pagina.hostname, port: this.pagina.port, seguro: this.pagina.seguro, base: '' };
    let u; try { u = new URL(url); } catch (e) { return null; }
    if (!/^wss?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash) return null;
    const seguro = u.protocol === 'wss:';
    if (this.pagina.seguro && !seguro) return null; // o browser recusa ws:// numa página https://
    return { host: u.hostname, port: u.port, seguro, base: u.pathname.replace(/\/+$/, '') };
  }
  chave(url) { const e = this.resolver(url); return [e.seguro, e.host, e.port || (e.seguro ? '443' : '80'), e.base].join('|'); }
  get url() { return this.temporaria ?? this.escolha; }
  get atual() { return this.resolver(this.url); }
  get nome() { const r = (this.lista || PADRAO).find(x => x.url === this.url); return r ? r.nome : this.url; }

  // Lista de regiões. Nunca falha: sem resposta válida devolve a de recurso, e a chamada seguinte volta a pedir.
  loadEndpoints() {
    if (this.lista) return Promise.resolve(this.lista);
    this.aCarregar ||= buscar(this.fetch, '/api/regioes', r => r.json(), this.limiteMs).then(d => {
      const l = (d && Array.isArray(d.regioes) ? d.regioes : []).filter(r => r && r.nome && typeof r.nome === 'string' && typeof r.url === 'string' && this.resolver(r.url))
        .map(({ nome, url }) => ({ nome, url }));
      if (!l.length) throw new Error('lista de regiões inválida');
      return (this.lista = l);
    }).catch(() => PADRAO).finally(() => { this.aCarregar = null; });
    return this.aCarregar;
  }
  // Escolha do jogador: fica guardada e desliga a mudança automática. Só aceita regiões anunciadas pelo servidor.
  setEndPoint(url) {
    if (!(this.lista || PADRAO).some(r => r.url === url)) return false;
    this.guardar(url, true); return true;
  }
  guardar(url, explicita) {
    this.escolha = url; this.explicita = explicita; this.temporaria = null; this.falhados.clear();
    this.guarda.set(ESCOLHA, url); this.guarda.set(FIXA, explicita ? '1' : '');
  }
  // a região guardada deixou de existir: volta a este servidor (true se mudou)
  esquecerSeSaiu() {
    if (!this.lista || !this.escolha || this.lista.some(r => r.url === this.escolha)) return false;
    this.guardar('', false); return true;
  }
  // Dá a atual como falhada e passa à seguinte. Cada região só é tentada uma vez por ronda;
  // esgotadas, fica na escolhida (false). A ronda acaba com novaRonda().
  usarAlternativa() {
    if (this.explicita || !this.lista) return false;
    this.falhados.add(this.chave(this.url));
    const r = this.lista.find(x => !this.falhados.has(this.chave(x.url)));
    this.temporaria = r ? r.url : null; return !!r;
  }
  novaRonda() { this.falhados.clear(); }
}
