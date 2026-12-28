// Codificador Protocol Buffers (um subconjunto do proto3), igual no servidor e no browser, sem dependências.
// Lê o .proto em tempo de execução. Suporta: message, oneof, optional, repeated (números em "packed"),
// uint32, sint32, bool, string, bytes, float, double e outras mensagens. Os nomes a_b passam a aB.

const FIO = { uint32: 0, sint32: 0, bool: 0, double: 1, float: 5, string: 2, bytes: 2 };
const NUMERICOS = new Set(['uint32', 'sint32', 'bool', 'float', 'double']);
const MAX_PROFUNDIDADE = 8;
const texto8 = new TextEncoder(), textoDe = new TextDecoder();
const camel = s => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
const predefinido = t => (t === 'string' ? '' : t === 'bool' ? false : t === 'bytes' ? new Uint8Array(0) : 0);

export function lerProto(fonte) {
  const tk = fonte.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/.*$/gm, ' ').match(/[A-Za-z_][\w.]*|\d+|"[^"]*"|\S/g) || [];
  let i = 0;
  const erro = m => { throw new Error('proto: ' + m + ' (perto de "' + tk.slice(Math.max(0, i - 4), i + 1).join(' ') + '")'); };
  const tira = esperado => { const t = tk[i++]; if (t === undefined) erro('fim inesperado'); if (esperado && t !== esperado) erro('esperava "' + esperado + '"'); return t; };
  const salta = fim => { while (tira() !== fim); };
  const tipos = new Map();
  while (i < tk.length) {
    const t = tira();
    if (t === 'syntax' || t === 'package' || t === 'option') { salta(';'); continue; }
    if (t !== 'message') erro('não suportado: ' + t);
    const nome = tira(), campos = []; tira('{');
    const campo = (primeiro, oneof) => {
      let regra = '', tipo = primeiro;
      if (tipo === 'repeated' || tipo === 'optional') { regra = tipo; tipo = tira(); }
      const n = camel(tira()); tira('='); const num = Number(tira()); if (!(num > 0)) erro('número de campo inválido');
      if (tk[i] === '[') salta(']');
      tira(';');
      if (campos.some(c => c.num === num || c.nome === n)) erro('campo repetido em ' + nome);
      campos.push({ nome: n, num, tipo, repetido: regra === 'repeated', opcional: regra === 'optional', oneof });
    };
    for (let x = tira(); x !== '}'; x = tira()) {
      if (x === 'oneof') { const o = camel(tira()); tira('{'); for (let y = tira(); y !== '}'; y = tira()) campo(y, o); }
      else if (x === 'reserved') salta(';');
      else if (x === 'message' || x === 'enum' || x === 'map') erro('não suportado: ' + x);
      else campo(x, '');
    }
    tipos.set(nome, { nome, campos: campos.sort((a, b) => a.num - b.num), porNumero: new Map(campos.map(c => [c.num, c])) });
  }
  for (const t of tipos.values()) for (const c of t.campos) {
    if (c.tipo in FIO) c.msg = null; else { c.msg = tipos.get(c.tipo); if (!c.msg) throw new Error('proto: tipo desconhecido ' + c.tipo); }
    c.fio = c.msg ? 2 : FIO[c.tipo]; c.packed = c.repetido && NUMERICOS.has(c.tipo);
  }
  return tipos;
}

// ---------- escrever ----------
let buf = new Uint8Array(4096), n = 0; // um só tampão reutilizado (a codificação é sempre síncrona)
function garantir(k) {
  if (n + k <= buf.length) return;
  let t = buf.length * 2; while (t < n + k) t *= 2;
  const novo = new Uint8Array(t); novo.set(buf.subarray(0, n)); buf = novo;
}
function varint(v) { garantir(5); v >>>= 0; while (v > 127) { buf[n++] = (v & 127) | 128; v >>>= 7; } buf[n++] = v; }
function bytes(a) { garantir(a.length); buf.set(a, n); n += a.length; }
// conteúdo de tamanho desconhecido: reserva 1 byte, escreve, e abre mais espaço se o tamanho precisar
function comTamanho(escrever) {
  garantir(1); const ini = n++; escrever();
  const len = n - ini - 1; let k = 1; for (let v = len; v > 127; v >>>= 7) k++;
  if (k > 1) { garantir(k - 1); buf.copyWithin(ini + k, ini + 1, n); n += k - 1; }
  let v = len, p = ini; while (v > 127) { buf[p++] = (v & 127) | 128; v >>>= 7; } buf[p] = v;
}
function valor(c, v, prof) {
  switch (c.tipo) {
    case 'uint32': varint(v); break;
    case 'sint32': varint((v << 1) ^ (v >> 31)); break;
    case 'bool': varint(v ? 1 : 0); break;
    case 'float': garantir(4); new DataView(buf.buffer).setFloat32(n, v, true); n += 4; break;
    case 'double': garantir(8); new DataView(buf.buffer).setFloat64(n, v, true); n += 8; break;
    case 'string': { const u = texto8.encode(String(v)); varint(u.length); bytes(u); break; }
    case 'bytes': varint(v.length); bytes(v); break;
    default: comTamanho(() => mensagem(c.msg, v, prof + 1));
  }
}
function mensagem(tipo, obj, prof) {
  if (prof > MAX_PROFUNDIDADE) throw new Error('proto: demasiado aninhado');
  for (const c of tipo.campos) {
    const v = obj[c.nome];
    if (v === undefined || v === null) continue;
    const etiqueta = (c.num << 3) | c.fio;
    if (c.repetido) {
      if (!v.length) continue;
      if (c.packed) { varint((c.num << 3) | 2); comTamanho(() => { for (const x of v) valor(c, x, prof); }); }
      else for (const x of v) { varint(etiqueta); valor(c, x, prof); }
    } else {
      // no proto3 o valor predefinido não se envia (excepto em optional e oneof)
      if (!c.opcional && !c.oneof && !c.msg && (c.tipo === 'bytes' ? !v.length : v === predefinido(c.tipo))) continue;
      varint(etiqueta); valor(c, v, prof);
    }
  }
}

// ---------- ler ----------
class Leitor {
  constructor(b) { this.b = b; this.p = 0; this.vista = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  varint(fim) {
    let v = 0, s = 0;
    for (;;) {
      if (this.p >= fim) throw new Error('proto: truncado');
      const x = this.b[this.p++];
      if (s === 28 && x > 15) throw new Error('proto: número grande demais');
      v |= (x & 127) << s; if (x < 128) return v >>> 0; s += 7;
    }
  }
  salto(k, fim) { if (this.p + k > fim) throw new Error('proto: truncado'); const i = this.p; this.p += k; return i; }
  valor(c, fim, prof) {
    switch (c.tipo) {
      case 'uint32': return this.varint(fim);
      case 'sint32': { const v = this.varint(fim); return (v >>> 1) ^ -(v & 1); }
      case 'bool': return this.varint(fim) !== 0;
      case 'float': return this.vista.getFloat32(this.salto(4, fim), true);
      case 'double': return this.vista.getFloat64(this.salto(8, fim), true);
      default: {
        const len = this.varint(fim), i = this.salto(len, fim);
        if (c.tipo === 'string') return textoDe.decode(this.b.subarray(i, i + len));
        if (c.tipo === 'bytes') return this.b.slice(i, i + len);
        const volta = this.p; this.p = i; const o = this.mensagem(c.msg, i + len, prof + 1); this.p = volta; return o;
      }
    }
  }
  ignorar(fio, fim) { // campo que este lado ainda não conhece
    if (fio === 0) { for (let k = 0; k < 10; k++) if (this.b[this.salto(1, fim)] < 128) return; throw new Error('proto: número grande demais'); }
    if (fio === 1) this.salto(8, fim); else if (fio === 2) this.salto(this.varint(fim), fim); else if (fio === 5) this.salto(4, fim); else throw new Error('proto: tipo de fio inválido');
  }
  mensagem(tipo, fim, prof) {
    if (prof > MAX_PROFUNDIDADE) throw new Error('proto: demasiado aninhado');
    const o = {};
    for (const c of tipo.campos) if (c.repetido) o[c.nome] = []; else if (!c.opcional && !c.oneof && !c.msg) o[c.nome] = predefinido(c.tipo);
    while (this.p < fim) {
      const etiqueta = this.varint(fim), fio = etiqueta & 7, c = tipo.porNumero.get(etiqueta >>> 3);
      if (!c) { this.ignorar(fio, fim); continue; }
      if (c.packed && fio === 2) { const len = this.varint(fim), ate = this.p + len; if (ate > fim) throw new Error('proto: truncado'); while (this.p < ate) o[c.nome].push(this.valor(c, ate, prof)); continue; }
      if (fio !== c.fio) throw new Error('proto: tipo de fio inesperado em ' + tipo.nome + '.' + c.nome);
      const v = this.valor(c, fim, prof);
      if (c.repetido) { o[c.nome].push(v); continue; }
      if (c.oneof) { if (o[c.oneof] && o[c.oneof] !== c.nome) delete o[o[c.oneof]]; o[c.oneof] = c.nome; }
      o[c.nome] = v;
    }
    return o;
  }
}

export function carregar(fonte) {
  const tipos = lerProto(fonte);
  const tipo = nome => { const t = tipos.get(nome); if (!t) throw new Error('proto: mensagem desconhecida ' + nome); return t; };
  const ler = (nome, b) => new Leitor(b).mensagem(tipo(nome), b.length, 0);
  return {
    tipos,
    codificar(nome, obj) { n = 0; mensagem(tipo(nome), obj, 0); return buf.slice(0, n); },
    // com o tamanho à frente (formato que segue no transporte)
    codificarTrama(nome, obj) { n = 0; const t = tipo(nome); comTamanho(() => mensagem(t, obj, 0)); return buf.slice(0, n); },
    descodificar: ler,
    // uma trama pode trazer várias mensagens seguidas
    descodificarTramas(nome, b) {
      const l = new Leitor(b), lista = [];
      while (l.p < b.length) { const len = l.varint(b.length), i = l.salto(len, b.length); lista.push(ler(nome, b.subarray(i, i + len))); }
      return lista;
    },
  };
}
