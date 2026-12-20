import {test} from 'node:test';
import assert from 'node:assert/strict';
import {story,checkpoints} from '../src/story.js';
test('all story nodes have Russian and English and valid transitions',()=>{for(const [id,n] of Object.entries(story)){for(const f of ['title','text'])for(const l of ['ru','en'])assert.ok(n[f]?.[l],`${id}: ${f}.${l}`);if(n.place){for(const l of ['ru','en'])assert.ok(n.place[l]&&n.chapter[l]);assert.ok(n.next || (n.left&&n.right),id);for(const target of [n.next,n.left?.to,n.right?.to].filter(Boolean))assert.ok(story[target],`${id} -> ${target}`);if(n.left)for(const c of [n.left,n.right])for(const l of ['ru','en'])assert.ok(c.text[l]);}}});
test('checkpoint references are valid',()=>{for(const id of checkpoints)assert.equal(story[id].checkpoint,true);});
test('every detour returns to exactly the canonical successor or an ending',()=>{const paths={c01:['left','right'],c02:['right','left'],c03:['left','right'],c05:['left','right'],c06:['right','left'],c07:['left','right'],c06flight:['left','right'],c08:['left','right'],c10:['right','left'],s04a:['left','right'],s05a:['left','right'],s06a:['left','right'],s07a:['left','right'],s09:['left','right']};for(const [id,[canonical,alternative]] of Object.entries(paths)){const n=story[id],detour=story[n[alternative].to];assert.ok(detour?.left&&detour?.right, id);const outcomes=[detour.left.to,detour.right.to];assert.ok(outcomes.includes(n[canonical].to),`${id} returns to canonical successor`);assert.equal(outcomes.filter(x=>x.startsWith('e')).length,1,`${id} has one ending`);}});
test('canonical path reaches the end without a cycle',()=>{let id='c01';const path=['c02','c03','n01','n02','c05','c06','c06flight','c07','n02cell','c08','n03','n04','c10','s04','s04a','s04b','s05','s05a','s06','s06a','s07','s07a','s08','s08a','s09','s09a','s09b','m10','m10a','m11','m11a','m12','m14','m15','m15a','m16','m17','m18','m18a','m19','f20','f20visit','f20a','f22','f24','f25','f2jail','f2trap','f2road','f2mill','f2unrest','f2buni','f2plan','f2filirt','f2captives','f2ritual','f2wine','f2escape','f2pact','f2meeting','f2fight','canonEnd'];for(const next of path){const n=story[id];assert.ok([n.next,n.left?.to,n.right?.to].includes(next),`${id} -> ${next}`);id=next;}assert.equal(id,'canonEnd');});

import { locationArt, locationArtUrl } from '../src/locations.js';
import { existsSync } from 'node:fs';
test('each playable location has a bundled illustration',()=>{for(const [id,n] of Object.entries(story)){if(!n.place)continue;const art=locationArt[n.place.ru];assert.ok(art,`${id}: missing location artwork`);assert.ok(existsSync(new URL(`../assets/${art}`,import.meta.url)),`${id}: missing ${art}`);}});

test('art URLs work when the app is hosted in a GitHub Pages subdirectory',()=>{assert.equal(locationArtUrl('У ворот Бартеймера','https://example.github.io/roots_adventures/src/locations.js'), 'https://example.github.io/roots_adventures/assets/gates.jpg');});

// New detours may contain a second decision, but every path must converge or end.
test('new detours converge or end within two additional choices',()=>{
 const cases={m10a:['left','right'],m11a:['left','right'],m14:['left','right'],m15a:['left','right'],m18a:['left','right']};
 function validate(id,canonical,remaining,seen){
  assert.ok(!seen.has(id),`cycle at ${id}`);
  if(id===canonical || id.startsWith('end'))return;
  assert.ok(remaining>0,`detour exceeds limit at ${id}`);
  const node=story[id];assert.ok(node?.left&&node?.right,`invalid detour ${id}`);
  for(const next of [node.left.to,node.right.to])validate(next,canonical,remaining-1,new Set([...seen,id]));
 }
 for(const [id,[canonical,alternate]] of Object.entries(cases))validate(story[id][alternate].to,story[id][canonical].to,2,new Set());
});

test('late detours return to their own canonical successor or end within two choices',()=>{
 const cases=['f20a','f24','f2trap','f2mill','f2plan','f2ritual','f2escape'];
 const walk=(id,target,depth,seen)=>{if(id===target || !story[id]?.place)return;assert.ok(depth>0,`too long: ${id}`);assert.ok(!seen.has(id),`cycle: ${id}`);const n=story[id];assert.ok(n?.left&&n.right,`not a decision: ${id}`);for(const dest of [n.left.to,n.right.to])walk(dest,target,depth-1,new Set([...seen,id]));};
 for(const id of cases)walk(story[id].right.to,story[id].left.to,2,new Set());
});

test('all published story nodes are reachable and the open ending keeps the source boundary',()=>{
 const seen=new Set(), pending=['c01'];while(pending.length){const id=pending.pop();if(seen.has(id))continue;seen.add(id);const n=story[id];assert.ok(n,`missing node ${id}`);for(const dest of [n.next,n.left?.to,n.right?.to])if(dest)pending.push(dest);}
 assert.deepEqual(Object.keys(story).filter(id=>!seen.has(id)),[]);assert.equal(story.canonEnd.endingKind,'open');assert.equal(story.f2fight.next,'canonEnd');
});

test('both routes out of the tavern reach the same search and the tests explain Odall',()=>{
 assert.equal(story.c06.right.to,'c06flight');assert.equal(story.b06.left.to,'c06flight');
 assert.equal(story.c06flight.left.to,'c07');assert.equal(story.bflight.left.to,'c07');
 assert.equal(story.c07.left.to,'n02cell');assert.equal(story.b07.left.to,'n02cell');
 assert.equal(story.n02cell.next,'c08');assert.equal(story.c08.left.to,'n03');assert.equal(story.b08.left.to,'n03');
});

test('alternative endings have distinct titles and localized outcomes',()=>{
 const endings=Object.entries(story).filter(([id,n])=>!n.place && id!=='canonEnd');
 for(const lang of ['ru','en']){const titles=endings.map(([,n])=>n.title[lang]);assert.equal(new Set(titles).size,titles.length,`duplicate ${lang} ending titles`);for(const [id,n] of endings)assert.ok(n.text[lang].length>=100,`${id} outcome is too short`);}
});
