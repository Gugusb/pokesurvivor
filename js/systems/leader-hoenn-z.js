/* Hoenn Z dispatch: executes captain Innate Z (2.2s-5.3s) while preserving Hoenn signature utilities and Lv.5 advances. */
(()=>{
 const H=G.LeaderHoenn,L=G.LeaderAbilities,Z=L._z,{actors,enemies,shield,clearShots,direct,field,schedule,synthetic,budget}=Z;
 const f=()=>H.f(),s=()=>H.s(),power=(p,k=1)=>{const m=p.activeMove?.()||p.moves[0];return Math.max(1,(m?.dmg||20)*(m?p.attackFor(m):p.atk)*k);};
 const emit=(p,kind,m={},angle=p.aim)=>synthetic(p,kind,{type:p.mon.types[0],damageClass:'physical',dmg:power(p)/Math.max(.1,p.atk),radius:Z.screenRadius()*2,width:90,count:1,speed:650,life:2,phaseWalls:true,leaderTrue:true,hoennZ:true,...m},angle);
 const HO_KINDS=['hoenn252','hoenn255','hoenn258','hoenn261','hoenn263','hoenn265','hoenn270','hoenn273','hoenn276','hoenn278','hoenn280','hoenn283','hoenn285','hoenn287','hoenn290','hoenn293','hoenn296','hoenn299','hoenn300','hoenn302','hoenn303','hoenn304','hoenn307','hoenn309','hoenn311','hoenn313','hoenn314','hoenn315','hoenn316','hoenn318','hoenn320','hoenn322','hoenn324','hoenn325','hoenn327','hoenn328','hoenn331','hoenn333','hoenn335','hoenn336','hoenn337','hoenn338','hoenn339','hoenn341','hoenn343','hoenn345','hoenn347','hoenn349','hoenn351','hoenn352','hoenn353','hoenn355','hoenn357','hoenn358','hoenn359','hoenn361','hoenn363','hoenn366','hoenn369','hoenn370','hoenn371','hoenn374','hoenn377','hoenn378','hoenn379','hoenn380','hoenn381','hoenn382','hoenn383','hoenn384','hoenn385','hoenn386'];
 function dispatch(c,id){
  const d=L.definition(c.dex),hf=f(),res=L._innateZ(c,d,L.profile());
  switch(id){
   case 'hoenn255': if(hf.fourKicks)for(let i=0;i<4;i++)schedule(.2*(i+1),()=>emit(c,'melee',{type:'fire',radius:180,arc:Math.PI*2,dmg:power(c,.4)/Math.max(.1,c.atk)}));break;
   case 'hoenn263': c.hp=Math.max(1,c.hp*.8);break;
   case 'hoenn270': G.Weather.force('rain',12);break;
   case 'hoenn280': for(const p of actors())G.MovePP.add(p,p.moves,2);break;
   case 'hoenn287': s().slackPower=true;break;
   case 'hoenn293': if(hf.boomburstArmor)for(const e of enemies().filter(e=>e.boss)){e.hoennSoft=hf.boomburstArmor;e.hoennSoftUntil=H.now()+4;e.leaderSilenceUntil=H.now()+3;}break;
   case 'hoenn300': s().paydayCrit=true;break;
   case 'hoenn314': H.cleanse();break;
   case 'hoenn316': if(hf.acidPoison)for(const e of enemies().filter(e=>e.poison>0))res.hitCap(e,res.bz*.2,res.bz*1.1);break;
   case 'hoenn324': field(c,'whiteSmoke',c.x,c.y,220,4,power(c,.1),'fire',{hoennZ:true,burn:1,slow:.5});break;
   case 'hoenn333': H.teamHeal(.3,true);break;
   case 'hoenn337': H.teamHeal(.2);break;
   case 'hoenn341': s().zRefunded=false;break;
   case 'hoenn345': for(let i=0;i<3;i++)schedule(i,()=>{let got=0;for(const e of enemies())got+=direct(c,e,Math.min(60,e.boss||e.elite?budget(c)*.08:60),'grass',{hoennZ:true});for(const p of actors())shield(p,got/Math.max(1,actors().length));});break;
   case 'hoenn349': H.cleanse();H.teamHeal(.5);s().beautyDone=true;break;
   case 'hoenn351': s().weatherData=true;break;
   case 'hoenn352':{let total=0;for(const e of G.EnemyMgr.queryCircle(c.x,c.y,300)){total+=e.shield||0;e.shield=0;}s().stolenShield=Math.min(2,total*.2);break;}
   case 'hoenn353': s().curseTargets=enemies().filter(e=>e.elite||e.boss).map(e=>e.id);for(const e of enemies().filter(e=>s().curseTargets.includes(e.id)))e.applySlow(.5,5);break;
   case 'hoenn377': for(let i=0;i<6;i++){const e=enemies()[i%Math.max(1,enemies().length)],x=e?.x??c.x+(i-3)*80,y=e?.y??c.y+120;H.addRock?.(x,y,5);}break;
   case 'hoenn380': H.cleanse();break;
   case 'hoenn384': s().deltaWeakUntil=H.now()+3;break;
   case 'hoenn385': s().luckyStars=true;break;
  }
 }
 const handlers=Object.fromEntries(HO_KINDS.map(id=>[id,c=>dispatch(c,id)]));
 L.registerZ(handlers,Object.fromEntries(HO_KINDS.map(id=>[id,4])));
})();
