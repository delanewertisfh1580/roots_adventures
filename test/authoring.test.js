import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { server, createFileService } from '../tooling/editor-file-service/server.js';
import { validateData } from '../tooling/content-check/validate-package.js';

const root = resolve(import.meta.dirname, '..');
const gameRoot = resolve(root, 'games/roots-adventures');
const fixtureRoot = resolve(root, 'test/fixtures/puzzle-inventory-fixture');

test('shared package validator reports precise bad entry-point paths', async () => {
  const manifest = parse(await readFile(resolve(gameRoot, 'game.yaml'), 'utf8'));
  const scenes = parse(await readFile(resolve(gameRoot, manifest.content[0]), 'utf8'));
  manifest.entryPoint = 'missing-start';
  const errors = await validateData({ gameId: manifest.id, gameRoot, manifest, scenes });
  assert.ok(errors.some((error) => error.includes('entryPoint does not exist: missing-start')));
});

test('authoring service reads existing workspace packages through the local API', async (context) => {
  await new Promise((resolveListen, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolveListen); });
  context.after(() => new Promise((resolveClose) => server.close(resolveClose)));
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/api/games/roots-adventures`);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.manifest.id, 'roots-adventures');
  assert.ok(result.content['content/scenes.yaml'].c01);
  assert.equal('gameRoot' in result, false);
});

test('authoring catalog reports malformed manifests with package-path context', async (context) => {
  const workspace = await mkdtemp(resolve(tmpdir(), 'roots-authoring-invalid-'));
  const tempGame = resolve(workspace, 'games/puzzle-inventory-fixture');
  await cp(fixtureRoot, tempGame, { recursive: true });
  await writeFile(resolve(tempGame, 'game.yaml'), 'id: [broken yaml\n', 'utf8');
  const api = createFileService(workspace);
  await new Promise((resolveListen, reject) => { api.once('error', reject); api.listen(0, '127.0.0.1', resolveListen); });
  context.after(async () => { await new Promise((resolveClose) => api.close(resolveClose)); await rm(workspace, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${api.address().port}`;
  const games = await (await fetch(`${base}/api/games`)).json();
  assert.equal(games[0].id, 'puzzle-inventory-fixture');
  assert.match(games[0].error, /puzzle-inventory-fixture\/game.yaml/);
  const broken = await fetch(`${base}/api/games/puzzle-inventory-fixture`);
  assert.equal(broken.status, 500);
  assert.match((await broken.json()).error, /puzzle-inventory-fixture\/game.yaml/);
});

test('YAML editor round-trips valid changes and rejects invalid graphs without writing them', async (context) => {
  const workspace = await mkdtemp(resolve(tmpdir(), 'roots-authoring-'));
  const tempGame = resolve(workspace, 'games/puzzle-inventory-fixture');
  await cp(fixtureRoot, tempGame, { recursive: true });
  const api = createFileService(workspace);
  await new Promise((resolveListen, reject) => { api.once('error', reject); api.listen(0, '127.0.0.1', resolveListen); });
  context.after(async () => { await new Promise((resolveClose) => api.close(resolveClose)); await rm(workspace, { recursive: true, force: true }); });
  const url = `http://127.0.0.1:${api.address().port}/api/games/puzzle-inventory-fixture`;
  const read = await (await fetch(url)).json();
  read.content['content/scenes.yaml'].start.title.en = 'A carefully edited room';
  const saved = await fetch(url, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(read) });
  assert.equal(saved.status, 200);
  const savedScenes = parse(await readFile(resolve(tempGame, 'content/scenes.yaml'), 'utf8'));
  assert.equal(savedScenes.start.title.en, 'A carefully edited room');

  const invalid = await (await fetch(url)).json();
  invalid.content['content/scenes.yaml'].orphan = { title: { en: 'Lost', ru: 'Потерянная' }, text: { en: 'No route.', ru: 'Нет пути.' }, endingKind: 'main' };
  const rejected = await fetch(url, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(invalid) });
  assert.equal(rejected.status, 422);
  assert.match((await rejected.json()).errors.join('\n'), /unreachable scene/);
  assert.equal(parse(await readFile(resolve(tempGame, 'content/scenes.yaml'), 'utf8')).orphan, undefined);

  const pathAttack = await (await fetch(url)).json();
  pathAttack.manifest.content = ['package.json'];
  const blocked = await fetch(url, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pathAttack) });
  assert.equal(blocked.status, 400);
});
