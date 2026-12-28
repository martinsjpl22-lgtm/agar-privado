// Arranque: node servidor/main.js
import { criarServidor } from './app.js';
import { lerConfig } from './config.js';

const cfg = lerConfig();
const app = criarServidor(cfg);
process.on('SIGTERM', () => { app.fechar(); process.exit(0); });
app.server.listen(cfg.porta, '0.0.0.0', () => console.log('fish.io a correr na porta ' + cfg.porta));
