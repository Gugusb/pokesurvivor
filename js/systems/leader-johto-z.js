/* Johto Z dispatch: executes captain Innate Z (2.2s-5.3s) while preserving Johto signature utilities and Lv.5 advances. */
(()=>{
 const L=G.LeaderAbilities,J=G.LeaderJohto,Z=L._z;
 const {actors,enemies,state,stun,clearShots,direct,blast,synthetic,shield}=Z;
 const power=(p,k=1)=>{const m=p.activeMove?.()||p.moves[0];return Math.max(1,(m?.dmg||20)*(m?p.attackFor(m):p.atk)*k);};
 const armor=(e,n,seconds=4)=>{e.leaderArmor=n;e.leaderArmorUntil=J.now()+seconds;};
 const emit=(p,kind,m={},angle=p.aim)=>synthetic(p,kind,{phaseWalls:true,johtoZ:true,damageClass:'special',radius:Z.screenRadius()*2,width:75,speed:650,life:2,count:1,...m},angle);
 const JO_KINDS=['johto152','johto155','johto158','johto161','johto163','johto165','johto167','johto170','johto173','johto174','johto175','johto177','johto179','johto183','johto185','johto187','johto190','johto191','johto193','johto194','johto198','johto200','johto201','johto202','johto203','johto204','johto206','johto207','johto209','johto211','johto213','johto214','johto215','johto216','johto218','johto220','johto222','johto223','johto225','johto226','johto227','johto228','johto231','johto234','johto235','johto236','johto241','johto440','johto243','johto244','johto245','johto246','johto249','johto250','johto251'];
 function dispatch(c,id){
  const d=L.definition(c.dex),jf=J.f(),prof=L.profile();
  const ink=id==='johto223'&&jf.inkAmmo?['fire','ice','grass','electric'][Math.floor(Math.random()*4)]:null;
  const res=L._innateZ(c,d,prof,ink?{type:ink,powerScale:1.33}:{});
  switch(id){
   case 'johto152': J.cleanse();for(const p of actors())shield(p,p.maxHp*.25,5);break;
   case 'johto161': state().batonReady=true;break;
   case 'johto165': if(jf.cometShield&&enemies().some(e=>e.boss&&Math.hypot(e.x-c.x,e.y-c.y)<=220))for(const ally of actors())shield(ally,ally.maxHp*jf.cometShield,5);break;
   case 'johto170': if(jf.glowChains)for(let i=0;i<3;i++)emit(c,'chain',{type:'electric',dmg:power(c,.5)/Math.max(1,c.spa),count:6,radius:Z.screenRadius()},c.aim+(i-1)*.4);break;
   case 'johto173': clearShots();if(jf.wishHeal)J.healAll(jf.wishHeal,true);break;
   case 'johto177': if(jf.futureStun)for(const e of enemies())if(!e.boss)stun(e,2);break;
   case 'johto179': for(let i=0;i<(jf.beaconBalls||0);i++)emit(c,'projectile',{type:'electric',homing:6,size:12,count:1,dmg:power(c,.5)/Math.max(1,c.spa)},c.aim+i*Math.PI*2/3);break;
   case 'johto183': if(jf.dragonSlayer)for(const e of enemies())if(e.types.some(t=>['dark','dragon','fighting'].includes(t)))res.hitCap(e,res.bz*.2,res.bz*1.2);break;
   case 'johto187': if(jf.cottonLeech)for(const p of actors())Z.heal(p,p.maxHp*Math.min(.09,jf.cottonLeech*.2));break;
   case 'johto193': if(jf.sonicTrue)for(const e of enemies())if(e.classStunT>0)res.hitCap(e,res.bz*.2,res.bz*1.2);break;
   case 'johto201': if(jf.runeArmor){for(const e of enemies().filter(e=>e.boss))armor(e,jf.runeArmor);for(const p of actors())J.q(p).runeHasteUntil=J.now()+4;}break;
   case 'johto202':{const received=actors().reduce((n,p)=>n+J.q(p).received,0),mult=jf.counterPower||2;for(const p of actors())J.q(p).received=0;if(received>0)blast(c,c.x,c.y,Z.screenRadius(),received*mult,'psychic',{johtoZ:true,stun:2});if(jf.counterGuard)c.invuln=Math.max(c.invuln,jf.counterGuard);break;}
   case 'johto206': if(jf.drillReturn)emit(c,'dash',{type:'ground',damageClass:'physical',dmg:power(c,1)/Math.max(1,c.atk),radius:Z.screenRadius()*1.5,width:90,johtoSmash:true},c.aim+Math.PI);break;
   case 'johto220': if(jf.mammothArmor)for(const e of enemies().filter(e=>e.boss))armor(e,.6);break;
   case 'johto225': G.Expedition.run.traitFreeRefresh=(G.Expedition.run.traitFreeRefresh||0)+2;break;
   case 'johto226': if(jf.remoraid)for(let i=0;i<4;i++)Z.schedule(i*.2,()=>{for(const side of [-1,1])emit(c,'projectile',{type:'water',count:3,pierce:1,dmg:power(c,.25)/Math.max(1,c.spa),spread:.1},c.aim+side*Math.PI/2);});break;
   case 'johto234': if(jf.barrierGuard)for(const p of actors())J.q(p).barrierUntil=J.now()+4;break;
   case 'johto235': clearShots();J.healAll(.15);break;
   case 'johto241': J.cleanse();J.healAll(.3,true);break;
   case 'johto243': if(jf.thunderBoss)for(const e of enemies().filter(e=>e.boss)){armor(e,.4);res.hitCap(e,res.bz*.25,res.bz*1.2);}break;
   case 'johto245': for(const p of actors())shield(p,p.maxHp*.25,5);break;
   case 'johto246': if(jf.quakeBoss)for(const e of enemies().filter(e=>e.boss)){e.shield=0;res.hitCap(e,res.bz*.25,res.bz*1.2);}break;
   case 'johto251': clearShots();for(const p of actors()){J.burst(p,Math.max(0,(J.q(p).highHp||p.hp)-p.hp));for(const m of p.moves)m.t=0;}break;
  }
 }
 const handlers=Object.fromEntries(JO_KINDS.map(id=>[id,c=>dispatch(c,id)]));
 L.registerZ(handlers,Object.fromEntries(JO_KINDS.map(id=>[id,3])));
})();
