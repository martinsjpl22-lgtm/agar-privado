'use strict';
// Sons do fish.io, criados no momento com Web Audio (sem ficheiros). SFX.play(nome, valor) toca um som.
// O iPhone só deixa tocar depois do primeiro toque; por isso o contexto é criado/retomado em cada toque.
const SFX = (() => {
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : +v; } catch (e) { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  let ac = null, master, fxG, bgG, seaG, noise, combo = 0, comboT = 0, inGame = false, demo = false, bubT = 0;
  // vol: sons de ação; bg: som de fundo (0-100 cada). mute: o ligar/desligar do jogo, vale para os dois.
  const st = { vol: get('agar_vol', 70), bg: get('agar_bg', get('agar_sea', 1) ? 70 : 0), mute: get('agar_mute', 0) };
  const last = {}, GAP = { pellet: 55, eject: 90, eat: 70, click: 40, hurt: 200 }; // intervalo mínimo entre sons iguais (ms)
  const curve = v => Math.pow(v / 100, 1.6), silent = () => !!st.mute || (!st.vol && !st.bg);
  function mkNoise(c) { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  // nota: frequência f0 → f1, volume v, duração d
  function tone(c, out, t, f0, f1, d, v, type) {
    const o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.012, d / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.02);
  }
  // sopro de água: ruído filtrado de f0 → f1
  function wash(c, out, t, f0, f1, d, v, q, nb) {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb || noise; f.type = 'bandpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + d + 0.02);
  }
  const S = {
    pellet: (c, o, t, x) => { const f = 520 * Math.pow(2, Math.min(12, x || 0) / 12); tone(c, o, t, f, f * 1.7, 0.07, 0.13); }, // bolhinha; sobe de tom em série
    eat: (c, o, t, x) => { const k = 1.3 - Math.min(1, x || 0) * 0.7; tone(c, o, t, 260 * k, 90 * k, 0.16, 0.5); tone(c, o, t + 0.09, 150 * k, 420 * k, 0.12, 0.3); }, // engolir: mais grave se for grande
    split: (c, o, t, x, n) => { wash(c, o, t, 500, 2200, 0.2, 0.5, 1.2, n); tone(c, o, t, 240, 620, 0.13, 0.25); },
    eject: (c, o, t) => tone(c, o, t, 420, 190, 0.08, 0.2),
    burst: (c, o, t, x, n) => { wash(c, o, t, 2600, 240, 0.42, 0.9, 0.7, n); tone(c, o, t, 190, 46, 0.36, 0.6); for (let i = 0; i < 5; i++) tone(c, o, t + 0.07 + i * 0.05, 340 + i * 130, 620 + i * 190, 0.07, 0.13); },
    hurt: (c, o, t) => tone(c, o, t, 300, 120, 0.18, 0.4, 'triangle'),
    dead: (c, o, t) => [392, 330, 262, 165].forEach((f, i) => tone(c, o, t + i * 0.13, f, f * 0.94, 0.26, 0.34, 'triangle')),
    start: (c, o, t) => [330, 440, 587].forEach((f, i) => tone(c, o, t + i * 0.07, f * 0.8, f * 1.2, 0.13, 0.24)),
    level: (c, o, t) => [523, 659, 784, 1047].forEach((f, i) => tone(c, o, t + i * 0.075, f, f, 0.24, 0.22, 'triangle')),
    coin: (c, o, t) => { tone(c, o, t, 988, 988, 0.09, 0.2, 'triangle'); tone(c, o, t + 0.07, 1319, 1319, 0.3, 0.24, 'triangle'); },
    power: (c, o, t, x, n) => { wash(c, o, t, 300, 3000, 0.34, 0.4, 2, n); tone(c, o, t, 300, 900, 0.3, 0.22, 'triangle'); },
    event: (c, o, t) => [659, 880].forEach((f, i) => tone(c, o, t + i * 0.14, f, f, 0.42, 0.17)),
    click: (c, o, t) => tone(c, o, t, 660, 480, 0.045, 0.11),
  };
  function sea() { // fundo do mar: ruído grave que ondula devagar
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), l = ac.createOscillator(), lg = ac.createGain();
    s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 260; l.frequency.value = 0.09; lg.gain.value = 110; l.connect(lg).connect(f.frequency);
    seaG = ac.createGain(); seaG.gain.value = 0; s.connect(f).connect(seaG).connect(bgG); s.start(); l.start();
  }
  function apply() { if (!ac) return; const t = ac.currentTime; master.gain.setTargetAtTime(st.mute ? 0 : 1, t, 0.03); fxG.gain.setTargetAtTime(curve(st.vol), t, 0.03); bgG.gain.setTargetAtTime(curve(st.bg), t, 0.05); seaG.gain.setTargetAtTime(inGame || demo ? 0.24 : 0, t, demo ? 0.1 : 0.5); }
  function unlock() {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C();
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; master = ac.createGain(); master.connect(comp).connect(ac.destination); fxG = ac.createGain(); bgG = ac.createGain(); fxG.connect(master); bgG.connect(master);
      noise = mkNoise(ac); sea(); apply();
    }
    if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {});
  }
  for (const e of ['touchend', 'pointerup', 'keydown']) addEventListener(e, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ac) return; (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}); });
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('button')) play('click'); });
  function play(n, x) {
    if (!ac || ac.state !== 'running' || st.mute || !st.vol) return; const now = performance.now(); if (now - (last[n] || -1e9) < (GAP[n] || 0)) return; last[n] = now;
    if (n === 'pellet') { combo = now - comboT < 450 ? combo + 1 : 0; comboT = now; x = [0, 2, 4, 7, 9, 12][Math.min(5, combo >> 1)]; }
    S[n](ac, fxG, ac.currentTime, x, noise);
  }
  // bolhas soltas do fundo, de vez em quando
  setInterval(() => { if (!ac || ac.state !== 'running' || !inGame || !st.bg || st.mute || --bubT > 0) return; bubT = 4 + Math.random() * 8 | 0; const n = 2 + Math.random() * 3 | 0; for (let i = 0; i < n; i++) { const f = 300 + Math.random() * 500; tone(ac, bgG, ac.currentTime + i * (0.07 + Math.random() * 0.06), f, f * 1.6, 0.08, 0.028); } }, 1000);
  return {
    st, S, mkNoise, play, state: () => (ac ? ac.state : 'none'),
    silent, game(on) { inGame = on; if (on) demo = false; apply(); },
    demo(on) { demo = on; apply(); }, // nas Opções: ouvir o fundo enquanto se ajusta
    set(k, v) { st[k] = +v; put('agar_' + k, +v); if (k !== 'mute' && v > 0 && st.mute) this.set('mute', 0); apply(); },
    toggle() { if (!silent()) return this.set('mute', 1); this.set('mute', 0); if (silent()) { this.set('vol', 70); this.set('bg', 70); } },
  };
})();
