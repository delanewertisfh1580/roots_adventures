import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { PlayGame } from '../packages/runtime-application/src/index.ts';
import { LocalStorageProgressStore } from '../packages/browser-adapters/src/index.ts';

class MemoryStorage { values = new Map(); getItem(key) { return this.values.get(key) ?? null; } setItem(key, value) { this.values.set(key, String(value)); } removeItem(key) { this.values.delete(key); } }
const fixtureRoot = resolve(import.meta.dirname, 'fixtures/puzzle-inventory-fixture');
const game = {
  manifest: parse(await readFile(resolve(fixtureRoot, 'game.yaml'), 'utf8')),
  scenes: parse(await readFile(resolve(fixtureRoot, 'content/scenes.yaml'), 'utf8')),
};

test('application catalog exposes localized metadata, status and entry point', async () => {
  const store = new LocalStorageProgressStore(new MemoryStorage(), {});
  const app = new PlayGame({ getGame: async () => game, listGames: async () => [game] }, store);
  const cards = await app.listStories();
  assert.equal(cards[0].gameId, game.manifest.id);
  assert.equal(cards[0].status, 'available');
  assert.equal(cards[0].entryPoint, 'start');
  assert.equal(cards[0].musicTheme, game.manifest.musicTheme);
  assert.equal((await app.getStoryDetails(game.manifest.id, 'ru')).title, 'Демонстрация головоломки и инвентаря');
});

test('compatibility save command seeds manifest-declared initial flags and stats', () => {
  const storage = new MemoryStorage();
  const store = new LocalStorageProgressStore(storage, { [game.manifest.id]: {
    specVersion: game.manifest.specVersion, contentVersion: game.manifest.contentVersion,
    initialState: game.manifest.initialState, scenes: game.scenes, checkpoints: game.manifest.checkpoints,
  } });
  const app = new PlayGame({ getGame: async () => game, listGames: async () => [game] }, store);
  assert.equal(app.save(game, 'start'), true);
  assert.deepEqual(store.read(game.manifest.id).state, { flags: { 'clue-known': false, 'gate-open': false }, stats: { insight: 0 }, inventory: [], visited: ['start'] });
});

test('session save captures state, visited scenes, checkpoint and pivotal-choice history', () => {
  const storage = new MemoryStorage();
  const store = new LocalStorageProgressStore(storage, { [game.manifest.id]: {
    specVersion: game.manifest.specVersion, contentVersion: game.manifest.contentVersion,
    initialState: game.manifest.initialState, scenes: game.scenes, checkpoints: game.manifest.checkpoints,
  } });
  const app = new PlayGame({ getGame: async () => game, listGames: async () => [game] }, store);
  let session = app.startSession(game, 'fixture');
  for (const direction of ['left', 'left', 'left']) {
    const result = app.selectChoice(game, session, direction);
    assert.equal(result.ok, true);
    if (result.ok) session = result.session;
  }
  assert.equal(app.saveSession(game, session), true);
  const resumed = app.resumeSession(game, 'fixture');
  assert.equal(resumed.sceneId, 'treasure');
  assert.equal(resumed.status, 'completed');
  assert.equal(resumed.state.flags['gate-open'], true);
  assert.deepEqual(resumed.state.inventory, []);
  assert.deepEqual(app.getHistory(game.manifest.id), [{ sceneId: 'gate', choiceId: 'left' }]);
  const restarted = app.restartSession(game, 'fixture');
  assert.equal(restarted.sceneId, 'start');
  assert.deepEqual(app.getHistory(game.manifest.id), []);
  assert.deepEqual(store.read(game.manifest.id).state, { flags: { 'clue-known': false, 'gate-open': false }, stats: { insight: 0 }, inventory: [], visited: ['start'] });
});
