// Gravação para os replays: os últimos segundos de estados que chegaram do servidor.
// O plâncton vem por diferenças, por isso guarda-se também o que se via no início da janela e o que se vê agora.
// Sem dependências do browser (há testes em Node).
export const JANELA_MS = 15000;

const aplicarPlanton = (mapa, s) => { for (const p of s.plantonNovo) mapa.set(p.id, p); for (const id of s.plantonFora) mapa.delete(id); };

export class Gravacao {
  constructor(janela = JANELA_MS) { this.janela = janela; this.limpar(); }
  limpar() { this.fila = []; this.antes = new Map(); this.agora = new Map(); }
  gravar(s) {
    this.fila.push(s); aplicarPlanton(this.agora, s);
    while (this.fila.length > 1 && s.tempo - this.fila[0].tempo > this.janela) aplicarPlanton(this.antes, this.fila.shift());
  }
  // cópia do que se passou até agora (não muda quando chegam estados novos)
  copiar() { return { estados: this.fila.slice(), planton: new Map(this.antes) }; }
}
