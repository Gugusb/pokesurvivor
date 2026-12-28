const test=require('node:test');
const assert=require('node:assert/strict');
const x=require('./battle_fixture.cjs').context('zh',false);
for(const f of ['systems/squad-bonds','data/leader-tags','systems/hoenn-market']) x.load('js/'+f+'.js');
const {LeaderTags}=x.G;
const families=Array.from({length:9},(_,i)=>require('../config/leader_abilities_gen'+(i+1)+'.json').families).flat();
const entry=root=>LeaderTags.entry(families.find(f=>f.root===root));

test('every captain family has a role and uses only registered tags',()=>{
  const valid=new Set(Object.entries(LeaderTags.options()).flatMap(([section,ids])=>ids.map(id=>section+':'+id)));
  const used=new Set();
  for(const f of families){
    const {tags}=LeaderTags.entry(f);
    assert.ok(tags.some(t=>t.startsWith('role:')),String(f.root));
    for(const tag of tags)used.add(tag);
  }
  assert.deepEqual(used,valid);
});

test('class tags describe captain bonuses independently of innate moves',()=>{
  assert.ok(entry(37).tags.includes('skill:meteor'));
  assert.ok(entry(37).tags.includes('bond:area'));
  assert.ok(entry(167).tags.includes('bond:area'));
  assert.ok(!entry(77).tags.includes('bond:area'));
});

test('captain search includes names, effects, classes and post-battle lessons',()=>{
  for(const word of ['九尾狐火','晴天','区域打击'])assert.ok(entry(37).text.includes(word),word);
  assert.match(entry(415).text,/蜂蜜/);
  assert.ok(families.some(f=>LeaderTags.entry(f).text.includes('战后成长')));
});
