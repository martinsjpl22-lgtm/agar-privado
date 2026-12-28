// Interpolação entre instantâneos. O cliente desenha o mundo um pouco atrasado em relação ao servidor,
// para ter quase sempre dois estados e deslizar entre eles. Sem dependências do browser (há testes em Node).

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

export class Interpolador {
  constructor(envioHz = 25) { this.reiniciar(envioHz); }
  reiniciar(envioHz = 25) {
    this.base = Math.max(60, 2000 / envioHz); // dois envios de folga
    this.atraso = this.base; this.fixo = null; this.desvio = null; this.fila = []; this.atual = null; this.anterior = null;
  }
  // guarda um instantâneo e acerta o relógio: (tempo do servidor − tempo local) do pacote mais rápido
  receber(inst, agora) {
    const d = inst.tempo - agora;
    if (this.desvio === null || d > this.desvio || this.desvio - d > 500) this.desvio = d;
    else this.desvio += (d - this.desvio) * 0.02;
    this.fila.push(inst);
  }
  // com o separador em segundo plano a fila cresce: devolve os mais antigos para aplicar sem efeitos
  excesso(max = 40) {
    if (this.fila.length <= max) return [];
    const velhos = this.fila.splice(0, this.fila.length - max);
    this.anterior = velhos.length > 1 ? velhos[velhos.length - 2] : this.atual; this.atual = velhos[velhos.length - 1];
    return velhos;
  }
  // Chamado em cada imagem. `novos` são os instantâneos que passaram a ser o atual (aplicar por ordem);
  // depois desenha-se entre `atual` e `seguinte` (alfa 0..1) ou, se faltar, extrapola-se `extra` ms.
  quadro(agora) {
    const novos = [];
    if (this.desvio === null) return { novos, atual: null, anterior: null, seguinte: null, alfa: 0, extra: 0 };
    const t = agora + this.desvio - (this.fixo ?? this.atraso);
    while (this.fila.length && (!this.atual || this.fila[0].tempo <= t)) { this.anterior = this.atual; this.atual = this.fila.shift(); novos.push(this.atual); }
    const seguinte = this.fila[0] || null;
    let alfa = 0, extra = 0;
    if (seguinte) alfa = limitar((t - this.atual.tempo) / Math.max(1, seguinte.tempo - this.atual.tempo), 0, 1);
    else extra = limitar(t - this.atual.tempo, 0, 100);
    // rede irregular: se faltou o estado seguinte aumenta a folga; quando estabiliza volta ao normal devagar
    if (!seguinte && extra > 5) this.atraso = Math.min(200, this.atraso + 1.5);
    else this.atraso = Math.max(this.base, this.atraso - 0.05);
    return { novos, atual: this.atual, anterior: this.anterior, seguinte, alfa, extra };
  }
}
