const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {context}=require('./battle_fixture.cjs');
function setup(dex=495,reuse=null){const x=reuse||context('zh',false),G=x.G;if(!reuse){G.LeaderAbilitiesConfig=require('./leader_config.cjs').read(process.cwd());x.load('js/data/leader-medals.js');G.LeaderMedals.install();x.load('js/systems/move-pp.js');x.load('js/entities/projectile.js');G.VFX={forMove:()=>({pal:'normal'}),forType:()=>({pal:'normal'})};G.Camera.sees=()=>true;Object.assign(G.World,{isFree:()=>true,isWall:()=>false,propsInCircle:()=>[],damageProp:p=>p.hp=0,projectileBlock:()=>null,arenaContains:()=>true});G.STARTER_ITEMS=[];G.Items.permitted=()=>true;G.Abilities.healEnemy=()=>0;G.ExpeditionSupplies={maxHp:()=>100,xpFactor:()=>1};G.Weather.force=kind=>G.Weather.current={kind};G.Weather.clear=()=>G.Weather.current=null;G.Weather.hasWeather=()=>!!G.Weather.current;for(const file of ['js/systems/economy.js','js/systems/combat.js','js/systems/leader-abilities.js','js/systems/leader-z-moves.js','js/systems/actor-status.js','js/systems/leader-johto.js','js/systems/leader-johto-z.js','js/systems/leader-hoenn.js','js/systems/leader-hoenn-z.js','js/systems/hoenn-terrain.js','js/systems/hoenn-market.js','js/systems/leader-sinnoh.js','js/systems/leader-sinnoh-z.js','js/systems/leader-unova.js','js/systems/leader-unova-z.js','js/systems/unova-market.js'])x.load(file);}
 x.enemies=[];G.Projectiles.clear();G.Combat.clearFields();const p=x.player(dex);p.addMove(G.Moves.startFor(p.mon));p.onDealt=()=>{};G.Game.player=p;G.Game.state='playing';G.Squad={active:true,actors:()=>x.players,roster:[],growth:()=>0,refresh:()=>{}};G.Expedition={active:true,run:{captain:p,trainerLevel:8,phase:'combat',day:1,cycle:1,gold:100,squadHp:20,kind:'battle',wave:{count:100,duration:120},shopFreeRefreshes:0}};const d=G.LeaderAbilities.definition(dex);G.DB.save.abilityMedals[G.LeaderMedals.medalsFor(dex).find(m=>m.leader).id]={at:1};G.LeaderAbilities.begin(G.Expedition.run);G.LeaderAbilities.beginBattle();return Object.assign(x,{p,d});}
function ally(x,dex=25){const p=new x.G.Player(x.G.DEX_BY[dex]);p.isSquadMember=true;p.squadId='a'+x.players.length;p.rank=1;p.addMove(x.G.Moves.startFor(p.mon));x.players.push(p);x.G.Squad.roster.push(p);return p;}


test('all 76 families retain authored five-part text, family medals, and explicit reviewed Z definitions',()=>{const {G}=setup(),c=require('../config/leader_abilities_gen5.json');assert.equal(c.families.length,76);assert.equal(G.LeaderAbilities.zKinds.length,321);for(const d of c.families){assert.ok(d.estimate.length>15,d.root);for(const k of ['base','active','cost','five','eight'])assert.equal(d.description.zh[k],d.source.parts[k].join('\n\n'));assert.ok(G.LeaderAbilities.zKinds.includes(d.active.kind),d.root);for(const dex of d.members)assert.equal(G.LeaderMedals.family(dex).root,d.root);}assert.equal(G.LeaderMedals.family(616).root,617);});
test('every Unova Z dispatches through real combat, remains finite, and cannot restore strategic HP',()=>{let shared;for(const d of require('../config/leader_abilities_gen5.json').families){const x=shared=setup(d.root,shared),{G,p}=x;const e=x.enemy();e.hp=e.maxHp=1e8;e.x=p.x+Math.cos(p.aim)*70;e.y=p.y+Math.sin(p.aim)*70;e.shield=30;p.target=e;G.LeaderAbilities.state().charge=1;assert.equal(G.LeaderAbilities.activate(),true,d.root);for(let i=0;i<32;i++){G.LeaderAbilities.tick(.2);G.Combat.updateFields(.2);G.Projectiles.update(.2,p,x.enemies);G.Combat.resolve(.2,p,i*.2);}if(d.active.power>0)assert.ok(e.hp+(e.shield||0)<e.maxHp+30,'Z dealt no damage: '+d.root);assert.equal(G.Expedition.run.squadHp,20,d.root);assert.ok([p.hp,p.maxHp,p.atk,p.spa,p.spd].every(Number.isFinite),d.root);for(const shot of G.Projectiles.all())assert.ok([shot.x,shot.y,shot.r,shot.dmg].every(Number.isFinite),d.root);}});
test('Bisharp samples strategic HP history only within this battle; no actor HP or healing exploit',()=>{const {G,p,enemy}=setup(624),e=enemy(),m=G.Moves.instance('dark-pulse');const L=G.LeaderAbilities,U=G.LeaderUnova,r=G.Expedition.run;r.squadHp=80;L.beginBattle();assert.ok(Math.abs(L.outgoing(p,e,m)-1.12)<1e-8);p.hp=1;assert.ok(Math.abs(L.outgoing(p,e,m)-1.12)<1e-8);r.squadHp=40;L.tick(.1);r.squadHp=90;L.tick(.1);assert.equal(U.s().squadLow,.4);assert.ok(Math.abs(L.outgoing(p,e,m)-1.36)<1e-8);L.beginBattle();assert.equal(U.s().squadLow,.9);});
test('Contrary exclusive Leaf Storm stacks cap, temporary buffs reverse, PP and strategic HP do not change',()=>{const {G,p}=setup(495),L=G.LeaderAbilities;const m=G.Moves.instance('leaf-storm'),spa=p.spa;for(let i=0;i<20;i++)L.onCast(p,m);assert.equal(G.LeaderUnova.s().contraryStacks,6);assert.ok(Math.abs(p.spa/spa-2.2)<1e-8);p.addBuff('atk',-.2,3,1);assert.equal(p.buffFraction('atk'),.2);p.addBuff('def',.1,3,1);assert.equal(p.buffFraction('def'),-.1);assert.equal(G.Expedition.run.squadHp,20);const other=setup(501);other.G.LeaderAbilities.onCast(other.p,m);assert.equal(other.G.LeaderUnova.s().contraryStacks,undefined);});
test('Crustle direct hit caps at 25% max HP; status damage is excluded',()=>{const {G,p}=setup(557),L=G.LeaderAbilities;p.hp=p.maxHp;assert.equal(L.incoming(p,p.maxHp*3,'water',{kind:'contact'}),p.maxHp*.25);assert.ok(L.incoming(p,p.maxHp*.4,'water',{kind:'status'})>p.maxHp*.25);});
test('Alomomola heals only living critical members; captain health costs preserve wound ratio',()=>{let x=setup(594),{G,p}=x,a=ally(x),b=ally(x,1);p.hp=p.maxHp*.2;a.hp=a.maxHp*.5;b.dead=true;b.hp=0;G.LeaderAbilities.state().charge=1;G.LeaderAbilities.activate();assert.equal(p.hp,p.maxHp);assert.equal(a.hp,a.maxHp*.5);assert.equal(b.hp,0);x=setup(648);G=x.G;p=x.p;p.hp=p.maxHp*.2;const hp=p.maxHp;G.LeaderAbilities.tick(.1);assert.ok(Math.abs(p.maxHp/hp-.8)<1e-8);assert.ok(Math.abs(p.hp/p.maxHp-.2)<1e-8);G.LeaderAbilities.tick(.1);assert.ok(Math.abs(p.maxHp/hp-.8)<1e-8);});
test('configs are free, restricted to safe phases, survive battles and do not change permanent dex',()=>{let x=setup(646),{G,p}=x,U=G.LeaderUnova,r=G.Expedition.run;r.phase='shop';r.trainerLevel=4;assert.equal(U.configure('kyurem','black'),false);r.trainerLevel=5;assert.equal(U.configure('kyurem','black'),true);assert.equal(r.gold,100);r.phase='combat';G.LeaderAbilities.beginBattle();assert.equal(r.unovaConfig.kyurem,'black');assert.equal(p.dex,646);assert.equal(U.configure('kyurem','white'),false);x=setup(649);G=x.G;G.Expedition.run.phase='shop';assert.equal(G.LeaderUnova.configure('drive','fire'),true);G.Expedition.run.phase='combat';G.LeaderAbilities.beginBattle();assert.equal(G.Expedition.run.unovaConfig.drive,'fire');assert.equal(x.p.dex,649);});
test('multi-hit Z budget applies across one cast and starts fresh next cast; passive attacks remain unbudgeted',()=>{const {G,p,enemy}=setup(613),e=enemy(),U=G.LeaderUnova;e.boss=true;e.hp=e.maxHp=1e8;const limit=G.LeaderAbilities._z.budget(p)*.65,m={unovaZ:true,sinnohZ:true,type:'ice',damageClass:'physical'};U.s().zToken=1;let sum=0;for(let i=0;i<12;i++)sum+=G.LeaderAbilities._z.direct(p,e,1e9,'ice',m);assert.ok(sum<=limit+12);assert.ok(sum>0);const before=e.hp;G.LeaderAbilities._z.direct(p,e,100,'ice',{});assert.ok(e.hp<before);U.s().zToken++;assert.ok(U.zBudget(e,10,m)>0);});

test('Gen5 victory resources settle once, Audino doubles only Pokémon XP, and retired move offers grant no discounts',()=>{let x=setup(531),{G,p}=x,r=G.Expedition.run,M=G.HoennMarket;let xp=0;G.Game.expeditionGainXp=amount=>{xp+=amount*p.effectiveXpMul;};M.captureBattle({unova:{healthy:true,pokemonXp:12,kills:100}});const report={baseWage:3,totalGoldGained:3};M.settle(r,{victory:true,eventType:'battle'},report);assert.equal(report.unovaXpBonus,12);assert.equal(xp,12);assert.equal(r.gold,101);M.settle(r,{victory:true,eventType:'battle'},report);assert.equal(xp,12);assert.equal(r.gold,101);x=setup(509,x);G=x.G;r=G.Expedition.run;M=G.HoennMarket;r.phase='shop';M.enterShop(r,[]);assert.equal(M.plan(4,'move:test:1').free,0);assert.equal(M.m().goods,undefined);});

test('passive captain lessons across Hoenn, Sinnoh and Unova settle once per victory',()=>{
  let shared;
  for(const [dex,wins,battle] of [
    [280,3,{}],[311,2,{}],[316,2,{kills:35}],[343,2,{}],[351,1,{weatherKinds:['rain']}],
    [352,2,{}],[415,2,{honey:3}],[494,2,{}],[509,2,{unova:{stolenGold:3}}],[568,2,{unova:{scrap:5}}]
  ]){
    const x=shared=setup(dex,shared),{G,p}=x,r=G.Expedition.run,M=G.HoennMarket;
    const move=G.Moves.instance('tackle',1);
    p.moves=[move,G.Moves.instance('ember',5)];
    if(dex===311)p.moves[1].type='electric';
    const settle=(victory=true)=>M.settle(r,{victory,eventType:dex===343?'elite':'battle',cleared:true,lockedGoldAtBattleStart:9},{baseWage:3,totalGoldGained:3});
    settle(false);
    assert.equal(M.m().lesson,undefined);
    if([351,415,494,568].includes(dex)){
      r.trainerLevel=4;r.day++;M.captureBattle({kills:0,...battle});settle();
      assert.equal(M.m().lesson,undefined);r.trainerLevel=5;
    }
    if(dex===352){
      r.day++;M.settle(r,{victory:true,eventType:'battle',lockedGoldAtBattleStart:10},{baseWage:3,totalGoldGained:3});
      assert.equal(M.m().lesson.points,0);
    }
    for(let i=1;i<=wins;i++){
      r.day++;
      M.captureBattle({kills:0,elite:0,...battle});
      settle();settle();
      assert.equal(move.lvl,i===wins?2:1,'dex '+dex+' win '+i);
      assert.equal(p.moves[1].lvl,5);
      r.hoennMarket=JSON.parse(JSON.stringify(M.m()));
    }
    if(dex===316){assert.equal(M.m().flatHp,5);assert.equal(M.m().lesson.points,10);}
    if(dex===415)assert.equal(M.m().honeyChoice.count,4);
    if(dex===351){
      move.evolved=true;r.day++;M.captureBattle(battle);settle();
      assert.equal(M.m().lesson.bank,true);
      r.day++;move.evolved=false;settle();
      assert.equal(move.lvl,3);assert.equal(M.m().lesson.bank,false);
    }
  }
});
