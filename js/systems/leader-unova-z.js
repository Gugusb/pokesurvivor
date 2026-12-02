/* Unova Z dispatch: executes captain Innate Z (2.2s-5.3s) while preserving Unova signature tokens, utilities, and Lv.5 advances. */
(()=>{
 const U=G.LeaderUnova,L=G.LeaderAbilities,Z=L._z,{actors,enemies,captain,shield,clearShots,budget,field}=Z;
 const R=()=>G.Expedition.run;
 const byRoot=()=>new Map((G.LeaderAbilitiesConfig?.families||[]).filter(d=>d.generation===5).map(d=>[d.root,d]));
 const rootIs=id=>U.root()===id;
 function attack(p,spec){const m=p.activeMove?.()||p.moves[0],basis=spec.basis==='spa'?p.attackFor({damageClass:'special'}):spec.basis==='max'?Math.max(p.attackFor({damageClass:'physical'}),p.attackFor({damageClass:'special'})):p.attackFor(m);return Math.max(1,(m?.dmg||20)*basis);}
 function execute(p,d){
  const spec=d.active,u=U.s(),a=U.f();
  u.zToken=(u.zToken||0)+1;u.zHits=[];u.refunded=false;u.kowtowShield=false;u.zWindowIncoming=spec.windowIncoming||0;
  if(rootIs(494))u.postDefUntil=U.now()+2;
  if(spec.postSpa){u.postSpa=spec.postSpa;u.postSpaUntil=U.now()+3;}
  if(spec.postSpeed){u.postSpeed=spec.postSpeed;u.postSpeedUntil=U.now()+2;}
  if(spec.shellSmash)u.shellUntil=U.now()+(spec.window||6);
  if(spec.dance){u.danceUntil=U.now()+7;u.danceMax=U.now()+15;}
  if(a.coil)u.coilUntil=U.now()+6;
  if(a.braveTailwind){u.tailwindUntil=U.now()+6;u.tailwindSpeed=.3;u.tailwindHaste=.25;}
  if(a.aquaDash)u.aquaUntil=U.now()+5;
  if(a.otherFightCD)for(const ally of actors())for(const m of ally.moves)if(m.type==='fighting')m.t=Math.max(0,m.t-a.otherFightCD);
  if(a.dragonDance){u.dragonDance=Math.min(3,(u.dragonDance||0)+1);u.dragonDanceUntil=U.now()+6;}
  if(spec.toggleMeloetta)R().unovaConfig.meloetta=R().unovaConfig.meloetta==='dance'?'song':'dance';
  if(spec.haste){u.gearUntil=U.now()+(spec.duration||5);u.tailwindUntil=U.now()+(spec.duration||5);u.tailwindSpeed=spec.teamSpeed||0;u.tailwindHaste=0;}
  if(spec.teamSpeed&&!spec.haste){u.tailwindUntil=U.now()+(spec.duration||4);u.tailwindSpeed=spec.teamSpeed;u.tailwindHaste=0;}
  if(spec.gold)u.zGold=Math.min(2,(u.zGold||0)+1);
  if(spec.silver)u.silver=(u.silver||0)+3;
  if(spec.clearShots)clearShots();
  if(spec.heal)U.teamHeal(spec.heal);
  if(spec.healMissing)U.teamHeal(spec.healMissing,true);
  if(spec.fullHeal)U.teamHeal(1);
  if(spec.healDying)for(const ally of actors())if(!ally.dead&&ally.hp<=ally.maxHp*.3)U.burst(ally,ally.maxHp);
  if(a.ironWillShield)for(const ally of actors())shield(ally,ally.maxHp*Math.min(.4,.2*p.defenseFor({kind:'contact'})/Math.max(.1,p.baseDefense)),5);
  if(a.kickFrenzy)u.kickUntil=U.now()+4;
  if(a.leafDodge)for(const ally of actors())U.q(ally).leafDodgeUntil=U.now()+5;
  if(a.thunderWeb)for(const e of enemies())e.unovaWebUntil=U.now()+4;
  if(a.mindWipe)for(const e of enemies()){if(e.boss||e.elite)e.leaderSilenceUntil=U.now()+3*(e.boss?.5:1);else Z.stun(e,2.5);}
  if(a.antPhysicalVulnerable)for(const e of enemies())if(e.elite||e.boss){e.unovaPhysicalVulnerable=.35;e.unovaPhysicalUntil=U.now()+5;}
  if(a.fireResonance&&actors().some(ally=>ally.moves.some(m=>m.type==='fire')))for(const e of enemies()){e.unovaConduct=.5;e.unovaConductUntil=U.now()+5;}

  const res=L._innateZ(p,d,L.profile(),{noBuffHeal:!!spec.healDying});
  if(spec.kinetic){
   const kin=Math.min(u.kinetic||0,budget(p)*.3);u.kinetic=0;
   if(kin>0)for(const e of enemies())res.hitCap(e,kin,res.bz);
  }
  if(spec.stealShield)for(const e of enemies())if(e.shield>0){const st=e.shield;e.shield=0;for(const ally of actors())shield(ally,st/Math.max(1,actors().length));}
  if(spec.recoilMax&&!a.recoilImmune)p.hp=Math.max(1,p.hp-p.maxHp*spec.recoilMax);
  if((spec.duration&&spec.fieldDps)||spec.fieldFlat)field(p,'unovaAftermath',p.x,p.y,spec.radius||180,spec.duration||4,spec.fieldFlat?spec.fieldFlat*.5:attack(p,spec)*(spec.fieldDps||.1)*.5,res.type,{sinnohZ:true,unovaZ:true,slow:spec.slow||0});
  if(a.gravityField){const tg=enemies().sort((a,b)=>b.hp-a.hp)[0];field(p,'unovaGravity',tg?.x??p.x,tg?.y??p.y,220,4,0,'ground',{slow:.5});}
  if(a.rockField)field(p,'unovaRocks',p.x,p.y,300,4,attack(p,spec)*.175,'rock',{sinnohZ:true,unovaZ:true,slow:.4});
  if(a.rockTrap)for(let i=0;i<5;i++){const ang=i*Math.PI*2/5;field(p,'unovaSpike',p.x+Math.cos(ang)*90,p.y+Math.sin(ang)*90,45,3,attack(p,spec)*.05,'rock',{sinnohZ:true,unovaZ:true,slow:.2});}
 }
 let installed=false;
 function install(){
  if(installed)return;
  const handlers={},timing={};
  for(const d of byRoot().values()){
   handlers[d.active.kind]=p=>execute(p,d);
   timing[d.active.kind]=4;
  }
  if(Object.keys(handlers).length!==76)throw Error('Expected 76 explicit Unova Z configurations');
  L.registerZ(handlers,timing);installed=true;
 }
 G.LeaderUnovaZ={install};
 if(G.LeaderAbilitiesConfig)install();else G.LeaderAbilitiesReady=G.LeaderAbilitiesReady.then(config=>{install();return config;});
})();
