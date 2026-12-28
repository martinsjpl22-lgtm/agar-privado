// Mod de exemplo para treinar. Usar: abrir o jogo com ?mod=exemplo, ou colar este ficheiro na consola.
// Mostra um painel com dados de Game.state, regista os eventos e desenha um anel à volta das tuas células.
(() => {
  const G = window.Game;
  if (!G || window.__modExemplo) return;
  window.__modExemplo = true;
  const caixa = document.createElement('div');
  caixa.id = 'mod-exemplo';
  caixa.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:90;font:600 12px monospace;background:#0b4a63dd;color:#fff;padding:4px 10px;border-radius:8px;pointer-events:none;white-space:nowrap';
  document.body.append(caixa);
  let estados = 0, mortes = 0;
  G.on('snapshot', () => estados++);
  G.on('death', d => { mortes++; console.log('mod: morreste, comido por', d.por || 'alguém'); });
  G.on('roomChange', s => console.log('mod: sala', s ? s.codigo : '(fora)'));
  G.on('frame', ({ ctx, paraEcra, escala }) => {
    ctx.strokeStyle = 'rgba(11,74,99,.6)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    for (const c of G.state.celulas) if (c.minha) { const p = paraEcra(c.x, c.y); ctx.beginPath(); ctx.arc(p.x, p.y, c.raio * escala * 1.35, 0, Math.PI * 2); ctx.stroke(); }
  });
  setInterval(() => {
    const e = G.state.eu, s = G.state.sala;
    caixa.textContent = 'mod · ' + (s ? 'sala ' + s.codigo : 'no menu') + ' · ' + estados + ' estados/s · massa ' + Math.floor(e.massa) + ' · mortes ' + mortes;
    estados = 0;
  }, 1000);
})();
