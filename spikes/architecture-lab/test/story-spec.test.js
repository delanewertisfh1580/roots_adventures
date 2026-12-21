import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parse, stringify } from 'yaml';

const source = await readFile(new URL('../fixtures/story.yaml', import.meta.url), 'utf8');
const story = parse(source);

test('the authoring fixture has a valid entry and connected graph', () => {
  const ids = new Set(story.scenes.map((scene) => scene.id));
  assert.ok(ids.has(story.entry));
  assert.equal(ids.size, story.scenes.length, 'scene IDs must be unique');
  for (const scene of story.scenes) {
    if (scene.next) assert.ok(ids.has(scene.next), `${scene.id} has an invalid next scene`);
    for (const choice of scene.choices ?? []) assert.ok(ids.has(choice.next), `${choice.id} has an invalid target`);
  }
});

test('YAML round-trip preserves scene IDs, choice labels and transitions', () => {
  const roundTrip = parse(stringify(story));
  assert.deepEqual(roundTrip, story);
});

test('the graph fixture includes a branching scene for editor interaction', () => {
  const branching = story.scenes.find((scene) => scene.choices?.length);
  assert.ok(branching);
  assert.equal(branching.choices.length, 2);
  assert.equal(branching.choices[0].next, branching.choices[1].next);
});
