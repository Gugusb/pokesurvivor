/* Focused regression coverage for finite pack rights, vendors and per-run supplies. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{context}=require('./battle_fixture.cjs');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
function setup(){const s=context('zh',false),g=s.G;g.TrainerTalentsConfig=JSON.parse(fs.readFileSync('config/trainer_talents.json','utf8'));for(const f of ['js/data/egg-groups.js','js/data/expedition-quality.js','js/systems/expedition-quality.js','js/entities/projectile.js','js/systems/expedition-rules.js','js/systems/squad.js','js/systems/expedition-growth.js','js/systems/squad-bonds.js','js/systems/move-pp.js','js/data/starter-items.js','js/data/breakthrough-items.js','js/data/expedition-cards.js','js/systems/card-packs.js','js/systems/expedition-supplies.js','js/systems/trainer-talents.js'])s.load(f);g.Sprites.preload=()=>{};const r={...g.Economy.create(),captain:s.player(4),pool:g.DEX,phase:'route',day:1,emblems:{}},cap=r.captain;g.Game.player=cap;g.Expedition={run:r,active:true};g.Squad.begin(cap);r.unitPool=new g.UnitPool(g.DEX);const C=g.CardPacks,S=g.ExpeditionSupplies,T=g.TrainerTalents;C.normalize(g.DB.save);S.restore(r);T.begin(r);const unlock=id=>g.DB.save.cardPack.taken[id]=1;
 const pick=id=>{const serial=++r.talentSequence;r.pendingTalentPicks=[{serial,targetLevel:2,tier:T.by(id).tier,offers:[id],seen:[id]}];return T.choose(r,serial,id);};return {...s,g,r,cap,C,S,T,unlock,pick};}
test('legacy categories migrate to every child; new accounts only roll owned fruit targets, family weights stay one',()=>{const {g,C,unlock}=setup(),save=g.DB.save;unlock('fruit:type');unlock('fruit:slot');const p=C.normalize(save);for(const d of g.ExpeditionCards.FRUITS.filter(d=>d.id.startsWith('fruit:type:')||d.id.startsWith('fruit:slot:')))assert.equal(p.taken[d.id],1);const fresh=C.normalize({coins:0});assert.equal(fresh.taken['fruit:type:fire'],0);save.cardPack=fresh;unlock('fruit:type:water');unlock('fruit:skill:buff');const cards=g.ExpeditionGrowth.levelCards();assert.equal(cards.length,2);for(const c of cards){assert.equal(c.w,1);for(let i=0;i<15;i++)assert.equal(c.materialize().target,c.key==='fruit:type'?'water':'buff');}});
test('permanent copies freeze at run start, maxHp & startShield pack growth are retired, 1-battle shield expires regardless of win or loss',()=>{const {g,r,cap,S,C}=setup(),p=g.DB.save.cardPack.taken;for(const id of ['expedition:maxHp','expedition:startShield']){assert.equal(C.BY[id].retired,true);assert.ok(!C.packBy['long-march'].cards.some(c=>c.id===id));}for(const [key,n]of [['startGold',3],['startShield',10],['maxHp',10],['startLevel',5],['jarCapacity',20],['jarExtraction',10]])p['expedition:'+key]=n;const gold=r.gold;S.begin(r);assert.equal(r.gold,gold+3);assert.equal(cap.level,6);assert.equal(r.squadHp,4);assert.equal(r.squadShield,0);assert.equal(S.jarMax(r),15000);assert.equal(S.extraction(r),1.5);assert.equal(S.deposit(r,20000),15000);assert.equal(S.deposit(r,5),0);r.squadHp=1.5;S.restore(r);assert.equal(r.gold,gold+3);assert.equal(r.squadHp,1.5);assert.equal(cap.level,6);r.squadShield=1;const d={applied:1};S.absorb(r,d);assert.equal(d.applied,0);assert.equal(d.shieldAbsorbed,1);assert.equal(r.squadShield,0);r.squadShield=1;const dWin={applied:0};S.absorb(r,dWin);assert.equal(dWin.applied,0);assert.equal(dWin.shieldAbsorbed,0);assert.equal(dWin.shieldBefore,1);assert.equal(r.squadShield,0);});
test('Fate item shop sells 3 unique items with 1 refresh and day-scaled 12-36G pricing; non-infinite items cannot be repurchased',()=>{const {g,r,cap,S,C,unlock}=setup();for(const it of g.ExpeditionCards.ITEMS)unlock('item:'+it.id);C.toggle(g.DB.save,'campkit');assert.ok(!g.Items.permitted(g.Items.BY.campkit));assert.ok(g.Items.gain(cap,'talentseal'));assert.ok(g.Items.remove(cap,'talentseal'));assert.equal(g.Items.gain(cap,'talentseal'),false);r.phase='item-shop';r.gold=200;r.day=1;assert.equal(S.itemPrice(r,'studycharm'),12);r.day=30;assert.ok(S.itemPrice(r,'studycharm')>=22&&S.itemPrice(r,'studycharm')<=26);r.day=60;assert.equal(S.itemPrice(r,'studycharm'),36);r.day=100;assert.equal(S.itemPrice(r,'studycharm'),36);r.day=1;S.prepareItems(r);assert.equal(r.itemShopOffers.length,3);assert.ok(r.itemShopOffers.every(o=>!S.unlimited(o.id)),'all 3 Fate item-shop offers should be unique items');assert.equal(S.canRefreshItems(r),true);assert.equal(S.refreshItems(r),true);assert.equal(r.itemShopOffers.length,3);assert.equal(S.canRefreshItems(r),false);assert.equal(S.refreshItems(r),false);const firstId=r.itemShopOffers[0].id;assert.ok(S.buyItem(r,0));assert.equal(r.gold,200-12);assert.equal(r.itemShopOffers[0].sold,true);assert.equal(g.Items.count(cap,firstId),1);});
test('merchant guarantees reserve actual copies and release unsold stock without creating items; high-star prices match crafting',()=>{const {g,r,S}=setup();r.phase='peddler';r.trainerLevel=6;r.gold=1000;assert.ok(g.Squad.recruit(7));const before=JSON.stringify([...r.unitPool.stock]);assert.ok(S.merchant(r,'owned'));assert.ok(r.merchantOffers.slice(0,2).every(o=>[4,7].includes(o.dex)));const first=JSON.stringify(r.merchantOffers);assert.equal(S.merchant(r,'stars'),false);assert.equal(JSON.stringify(r.merchantOffers),first);S.leave(r);assert.equal(JSON.stringify([...r.unitPool.stock]),before);assert.ok(S.merchant(r,'stars'));for(const o of r.merchantOffers.slice(0,2)){assert.ok(o.rank>=2);assert.equal(o.poolCopies,3**(o.rank-1));assert.equal(o.cost,g.ExpeditionRules.monCost(g.DEX_BY[o.dex])*o.poolCopies+2);}S.leave(r);assert.equal(JSON.stringify([...r.unitPool.stock]),before);assert.equal(S.merchant(r,'arbitrary'),false);});
test('all active talents except silver_potion_kit have explicit enhancements, Field Medic Kit does not consume Inspiration Seal',()=>{const {g,r,cap,S,T,unlock,pick}=setup();for(const d of T.catalogue()){if(d.id==='silver_potion_kit')assert.equal(d.enhanced,undefined);else assert.ok(d.enhanced?.desc.zh&&d.enhanced?.desc.en&&d.enhanced?.desc.es,d.id);}unlock('item:talentseal');g.Items.gain(cap,'talentseal');r.squadHp=2;assert.ok(pick('silver_potion_kit'));assert.equal(T.maxHp(r),5);assert.equal(r.squadHp,3);assert.equal(r.trainerTalents.at(-1).enhanced,false);assert.equal(g.Items.count(cap,'talentseal'),1);r.gold=200;assert.ok(pick('gold_devon_investment'));assert.equal(r.gold,0);assert.equal(T.investments(r)[0].total,300);assert.equal(r.trainerTalents.at(-1).enhanced,true);assert.equal(g.Items.count(cap,'talentseal'),0);assert.ok(!S.canGain(cap,'talentseal'));assert.ok(pick('silver_basic_training'));assert.equal(r.trainerTalents.at(-1).enhanced,false);close(T.sum('atkPct'),.08);r.day+=20;assert.equal(T.repayInvestments(r),300);});
test('Pinch Instinct is removed from active pool and battleEnd performs no legacy blaze healing',()=>{
 const {r,T}=setup();assert.equal(T.by('gold_blaze_instinct'),undefined);r.squadHp=1;r.phase='battle-result';assert.equal(T.battleEnd(r),0);assert.equal(r.squadHp,1);
});
test('merchant recruits obey trainer-level quality caps except quality mode allowing +1 tier',()=>{
 const {g,r,S}=setup();r.phase='peddler';r.trainerLevel=3;r.gold=1000;
 assert.ok(g.Squad.recruit(1));
 for(const mode of ['stars','owned','skill','type']){
  for(let k=0;k<25;k++){
   assert.ok(S.merchant(r,mode),mode);
   for(const o of r.merchantOffers)assert.ok(g.ExpeditionQuality.quality(o.dex)<=3,`${mode} Lv.3 rolled Q${g.ExpeditionQuality.quality(o.dex)} (#${o.dex})`);
   S.leave(r);
  }
 }
 // Captain Mewtwo (Q5) alone at Lv.3 cannot bypass quality cap in owned mode
 r.captain=new g.Player(g.DEX_BY[150]);g.Game.player=r.captain;g.Squad.begin(r.captain);r.unitPool=new g.UnitPool(g.DEX);
 assert.equal(r.unitPool.drawOwned([r.captain],Math.random,3),null);
 assert.equal(S.merchant(r,'owned'),false);
 // quality mode ("品质优选") at Lv.3 can access +1 tier (Q4) while still never overflowing to Q5
 let sawQ4=false;
 for(let k=0;k<60;k++){
  assert.ok(S.merchant(r,'quality'));
  for(const o of r.merchantOffers){const q=g.ExpeditionQuality.quality(o.dex);assert.ok(q<=4,`quality Lv.3 rolled Q${q}`);if(q===4)sawQ4=true;}
  S.leave(r);
 }
 assert.ok(sawQ4,'quality mode at Lv.3 should be able to roll Q4');
});
test('regular map excludes removed events, includes Fate (weight 2), and Fate sub-events start equal and halve on trigger',()=>{const {g}=setup(),R=g.ExpeditionRules;const removed=new Set(['item-shop','peddler','wild','training','pokemon-training']);const counts={};for(let i=0;i<5000;i++){const map=R.matrix(1,()=>(i+.5)/5000,4,{'item-shop':true,peddler:true});for(let r=1;r<20;r++){const k=map[r][0].kind;assert.ok(!removed.has(k),`removed regular event appeared on map: ${k}`);counts[k]=(counts[k]||0)+1;}}assert.ok(counts.fate>0,'fate event must appear on map');assert.equal(g.EconomyConfig.eventWeights.fate,2);assert.equal(g.EconomyConfig.wild.minEncounters,3);assert.equal(g.EconomyConfig.wild.maxEncounters,3);
  const w=R.initFateWeights();assert.equal(Object.keys(w).length,8);for(const v of Object.values(w))assert.equal(v,1);
  const first=R.rollFate(w,()=>0);assert.equal(first,'item-shop');assert.equal(w[first],0.5);
  const again=R.rollFate(w,()=>0);assert.equal(again,'item-shop');assert.equal(w[again],0.25);
  assert.equal(w.peddler,1);
});
test('skill specialization removes max-level prerequisite across Specialization and ExpeditionTraining, and cycleType spawns at ~50% in normal battles',()=>{
  const ctx=setup(),{g,r,cap}=ctx;
  ctx.load('js/systems/specialization.js');ctx.load('js/systems/expedition-training.js');
  if(!cap.moves.length)cap.addMove(g.Moves.startFor(cap.mon));
  const m=cap.moves[0];assert.equal(m.lvl,1);
  assert.ok(g.Specialization.eligible(cap).includes(m),'Lv.1 move must be eligible for specialization');
  cap.specTokens=1;const offer=g.Specialization.offers(m)[0];assert.ok(g.Specialization.apply(cap,m,offer),'apply should succeed on Lv.1 move');
  r.trainingModes=['specialize'];
  const trainChoices=g.ExpeditionTraining.choices('specialize',r);
  assert.ok(trainChoices.some(c=>c.owner===cap&&c.move===m),'ExpeditionTraining specialize should include Lv.1 moves');
  // Cycle type rolling
  const t1=g.ExpeditionRules.rollCycleType(r.pool,null,()=>0.2);assert.ok(g.U.TYPE_NAME[t1]);
  const t2=g.ExpeditionRules.rollCycleType(r.pool,t1,()=>0.2);assert.notEqual(t2,t1,'next cycle should prefer a different type');
});
test('expedition starts with one random quality-1 companion and up to +3 more via startCompanion pack card',()=>{
  {const {C}=setup(),card=C.BY['expedition:startCompanion'];assert.ok(card);assert.equal(card.max,3);assert.ok(C.packBy['long-march'].cards.includes(card));}
  {const {g,r,S}=setup();S.begin(r);const added=S.grantStartingCompanions(r);assert.equal(added.length,1);assert.equal(g.Squad.roster.length,1);assert.equal(g.Squad.deployed().length,1);assert.equal(g.ExpeditionQuality.quality(added[0]),1);assert.equal(r.unitPool.stock.get(g.MonProgression.rootFor(added[0].dex)),g.EconomyConfig.unitTiers[1].poolPerSpecies-1);}
  {const {g,r,S}=setup();g.DB.save.cardPack.taken['expedition:startCompanion']=3;S.begin(r);const added=S.grantStartingCompanions(r);assert.equal(added.length,4);const totalCopies=g.Squad.roster.reduce((n,m)=>n+(m.poolCopies||1),0);assert.equal(totalCopies,4);for(const m of g.Squad.roster)assert.equal(g.ExpeditionQuality.quality(m),1);}
});
test('inviteChance is retired, loot UI omits companion section, and all growth fruits use unified 全队xxxx naming without 半效 or 未来 wording',()=>{
  const ctx=setup(),{g,r,cap,S,C,unlock}=ctx;
  assert.equal(C.BY['expedition:inviteChance'].retired,true);
  assert.ok(!C.packBy['long-march'].cards.some(c=>c.id==='expedition:inviteChance'));
  assert.equal(C.BY['expedition:clearHeal'].retired,true);
  assert.ok(!C.packBy['long-march'].cards.some(c=>c.id==='expedition:clearHeal'));
  r.permanentPerks={...r.permanentPerks,clearHeal:2};
  r.squadHp=2;
  S.battleEnd(r,true);
  assert.equal(r.squadHp,2,'retired clearHeal must not heal Trainer HP on full clear');
  assert.equal(S.inviteBonus(r),0);
  assert.equal(g.EconomyConfig.earlyCompanionBattles,0);
  assert.equal(g.EconomyConfig.clearCompanionChance,0);
  ctx.load('js/systems/levelup.js');
  for(const d of g.ExpeditionCards.FRUITS)unlock(d.id);
  const allCards=[...g.LevelUp.offer(cap,3),...g.ExpeditionGrowth.levelCards().map(c=>c.materialize?c.materialize():c)];
  assert.ok(allCards.length>=6);
  for(const c of allCards){
    assert.ok(c.title.startsWith('全队'),`fruit title must start with 全队: ${c.title}`);
    assert.ok(c.desc.startsWith('全队'),`fruit desc must start with 全队: ${c.desc}`);
    assert.ok(!/半效|未来/.test(`${c.title} ${c.desc} ${c.tag||''}`),`forbidden legacy wording in ${JSON.stringify(c)}`);
  }
});
