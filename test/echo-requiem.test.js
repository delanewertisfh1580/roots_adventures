import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { validateData } from '../tooling/content-check/validate-package.js';
import { StaticGameRegistry } from '../packages/game-registry/src/catalog.ts';
import { buildSceneView, createSession, sceneOptions, selectChoice } from '../packages/runtime-domain/src/index.ts';

const root = resolve(import.meta.dirname, '../games/echo-requiem');
const manifest = parse(await readFile(resolve(root, 'game.yaml'), 'utf8'));
const scenes = Object.fromEntries((await Promise.all(manifest.content.map(async (file) => [file, parse(await readFile(resolve(root, file), 'utf8'))]))).flatMap(([, content]) => Object.entries(content)));
const game = { manifest, scenes };

const rootsManifest = parse(await readFile(resolve(import.meta.dirname, '../games/roots-adventures/game.yaml'), 'utf8'));
const rootsScenes = Object.fromEntries((await Promise.all(rootsManifest.content.map(async (file) => [file, parse(await readFile(resolve(import.meta.dirname, '../games/roots-adventures', file), 'utf8'))]))).flatMap(([, content]) => Object.entries(content)));
const rootsGame = { manifest: rootsManifest, scenes: rootsScenes };

function targets(scene) {
  return [...sceneOptions(scene).map((option) => option.choice.to), scene.next].filter(Boolean);
}

test('the echo-requiem package passes schema, graph, localization and asset checks', async () => {
  assert.deepEqual(await validateData({ gameId: manifest.id, gameRoot: root, manifest, scenes }), []);
  assert.equal(manifest.draft, true, 'the story stays a draft until release');
  assert.equal(manifest.skin, 'archive');
  assert.equal(manifest.glitch, true);
  assert.deepEqual(manifest.locales, ['ru', 'en']);
});

test('every scene is reachable, every branch terminates and every ending has its own title', () => {
  const reached = new Set([manifest.entryPoint]);
  const pending = [manifest.entryPoint];
  while (pending.length) {
    const scene = scenes[pending.pop()];
    for (const target of targets(scene)) if (!reached.has(target)) { reached.add(target); pending.push(target); }
  }
  assert.equal(reached.size, Object.keys(scenes).length);
  for (const [id, scene] of Object.entries(scenes)) {
    if (scene.endingKind) continue;
    assert.ok(targets(scene).length > 0, `${id} must continue or end`);
  }
  const endings = Object.values(scenes).filter((scene) => scene.endingKind);
  assert.ok(endings.length >= 3, 'the slice exposes two refusals and one open ending');
  const titles = endings.map((scene) => scene.title.ru);
  assert.equal(new Set(titles).size, titles.length, 'endings must be distinguishable');
});

test('declared flags are both set and read, so every consequence is reachable', () => {
  const declared = Object.keys(manifest.initialState.flags);
  const written = new Set();
  const read = new Set();
  for (const scene of Object.values(scenes)) {
    for (const option of sceneOptions(scene)) {
      for (const effect of option.choice.effects ?? []) if ('setFlag' in effect) written.add(effect.setFlag.id);
      for (const condition of option.choice.when ?? []) if ('flag' in condition) read.add(condition.flag.id);
    }
    for (const variant of scene.variants ?? []) {
      for (const condition of variant.when ?? []) if ('flag' in condition) read.add(condition.flag.id);
    }
  }
  for (const flag of declared) {
    assert.ok(written.has(flag), `${flag} is declared but never set`);
    assert.ok(read.has(flag), `${flag} is declared but never read`);
  }
});

test('multi-choice, state variants and key-choice history work on the real graph', () => {
  const session = createSession(game, 'echo-walk');
  assert.equal(session.sceneId, 'ER_SCENE_ACT1_CH0_S1_WAKE');
  assert.equal(buildSceneView(game, session.sceneId, 'ru').choices.length, 0, 'the wake scene continues without options');

  const choose = (from, choiceId) => {
    const result = selectChoice(game, from, choiceId);
    assert.equal(result.ok, true, `expected ${choiceId} to work in ${from.sceneId}`);
    return result.session;
  };
  /** Follows `next` links without inventing options. */
  const forward = (from) => {
    const scene = scenes[from.sceneId];
    assert.ok(scene.next, `${from.sceneId} must continue`);
    return { ...from, sceneId: scene.next, state: { ...from.state, visited: [...from.state.visited, scene.next] } };
  };
  /** Walks to a target scene using the first available option. */
  const walkTo = (from, target) => {
    let current = from;
    for (let step = 0; step < 40; step += 1) {
      if (current.sceneId === target) return current;
      const view = buildSceneView(game, current.sceneId, 'ru', current.state);
      current = view.choices.length ? choose(current, view.choices[0].id) : forward(current);
    }
    throw new Error(`did not reach ${target}`);
  };

  const atWindow = forward(session);
  assert.equal(atWindow.sceneId, 'ER_SCENE_ACT1_CH0_S1_WINDOW');
  assert.equal(buildSceneView(game, atWindow.sceneId, 'ru').choices.length, 3);
  const withRabbit = choose(atWindow, 'rabbit');
  assert.equal(withRabbit.state.flags.ER_FLAG_ITEM_RABBIT_TAKEN, true);
  assert.deepEqual(selectChoice(game, withRabbit, 'sideways'), { ok: false, reason: 'no-transition' });

  const atMirror = walkTo(withRabbit, 'ER_SCENE_ACT1_CH0_S3_MIRROR');
  const mirrorBefore = buildSceneView(game, 'ER_SCENE_ACT1_CH0_S3_MIRROR', 'ru', atMirror.state);
  assert.match(mirrorBefore.text, /Кролик в руках тёплый/, 'the rabbit variant wins');
  assert.equal(mirrorBefore.choices.length, 3);

  const mirrored = choose(atMirror, 'hand');
  assert.deepEqual(mirrored.history, [{ sceneId: 'ER_SCENE_ACT1_CH0_S3_MIRROR', choiceId: 'hand' }]);
  assert.equal(mirrored.state.flags.ER_FLAG_STORY_MIRROR_SEEN, true);
  assert.equal(mirrored.state.flags.ER_FLAG_STORY_ILLUSION_BROKEN, true);
  assert.match(buildSceneView(game, 'ER_SCENE_ACT1_CH0_S3_MIRROR', 'ru', mirrored.state).text, /уже знает/, 'the seen variant wins over the rabbit variant');

  const atMorgue = walkTo(mirrored, 'ER_SCENE_ACT1_CH0_S5_MORGUE');
  assert.match(buildSceneView(game, 'ER_SCENE_ACT1_CH0_S5_MORGUE', 'ru', atMorgue.state).text, /пыль от разбитого стекла/);

  const atWhisperer = walkTo(atMorgue, 'ER_SCENE_ACT1_CH1_S2_WHISPERER');
  assert.equal(buildSceneView(game, 'ER_SCENE_ACT1_CH1_S2_WHISPERER', 'ru', atWhisperer.state).choices.length, 3);
  const spared = choose(atWhisperer, 'spare');
  assert.match(buildSceneView(game, 'ER_SCENE_ACT1_CH1_S2_AFTER', 'ru', spared.state).text, /идёт следом/);
  const killed = choose({ ...atWhisperer, state: { ...atWhisperer.state, flags: { ...atWhisperer.state.flags, ER_FLAG_MORAL_WHISPERER_SPARED: false } } }, 'finish');
  assert.match(buildSceneView(game, 'ER_SCENE_ACT1_CH1_S2_AFTER', 'ru', killed.state).text, /Теперь ты — смерть/);

  const ending = choose(walkTo(spared, 'ER_SCENE_ACT1_CH1_S3_SESSION'), 'blood');
  assert.equal(ending.sceneId, 'ER_SCENE_ACT1_CH1_CONTENT_END');
  assert.equal(ending.status, 'completed');
  assert.equal(sceneOptions(scenes.ER_SCENE_ACT1_CH1_CONTENT_END).length, 0);
});

test('the open ending is reachable from the session and the presentation fields are exposed', () => {
  const view = buildSceneView(game, manifest.entryPoint, 'ru');
  assert.equal(view.skin, 'archive');
  assert.equal(view.glitch, true);
  assert.equal(view.ledgerLabel, 'Архив');
  assert.equal(view.genre, 'Интерактивная история · киберпанк');
  assert.equal(view.musicTheme, 'white-room');
  const ending = scenes.ER_SCENE_ACT1_CH1_CONTENT_END;
  assert.equal(ending.endingKind, 'open');
  assert.equal(buildSceneView(game, 'ER_SCENE_ACT1_CH1_CONTENT_END', 'en').text.startsWith('Act I continues'), true);
});

test('drafts stay out of the public catalog while the package stays loadable', () => {
  const registry = new StaticGameRegistry([game, rootsGame]);
  const cards = registry.listStoryCards();
  assert.deepEqual(cards.map((card) => card.gameId), ['roots-adventures']);
  assert.equal(cards[0].skin, 'book');
  assert.equal(cards[0].ageRating, '18+');
});
