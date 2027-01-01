const test=require('node:test'),assert=require('node:assert/strict'),{context}=require('./battle_fixture.cjs'),noop=()=>{},close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
function setup(){const s=context('zh',false),g=s.G;for(const f of ['js/core/settings.js','js/data/egg-groups.js','js/entities/projectile.js','js/data/expedition-quality.js','js/systems/expedition-quality.js','js/systems/expedition-rules.js','js/systems/squad.js','js/systems/squad-bonds.js','js/data/squad-traits.js','js/systems/squad-traits.js','js/systems/squad-assault.js','js/systems/expedition-growth.js','js/systems/move-control.js','js/systems/move-pp.js','js/systems/player-stats.js','js/systems/combat.js','js/systems/levelup.js'])s.load(f);
g.Sprites.preload=noop;g.Sprites.Animator.prototype._start=noop;g.World.isFree=()=>true;g.World.arenaContains=()=>true;g.World.propsInCircle=()=>[];g.World.projectileBlock=()=>null;g.VFX={forMove:()=>({}),forType:()=>({})};g.Pickups={drop:noop,dropXp:noop};g.Difficulty={corruptionChance:()=>0,factors:()=>({hp:1,damage:1,speed:1}),treasureChance:()=>0};const cap=s.player(25);g.Game.player=cap;g.Squad.begin(cap);g.Expedition={run:{phase:'combat',day:1,gold:0}};return {...s,g,cap,Q:g.ExpeditionQuality,A:g.SquadAssault};}
test('five qualities cover all species, preserve families, fix all legends and balance type/kind marginals',()=>{
const {g,Q}=setup(),counts=Array(5).fill(0),features={};for(const m of g.DEX){const q=Q.quality(m);assert.ok(q>=1&&q<=5);counts[q-1]++;assert.equal(q,Q.quality(g.MonProgression.rootFor(m.dex)));if(m.leg)assert.equal(q,5);for(const key of [...m.types,'kind:'+g.Moves.BY_ID[g.FIXED_SKILLS[m.dex]].kind]){features[key]||=Array(5).fill(0);features[key][q-1]++;}}assert.deepEqual(counts,[193,193,193,193,194]);for(const [key,a]of Object.entries(features)){assert.ok(a.every(n=>n>0),key);assert.ok(Math.max(...a)-Math.min(...a)<=5,key+': '+a);}assert.equal(g.DEX.filter(m=>m.leg).length,87);
});
test('all fifteen AD/HP table entries apply after growth, without changing captain or compounding refreshes',()=>{
const {g,Q,cap}=setup(),capHp=cap.maxHp,capAtk=cap.atk;for(let q=1;q<=5;q++)for(let rank=1;rank<=3;rank++){const root=+Object.keys(g.ExpeditionQualityMap).find(d=>g.ExpeditionQualityMap[d]===q),p=new g.Squad.Member(root,rank);close(p.atk/p.baseAtk,Q.AD[q-1][rank-1]);close(p.spa/p.baseSpa,Q.AD[q-1][rank-1]);close(p.maxHp/p.baseHp,Q.HP[q-1][rank-1]);p.growStat('atk',.5);p.growStat('spa',.5);p.growStat('hp',.5);close(p.atk/p.baseAtk,1.5*Q.AD[q-1][rank-1]);close(p.spa/p.baseSpa,1.5*Q.AD[q-1][rank-1]);close(p.maxHp/p.baseHp,1.5*Q.HP[q-1][rank-1]);const hp=p.hp;for(let i=0;i<10;i++)Q.sync(p);close(p.hp,hp);}close(cap.maxHp,capHp);close(cap.atk,capAtk);
});
test('rank fixes evolution depth and branches while actual shape IVs/base stats are used',()=>{
const {g,Q}=setup(),R=g.ExpeditionRules;for(const [dex,rank,expected]of [[6,1,4],[6,2,5],[4,3,6],[38,1,37],[37,3,38],[150,3,150],[26,1,172],[25,2,25],[172,3,26]])assert.equal(R.formForRank(dex,rank),expected);const options=new Set();for(const n of [0,.3,.6,.99])options.add(R.formForRank(133,2,()=>n));assert.ok(options.size>=3);for(const dex of options)assert.equal(R.formForRank(dex,2),dex);
g.DB.save.owned[4]={iv:Array(8).fill(0)};g.DB.save.owned[5]={iv:Array(8).fill(31)};const p=g.Squad.recruit(6);assert.equal(p.dex,4);g.Squad.recruit(4);assert.equal(p.rank,2);assert.equal(p.dex,5);assert.equal(p.ivDex,5);const b=g.MonProgression.stats(5,Array(8).fill(31));close(p.baseAtk,b.atk);close(p.baseHp,b.hp);close(p.maxHp,b.hp*Q.factors(p).hp);
});
test('different branches of the same family can merge and two-stage families keep their final form at three stars',()=>{
const {g}=setup(),a=g.Squad.recruit(134,null,2),b=g.Squad.recruit(135,null,2);assert.equal(g.Squad.roster.length,1);assert.equal(a.rank,3);assert.equal(a.dex,134);assert.ok(!g.Squad.roster.includes(b));const p=g.Squad.recruit(37,null,2);g.Squad.recruit(38,null,2);assert.equal(p.rank,3);assert.equal(p.dex,38);
});
test('shop quality probabilities match all six rows and mean quality rises while rank stays one',()=>{
const {g,Q}=setup(),R=g.ExpeditionRules,pool=g.DEX;let old=0;for(let lv=1;lv<=6;lv++){const a=Array(5).fill(0);for(let i=0;i<1000;i++){let n=0;const m=R.shopMon(pool,lv,()=>n++?0:(i+.5)/1000);a[Q.quality(m)-1]++;assert.equal(R.shopRank(lv,()=>i/1000),1);assert.equal(m.dex,g.MonProgression.rootFor(m.dex));}const mean=a.reduce((n,v,i)=>n+v*(i+1),0)/1000;assert.ok(mean>old);old=mean;for(let q=0;q<5;q++)close(a[q]/1000,R.qualityRates[lv-1][q]);}for(let lv=1;lv<=6;lv++)assert.equal(R.shopMon([g.DEX_BY[150]],lv,()=>0).dex,150);
});
test('team berry pool contains only HP/both attacks/both defenses and benefits all future members',()=>{
const {g,cap}=setup(),p=g.Squad.recruit(19),before=cap.atk;assert.deepEqual(Array.from(g.LevelUp.TEAM_STATS.map(s=>s.stat)),['hp','attacks','defenses']);g.ExpeditionGrowth.reward('attacks',.1);g.ExpeditionGrowth.reward('defenses',.08);for(const a of [p,g.Squad.recruit(37)]){close(a.statGrowth.atk,.05);close(a.statGrowth.spa,.05);close(a.statGrowth.defense,.04);close(a.statGrowth.spdef,.04);}close(cap.atk,before);for(let i=0;i<20;i++)assert.ok(g.LevelUp.offer(cap).every(c=>['stat:hp','stat:atk','stat:def'].includes(c.key)));for(const key of ['maxpp','temppp','agility','stamina','spd'])assert.equal(g.ExpeditionGrowth.reward(key,100),false);
});
function sortie(){const s=setup(),{g,cap}=s,p=g.Squad.recruit(19),e=s.enemy();p.x=0;p.y=0;cap.x=0;cap.y=0;e.x=150;e.y=0;e.hp=10000;e.maxHp=e.hp;g.EnemyMgr.queryCircle=(x,y,r)=>s.enemies.filter(e=>!e.dead&&Math.hypot(e.x-x,e.y-y)<=r);return {...s,p,e,point:{x:0,y:0},pp:g.MovePP.state(p,p.moves[0])};}
test('melee sorties acquire within four attack reaches and move off formation without regenerating PP',()=>{
const {g,A,p,e,cap,point,pp}=sortie();const r=A.ranges(p);close(r.search,r.reach*4);const plan=A.plan(p,cap,point);assert.equal(A.mode(p),'assault');assert.equal(p.target,e);assert.ok(plan.point.x>0);pp.current=10;g.MovePP.tick(p,5);close(pp.current,10);g.MovePP.add(p,p.moves,2);close(pp.current,12);p.ppPotionReady=3;assert.equal(g.MovePP.consume(p,p.moves[0]),true);close(pp.current,14);assert.equal(p.ppPotionReady,0);g.Squad.tick(.1);assert.ok(p.x>0);assert.equal(A.canAttack(p),true);
});
test('empty PP causes return, blocks attacks and recovery until arrival, then waits for full PP before searching',()=>{
const {g,A,p,e,cap,point,pp}=sortie();A.plan(p,cap,point);p.x=150;pp.current=0;A.plan(p,cap,point);assert.equal(A.mode(p),'return');assert.equal(p.target,null);g.MovePP.tick(p,5);close(pp.current,0);assert.equal(A.canAttack(p),false);p.x=0;A.plan(p,cap,point);assert.equal(A.mode(p),'refill');let searches=0;const old=g.EnemyMgr.queryCircle;g.EnemyMgr.queryCircle=(...a)=>{searches++;return old(...a)};g.MovePP.tick(p,1);assert.ok(pp.current>0&&pp.current<pp.max);A.plan(p,cap,point);assert.equal(searches,0);const hp=e.hp;g.Combat.tick(1,p,0);assert.equal(e.hp,hp);g.MovePP.restore(p,p.moves);A.plan(p,cap,point);assert.equal(A.mode(p),'assault');assert.equal(searches,1);
});
test('leash, lost targets, forced recall and ranged skills have independent sortie boundaries',()=>{
const {g,A,p,e,cap,point}=sortie();A.plan(p,cap,point);p.x=A.ranges(p).leash+1;A.plan(p,cap,point);assert.equal(A.mode(p),'return');p.x=100;A.reset(p);e.dead=true;A.plan(p,cap,point);assert.equal(A.mode(p),'formation');e.dead=false;A.plan(p,cap,point);A.recalled(p);assert.equal(A.mode(p),'refill');p.moves=[g.Moves.instance('ember',2)];A.plan(p,cap,point);assert.equal(A.controls(p),false);assert.equal(A.canAttack(p),true);assert.equal(A.canRecover(p),true);
});
test('dash skills use the same sortie loop and attack searches do not affect captain',()=>{
const {g,A,cap,point}=sortie(),p=g.Squad.recruit(133);A.plan(p,cap,point);assert.equal(p.moves[0].kind,'dash');assert.equal(A.mode(p),'assault');assert.equal(A.controls(cap),false);assert.equal(A.canAttack(cap),true);assert.equal(A.canRecover(cap),true);
});
test('new quality also drives trait weights instead of legacy BST rarity',()=>{
const {g,Q}=setup(),p=g.Squad.recruit(19,null,3);close(g.SquadTraits.weight(p),3*g.SquadTraitDefs.weights[Q.quality(p)]);p.mon={...p.mon,rarity:Q.quality(p)===1?5:1};close(g.SquadTraits.weight(p),3*g.SquadTraitDefs.weights[Q.quality(p)]);
});
test('reserve PP remains usable on sorties and an uncastable doubled-PP move returns instead of stalling',()=>{
const {g,A,p,cap,point,pp}=sortie();A.plan(p,cap,point);p.x=100;pp.current=0;p.tempPP=2;A.plan(p,cap,point);assert.equal(A.mode(p),'assault');assert.equal(A.empty(p),false);p.tempPP=0;pp.current=1;g.Specialization.stats=()=>({double:true});A.plan(p,cap,point);assert.equal(A.mode(p),'return');
});

test('locked pursuit, one second reacquisition and hard return limits',()=>{
  const {A,p,e,cap,point,pp}=sortie();
  const {leash,search}=A.ranges(p);
  assert.equal(leash,500);
  A.plan(p,cap,point,.1);
  p.x=400;e.x=610;
  A.plan(p,cap,point,.1);
  assert.equal(p.target,e);
  e.x=626;
  A.plan(p,cap,point,.9);
  assert.equal(p.target,null);
  assert.equal(A.canAttack(p),false);
  e.x=610;
  A.plan(p,cap,point,.05);
  assert.equal(p.target,null);
  e.x=490;
  A.plan(p,cap,point,.05);
  assert.equal(p.target,e);
  p.x=100;e.x=p.x+search*1.2;
  A.plan(p,cap,point,.2);
  assert.equal(p.target,e);
  e.dead=true;
  A.plan(p,cap,point,.99);
  assert.equal(A.mode(p),'assault');
  A.plan(p,cap,point,.01);
  assert.equal(A.mode(p),'return');
  e.dead=false;e.x=150;
  A.plan(p,cap,point,.1);
  assert.equal(A.mode(p),'return');
  A.reset(p);A.plan(p,cap,point,.1);
  pp.current=0;A.plan(p,cap,point,.01);
  assert.equal(A.mode(p),'return');
});
test('body allowance applies once to melee previews and pursuit, never dash',()=>{
  const {g,A,p}=sortie(),m=p.moves[0];
  p.r=10;const base=A.ranges(p).reach;
  p.r=31.68;close(A.ranges(p).reach,base+8.84);
  close(g.Combat.resolveMove(p,m).radius,base+8.84);
  p.r=60;close(A.ranges(p).reach,base+12);
  const dash=g.Moves.instance(g.FIXED_SKILLS[133]);
  const r=g.Combat.resolveMove(p,dash).radius;
  p.r=10;close(g.Combat.resolveMove(p,dash).radius,r);
});

test('trees block projectiles only while rocks still block movement',()=>{
  const s=context('zh',false),g=s.G;
  g.Tiles={T:16,BIOMES:[{liquid:'water'}]};
  g.Sprites.PX=2;
  s.load('js/world/world.js');
  const w=g.World;
  w.reset(412);
  const pending=new Set(['tree','rock']);
  for(let x=0;x<90&&pending.size;x++)for(let y=0;y<90&&pending.size;y++){
    const o=w.projectileBlock(x*w.TS+16,y*w.TS+28,2);
    if(!pending.delete(o?.type))continue;
    const u={x:o.x+1,y:o.y,r:3},solid=o.type==='rock';
    assert.equal(w.walkable(o.tx,o.ty),!solid);
    assert.equal(w.isFree(u.x,u.y,u.r,true),!solid);
    assert.equal(w.overlapsSolid(u.x,u.y,u.r),solid);
    assert.equal(w.collide(u),solid);
    assert.equal(w.projectileBlock(o.x,o.y,2),o);
  }
  assert.equal(pending.size,0);
});
