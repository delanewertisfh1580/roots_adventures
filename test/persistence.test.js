import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadGameSource } from '../packages/game-registry/src/index.ts';
import { PlayGame } from '../packages/runtime-application/src/index.ts';
import { LocalStorageProgressStore } from '../packages/browser-adapters/src/index.ts';

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}
const root = resolve(import.meta.dirname, '..');
const gameRoot = resolve(root, 'games/roots-adventures');
const game = loadGameSource({
  manifest: readFileSync(resolve(gameRoot, 'game.yaml'), 'utf8'),
  content: { 'content/scenes.yaml': readFileSync(resolve(gameRoot, 'content/scenes.yaml'), 'utf8') },
  assetPaths: readdirSync(resolve(gameRoot, 'assets')).map((file) => `assets/${file}`),
});

function setup() {
  const storage = new MemoryStorage();
  const store = new LocalStorageProgressStore(storage, {
    [game.manifest.id]: { specVersion: game.manifest.specVersion, contentVersion: game.manifest.contentVersion, initialState: game.manifest.initialState, scenes: game.scenes, checkpoints: game.manifest.checkpoints },
  });
  const app = new PlayGame({ getGame: async (id) => id === game.manifest.id ? game : null }, store);
  return { storage, store, app };
}

test('application saves and resumes game-owned progress', () => {
  const { store, app } = setup();
  assert.equal(app.save(game, 'c01'), true);
  assert.equal(app.save(game, 'c08'), true);
  assert.deepEqual(store.read(game.manifest.id), {
    gameId: game.manifest.id,
    saveVersion: 1,
    runtimeVersion: 1,
    specVersion: game.manifest.specVersion,
    contentVersion: game.manifest.contentVersion,
    checkpoint: 'c01',
    lastScene: 'c08',
    state: { flags: {}, stats: {}, inventory: [], visited: ['c01', 'c08'] },
    history: [],
  });
  assert.equal(app.continue(game), 'c08');
});

test('incompatible content versions are rejected instead of migrated', () => {
  const { storage, store } = setup();
  storage.setItem('roots:session:v1:roots-adventures:snapshot', JSON.stringify({
    gameId: game.manifest.id, saveVersion: 1, specVersion: game.manifest.specVersion, contentVersion: game.manifest.contentVersion - 1,
    checkpoint: game.manifest.checkpoints[0], lastScene: game.manifest.entryPoint,
    runtimeVersion: 1, state: { flags: {}, stats: {}, inventory: [], visited: [game.manifest.entryPoint] }, history: [],
  }));
  assert.equal(store.read(game.manifest.id), null);
  assert.equal(store.readStatus(game.manifest.id), 'incompatible');
});

test('key-choice history only records authored pivotal choices and can be cleared', () => {
  const { store, app } = setup();
  assert.equal(app.save(game, 'c01'), true);
  assert.equal(app.recordChoice(game, 'c01', 'left'), true);
  assert.deepEqual(store.readChoices(game.manifest.id), [{ sceneId: 'c01', choiceId: 'left' }]);
  assert.equal(app.recordChoice(game, 'c02', 'left'), true);
  assert.deepEqual(store.readChoices(game.manifest.id), [{ sceneId: 'c01', choiceId: 'left' }]);
  assert.equal(app.clearHistory(game), true);
  assert.deepEqual(store.readChoices(game.manifest.id), []);
});
