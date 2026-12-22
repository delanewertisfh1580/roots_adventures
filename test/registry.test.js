import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { StaticGameRegistry } from '../packages/game-registry/src/catalog.ts';

const fixtureRoot = resolve(import.meta.dirname, 'fixtures/puzzle-inventory-fixture');
const fixture = {
  manifest: parse(await readFile(resolve(fixtureRoot, 'game.yaml'), 'utf8')),
  scenes: parse(await readFile(resolve(fixtureRoot, 'content/scenes.yaml'), 'utf8')),
};
const rootsRoot = resolve(import.meta.dirname, '../games/roots-adventures');
const rootsManifest = parse(await readFile(resolve(rootsRoot, 'game.yaml'), 'utf8'));
const roots = { manifest: rootsManifest, scenes: parse(await readFile(resolve(rootsRoot, rootsManifest.content[0]), 'utf8')) };

test('static registry lists localized story metadata without embedding game identifiers in menu logic', async () => {
  const registry = new StaticGameRegistry([fixture, roots]);
  assert.equal((await registry.getGame(fixture.manifest.id)).manifest.id, fixture.manifest.id);
  assert.equal(await registry.getGame('missing-game'), null);
  assert.deepEqual((await registry.listStoryCards()).map((story) => story.gameId).sort(), [fixture.manifest.id, roots.manifest.id].sort());
});

test('registry rejects duplicate identifiers instead of silently overriding a game', () => {
  assert.throws(() => new StaticGameRegistry([fixture, structuredClone(fixture)]), /Duplicate registered gameId/);
});
