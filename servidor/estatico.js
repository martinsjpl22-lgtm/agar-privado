// Ficheiros estáticos. Cada prefixo aponta para uma pasta; nada fora delas é servido.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const PASTAS = [['/partilhado/', 'partilhado'], ['/proto/', 'proto'], ['/', 'public']].map(([p, d]) => [p, path.join(RAIZ, d)]);
const MIME = { '.woff2': 'font/woff2', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.proto': 'text/plain; charset=utf-8' };
export const SEGURANCA = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN' };

export function servirFicheiro(url, res) {
  const [prefixo, pasta] = PASTAS.find(([p]) => url.startsWith(p));
  const file = path.normalize(path.join(pasta, url === '/' ? 'index.html' : url.slice(prefixo.length)));
  if (!file.startsWith(pasta + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404'); }
    res.writeHead(200, { ...SEGURANCA, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': file.endsWith('.woff2') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    res.end(data);
  });
}
