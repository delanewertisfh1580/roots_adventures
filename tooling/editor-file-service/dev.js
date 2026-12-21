import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { server as fileServer } from './server.js';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const playerPort = 5175;
process.env.PLAYER_PREVIEW_PORT = String(playerPort);
const servers = [];
const close = async () => {
  await Promise.all(servers.map((instance) => instance.close?.()));
  fileServer.close();
};

fileServer.listen(4178, '127.0.0.1');
const player = await createServer({
  configFile: resolve(root, 'vite.config.ts'),
  base: '/preview/',
  server: { host: '127.0.0.1', port: playerPort, strictPort: true },
});
await player.listen();
servers.push(player);
const editor = await createServer({ configFile: resolve(root, 'vite.authoring.config.ts') });
await editor.listen();
servers.push(editor);
console.log('Authoring API: loopback:4178 (proxied by Vite)');
console.log(`Player Runtime preview: /preview/ (internal port ${playerPort})`);
console.log(`Roots YAML authoring available on port ${editor.config.server.port}`);
process.on('SIGINT', close);
process.on('SIGTERM', close);
