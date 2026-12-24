/* Pure rules shared by the expedition UI, tests and account service. */
G.ExpeditionRules = (() => {
  const DAYS=20, COLS=7, MAX_SHOP=6, FINAL_CHASE=20;
  const days=()=>G.EconomyConfig?.cycleLengthDays||DAYS;
  const weights=[['battle',10],['elite',2],['shop',5],['rest',1.875],['fate',2]];
  const FATE_EVENTS=Object.freeze([
    'item-shop','peddler','wild','fate-captain-skill','fate-member-replace','fate-specialize','fate-link','pokemon-training',
    'fate-treasure','fate-barter','fate-berry-manor','fate-berry-plant','fate-mystery-egg','fate-contest'
  ]);
  const FATE_WEIGHTS=Object.freeze({
    'item-shop':128,'peddler':128,'wild':128,'fate-captain-skill':128,'fate-member-replace':128,'fate-specialize':128,'fate-link':128,'pokemon-training':128,
    'fate-treasure':128,'fate-barter':128,'fate-berry-manor':64,'fate-berry-plant':64,'fate-mystery-egg':64,'fate-contest':64
  });
  function fateSubEvents(){return G.EconomyConfig?.fate?.subEvents?.length?G.EconomyConfig.fate.subEvents:FATE_EVENTS;}
  function fateInitialWeight(id){return G.EconomyConfig?.fate?.initialWeights?.[id]??FATE_WEIGHTS[id]??128;}
  function initFateWeights(existing=null){
    const out={};
    for(const k of fateSubEvents()){const v=Number(existing?.[k]);out[k]=Number.isFinite(v)&&v>0?v:fateInitialWeight(k);}
    return out;
  }
  function isFateEligible(id,run=null){
    if(id==='fate-link'){
      const moves=run?.captain?.moves?.length??0;
      return moves>=2;
    }
    if(id==='fate-barter'){
      if(G.FateEvents?.hasBarterItems)return G.FateEvents.hasBarterItems(run?.captain);
      const held=run?.captain?.specialItems||{};
      return Object.entries(held).some(([itemId,cnt])=>cnt>0&&G.Items?.BY?.[itemId]?.infinite===false);
    }
    return true;
  }
  function rollFate(fateWeights,rng=Math.random,run=null){
    if(typeof rng==='object'&&rng!==null){run=rng;rng=Math.random;}
    const w=initFateWeights(fateWeights);
    const keys=fateSubEvents().filter(k=>isFateEligible(k,run));
    const pool=keys.length?keys:fateSubEvents();
    const total=pool.reduce((s,k)=>s+(w[k]||0),0);
    let n=rng()*total,picked=pool[0];
    for(const k of pool){n-=(w[k]||0);if(n<0){picked=k;break;}}
    const decay=G.EconomyConfig?.fate?.decayFactor??0.5;
    w[picked]=Math.max(1,(w[picked]||fateInitialWeight(picked))*decay);
    if(fateWeights&&typeof fateWeights==='object')Object.assign(fateWeights,w);
    return picked;
  }
  function rollCycleType(poolList,prevType=null,rng=Math.random){
    const allTypes=Object.keys(G.Types?.CHART||{normal:1,fire:1,water:1,grass:1,electric:1,ice:1,fighting:1,poison:1,ground:1,flying:1,psychic:1,bug:1,rock:1,ghost:1,dragon:1,dark:1,steel:1,fairy:1});
    const present=poolList?.length?[...new Set(poolList.flatMap(p=>p.types||[]).filter(t=>allTypes.includes(t)))]:allTypes;
    const base=present.length?present:allTypes;
    const distinct=prevType&&base.length>1?base.filter(t=>t!==prevType):base;
    return distinct[Math.min(distinct.length-1,Math.floor(rng()*distinct.length))];
  }
  function roll(rng=Math.random,tier=4){const base=G.EconomyConfig?Object.entries(G.EconomyConfig.eventWeights):weights;const table=base.filter(([id,w])=>w>0&&(G.LeagueRank?.allows(id,tier)??true));let n=rng()*table.reduce((n,[,w])=>n+w,0);for(const [id,w]of table){n-=w;if(n<0)return id;}return table[0][0];}
  function matrix(cycle=1,rng=Math.random,tier=4,events={}){
    const types=Object.keys(G.Types?.CHART||{normal:1,fire:1,water:1,grass:1,electric:1,ice:1,fighting:1,poison:1,ground:1,flying:1,psychic:1,bug:1,rock:1,ghost:1,dragon:1,dark:1,steel:1,fairy:1});
    const d=days(),m=Array.from({length:d+1},(_,r)=>Array.from({length:COLS},(_,c)=>{
      const kind=r===0?'start':r===d?'boss':roll(rng,tier,events);
      return kind==='elite'?{kind,row:r,col:c,day:(cycle-1)*d+r,eliteType:types[Math.floor(rng()*types.length)]}:{kind,row:r,col:c,day:(cycle-1)*d+r};
    }));
    if(d>1){const rr=1+Math.floor(rng()*(d-1)),rc=Math.floor(rng()*COLS);m[rr][rc].kind='rift';delete m[rr][rc].eliteType;}
    return m;
  }
  const reachable=(row,col,r,c)=>r===row+1&&c>=0&&c<COLS&&Math.abs(c-col)<=1;
  const cycleOf=day=>Math.floor(Math.max(0,day-1)/days())+1;
  const capacity=level=>{
    if(G.Economy?.levelRow)return G.Economy.levelRow(level).squadCap;
    if(G.EconomyConfig?.levels?.length){const levels=G.EconomyConfig.levels,last=levels.at(-1),lv=Math.max(1,Math.floor(Number(level)||1));const found=levels.find(row=>row.level===lv);return found?found.squadCap:last.squadCap+Math.max(0,lv-last.level);}
    return 3+Math.max(1,level);
  };
  const upgradeCost=level=>60+level*45;
  const DIFF_HP=[0,.65,.82,1,1.15,1.35,1.65,2.05,2.6];
  const MONSTER_LV_DEFAULT={
    xpPerLv:100,hpBase:4.0625,hpPerLv:0.40625,dmgBase:1.0,dmgPerLv:0.013,spdBase:1.0,spdPerLv:0.0011,spdCap:1.8,
    baseDayXp:30,baseBattleXp:30,cycleXpMults:[1.0,4.5,11.4],endlessCycleBase:1.8,
    potentialTierBonus:{silver:0,great:0.03,ultra:0.06,master:0.1},
    difficulty:[
      {star:1,hpGrowthMul:1.0,dmgGrowthMul:1.0,baseCycleEndXp:320,damageReduction:0.0,resistancePerLv:0},
      {star:2,hpGrowthMul:1.15,dmgGrowthMul:1.15,baseCycleEndXp:370,damageReduction:0.02,resistancePerLv:0},
      {star:3,hpGrowthMul:1.38,dmgGrowthMul:1.3,baseCycleEndXp:430,damageReduction:0.06,resistancePerLv:0},
      {star:4,hpGrowthMul:1.65,dmgGrowthMul:1.48,baseCycleEndXp:490,damageReduction:0.1,resistancePerLv:0},
      {star:5,hpGrowthMul:1.98,dmgGrowthMul:1.68,baseCycleEndXp:560,damageReduction:0.15,resistancePerLv:0},
      {star:6,hpGrowthMul:2.35,dmgGrowthMul:1.9,baseCycleEndXp:640,damageReduction:0.2,resistancePerLv:0},
      {star:7,hpGrowthMul:2.75,dmgGrowthMul:2.15,baseCycleEndXp:720,damageReduction:0.25,resistancePerLv:0},
      {star:8,hpGrowthMul:3.2,dmgGrowthMul:2.4,baseCycleEndXp:820,damageReduction:0.3,resistancePerLv:1}
    ]
  };
  const BATTLE_EVENT_KINDS=new Set(['battle','elite','rift','boss']);
  function monsterCfg(){
    const c=G.EconomyConfig?.monsterLevel;
    return c?{...MONSTER_LV_DEFAULT,...c,potentialTierBonus:{...MONSTER_LV_DEFAULT.potentialTierBonus,...(c.potentialTierBonus||{})},difficulty:Array.isArray(c.difficulty)&&c.difficulty.length?c.difficulty:MONSTER_LV_DEFAULT.difficulty}:MONSTER_LV_DEFAULT;
  }
  function monsterDifficultyProfile(diff=null){
    const d=diff==null?(G.Difficulty?.current??1):diff,i=Math.max(1,Math.min(8,Math.floor(Number(d))||1));
    const list=monsterCfg().difficulty;
    return list[i-1]||list[0]||MONSTER_LV_DEFAULT.difficulty[0];
  }
  const difficultyHp=diff=>monsterDifficultyProfile(diff).hpGrowthMul;
  function monsterCycleXpMult(cycle=1){
    const cfg=monsterCfg(),c=Math.max(1,Math.floor(Number(cycle)||1)),mults=cfg.cycleXpMults||[1,4.5,11.4];
    if(c<=mults.length)return mults[c-1];
    return mults[mults.length-1]*Math.pow(cfg.endlessCycleBase||1.8,c-mults.length);
  }
  function monsterXpMult(cycle=1,potentialMult=1){
    return monsterCycleXpMult(cycle)*Math.max(1,Number(potentialMult)||1);
  }
  function initMonsterState(run=null){
    const base={monsterLv:1,monsterXp:0,monsterPotentialMult:1,monsterXpSettledDay:0,monsterCycleXpSettled:1};
    if(run&&typeof run==='object')Object.assign(run,base);
    return base;
  }
  function estimateMonsterLevelForDay(day=1,diff=null){
    const targetDay=Math.max(1,Math.floor(Number(day)||1));
    if(targetDay<=1)return 1;
    const cfg=monsterCfg(),profile=monsterDifficultyProfile(diff),dLen=days(),xpPerLv=Math.max(1,cfg.xpPerLv||100);
    const potAt=k=>k>=80?1.37:k>=70?1.3:k>=60?1.224:k>=40?1.145:k>=25?1.08:k>=15?1.04:k>=5?1.01:1;
    let lv=1,xp=0;
    for(let k=1;k<targetDay;k++){
      const c=cycleOf(k),wd=((k-1)%dLen)+1;
      const isBattle=wd===dLen||(wd%2===1)||wd===6||wd===12;
      xp+=(isBattle?(cfg.baseDayXp+cfg.baseBattleXp):cfg.baseDayXp)*monsterXpMult(c,potAt(k));
      while(xp>=xpPerLv){xp-=xpPerLv;lv++;}
      if(wd===dLen){
        xp+=profile.baseCycleEndXp*monsterXpMult(c+1,potAt(k+1));
        while(xp>=xpPerLv){xp-=xpPerLv;lv++;}
      }
    }
    return lv;
  }
  function ensureMonsterState(run,diff=null){
    if(!run||typeof run!=='object')return initMonsterState();
    const cfg=monsterCfg();
    if(!Number.isFinite(run.monsterPotentialMult)||run.monsterPotentialMult<1){
      let mult=1;
      for(const t of run.trainerTalents||[])mult+=Number(cfg.potentialTierBonus?.[t?.tier]||0);
      run.monsterPotentialMult=Math.round(mult*1e6)/1e6;
    }
    if(!Number.isFinite(run.monsterLv)||run.monsterLv<1){
      run.monsterLv=estimateMonsterLevelForDay(Math.max(1,run.day||1),diff??run.stars);
      run.monsterXp=0;
    }
    if(!Number.isFinite(run.monsterXp)||run.monsterXp<0)run.monsterXp=0;
    if(!Number.isFinite(run.monsterXpSettledDay))run.monsterXpSettledDay=Math.max(0,run.day||0);
    if(!Number.isFinite(run.monsterCycleXpSettled))run.monsterCycleXpSettled=Math.max(1,run.cycle||1);
    return run;
  }
  function addMonsterXp(run,baseXp,cycleOverride=null){
    if(!run||!(baseXp>0))return {gainedXp:0,levelsGained:0,lv:run?.monsterLv||1,xp:run?.monsterXp||0};
    ensureMonsterState(run);
    const cfg=monsterCfg(),xpPerLv=Math.max(1,cfg.xpPerLv||100);
    const mult=monsterXpMult(cycleOverride??run.cycle??1,run.monsterPotentialMult);
    const gainedXp=baseXp*mult;
    let lv=Math.max(1,Math.floor(run.monsterLv||1)),xp=Math.max(0,Number(run.monsterXp)||0)+gainedXp,levelsGained=0;
    while(xp>=xpPerLv){xp-=xpPerLv;lv++;levelsGained++;}
    run.monsterLv=lv;
    run.monsterXp=Math.round(xp*1e6)/1e6;
    return {gainedXp,levelsGained,lv,xp:run.monsterXp,mult};
  }
  function onPotentialPicked(run,tier){
    if(!run)return 1;
    ensureMonsterState(run);
    const add=Number(monsterCfg().potentialTierBonus?.[tier]||0);
    if(add>0)run.monsterPotentialMult=Math.round(((run.monsterPotentialMult||1)+add)*1e6)/1e6;
    return run.monsterPotentialMult;
  }
  function settleMonsterDayXp(run,opts={}){
    if(!run)return null;
    ensureMonsterState(run);
    const day=Math.max(0,Math.floor(Number(opts.day??run.day)||0));
    if(day<=0||run.monsterXpSettledDay===day)return null;
    run.monsterXpSettledDay=day;
    const cfg=monsterCfg(),kind=opts.eventKind??run.eventKind??run.kind;
    if(BATTLE_EVENT_KINDS.has(kind)){
      if(!opts.cleared)return {gainedXp:0,levelsGained:0,lv:run.monsterLv,xp:run.monsterXp,failed:true};
      return addMonsterXp(run,(cfg.baseDayXp||30)+(cfg.baseBattleXp||30),run.cycle);
    }
    return addMonsterXp(run,cfg.baseDayXp||30,run.cycle);
  }
  function settleMonsterCycleEndXp(run,diff=null){
    if(!run)return null;
    ensureMonsterState(run,diff);
    const cycle=Math.max(1,Math.floor(Number(run.cycle)||1));
    if(run.monsterCycleXpSettled>=cycle)return null;
    run.monsterCycleXpSettled=cycle;
    const profile=monsterDifficultyProfile(diff??run.stars);
    return addMonsterXp(run,profile.baseCycleEndXp||320,cycle);
  }
  const wave=(day,kind='battle',diff=null,monsterLv=null)=>{
    const cfg=monsterCfg(),cycle=cycleOf(day);
    const d=diff==null?(G.Difficulty?.current??1):diff,dIdx=Math.max(1,Math.min(8,Math.floor(Number(d))||1));
    const profile=monsterDifficultyProfile(dIdx);
    const lv=Math.max(1,Math.floor(Number(monsterLv)||estimateMonsterLevelForDay(day,dIdx)));
    const countComp=kind==='boss'||kind==='rift'?1:(1+.015*Math.max(0,day-36));
    const kindMult=kind==='elite'?(cycle===1?1:cycle===2?1.08:1.15):kind==='boss'||kind==='rift'?(cycle===1?1.15:cycle===2?.72:cycle===3?.55:.55*Math.pow(1.04,cycle-3)):1;
    const originalBase=Math.min(60,24+day*1.2),t=G.EconomyConfig.battleTiming,extra=t.baseExtensionSeconds;
    const standardDuration=kind==='elite'?t.eliteEnrageAt+extra:kind==='boss'||kind==='rift'?t.bossEnrageAt+extra:originalBase+extra;
    const duration=kind==='elite'?t.eliteSeconds+extra:kind==='boss'||kind==='rift'?t.bossSeconds+extra:standardDuration+FINAL_CHASE;
    const spawnDuration=Math.max(t.minSpawnWindowSeconds,originalBase*t.spawnWindowRatio);
    const hp=(cfg.hpBase+cfg.hpPerLv*profile.hpGrowthMul*(lv-1))*countComp*kindMult;
    const dmg=cfg.dmgBase+cfg.dmgPerLv*profile.dmgGrowthMul*(lv-1);
    const speed=Math.min(cfg.spdCap,cfg.spdBase+cfg.spdPerLv*(lv-1));
    const dr=profile.damageReduction||0;
    const res=(profile.resistancePerLv||0)*lv;
    return {count:2*Math.round(12+Math.min(72,day*2)),standardDuration,duration,enrageAt:standardDuration,spawnDuration,
      hp,dmg,speed,dr,res,coins:Math.round(35+day*4)};
  };
  function generations(captain,rng=Math.random){
    const available=[...new Set(G.DEX.filter(p=>G.SPRITE_META[p.dex]).map(p=>p.gen))],out=[captain.gen];
    while(out.length<Math.min(3,available.length)){const candidates=available.filter(g=>!out.includes(g));out.push(candidates[Math.min(candidates.length-1,Math.floor(rng()*candidates.length))]);}
    return out.sort((a,b)=>a-b);
  }
  function pool(gens){return G.DEX.filter(p=>gens.includes(p.gen)&&G.SPRITE_META[p.dex]);}
  let nextCacheRef=null,nextSpriteRef=null,nextCache=new Map();
  function next(dex){
    const paths=G.EVOLUTION_PATHS||null,sprites=G.SPRITE_META||null;
    if(nextCacheRef!==paths||nextSpriteRef!==sprites){nextCacheRef=paths;nextSpriteRef=sprites;nextCache=new Map();}
    let cached=nextCache.get(dex);
    if(cached)return cached;
    const found=new Set();
    if(paths){
      for(const path of Object.values(paths)){
        const i=path.indexOf(dex);
        if(i>=0&&path[i+1]&&sprites?.[path[i+1]])found.add(path[i+1]);
      }
    }
    cached=Object.freeze([...found]);
    nextCache.set(dex,cached);
    return cached;
  }
  function border(save,dex){
    if(!save?.owned?.[dex])return 'white';const raw=save.owned[dex]?.iv||[],iv=G.MonProgression.normalizeIV(raw),sum=iv.reduce((a,b)=>a+b,0);
    return sum===248?'red':sum>=192?'orange':sum>=120?'purple':'blue';
  }
  function formForRank(dex,rank,rng=Math.random){
    if(!G.DEX_BY[dex]||!Number.isInteger(rank)||rank<1||rank>3)return dex;
    const root=G.MonProgression.rootFor(dex),hint=G.MonProgression.pathFor(dex),depth=hint.indexOf(dex);let current=root;
    for(let step=1;step<rank;step++){const children=next(current).filter(d=>G.DEX_BY[d]);if(!children.length)break;current=depth>=step&&children.includes(hint[step])?hint[step]:children[Math.min(children.length-1,Math.floor(rng()*children.length))];}
    return current;
  }
  const qualityRates=[[.70,.25,.05,0,0],[.50,.30,.17,.03,0],[.30,.35,.25,.09,.01],[.15,.30,.32,.20,.03],[.08,.20,.32,.32,.08],[.03,.10,.25,.40,.22]];
  const ratesAt=level=>G.EconomyConfig?G.EconomyConfig.levels[Math.max(0,Math.min(G.EconomyConfig.levels.length-1,Math.floor(level)-1))].odds.map(n=>n/100):qualityRates[Math.max(0,Math.min(MAX_SHOP-1,Math.floor(level)-1))];
  const quality=mon=>G.ExpeditionQuality?.quality(mon)||mon.rarity;
  function shopFamilies(pool){
    const roots=new Set(pool.map(mon=>formForRank(mon.dex,1)));
    return [...roots].map(dex=>G.DEX_BY[dex]);
  }
  function encounterCandidates(pool,day,boss){
    const maxRarity=Math.min(4,Math.ceil(((day-1)%DAYS+1)/4));
    return pool.filter(mon=>boss?mon.bst>=480:mon.rarity<=maxRarity&&mon.bst<700);
  }
  function shopMon(pool,level,rng=Math.random){
    const families=shopFamilies(pool),buckets=Array.from({length:5},(_,i)=>families.filter(p=>quality(p)===i+1)),rates=ratesAt(level);
    const sum=rates.reduce((n,w,i)=>n+(buckets[i].length?w:0),0);if(!sum)return families[Math.min(families.length-1,Math.floor(rng()*families.length))];
    let roll=rng()*sum;for(let i=0;i<5;i++)if(buckets[i].length){roll-=rates[i];if(roll<0){const a=buckets[i];return a[Math.min(a.length-1,Math.floor(rng()*a.length))];}}return families[0];
  }
  function lootCompanion(appeared,pool,level,rng=Math.random){
    const cap=ratesAt(level).reduce((max,chance,i)=>chance>0?i+1:max,1);
    const eligible=entries=>shopFamilies(entries).filter(mon=>G.SPRITE_META[mon.dex]&&quality(mon)<=cap);
    let candidates=eligible([...appeared].map(dex=>G.DEX_BY[dex]).filter(Boolean));
    if(!candidates.length)candidates=eligible(pool);
    if(!candidates.length)candidates=eligible(G.DEX);
    return candidates[Math.floor(rng()*candidates.length)]?.dex||null;
  }
  const monCost=p=>G.EconomyConfig?G.EconomyConfig.unitTiers[quality(p)].cost:18+quality(p)*12;
  const rankRates=Array.from({length:MAX_SHOP},()=>[1,0,0]);
  function shopRank(level,rng=Math.random){const rates=rankRates[Math.max(0,Math.min(MAX_SHOP-1,Math.floor(level)-1))];let n=rng();for(let i=0;i<3;i++){n-=rates[i];if(n<0)return i+1;}return 3;}
  function progress(input,old={}){
    const day=Math.max(0,Math.min(10000,Math.floor(Number(input?.day)||0))),arceus=!!(old.arceus||day>=60&&input?.arceus===true);
    return {day:Math.max(day,old.day||0),arceus,cashout:arceus&&day===60&&input?.cashout===true&&!(old.arceus&&old.cashout===false)};
  }
  function squadDamage(enemies,cycle,cleared=null){
    const c=G.EconomyConfig.squadHealth,counts={normal:0,elite:0,boss:0};
    for(const e of new Set(enemies))if(e.expedition&&!e.dead)counts[e.boss?'boss':e.elite?'elite':'normal']++;
    const raw=counts.normal*c.normalDamage+counts.elite*c.eliteDamage+counts.boss*c.bossDamage,cap=c.cycleCaps[Math.min(c.cycleCaps.length-1,Math.max(0,cycle-1))];
    const applied=cleared===true?0:cleared===false?1:Math.min(raw,cap);
    return {...counts,raw,cap,applied};
  }
  return {squadDamage,DAYS,COLS,MAX_SHOP,FINAL_CHASE,DIFF_HP,difficultyHp,monsterCfg,monsterDifficultyProfile,monsterCycleXpMult,monsterXpMult,initMonsterState,ensureMonsterState,estimateMonsterLevelForDay,addMonsterXp,onPotentialPicked,settleMonsterDayXp,settleMonsterCycleEndXp,weights,FATE_EVENTS,FATE_WEIGHTS,fateSubEvents,fateInitialWeight,isFateEligible,initFateWeights,rollFate,rollCycleType,matrix,reachable,cycleOf,capacity,upgradeCost,wave,generations,pool,next,border,formForRank,shopFamilies,encounterCandidates,shopMon,lootCompanion,shopRank,rankRates,qualityRates,monCost,progress};
})();
