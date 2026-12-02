/* Sinnoh Z dispatch: executes captain Innate Z (2.2s-5.3s) while preserving Sinnoh signature utilities and Lv.5 advances. */
(()=>{
 const H=G.LeaderSinnoh,L=G.LeaderAbilities,Z=L._z,{actors,enemies,shield,clearShots,budget}=Z;
 const SI_KINDS=['sinnoh387','sinnoh390','sinnoh393','sinnoh396','sinnoh399','sinnoh401','sinnoh403','sinnoh408','sinnoh410','sinnoh412','sinnoh415','sinnoh417','sinnoh418','sinnoh420','sinnoh422','sinnoh425','sinnoh427','sinnoh431','sinnoh434','sinnoh436','sinnoh441','sinnoh442','sinnoh443','sinnoh447','sinnoh449','sinnoh451','sinnoh453','sinnoh455','sinnoh456','sinnoh459','sinnoh479','sinnoh480','sinnoh481','sinnoh482','sinnoh483','sinnoh484','sinnoh485','sinnoh486','sinnoh487','sinnoh488','sinnoh489','sinnoh491','sinnoh492','sinnoh493'];
 function dispatch(c,id){
  const d=L.definition(c.dex),res=L._innateZ(c,d,L.profile());
  switch(id){
   case 'sinnoh387': H.teamHeal(.2);break;
   case 'sinnoh399': H.s().zGold=1;H.s().endHeal=.15;break;
   case 'sinnoh410':{const kinetic=Math.min(budget(c),H.s().kinetic||0);H.s().kinetic=0;if(kinetic>0)for(const e of enemies())H.secondary(c,e,Math.min(kinetic,e.boss||e.elite?budget(c)*.3:Infinity),'steel',{sinnohZ:true});break;}
   case 'sinnoh412': for(const p of actors())shield(p,p.maxHp*.3,5);break;
   case 'sinnoh415': H.teamHeal(.3,true);break;
   case 'sinnoh420': H.cleanse();H.teamHeal(.4);break;
   case 'sinnoh455': H.teamHeal(.25);break;
   case 'sinnoh483': H.freeze(2.5);for(const p of actors())for(const m of p.moves)m.t=0;H.s().zSlowUntil=H.now()+1;break;
   case 'sinnoh487': H.s().zRefunded=false;break;
   case 'sinnoh488': clearShots();H.cleanse();H.teamHeal(.5,true);break;
   case 'sinnoh489':{let atk=0,speed=0,guard=0;for(const e of enemies().filter(e=>e.elite||e.boss)){if(e.skillAttackBuff>1){atk=Math.max(atk,Math.min(.5,e.skillAttackBuff-1));e.skillAttackBuff=1;}if(e.skillSpeedBuff>1){speed=Math.max(speed,Math.min(.5,e.skillSpeedBuff-1));e.skillSpeedBuff=1;}if(e.skillReduction>0){guard=Math.max(guard,Math.min(.4,e.skillReduction));e.skillReduction=0;}}Object.assign(H.s(),{stolenAttack:atk,stolenSpeed:speed,stolenGuard:guard,stolenUntil:H.now()+6});break;}
   case 'sinnoh493': if(H.f().creationGift){const pool=actors().flatMap(p=>p.moves).filter(m=>m.lvl<5&&!m.evolved);if(pool.length){const m=G.U.pick(pool);while(m.lvl<5)G.Moves.levelUp(m);}G.HoennMarket.addCoupon();}break;
  }
  return res;
 }
 const handlers=Object.fromEntries(SI_KINDS.map(id=>[id,c=>dispatch(c,id)]));
 L.registerZ(handlers,Object.fromEntries(SI_KINDS.map(id=>[id,4])));
})();
