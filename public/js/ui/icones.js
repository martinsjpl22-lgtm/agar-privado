// Ícones desenhados em linha (mesmo traço em todo o lado). Só texto fixo, nunca dados do servidor.
const PODERES = {
  rede: '<path d="M12 3 3 12l9 9 9-9zM7.500 7.500l9 9M16.500 7.500l-9 9"/>',
  jato: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  bolha: '<circle cx="12" cy="12" r="8.500"/><path d="M8 11.500A4.200 4.200 0 0 1 11.500 8"/>',
  iman: '<path d="M5 4h4.500v8a2.500 2.500 0 0 0 5 0V4H19v8a7 7 0 0 1-14 0zM5 8h4.500M14.500 8H19"/>',
  concha: '<path d="M10 20 3.500 11c2-4 5-6 8.500-6s6.500 2 8.500 6L14 20zM12 20V5M11 20 7 7.500M13 20l4-12.500"/>',
};
const svg = d => { const s = document.createElement('span'); s.innerHTML = '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; return s.firstChild; };
export const iconePoder = id => svg(PODERES[id] || PODERES.bolha);
