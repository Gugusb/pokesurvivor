/* Run-wide companion rewards and level growth. */
G.ExpeditionGrowth=(()=>{
  const KEYS=['hp','atk','spa'];
  let berries={};
  const ALL_STATS=['hp','atk','spa','defense','spdef','spd','agility','stamina'];
  const L=(es,en,zh)=>G.I18n.lang==='zh'?zh:G.I18n.lang==='en'?en:es;
  const people=()=>G.Squad?.active?[...G.Squad.actors(),...G.Squad.reserves()]:[];
  function fruits(create=false){const r=G.Expedition?.run;if(!G.Squad?.active||!r)return null;if(create)r.fruitBonuses||={crit:0,critDamage:0,types:{},skills:{},slots:{},nextPP:0};return r.fruitBonuses;}
  const belongs=p=>!!p&&people().includes(p);
  const crit=p=>belongs(p)?(fruits()?.crit||0)*.01:0;
  const critDamage=p=>belongs(p)?(fruits()?.critDamage||0)*.02:0;
  function damageFactor(p,m={}){const f=fruits();return !f||!belongs(p)?1:1+.01*((p.mon.types||[]).reduce((n,t)=>n+(f.types?.[t]||0),0)+(f.skills?.[G.SquadBonds.group(m.kind)]||0));}
  const buffFactor=(p,m)=>m.kind==='buff'&&belongs(p)?1+.01*(fruits()?.skills?.buff||0):1;
  function fruitReward(kind,target){
    const f=fruits(true);if(!f)return false;
    if(kind==='crit'||kind==='critDamage')f[kind]=(f[kind]||0)+1;
    else if(kind==='type'&&Object.hasOwn(G.U.TYPE_NAME,target)){f.types||={};f.types[target]=(f.types[target]||0)+1;}
    else if(kind==='skill'&&G.SquadBonds.KINDS.includes(target)){f.skills||={};f.skills[target]=(f.skills[target]||0)+1;}
    else if(kind==='slot'&&Number.isInteger(target)&&target>=2&&target<=G.Squad.capacity){f.slots||={};f.slots[target]=(f.slots[target]||0)+1;}
    else if(kind==='hormone')f.nextPP=(f.nextPP||0)+10;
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
  function levelCards(){
    if(!fruits())fruits(true);
    const fruitIcon=(id,fallback='berry')=>G.ExpeditionCards?.FRUITS?.find(f=>f.id==='fruit:'+id)?.icon||fallback;
    const fruitColors={crit:'#ffd166',critDamage:'#ff8da1',skill:'#67cfff',slot:'#6de6a8',hormone:'#d79bff'};
    const card=(kind,title,desc,tag=L('Todo el equipo','Whole squad','全队成长'))=>({w:1,category:'stat',type:'stat',key:'fruit:'+kind,icon:fruitIcon(kind,kind==='slot'?'cards':'berry'),color:fruitColors[kind]||'#d7acdc',title,desc,tag,apply:()=>fruitReward(kind)});
    const taken=G.DB?.save?G.CardPacks.normalize(G.DB.save).taken:{};
    const cards=[card('crit',L('Baya Crítica de Equipo','Team Crit Fruit','全队暴击果实'),L('Todo el equipo: crítico +1%.','Whole squad: crit chance +1%.','全队暴击率 +1%')),card('critDamage',L('Baya Potente de Equipo','Team Crit Damage Fruit','全队爆伤果实'),L('Todo el equipo: daño crítico +2%.','Whole squad: crit damage +2%.','全队暴击伤害 +2%'))].filter(c=>taken[c.key]);
    const targets=kind=>kind==='type'?Object.keys(G.U.TYPE_NAME).filter(k=>taken['fruit:type:'+k]||taken['fruit:type']):kind==='skill'?G.SquadBonds.KINDS.filter(k=>taken['fruit:skill:'+k]||taken['fruit:skill']):Array.from({length:Math.max(0,G.Squad.capacity-1)},(_,i)=>i+2).filter(k=>taken['fruit:slot:'+k]||taken['fruit:slot']);
    const unlocked=kind=>(G.LeagueRank?.allows('advancedFruits')??true)&&(kind==='hormone'?taken['fruit:hormone']:targets(kind).length>0);
    const biased=(pool,present)=>G.U.pick(pool.flatMap(k=>present.has(k)?[k,k,k]:[k]));
    for(const kind of ['type','skill','slot'])if(unlocked(kind)){
      const list=targets(kind),slots=list.length>=2?2:1,pickedTargets=new Set();
      for(let s=0;s<slots;s++){
        const c=card(kind,L('Mejora','Upgrade','全队成长'),'');c.key='fruit:'+kind+(s?':'+s:'');c.materialize=()=>{
          const avail=list.filter(k=>!pickedTargets.has(k)),use=avail.length?avail:list;
          const target=kind==='type'?biased(use,new Set(people().flatMap(p=>p.mon.types))):kind==='skill'?biased(use,new Set(people().flatMap(p=>p.moves.map(m=>G.SquadBonds.group(m.kind))))):G.U.pick(use);
          pickedTargets.add(target);
          const label=kind==='type'?G.T(G.U.TYPE_NAME[target]):kind==='skill'?G.SquadBonds.label(target):String(target);
          const title=kind==='type'?L('Baya '+label+' de Equipo','Team '+label+' Fruit','全队'+label+'属性果实'):kind==='skill'?L('Baya '+label+' de Equipo','Team '+label+' Fruit','全队'+label+'技能果实'):L('Fruta de Puesto '+label,'Team Slot '+label+' Fruit','全队'+label+'号位果实');
          const desc=kind==='type'?L('Todo el equipo ('+label+'): daño +1%.','Whole squad ('+label+'): damage +1%.','全队'+label+'属性宝可梦伤害 +1%'):kind==='skill'?target==='buff'?L('Todo el equipo (apoyo): efecto +1%.','Whole squad (support): effect +1%.','全队辅助技能效果 +1%'):L('Todo el equipo ('+label+'): daño +1%.','Whole squad ('+label+'): skill damage +1%.','全队'+label+'技能伤害 +1%'):L('Todo el equipo (puesto '+label+'): atributos +1%.','Whole squad (slot '+label+'): all stats +1%.','全队'+label+'号位全属性 +1%');
          return {...c,materialize:null,key:'fruit:'+kind+':'+target,icon:fruitIcon(kind+':'+target,c.icon),title,desc,target,tag:kind==='slot'?L('Todo el equipo · Puesto '+label,'Whole squad · Slot '+label,'全队 · '+label+'号位'):kind==='type'?L('Todo el equipo · '+label,'Whole squad · '+label,'全队 · '+label+'属性'):L('Todo el equipo · '+label,'Whole squad · '+label,'全队 · '+label),color:kind==='type'?(G.U.TYPE_COLOR[target]||'#d7acdc'):c.color,apply:()=>fruitReward(kind,target)};
        };
        if(kind!=='slot'||G.Squad.capacity>1)cards.push(c);
      }
    }
    if(unlocked('hormone'))cards.push(card('hormone',L('Baya Hormona de Equipo','Team Hormone Fruit','全队激素果实'),L('Todo el equipo: +10 PP temporales en el próximo combate.','Whole squad: +10 temporary PP next battle.','全队下场战斗临时PP +10'),L('Todo el equipo · 1 combate','Whole squad · next battle','全队 · 下场消耗')));
    return cards;
  }

  function sync(p){
    if(!G.Squad?.active)return;
    const list=p?[p]:[...G.Squad.actors(),...G.Squad.reserves()];
    for(const a of list){
      const level=G.Game?.player?.level||G.Squad.actors()[0]?.level||a.level;
      const desired={...(a.isSquadMember?berries:{})};
      const levelsGained=Math.max(0,level-1);
      for(const key of KEYS){
        const perLevel=G.EconomyConfig.levelGrowth[key];
        desired[key]=(desired[key]||0)+levelsGained*perLevel;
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
  function reset(){berries={};}
  function reward(stat,amount){const keys={hp:['hp'],attacks:['atk','spa'],defenses:['defense','spdef']}[stat];if(!G.Squad?.active||!keys||!Number.isFinite(amount)||amount<=0)return false;for(const key of keys)berries[key]=(berries[key]||0)+amount*.5;sync();return true;}
  return {restore:saved=>{berries={...saved};},KEYS,sync,reset,reward,fruits,fruitReward,levelCards,crit,critDamage,damageFactor,buffFactor,beginBattle,endBattle,spendTemp,get berries(){return {...berries};}};
})();
