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
  assert.equal(manifest.draft, false, 'act I is public: it sits on the main screen next to Roots');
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

  const atSessionOne = walkTo(spared, 'ER_SCENE_ACT1_CH1_S3_SESSION');
  const atChapterTwo = choose(atSessionOne, 'blood');
  assert.equal(atChapterTwo.sceneId, 'ER_SCENE_ACT1_CH2_S1_ADMISSION', 'chapter I hands over to chapter II');

  const atWard = walkTo(atChapterTwo, 'ER_SCENE_ACT1_CH2_S2_WARD');
  assert.equal(buildSceneView(game, 'ER_SCENE_ACT1_CH2_S2_WARD', 'ru', atWard.state).choices.length, 4);

  const atTheatre = walkTo(atWard, 'ER_SCENE_ACT1_CH2_S3_OP');
  assert.equal(buildSceneView(game, 'ER_SCENE_ACT1_CH2_S3_OP', 'ru', atTheatre.state).choices.length, 4);
  const stabilised = walkTo(atTheatre, 'ER_SCENE_ACT1_CH2_S3_OP_END');
  assert.equal(buildSceneView(game, 'ER_SCENE_ACT1_CH2_S3_OP_END', 'ru', stabilised.state).choices.length, 3);

  const atServerHall = walkTo(stabilised, 'ER_SCENE_ACT1_CH3_S2_HEART');
  assert.equal(atServerHall.state.flags.ER_FLAG_STORY_STABILIZER, true);
  assert.match(buildSceneView(game, 'ER_SCENE_ACT1_CH3_S2_HEART', 'ru', atServerHall.state).text, /стабилизатор держит/);
  assert.equal(atServerHall.state.flags.ER_FLAG_STORY_SIGNAL_FOUND, true, 'the container log is read on this path');

  const atSterilisation = walkTo(atServerHall, 'ER_SCENE_ACT1_CH3_S3_STERILIZATION');
  assert.equal(atSterilisation.state.flags.ER_FLAG_TRUST_PHANTOM_BROKEN, true);
  assert.match(buildSceneView(game, 'ER_SCENE_ACT1_CH3_S3_STERILIZATION', 'ru', atSterilisation.state).text, /Фантом кричит/);

  const actEnd = walkTo(atSterilisation, 'ER_SCENE_ACT1_CH3_END_ACT1');
  assert.equal(actEnd.status, 'completed');
  assert.equal(actEnd.state.flags.ER_FLAG_ITEM_BUTTERFLY_LOST, false, 'the amber box stayed closed on this path');
  assert.deepEqual(sceneOptions(scenes[actEnd.sceneId]), []);
  assert.equal(buildSceneView(game, 'ER_SCENE_ACT1_CH3_END_ACT1', 'ru', actEnd.state).endingLabel, 'КОНЕЦ АКТА I · ПРИЗМА');
});

test('the open ending is reachable from the session and the presentation fields are exposed', () => {
  const view = buildSceneView(game, manifest.entryPoint, 'ru');
  assert.equal(view.skin, 'archive');
  assert.equal(view.glitch, true);
  assert.equal(view.ledgerLabel, 'Архив');
  assert.equal(view.genre, 'Интерактивная история · киберпанк');
  assert.equal(view.musicTheme, 'white-room');
  const ending = scenes.ER_SCENE_ACT1_CH3_END_ACT1;
  assert.equal(ending.endingKind, 'open');
  assert.equal(buildSceneView(game, 'ER_SCENE_ACT1_CH3_END_ACT1', 'en').endingLabel, 'END OF ACT I · PRISM');
  assert.equal(buildSceneView(game, 'ER_SCENE_ACT1_CH3_END_ACT1', 'en').text.startsWith('She wakes in someone'), true);
  assert.equal(view.endingLabel, undefined, 'the label belongs to the ending scene, not to every card');
});

test('the main screen lists both stories with their own skins', () => {
  const registry = new StaticGameRegistry([game, rootsGame]);
  const cards = registry.listStoryCards();
  assert.deepEqual(cards.map((card) => card.gameId).sort(), ['echo-requiem', 'roots-adventures']);
  const echo = cards.find((card) => card.gameId === 'echo-requiem');
  const roots = cards.find((card) => card.gameId === 'roots-adventures');
  assert.equal(echo.skin, 'archive');
  assert.equal(echo.ageRating, '18+');
  assert.equal(echo.cover, 'ER_ENV_WHITE_ROOM');
  assert.equal(roots.skin, 'book');
  assert.equal(roots.ageRating, '18+');
});

test('act I keeps its promised breadth: every chapter, enough refusals, one act ending', () => {
  const scenes = Object.values(game.scenes);
  const chapterOf = (id) => scenes.filter((scene) => scene === game.scenes[id])[0];
  const chapters = new Set(Object.keys(game.scenes).map((id) => id.match(/CH(\d)_/)?.[1]).filter(Boolean));
  assert.deepEqual([...chapters].sort(), ['0', '1', '2', '3'], 'all four chapters of act I exist');
  const endings = scenes.filter((scene) => scene.endingKind);
  const refusals = endings.filter((scene) => scene.endingKind !== 'open');
  assert.ok(refusals.length >= 15, `act I needs at least 15 refusals, found ${refusals.length}`);
  const actEnd = game.scenes.ER_SCENE_ACT1_CH3_END_ACT1;
  assert.equal(actEnd.endingKind, 'open');
  assert.ok(actEnd.endingLabel?.ru && actEnd.endingLabel?.en, 'the act ending carries a localized label');
  assert.equal(manifest.checkpoints.length, 10);
  for (const id of manifest.checkpoints) assert.equal(game.scenes[id].checkpoint, true, `${id} is a real checkpoint`);
  assert.equal(chapterOf('ER_SCENE_ACT1_CH3_END_ACT1'), actEnd);
});

test('the player treats a declared ending as an ending, not only the legacy no-place rule', async () => {
  const source = await readFile(resolve(import.meta.dirname, '../apps/player/src/app.js'), 'utf8');
  assert.match(source, /function isEndingScene\(node\) \{/, 'the ending check must be a named helper');
  assert.match(source, /Boolean\(node\.endingKind\) \|\| !node\.place/, 'the check must accept an explicit endingKind and keep the legacy fallback');
  assert.match(source, /if \(isEndingScene\(node\)\) renderEnding\(currentScene\);/, 'a swipe on an ending card must open the ending screen');
  assert.match(source, /if \(sceneFor\(destination\)\?\.endingKind\)/, 'arriving at an ending must open the ending screen without a swipe');
  assert.match(source, /if \(sceneFor\(validId\)\?\.endingKind\) renderEnding\(validId\);/, 'resuming a save that sits on an ending must open the ending screen');
});

test('explanations live in the prose, not as captions, and every chapter states a goal', () => {
  for (const [id, scene] of Object.entries(game.scenes)) {
    if (!scene.choices) continue;
    assert.ok(scene.text.ru.trim().length >= 140, `${id} needs enough prose to justify its options`);
    assert.ok(scene.text.en.trim().length >= 140, `${id}.en needs enough prose to justify its options`);
    for (const option of scene.choices) {
      assert.equal(option.hint, undefined, `${id}.${option.id} must not carry a caption; the reason belongs to the scene text`);
    }
  }
  const chaptersWithGoal = new Set();
  for (const [id, scene] of Object.entries(game.scenes)) {
    if (!scene.objective) continue;
    assert.ok(scene.objective.ru && scene.objective.en, `${id}.objective must be localized`);
    chaptersWithGoal.add(id.match(/CH(\d)_/)?.[1]);
  }
  assert.deepEqual([...chaptersWithGoal].sort(), ['0', '1', '2', '3'], 'each chapter states what she is trying to do');
  assert.equal(buildSceneView(game, 'ER_SCENE_ACT1_CH2_S2_WARD', 'ru').objective, 'Найти в палате 404 то, что ведёт дальше');
});

test('player code never reads a binding before it is initialised', async () => {
  const raw = await readFile(resolve(import.meta.dirname, '../apps/player/src/app.js'), 'utf8');
  // Blank out string and template bodies so prose like "book-stage" is not mistaken for an identifier.
  const source = raw.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, (match) => match[0] + match[0].repeat(match.length - 2) + match[0]);
  const lines = source.split('\n');
  const starts = [];
  lines.forEach((line, index) => {
    if (/^(async\s+)?function\s+\w+\s*\(/.test(line)) starts.push(index);
  });
  const problems = [];
  starts.forEach((start, i) => {
    const end = i + 1 < starts.length ? starts[i + 1] : lines.length;
    const body = lines.slice(start, end).join('\n');
    // Only function-level bindings are checked: they are the ones the render path touches first.
    for (const decl of body.matchAll(/^  const\s+([A-Za-z_$][\w$]*)\s*=/gm)) {
      const name = decl[1];
      const declaredAt = decl.index;
      const earlierBindings = [...body.matchAll(new RegExp(`\\b(?:const|let|var|function)\\s+${name.replace(/\$/g, '\\$')}\\b`, 'g'))]
        .filter((m) => m.index < declaredAt);
      if (earlierBindings.length) continue;
      const uses = [...body.matchAll(new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}(?![\\w$])`, 'g'))]
        .map((m) => m.index)
        .filter((index) => index < declaredAt);
      if (uses.length) problems.push(`${lines[start].trim()} reads "${name}" before declaring it`);
    }
  });
  assert.deepEqual(problems, [], 'a const is used before its declaration, which throws at render time');
});

// A tiny DOM shim lets the page builder run for real, so render-time crashes surface in tests
// instead of on a blank screen in the browser.
function fakeElement(tag) {
  const element = {
    tag,
    className: '',
    textContent: '',
    children: [],
    attributes: {},
    style: { setProperty() {} },
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {} },
    append(...nodes) { element.children.push(...nodes); },
    replaceChildren(...nodes) { element.children = [...nodes]; },
    setAttribute(name, value) { element.attributes[name] = String(value); },
    getAttribute(name) { return element.attributes[name] ?? null; },
    addEventListener() {},
    focus() {},
  };
  return element;
}

function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} is missing from the player`);
  let depth = 0;
  for (let index = source.indexOf('{', start); index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  throw new Error(`unbalanced braces in ${name}`);
}

test('the choice ring is a grid overlay with one area per swipe side', async () => {
  const css = await readFile(resolve(import.meta.dirname, '../apps/player/src/gameplay.css'), 'utf8');
  const ring = css.slice(css.indexOf('.choice-ring{'), css.indexOf('.choice-note{'));
  assert.match(ring, /display:grid/, 'the ring must lay its notes out itself');
  assert.match(ring, /grid-template-areas:\s*"top top top"\s*"left middle right"\s*"bottom bottom bottom"/, 'the ring needs a top, left, right and bottom area');
  for (const side of ['left', 'right', 'up', 'down']) {
    const area = { left: 'left', right: 'right', up: 'top', down: 'bottom' }[side];
    assert.match(css, new RegExp(`\\.choice-${side}\\{[^}]*grid-area:${area}`), `choice-${side} must sit in the ${area} area`);
  }
});

test('every scene renders a page without throwing', async () => {
  const source = await readFile(resolve(import.meta.dirname, '../apps/player/src/app.js'), 'utf8');
  const local = (value) => (value && typeof value === 'object' ? value.ru ?? value.en ?? '' : String(value ?? ''));
  const labels = new Proxy({}, { get: () => '' });
  const factory = new Function(
    'document', 'sceneFor', 'sceneIds', 'local', 'L', 'artFor', 'activeObjective',
    `${extractFunction(source, 'buildPage')}\nreturn buildPage;`,
  );
  const buildPage = factory({ createElement: fakeElement }, (id) => scenes[id], () => Object.keys(scenes), local, () => labels, () => '', '');
  for (const [id, scene] of Object.entries(scenes)) {
    const page = buildPage(id);
    assert.equal(page.className, 'story-leaf', `${id} did not produce a leaf`);
    const body = page.children[0].children.find((child) => child.className === 'page-body');
    assert.ok(body, `${id} produced no page body`);
    const goal = body.children.find((child) => child.className === 'page-objective');
    if (scene.objective) assert.ok(goal, `${id} has an objective but no goal line in the card`);
    else assert.equal(goal, undefined, `${id} shows a goal line without an objective`);
  }
});

test('choices sit on the side you swipe towards and the goal lives inside the card', async () => {
  const source = await readFile(resolve(import.meta.dirname, '../apps/player/src/app.js'), 'utf8');
  assert.match(source, /function optionPositions\(count\)/, 'choice placement must be a named helper');
  assert.match(source, /return \['left', 'up', 'right'\];/, 'three options go left, up and right');
  assert.match(source, /return \['left', 'right'\];/, 'two options go left and right');
  assert.doesNotMatch(source, /option-rail/, 'the caption rail must be gone');
  assert.doesNotMatch(source, /option-hint/, 'per-choice captions must be gone');
  assert.match(source, /className = `choice-note choice-\$\{positions\[index\]\}`/, 'each option renders as a note on its own side');
  assert.match(source, /goal\.className = 'page-objective'/, 'the goal must be rendered inside the card');
});
