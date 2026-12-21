import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { validateData } from '../tooling/content-check/validate-package.js';
import { buildSceneView, continueScene, createSession, selectChoice, validateGame } from '../packages/runtime-domain/src/index.ts';

const root = resolve(import.meta.dirname, '../games/puzzle-inventory-fixture');
const manifest = parse(await readFile(resolve(root, 'game.yaml'), 'utf8'));
const scenes = parse(await readFile(resolve(root, 'content/scenes.yaml'), 'utf8'));
const game = { manifest, scenes };

test('independent puzzle and inventory game passes the shared package contract', async () => {
  assert.deepEqual(await validateData({ gameId: manifest.id, gameRoot: root, manifest, scenes }), []);
  await stat(resolve(root, manifest.assets[0].path));
});

test('unknown capabilities fail validation with an explicit diagnostic', () => {
  const invalid = structuredClone(game);
  invalid.manifest.capabilities.push('combat.unknown');
  assert.ok(validateGame(invalid).includes('unknown capability: combat.unknown'));
});

test('declarative puzzle conditions and inventory/stat effects execute deterministically', () => {
  const start = createSession(game, 'fixture-session');
  const withKey = selectChoice(game, start, 'left');
  assert.equal(withKey.ok, true);
  assert.deepEqual(start.state.inventory, [], 'transition never mutates the prior state');
  if (!withKey.ok) return;
  assert.deepEqual(withKey.session.state.inventory, ['key']);
  const studied = selectChoice(game, withKey.session, 'left');
  assert.equal(studied.ok, true);
  if (!studied.ok) return;
  assert.equal(studied.session.sceneId, 'gate');
  assert.equal(studied.session.state.flags['clue-known'], true);
  assert.equal(studied.session.state.stats.insight, 1);
  assert.equal(studied.session.checkpoint, 'gate');
  const opened = selectChoice(game, studied.session, 'left');
  assert.equal(opened.ok, true);
  if (!opened.ok) return;
  assert.equal(opened.session.sceneId, 'treasure');
  assert.equal(opened.session.state.inventory.includes('key'), false);
  assert.equal(opened.session.state.flags['gate-open'], true);
  assert.equal(opened.session.status, 'completed');
  assert.deepEqual(opened.session.history, [{ sceneId: 'gate', choiceId: 'left' }]);
});

test('unmet conditions deny a choice without changing the session', () => {
  const first = selectChoice(game, createSession(game, 'locked'), 'left');
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const skipped = selectChoice(game, first.session, 'right');
  assert.equal(skipped.ok, true);
  if (!skipped.ok) return;
  const unavailable = selectChoice(game, skipped.session, 'left');
  assert.deepEqual(unavailable, { ok: false, reason: 'unavailable-choice' });
  assert.equal(skipped.session.sceneId, 'gate');
  assert.equal(skipped.session.state.stats.insight, 0);
});

test('session view uses manifest fallback localization and continuation is constrained', () => {
  const session = createSession(game, 'view');
  const view = buildSceneView(game, 'start', 'fr', session.state);
  assert.equal(view.title, 'A locked room');
  assert.equal(view.choices.length, 2);
  assert.equal(continueScene(game, session).ok, false);
});
