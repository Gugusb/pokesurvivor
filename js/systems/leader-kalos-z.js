/* Kalos Z dispatch: executes captain Innate Z (2.2s-5.3s) while preserving Kalos budget tokens and tactical utilities. */
(()=>{
 const K=G.LeaderKalos,L=G.LeaderAbilities,Z=L._z,{actors,enemies,captain,budget,shield,stun,field}=Z;
 const uReset=()=>K.s().executeReset===K.s().token;
 const main=p=>p.activeMove()||p.moves[0];
 function strike(p,e,power,types,a){
  if(e.dead)return 0;
  let total=0;
  for(const type of types){
   if(e.dead)break;
   const m={leaderGenerated:true,kalosZ:true,kind:a.shape==='beam'?'beam':'leader',type,damageClass:a.damageClass||main(p).damageClass,leaderTrue:!!a.trueDamage,typeBondCritApplied:!!a.critical};
   let n=budget(p)*power/types.length*K.clampType(p,type,e,G.Abilities.outgoingType(p,type,e.types))*G.Weather.mult(type);
   if(a.critical)n*=G.LeaderAlola?.finalCrit(p,G.Abilities.critMultiplier(p)+L.critMultiplier(p,m,e))??(G.Abilities.critMultiplier(p)+L.critMultiplier(p,m,e));
   if(a.execute&&!e.boss&&!e.elite&&e.hp/e.maxHp<a.execute)n=Math.max(n,e.hp+(e.shield||0)+1);
   if(a.breakShield)e.shield=0;
   const before=e.dead;total+=Z.direct(p,e,n,type,m);
   if(a.resetOnExecute&&!before&&e.hp<=0&&!e.boss&&!e.elite&&!uReset()){K.s().executeReset=K.s().token;for(const move of p.moves)move.t=0;}
  }
  if(a.stun)stun(e,a.stun);if(a.nonBossStun&&!e.boss)stun(e,a.nonBossStun);if(a.freeze)e.freezeT=Math.max(e.freezeT||0,a.freeze*(e.boss?.5:1));if(a.slow)e.applySlow(a.slow,3);if(a.burn)e.applyBurn(a.burn,p,true);if(a.poison)e.applyPoison(a.poison,p,true);if(a.armor){e.leaderArmor=Math.max(e.leaderArmor||0,a.armor);e.leaderArmorUntil=K.now()+(a.armorDuration||3);}if(a.vulnerable){e.leaderVulnerable=Math.max(e.leaderVulnerable||0,a.vulnerable);e.leaderVulnerableUntil=K.now()+(a.vulnerableDuration||4);}if(a.attackDown){e.leaderDamage=1-a.attackDown;e.leaderDamageUntil=K.now()+3;}
  return total;
 }
 function utility(p,a){
  const u=K.s(),zRem=Math.max(0,(L.state().zUntil||0)-(L.state().time||0));
  if(!a.continuation)u.token++;
  u.zUntil=Math.max(u.zUntil||0,K.now()+(zRem||a.duration||4));
  if(a.shield)for(const ally of actors())shield(ally,ally.maxHp*a.shield,a.duration||5);
  if(a.heal)K.healTeam(a.heal);
  if(a.healMissing)K.healTeam(a.healMissing,true);
  if(a.attackBuff||a.speedBuff||a.haste||a.defenseBuff||a.agilityBuff){
   u.buffUntil=K.now()+(a.duration||5);
   u.attackBuff=a.attackBuff||0;u.speedBuff=a.speedBuff||0;u.haste=a.haste||0;u.defenseBuff=a.defenseBuff||0;u.agilityBuff=a.agilityBuff||0;
  }
  if(a.selfCost)for(const ally of actors())if(!ally.dead)ally.hp=Math.max(1,ally.hp*(1-a.selfCost));
  if(a.physicalGuard){u.physicalGuard=a.physicalGuard;u.guardUntil=K.now()+(a.duration||5);}
  if(a.rain)G.Weather.force('rain',a.rain);
  if(a.guard)p.invuln=Math.max(p.invuln,a.guard);
  if(a.pp)for(const ally of actors())G.MovePP.add(ally,ally.activeGroup(),a.pp);
  if(a.reduceCd)for(const ally of actors())for(const m of ally.moves)m.t*=1-a.reduceCd;
  if(a.clear||a.reflect){
   const shots=[...G.Projectiles.all()].filter(q=>!q.friendly);
   Z.clearShots(p.x,p.y,a.clear===true||a.reflect?Z.screenRadius():a.clear,!!a.reflect);
   if(a.reflect)for(const shot of shots)if(shot.friendly&&shot.owner===p){shot.dmg=Math.min(shot.dmg,budget(p)*.03);shot.specMove={...shot.specMove,kalosZ:true,leaderGenerated:true};}
  }
  for(const e of enemies()){if(a.globalDebuff){e.leaderDamage=1-a.globalDebuff;e.leaderDamageUntil=K.now()+3;}if(a.silence)e.leaderSilenceUntil=K.now()+a.silence*(e.boss?.5:1);}
  if(a.acid)field(p,'kalosAcid',p.x,p.y,180,4,budget(p)*.005,'poison',{kalosZ:true,slow:.5,poison:1});
 }
 function execute(p,d){
  if(!d.root&&d.active?.shape==='support')return utility(p,d.active);
  utility(p,d.active);
  return L._innateZ(p,d,L.profile());
 }
 let installed=false;
 function install(){
  if(installed)return;
  const handlers={},timings={};
  for(const d of G.LeaderAbilitiesConfig.families.filter(v=>v.generation===6)){
   handlers[d.active.kind]=p=>execute(p,d);
   timings[d.active.kind]=4;
  }
  if(Object.keys(handlers).length!==37)throw Error('Expected 37 Kalos Z configurations');
  L.registerZ(handlers,timings);installed=true;
 }
 G.LeaderKalosZ={install,execute,utility,strike};
 if(G.LeaderAbilitiesConfig)install();else G.LeaderAbilitiesReady=G.LeaderAbilitiesReady.then(config=>{install();return config;});
})();
