'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ROOT}=require('./audit_icons.cjs');
const {readGroups,prepareReview,buildMerged,resolveSelection}=require('./icon_semantics.cjs');
const manifest=JSON.parse(fs.readFileSync(path.join(ROOT,'new_texture/pixel-search/manifest.json'),'utf8'));
const baseline={schema:1,revision:manifest.revision,selections:Object.fromEntries(manifest.entries.map(e=>[e.id,e.proposed]))};
test('semantic grouping preserves independent meanings even when placeholders match',()=>{
  const config=readGroups(),members=new Set(config.groups.flatMap(g=>g.members));
  assert.ok(!members.has('item:scopelens'));assert.ok(!members.has('item:metronomeitem'));assert.ok(!members.has('item:cellbattery'));
  assert.ok(!members.has('card:skill:stamina'));assert.ok(!members.has('card:skill:retention'));assert.ok(!members.has('card:fruit:critDamage'));
  const review=prepareReview(manifest,baseline);assert.deepEqual(review.summary,{entries:146,groups:14,affected:39,preserved:107});
  assert.deepEqual(review.groups.find(g=>g.id==='game-speed').members.map(m=>m.id),['card:speed:1.5','card:speed:2','card:speed:3']);
});
test('review pools all member candidates and preserves the completed input exactly',()=>{
  const before=JSON.stringify(baseline),review=prepareReview(manifest,baseline);
  assert.equal(JSON.stringify(baseline),before);
  for(const g of review.groups){
    for(const member of g.members){const prior=manifest.entries.find(e=>e.id===member.id).candidates.find(c=>c.sprite===member.selected);assert.ok(g.candidates.some(c=>c.rgbaSha256===prior.rgbaSha256));}
    assert.equal(new Set(g.candidates.map(c=>c.rgbaSha256)).size,g.candidates.length);
  }
  for(const e of review.preserved)assert.equal(e.sprite,baseline.selections[e.id]);
});
test('one choice fans out to each usage while all other selected IDs stay unchanged',()=>{
  const review=prepareReview(manifest,baseline),decisions=Object.fromEntries(review.groups.map(g=>[g.id,g.candidates.at(-1).sprite]));
  const merged=buildMerged(review,decisions),resolved=resolveSelection(manifest,merged);
  assert.equal(resolved.resolved.length,146);assert.equal(resolved.semanticGroups.length,14);
  for(const g of review.groups)for(const m of g.members)assert.equal(merged.selections[m.id],decisions[g.id]);
  for(const e of review.preserved)assert.equal(merged.selections[e.id],baseline.selections[e.id]);
  const link=resolved.resolved.filter(r=>r.semanticId==='move-link');assert.equal(link.length,2);assert.equal(link[0].candidate.rgbaSha256,link[1].candidate.rgbaSha256);
});
test('explicitly keeping a group separate preserves its original per-entry choices',()=>{
  const review=prepareReview(manifest,baseline),decisions=Object.fromEntries(review.groups.map(g=>[g.id,'keep']));
  const merged=buildMerged(review,decisions);assert.deepEqual(merged.selections,baseline.selections);assert.equal(merged.semanticGroups.length,0);
  assert.equal(resolveSelection(manifest,merged).resolved.length,146);
  const shared=buildMerged(review,Object.fromEntries(review.groups.map(g=>[g.id,g.candidates.at(-1).sprite])));
  const secondReview=prepareReview(manifest,shared);
  const kept=buildMerged(secondReview,Object.fromEntries(secondReview.groups.map(g=>[g.id,'keep'])));
  assert.deepEqual(kept.selections,shared.selections);assert.equal(resolveSelection(manifest,kept).resolved.length,146);
});
test('partial review, conflicting aliases, arbitrary sprites and unknown IDs are rejected',()=>{
  const review=prepareReview(manifest,baseline);assert.throws(()=>buildMerged(review,{}),/Choose/);
  const merged=buildMerged(review,Object.fromEntries(review.groups.map(g=>[g.id,g.candidates[0].sprite])));
  const bad=structuredClone(merged);bad.selections['item:linker']=-1;assert.throws(()=>resolveSelection(manifest,bad),/inconsistent/);
  const missing=structuredClone(merged);missing.semanticGroups.pop();assert.throws(()=>resolveSelection(manifest,missing),/incomplete/);
  const extra=structuredClone(merged);extra.selections.unknown=1;assert.throws(()=>resolveSelection(manifest,extra),/Unknown/);
  const partial=structuredClone(baseline);delete partial.selections['item:metronomeitem'];assert.throws(()=>prepareReview(manifest,partial),/complete/);
});
