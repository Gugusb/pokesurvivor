/* Actual six-stat species, attacks and legacy-save migration; disposable VM only. */
const test=require('node:test'),assert=require('node:assert/strict');
const {context}=require('./battle_fixture.cjs');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`),noop=()=>{};
function fixture(){const s=context('zh',false),G=s.G;G.Sprites.preload=noop;G.VFX={forMove:()=>({pal:[]}),forType:()=>({})};G.World.propsInCircle=()=>[];G.World.projectileBlock=()=>null;G.World.damageProp=noop;s.load('js/entities/projectile.js');s.load('js/systems/combat.js');return s;}
test('all 966 species carry six original base stats, with separate original attack conversion and defense divisors',()=>{
 const {G}=context('zh',false);assert.equal(G.DEX.length,966);
 for(const m of G.DEX){assert.equal(Object.keys(m.baseStats).length,6);assert.equal(Object.values(m.baseStats).reduce((a,b)=>a+b,0),m.bst);
  for(const [field,key]of [['atk','atk'],['spa','spa'],['defense','def'],['spdef','spd']])assert.ok(Math.abs(m[field]-(.7+m.baseStats[key]*.0055))<=.00500001);}
 assert.deepEqual(Object.values(G.DEX_BY[6].baseStats),[78,84,78,109,85,100]);
 assert.equal(G.DEX_BY[213].baseStats.def,230);assert.equal(G.DEX_BY[242].baseStats.def,10);
 assert.ok(G.DEX_BY[150].spa>G.DEX_BY[150].atk);assert.ok(G.DEX_BY[68].atk>G.DEX_BY[68].spa);
});
test('physical ranged moves remain physical; special close-range moves remain special; evolving keeps damageClass and adds Super prefix',()=>{
 const {G}=context('zh',false);
 for(const m of G.Moves.ALL){assert.equal(m.damageClass==='status',m.kind==='buff');assert.ok(['status','physical','special'].includes(m.damageClass));}
 assert.equal(G.Moves.instance('rock-throw').damageClass,'physical');assert.equal(G.Moves.instance('bulldoze').damageClass,'physical');assert.equal(G.Moves.instance('giga-drain').damageClass,'special');
 const m=G.Moves.instance('razor-leaf',5);assert.equal(m.damageClass,'physical');G.Moves.evolve(m);assert.equal(m.damageClass,'physical');assert.equal(m.name,'Súper-Hoja Afilada');assert.equal(G.Moves.BY_ID[m.id].damageClass,'physical');
});
test('old HP/Attack/Speed IVs expand deterministically and mixed-format merges preserve every best value',()=>{
 const {G}=context('zh',false),old=G.DB.fresh('legacy');old.owned[6]={at:1,iv:[4,17,31]};
 G.DB.normalize(old);assert.deepEqual(Array.from(old.owned[6].iv),[4,17,31,17,17,17,31,17]);const again=JSON.stringify(old);G.DB.normalize(old);assert.equal(JSON.stringify(old),again);
 const newer=JSON.parse(again);newer.updated=20;newer.owned[6].iv=[2,3,4,31,30,29];old.updated=10;
 assert.deepEqual(Array.from(G.DB.merge(old,newer).owned[6].iv),[4,17,31,31,30,29,31,29]);
 const {sanitize}=require('../server/domain.cjs');const base=JSON.parse(JSON.stringify(newer));base.updated=1;
 const incoming=JSON.parse(JSON.stringify(base));incoming.owned[6].iv=[31,31,31];
 assert.deepEqual(Array.from(sanitize(incoming,base,'legacy').owned[6].iv),[31,31,31,31,31,31,31,31]);
 const six=JSON.parse(JSON.stringify(base));six.owned[6].iv=[1,2,3,4,5,6];
 assert.deepEqual(Array.from(sanitize(six,base,'legacy').owned[6].iv),[2,3,4,31,30,29,4,29]);
});
test('base-stat move buffs merge into the unified attack additive pool while debuffs multiply independently',()=>{
 const s=fixture(),{G}=s,p=s.player(150);p.baseAtk=2;p.baseSpa=5;p.atkMul=1.3;p.buffs.atk={n:2,t:5,amount:.1};
 // Unified base pool: 1 + 0.2 (buff) + 0.3 (atkMul) = 1.5
 close(p.atk,2*1.5);close(p.spa,5*1.5);p.ability='justified';G.Abilities.state(p).justiceT=5;
 // Justified adds +0.4 into unified pool: 1 + 0.2 + 0.3 + 0.4 = 1.9
 close(p.atk,2*1.9);close(p.spa,5*1.9);
 // Attack debuff multiplies independently: 1.5 * (1 - 0.25) = 1.125
 p.ability=null;p.applyAttackDebuff(.25,3);close(p.atk,2*1.5*.75);close(p.spa,5*1.5*.75);
 p.ability='defiant';close(p.atk,2*1.5);close(p.spa,5*1.5);
});
test('contact and melee use physical defense; ranged uses special defense; unified DR multiplier applies after defense and pure skips defense',()=>{
 const s=fixture(),p=s.player(150);p.hp=p.maxHp=10000;p.baseDefense=2;p.baseSpDef=4;p.dmgReduce=.2;
 for(const [kind,loss]of [['contact',50/1.2],['melee',50/1.2],['ranged',25/1.2],['projectile',25/1.2],['beam',25/1.2],['environment',100/1.2]]){p.invuln=0;const before=p.hp;p.hurt(100,null,false,{kind});close(before-p.hp,loss);}
 p.invuln=0;let before=p.hp;p.hurt(100,null,true,{kind:'ranged'});close(before-p.hp,100/1.2);
 p.moves=[s.G.Moves.instance('tackle')];p.slots=[p.moves];p.invuln=0;before=p.hp;p.hurt(100,null,false,{kind:'contact'});close(before-p.hp,50/1.45);
});
test('ordinary physical and special projectiles snapshot 65/35 blended attack stats and carry category through collision',()=>{
 const s=fixture(),{G}=s,p=s.player(150),e=s.enemy();e.x=80;p.target=e;p.baseAtk=2;p.baseSpa=5;
 for(const [id,atk,category]of [['rock-throw',2*.65+5*.35,'physical'],['ember',5*.65+2*.35,'special']]){G.Projectiles.clear();const m=G.Moves.instance(id);p.moves=[m];p.slots=[[m]];p.active=0;G.Combat.tick(0,p,0);const shot=G.Projectiles.all()[0];assert.ok(shot);close(shot.dmg,m.dmg*atk);assert.equal(shot.damageClass,category);}
});
test('enemy defenses resolve the move category once, while status/environment damage bypasses species defenses',()=>{
 const s=fixture(),{G}=s,p=s.player(150),e=s.enemy();e.defense=2;e.spdef=4;
 for(const [damageClass,loss]of [['physical',50],['special',25]]){const before=e.hp;e.hurt(100,'#fff',0,0,0,null,p,{id:'rock-throw',kind:'projectile',damageClass});assert.equal(before-e.hp,loss);}
 let before=e.hp;e.hurt(100);assert.equal(before-e.hp,100);
 let sent;e.remote=true;G.Coop.hit=(enemy,dmg)=>sent=dmg;before=e.hp;e.hurt(100,'#fff',0,0,0,null,p,{damageClass:'special'});assert.equal(sent,100);assert.equal(before-e.hp,100);
});
test('evolution refreshes all six base stats and keeps earned HP, ratio and dual-attack upgrades',()=>{
 const s=fixture(),{G}=s,p=s.player(4);p.evolutionPath=[4,5,6];p.level=8;p.monStage=4;p.atkMul=1.4;p.maxHp+=60;p.hp=p.maxHp*.4;
 G.DB.save.owned[5]={at:1,iv:[31,1,2,31,30,29]};assert.equal(G.MonProgression.evolve(p,{dex:5}),true);const st=G.MonProgression.stats(5);
 close(p.baseAtk,st.atk);close(p.baseSpa,st.spa);close(p.baseDefense,st.defense);close(p.baseSpDef,st.spdef);close(p.baseSpd,st.spd);close(p.maxHp,st.hp+60);close(p.hp,p.maxHp*.4);close(p.atk/st.atk,1.4);close(p.spa/st.spa,1.4);
});
test('P2P host reconstructs normal and evolved damage classes and applies only the target defense',()=>{
 const s=fixture(),{G}=s;let receive;G.Net={uid:'host',on:f=>receive=f,onPeer:noop};G.startMoveOf=()=> 'shadow-ball';G.Sprites.preload=noop;G.Game.st={time:1};s.load('js/net/coop.js');
 const p=s.player(150),e=s.enemy();e.id=77;e.defense=2;e.spdef=4;G.EnemyMgr.get=id=>id===77?e:null;
 G.Coop.begin({host:'host',members:[{uid:'host',dex:150},{uid:'peer',dex:150}]},p,{});
 const frame=[0,0,0,0,100,100,0,'shadow-ball',5,78,0,1,0,0,0,null];
 for(const [evolved,loss]of [[0,25],[1,25]]){const before=e.hp;receive('peer',{k:'f',p:frame,ev:[['h',77,100,'#fff',0,0,0,'shadow-ball',evolved]]});assert.equal(before-e.hp,loss);}
 G.Coop.end();
});

test('existing orbit projectiles keep attack category when the learned move evolves',()=>{
 const s=fixture(),{G}=s,p=s.player(6),m=G.Moves.instance('fire-spin',5);p.baseAtk=2;p.baseSpa=5;p.moves=[m];p.slots=[[m]];
 G.Combat.tick(0,p,0);assert.ok(G.Projectiles.all().length>0);assert.ok(G.Projectiles.all().every(o=>o.damageClass==='special'&&Math.abs(o.dmg-m.dmg*(5*.65+2*.35))<1e-7));
 assert.equal(G.Moves.evolve(m),true);G.Combat.tick(0,p,0);assert.ok(G.Projectiles.all().every(o=>o.damageClass==='special'&&o.evolved&&Math.abs(o.dmg-m.dmg*(5*.65+2*.35))<1e-7));
});
test('Z budgets and spawned projectile metadata use the 65/35 blended physical or special attack',()=>{
 const s=fixture(),{G}=s;s.load('js/systems/z-access.js');s.load('js/systems/z-moves.js');const p=s.player(6);G.Game.state='playing';G.Game.player=p;p.baseAtk=2;p.baseSpa=5;
 for(const [id,power]of [['rock-throw',2*.65+5*.35],['ember',5*.65+2*.35]]){
  G.Projectiles.clear();const m=G.Moves.instance(id);p.moves=[m];p.slots=[[m]];G.ZMoves.grant(G.DB.save,m.type);assert.equal(G.ZMoves.equip(G.DB.save,p.dex,m.type),true);p.zState=null;G.ZMoves.init(p,G.DB.save);
  assert.equal(G.ZMoves.arm(p),true);assert.equal(G.ZMoves.choose(p,0),true);close(p.zState.casts[0].budget,1200*power);
  G.ZMoves.tick(p,.01);assert.ok(G.Projectiles.all().length>0);assert.ok(G.Projectiles.all().every(o=>o.damageClass===m.damageClass));G.ZMoves.cancel(p);
 }
});
test('all 18 type pools cover every move kind and all non-buff moves evolve to Super-name without changing damageClass',()=>{
 const {G}=context('zh',false);
 const types=['normal','fire','water','grass','electric','psychic','poison','ground','flying','bug','rock','ice','fighting','ghost','dragon','fairy','steel','dark'];
 const kinds=['projectile','melee','beam','orbit','nova','aura','boomerang','chain','mine','meteor','turret','dash','trail','cone','buff'];
 for(const t of types)for(const k of kinds)assert.ok(G.Moves.ALL.some(m=>m.type===t&&m.kind===k),`missing ${t}:${k}`);
 for(const def of G.Moves.ALL){
  if(def.kind==='buff')continue;
  const m=G.Moves.instance(def.id,def.maxLvl);const cls=m.damageClass;
  assert.equal(G.Moves.evolve(m),true,def.id);assert.equal(m.damageClass,cls);assert.equal(m.name,'Súper-'+def.name);
 }
});
test('Bloom skills (nova and aura, both public and innate) apply +80% base cooldown and +110% base damage while non-Bloom skills stay unchanged',()=>{
 const {G}=context('zh',false);
 assert.equal(G.Moves.BLOOM_BALANCE.cdMult,1.8);assert.equal(G.Moves.BLOOM_BALANCE.dmgMult,2.1);
 // Public aura: giga-drain (pre-balance cd=0.55, dmg=11)
 const gd=G.Moves.BY_ID['giga-drain'];
 close(gd.cd,0.55*1.8);close(gd.dmg,11*2.1);
 // Public nova: heat-wave (pre-balance cd=1.25, dmg=16), bubble (pre-balance cd=1.0, dmg=11)
 const hw=G.Moves.BY_ID['heat-wave'];
 close(hw.cd,1.25*1.8);close(hw.dmg,16*2.1);
 const bb=G.Moves.BY_ID['bubble'];
 close(bb.cd,1.0*1.8);close(bb.dmg,11*2.1);
 // Innate aura: Bulbasaur innate_gen1_1 (raw cd=0.55, dmg=11)
 const bulb=G.Moves.BY_ID[G.FIXED_SKILLS[1]];
 assert.equal(bulb.kind,'aura');
 close(bulb.cd,0.55*1.8);close(bulb.dmg,11*2.1);
 // Innate nova: Caterpie innate_gen1_10 (raw cd=1.1, dmg=13)
 const cat=G.Moves.BY_ID[G.FIXED_SKILLS[10]];
 assert.equal(cat.kind,'nova');
 close(cat.cd,1.1*1.8);close(cat.dmg,13*2.1);
 // All innate Bloom skills match raw G.INNATE_SKILLS * (1.8 cd, 2.1 dmg); non-Bloom innate skills match raw 1:1
 let bloomInnate=0,nonBloomInnate=0;
 for(const raw of G.INNATE_SKILLS){
  const def=G.Moves.BY_ID[raw.id];
  if(raw.kind==='nova'||raw.kind==='aura'||raw.kind==='bloom'){
   bloomInnate++;
   close(def.cd,raw.cd*1.8);
   close(def.dmg,raw.dmg*2.1);
  }else{
   nonBloomInnate++;
   if(Number.isFinite(raw.cd))close(def.cd,raw.kind==='mine'?raw.cd*2:raw.cd);
   if(Number.isFinite(raw.dmg))close(def.dmg,raw.dmg);
  }
 }
 assert.ok(bloomInnate>0&&nonBloomInnate>0);
 // Instance & levelUp scale cleanly from the adjusted base values
 const inst1=G.Moves.instance('giga-drain',1);
 close(inst1.cd,0.55*1.8);close(inst1.dmg,11*2.1);
 // Non-Bloom public move stays untouched (ember: cd=0.52, dmg=18)
 const emb=G.Moves.BY_ID['ember'];
 close(emb.cd,0.52);close(emb.dmg,18);
});
