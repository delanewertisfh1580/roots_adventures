import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME_ID, SAVE_VERSION, storageKeys, readProgress, writeProgress, readChoiceHistory, recordKeyChoice, clearChoiceHistory } from '../src/persistence.js';
import { story, checkpoints } from '../src/story.js';
import { readFileSync } from 'node:fs';

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

test('versioned progress round-trips and isolates game IDs', () => {
  const storage = new MemoryStorage();
  const progress = { gameId: GAME_ID, version: SAVE_VERSION, checkpoint: checkpoints[2], lastScene: 'c07' };
  assert.equal(writeProgress(storage, progress, checkpoints), true);
  assert.deepEqual(readProgress(storage, story, checkpoints), progress);
  assert.equal(readProgress(storage, story, checkpoints, 'another-game'), null);
  assert.notEqual(storageKeys().progress, storageKeys('another-game').progress);
});

test('legacy checkpoint migrates safely to the versioned save format', () => {
  const storage = new MemoryStorage();
  storage.setItem('roots-adventures-checkpoint-v1', JSON.stringify({ checkpoint: checkpoints[1] }));
  assert.deepEqual(readProgress(storage, story, checkpoints), {
    gameId: GAME_ID, version: SAVE_VERSION, checkpoint: checkpoints[1], lastScene: checkpoints[1],
  });
  assert.ok(storage.getItem(storageKeys().progress));
});

test('corrupt, obsolete, and invalid saves do not become active progress', () => {
  const storage = new MemoryStorage();
  storage.setItem(storageKeys().progress, '{broken');
  assert.equal(readProgress(storage, story, checkpoints), null);
  assert.equal(writeProgress(storage, { gameId: GAME_ID, version: 999, checkpoint: checkpoints[0], lastScene: checkpoints[0] }, checkpoints), false);
  storage.setItem(storageKeys().progress, JSON.stringify({ gameId: GAME_ID, version: SAVE_VERSION, checkpoint: 'missing', lastScene: 'missing' }));
  assert.equal(readProgress(storage, story, checkpoints), null);
});

test('only explicitly marked pivotal choices are recorded and localized at display time', () => {
  const storage = new MemoryStorage();
  assert.equal(recordKeyChoice(storage, story, 'c01', 'left'), true);
  assert.equal(recordKeyChoice(storage, story, 'c02', 'left'), false);
  assert.equal(recordKeyChoice(storage, story, 'c01', 'invalid'), false);
  assert.deepEqual(readChoiceHistory(storage), [{ sceneId: 'c01', choiceId: 'left' }]);
  assert.equal(story.c01.left.text.en.length > 0, true);
  assert.equal(clearChoiceHistory(storage), true);
  assert.deepEqual(readChoiceHistory(storage), []);
});

test('published HTML and app retain the shell selectors and book gameplay contract', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8') + readFileSync(new URL('../src/gameplay.css', import.meta.url), 'utf8');
  assert.match(html, /href="\.\/src\/style\.css\?v=/);
  assert.match(html, /script type="module" src="\.\/src\/app\.js\?v=/);
  for (const id of ['app', 'screen-reader-status', 'audio-warning', 'brand-home', 'brand-title', 'brand-tag', 'language-toggle', 'sound-toggle']) {
    assert.match(html, new RegExp(`id="${id}"`), `index.html must provide #${id}`);
  }
  for (const selector of ['#app', '#screen-reader-status', '#audio-warning', '#brand-home', '#brand-title', '#brand-tag', '#language-toggle', '#sound-toggle']) {
    assert.ok(app.includes(`'${selector}'`) || app.includes(`"${selector}"`), `app must use ${selector}`);
  }
  for (const className of ['.chapter-book-screen', '.ledger-overlay', '.story-leaf', '.decision-note', '.ending-view', '.home-view']) {
    assert.ok(css.includes(className), `stylesheet must define ${className}`);
  }
  assert.match(app, /ArrowLeft:[\s\S]*ArrowRight:[\s\S]*ArrowUp:[\s\S]*ArrowDown:/);
  assert.match(app, /recordKeyChoice\(storage, story, currentScene, record, GAME_ID\)/);
  assert.match(app, /class="home-action home-action-primary story-bookmark" id="open-book"/);
  assert.match(app, /document\.querySelector\('#open-book'\)\.addEventListener\('click', \(\) => openChapterBook\(checkpoints\[0\], true\)\)/);
  assert.match(app, /tab\.addEventListener\('click', \(\) => selectCheckpoint\(id\)\)/);
  assert.match(app, /page\.querySelector\('#checkpoint-excerpt'\)\.textContent = local\(node\.text\)/);
  assert.match(app, /setHeader\(\);\s*renderHome\(\);/);
  assert.doesNotMatch(app, /setHeader\(\);\s*openChapterBook\(/);
  assert.match(css, /\.story-bookmark/);
  assert.match(css, /\.chapter-book-screen\.is-arriving \.chapter-turn\{visibility:visible\}/);
  assert.match(app, /id="resume-story"/);
  assert.doesNotMatch(app, /import\s+['"]\.\/style\.css['"]/); // Styles are linked in HTML; browsers do not natively load CSS as a JS module.
});
