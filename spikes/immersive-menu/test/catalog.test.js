import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { story as rootStoryGraph, keyChoiceScenes } from '../../../src/story.js';

const catalogText = await readFile(new URL('../src/catalog.yaml', import.meta.url), 'utf8');
const catalog = parse(catalogText);

test('the story bookmarks are data-driven and have unique IDs', () => {
  assert.equal(catalog.stories.length, 3);
  const ids = catalog.stories.map((story) => story.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('roots'));
});

test('every bookmark has its own art, chapter copy and musical motif', () => {
  for (const story of catalog.stories) {
    assert.ok(story.title);
    assert.ok(story.chapter);
    assert.ok(story.opening);
    assert.ok(story.background.endsWith('.jpg'));
    assert.ok(story.music.notes.length >= 4);
    assert.ok(story.music.bass.length >= 2);
  }
});

test('the integrated menu exposes chapter launch and a persistent travel ledger', async () => {
  const markup = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const source = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const styles = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(markup, /id="start-gameplay"/);
  assert.match(markup, /class="quill-icon"/);
  assert.match(styles, /\.open-statistics,.start-gameplay\{/);
  assert.match(source, /launch\.querySelector\('\.start-label'\)/);
  assert.match(markup, /id="statistics-panel"/);
  assert.match(markup, /stats-key-choices/);
  assert.doesNotMatch(markup, /stats-runs|stats-scenes|stats-choices|stats-chapters/);
  assert.match(markup, /role="dialog" aria-modal="true"/);
  assert.match(markup, /open-statistics/);
  assert.match(source, /gameplay\.html\?/);
  assert.match(source, /roots-adventures:history:v1:/);
  assert.match(source, /stats-key-choices/);
});

test('the chapter book opens before the blank leaf turns and menu text appears', async () => {
  const markup = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const source = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const styles = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(styles, /\.is-open \.book-camera\{animation:book-arrives 1\.2s/);
  assert.match(styles, /\.is-open \.page-turn\{animation:turn-page \.78s[^}]*1\.2s/);
  assert.match(styles, /\.book-transition\.is-open:not\(\.is-ready\) \.book-page>\*\{visibility:hidden;opacity:0\}/);
  assert.match(source, /bookTransition\.classList\.add\('is-ready'\)/);
  assert.match(source, /reduceMotion \? 0 : 2050/);
  assert.match(markup, /class="page-turn"/);
  assert.match(styles, /\.stats-return:hover,\.start-gameplay:not\(:disabled\):hover\{filter:brightness\(1\.2\)\}/);
  assert.match(styles, /\.start-gameplay\{left:auto;transform:none\}/);
});

test('launch turns the selected chapter page before gameplay enters from underneath', async () => {
  const source = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const runtime = await readFile(new URL('../src/gameplay.js', import.meta.url), 'utf8');
  const menuStyles = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  const gameStyles = await readFile(new URL('../src/gameplay.css', import.meta.url), 'utf8');
  assert.match(source, /bookTransition\.classList\.add\('is-launching'\)/);
  assert.match(source, /roots:gameplay-arrival/);
  assert.match(source, /reduceMotion \? 30 : 750/);
  assert.match(menuStyles, /\.book-transition\.is-launching \.page-right/);
  assert.match(menuStyles, /@keyframes launch-chapter-leaf/);
  assert.doesNotMatch(menuStyles, /is-launching \.page-turn/);
  assert.match(runtime, /stage\.classList\.add\('is-entering'\)/);
  assert.match(runtime, /event\.animationName === 'slide-in-up'.*stage\.classList\.remove\('is-entering'\)/s);
  assert.match(runtime, /stage\.classList\.contains\('is-entering'\) \|\| page !== frontPage/);
  assert.match(gameStyles, /\.gameplay\.is-entering \.story-page\.is-front\{animation:slide-in-up/);
});

test('key choices are explicitly tagged and have two localized branches', () => {
  assert.ok(keyChoiceScenes.length > 0);
  for (const id of keyChoiceScenes) {
    assert.ok(rootStoryGraph[id], `missing key choice scene ${id}`);
    assert.ok(rootStoryGraph[id].left && rootStoryGraph[id].right, `${id} must have both branches`);
    assert.ok(rootStoryGraph[id].left.text.ru && rootStoryGraph[id].left.text.en);
    assert.ok(rootStoryGraph[id].right.text.ru && rootStoryGraph[id].right.text.en);
    assert.equal(rootStoryGraph[id].keyChoice, true);
  }
});

test('Root offers all sixteen illustrated checkpoint pages', async () => {
  const rootStory = catalog.stories.find((story) => story.id === 'roots');
  assert.equal(rootStory.checkpoints.length, 16);
  assert.equal(new Set(rootStory.checkpoints.map((page) => page.id)).size, 16);
  for (const page of rootStory.checkpoints) {
    assert.ok(rootStoryGraph[page.id], `chapter launch ${page.id} must open a real gameplay scene`);
    assert.ok(page.chapter, `checkpoint ${page.id} needs a chapter label`);
    assert.ok(page.title, `checkpoint ${page.id} needs a title`);
    assert.ok(page.excerpt, `checkpoint ${page.id} needs text`);
    assert.match(page.image, /^\/[\w-]+\.jpg$/);
    await readFile(new URL(`../public${page.image}`, import.meta.url));
  }
});
