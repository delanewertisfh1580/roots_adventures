import {test} from 'node:test';
import assert from 'node:assert/strict';
import {story,checkpoints} from '../src/story.js';
test('all story nodes have Russian and English and valid transitions',()=>{for(const [id,n] of Object.entries(story)){for(const f of ['title','text'])for(const l of ['ru','en'])assert.ok(n[f]?.[l],`${id}: ${f}.${l}`);if(n.place){for(const l of ['ru','en'])assert.ok(n.place[l]&&n.chapter[l]);assert.ok(n.next || (n.left&&n.right),id);for(const target of [n.next,n.left?.to,n.right?.to].filter(Boolean))assert.ok(story[target],`${id} -> ${target}`);if(n.left)for(const c of [n.left,n.right])for(const l of ['ru','en'])assert.ok(c.text[l]);}}});
test('checkpoint references are valid',()=>{for(const id of checkpoints)assert.equal(story[id].checkpoint,true);});
test('every detour returns to exactly the canonical successor or an ending',()=>{const paths={c01:['left','right'],c02:['right','left'],c03:['left','right'],c05:['left','right'],c06:['right','left'],c07:['left','right'],c10:['right','left'],s04a:['left','right'],s05a:['left','right'],s06a:['left','right'],s07a:['left','right'],s09:['left','right']};for(const [id,[canonical,alternative]] of Object.entries(paths)){const n=story[id],detour=story[n[alternative].to];assert.ok(detour?.left&&detour?.right, id);const outcomes=[detour.left.to,detour.right.to];assert.ok(outcomes.includes(n[canonical].to),`${id} returns to canonical successor`);assert.equal(outcomes.filter(x=>x.startsWith('e')).length,1,`${id} has one ending`);}});
test('canonical path reaches the end without a cycle',()=>{let id='c01';const path=['c02','c03','n01','n02','c05','c06','c07','n03','n04','c10','s04','s04a','s04b','s05','s05a','s06','s06a','s07','s07a','s08','s08a','s09','s09a','p09'];for(const next of path){const n=story[id];assert.ok([n.next,n.left?.to,n.right?.to].includes(next),`${id} -> ${next}`);id=next;}assert.equal(id,'p09');});

import { locationArt, locationArtUrl } from '../src/locations.js';
import { existsSync } from 'node:fs';
test('each playable location has a bundled illustration',()=>{for(const [id,n] of Object.entries(story)){if(!n.place)continue;const art=locationArt[n.place.ru];assert.ok(art,`${id}: missing location artwork`);assert.ok(existsSync(new URL(`../assets/${art}`,import.meta.url)),`${id}: missing ${art}`);}});

test('art URLs work when the app is hosted in a GitHub Pages subdirectory',()=>{assert.equal(locationArtUrl('У ворот Бартеймера','https://example.github.io/roots_adventures/src/locations.js'), 'https://example.github.io/roots_adventures/assets/gates.jpg');});
