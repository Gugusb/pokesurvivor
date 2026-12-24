/* JSON-defined expedition traits: decoupled conditions x effects, run-local and deterministic. */
G.SquadTraits=(()=>{
 const BOND_SHARE_EFFECTS=new Set(['indep_bond_type_atk','indep_bond_type_def','indep_legendary_all']);
 const BOND_SHARE_DURATION=999, BOND_SHARE_RATE=.30;
 let battleShares=new Map(),shareRemaining=0;
 let records=new WeakMap(),dayEnds=new Set(),rests=new Set(),merges=new WeakSet();
 let xpProgress=0,squadKillsProgress=0,recruitProgress=0,captainLevelProgress=0,inXpTrigger=false,inCaptainLevelTrigger=false;
 let schemaVersion=G.SquadTraitDefs?.version||'4.0.0';
 const run=()=>G.Expedition?.run,local=v=>v?.[G.I18n.lang]||v?.en||v;
 const L=(es,en,zh)=>local({es,en,zh});
 const enabled=()=>G.LeagueRank?.allows('traits')??true;
 const represented=p=>enabled()&&!!p?.isSquadMember&&!!G.Squad?.active&&G.Squad.deployed().includes(p);
 const inSquad=p=>enabled()&&!!G.Squad?.active&&G.Squad.actors().includes(p);
 const team=()=>enabled()&&G.Squad?.active?G.Squad.deployed().filter(p=>!p.dead&&p.hp>0):[];
 const def=p=>G.SquadTraitDefs.BY[p?.squadTraitOverride]||G.SquadTraitDefs.forDex(p?.dex,schemaVersion);
 function state(p){let s=records.get(p);if(!s)records.set(p,s={usedRevives:0,reviveWait:null,cache:null});return s;}
 const weight=p=>G.SquadTraitDefs.weight(p),value=p=>G.SquadTraitDefs.value(p,schemaVersion);
 function assign(p){const d=def(p);if(d)p.squadTrait=d.id;return d;}
 const activeType=id=>G.SquadBonds.count('types',id)>=3;
 function activeTags(p,scope='all'){
  if(!enabled()||!G.Squad?.active||!G.Squad.actors().includes(p))return [];
  G.SquadBonds.refresh();const out=[],t=G.Squad.tags(p);
  if(scope!=='skill')for(const id of new Set(t.types))if(activeType(id))out.push(['types',id]);
  if(scope!=='types')for(const id of new Set(p.moves.map(m=>G.SquadBonds.group(m.kind))))if(G.SquadBonds.state(id).tier>0)out.push(['skill',id]);
  return out;
 }
 const layers=(p,scope='all')=>activeTags(p,scope).reduce((n,[c,id])=>n+G.SquadBonds.layer(c,id),0);
 function adjacent(p){const a=G.Squad.actors(),i=a.indexOf(p);return i<0?[]:a.slice(Math.max(0,i-1),i+2).filter(q=>q!==p&&!q.dead&&q.hp>0);}
 function live(p){
  if(!represented(p))return {all:0,atk:0,defense:0,agility:0};
  const s=state(p),d=def(p),stamp=schemaVersion+':'+d.id+':'+p.dex+':'+p.rank+':'+G.SquadBonds.revision;
  if(s.cache?.stamp===stamp)return s.cache;
  const n=value(p)/100,v={stamp,all:0,atk:0,defense:0,agility:0};
  if(d.effect==='indep_bond_type_atk')v.atk=Math.floor(layers(p,'types')/25)*n;
  if(d.effect==='indep_bond_type_def')v.defense=Math.floor(layers(p,'types')/25)*n;
  if(d.effect==='indep_bond_class_stat')v.agility=Math.floor(layers(p,'skill')/25)*n;
  if(d.effect==='indep_legendary_all')v.all=Math.floor(layers(p)/25)*n;
  return s.cache=v;
 }
 const LEGENDARY_STATS=new Set(['hp','atk','spa','defense','spdef']);
 function factor(p,key){
  const v=live(p);
  return 1+(LEGENDARY_STATS.has(key)?v.all:0)+(['atk','spa'].includes(key)?v.atk:['defense','spdef'].includes(key)?v.defense:['agility','stamina'].includes(key)?v.agility:0);
 }
 function flat(p,key){if(!enabled()||!G.Squad?.active)return 0;const n=p?.traitPermanent?.[key]||0;if(key==='atk'||key==='spa'){const converted=key==='atk'?p.mon.atk:p.mon.spa??p.mon.atk,raw=p.mon.baseStats?.[key];return raw?n*converted/raw:n;}return n;}
 const crit=p=>flat(p,'crit');
 const visualScale=p=>1+live(p).all;
 function sync(p){
  if(!p?.isSquadMember)return;assign(p);p.traitHpFactor=factor(p,'hp');p.syncMaxHp?.(true);
  const size=visualScale(p);p.r=G.Sprites.bodyRadius(p.spriteDex||p.dex)*size;p.bodyH=G.Sprites.bodyHeight(p.spriteDex||p.dex)*size;
 }
 function heal(p,n){if(!p||p.dead||p.hp<=0)return 0;const before=p.hp;p.heal(n);if(p.hp>before)G.FX.ring(p.x,p.y,6,p.r+20,'#8bf0be',.3,2);return Math.max(0,p.hp-before);}
 function resource(kind,n){
  const r=run();if(!r||!(n>0))return;
  if(kind==='gold')r.gold+=n;
  else if(kind==='mon_xp'){const before=r.captain.level;if(G.Game.expeditionGainXp)G.Game.expeditionGainXp(n);else r.captain.gainXp(n);if(r.phase!=='combat'&&r.captain.level>before)r.traitNeedsUpgrades=true;}
  else if(kind==='free_refresh')r.traitRefreshDiscounts=(r.traitRefreshDiscounts||0)+n;
  if(r.phase==='combat'||r.phase==='battle-outro'){r.traitBattleRewards||={};r.traitBattleRewards[kind]=(r.traitBattleRewards[kind]||0)+n;}
 }
 function topActiveType(){
  G.SquadBonds.refresh();let best=null,bestL=-1;
  for(const id of Object.keys(G.U.TYPE_NAME)){
   if(!activeType(id))continue;
   const l=G.SquadBonds.layer('types',id);if(l>bestL){bestL=l;best=id;}
  }
  return best;
 }
 function apply(p,d){
  let n=value(p),near=adjacent(p);if(!(n>0))return;
  if(d.effect==='bond_self'||d.effect==='bond_adjacent'){
   if(d.effect==='bond_adjacent')n=Math.ceil(n*(G.SpecialBonds?.traitBondAdjacentMul?.(p)||1));
   const tags=new Map();for(const q of d.effect==='bond_self'?[p]:near)for(const pair of activeTags(q))tags.set(pair.join(':'),pair);
   for(const [category,id]of tags.values())G.SquadBonds.addLayer(category,id,n);
  }else if(d.effect==='bond_max_type'){
   n=Math.ceil(n*(G.SpecialBonds?.traitBondMaxTypeMul?.(p)||1));
   const best=topActiveType();if(best)G.SquadBonds.addLayer('types',best,n);
  }else if(d.effect==='heal_captain')heal(run()?.captain,run()?.captain.maxHp*n/100);
  else if(['stat_atk_spa','stat_agi_sta','stat_crit'].includes(d.effect)){
   const keys=d.effect==='stat_atk_spa'?['atk','spa']:d.effect==='stat_agi_sta'?['agility','stamina']:['crit'];
   for(const q of near){q.traitPermanent||={};for(const key of keys)q.traitPermanent[key]=(q.traitPermanent[key]||0)+n/(key==='crit'?100:1);}
  }else{
   if(d.effect==='gold')n+=(G.SpecialBonds?.traitGoldBonus?.(p)||0);
   resource(d.effect,n);
  }
 }
 function trigger(p,event){if(!team().includes(p))return false;const d=assign(p);if(d?.category!=='conditional'||d.event!==event)return false;apply(p,d);return true;}
 function emit(event){for(const p of [...team()])trigger(p,event);for(const p of G.Squad.roster)sync(p);}
 function dayEnd(){const r=run();if(!r||dayEnds.has(r.day))return;dayEnds.add(r.day);emit('day_end');}
 function finishBattle(cleared){
  clearBattleShares();
  if(cleared&&run()?.kind==='elite')return emit('elite_win');
  for(const p of G.Squad.roster)sync(p);}
 function restEnd(){const r=run();if(!r||rests.has(r.day))return;rests.add(r.day);emit('rest_end');}
 function trainerXpGained(amount){
  if(inXpTrigger||!enabled()||!G.Squad?.active||!(amount>0)||!Number.isFinite(amount))return;
  inXpTrigger=true;
  try{xpProgress+=amount;while(xpProgress>=3-1e-9){xpProgress=Math.max(0,xpProgress-3);emit('xp_gain_3');}}
  finally{inXpTrigger=false;}
 }
 function recruited(){
  if(!enabled()||!G.Squad?.active)return;
  if(++recruitProgress>=2){recruitProgress=0;emit('recruit_2');}
 }
 function captainLevelUp(levels=1){
  if(!enabled()||!G.Squad?.active||!(levels>0)||!Number.isFinite(levels))return;
  captainLevelProgress+=Math.floor(levels);
  if(inCaptainLevelTrigger)return;
  inCaptainLevelTrigger=true;
  try{while(captainLevelProgress>=3){captainLevelProgress-=3;emit('captain_lvl_3');}}
  finally{inCaptainLevelTrigger=false;}
 }
 function rankUp(){}
 function merge(){}
 const isNormalCast=(p,m)=>!!m&&!m.extraCast&&!m.leaderGenerated&&!m.zMove&&!m.typeBondSecondary&&!!p?.moves?.some(x=>x===m||x.id===m.id);
 function cast(p,m){
  if(run()?.phase!=='combat'||!isNormalCast(p,m)||!team().includes(p))return;
  const d=assign(p);if(d?.effect==='indep_heal_allies')for(const q of adjacent(p))heal(q,p.maxHp*value(p)/100);
 }
 function kill(p){
  if(run()?.phase!=='combat'||!inSquad(p))return;
  squadKillsProgress++;
  while(squadKillsProgress>=90){squadKillsProgress-=90;emit('squad_kill_90');}
 }
 const reviveTotal=p=>represented(p)&&def(p)?.effect==='indep_mythical_revive'?Math.floor(layers(p)/125)*value(p):0;
 function hurt(p){
  if(run()?.phase!=='combat'||!represented(p)||!p.dead||def(p)?.effect!=='indep_mythical_revive')return;const s=state(p);if(s.reviveWait==null&&s.usedRevives<reviveTotal(p)){s.usedRevives++;s.reviveWait=3;}
 }
 function tick(dt){
  if(!enabled()||run()?.phase!=='combat'||!(dt>0))return;
  if(shareRemaining>0){shareRemaining=Math.max(0,shareRemaining-dt);if(!shareRemaining)clearBattleShares();}
  for(const p of G.Squad.deployed()){const s=state(p);if(s.reviveWait==null)continue;if(!p.dead){s.reviveWait=null;continue;}s.reviveWait=Math.max(0,s.reviveWait-dt);if(s.reviveWait<=1e-9){s.reviveWait=null;p.revive(1);G.SquadAssault?.reset(p);sync(p);}}
 }
 function shared(p,key){return battleShares.get(p)?.[key]||0;}
 function clearBattleShares(){
  const recipients=[...battleShares.keys()];
  battleShares.clear();shareRemaining=0;
  for(const p of recipients)p.syncMaxHp?.(true);
 }
 function beginBattle(){
  clearBattleShares();
  for(const p of G.Squad.roster){const s=state(p);s.usedRevives=0;s.reviveWait=null;sync(p);}
  const allies=team();
  // Read all senders before applying any incoming shares.
  const senders=allies.filter(p=>G.ExpeditionQuality?.quality(p)===5&&BOND_SHARE_EFFECTS.has(def(p)?.effect))
   .map(p=>({p,stats:{atk:p.atk,spa:p.spa,defense:p.defenseParts('defense').total,
    spdef:p.defenseParts('spdef').total,hp:p.maxHpParts().total}}));
  for(const recipient of allies){
   if(recipient.mon.leg||recipient.mon.myth)continue;
   const bonus={};
   for(const {p,stats} of senders){
    if(p===recipient)continue;
    for(const [key,amount] of Object.entries(stats))bonus[key]=(bonus[key]||0)+amount*BOND_SHARE_RATE;
   }
   if(Object.keys(bonus).length)battleShares.set(recipient,bonus);
  }
  if(battleShares.size)shareRemaining=BOND_SHARE_DURATION;
  for(const p of battleShares.keys())p.syncMaxHp?.(true);
 }
 function reset(){
  clearBattleShares();
  records=new WeakMap();dayEnds=new Set();rests=new Set();merges=new WeakSet();
  xpProgress=0;squadKillsProgress=0;recruitProgress=0;captainLevelProgress=0;inXpTrigger=false;inCaptainLevelTrigger=false;
  schemaVersion=G.SquadTraitDefs?.version||'4.0.0';
 }
 function textFor(d,n,quality=d?.quality){
  if(!d)return '';const lang=G.I18n.lang,zh={
   indep_heal_allies:'触发技能时，恢复编队前后宝可梦生命，数值为自身最大生命的'+n+'%',
   indep_bond_type_atk:'自身每有25层已激活的属性羁绊，物攻及特攻提高'+n+'%',
   indep_bond_type_def:'自身每有25层已激活的属性羁绊，物防及特防提高'+n+'%',
   indep_bond_class_stat:'自身每有25层已激活的职业羁绊，敏捷和耐力提高'+n+'%',
   indep_legendary_all:'自身每有25层已激活的羁绊总数，双攻、双防及生命提高'+n+'%，体型增大'+n+'%',
   indep_mythical_revive:'自身每有125层已激活的羁绊总数，每场获得'+n+'次死亡3秒后满血复活的机会',
   bond_self:'自身已激活羁绊层数+'+n,bond_adjacent:'编队前后宝可梦已激活羁绊层数+'+n,bond_max_type:'层数最多的已激活属性羁绊层数+'+n,
   heal_captain:'恢复队长'+n+'%最大生命',stat_atk_spa:'编队前后宝可梦物攻及特攻永久+'+n,stat_agi_sta:'编队前后宝可梦敏捷和耐力永久+'+n,stat_crit:'编队前后宝可梦暴击率永久+'+n+'%',gold:'获得'+n+'金币',mon_xp:'获得'+n+'点宝可梦经验',free_refresh:'下'+n+'次商店刷新价格-1金币'};
  const en={indep_heal_allies:'On cast, heal the preceding and following allies for '+n+'% of own maximum HP.',indep_bond_type_atk:'For every 25 own active type-bond stacks, physical and special attack +'+n+'%.',indep_bond_type_def:'For every 25 own active type-bond stacks, both defenses +'+n+'%.',indep_bond_class_stat:'For every 25 own active class-bond stacks, agility and stamina +'+n+'%.',indep_legendary_all:'For every 25 own active bond stacks, Attack, Sp. Atk, Defense, Sp. Def, HP, and body size +'+n+'%.',indep_mythical_revive:'For every 125 own active bond stacks, gain '+n+' full-HP revivals per battle, three seconds after defeat.',bond_self:'Own active bonds +'+n+' stacks.',bond_adjacent:'Preceding and following allies’ active bonds +'+n+' stacks.',bond_max_type:'The active type bond with the most stacks gains '+n+'.',heal_captain:'Restore '+n+'% of captain maximum HP.',stat_atk_spa:'Preceding and following allies permanently gain '+n+' physical and special attack.',stat_agi_sta:'Preceding and following allies permanently gain '+n+' agility and stamina.',stat_crit:'Preceding and following allies permanently gain '+n+'% critical chance.',gold:'Gain '+n+' gold.',mon_xp:'Gain '+n+' Pokémon XP.',free_refresh:'The next '+n+' shop refreshes cost 1 less gold each.'};
  const es={indep_heal_allies:'Al lanzar, cura al aliado anterior y posterior por '+n+'% de los PS máximos propios.',indep_bond_type_atk:'Por cada 25 capas propias de tipo activas, ambos ataques +'+n+'%.',indep_bond_type_def:'Por cada 25 capas propias de tipo activas, ambas defensas +'+n+'%.',indep_bond_class_stat:'Por cada 25 capas propias de oficio activas, agilidad y aguante +'+n+'%.',indep_legendary_all:'Por cada 25 capas propias activas, ambos ataques, ambas defensas, PS y tamaño +'+n+'%.',indep_mythical_revive:'Por cada 125 capas propias activas, obtiene '+n+' resurrecciones por combate con PS completos tras tres segundos.',bond_self:'Vínculos propios activos +'+n+' capas.',bond_adjacent:'Vínculos activos de aliados anterior y posterior +'+n+' capas.',bond_max_type:'El vínculo de tipo activo con más capas recibe '+n+'.',heal_captain:'Recupera '+n+'% de los PS máximos del capitán.',stat_atk_spa:'Aliados anterior y posterior ganan permanentemente '+n+' en ambos ataques.',stat_agi_sta:'Aliados anterior y posterior ganan permanentemente '+n+' de agilidad y aguante.',stat_crit:'Aliados anterior y posterior ganan permanentemente '+n+'% de probabilidad crítica.',gold:'Obtiene '+n+' de oro.',mon_xp:'Obtiene '+n+' EXP Pokémon.',free_refresh:'Las próximas '+n+' renovaciones de tienda cuestan 1 de oro menos cada una.'};
  let text=({zh,en,es}[lang]||en)[d.effect]||'';
  if(quality===5&&BOND_SHARE_EFFECTS.has(d.effect))text+=' '+L(
   'Al empezar el combate, otorga una vez a los demás compañeros no legendarios el 30% de ambos ataques, ambas defensas y PS máximos propios como valores fijos durante 999 s.',
   'At battle start, grants all other non-legendary squad members 30% of its Attack, Sp. Atk, Defense, Sp. Def and max HP as flat stats for 999s.',
   '战斗开始时，向其他非神兽队员一次性分享自身30%的双攻、双防和最大生命，直接加算，持续999秒。');
  const event={day_end:L('Al terminar el día: ','On day end: ','每天结束时，'),rest_end:L('Al terminar el descanso: ','On rest end: ','休息结束时，'),xp_gain_3:L('Cada 3 EXP de entrenador obtenida: ','Every 3 trainer XP gained: ','每获得3点训练家经验，'),squad_kill_90:L('Cada 90 derrotas del equipo: ','Every 90 squad kills: ','小队每累计击败90名敌人，'),elite_win:L('Al ganar un combate de élite: ','On elite stage victory: ','精英关卡胜利时，'),recruit_2:L('Cada 2 Pokémon reclutados: ','Every 2 Pokémon recruited: ','每招募2只宝可梦，'),captain_lvl_3:L('Cada 3 niveles del capitán: ','Every 3 captain levels: ','队长每提升3次等级，')}[d.event];
  return event?event+text:text;
 }
 function description(p){
  if(!enabled())return '';const d=def(p);if(!d)return '';let text=textFor(d,value(p),G.ExpeditionQuality?.quality(p));
  if(represented(p)&&d.category==='independent'&&d.effect!=='indep_heal_allies'){
   const key=d.effect==='indep_bond_type_atk'?'atk':d.effect==='indep_bond_type_def'?'defense':d.effect==='indep_bond_class_stat'?'agility':'hp';
   text+=' '+(d.effect==='indep_mythical_revive'?L('Restantes: ','Remaining: ','当前剩余：')+Math.max(0,reviveTotal(p)-state(p).usedRevives):L('Ahora: +','Current: +','当前提升：+')+Number(((factor(p,key)-1)*100).toFixed(2))+'%');
  }
  return text;
 }
 function draw(ctx){
  if(!enabled()||run()?.phase!=='combat')return;
  for(const p of G.Squad.deployed()){const s=state(p);if(s.reviveWait==null)continue;ctx.save();ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.fillStyle='#f6e6ff';ctx.fillText('✦ '+s.reviveWait.toFixed(1)+'s',p.x,p.y-p.bodyH-20);ctx.restore();}
 }
 function snapshot(actors){
  return {schemaVersion,dayEnds:[...dayEnds],rests:[...rests],xpProgress,squadKillsProgress,recruitProgress,captainLevelProgress,
   states:actors.map(p=>{const s=state(p);return {usedRevives:0,reviveWait:null,rankEvents:s.rankEvents?[...s.rankEvents]:[],cache:null};})};
 }
 function restore(saved,actors){
  clearBattleShares();
  records=new WeakMap();dayEnds=new Set(saved?.dayEnds||saved?.battles||[]);rests=new Set(saved?.rests||[]);merges=new WeakSet();
  xpProgress=saved?.xpProgress||0;squadKillsProgress=saved?.squadKillsProgress||0;recruitProgress=saved?.recruitProgress||0;captainLevelProgress=saved?.captainLevelProgress||0;inXpTrigger=false;inCaptainLevelTrigger=false;
  schemaVersion=saved?(saved.schemaVersion||'2.0.0'):(G.SquadTraitDefs?.version||'4.0.0');
  actors.forEach((p,i)=>{const st=saved?.states?.[i];records.set(p,{usedRevives:0,reviveWait:null,rankEvents:new Set(st?.rankEvents||[]),cache:null});});
 }
 const noop=()=>{},neutral=()=>({factor:1,execute:false,contributions:[]});
 return {snapshot,restore,assign,reset,def,state,weight,value,local,activeTags,layers,adjacent,factor,agilityExtra:()=>0,flat,shared,crit,visualScale,sync,trigger,cast,kill,hurt,tick,restEnd,buyXp:noop,trainerXpGained,finishBattle,recruited,captainLevelUp,rankUp,merge,beginBattle,textFor,description,draw,reviveTotal,absorb:(p,n)=>n,shield:()=>0,pendingWageCount:()=>0,get schemaVersion(){return schemaVersion;},get xpProgress(){return xpProgress;},get squadKillsProgress(){return squadKillsProgress;},get recruitProgress(){return recruitProgress;},get captainLevelProgress(){return captainLevelProgress;},
  hit:noop,release:noop,visitShop:noop,dayEnd,beforeHit:neutral,cooldown:()=>1,move:(p,m)=>m,price:base=>base,get coinCarry(){return 0;}};
})();
