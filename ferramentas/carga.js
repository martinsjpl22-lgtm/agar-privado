// Teste de carga com jogadores a fingir: abre N ligações, fala o protocolo do jogo e mede o que volta.
//   node ferramentas/carga.js [--url ws://localhost:3000/ws] [--clientes 50] [--segundos 30] [--por-sala 10] [--bots 10] [--sala GERAL]
// Sem --sala cria grupos com --por-sala jogadores cada (no máximo 10). Usa só contra um servidor teu.
// Muitas ligações da mesma máquina: arranca o servidor com MAX_LIGACOES_IP alto (ex.: 500).
import { pathToFileURL } from 'node:url';
import { protocolo, VERSAO } from '../servidor/protocolo.js';

const espera = ms => new Promise(r => setTimeout(r, ms));
const percentil = (l, p) => l[Math.min(l.length - 1, Math.floor(l.length * p))] || 0;

export async function correrCarga({ url = 'ws://localhost:3000/ws', clientes = 50, segundos = 30, porSala = 10, bots = 10, sala = '', intervaloMs = 20 } = {}) {
  const todos = [], atrasos = [], erros = new Map(), salas = [];
  const contar = e => erros.set(e, (erros.get(e) || 0) + 1);
  let aFechar = false;

  // um jogador a fingir: aponta para um lado, divide e ejeta de vez em quando, volta a nascer quando é comido
  function abrir(i) {
    const c = { estados: 0, bytes: 0, entrouEm: 0, caiu: false, ligou: false, timers: [] };
    const ws = c.ws = new WebSocket(url); ws.binaryType = 'arraybuffer'; todos.push(c);
    const enviar = o => { if (ws.readyState === 1) ws.send(protocolo.doCliente(o)); };
    const grupo = Math.floor(i / porSala), primeiro = i % porSala === 0;
    let dx = 0, dy = 0, n = 0; const pings = new Map();
    const virar = () => { const a = Math.random() * Math.PI * 2; dx = Math.round(Math.cos(a) * 600); dy = Math.round(Math.sin(a) * 600); };
    const jogar = () => {
      virar();
      c.timers.push(setInterval(() => enviar({ entrada: { dx, dy } }), 40));
      c.timers.push(setInterval(() => { virar(); const r = Math.random(); if (r < 0.1) enviar({ dividir: {} }); else if (r < 0.3) enviar({ ejetar: {} }); }, 1500));
      c.timers.push(setInterval(() => { pings.set(++n, performance.now()); enviar({ ping: { n } }); }, 1000));
    };
    ws.onopen = () => { c.ligou = true; enviar({ ola: { versao: VERSAO, token: '' } }); };
    ws.onmessage = async e => {
      if (c.entrouEm) c.bytes += e.data.byteLength;
      for (const m of protocolo.lerServidor(new Uint8Array(e.data))) {
        const d = m[m.msg];
        if (m.msg === 'bemVindo') {
          const nome = 'carga' + i;
          if (sala) enviar({ entrar: { sala, nome } });
          else if (primeiro) enviar({ grupoCriar: { nome } });
          else { for (let t = 0; t < 100 && !salas[grupo]; t++) await espera(50); enviar(salas[grupo] ? { grupoEntrar: { codigo: salas[grupo].codigo, nome } } : { entrar: { sala: 'GERAL', nome } }); }
        } else if (m.msg === 'grupo') { if (!c.pediu) { c.pediu = true; if (primeiro) { c.grupo = d.codigo; enviar({ grupoIniciar: { modo: 'classico', privada: true } }); } else enviar({ entrar: { sala: salas[grupo].sala, nome: 'carga' + i } }); } }
        else if (m.msg === 'entrou') { if (!c.entrouEm) { c.entrouEm = performance.now(); if (!sala && primeiro) { salas[grupo] = { sala: d.sala, codigo: c.grupo }; enviar({ configurarSala: { bots } }); } jogar(); } }
        else if (m.msg === 'instantaneo') { if (c.entrouEm) c.estados++; }
        else if (m.msg === 'morte') c.timers.push(setTimeout(() => enviar({ reaparecer: { nome: 'carga' + i } }), 1000));
        else if (m.msg === 'pong') { const t = pings.get(d.n); if (t !== undefined) { atrasos.push(performance.now() - t); pings.delete(d.n); } }
        else if (m.msg === 'erro') contar(d.mensagem);
      }
    };
    ws.onerror = () => {};
    ws.onclose = () => { c.timers.forEach(clearTimeout); if (!aFechar) { c.caiu = true; contar(c.ligou ? 'ligação cortada' : 'não conseguiu ligar'); } };
  }

  for (let i = 0; i < clientes; i++) { abrir(i); await espera(intervaloMs); }
  await espera(segundos * 1000);
  const fim = performance.now(); aFechar = true;
  for (const c of todos) { c.timers.forEach(clearTimeout); c.ws.close(); }

  const dentro = todos.filter(c => c.entrouEm), soma = f => dentro.reduce((s, c) => s + f(c), 0);
  atrasos.sort((a, b) => a - b);
  const media = v => (dentro.length ? soma(v) / dentro.length : 0);
  return {
    pedidos: clientes, dentro: dentro.length, caidos: todos.filter(c => c.caiu).length,
    estadosPorSegundo: +media(c => c.estados / ((fim - c.entrouEm) / 1000)).toFixed(1),
    kbPorSegundo: +media(c => c.bytes / 1024 / ((fim - c.entrouEm) / 1000)).toFixed(1),
    atrasoP50: +percentil(atrasos, 0.5).toFixed(1), atrasoP99: +percentil(atrasos, 0.99).toFixed(1), atrasoMax: +percentil(atrasos, 1).toFixed(1),
    erros: Object.fromEntries(erros),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), valor = (nome, def) => { const i = args.indexOf('--' + nome); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : def; };
  const o = { url: valor('url', 'ws://localhost:3000/ws'), clientes: +valor('clientes', 50), segundos: +valor('segundos', 30), porSala: +Math.min(10, valor('por-sala', 10)), bots: +valor('bots', 10), sala: valor('sala', '') };
  console.log('Carga: ' + o.clientes + ' jogadores durante ' + o.segundos + ' s em ' + o.url);
  const r = await correrCarga(o);
  console.log('Dentro do jogo: ' + r.dentro + ' de ' + r.pedidos + ' (caídos: ' + r.caidos + ')');
  console.log('Estados por jogador: ' + r.estadosPorSegundo + '/s · tráfego: ' + r.kbPorSegundo + ' KB/s cada');
  console.log('Ping ida e volta: metade ' + r.atrasoP50 + ' ms · 99% ' + r.atrasoP99 + ' ms · pior ' + r.atrasoMax + ' ms');
  console.log('Erros: ' + (Object.keys(r.erros).length ? JSON.stringify(r.erros) : 'nenhum'));
  process.exit(r.dentro === r.pedidos && !r.caidos ? 0 : 1);
}
