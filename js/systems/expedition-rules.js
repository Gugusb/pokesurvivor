/* Pure rules shared by the expedition UI, tests and account service. */
G.ExpeditionRules = (() => {
  const DAYS=20, COLS=7, MAX_SHOP=6, FINAL_CHASE=20;
  const days=()=>G.EconomyConfig?.cycleLengthDays||DAYS;
  const weights=[['battle',10],['elite',2],['shop',5],['rest',1.875],['fate',2]];
  const FATE_EVENTS=Object.freeze(['item-shop','peddler','wild','fate-captain-skill','fate-member-replace','fate-specialize','fate-link','pokemon-training']);
  function fateSubEvents(){return G.EconomyConfig?.fate?.subEvents?.length?G.EconomyConfig.fate.subEvents:FATE_EVENTS;}
  function initFateWeights(existing=null){
    const out={};
    for(const k of fateSubEvents()){const v=Number(existing?.[k]);out[k]=Number.isFinite(v)&&v>0?v:1;}
    return out;
  }
  function rollFate(fateWeights,rng=Math.random){
    const keys=fateSubEvents(),w=initFateWeights(fateWeights);
    const total=keys.reduce((s,k)=>s+(w[k]||0),0);
    let n=rng()*total,picked=keys[0];
    for(const k of keys){n-=(w[k]||0);if(n<0){picked=k;break;}}
    const decay=G.EconomyConfig?.fate?.decayFactor??0.5;
    w[picked]=(w[picked]||1)*decay;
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
  const difficultyHp=diff=>{const d=diff==null?(G.Difficulty?.current??3):diff,i=Math.max(1,Math.min(8,Math.floor(d)||3));return DIFF_HP[i];};
  const wave=(day,kind='battle',diff=null)=>{
    const cycle=cycleOf(day),within=(day-1)%days()+1,progress=within/days();
    // Breathing S-curve: slow C1 -> step-up at C2 -> gentle C3 so players get clear power-spike windows without fully detaching.
    const cycleBoost=cycle===1?1:cycle===2?4:cycle===3?13.2:13.2*Math.pow(3,cycle-3);
    const withinFactor=cycle===1?(1+.95*Math.pow(progress,1.8)):cycle===2?(1+1.25*Math.pow(progress,1.65)):(1+.9*Math.pow(progress,1.45));
    const countComp=kind==='boss'||kind==='rift'?1:(1+.015*Math.max(0,day-36));
    const kindMult=kind==='elite'?(cycle===1?1:cycle===2?1.3:1.6):kind==='boss'||kind==='rift'?(cycle===1?.95:cycle===2?1.15:cycle===3?1.28:1.28*Math.pow(1.12,cycle-3)):1;
    const d=diff==null?(G.Difficulty?.current??3):diff,dIdx=Math.max(1,Math.min(8,Math.floor(d)||3));
    const diffScale=DIFF_HP[dIdx]/(dIdx===1?.8:1);
    const originalBase=Math.min(60,24+day*1.2),t=G.EconomyConfig.battleTiming,extra=t.baseExtensionSeconds;
    const standardDuration=kind==='elite'?t.eliteEnrageAt+extra:kind==='boss'||kind==='rift'?t.bossEnrageAt+extra:originalBase+extra;
    const duration=kind==='elite'?t.eliteSeconds+extra:kind==='boss'||kind==='rift'?t.bossSeconds+extra:standardDuration+FINAL_CHASE;
    const spawnDuration=Math.max(t.minSpawnWindowSeconds,originalBase*t.spawnWindowRatio);
    return {count:2*Math.round(12+Math.min(72,day*2)),standardDuration,duration,enrageAt:standardDuration,spawnDuration,
      hp:5*withinFactor*cycleBoost*countComp*kindMult*diffScale,dmg:(1+.35*Math.pow(within/20,1.3))*Math.pow(1.8,cycle-1),
      speed:Math.min(1.8,1+within*.005+(cycle-1)*.12),coins:Math.round(35+day*4)};
  };
  function generations(captain,rng=Math.random){
    const available=[...new Set(G.DEX.filter(p=>G.SPRITE_META[p.dex]).map(p=>p.gen))],out=[captain.gen];
    while(out.length<Math.min(3,available.length)){const candidates=available.filter(g=>!out.includes(g));out.push(candidates[Math.min(candidates.length-1,Math.floor(rng()*candidates.length))]);}
    return out.sort((a,b)=>a-b);
  }
  function pool(gens){return G.DEX.filter(p=>gens.includes(p.gen)&&G.SPRITE_META[p.dex]);}
  function next(dex){
    const found=new Set();for(const path of Object.values(G.EVOLUTION_PATHS||{})){const i=path.indexOf(dex);if(i>=0&&path[i+1]&&G.SPRITE_META[path[i+1]])found.add(path[i+1]);}
    return [...found];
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
  return {squadDamage,DAYS,COLS,MAX_SHOP,FINAL_CHASE,DIFF_HP,difficultyHp,weights,FATE_EVENTS,fateSubEvents,initFateWeights,rollFate,rollCycleType,matrix,reachable,cycleOf,capacity,upgradeCost,wave,generations,pool,next,border,formForRank,shopFamilies,encounterCandidates,shopMon,lootCompanion,shopRank,rankRates,qualityRates,monCost,progress};
})();
