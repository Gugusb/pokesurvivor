const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{context}=require('./battle_fixture.cjs');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`),noop=()=>{};
function setup(){
 const s=context('zh',false),g=s.G;for(const file of ['js/core/settings.js','js/data/egg-groups.js','js/data/support-skills.js','js/entities/projectile.js','js/systems/expedition-rules.js','js/data/expedition-quality.js','js/systems/expedition-quality.js','js/systems/squad.js','js/systems/squad-bonds.js','js/data/squad-traits.js','js/systems/squad-traits.js','js/systems/squad-support.js','js/systems/move-pp.js','js/systems/player-stats.js','js/systems/combat.js'])s.load(file);
 g.Sprites.preload=noop;g.Sprites.Animator.prototype._start=noop;g.World.propsInCircle=()=>[];g.World.isWall=()=>false;g.World.projectileBlock=()=>null;g.Difficulty={factors:()=>({hp:1,damage:1,speed:1}),onHurt:noop};g.Pickups={dropXp:noop,drop:noop};g.VFX={forMove:()=>({}),forType:()=>({})};
 const cap=s.player(25,'pressure');cap.addMove('thunder-shock');const r={...g.Economy.create(),day:1,phase:'combat',kind:'battle',gold:100,captain:cap,trainerLevel:2,extraPopPurchases:4};g.Expedition={run:r,get phase(){return r.phase;},get active(){return true;}};g.Game.player=cap;g.Squad.begin(cap);g.Squad.syncTrainer();const p=g.Squad.recruit(4),q=g.Squad.recruit(37);q.squadTraitOverride='indep_bond_type_atk';g.Squad.refresh();
 const actor=(effect,event=null)=>{const d=g.SquadTraitDefs.LIST.find(d=>d.effect===effect&&d.event===event);assert.ok(d,effect+' '+event);p.squadTraitOverride=d.id;g.SquadTraits.assign(p);return p;};
 return {...s,g,r,cap,p,q,T:g.SquadTraits,actor};
}

test('v4 decoupled JSON covers 509 families / 966 species, removes v3/exp, splits 7 conditions evenly (49 each) and moves 20% Buff to Stacker',()=>{
  const {g}=setup(),source=JSON.parse(fs.readFileSync('data/trait_rework_index.json','utf8'));
  assert.equal(source.version,'4.0.0');assert.equal(source.plan,'Decoupled-v4');assert.equal(source.families.length,509);
  const terminals=new Set(['indep_bond_type_atk','indep_bond_type_def','indep_bond_class_stat','indep_legendary_all','indep_mythical_revive']);
  const allowedConds=new Set(['day_end','xp_gain_3','elite_win','squad_kill_90','recruit_2','rest_end','captain_lvl_3']);
  const condCounts={},effCounts={};
  let n=0,tFam=0,tSpec=0,q5=0;
  for(const f of source.families){
    if(f.quality===5)q5++;
    if(f.category==='conditional'){
      assert.ok(allowedConds.has(f.conditionId),'unexpected cond '+f.conditionId);
      assert.ok(!String(f.effectId).startsWith('v3_')&&f.effectId!=='exp','unexpected effect '+f.effectId);
      assert.equal(f.template,null);
      condCounts[f.conditionId]=(condCounts[f.conditionId]||0)+1;
      effCounts[f.effectId]=(effCounts[f.effectId]||0)+1;
    }else{
      effCounts[f.traitId]=(effCounts[f.traitId]||0)+1;
      if(terminals.has(f.traitId)){tFam++;tSpec+=f.members.length;}
    }
    for(const m of f.members){
      const d=g.SquadTraitDefs.forDex(m.dex);
      assert.equal(d.id,f.traitId);
      for(let rank=1;rank<=3;rank++)assert.equal(g.SquadTraitDefs.value({dex:m.dex,rank}),f.values[rank-1]);
      n++;
    }
  }
  assert.equal(n,966);assert.equal(q5,143);assert.equal(tFam,141);assert.equal(tSpec,193);assert.equal(n-tSpec,773);
  assert.equal(source.families.filter(f=>f.category==='independent').length,166);
  assert.equal(source.families.filter(f=>f.category==='conditional').length,343);
  for(const c of allowedConds)assert.equal(condCounts[c],49,c);
  assert.equal((effCounts.heal_captain||0)+(effCounts.stat_atk_spa||0)+(effCounts.stat_agi_sta||0)+(effCounts.stat_crit||0)+(effCounts.indep_heal_allies||0),91);
  assert.equal((effCounts.bond_self||0)+(effCounts.bond_adjacent||0)+(effCounts.bond_max_type||0),177);
  assert.equal((effCounts.gold||0)+(effCounts.mon_xp||0)+(effCounts.free_refresh||0),100);
  for(const root of [4,775,84,207,751,884])assert.ok(terminals.has(g.SquadTraitDefs.forDex(root).effect),'Kept terminal '+root);
});

test('type attack and defense depend on own active stacks, in complete 25-stack blocks, without mutating bases',()=>{const {g,T,p,q,actor}=setup();g.Expedition.run.emblems={fire:1};g.Squad.refresh();actor('indep_bond_type_atk');g.SquadBonds.setLayer('types','fire',0);const base=p.atk;g.SquadBonds.setLayer('types','fire',49);close(p.atk,base*1.07);close(p.spa/(p.baseSpa*(g.ExpeditionQuality.factors(p).ad)),1.07);g.SquadBonds.setLayer('types','water',100);close(T.factor(p,'atk'),1.07);const raw=p.baseAtk;for(let i=0;i<40;i++)g.Squad.refresh();assert.equal(p.baseAtk,raw);close(p.atk,base*1.07);actor('indep_bond_type_def');const original=p.baseDefense;close(p.defenseFor({kind:'contact'}),original*1.07);close(p.defenseFor({kind:'ranged'}),p.baseSpDef*1.07);g.Squad.bench(q);close(T.factor(p,'defense'),1);});

test('class fuel powers real agility/stamina cooldown and PP values and is removed from reserves',()=>{const {g,T,p,actor}=setup();const cls=g.SquadBonds.group(p.moves[0].kind);const b1=g.Squad.recruit(1,'tackle'),b2=g.Squad.recruit(7,'tackle');b1.moves=[g.Moves.instance(p.moves[0].id)];b2.moves=[g.Moves.instance(p.moves[0].id)];g.Squad.refresh();actor('indep_bond_class_stat');g.SquadBonds.setLayer('skill',cls,0);const a=p.agility,b=p.stamina,cd=g.PlayerStats.cooldown(p,p.moves[0]);g.SquadBonds.setLayer('skill',cls,50);const mul=1+2*T.value(p)/100;close(p.agility,a*mul);close(p.stamina,b*mul);assert.ok(g.PlayerStats.cooldown(p,p.moves[0])<cd);g.Squad.bench(p);close(T.factor(p,'agility'),1);});

test('legendary growth scales five combat stats, actual health and visual/collision size once and preserves injuries',()=>{const {g,T,p,actor}=setup();g.Expedition.run.emblems={fire:1};g.Squad.refresh();actor('indep_legendary_all');g.SquadBonds.setLayer('types','fire',0);g.SquadBonds.setLayer('skill','projectile',0);const hp=p.maxHp,atk=p.atk,spa=p.spa,def=p.defenseFor({kind:'contact'}),spdef=p.defenseFor({kind:'ranged'}),sp=p.spd,agi=p.agility,sta=p.stamina;p.hp=hp*.4;g.SquadBonds.setLayer('types','fire',50);g.Squad.refresh();const k=1+2*T.value(p)/100;close(p.maxHp,hp*k);close(p.hp,p.maxHp*.4);close(p.atk,atk*k);close(p.spa,spa*k);close(p.defenseFor({kind:'contact'}),def*k);close(p.defenseFor({kind:'ranged'}),spdef*k);close(p.spd,sp);close(p.agility,agi);close(p.stamina,sta);close(T.visualScale(p),k);close(p.r,10*k);for(let i=0;i<20;i++)g.Squad.refresh();close(p.maxHp,hp*k);g.Squad.bench(p);close(p.maxHp,hp);close(p.hp,hp*.4);});

test('family traits survive move replacement instead of forcing all buff moves into the former healer trait',()=>{const {g,T,p}=setup(),id=T.def(p).id;p.moves=[g.Moves.instance('swords-dance')];g.Squad.refresh();assert.equal(T.def(p).id,id);assert.equal(p.ability,null);assert.equal(g.Game.player.ability,'pressure');});

test('heal-on-cast affects the two formation neighbors, never self or distant actors, and uses floored value',()=>{const {g,T,p,q,cap,actor}=setup();actor('indep_heal_allies');cap.hp=1;q.hp=1;p.hp=p.maxHp*.5;const own=p.hp,n=p.maxHp*T.value(p)/100;g.SquadSupport.cast(p,p.moves[0]);close(cap.hp,1+n);close(q.hp,Math.min(q.maxHp,1+n));close(p.hp,own);g.Squad.bench(p);T.cast(p,p.moves[0]);close(cap.hp,1+n);});

test('dayEnd, restEnd and finishBattle obey per-day deduplication and exclude fallen or benched holders',()=>{
  const {T,p,r,actor,g}=setup();
  actor('gold','day_end');const n=T.value(p);
  T.finishBattle(true);assert.equal(r.gold,100);
  T.dayEnd();assert.equal(r.gold,100+n);
  T.dayEnd();assert.equal(r.gold,100+n);
  r.day++;p.dead=true;T.dayEnd();assert.equal(r.gold,100+n);
  p.dead=false;actor('gold','rest_end');r.phase='rest';
  T.restEnd();assert.equal(r.gold,100+n+T.value(p));
  T.restEnd();assert.equal(r.gold,100+n+T.value(p));
  assert.equal(g.EconomyConfig.economicTraitsEnabled,true);
});

test('elite wins, squad_kill_90 (including captain kills) and recruit track milestones and persist across checkpoints',()=>{
  const {T,p,r,cap,actor,g}=setup();
  actor('gold','elite_win');const gk=T.value(p);
  for(let i=0;i<20;i++)T.kill(p);
  T.beginBattle();r.phase='shop';for(let i=0;i<20;i++)T.kill(p);
  r.phase='combat';for(let i=0;i<10;i++)T.kill(p);
  assert.equal(r.gold,100);
  T.finishBattle(true);r.kind='elite';T.finishBattle(false);assert.equal(r.gold,100);
  assert.equal(gk,Math.floor(3*T.weight(p)));
  r.phase='battle-outro';T.finishBattle(true);assert.equal(r.gold,100+gk);
  assert.equal(r.traitBattleRewards.gold,gk);r.phase='combat';
  r.emblems={fire:1};g.Squad.refresh();

  actor('bond_self','squad_kill_90');
  const rem=90-T.squadKillsProgress;
  for(let i=0;i<rem-1;i++)T.kill(i%2?cap:p);
  assert.equal(g.SquadBonds.layer('types','fire'),0);
  T.kill(cap);
  assert.equal(g.SquadBonds.layer('types','fire'),T.value(p));

  actor('gold','recruit_2');const gr=T.value(p),g0=r.gold;
  assert.ok(g.Squad.recruit(1));assert.equal(r.gold,g0);assert.equal(T.recruitProgress,1);
  const saved=T.snapshot([cap,p]);T.reset();T.restore(saved,[cap,p]);
  assert.ok(g.Squad.recruit(7));assert.equal(r.gold,g0+gr);assert.equal(T.recruitProgress,0);

  const snap=T.snapshot([cap,p]);T.reset();assert.equal(T.squadKillsProgress,0);assert.equal(T.captainLevelProgress,0);
  T.restore(snap,[cap,p]);
  assert.equal(T.recruitProgress,0);
});

test('xp_gain_3 triggers every 3 trainer XP; captain_lvl_3 triggers every 3 captain levels and ignores star-up merges',()=>{
  const {g,T,p,r,cap,actor}=setup();
  r.phase='shop';assert.equal(g.Economy.buyXp(r),false);
  actor('gold','xp_gain_3');const n=T.value(p),g0=r.gold;
  g.Economy.addXp(r,2);assert.equal(r.gold,g0);assert.equal(T.xpProgress,2);
  g.Economy.addXp(r,2);assert.equal(r.gold,g0+n);assert.equal(T.xpProgress,1);

  actor('gold','captain_lvl_3');r.gold=0;const gc=T.value(p);
  // Star-up merges must no longer trigger captain_lvl_3
  T.merge({}, {});assert.equal(r.gold,0);
  // Leveling captain 2 times accumulates progress without firing yet
  T.captainLevelUp(2);assert.equal(r.gold,0);assert.equal(T.captainLevelProgress,2);
  const snap=T.snapshot([cap,p]);T.reset();assert.equal(T.xpProgress,0);assert.equal(T.captainLevelProgress,0);
  T.restore(snap,[cap,p]);assert.equal(T.xpProgress,1);assert.equal(T.captainLevelProgress,2);
  // 1 more captain level via gainXp triggers captain_lvl_3
  cap.gainXp(cap.xpNext);
  assert.equal(r.gold,gc);assert.equal(T.captainLevelProgress,0);
});

test('adjacent bond gains deduplicate a shared global bond and max-type selects only one activated leader',()=>{const {g,T,p,actor,cap}=setup();actor('bond_adjacent','day_end');cap.mon={...cap.mon,types:['fire']};g.Squad.refresh();T.trigger(p,'day_end');assert.equal(g.SquadBonds.layer('types','fire'),T.value(p));actor('bond_max_type','rest_end');g.SquadBonds.setLayer('types','electric',999);g.SquadBonds.setLayer('types','fire',10);T.trigger(p,'rest_end');assert.equal(g.SquadBonds.layer('types','fire'),10+T.value(p));assert.equal(g.SquadBonds.layer('types','electric'),999);});

test('permanent neighbor stats and crit survive rearrangement and evolution without changing or repeatedly adding base stats',()=>{const {g,T,p,q,cap,actor}=setup();const raw=cap.baseAtk,old=cap.atk;actor('stat_atk_spa','day_end');T.trigger(p,'day_end');close(cap.atk,old+T.flat(cap,'atk'));assert.equal(cap.baseAtk,raw);const granted=cap.atk;for(let i=0;i<20;i++)g.Squad.refresh();close(cap.atk,granted);actor('stat_agi_sta','rest_end');const agility=cap.agility;T.trigger(p,'rest_end');close(cap.agility,agility+T.value(p));actor('stat_crit','captain_lvl_3');T.trigger(p,'captain_lvl_3');close(T.crit(cap),T.value(p)/100);assert.equal(T.flat(p,'atk'),0);const flat=q.traitPermanent.atk;g.Squad.promote(q,{});assert.equal(q.traitPermanent.atk,flat);});

test('all three remaining resource effects credit balances cleanly without trainer exp',()=>{const {T,p,r,cap,actor,g}=setup();actor('mon_xp','day_end');const before=cap.level;T.trigger(p,'day_end');assert.ok(cap.xp>0||cap.level>before);actor('free_refresh','day_end');T.trigger(p,'day_end');assert.equal(r.traitRefreshDiscounts,T.value(p));actor('gold','day_end');T.trigger(p,'day_end');const balance=r.gold,trait=r.traitBattleRewards.gold;const report=g.Economy.settleDay(r,{eventType:'battle',victory:true,cleared:true,remainingHpRatio:1,lockedGoldAtBattleStart:0});assert.equal(r.gold-balance,report.totalGoldGained-trait);assert.equal(report.traitGold,trait);assert.equal(report.traitXp,0);});

test('revival waits three simulation seconds, consumes a finite quota, gains new quotas only from layers and resets per battle',()=>{const {g,T,p,actor}=setup();g.Expedition.run.emblems={fire:1};g.Squad.refresh();actor('indep_mythical_revive');g.SquadBonds.setLayer('types','fire',125);T.beginBattle();const quota=T.reviveTotal(p);assert.ok(quota>0);for(let i=0;i<quota;i++){p.hp=1;p.invuln=0;p.hurt(10000,null,true,{kind:'ranged'});assert.ok(p.dead);T.tick(2.99);assert.ok(p.dead);T.tick(.01);assert.equal(p.dead,false);close(p.hp,p.maxHp);}p.hp=1;p.invuln=0;p.hurt(10000,null,true,{kind:'ranged'});T.tick(4);assert.ok(p.dead);T.beginBattle();assert.equal(T.state(p).usedRevives,0);g.Squad.recover();p.hp=1;p.invuln=0;p.hurt(10000,null,true,{kind:'ranged'});T.tick(3);assert.equal(p.dead,false);});

test('descriptions expose final integers only in all three languages and old terminal damage hooks are neutral',()=>{const {T,p,g,actor}=setup();actor('stat_atk_spa','day_end');p.rank=2;for(const lang of ['zh','en','es']){g.I18n.lang=lang;const text=T.description(p);assert.ok(text.includes(String(T.value(p))));assert.doesNotMatch(text,/\[|×|stat_atk|conditional|Rank|品质|层数.*0.*200.*500/);}for(const d of g.SquadTraitDefs.LIST){p.squadTraitOverride=d.id;for(const lang of ['zh','en','es']){g.I18n.lang=lang;const text=T.description(p);assert.ok(text.length>8);assert.doesNotMatch(text,/\[|×|v3_/);}}assert.equal(T.beforeHit(p,{},{}).factor,1);assert.equal(T.cooldown(p),1);assert.equal(T.shield(p),0);});

test('checkpoint restore preserves v2 traits for legacy runs while new runs use v4 decoupled traits',()=>{
  const {g,T,p,q,cap}=setup();
  assert.equal(T.schemaVersion,'4.0.0');
  const snap=T.snapshot([cap,p,q]);
  assert.equal(snap.schemaVersion,'4.0.0');
  T.restore({schemaVersion:'2.0.0',battles:[],rests:[],states:[{},{}]},[cap,p]);
  assert.equal(T.schemaVersion,'2.0.0');
  assert.equal(T.def({dex:1}).effect,'indep_bond_type_def');
  T.restore(snap,[cap,p,q]);
  assert.equal(T.schemaVersion,'4.0.0');
});

test('RunLuck never uses egg groups as a priority weighting or matching criterion',()=>{
  const s=context('zh',false),g=s.G;
  for(const file of ['js/data/egg-groups.js','js/systems/squad.js','js/systems/squad-bonds.js','js/systems/run-luck.js'])s.load(file);
  g.Squad={active:true,actors:()=>[]};
  g.SquadBonds={
    KINDS:['projectile'],
    refresh(){},
    count:(cat,id)=>cat==='eggs'?99:cat==='types'&&id==='fire'?2:0
  };
  const weights=g.RunLuck.squadTagWeights({luck:300});
  assert.ok(weights.length>0);
  assert.ok(weights.every(e=>e.category!=='eggs'),'squadTagWeights must never include eggs');
  assert.equal(g.RunLuck.filterItemsForTag([{id:'leftovers',tags:['1','eggs','fire']}],{category:'eggs',id:1}).length,0);
  assert.equal(g.RunLuck.matchesMonTag({dex:1,types:['grass']},{category:'eggs',id:1}),false);
});

test('two matching types cannot fuel passives or be selected as the highest active bond',()=>{
 const {T,p,r,g,actor}=setup();
 g.SquadBonds.setLayer('types','fire',100);
 assert.equal(T.layers(p,'types'),0);
 actor('bond_max_type','rest_end');T.trigger(p,'rest_end');
 assert.equal(g.SquadBonds.layer('types','fire'),100);
 r.emblems={fire:1};g.Squad.refresh();T.trigger(p,'rest_end');
 assert.equal(T.layers(p,'types'),100+T.value(p));
});
test('trait discounts stack by duration and apply after the refresh price is calculated',()=>{
 const {T,p,r,g,actor}=setup();actor('free_refresh','day_end');
 for(let i=0;i<2;i++)T.trigger(p,'day_end');
 assert.equal(r.traitRefreshDiscounts,2*T.value(p));
 for(const paid of [0,12,54]){
  r.shopPaidRefreshes=paid;
  assert.equal(g.Economy.refreshCost(r),Math.max(0,g.Economy.refreshCost({...r,traitRefreshDiscounts:0})-1));
 }
});

test('qualifying five-quality bond traits share five final stats once and expire',()=>{
 const {g,p,q,T,cap}=setup();
 const senders=[p,q], other=g.Squad.recruit(19),legend=g.Squad.recruit(150);
 for(const [i,m] of senders.entries())m.squadTraitOverride=['indep_bond_type_def','indep_legendary_all'][i];
 g.ExpeditionQuality.quality=m=>senders.includes(m)?5:1;
 assert.ok(g.Squad.deployed().includes(legend)&&g.Squad.deployed().includes(other));
 const stats=m=>[m.atk,m.spa,m.defenseParts('defense').total,m.defenseParts('spdef').total,m.maxHp];
 const keys=['atk','spa','defense','spdef','hp'];
 const [a,b,target]=[stats(p),stats(q),stats(other)];
 assert.match(T.description(p),/999/);
 assert.doesNotMatch(T.textFor(T.def(p),T.value(p),3),/999/);
 T.beginBattle();
 stats(other).forEach((v,i)=>close(v,target[i]+.3*(a[i]+b[i])));
 keys.forEach((key,i)=>{
  close(T.shared(p,key),.3*b[i]);close(T.shared(q,key),.3*a[i]);
  assert.equal(T.shared(legend,key),0);assert.equal(T.shared(cap,key),0);
 });
 p.statGrowth.atk+=1;
 close(T.shared(other,'atk'),.3*(a[0]+b[0]));
 T.tick(998);
 assert.ok(T.shared(other,'hp')>0);
 T.tick(1);
 stats(other).forEach((v,i)=>close(v,target[i]));
 T.beginBattle();
 assert.ok(T.shared(other,'hp')>0);
 T.finishBattle(false);
 assert.equal(T.shared(other,'hp'),0);
});
