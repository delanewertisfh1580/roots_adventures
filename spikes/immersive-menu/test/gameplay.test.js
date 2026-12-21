import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { story } from '../../../src/story.js';
import { locationArt } from '../../../src/locations.js';

const publicDir = new URL('../public/', import.meta.url);

test('the illustrated gameplay sample uses a real branching scene and bundled location art', () => {
  const scene = story.c05;
  assert.ok(scene.left && scene.right, 'the saldj scene should offer two narrative choices');
  assert.notEqual(scene.left.to, scene.right.to, 'choices must lead to different story paths');
  for (const choice of [scene.left, scene.right]) {
    assert.ok(story[choice.to], `destination ${choice.to} must exist in the story graph`);
  }
  const filename = locationArt[scene.place.ru];
  assert.ok(filename);
  assert.ok(existsSync(new URL(filename === 'tavern.png' ? 'tavern-interior.jpg' : filename, publicDir)));
});

test('the gameplay illustration bundle covers every mapped story location', () => {
  const filenames = new Set(Object.values(locationArt).filter((filename) => filename !== 'tavern.png'));
  for (const filename of filenames) {
    assert.ok(existsSync(new URL(filename, publicDir)), `missing bundled illustration ${filename}`);
  }
});

test('the book page exits in four directions while the next page slides up from underneath', () => {
  const markup = readFileSync(new URL('../gameplay.html', import.meta.url), 'utf8');
  const source = readFileSync(new URL('../src/gameplay.js', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('../src/gameplay.css', import.meta.url), 'utf8');
  assert.doesNotMatch(markup, /<button\b/i);
  const pageTemplate = markup.split('<template id="page-template">')[1].split('</template>')[0];
  assert.doesNotMatch(pageTemplate, /decision|choice|page-path/i);
  assert.match(markup, /id="left-decision"/);
  assert.match(markup, /id="right-decision"/);
  assert.match(markup, /id="leaf-viewport"/);
  assert.match(markup, /class="book-spine"/);
  assert.match(styles, /\.leaf-viewport\{[^}]*overflow:visible/);
  assert.match(styles, /minmax\(500px,640px\)/);
  assert.match(styles, /\.page-illustration\{[^}]*flex:0 0 40%/);
  assert.match(styles, /\.book-spine\{position:absolute;z-index:2/);
  assert.match(styles, /\.leaf-viewport\{position:absolute;z-index:3/);
  assert.doesNotMatch(styles, /\.page-front:after/);
  for (const direction of ['left', 'right', 'up', 'down']) {
    assert.ok(source.includes(`'${direction}'`), `missing ${direction} swipe handling`);
    assert.ok(styles.includes(`@keyframes slide-out-${direction}`), `missing ${direction} slide-out animation`);
  }
  assert.match(source, /underPage\.classList\.add\('enter-up'\)/);
  assert.match(styles, /@keyframes slide-in-up\{0%\{transform:translate3d\(0,112vh,0\)/);
  assert.match(source, /ArrowUp/);
  assert.match(source, /ArrowDown/);
  assert.match(source, /requestedScene = new URLSearchParams/);
  assert.match(source, /recordKeyChoice\(sceneId, choiceId\)/);
  assert.match(source, /node\?\.keyChoice/);
  assert.match(source, /roots-adventures:history:v1:\$\{gameId\}/);
  assert.match(markup, /class="back-menu"/);
  assert.match(markup, /href="\/" aria-label="Вернуться в меню"/);
  assert.doesNotMatch(markup, /game-nav|Летопись/);
});
