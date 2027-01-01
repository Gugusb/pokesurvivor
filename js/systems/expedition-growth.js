/* Run-wide companion rewards, fruit rarity rolls, luck synergy, disable toggles, and level growth. */
G.ExpeditionGrowth=(()=>{
  const KEYS=['hp','atk','spa'];
  let berries={};
  const ALL_STATS=['hp','atk','spa','defense','spdef','spd','agility','stamina'];
  const L=(es,en,zh)=>G.I18n.lang==='zh'?zh:G.I18n.lang==='en'?en:es;
  const people=()=>G.Squad?.active?[...G.Squad.actors(),...G.Squad.reserves()]:[];
  const fmtPct=v=>Number((Number(v)||0).toFixed(2));
  const FRUIT_RARITIES=Object.freeze([
    {tier:1,key:'common',mult:1,weight:0.35,color:'#7fa0c7',name:{zh:'普通',en:'Common',es:'Común'}},
    {tier:2,key:'uncommon',mult:1.2,weight:0.50,color:'#3ee09b',name:{zh:'优良 ×1.2',en:'Enhanced ×1.2',es:'Mejorada ×1.2'}},
    {tier:3,key:'rare',mult:2,weight:0.10,color:'#58b4ff',name:{zh:'稀有 ×2',en:'Rare ×2',es:'Rara ×2'}},
    {tier:4,key:'epic',mult:3,weight:0.04,color:'#c084ff',name:{zh:'史诗 ×3',en:'Epic ×3',es:'Épica ×3'}},
    {tier:5,key:'legendary',mult:5,weight:0.01,color:'#ffd166',name:{zh:'传说 ×5',en:'Legendary ×5',es:'Legendaria ×5'}}
  ]);
  function rollRarity(rng=Math.random){
    const r=rng();
    let acc=0;
    for(const item of FRUIT_RARITIES){
      acc+=item.weight;
      if(r<acc)return {...item,label:L(item.name.es,item.name.en,item.name.zh)};
    }
    const last=FRUIT_RARITIES[FRUIT_RARITIES.length-1];
    return {...last,label:L(last.name.es,last.name.en,last.name.zh)};
  }
  const validNonBaseFruit=id=>!!(G.ExpeditionCards?.FRUITS?.some(f=>f.id===id));
  function isFruitDisabled(id,save=G.DB?.save){
    return !!(id&&save?.disabledFruits&&save.disabledFruits[id]===true);
  }
  function setFruitDisabled(id,disabled,save=G.DB?.save){
    if(!save||!validNonBaseFruit(id))return false;
    if(!save.disabledFruits||typeof save.disabledFruits!=='object'||Array.isArray(save.disabledFruits))save.disabledFruits={};
    if(disabled)save.disabledFruits[id]=true;
    else delete save.disabledFruits[id];
    if(save===G.DB?.save)G.DB.commit?.(true);
    return true;
  }
  function toggleFruitDisabled(id,save=G.DB?.save){
    return setFruitDisabled(id,!isFruitDisabled(id,save),save);
  }
  function setFruitsDisabled(ids,disabled,save=G.DB?.save){
    if(!save||!Array.isArray(ids))return false;
    if(!save.disabledFruits||typeof save.disabledFruits!=='object'||Array.isArray(save.disabledFruits))save.disabledFruits={};
    let changed=false;
    for(const id of ids){
      if(!validNonBaseFruit(id))continue;
      if(disabled){if(!save.disabledFruits[id]){save.disabledFruits[id]=true;changed=true;}}
      else if(save.disabledFruits[id]){delete save.disabledFruits[id];changed=true;}
    }
    if(changed&&save===G.DB?.save)G.DB.commit?.(true);
    return changed;
  }
  function fruits(create=false){const r=G.Expedition?.run;if(!G.Squad?.active||!r)return null;if(create)r.fruitBonuses||={crit:0,critDamage:0,types:{},skills:{},slots:{},nextPP:0,picks:0,rarities:{}};return r.fruitBonuses;}
  function recordPick(tier=1){
    const f=fruits(true);if(!f)return;
    const t=Math.max(1,Math.min(5,Number(tier)||1));
    f.picks=(f.picks||0)+1;
    f.rarities||={};
    f.rarities[t]=(f.rarities[t]||0)+1;
  }
  const belongs=p=>!!p&&people().includes(p);
  const crit=p=>belongs(p)?(fruits()?.crit||0)*.01:0;
  const critDamage=p=>belongs(p)?(fruits()?.critDamage||0)*.02:0;
  const typeFruitPoints=(p,f)=>(p.mon.types||[]).reduce((n,t)=>n+(f.types?.[t]||0),0);
  function typeFruitBonus(p){
    const f=fruits();
    return f && belongs(p) ? .01*typeFruitPoints(p,f) : 0;
  }
  function damageFactor(p){return 1+typeFruitBonus(p);}
  function skillDamageFactor(p,m={}){
    const f=fruits();
    return !f||!belongs(p)?1:1+.02*(f.skills?.[G.SquadBonds.group(m.kind)]||0);
  }
  const buffFactor=(p,m)=>m.kind==='buff'?skillDamageFactor(p,m):1;
  function fruitReward(kind,target,mult=1){
    const f=fruits(true);if(!f)return false;
    const m=Number.isFinite(Number(mult))&&Number(mult)>0?Number(mult):1;
    if(kind==='crit'||kind==='critDamage')f[kind]=(f[kind]||0)+m;
    else if(kind==='type'&&Object.hasOwn(G.U.TYPE_NAME,target)){f.types||={};f.types[target]=(f.types[target]||0)+m;}
    else if(kind==='skill'&&G.SquadBonds.KINDS.includes(target)){f.skills||={};f.skills[target]=(f.skills[target]||0)+m;}
    else if(kind==='slot'&&Number.isInteger(target)&&target>=2&&target<=G.Squad.capacity){f.slots||={};f.slots[target]=(f.slots[target]||0)+m;}
    else if(kind==='hormone')f.nextPP=(f.nextPP||0)+Math.round(10*m);
    else return false;
    sync();return true;
  }
  function syncSlot(p){
    const index=G.Squad.formation.indexOf(p),amount=p.isSquadMember&&index>=0?.01*(fruits()?.slots?.[index+2]||0):0,delta=amount-(p.expeditionSlotGrowth||0);if(!delta)return;
    const ratio=p.dead?0:p.hp/p.maxHp;
    for(const key of ALL_STATS)p.growStat(key,delta);
    p.maxHp=Math.max(1,p.maxHp);p.hp=p.dead?0:Math.max(.001,Math.min(p.maxHp,p.maxHp*ratio));p.expeditionSlotGrowth=amount;
  }
  function spendTemp(p,n){const used=Math.min(Math.max(0,n),p.tempPP||0);p.tempPP=Math.max(0,(p.tempPP||0)-used);p.hormonePP=Math.max(0,(p.hormonePP||0)-used);}
  function endBattle(){for(const p of people()){p.tempPP=Math.max(0,(p.tempPP||0)-(p.hormonePP||0));p.hormonePP=0;}}
  function beginBattle(){endBattle();const f=fruits(),n=f?.nextPP||0;if(!n)return;for(const p of G.Squad.actors()){p.tempPP=(p.tempPP||0)+n;p.hormonePP=n;}f.nextPP=0;}

  const fruitIcon=(id,fallback='berry')=>G.ExpeditionCards?.FRUITS?.find(f=>f.id==='fruit:'+id)?.icon||fallback;
  const fruitColors={crit:'#ffd166',critDamage:'#ff8da1',skill:'#67cfff',slot:'#6de6a8',hormone:'#d79bff'};

  function takenMap(){return G.DB?.save?G.CardPacks.normalize(G.DB.save).taken:{};}
  function enabledTargets(kind,taken=takenMap(),save=G.DB?.save){
    if(kind==='type')return Object.keys(G.U.TYPE_NAME).filter(k=>(taken['fruit:type:'+k]||taken['fruit:type'])&&!isFruitDisabled('fruit:type:'+k,save));
    if(kind==='skill')return G.SquadBonds.KINDS.filter(k=>(taken['fruit:skill:'+k]||taken['fruit:skill'])&&!isFruitDisabled('fruit:skill:'+k,save));
    if(kind==='slot')return Array.from({length:Math.max(0,(G.Squad?.capacity||1)-1)},(_,i)=>i+2).filter(k=>(taken['fruit:slot:'+k]||taken['fruit:slot'])&&!isFruitDisabled('fruit:slot:'+k,save));
    return [];
  }
  function isSimpleUnlocked(id,taken=takenMap(),save=G.DB?.save){
    return !!taken[id]&&!isFruitDisabled(id,save);
  }

  function makeAdvancedCard(kind,target,rarity){
    const mult=rarity?.mult||1;
    if(kind==='crit'){
      const v=fmtPct(1*mult);
      return {w:1,category:'stat',type:'stat',key:'fruit:crit',icon:fruitIcon('crit','berry'),color:fruitColors.crit,fruitRarity:rarity,
        title:L('Baya Crítica de Equipo','Team Crit Fruit','全队暴击果实'),
        desc:L(`Todo el equipo: crítico +${v}%.`,`Whole squad: crit chance +${v}%.`,`全队暴击率 +${v}%`),
        tag:L('Todo el equipo','Whole squad','全队成长'),
        apply:()=>{recordPick(rarity?.tier);fruitReward('crit',null,mult);}};
    }
    if(kind==='critDamage'){
      const v=fmtPct(2*mult);
      return {w:1,category:'stat',type:'stat',key:'fruit:critDamage',icon:fruitIcon('critDamage','berry'),color:fruitColors.critDamage,fruitRarity:rarity,
        title:L('Baya Potente de Equipo','Team Crit Damage Fruit','全队爆伤果实'),
        desc:L(`Todo el equipo: daño crítico +${v}%.`,`Whole squad: crit damage +${v}%.`,`全队暴击伤害 +${v}%`),
        tag:L('Todo el equipo','Whole squad','全队成长'),
        apply:()=>{recordPick(rarity?.tier);fruitReward('critDamage',null,mult);}};
    }
    if(kind==='hormone'){
      const v=Math.round(10*mult);
      return {w:1,category:'stat',type:'stat',key:'fruit:hormone',icon:fruitIcon('hormone','berry'),color:fruitColors.hormone,fruitRarity:rarity,
        title:L('Baya Hormona de Equipo','Team Hormone Fruit','全队激素果实'),
        desc:L(`Todo el equipo: +${v} PP temporales en el próximo combate.`,`Whole squad: +${v} temporary PP next battle.`,`全队下场战斗临时PP +${v}`),
        tag:L('Todo el equipo · 1 combate','Whole squad · next battle','全队 · 下场消耗'),
        apply:()=>{recordPick(rarity?.tier);fruitReward('hormone',null,mult);}};
    }
    const v=fmtPct((kind==='skill'?2:1)*mult);
    const label=kind==='type'?G.T(G.U.TYPE_NAME[target]):kind==='skill'?G.SquadBonds.label(target):String(target);
    const title=kind==='type'?L('Baya '+label+' de Equipo','Team '+label+' Fruit','全队'+label+'属性果实'):kind==='skill'?L('Baya '+label+' de Equipo','Team '+label+' Fruit','全队'+label+'技能果实'):L('Fruta de Puesto '+label,'Team Slot '+label+' Fruit','全队'+label+'号位果实');
    const desc=kind==='type'
      ?L(`Todo el equipo (${label}): daño +${v}%.`,`Whole squad (${label}): damage +${v}%.`,`全队${label}属性宝可梦伤害 +${v}%`)
      :kind==='skill'
        ?(target==='buff'
          ?L(`Todo el equipo (apoyo): efecto +${v}%.`,`Whole squad (support): effect +${v}%.`,`全队辅助技能效果 +${v}%`)
          :L(`Todo el equipo (${label}): daño (multiplicativo) +${v}%.`,`Whole squad (${label}): skill damage (multiplicative) +${v}%.`,`全队${label}技能伤害（独立乘区） +${v}%`))
        :L(`Todo el equipo (puesto ${label}): atributos +${v}%.`,`Whole squad (slot ${label}): all stats +${v}%.`,`全队${label}号位全属性 +${v}%`);
    const tag=kind==='slot'?L('Todo el equipo · Puesto '+label,'Whole squad · Slot '+label,'全队 · '+label+'号位')
      :kind==='type'?L('Todo el equipo · '+label,'Whole squad · '+label,'全队 · '+label+'属性')
      :L('Todo el equipo · '+label,'Whole squad · '+label,'全队 · '+label);
    return {w:1,category:'stat',type:'stat',key:`fruit:${kind}:${target}`,icon:fruitIcon(`${kind}:${target}`,kind==='slot'?'cards':'berry'),
      color:kind==='type'?(G.U.TYPE_COLOR[target]||'#d7acdc'):(fruitColors[kind]||'#d7acdc'),target,fruitRarity:rarity,title,desc,tag,
      apply:()=>{recordPick(rarity?.tier);fruitReward(kind,target,mult);}};
  }

  function makeBaseStatCard(s,rarity){
    const mult=rarity?.mult||1;
    const names={attacks:['ambos ataques base','both base attacks','基础双攻'],defenses:['ambas defensas base','both base defenses','基础双防'],hp:['vida base','base HP','基础生命']};
    const i=G.I18n.lang==='zh'?2:G.I18n.lang==='en'?1:0;
    const v=fmtPct(s.amount*0.5*100*mult);
    const colors={hp:'#5fe08a',atk:'#ff926b',def:'#67cfff'};
    return {
      w:1,category:'stat',type:'stat',key:'stat:'+s.id,icon:s.icon,color:colors[s.id]||'#8fa3c4',fruitRarity:rarity,
      tag:L('Todo el equipo','Whole squad','全队成长'),
      title:G.T?G.T(s.title):s.title,
      desc:['Todo el equipo: ','Whole squad: ','全队'][i]+(names[s.stat]?.[i]||s.stat)+' +'+v+'%',
      apply:p=>{recordPick(rarity?.tier);reward(s.stat,s.amount*mult);p.statsTaken[s.id]=(p.statsTaken[s.id]||0)+1;}
    };
  }

  function levelCards(rng=Math.random){
    if(!fruits())fruits(true);
    const taken=takenMap(),save=G.DB?.save;
    const cards=[];
    if(isSimpleUnlocked('fruit:crit',taken,save))cards.push(makeAdvancedCard('crit',null,rollRarity(rng)));
    if(isSimpleUnlocked('fruit:critDamage',taken,save))cards.push(makeAdvancedCard('critDamage',null,rollRarity(rng)));
    const biased=(pool,present)=>{
      const weighted=pool.flatMap(k=>present.has(k)?[k,k,k]:[k]);
      return weighted[Math.min(weighted.length-1,Math.floor(rng()*weighted.length))];
    };
    const deployed=G.Squad?.actors?.()||people();
    const presentTypes=new Set(deployed.flatMap(p=>p.mon?.types||[]));
    const presentSkills=new Set(deployed.flatMap(p=>(p.moves||[]).map(m=>G.SquadBonds.group(m.kind))));
    for(const kind of ['type','skill','slot']){
      const list=enabledTargets(kind,taken,save);
      if(!list.length)continue;
      const slots=list.length>=2?2:1,pickedTargets=new Set();
      for(let s=0;s<slots;s++){
        const c={w:1,category:'stat',type:'stat',key:'fruit:'+kind+(s?':'+s:''),materialize:()=>{
          const avail=list.filter(k=>!pickedTargets.has(k)),use=avail.length?avail:list;
          const target=kind==='type'?biased(use,presentTypes):kind==='skill'?biased(use,presentSkills):use[Math.min(use.length-1,Math.floor(rng()*use.length))];
          pickedTargets.add(target);
          return makeAdvancedCard(kind,target,rollRarity(rng));
        }};
        if(kind!=='slot'||(G.Squad?.capacity||1)>1)cards.push(c);
      }
    }
    if(isSimpleUnlocked('fruit:hormone',taken,save))cards.push(makeAdvancedCard('hormone',null,rollRarity(rng)));
    return cards;
  }

  function offerFruits(pl,n=3,rng=Math.random,prevKeys=null){
    if(!fruits())fruits(true);
    const taken=takenMap(),save=G.DB?.save,run=G.Expedition?.run;
    const baseDefs=(G.LevelUp?.TEAM_STATS||[]).filter(s=>s.stat&&(!s.max||(pl.statsTaken?.[s.id]||0)<s.max));
    const typeList=enabledTargets('type',taken,save);
    const skillList=enabledTargets('skill',taken,save);
    const slotList=(G.Squad?.capacity||1)>1?enabledTargets('slot',taken,save):[];
    const hasCrit=isSimpleUnlocked('fruit:crit',taken,save);
    const hasCritDmg=isSimpleUnlocked('fruit:critDamage',taken,save);
    const hasHormone=isSimpleUnlocked('fruit:hormone',taken,save);

    const chosenKeys=new Set();
    const picked=[];
    const pickFrom=arr=>arr[Math.min(arr.length-1,Math.floor(rng()*arr.length))];

    // Luck-biased synergy pick: rolls hidden run.luck chance and selects weighted deployed squad type/skill tag
    const tryLuckPick=()=>{
      if(!run||!G.RunLuck)return null;
      if(rng()>=G.RunLuck.triggerChance(run.luck))return null;
      const tag=G.RunLuck.pickSquadTag(run,rng);
      if(tag){
        if(tag.category==='skill'&&skillList.includes(tag.id)&&!chosenKeys.has('fruit:skill:'+tag.id)){
          return makeAdvancedCard('skill',tag.id,rollRarity(rng));
        }
        if(tag.category==='types'&&typeList.includes(tag.id)&&!chosenKeys.has('fruit:type:'+tag.id)){
          return makeAdvancedCard('type',tag.id,rollRarity(rng));
        }
      }
      // Fallback to any legal squad-matching enabled skill/type fruit weighted by squad tags
      const weights=G.RunLuck.squadTagWeights(run).filter(e=>
        (e.category==='skill'&&skillList.includes(e.id)&&!chosenKeys.has('fruit:skill:'+e.id))||
        (e.category==='types'&&typeList.includes(e.id)&&!chosenKeys.has('fruit:type:'+e.id))
      );
      const total=weights.reduce((sum,e)=>sum+e.weight,0);
      if(total>0){
        let roll=rng()*total;
        for(const e of weights){
          roll-=e.weight;
          if(roll<=0){
            return makeAdvancedCard(e.category==='skill'?'skill':'type',e.id,rollRarity(rng));
          }
        }
      }
      return null;
    };

    // Build weighted pool of remaining distinct fruit sources
    const buildRemainingPool=()=>{
      const pool=[];
      for(const s of baseDefs){
        const key='stat:'+s.id;
        if(!chosenKeys.has(key))pool.push({key,w:prevKeys?.has(key)?0.35:1,build:()=>makeBaseStatCard(s,rollRarity(rng))});
      }
      if(hasCrit&&!chosenKeys.has('fruit:crit'))pool.push({key:'fruit:crit',w:prevKeys?.has('fruit:crit')?0.35:1,build:()=>makeAdvancedCard('crit',null,rollRarity(rng))});
      if(hasCritDmg&&!chosenKeys.has('fruit:critDamage'))pool.push({key:'fruit:critDamage',w:prevKeys?.has('fruit:critDamage')?0.35:1,build:()=>makeAdvancedCard('critDamage',null,rollRarity(rng))});
      if(hasHormone&&!chosenKeys.has('fruit:hormone'))pool.push({key:'fruit:hormone',w:prevKeys?.has('fruit:hormone')?0.35:0.85,build:()=>makeAdvancedCard('hormone',null,rollRarity(rng))});

      const deployed=G.Squad?.actors?.()||people();
      const presentTypes=new Set(deployed.flatMap(p=>p.mon?.types||[]));
      const presentSkills=new Set(deployed.flatMap(p=>(p.moves||[]).map(m=>G.SquadBonds.group(m.kind))));
      const availTypes=typeList.filter(t=>!chosenKeys.has('fruit:type:'+t));
      const availSkills=skillList.filter(k=>!chosenKeys.has('fruit:skill:'+k));
      const availSlots=slotList.filter(sl=>!chosenKeys.has('fruit:slot:'+sl));

      if(availTypes.length){
        const weightedTypes=availTypes.flatMap(t=>presentTypes.has(t)?[t,t,t]:[t]);
        pool.push({key:'bucket:type',w:1.35,build:()=>makeAdvancedCard('type',pickFrom(weightedTypes),rollRarity(rng))});
      }
      if(availSkills.length){
        const weightedSkills=availSkills.flatMap(k=>presentSkills.has(k)?[k,k,k]:[k]);
        pool.push({key:'bucket:skill',w:1.35,build:()=>makeAdvancedCard('skill',pickFrom(weightedSkills),rollRarity(rng))});
      }
      if(availSlots.length){
        pool.push({key:'bucket:slot',w:0.95,build:()=>makeAdvancedCard('slot',pickFrom(availSlots),rollRarity(rng))});
      }
      return pool;
    };

    for(let i=0;i<n;i++){
      let card=tryLuckPick();
      if(!card){
        const pool=buildRemainingPool();
        if(!pool.length)break;
        const total=pool.reduce((s,x)=>s+x.w,0);
        let r=rng()*total,chosen=pool[pool.length-1];
        for(const item of pool){r-=item.w;if(r<=0){chosen=item;break;}}
        card=chosen.build();
      }
      if(!card||chosenKeys.has(card.key))continue;
      chosenKeys.add(card.key);
      picked.push(card);
    }
    return picked;
  }

  /** Roll n growth fruits from the FULL pool (ignoring card-pack locks and pre-run disabledFruits), used by Berry Manor & Contest consolation. */
  function rollAllFruits(pl,n=6,rng=Math.random){
    if(!fruits())fruits(true);
    const baseDefs=(G.LevelUp?.TEAM_STATS||[]).filter(s=>s.stat);
    const allTypes=Object.keys(G.U.TYPE_NAME||{});
    const allSkills=(G.SquadBonds?.KINDS||[]).slice();
    const allSlots=Array.from({length:Math.max(0,(G.Squad?.capacity||1)-1)},(_,i)=>i+2);
    const pickFrom=arr=>arr[Math.min(arr.length-1,Math.floor(rng()*arr.length))];
    const chosenKeys=new Set();
    const out=[];
    for(let i=0;i<n;i++){
      const builders=[];
      for(const s of baseDefs){
        const key='stat:'+s.id;
        if(!chosenKeys.has(key))builders.push({w:1.2,build:()=>makeBaseStatCard(s,rollRarity(rng))});
      }
      if(!chosenKeys.has('fruit:crit'))builders.push({w:1,build:()=>makeAdvancedCard('crit',null,rollRarity(rng))});
      if(!chosenKeys.has('fruit:critDamage'))builders.push({w:1,build:()=>makeAdvancedCard('critDamage',null,rollRarity(rng))});
      if(!chosenKeys.has('fruit:hormone'))builders.push({w:0.85,build:()=>makeAdvancedCard('hormone',null,rollRarity(rng))});
      const availTypes=allTypes.filter(t=>!chosenKeys.has('fruit:type:'+t));
      if(availTypes.length)builders.push({w:2.2,build:()=>makeAdvancedCard('type',pickFrom(availTypes),rollRarity(rng))});
      const availSkills=allSkills.filter(k=>!chosenKeys.has('fruit:skill:'+k));
      if(availSkills.length)builders.push({w:2.0,build:()=>makeAdvancedCard('skill',pickFrom(availSkills),rollRarity(rng))});
      const availSlots=allSlots.filter(sl=>!chosenKeys.has('fruit:slot:'+sl));
      if(availSlots.length)builders.push({w:1.0,build:()=>makeAdvancedCard('slot',pickFrom(availSlots),rollRarity(rng))});
      if(!builders.length)break;
      const total=builders.reduce((s,b)=>s+b.w,0);
      let r=rng()*total,pick=builders[builders.length-1];
      for(const b of builders){r-=b.w;if(r<=0){pick=b;break;}}
      const card=pick.build();
      if(!card)continue;
      chosenKeys.add(card.key);
      out.push(card);
    }
    return out;
  }

  function sync(p){
    if(!G.Squad?.active)return;
    const list=p?[p]:[...G.Squad.actors(),...G.Squad.reserves()];
    for(const a of list){
      const level=G.Game?.player?.level||G.Squad.actors()[0]?.level||a.level;
      const desired={...berries};
      const levelsGained=Math.max(0,level-1);
      const levelMul=a.transcendent?2:1;
      for(const key of KEYS){
        const perLevel=G.EconomyConfig.levelGrowth[key];
        desired[key]=(desired[key]||0)+levelsGained*perLevel*levelMul;
      }
      const old=a.expeditionGrowth||{};
      for(const key of new Set([...Object.keys(old),...Object.keys(desired)])){
        const delta=(desired[key]||0)-(old[key]||0);if(!delta)continue;
        if(key==='maxpp')G.MovePP.increaseMax(a,delta);
        else if(key==='temppp')a.tempPP=Math.max(0,(a.tempPP||0)+delta);
        else a.growStat(key,delta);
      }
      if(a.dead)a.hp=0;
      a.expeditionGrowth=desired;syncSlot(a);
    }
  }
  function summary(pl){
    const f=fruits()||{};
    const base={
      hp:fmtPct((berries.hp||0)*100),
      atk:fmtPct((berries.atk||0)*100),
      spa:fmtPct((berries.spa||0)*100),
      defense:fmtPct((berries.defense||0)*100),
      spdef:fmtPct((berries.spdef||0)*100)
    };
    const types=Object.entries(f.types||{}).filter(([,v])=>v>0).map(([type,v])=>({type,pct:fmtPct(v)})).sort((a,b)=>b.pct-a.pct);
    const skills=Object.entries(f.skills||{}).filter(([,v])=>v>0).map(([kind,v])=>({kind,pct:fmtPct(v*2)})).sort((a,b)=>b.pct-a.pct);
    const slots=Object.entries(f.slots||{}).filter(([,v])=>v>0).map(([slot,v])=>({slot:+slot,pct:fmtPct(v)})).sort((a,b)=>a.slot-b.slot);
    const statsTaken={...(pl?.statsTaken||{})};
    const rarities={...(f.rarities||{})};
    const inferredPicks=(statsTaken.hp||0)+(statsTaken.atk||0)+(statsTaken.def||0)+(f.crit>0?1:0)+(f.critDamage>0?1:0)+types.length+skills.length+slots.length;
    return {
      base,statsTaken,
      crit:fmtPct(f.crit||0),
      critDamage:fmtPct((f.critDamage||0)*2),
      types,skills,slots,rarities,
      totalPicks:Math.max(f.picks||0,inferredPicks)
    };
  }
  function reset(){berries={};}
  function reward(stat,amount){const keys={hp:['hp'],attacks:['atk','spa'],defenses:['defense','spdef']}[stat];if(!G.Squad?.active||!keys||!Number.isFinite(amount)||amount<=0)return false;for(const key of keys)berries[key]=(berries[key]||0)+amount*.5;sync();return true;}
  return {
    restore:saved=>{berries={...saved};},KEYS,FRUIT_RARITIES,rollRarity,
    isFruitDisabled,setFruitDisabled,toggleFruitDisabled,setFruitsDisabled,
    sync,reset,reward,fruits,fruitReward,summary,levelCards,offerFruits,rollAllFruits,
    crit,critDamage,typeFruitBonus,damageFactor,skillDamageFactor,buffFactor,beginBattle,endBattle,spendTemp,
    get berries(){return {...berries};}
  };
})();
