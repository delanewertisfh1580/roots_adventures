import {test} from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadGameSource } from '../packages/game-registry/src/index.ts';
const root = resolve(import.meta.dirname, '..');
const gameRoot = resolve(root, 'games/roots-adventures');
const game = loadGameSource({
 manifest: readFileSync(resolve(gameRoot, 'game.yaml'), 'utf8'),
 content: { 'content/scenes.yaml': readFileSync(resolve(gameRoot, 'content/scenes.yaml'), 'utf8') },
 assetPaths: readdirSync(resolve(gameRoot, 'assets')).map(file => `assets/${file}`),
});
const { story, checkpoints } = { story: game.scenes, checkpoints: game.manifest.checkpoints };
test('all story nodes have Russian and English and valid transitions',()=>{for(const [id,n] of Object.entries(story)){for(const f of ['title','text'])for(const l of ['ru','en'])assert.ok(n[f]?.[l],`${id}: ${f}.${l}`);if(n.place){for(const l of ['ru','en'])assert.ok(n.place[l]&&n.chapter[l]);assert.ok(n.next || (n.left&&n.right),id);for(const target of [n.next,n.left?.to,n.right?.to].filter(Boolean))assert.ok(story[target],`${id} -> ${target}`);if(n.left)for(const c of [n.left,n.right])for(const l of ['ru','en'])assert.ok(c.text[l]);}}});
test('checkpoint references are valid',()=>{for(const id of checkpoints)assert.equal(story[id].checkpoint,true);});
test('every detour returns to exactly the canonical successor or an ending',()=>{const paths={c01:['left','right'],c02:['right','left'],c03:['left','right'],c05:['left','right'],c06:['right','left'],c07:['left','right'],c06flight:['left','right'],c08:['left','right'],c10:['right','left'],s04prep:['left','right'],s05:['left','right'],s06cards:['left','right'],s07b:['left','right'],s04a:['left','right'],s05a:['left','right'],s06a:['left','right'],s07a:['left','right'],s09:['left','right']};for(const [id,[canonical,alternative]] of Object.entries(paths)){const n=story[id],detour=story[n[alternative].to];assert.ok(detour?.left&&detour?.right, id);const outcomes=[detour.left.to,detour.right.to];assert.ok(outcomes.includes(n[canonical].to),`${id} returns to canonical successor`);assert.equal(outcomes.filter(x=>x.startsWith('e')).length,1,`${id} has one ending`);}});
test('canonical path reaches the end without a cycle',()=>{let id='c01';const path=['c02','c03','n01','n02','c05','c06','c06flight','c07','n02cell','c08','n03','n03mock','n04','c10','s04prep','s04','s04a','s04b','s04c','s05','s05meet','s05name','s05confront','s05a','s06lead','s06','s06cards','s06deal','s06identity','s06doubt','s06a','s07','s07siege','s07b','s07fire','s07a','s08','s08a','s09','s09a','s09bluff','s09b','s09exit','m10','m10a','m10meeting','m10depart','m11','m11inside','m11fire','m11fall','m11a','m12','m12care','m14','m15','m15chapel','m15a','m16','m17','m17escape','m18','m18hunters','m18questions','m18a','m19','m19payment','f20','f20visit','f20a','f22','f22library','f22trail','f24','f25','f25journey','f2jail','f2trap','f2road','f2roadneed','f2estate','f2mill','f2unrest','f2buni','f2buniwarning','f2bunisplit','f2plan','f2filirt','f2captives','f2captivesrescue','f2ritual','f2wine','f2escape','f2pact','f2shadows','f2meeting','f2lantern','f2fight','canonEnd'];for(const next of path){const n=story[id];assert.ok([n.next,n.left?.to,n.right?.to].includes(next),`${id} -> ${next}`);id=next;}assert.equal(id,'canonEnd');});

test('every referenced game illustration is declared and present in the package',()=>{
 const ids=new Set(game.manifest.assets.map(asset=>asset.id));
 for(const [id,node] of Object.entries(story))if(node.imageAsset)assert.ok(ids.has(node.imageAsset),`${id}: undeclared image ${node.imageAsset}`);
 for(const asset of game.manifest.assets)assert.ok(existsSync(resolve(gameRoot,asset.path)),`missing ${asset.path}`);
});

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

test('bridges explain the sect, Conrad, the gambler and the escape in canonical order',()=>{
 assert.equal(story.c10.right.to,'s04prep');assert.equal(story.b10.left.to,'s04prep');assert.equal(story.d04prep.left.to,'s04');
 assert.equal(story.s05.left.to,'s05meet');assert.equal(story.d05chase.left.to,'s05meet');
 assert.equal(story.s05meet.next,'s05name');assert.equal(story.s05name.next,'s05confront');assert.equal(story.s05confront.next,'s05a');
 assert.equal(story.s05a.left.to,'s06lead');assert.equal(story.d05.left.to,'s06lead');assert.equal(story.s06.next,'s06cards');
 assert.equal(story.s06cards.left.to,'s06deal');assert.equal(story.d06cards.left.to,'s06deal');
 assert.equal(story.s07.next,'s07siege');assert.equal(story.s07siege.next,'s07b');assert.equal(story.s07b.left.to,'s07fire');assert.equal(story.d07rescue.left.to,'s07fire');assert.equal(story.s07fire.next,'s07a');
});

test('later bridges preserve the cause and order of the main events',()=>{
 for(const [a,b] of [['s09b','s09exit'],['m12','m12care'],['m15','m15chapel'],['m17','m17escape'],['m18','m18hunters','m18questions'],['m19','m19payment'],['f22','f22library'],['f22library','f22trail'],['f2roadneed','f2estate'],['f2buni','f2buniwarning'],['f2captives','f2captivesrescue'],['f2meeting','f2lantern']])assert.equal(story[a].next,b,`${a} -> ${b}`);
 assert.match(story.m12.text.ru,/забрать слова назад/);assert.match(story.f2road.text.ru,/предупреждает Конрада/);assert.equal(story.f2fight.next,'canonEnd');
});

test('asking Flavius about miracles includes a question and an answer before the confession',()=>{
 const node=story[story.c07.right.to];
 assert.match(node.text.ru,/может человек превратить вино в воду/i);
 assert.match(node.text.ru,/Флавиус вспоминает святого Бернольда/);
 assert.match(node.text.en,/Can a person turn wine into water/i);
 assert.match(node.text.en,/Flavius recalls Saint Bernold/);
 assert.equal(node.left.to,'n02cell');assert.equal(node.right.to,'e07');
 assert.match(story.n02cell.text.ru,/Рутс рассказывает/);
});

 test('the gambler can remain unidentified and the siege has an explicit cause',()=>{
 assert.equal(story.s06cards.left.to,'s06deal');assert.equal(story.s06deal.left.to,'s06identity');assert.equal(story.s06deal.right.to,'d06name');assert.equal(story.d06name.right.to,'endnoidentity');
 assert.equal(story.s06identity.next,'s06doubt');assert.equal(story.s06doubt.next,'s06a');
 assert.match(story.s06lead.text.ru,/догадка/);assert.match(story.s07.text.ru,/инквизиция пришла именно за ними/);assert.match(story.s07siege.text.ru,/сложить оружие/);
 });

 test('clarified scenes connect both market routes and explain the standoff',()=>{
 assert.equal(story.n03.next,'n03mock');assert.equal(story.n03mock.next,'n04');
 assert.equal(story.s09a.next,'s09bluff');assert.equal(story.s09bluff.next,'s09b');
 assert.equal(story.m10a.left.to,'m10meeting');assert.equal(story.a10.left.to,'m10meeting');assert.equal(story.a10b.left.to,'m10meeting');
 assert.equal(story.m10meeting.next,'m10depart');assert.equal(story.m10depart.next,'m11');
 assert.equal(story.m11.left.to,'m11inside');assert.equal(story.m11detour.left.to,'m11inside');assert.equal(story.m11detour.right.to,'endwagon');
 assert.equal(story.m11inside.next,'m11fire');assert.equal(story.m11fire.next,'m11fall');
 assert.equal(story.m18.next,'m18hunters');assert.equal(story.m18hunters.next,'m18questions');
 });
