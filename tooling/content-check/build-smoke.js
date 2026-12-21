import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const output = resolve(root, 'dist');
async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesIn(path));
    else files.push(path);
  }
  return files;
}

const files = await filesIn(output);
const rels = files.map((file) => relative(output, file).split(sep).join('/'));
assert.ok(rels.includes('index.html'), 'production artifact must contain the player entry point');
assert.ok(rels.some((path) => path.startsWith('assets/') && path.endsWith('.js')), 'player JavaScript bundle is missing');
assert.ok(rels.some((path) => path.startsWith('assets/') && /\.(png|jpe?g|webp|svg)$/.test(path)), 'game illustrations are missing');
assert.equal(rels.some((path) => /(^|\/)(authoring|docs|spikes)(\/|$)/i.test(path)), false, 'non-player resources leaked into the Pages artifact');
assert.equal(rels.some((path) => /\.(ya?ml|ts|map)$/.test(path)), false, 'authoring sources or source maps leaked into the Pages artifact');

const html = await readFile(resolve(output, 'index.html'), 'utf8');
const jsBundle = await readFile(files.find((file) => file.endsWith('.js')), 'utf8');
assert.match(jsBundle, /puzzle-inventory-fixture/, 'fixture game is not statically registered in the player release');
assert.match(jsBundle, /roots-adventures/, 'Roots is not statically registered in the player release');
if (process.env.GITHUB_ACTIONS) {
  assert.match(html, /\/roots_adventures\/assets\//, 'Pages asset URLs must include the repository subpath');
} else {
  assert.ok(/(?:\.\/|\/)?assets\//.test(html), 'player entry point does not reference its bundled assets');
}
console.log(`✓ production artifact smoke passed (${rels.length} files, ${rels.filter((path) => path.startsWith('assets/')).length} assets)`);
