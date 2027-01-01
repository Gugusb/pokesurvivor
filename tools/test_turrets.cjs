const test=require('node:test');
const assert=require('node:assert/strict');
function setup(){
  const x=require('./battle_fixture.cjs').context(),G=x.G;
  x.load('js/entities/projectile.js');x.load('js/systems/combat.js');
  G.VFX={forMove:()=>({})};G.Types.color=()=> '#fff';Object.assign(G.Camera,{w:240,h:180,x:0,y:0,sees:()=>true});
  Object.assign(G.World,{arena:{shape:'rect',halfW:30,halfH:20},TS:32,projectileBlock:()=>null,propsInCircle:()=>[]});
  const p=x.player(137),m=G.Moves.instance('substitute');p.moves=[m];p.x=p.y=0;m.t=100;m.count=2;
  const e=x.enemy();e.x=100;e.y=0;e.r=12;x.enemies=[e];
  G.EnemyMgr.queryCircle=(cx,cy,r)=>x.enemies.filter(a=>Math.hypot(cx-a.x,cy-a.y)<=r+a.r);
  G.Combat.tick(.01,p,0);G.Combat.updateFields(.31);
  const volley=()=>{G.Projectiles.clear();G.Combat.updateFields(.6);return G.Projectiles.all()};
  return {x,G,p,m,e,volley,cast:()=>G.Combat.leaderCast(p,m)};
}

test('full permanent battery without casting, no idle charge loss, queue whole volleys',()=>{
  const {x,G,p,m,e,volley,cast}=setup();
  assert.equal(G.Projectiles.all().length,2);
  assert.equal(m.t>90,true);
  G.Combat.updateFields(60);
  m.bondTargets=2;x.enemies=[];cast();cast();
  assert.equal(volley().length,0);
  x.enemies=[e,{...e,x:90}];
  G.UniqueItems={turretScatter:()=>true};
  for(const radius of [80,80,0]){
    const shots=volley();
    assert.equal(shots.length,24);
    assert.ok(shots.every(s=>s.turretBlast===radius));
  }
  p.dead=true;
  assert.equal(volley().length,0);
});

test('only distant turrets recalled on cast, queued charges survive',()=>{
  const {G,p,e,cast,volley}=setup();
  cast();p.x=e.x=G.Camera.x=1100;
  assert.equal(volley().length,0);
  cast();
  for(const radius of [80,80,0]){
    const shots=volley();
    assert.equal(shots.length,2);
    assert.ok(shots.every(s=>Math.abs(s.x-1100)<320&&Math.abs(s.y)<180&&s.turretBlast===radius));
  }
});

test('one 500% area hit per projectile, no extra direct hit, range endpoint clamped',()=>{
  const {x,G,p,e,cast,volley}=setup();
  Object.defineProperty(p,'critChance',{value:0});
  for(const expire of [false,true]){
    cast();
    const shots=volley(),s=shots[0],hits=[];
    shots.length=1;
    const endX=s.x+s.vx*s.life,endY=s.y+s.vy*s.life;
    const target={...e,x:expire?endX+40:100,y:expire?endY:0,hurt:d=>hits.push(d)};
    x.enemies=[target,{...target,y:target.y+45},{...target,y:target.y+200}];
    G.Projectiles.update(1.6,p,x.enemies);G.Combat.resolve(.01,p,2);
    assert.equal(shots.length,0);
    assert.equal(hits.length,2);
    assert.ok(hits.every(d=>Math.abs(d-s.dmg*5)<1e-6));
    if(expire)assert.ok(Math.abs(s.x-endX)<1e-6);
    x.enemies=[e];
  }
});

test('all turret definitions and old checkpoints use additive radius upgrades',()=>{
  const {G}=setup();
  for(const def of Object.values(G.Moves.BY_ID).filter(d=>d.kind==='turret')){
    assert.ok(def.ups.every(u=>!u.m.dur));
    const m=G.Moves.instance(def.id,5);
    G.Moves.evolve(m);
    const restored=G.Moves.restoreInstance({...m,def:{},blastBonus:undefined});
    assert.equal(restored.blastBonus,m.blastBonus||0);
    assert.equal(restored.def,def);
  }
  assert.equal(G.Moves.instance('substitute',5).blastBonus,40);
  assert.equal(G.Moves.instance('innate_gen4_493',5).blastBonus,160);
});

test('initial placement spreads across visible free space for multiple turrets',()=>{
  const {G,p,m,e}=setup();
  G.Combat.clearFields();G.Projectiles.clear();
  Object.assign(G.Camera,{w:800,h:420});
  m.count=6;m.range=1000;
  G.World.isFree=(x,y)=>x*x+y*y>10000;
  G.Combat.tick(.01,p,0);G.Combat.updateFields(.31);
  const shots=G.Projectiles.all();
  assert.equal(shots.length,6);
  for(const a of shots){
    assert.ok(Math.abs(a.x)<=364&&Math.abs(a.y)<=162&&G.World.isFree(a.x,a.y));
    for(const b of shots)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>40);
  }
});

test('mine sensing reaches an enemy 17 units beyond its body without expanding blast damage',()=>{
  const {x,G,p,m,e}=setup();
  G.Combat.clearFields();
  const mine={...m,kind:'mine',count:1,dur:7,radius:60};
  e.x=e.r+17;
  let hits=0;
  e.hurt=()=>++hits;
  x.enemies.push({...e,x:78});
  G.Combat.deployMines(p,mine,0,0);
  G.Combat.updateFields(2.1);
  assert.equal(hits,0);
  G.Combat.deployMines(p,{...mine,bondTargetRange:1.3},0,0);
  G.Combat.updateFields(2.1);
  assert.equal(hits,1);
  assert.equal(G.Combat.fieldCount,1);
});

test('turret capacity is always secondary and old checkpoints follow the new level table',()=>{
  const {G}=setup();
  for(const d of Object.values(G.Moves.BY_ID).filter(d=>d.kind==='turret')){
    assert.ok(!['capacity','count'].includes(d.prefs?.[0]));
    for(const step of d.ups)if(step.m.count)assert.ok(Object.keys(step.m).some(k=>k!=='count'));
    if(!d.innate){
      const m=G.Moves.instance(d.id,4);
      assert.equal(m.blastBonus,40);
      assert.equal(G.Moves.restoreInstance({...m,blastBonus:0,def:{}}).blastBonus,40);
      assert.equal(G.Moves.instance(d.id,5).blastBonus,40);
    }
  }
  for(const id of ['innate_gen1_143','innate_gen4_486']){
    const m=G.Moves.instance(id,5);
    assert.equal(m.count,3);
    assert.ok(Math.abs(m.dmg-m.def.dmg*2.4)<1e-6);
    G.Moves.evolve(m);
    const restored=G.Moves.restoreInstance({...m,count:7,dmg:28.7,def:{prefs:['capacity','damage','rate']}});
    assert.equal(restored.count,4);
    assert.ok(Math.abs(restored.dmg-m.def.dmg*3.1)<1e-6);
  }
});

test('turret speed upgrades add 35% per step and legacy intervals are rebuilt without changing damage',()=>{
  const {G}=setup();
  for(const d of Object.values(G.Moves.BY_ID).filter(d=>d.kind==='turret')){
    const m=G.Moves.instance(d.id);
    for(let lvl=1;lvl<=6;lvl++){
      if(lvl===6)G.Moves.evolve(m);
      else if(lvl>1)G.Moves.levelUp(m);
      const n=d.innate?([0,1,2,3,4,6][lvl-1]*Number(d.prefs[0]==='rate')+
        [0,0,1,1,2,3][lvl-1]*Number(d.prefs[1]==='rate')+
        [0,0,0,0,1,2][lvl-1]*Number(d.prefs[2]==='rate')):Number(lvl>=3)+Number(m.evolved===true);
      assert.ok(Math.abs(m.rate-Math.max(.2,d.rate/(1+.35*n)))<1e-9,d.id+' '+lvl);
      const restored=G.Moves.restoreInstance({...m,rate:.05,turretSpeed:undefined});
      assert.equal(restored.rate,m.rate);
      assert.equal(restored.dmg,m.dmg);
    }
  }
});
test('turrets cannot shoot again before 200 ms even with a synthetic fast interval',()=>{
  const {G,p,m}=setup();
  G.Combat.clearFields();G.Projectiles.clear();
  G.Combat.leaderCast(p,{...m,rate:.01});
  G.Combat.updateFields(.31);
  assert.equal(G.Projectiles.count,2);
  G.Combat.updateFields(.19);
  assert.equal(G.Projectiles.count,2);
  G.Combat.updateFields(.011);
  assert.equal(G.Projectiles.count,4);
});
