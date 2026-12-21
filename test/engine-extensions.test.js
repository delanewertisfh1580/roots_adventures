import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendKeyChoice,
  buildSceneView,
  createProgress,
  createSession,
  findSceneOption,
  isValidProgress,
  sceneOptions,
  selectChoice,
  validateGame,
} from '../packages/runtime-domain/src/index.ts';

const manifest = {
  id: 'extension-fixture',
  specVersion: 1,
  contentVersion: 1,
  title: { ru: 'Фикстура', en: 'Fixture' },
  summary: { ru: 'Сводка', en: 'Summary' },
  subtitle: { ru: 'Подзаголовок', en: 'Subtitle' },
  cover: 'cover',
  musicTheme: 'ambient',
  skin: 'archive',
  glitch: true,
  ledgerLabel: { ru: 'Архив', en: 'Archive' },
  genre: { ru: 'Киберпанк', en: 'Cyberpunk' },
  ageRating: '18+',
  locales: ['ru', 'en'],
  fallbackLocale: 'ru',
  entryPoint: 'start',
  checkpoints: ['start'],
  capabilities: [
    'localization',
    'narrative.branching',
    'narrative.checkpoints',
    'narrative.key-choice-history',
    'narrative.endings',
    'narrative.multi-choice',
    'narrative.state-variants',
    'puzzle.exploration',
    'presentation.skins',
  ],
  initialState: { flags: { seen: false, spared: false } },
  content: ['content/scenes.yaml'],
  assets: [{ id: 'cover', path: 'assets/cover.svg', mediaType: 'image/svg+xml' }],
};

const scenes = {
  start: {
    title: { ru: 'Старт', en: 'Start' },
    text: { ru: 'Базовый текст', en: 'Base text' },
    checkpoint: true,
    keyChoice: true,
    imageAsset: 'cover',
    musicTheme: 'karma',
    variants: [
      { when: [{ flag: { id: 'spared', equals: true } }], text: { ru: 'Пощадила', en: 'Spared' }, title: { ru: 'Иначе', en: 'Otherwise' } },
      { when: [{ flag: { id: 'seen', equals: true } }], text: { ru: 'Уже видела', en: 'Seen already' } },
    ],
    choices: [
      { id: 'mercy', text: { ru: 'Пощадить', en: 'Spare' }, to: 'mid', effects: [{ setFlag: { id: 'spared', value: true } }] },
      { id: 'kill', text: { ru: 'Добить', en: 'Finish' }, to: 'mid' },
      { id: 'look', text: { ru: 'Осмотреться', en: 'Look' }, to: 'mid', effects: [{ setFlag: { id: 'seen', value: true } }] },
      { id: 'run', text: { ru: 'Бежать', en: 'Run' }, to: 'escape', when: [{ flag: { id: 'spared', equals: true } }] },
    ],
  },
  mid: {
    title: { ru: 'Середина', en: 'Middle' },
    text: { ru: 'Продолжение', en: 'Continuation' },
    left: { text: { ru: 'Дальше', en: 'Onward' }, to: 'finish' },
    right: { text: { ru: 'Назад', en: 'Back' }, to: 'start' },
  },
  escape: {
    title: { ru: 'Побег', en: 'Escape' },
    text: { ru: 'Конец', en: 'End' },
    endingKind: 'alternative',
  },
  finish: {
    title: { ru: 'Финал', en: 'Finale' },
    text: { ru: 'Финал', en: 'Finale' },
    endingKind: 'open',
  },
};

const game = { manifest, scenes };

test('four-option scenes expose stable option ids and keep legacy scenes working', () => {
  const options = sceneOptions(scenes.start);
  assert.deepEqual(options.map((option) => option.id), ['mercy', 'kill', 'look', 'run']);
  assert.equal(findSceneOption(scenes.start, 'look')?.choice.to, 'mid');
  assert.equal(findSceneOption(scenes.mid, 'right')?.choice.to, 'start');
  assert.deepEqual(sceneOptions(scenes.escape), []);
});

test('a multi-choice transition applies effects, records the option id and marks endings', () => {
  const session = createSession(game, 'extension');
  const chosen = selectChoice(game, session, 'mercy');
  assert.equal(chosen.ok, true);
  if (!chosen.ok) return;
  assert.equal(chosen.session.sceneId, 'mid');
  assert.equal(chosen.session.state.flags.spared, true);
  assert.deepEqual(chosen.session.history, [{ sceneId: 'start', choiceId: 'mercy' }]);
  assert.deepEqual(session.state.flags, { seen: false, spared: false }, 'the previous session is never mutated');

  const fresh = createSession(game, 'extension-locked');
  assert.deepEqual(selectChoice(game, fresh, 'run'), { ok: false, reason: 'unavailable-choice' });
  assert.deepEqual(selectChoice(game, chosen.session, 'unknown'), { ok: false, reason: 'no-transition' });

  const finished = selectChoice(game, chosen.session, 'left');
  assert.equal(finished.ok, true);
  if (!finished.ok) return;
  assert.equal(finished.session.status, 'completed');
  assert.equal(finished.session.sceneId, 'finish');
});

test('variants resolve from state, first match wins and the scene itself is the fallback', () => {
  const base = buildSceneView(game, 'start', 'ru');
  assert.equal(base.text, 'Базовый текст');
  assert.equal(base.variantApplied, false);
  assert.equal(base.musicTheme, 'karma');
  assert.equal(base.skin, 'archive');
  assert.equal(base.glitch, true);
  assert.equal(base.ledgerLabel, 'Архив');
  assert.equal(base.genre, 'Киберпанк');

  const sparedState = { flags: { seen: true, spared: true }, stats: {}, inventory: [], visited: ['start'] };
  const spared = buildSceneView(game, 'start', 'ru', sparedState);
  assert.equal(spared.text, 'Пощадила');
  assert.equal(spared.title, 'Иначе');
  assert.equal(spared.variantApplied, true);

  const seenState = { flags: { seen: true, spared: false }, stats: {}, inventory: [], visited: ['start'] };
  assert.equal(buildSceneView(game, 'start', 'en', seenState).text, 'Seen already');
  assert.equal(buildSceneView(game, 'start', 'en').choices.length, 4);
  assert.deepEqual(buildSceneView(game, 'mid', 'ru').left, { text: 'Дальше', hint: '', to: 'finish', available: true });
});

test('history helpers accept both legacy directions and new option ids', () => {
  const legacy = appendKeyChoice([], 'mid', 'left', scenes.mid);
  assert.equal(legacy.length, 0, 'mid is not a key choice');
  const multi = appendKeyChoice([], 'start', 'mercy', scenes.start);
  assert.deepEqual(multi, [{ sceneId: 'start', choiceId: 'mercy' }]);
  assert.deepEqual(appendKeyChoice([], 'start', 'unknown', scenes.start), []);
});

test('saved progress accepts string choice ids and rejects unknown ones', () => {
  const progress = createProgress('extension-fixture', 1, 1, 'start', 'mid', { flags: { seen: false, spared: true }, stats: {}, inventory: [], visited: ['start', 'mid'] }, [{ sceneId: 'start', choiceId: 'mercy' }]);
  assert.equal(isValidProgress(progress, 'extension-fixture', 1, 1, scenes, ['start'], manifest.initialState), true);
  const legacyProgress = { ...progress, history: [{ sceneId: 'start', choiceId: 'left' }] };
  assert.equal(isValidProgress(legacyProgress, 'extension-fixture', 1, 1, scenes, ['start'], manifest.initialState), false, 'left is not an option of this scene');
  const unknown = { ...progress, history: [{ sceneId: 'start', choiceId: 'nope' }] };
  assert.equal(isValidProgress(unknown, 'extension-fixture', 1, 1, scenes, ['start'], manifest.initialState), false);
});

test('the shared validator accepts the extension fixture', () => {
  assert.deepEqual(validateGame(game), []);
});

test('validator rejects malformed multi-choice and variant declarations', () => {
  const broken = structuredClone(game);
  broken.scenes.start.choices = [
    { id: 'mercy', text: { ru: 'Раз', en: 'One' }, to: 'mid' },
    { id: 'mercy', text: { ru: 'Два', en: 'Two' }, to: 'mid' },
  ];
  broken.scenes.start.choices.push({ id: 'no-text', text: { ru: '', en: '' }, to: 'nowhere' });
  const errors = validateGame(broken);
  assert.ok(errors.some((error) => error.includes('id duplicates mercy')));
  assert.ok(errors.some((error) => error.includes('points to missing scene: nowhere')));
  assert.ok(errors.some((error) => error.includes('missing locale ru')));

  const mixed = structuredClone(game);
  mixed.scenes.start.left = { text: { ru: 'Лево', en: 'Left' }, to: 'mid' };
  mixed.scenes.start.right = { text: { ru: 'Право', en: 'Right' }, to: 'mid' };
  assert.ok(validateGame(mixed).some((error) => error.includes('must use either left/right or choices')));

  const noCapability = structuredClone(game);
  noCapability.manifest.capabilities = noCapability.manifest.capabilities.filter((capability) => capability !== 'narrative.multi-choice' && capability !== 'narrative.state-variants' && capability !== 'presentation.skins');
  const capabilityErrors = validateGame(noCapability);
  assert.ok(capabilityErrors.some((error) => error.includes('without narrative.multi-choice')));
  assert.ok(capabilityErrors.some((error) => error.includes('without narrative.state-variants')));
  assert.ok(capabilityErrors.some((error) => error.includes('manifest.skin requires presentation.skins')));

  const duplicateVariant = structuredClone(game);
  duplicateVariant.scenes.start.variants = [
    { when: [{ flag: { id: 'seen', equals: true } }], text: { ru: 'А', en: 'A' } },
    { when: [{ flag: { id: 'seen', equals: true } }], text: { ru: 'Б', en: 'B' } },
  ];
  assert.ok(validateGame(duplicateVariant).some((error) => error.includes('duplicates another variant')));

  const singleOption = structuredClone(game);
  singleOption.scenes.start.choices = [{ id: 'only', text: { ru: 'Один', en: 'One' }, to: 'mid' }];
  assert.ok(validateGame(singleOption).some((error) => error.includes('must contain 2 to 4 options')));
});
