const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {context}=require('./battle_fixture.cjs');
function setup(dex=252,reuse=null){const x=reuse||context('zh',false),G=x.G;if(!reuse){G.LeaderAbilitiesConfig=require('./leader_config.cjs').read(process.cwd());x.load('js/data/leader-medals.js');G.LeaderMedals.install();x.load('js/systems/move-pp.js');x.load('js/entities/projectile.js');G.VFX={forMove:()=>({pal:'normal'}),forType:()=>({pal:'normal'})};G.Camera.sees=()=>true;Object.assign(G.World,{isFree:()=>true,isWall:()=>false,propsInCircle:()=>[],damageProp:()=>{},projectileBlock:()=>null,arenaContains:()=>true});G.Weather.force=kind=>G.Weather.current={kind};G.Weather.clear=()=>G.Weather.current=null;G.Weather.hasWeather=()=>!!G.Weather.current;for(const file of ['js/systems/economy.js','js/systems/combat.js','js/systems/leader-abilities.js','js/systems/leader-z-moves.js','js/systems/actor-status.js','js/systems/leader-johto.js','js/systems/leader-johto-z.js','js/systems/leader-hoenn.js','js/systems/leader-hoenn-z.js','js/systems/hoenn-terrain.js','js/systems/hoenn-market.js'])x.load(file);}
 x.enemies=[];G.Projectiles.clear();G.Combat.clearFields();const p=x.player(dex);p.addMove(G.Moves.startFor(p.mon));p.onDealt=()=>{};G.Game.player=p;G.Game.state='playing';G.Squad={actors:()=>x.players,roster:[],growth:()=>0,refresh:()=>{}};G.Expedition={active:true,run:{captain:p,trainerLevel:8,phase:'combat',day:1,cycle:1,gold:100,squadHp:20,kind:'battle',wave:{count:100,duration:120}}};const d=G.LeaderAbilities.definition(dex);G.DB.save.abilityMedals[G.LeaderMedals.medalsFor(dex).find(m=>m.leader).id]={at:1};G.LeaderAbilities.begin(G.Expedition.run);G.LeaderAbilities.beginBattle();return Object.assign(x,{p,d});}

test('Hoenn has 72 reviewed families, raw five-part text, 201 explicit Z dispatches and one Wynaut family',()=>{const {G}=setup();assert.equal(G.LeaderAbilities.zKinds.length,201);const c=JSON.parse(fs.readFileSync('config/leader_abilities_gen3.json'));assert.equal(c.families.length,72);assert.equal(G.LeaderMedals.family(360).generation,2);for(const d of c.families){assert.ok(d.estimate.length>12);assert.equal(d.description.zh.active,d.root===361?d.source.core.slice(1,-1).join('\n\n'):d.source.core.at(-2));assert.equal(d.description.zh.five,d.source.advances[0].trim());assert.ok(G.LeaderAbilities.zKinds.includes(d.active.kind));}});

test('every Hoenn manual Z executes through real combat without invalid projectiles or strategic HP healing',()=>{let shared;for(const d of JSON.parse(fs.readFileSync('config/leader_abilities_gen3.json')).families){const x=shared=setup(d.members.find(v=>v<=386),shared),{G,p}=x,e=x.enemy();e.hp=e.maxHp=1e7;e.x=p.x+100;e.poison=5;e.burn=3;e.shield=50;p.target=e;G.LeaderAbilities.state().charge=1;assert.equal(G.LeaderAbilities.activate(),true,d.id);for(let i=0;i<24;i++){G.LeaderAbilities.tick(.2);G.Combat.updateFields(.2);G.Projectiles.update(.2,p,G.EnemyMgr.all());G.Combat.resolve(.2,p,i*.2);}assert.equal(G.Expedition.run.squadHp,20,d.id);assert.ok([p.hp,p.atk,p.spa,p.spd,p.maxHp].every(Number.isFinite),d.id);for(const q of G.Projectiles.all())assert.ok([q.x,q.y,q.r,q.dmg].every(Number.isFinite),d.id);}});

test('paid move receipts cannot refund twice or loop permanent HP within one visit',()=>{const {G,p}=setup(316),r=G.Expedition.run,M=G.HoennMarket;r.phase='shop';M.enterShop(r,[]);const before=r.gold;assert.equal(M.buy(p,0),true);const bought=p.moves.at(-1);assert.ok(bought.hoennReceipt);assert.equal(M.sell(p,bought,true),true);assert.equal(r.gold,before);assert.equal(M.m().flatHp,5);assert.equal(M.sell(p,bought,true),false);assert.equal(M.buy(p,1),true);assert.equal(M.sell(p,p.moves.at(-1),true),false);});

test('debt stays separate from gold, income repays it once, and pearl growth is capped',()=>{let x=setup(325),{G}=x,r=G.Expedition.run,M=G.HoennMarket;r.phase='shop';r.gold=0;M.enterShop(r,[]);assert.equal(M.canPay(31,'too-big'),false);assert.ok(M.pay(4,'loan'));assert.equal(r.gold,0);assert.equal(M.m().debt,4);let report={totalGoldGained:3,baseWage:3};r.gold=3;M.captureBattle({kills:0,duration:60,weatherKinds:[]});M.settle(r,{victory:true,eventType:'battle',lockedGoldAtBattleStart:0},report);assert.equal(r.gold,0);assert.equal(M.m().debt,1);M.settle(r,{victory:true,eventType:'battle'},report);assert.equal(M.m().debt,1);
 x=setup(366);G=x.G;r=G.Expedition.run;M=G.HoennMarket;for(let day=1;day<=100;day++){r.day=day;M.captureBattle({kills:100,duration:60,weatherKinds:[]});M.settle(r,{victory:true,eventType:'battle',lockedGoldAtBattleStart:100},{totalGoldGained:3,baseWage:3});}assert.equal(M.m().pearl,20);r.phase='shop';assert.equal(M.sellPearl(),true);assert.equal(M.sellPearl(),false);});

test('Hoenn rewards require victory and are idempotent; wishes and gem choices persist as plain data',()=>{let x=setup(385),{G,p}=x,M=G.HoennMarket,r=G.Expedition.run;M.captureBattle({kills:100,duration:120,luckyStars:true});M.settle(r,{victory:false,eventType:'battle'},{totalGoldGained:0,baseWage:3});assert.equal(M.m().wishes.length,0);M.settle(r,{victory:true,eventType:'battle'},{totalGoldGained:3,baseWage:3});assert.equal(M.m().wishes.length,1);assert.equal(M.wish('gold'),true);assert.equal(M.wish('gold'),false);const copy=JSON.parse(JSON.stringify(M.m()));r.hoennMarket=copy;assert.equal(M.wish('free'),false);assert.equal(r.squadHp,20);});

test('manual form priority, poison conversion and explicit move mapping use combat game time',()=>{let x=setup(386),{G,p}=x;p.hp=p.maxHp*.2;G.LeaderAbilities.tick(2.1);assert.equal(G.LeaderHoenn.s().form,'defense');p.hp=p.maxHp;p.walking=true;G.LeaderAbilities.tick(.5);assert.equal(G.LeaderHoenn.s().form,'defense');x=setup(285);x.p.hp=x.p.maxHp*.5;assert.equal(x.G.ActorStatus.apply(x.p,'poison',3),true);const before=x.p.hp;x.G.LeaderAbilities.tick(1);assert.ok(x.p.hp>before);assert.equal(x.G.LeaderHoenn.tag({id:'hyper-voice'},'sound'),true);assert.equal(x.G.LeaderHoenn.tag({id:'bug-buzz'},'sound'),false);});


test('temporary Titan pillars use World queries, block movement and expire without surviving a new battle',()=>{const {G,p}=setup(377);G.LeaderHoenn.addRock(p.x+200,p.y,5);assert.equal(G.World.isFree(p.x+200,p.y,5),false);const rock=G.World.propsInCircle(p.x+200,p.y,30).find(r=>r.hoennRock);assert.ok(rock);p.hp=p.maxHp*.5;const before=p.hp;G.World.damageProp(rock,100);assert.ok(p.hp>before);assert.equal(G.World.isFree(p.x+200,p.y,5),true);G.LeaderHoenn.addRock(p.x+300,p.y,5);G.LeaderAbilities.tick(6);assert.equal(G.World.isFree(p.x+300,p.y,5),true);});

test('Groudon #383 drops elemental bonus, doubles own bloom splash range, and Lv.5 boosts burn vs Innate Shield by 200%',()=>{
 const x=setup(383),{G,p}=x;x.load('js/systems/boss-combat.js');
 G.Difficulty=Object.assign({},G.Difficulty,{current:4,factors:G.Difficulty?.factors||(()=>({hp:1,dmg:1,spd:1}))});G.Weather.mult=type=>type==='fire'?1.5:1;
 const ally=x.player(25);x.players=[p,ally];
 const fireM={id:'ember',kind:'projectile',type:'fire',dmg:20},groundM={id:'dig',kind:'melee',type:'ground',dmg:20,radius:60};
 const foe=x.enemy();foe.types=['normal'];foe.burn=0;
 // Base trait removes both +80% and Sun Fire elemental boosts cleanly.
 assert.ok(Math.abs(G.LeaderAbilities.outgoing(p,foe,{type:'fire'})*G.Weather.mult('fire')-1)<1e-6);
 assert.equal(G.LeaderAbilities.outgoing(p,foe,{type:'ground'}),1);
 // Own Bloom (aura & nova) gets 2x (+100%) splash range; squadmate Bloom stays 1x.
 const auraM={id:'giga-drain',kind:'aura',type:'grass',radius:80};
 assert.equal(G.LeaderAbilities.move(p,auraM).radius,160);
 assert.equal(G.LeaderAbilities.move(ally,auraM).radius,80);
 const novaM={id:'pollen-puff',kind:'nova',type:'bug',speed:200,size:7};
 const gNova=G.LeaderAbilities.move(p,novaM),aNova=G.LeaderAbilities.move(ally,novaM);
 assert.equal(gNova.speed,400);assert.equal(gNova.size,14);assert.equal(aNova.speed,200);assert.equal(aNova.size,7);
 const boss=x.enemy();boss.boss=true;boss.types=['normal'];boss.burnOwner=p;boss.innateShield={max:100,hp:100,state:'active',stunT:0,charge:0};
 G.Expedition.run.trainerLevel=1;
 G.BossCombat.damage(boss,10,{typeBondSecondary:true,typeBondDot:true,burnDot:true});
 assert.equal(boss.innateShield.hp,99);
 G.Expedition.run.trainerLevel=8;foe.burn=1;assert.equal(G.LeaderAbilities.outgoing(p,foe,groundM),1.5);
 G.BossCombat.damage(boss,10,{typeBondSecondary:true,typeBondDot:true,burnDot:true});
 assert.equal(boss.innateShield.hp,96);
});
