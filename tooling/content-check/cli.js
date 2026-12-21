import { readdir } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePackage } from './validate-package.js';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const gamesRoot = resolve(root, 'games');
const folders = (await readdir(gamesRoot, { withFileTypes: true })).filter((entry) => entry.isDirectory());
let failures = 0;
for (const folder of folders) {
  const gameRoot = resolve(gamesRoot, folder.name);
  const errors = await validatePackage({ gameId: folder.name, gameRoot });
  if (errors.length) {
    failures++;
    console.error(`✗ ${folder.name}\n  ${errors.join('\n  ')}`);
  } else {
    console.log(`✓ ${folder.name}: package schema, graph, localizations and resources valid (${relative(root, gameRoot)})`);
  }
}
if (!folders.length) { console.error('No game packages found'); failures++; }
if (failures) process.exitCode = 1;
