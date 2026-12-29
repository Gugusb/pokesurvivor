const test=require('node:test');
const assert=require('node:assert/strict');
const {G}=require('./battle_fixture.cjs').context();
const M=G.Moves;
test('cooldown bands, damage scaling, support effects and display precision',()=>{
  for(const [id,cd,dmg] of [['ember',1.52,32.4],['substitute',7,25.2],['innate_gen4_415',6.6,25.2]]){
    const m=M.instance(id);
    assert.equal(m.baseCd,cd);
    assert.equal(m.dmg,dmg);
  }
  for(const d of Object.values(M.BY_ID)){
    assert.ok(d.cd>=1);
    if(d.kind==='buff')assert.ok(!d.dmg);
    for(const {params:m} of M.levelsFor(d.id)){
      assert.doesNotMatch(M.cooldownText(m.cd)+' '+M.displayNumber(m.dmg),/\.\d{2}/);
    }
  }
  assert.equal(M.cooldownText(1.52),'1.5 s');
  assert.equal(M.displayNumber(25.25),'25.3');
  assert.equal(M.displayNumber(36),'36');
});
test('checkpoint upgrades use the new base exactly once and keep cooldown progress',()=>{
  const m=M.instance('substitute',3);
  const saved={...m,t:0.25,baseCd:4,cd:4,dmg:21,def:{...m.def,cd:4,dmg:14}};
  const next=M.restoreInstance(saved);
  assert.equal(next.dmg,m.dmg);
  assert.equal(next.baseCd,7);
  assert.equal(next.t,0.25);
  assert.equal(M.restoreInstance(next).dmg,m.dmg);
});
