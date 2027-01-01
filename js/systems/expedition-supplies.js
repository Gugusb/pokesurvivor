/* Frozen starting perks, finite supply stock, and persistent merchant inventory. */
G.ExpeditionSupplies=(()=>{
  const run=()=>G.Expedition?.run,defs=()=>G.ExpeditionCards;
  const perks=s=>s?.permanentPerks||{};
  const count=(id,s=run())=>G.Items?.count(s?.captain,id)||0;
  const unlimited=id=>G.Items.BY[id]?.infinite!==false;
  function snapshot(save){const p=G.CardPacks.normalize(save),v={};for(const d of defs().PERKS)v[d.key]=p.taken[d.id]||0;v.reserveSlots=(defs().RESERVES||[]).reduce((n,d)=>n+(p.taken[d.id]?1:0),0);v.events=Object.fromEntries(defs().EVENTS.map(d=>[d.key,!!p.taken[d.id]]));return v;}
  const reserveLimit=(s=run())=>{const save=G.DB?.save;const unlocked=perks(s).reserveSlots!=null?perks(s).reserveSlots:(save&&G.CardPacks?(defs().RESERVES||[]).reduce((n,d)=>n+(G.CardPacks.normalize(save).taken[d.id]?1:0),0):0);return 4+Math.max(0,Math.min(4,unlocked));};
  const round2=n=>Math.round((Number(n)||0)*100)/100;
  const maxHp=()=>round2(G.EconomyConfig.initial.squadHp||4);
  const jarMax=s=>Math.round(5000*(1+.1*(perks(s).jarCapacity||0)));
  const extraction=s=>1+.05*(perks(s).jarExtraction||0);
  function deposit(s,n){if(!s||!(n>0))return 0;const before=Math.max(0,Math.min(jarMax(s),s.xpJar||0)),added=Math.min(n,jarMax(s)-before);s.xpJar=before+added;return added;}
  function begin(s){
    s.permanentPerks=snapshot(G.DB.save);s.gold+=s.permanentPerks.startGold;s.squadHp=maxHp(s);s.squadShield=0;
    const p=s.captain;for(let i=0;i<s.permanentPerks.startLevel;i++){p.level++;G.Abilities.onLevel(p);}p.xp=0;p.xpNext=G.Player.xpFor(p.level);s.supplyClaims=new Set();s.supplyPurchases={};
  }
  function recruitQualityOne(s){
    if(!G.Squad?.active)return null;
    const qOf=mon=>G.ExpeditionQuality?.quality?.(mon)??mon.rarity;
    const filter=mon=>qOf(mon)===1&&(!G.Squad.canRecruit||G.Squad.canRecruit(mon.dex,1));
    const offer=s.unitPool?.draw?.(1,Math.random,filter,[1,0,0,0,0]);
    if(offer){
      const got=G.Squad.recruit(offer.dex,offer.moveId,1);
      if(got)return got;
      s.unitPool.putBack(offer);
    }
    const candidates=G.ExpeditionRules.shopFamilies(s.pool||G.DEX).filter(m=>G.SPRITE_META?.[m.dex]&&filter(m));
    const fallback=candidates.length?candidates:G.ExpeditionRules.shopFamilies(G.DEX).filter(m=>G.SPRITE_META?.[m.dex]&&filter(m));
    if(!fallback.length)return null;
    const mon=fallback[Math.floor(Math.random()*fallback.length)];
    return G.Squad.recruit(mon.dex,G.FIXED_SKILLS?.[mon.dex]||G.Moves?.startFor?.(mon)||null,1,{poolCopies:0});
  }
  function grantStartingCompanions(s){
    const count=1+Math.max(0,Math.min(3,perks(s).startCompanion||0));
    const added=[];
    for(let i=0;i<count;i++){const p=recruitQualityOne(s);if(p)added.push(p);}
    return added;
  }
  function restore(s){s.permanentPerks||={};s.supplyClaims=s.supplyClaims instanceof Set?s.supplyClaims:new Set(s.supplyClaims||[]);s.supplyPurchases||={};s.xpJar=Math.max(0,Math.min(jarMax(s),s.xpJar||0));}
  function canGain(p,id){
    const s=run(),it=G.Items.BY[id];
    if(!it)return false;
    if(it.expeditionOnly&&(!s||p!==s.captain))return false;
    if(unlimited(id))return true;
    return (!p||!G.Items.count(p,id))&&!(s&&s.supplyClaims?.has(id));
  }
  function gained(p,id){if(p!==run()?.captain)return;restore(run());if(!unlimited(id))run().supplyClaims.add(id);}
  function battleEnd(s,cleared){
    s.xpJarItemFill=0;s.campHealed=0;if(count('campkit',s)&&!s.captain.dead){const before=s.captain.hp;s.captain.heal(Math.max(0,s.captain.maxHp-s.captain.hp)*.25);s.campHealed=s.captain.hp-before;}
    if(cleared){if(count('jarpump',s)){const n=deposit(s,jarMax(s)*.1);s.xpJarStored=(s.xpJarStored||0)+n;s.xpJarItemFill=(s.xpJarItemFill||0)+n;}}
  }
  function absorb(s,damage){const had=(s.squadShield||0)>0;damage.shieldBefore=round2(s.squadShield||0);const blocked=had?round2(Math.min(1,Math.max(0,damage.applied))):0;s.squadShield=0;damage.shieldAbsorbed=blocked;damage.shieldAfter=0;damage.beforeShield=damage.applied;damage.applied=round2(Math.max(0,damage.applied-blocked));}
  function refreshed(s){if(!count('shopstamp',s))return;s.supplyRefreshes=(s.supplyRefreshes||0)+1;if(s.supplyRefreshes%5===0)s.gold+=1;}
  function eventEnd(s){s.supplySettledDays||=new Set();if(s.supplySettledDays.has(s.day))return;s.supplySettledDays.add(s.day);if(s.eventKind==='wild'&&count('trailguide',s)){G.Economy.addXp(s,1);G.Squad.syncTrainer();}}
  const inviteBonus=()=>0;
  const xpFactor=p=>G.Squad?.active&&G.Squad.actors().includes(p)?1+.05*count('studycharm'):1;
  function bossDex(s,day=s.cycle*G.EconomyConfig.cycleLengthDays){s.bossDexByDay||={};if(!s.bossDexByDay[day]){const pool=G.ExpeditionRules.encounterCandidates(s.pool,day,true);s.bossDexByDay[day]=(day>=60&&day%60===0)?493:G.U.pick(pool.length?pool:s.pool).dex;}return s.bossDexByDay[day];}
  function scoutPanel(s){if(!perks(s).bossScout)return null;const m=G.DEX_BY[bossDex(s)],e=document.createElement('div');e.className='route-boss-scout';const label=G.I18n.lang==='zh'?'关底BOSS':G.I18n.lang==='en'?'Cycle Boss':'Jefe del ciclo';e.innerHTML='<small>'+label+'</small>'+G.UI.typeChips(m.types);return e;}
  function itemPrice(s,id){
    const cfg=G.EconomyConfig?.fate||{},minP=cfg.itemShopMinPrice??12,maxP=cfg.itemShopMaxPrice??36;
    const maxDay=(G.EconomyConfig?.cycleLengthDays||20)*(G.EconomyConfig?.clearCycleThreshold||3);
    const day=Math.max(1,Math.floor(Number(s?.day)||1));
    const ratio=Math.min(1,Math.max(0,(day-1)/Math.max(1,maxDay-1)));
    const base=Math.round(minP+(maxP-minP)*ratio);
    return G.HoennMarket?.price(base,'item',id)??base;
  }
  function prepareItems(s,force=false,avoidIds=null){
    if(s.itemShopOffers&&!force)return;
    restore(s);
    const slots=G.EconomyConfig?.fate?.itemShopSlots??3;
    const available=G.Items.LIST.filter(i=>!i.boss&&G.Items.permitted(i));
    const onceAll=available.filter(i=>!unlimited(i.id));
    const avoid=avoidIds instanceof Set?avoidIds:new Set();
    let onceBag=onceAll.filter(i=>!avoid.has(i.id));
    if(onceBag.length<slots)onceBag=onceAll.slice();
    const fallbackBag=available.filter(i=>unlimited(i.id));
    s.itemShopOffers=[];
    if(!force){s.itemShopRefreshesUsed=s.itemShopRefreshesUsed||0;s.itemShopRefreshed=s.itemShopRefreshesUsed>=(G.EconomyConfig?.fate?.itemShopMaxRefreshes??1);}
    const chosen=new Set();
    for(let i=0;i<slots;i++){
      let pool=onceBag.filter(it=>!chosen.has(it.id));
      if(!pool.length)pool=onceAll.filter(it=>!chosen.has(it.id));
      if(!pool.length)pool=fallbackBag.filter(it=>!chosen.has(it.id));
      if(!pool.length)break;
      const it=G.RunLuck?.pickItem?.(pool,s)||G.U.pick(pool);
      chosen.add(it.id);
      s.itemShopOffers.push({id:it.id,sold:false});
    }
  }
  function canRefreshItems(s){return !!(s&&s.phase==='item-shop'&&!G.TrainerTalentsUI?.busy&&(s.itemShopRefreshesUsed||0)<(G.EconomyConfig?.fate?.itemShopMaxRefreshes??1));}
  function refreshItems(s){
    if(!canRefreshItems(s))return false;
    const prev=new Set((s.itemShopOffers||[]).map(o=>o.id));
    s.itemShopRefreshesUsed=(s.itemShopRefreshesUsed||0)+1;
    s.itemShopRefreshed=s.itemShopRefreshesUsed>=(G.EconomyConfig?.fate?.itemShopMaxRefreshes??1);
    refreshed(s);
    prepareItems(s,true,prev);
    return true;
  }
  function buyItem(s,index){
    if(s.phase!=='item-shop'||G.TrainerTalentsUI?.busy)return false;const o=s.itemShopOffers?.[index];if(!o||o.sold||!G.Items.permitted(G.Items.BY[o.id]))return false;const price=itemPrice(s,o.id);if(!(G.HoennMarket?.canPay(price,'item:'+o.id)??s.gold>=price)||!G.Items.gain(s.captain,o.id))return false;if(G.HoennMarket)G.HoennMarket.pay(price,'item:'+o.id);else s.gold-=price;s.supplyPurchases[o.id]=(s.supplyPurchases[o.id]||0)+1;o.sold=true;if(G.LeaderHoenn?.active()&&G.LeaderHoenn.f().doubleItem&&['choicescarf','assaultvest','quickclaw','leftovers'].includes(o.id))G.Items.gain(s.captain,o.id);G.LeaderSinnoh?.itemBought(o.id);return true;
  }
  const premium=s=>s.cycle===1?2:s.cycle===2?3:5;
  function highStar(s,rng){
    const rank=rng()<.2?3:2,copies=Math.pow(G.EconomyConfig.compatibility.mergeCopies,rank-1),pool=s.unitPool,rates=G.Economy.levelRow(s.trainerLevel).odds;
    const buckets=rates.map((_,i)=>[...pool.mons.values()].filter(m=>G.ExpeditionQuality.quality(m)===i+1&&pool.stock.get(m.dex)>=copies&&!pool.blocked(m.dex)));
    const sum=rates.reduce((n,w,i)=>n+(buckets[i].length?w:0),0);
    if(!sum)return rank===3?highStar(s,()=>.5):null;
    let roll=rng()*sum,tier=rates.length-1;for(let i=0;i<rates.length;i++){if(!buckets[i].length)continue;roll-=rates[i];if(roll<0){tier=i;break;}}
    const list=buckets[tier],root=G.U.pick(list),dex=G.ExpeditionRules.formForRank(root.dex,rank);pool.stock.set(root.dex,pool.stock.get(root.dex)-copies);return {kind:'mon',dex,rank,cost:G.ExpeditionRules.monCost(root)*copies,poolCopies:copies,reserved:true,moveId:G.FIXED_SKILLS[dex]||G.Moves.startFor(G.DEX_BY[dex])};
  }
  function merchant(s,mode){
    if(s.phase!=='peddler'||s.merchantMode||!['owned','stars','skill','type','quality'].includes(mode))return false;
    const team=[s.captain,...G.Squad.roster],types=new Set(team.flatMap(p=>p.mon.types)),skills=new Set(team.flatMap(p=>p.moves.map(m=>G.SquadBonds.group(m.kind)))),pool=s.unitPool,offers=[];
    const qualityLevel=mode==='quality'?Math.min(G.Economy.maxLevel(),s.trainerLevel+1):s.trainerLevel;
    for(let i=0;i<G.EconomyConfig.shop.unitSlotCount;i++){
      let o=null;if(mode==='owned'&&i<2)o=pool.drawOwned(team,Math.random,s.trainerLevel);else if(mode==='stars'&&i<2)o=highStar(s,Math.random);
      else if((mode==='skill'||mode==='type')&&Math.random()<.7)o=pool.draw(s.trainerLevel,Math.random,m=>mode==='type'?m.types.some(t=>types.has(t)):skills.has(G.SquadBonds.group(G.Moves.BY_ID[G.FIXED_SKILLS[m.dex]||G.Moves.startFor(m)]?.kind)));
      else if(mode==='quality')o=pool.draw(qualityLevel,Math.random,()=>true,[.25,.5,1,2,4]);
      o ||= pool.draw(qualityLevel);if(o){o.cost+=premium(s);offers.push(o);}
    }
    // Do not reveal a failed guarantee or spend a day choosing an empty guaranteed service.
    if(['owned','stars'].includes(mode)&&offers.filter(o=>mode==='stars'?o.rank>1:team.some(p=>pool.root(p.dex)===pool.root(o.dex))).length<2){for(const o of offers)pool.putBack(o);return false;}
    s.merchantMode=mode;s.merchantOffers=offers;return true;
  }
  function buyMon(s,index){
    if(s.phase!=='peddler'||G.TrainerTalentsUI?.busy)return false;const o=s.merchantOffers?.[index];if(!o||o.sold||s.gold<o.cost)return false;if(!G.Squad.recruit(o.dex,o.moveId,o.rank,{poolCopies:o.poolCopies??1}))return false;s.gold-=o.cost;o.sold=true;return true;
  }
  function leave(s){for(const o of s.merchantOffers||[])s.unitPool.putBack(o);s.merchantOffers=null;s.merchantMode=null;s.itemShopOffers=null;s.itemShopRefreshed=false;s.itemShopRefreshesUsed=0;}
  function chestChoices(s,id,rng=Math.random){
    const out=[id],extra=s?.cycle>=2?Math.min(2,perks(s).chestChoices|0):0;
    if(extra<=0)return out;
    // Reserve unique drops already waiting in other chests.
    const pool=G.Items.LIST.filter(it=>!it.boss&&it.id!==id&&G.Items.permitted(it)&&
      (!(it.infinite===false||it.unique||it.uniquePool)||(!s.pendingChestItems?.includes(it.id)&&!G.Items.count(s.captain,it.id))));
    while(out.length<=extra&&pool.length){
      const pick=G.RunLuck?.pickItem?.(pool,s,rng)||pool[Math.floor(rng()*pool.length)];
      out.push(pick.id);
      pool.splice(pool.indexOf(pick),1);
    }
    return out;
  }
  return {chestChoices,snapshot,perks,reserveLimit,maxHp,jarMax,extraction,deposit,begin,grantStartingCompanions,restore,canGain,gained,battleEnd,absorb,refreshed,eventEnd,inviteBonus,xpFactor,bossDex,scoutPanel,unlimited,itemPrice,prepareItems,canRefreshItems,refreshItems,buyItem,premium,merchant,buyMon,leave};
})();
