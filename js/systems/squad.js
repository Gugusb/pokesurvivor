/* Run-only companions. Expedition traits replace legacy primary-type support. */
G.Squad = (() => {
  let captain=null,roster=[],trail=[],formation=[],level=1,nextId=1,bonus={},still=0,leaderPos=null,gathering=false,refreshT=0,aliveMask=-1,deployedCache=[],actorsCache=[];
  const mergeNeed=()=>Math.max(2,G.EconomyConfig?.compatibility?.mergeCopies||3);
  const reserveLimit=()=>{const s=G.Expedition?.run;if(G.ExpeditionSupplies?.reserveLimit)return G.ExpeditionSupplies.reserveLimit(s);const save=G.DB?.save,cards=G.ExpeditionCards?.RESERVES||[];const unlocked=save&&G.CardPacks?cards.reduce((n,d)=>n+(G.CardPacks.normalize(save).taken[d.id]?1:0),0):0;return 4+Math.max(0,Math.min(4,unlocked));};
  const starSnapshot=p=>({dex:p.dex,spriteDex:p.spriteDex,shiny:!!p.shiny,rank:p.isSquadMember?p.rank:p.trainerRank||1,name:p.mon.name});
  const showRankUp=(before,p)=>G.SquadUI?.rankUp?.(before,starSnapshot(p));
  const support={
    fire:['atk',.03,'Apoyo ardiente'],fighting:['atk',.03,'Espíritu de lucha'],dark:['atk',.03,'Emboscada'],dragon:['atk',.03,'Fuerza dracónica'],
    water:['regen',.001,'Marea vital'],grass:['regen',.001,'Brote vital'],fairy:['regen',.001,'Bendición'],
    normal:['hp',.04,'Compañerismo'],rock:['hp',.04,'Firmeza'],steel:['hp',.04,'Bastión'],ground:['hp',.04,'Arraigo'],
    bug:['stamina',.05,'Reserva natural'],poison:['stamina',.05,'Metabolismo'],psychic:['stamina',.05,'Concentración'],ghost:['stamina',.05,'Vigor espectral'],
    electric:['agility',.05,'Impulso eléctrico'],ice:['agility',.05,'Mente fría'],flying:['agility',.05,'Viento favorable']
  };
  function syncActorCaches(){
    deployedCache=formation.filter(p=>p&&roster.includes(p));
    actorsCache=captain?[captain,...deployedCache]:[];
  }
  const deployed=()=>deployedCache;
  const reserves=()=>roster.filter(p=>!deployedCache.includes(p));
  const mysteryEggs=()=>G.Expedition?.run?.mysteryEggs||[];
  const reserveUsed=()=>reserves().length+mysteryEggs().length;
  function releaseMysteryEgg(eggId){
    const r=G.Expedition?.run;if(!r?.mysteryEggs?.length)return 0;
    const i=r.mysteryEggs.findIndex(e=>e.id===eggId);if(i<0)return 0;
    r.mysteryEggs.splice(i,1);
    r.gold+=5;
    refresh();
    return 5;
  }
  // Formation excludes the captain. Vacant and KO slots keep their indices.
  function slotReduction(p){
    const index=captain&&p?.isSquadMember?formation.indexOf(p):-1;
    return index<0?0:Math.min(60,25+5*index)/100;
  }
  const actors=()=>actorsCache;
  const capacity=()=>G.Expedition?.run?.trainerLevel?G.Economy.capacity(G.Expedition.run):G.ExpeditionRules.capacity(level);
  function buffTargets(p){const team=actors(),i=team.indexOf(p);return i<0?[p]:team.slice(Math.max(0,i-1),i+2).filter(q=>!q.dead);}
  function growth(p,key){return captain&&actors().includes(p)?bonus[key]||0:0;}
  function refresh(){
    syncActorCaches();
    G.SquadBonds?.refresh();G.SpecialBonds?.refresh?.();
    bonus={};for(const p of (G.SquadTraits?[]:deployed())){const [key,value]=support[p.mon.types[0]]||support.normal;bonus[key]=(bonus[key]||0)+value*p.rank;}
    for(const p of [captain,...roster].filter(Boolean)){
      G.ExpeditionQuality?.sync(p);
      p.syncMaxHp?.(true);
    }
    for(const p of roster){G.SquadTraits?.assign(p);G.SquadTraits?.sync(p);}G.TrainerTalents?.sync();G.ExpeditionGrowth?.sync();for(const p of [captain,...roster].filter(Boolean)){G.LeaderAbilities?.sync(p);p.syncMaxHp?.(true);}
  }
  class Member extends G.Player{
    constructor(dex,rank=1,moveId=null){
      dex=G.ExpeditionRules.formForRank(dex,rank);
      const perks=G.Upgrades.perks(G.DB.upgradesOf(dex)),iv=G.MonProgression.normalizeIV(G.DB.save?.owned?.[dex]?.iv);super(G.DEX_BY[dex],perks,false,dex,iv);
      this.isSquadMember=true;this.squadId=nextId++;this.rank=rank;this.ability=null;this.activeItem=null;
      this.poolCopies=mergeNeed()**(rank-1);
      this.megaState=null;this.zState=null;this.x=captain?.x||0;this.y=captain?.y||0;this.permanentGrowth={...(perks.statGrowth||{})};
      const ids=G.Moves.poolFor(this.mon),fixed=G.FIXED_SKILLS?.[dex];this.addMove(moveId&&(moveId===fixed||ids.includes(moveId))?moveId:(fixed||G.Moves.startFor(this.mon)));
      const legal=G.LeaderAbilities?.legalFixed(this.mon,this.moves[0].id);if(legal&&legal!==this.moves[0].id){this.moves=[];this.slots=[];this.addMove(legal);}this.moveId=this.moves[0].id;G.SquadTraits?.assign(this);rankMove(this);G.ExpeditionQuality?.sync(this);this.invuln=1;
    }
    get atk(){return super.atk*(G.ExpeditionQuality?.factors(this).ad||1)+(G.SquadTraits?.shared?.(this,'atk')||0);}
    get spa(){return super.spa*(G.ExpeditionQuality?.factors(this).ad||1)+(G.SquadTraits?.shared?.(this,'spa')||0);}
    isPrimaryMove(){return false;}
    staminaFor(m){return super.staminaFor(m)*(G.SquadBonds?.stamina(this,m)||1);}
    ppIntervalFor(m){return G.MonProgression.ppInterval(this.staminaFor(m));}
    update(dt){
      this.anim.update(dt);if(this.dead)return;
      G.UniqueItems?.tick?.(this,dt);
      this.level=captain.level;this.invuln=Math.max(0,this.invuln-dt);this.kbImmune=Math.max(0,(this.kbImmune||0)-dt);this.dashGuardT=Math.max(0,this.dashGuardT-dt);this.flash=Math.max(0,this.flash-dt);this.attackFace=Math.max(0,this.attackFace-dt);
      this.slowT=Math.max(0,this.slowT-dt);this.attackDebuffT=Math.max(0,this.attackDebuffT-dt);if(!this.attackDebuffT)this.attackDebuff=0;
      for(const b of Object.values(this.buffs))if(b.n>0){b.t-=dt;if(b.t<=0)b.n=0;}
      this.regenerate(dt);if(!G.SquadAssault?.controls(this))this.target=G.Projectiles.nearest(G.EnemyMgr.all(),this.x,this.y,520);
      if(this.target)this.aim=Math.atan2(this.target.y-this.y,this.target.x-this.x);
      const face=this.attackFace>0||!this.walking?this.aim:this.moveAngle;
      this.anim.dir=G.Sprites.dirFromAngle(face);this.anim.loop(this.walking?'Walk':'Idle',this.walking?Math.max(.6,Math.min(1.8,(this.followSpeed||110)/110)):1);
    }
    gainXp(){} // Only the captain receives experience and upgrade choices.
    draw(ctx){
      if(this.dead&&G.Camera&&!G.Camera.sees(this.x,this.y,70))return;
      if(this.transcendent&&!this.dead){
        const now=performance.now()/1000,hue=(now*140)%360,rad=Math.max(18,(this.r||14)+8);
        ctx.save();
        ctx.strokeStyle=`hsla(${hue},95%,68%,0.72)`;ctx.lineWidth=2.5;
        ctx.beginPath();ctx.ellipse(this.x,this.y+2,rad,rad*0.58,0,0,Math.PI*2);ctx.stroke();
        ctx.strokeStyle=`hsla(${(hue+140)%360},95%,74%,0.48)`;ctx.lineWidth=1.5;
        ctx.beginPath();ctx.ellipse(this.x,this.y+2,rad+4,rad*0.7,0,0,Math.PI*2);ctx.stroke();
        for(let i=0;i<4;i++){
          const a=now*2.6+i*(Math.PI/2);
          ctx.fillStyle=`hsl(${(hue+i*90)%360},98%,76%)`;
          ctx.beginPath();ctx.arc(this.x+Math.cos(a)*(rad+2),this.y-this.bodyH*0.4+Math.sin(a)*rad*0.5,2.4,0,Math.PI*2);ctx.fill();
        }
        ctx.restore();
      }
      ctx.save();if(this.dead)ctx.globalAlpha=.55;super.draw(ctx);ctx.restore();
      if((G.Expedition?.allyTeleportProgress?.()||0)>0)return;
      const w=28,x=this.x-w/2,y=this.y-this.bodyH-12;
      ctx.strokeStyle=G.ExpeditionQuality?.color(this)||'#7addff';ctx.lineWidth=1.5;ctx.strokeRect(x-1,y-1,w+2,5);ctx.fillStyle='#10213c';ctx.fillRect(x,y,w,3);ctx.fillStyle=this.dead?'#8792a4':'#7addff';ctx.fillRect(x,y,w*Math.max(0,this.hp/this.maxHp),3);
      let ppCur=0,ppMax=0,ppRefill=false;
      if(G.MovePP&&this.moves?.length){
        for(const m of this.moves){
          const s=G.MovePP.state(this,m),noPP=!!G.TrainerTalents?.noPP?.(this,m);
          ppMax+=s.max||1;
          ppCur+=noPP?(s.max||1):Math.max(0,Math.min(s.max||1,s.current||0));
          if(!noPP&&G.MovePP.isRefilling?.(this,m))ppRefill=true;
        }
      }
      const ppY=y-6,ppFrac=ppMax>0?Math.max(0,Math.min(1,ppCur/ppMax)):1;
      ctx.strokeStyle=this.dead?'#475569':ppRefill?'#ff8a7b':'#3b537a';ctx.lineWidth=1;ctx.strokeRect(x-.5,ppY-.5,w+1,4);
      ctx.fillStyle='#0d1629';ctx.fillRect(x,ppY,w,3);
      ctx.fillStyle=this.dead?'#64748b':ppRefill?'#ff8a7b':'#ffd23f';ctx.fillRect(x,ppY,w*ppFrac,3);
      ctx.font='bold 9px monospace';ctx.textAlign='center';ctx.fillStyle=this.dead?'#9ca3af':'#bfeeff';ctx.fillText('★'.repeat(this.rank),this.x,ppY-3);
    }
  }
  function previewMember(dex,rank=1,moveId=null){
    const savedId=nextId;
    const p=new Member(dex,rank,moveId);
    nextId=savedId;
    p.level=G.Expedition?.run?.captain?.level||1;
    p.syncMaxHp?.(true);p.hp=p.maxHp;
    return p;
  }
  function resetFollow(){still=0;gathering=false;refreshT=0;aliveMask=-1;leaderPos=captain?{x:captain.x,y:captain.y}:null;for(const p of roster)p.idleTarget=null;}
  function begin(p){G.TypeBonds?.reset();captain=p;roster=[];trail=[{x:p.x,y:p.y}];level=1;formation=Array(G.ExpeditionRules.capacity(level)-1).fill(null);bonus={};nextId=1;p.squadCaptain=true;resetFollow();G.SquadBonds?.reset();G.SpecialBonds?.reset?.();G.ExpeditionGrowth?.reset();G.ExpeditionDamage?.reset();G.SquadTraits?.reset();G.ExpeditionGrowth?.sync();refresh();}
  function reset(){G.SquadUI?.clearRankUps?.();G.TypeBonds?.reset();captain=null;roster=[];trail=[];formation=[];bonus={};syncActorCaches();resetFollow();G.SquadBonds?.reset();G.SpecialBonds?.reset?.();G.SquadTraits?.reset();G.SquadSupport?.reset();}
  function rankMove(p){
    G.Projectiles.clearOrbs(p);
    const m=p.moves[0],target=[0,1,3,5][p.rank];
    while(m.lvl<Math.min(target,m.def.maxLvl))G.Moves.levelUp(m);
    G.MovePP?.restore(p,[m]);
  }
  function evolve(p){
    const choices=G.ExpeditionRules.next(p.dex);if(!choices.length)return;
    if(!p.isSquadMember&&G.Mega?.active(p))G.Mega.finish(p,true);
    const oldDex=p.dex,dex=G.U.pick(choices),mon=G.DEX_BY[dex],fraction=p.hp/p.maxHp,iv=G.MonProgression.normalizeIV(G.DB.save?.owned?.[dex]?.iv),s=G.MonProgression.stats(dex,iv);
    p.mon=mon;p.dex=p.spriteDex=p.ivDex=dex;p.baseHp=s.hp;p.baseAtk=s.atk;p.baseSpa=s.spa;p.baseDefense=s.defense;p.baseSpDef=s.spdef;p.baseSpd=s.spd;p.baseAgility=s.agility;p.baseStamina=s.stamina;
    G.Moves.syncInnateForm?.(p,oldDex,dex);
    p.leaderHpFactor=1;p.sinnohHpFactor=1;p.unovaHpFactor=1;p.hoennPaidHp=0;p.squadHpBonus=0;p.talentHpBonus=0;p.traitHpFactor=1;p.qualityHpFactor=p.isSquadMember?(G.ExpeditionQuality?.factors(p).hp||1):1;p._syncedMaxHp=p.maxHp;p.syncMaxHp?.(true);if(p.dead)p.hp=0;p.anim=new G.Sprites.Animator(dex);p.r=G.Sprites.bodyRadius(dex);p.bodyH=G.Sprites.bodyHeight(dex);
    if(!p.isSquadMember){p.monStage=dex;p.evolutionPath=G.MonProgression.pathFor(dex);p.ability=G.LeaderAbilities?.active()?null:G.Abilities.equipped(G.DB.save,dex)||null;G.Mega?.init(p,G.DB.save);}
    G.Sprites.preload([dex]);
  }
  function consolidate(){
    const need=mergeNeed(),maxRank=G.EconomyConfig?.compatibility?.maxRank||3;
    let merged=true;
    while(merged){
      merged=false;
      const groups=new Map();
      for(const m of roster){
        if(m.rank>=maxRank)continue;
        const k=G.MonProgression.rootFor(m.dex)+':'+m.rank;
        let list=groups.get(k);if(!list){list=[];groups.set(k,list);}
        list.push(m);
      }
      for(const list of groups.values()){
        if(list.length<need)continue;
        const picked=list.slice(0,need);
        picked.sort((x,y)=>{const fx=formation.indexOf(x),fy=formation.indexOf(y);if((fx>=0)!==(fy>=0))return fx>=0?-1:1;if(fx>=0&&fy>=0)return fx-fy;return roster.indexOf(x)-roster.indexOf(y);});
        const a=picked[0],mats=picked.slice(1),before=starSnapshot(a);
        for(const b of mats){const bi=formation.indexOf(b);if(bi>=0)formation[bi]=null;G.Projectiles.clearOrbs(b);const ri=roster.indexOf(b);if(ri>=0)roster.splice(ri,1);}
        a.poolCopies=picked.reduce((sum,m)=>sum+(m.poolCopies??need**(m.rank-1)),0);
        if(picked.some(m=>m.transcendent))a.transcendent=true;
        a.rank++;a.dead=picked.every(m=>m.dead);a.hp=a.dead?0:Math.max(1,...picked.map(m=>m.hp));
        evolve(a);rankMove(a);if(a.rank>=maxRank)G.Research?.recordSquadStar3?.(a.dex);refresh();for(const b of mats)G.SquadTraits?.merge(a,b);showRankUp(before,a);merged=true;break;
      }
    }
    refresh();
  }
  function recruit(dex,moveId=null,rank=1,options={}){
    dex=G.ExpeditionRules.formForRank(dex,rank);if(!canRecruit(dex,rank))return null;
    const p=new Member(dex,rank,moveId);if(options.poolCopies!=null)p.poolCopies=options.poolCopies;if(options.transcendent)p.transcendent=true;p.level=captain.level;roster.push(p);G.ExpeditionGrowth?.sync(p);const slot=formation.indexOf(null);if(slot>=0)formation[slot]=p;consolidate();G.Sprites.preload([dex]);G.SquadTraits?.recruited?.(p);return p;
  }
  function canRecruit(dex,rank=1){dex=G.ExpeditionRules.formForRank(dex,rank);const need=mergeNeed(),maxRank=G.EconomyConfig?.compatibility?.maxRank||3,root=G.MonProgression.rootFor(dex),canMerge=rank<maxRank&&roster.filter(p=>G.MonProgression.rootFor(p.dex)===root&&p.rank===rank).length>=need-1;return !!captain&&(!G.LeaderAbilities?.active()||!!G.LeaderAbilities.legalFixed(G.DEX_BY[dex],G.FIXED_SKILLS?.[dex]||G.Moves.startFor(G.DEX_BY[dex])))&&Number.isInteger(rank)&&rank>=1&&rank<=maxRank&&!!G.DEX_BY[dex]&&!!G.SPRITE_META[dex]&&(formation.includes(null)||reserveUsed()<reserveLimit()||canMerge);}
  function remove(p,sell){const i=roster.indexOf(p);if(i<0)return false;const r=G.Expedition?.run;if(r?.unitPool){if(sell)r.gold+=r.unitPool.sellValue(p);r.unitPool.returnCopies(p.dex,p.poolCopies??r.unitPool.copies(p.rank));}if(sell)G.SquadTraits?.release(p);const slot=formation.indexOf(p);if(slot>=0)formation[slot]=null;for(const shot of [...G.Projectiles.all()])if(shot.owner===p)G.Projectiles.remove(shot);G.Combat?.clearFields(p);roster.splice(i,1);refresh();return true;}
  const release=p=>remove(p,true);
  const consume=p=>remove(p,false);
  function promote(p,material){const maxRank=G.EconomyConfig.compatibility.maxRank;if(!roster.includes(p)||p.rank>=maxRank)return false;const before=starSnapshot(p);p.rank++;evolve(p);rankMove(p);if(p.rank>=maxRank)G.Research?.recordSquadStar3?.(p.dex);refresh();G.SquadTraits?.merge(p,material);showRankUp(before,p);consolidate();return true;}
  function reorder(index,dir){const j=index+dir;if(j<0||j>=roster.length)return false;[roster[index],roster[j]]=[roster[j],roster[index]];formation=Array.from({length:capacity()-1},(_,i)=>roster[i]||null);refresh();return true;}
  function syncTrainer(){
    const r=G.Expedition?.run;if(r?.trainerLevel)level=Math.min(r.trainerLevel,G.Economy?.maxLevel?.(r)||r.trainerLevel);
    while(formation.length<capacity()-1)formation.push(reserves()[0]||null);
    if(r?.trainerLevel&&captain){const target=G.EconomyConfig.captainEvolutionLevels.filter(l=>level>=l).length;captain.trainerRank||=1;while(captain.trainerRank<target){const before=starSnapshot(captain);captain.trainerRank++;evolve(captain);G.SquadTraits?.rankUp(captain);showRankUp(before,captain);}}
    refresh();
  }
  function upgrade(){const r=G.Expedition?.run;if(r?.trainerLevel){if(!G.Economy.buyXp(r))return false;syncTrainer();return true;}if(level>=G.ExpeditionRules.MAX_SHOP)return false;level++;formation.push(reserves()[0]||null);refresh();return true;}
  function place(p,slot){
    if(!roster.includes(p)||!Number.isInteger(slot)||slot<0||slot>=formation.length)return false;
    const old=formation.indexOf(p),other=formation[slot];if(old===slot)return false;
    if(old>=0)formation[old]=other;formation[slot]=p;refresh();return true;
  }
  function bench(p){const i=formation.indexOf(p);if(i<0||reserveUsed()>=reserveLimit())return false;formation[i]=null;refresh();return true;}
  function swap(p,q){
    if(!roster.includes(p)||!roster.includes(q)||p===q)return false;
    const qi=formation.indexOf(q),pi=formation.indexOf(p);if(qi>=0)return place(p,qi);if(pi>=0)return place(q,pi);
    const a=roster.indexOf(p),b=roster.indexOf(q);[roster[a],roster[b]]=[roster[b],roster[a]];return true;
  }
  function tick(dt){
    if(!captain)return;
    let mask=captain.dead?0:1;for(let i=0;i<roster.length;i++)if(!roster[i].dead)mask|=1<<(i+1);
    refreshT-=dt;if(refreshT<=0||mask!==aliveMask){refreshT=.15;aliveMask=mask;refresh();}
    G.LeaderAbilities?.tick(dt);G.SquadSupport?.tick(dt);G.SquadTraits?.tick(dt);const delta=leaderPos?Math.hypot(captain.x-leaderPos.x,captain.y-leaderPos.y):0,moving=delta>.01;
    leaderPos={x:captain.x,y:captain.y};still=moving?0:still+dt;
    if(moving&&gathering){trail=[{...leaderPos}];gathering=false;for(const p of roster)p.idleTarget=null;}
    if(still>(G.TrainerTalents?.gatherDelay()??.22))gathering=true;
    const last=trail[0],d=Math.hypot(captain.x-last.x,captain.y-last.y);
    if(d>500){trail=Array.from({length:120},()=>({x:captain.x,y:captain.y}));}
    else if(d>=3){const steps=Math.ceil(d/3);for(let n=1;n<=steps;n++)trail.unshift({x:last.x+(captain.x-last.x)*n/steps,y:last.y+(captain.y-last.y)*n/steps});trail.length=Math.min(trail.length,1200);}
    const front=deployed();for(let i=0;i<front.length;i++){
      const p=front[i];p.level=captain.level;
      if(p.dead || p.moveHitKnockback(dt)){p.walking=false;p.update(dt);continue;}
      const desired=(i+1)*34;let walked=0,point=trail[trail.length-1];
      for(let j=1;j<trail.length;j++){walked+=Math.hypot(trail[j].x-trail[j-1].x,trail[j].y-trail[j-1].y);if(walked>=desired){point=trail[j];break;}}
      let pace=Math.max(100,captain.spd*1.35);
      if(gathering){
        p.idleT=(p.idleT||0)-dt;
        if(!p.idleTarget||p.idleT<=0||Math.hypot(p.x-p.idleTarget.x,p.y-p.idleTarget.y)<5){
          p.idleT=.55+Math.random()*.65;p.idleTarget=null;
          const base=i/front.length*Math.PI*2,radius=Math.max(54,captain.r+p.r+25,front.length*13);
          for(let attempt=0;attempt<16;attempt++){
            const a=base+(Math.random()-.5)*.65+(attempt>7?attempt*.6:0),r=radius+(Math.random()-.5)*22;
            const q={x:captain.x+Math.cos(a)*r,y:captain.y+Math.sin(a)*r};
            if((!G.World.isFree||G.World.isFree(q.x,q.y,p.r,true))&&(!G.World.arenaContains||G.World.arenaContains(q.x,q.y,p.r))){p.idleTarget=q;break;}
          }
        }
        point=p.idleTarget||{x:captain.x,y:captain.y};
        if(Math.hypot(p.x-captain.x,p.y-captain.y)<Math.max(100,front.length*13+30))pace=30+i%3*5;
      }
      const sortie=G.SquadAssault?.plan(p,captain,point,dt);if(sortie){point=sortie.point;pace=sortie.pace;}
      let dx=point.x-p.x,dy=point.y-p.y,len=Math.hypot(dx,dy);
      if(gathering&&len>120&&!sortie){const dir=G.Path.dirFor(p,captain);if(dir){dx=dir[0];dy=dir[1];}}
      const angle=Math.atan2(dy,dx),step=Math.min(len,pace*(p.slowT>0?.5:1)*dt),ox=p.x,oy=p.y;
      for(const turn of [0,.7,-.7,1.3,-1.3]){
        const x=ox+Math.cos(angle+turn)*step,y=oy+Math.sin(angle+turn)*step;
        if(G.World.isFree&&!G.World.isFree(x,y,p.r,true)||G.World.arenaContains&&!G.World.arenaContains(x,y,p.r))continue;
        p.x=x;p.y=y;G.World.collide(p);break;
      }
      let moved=Math.hypot(p.x-ox,p.y-oy);
      p.stuckTime=len>8&&moved<.1?(p.stuckTime||0)+dt:0;
      if(p.stuckTime>2){
        const candidates=[{x:captain.x,y:captain.y}];for(let a=0;a<16;a++)candidates.push({x:captain.x+Math.cos(a*Math.PI/8)*42,y:captain.y+Math.sin(a*Math.PI/8)*42});
        const free=candidates.find(q=>(!G.World.isFree||G.World.isFree(q.x,q.y,p.r,true))&&(!G.World.arenaContains||G.World.arenaContains(q.x,q.y,p.r)));
        if(free){p.x=free.x;p.y=free.y;p.stuckTime=0;p.idleTarget=null;moved=0;G.SquadAssault?.recalled(p);G.Projectiles.clearOrbs(p);}
      }
      // Sampled path targets can be reached between samples. Keep walking through these tiny gaps.
      p.walkGrace=moved>.01?.18:Math.max(0,(p.walkGrace||0)-dt);
      p.walking=!p.dead&&(p.walkGrace>0||gathering);p.followSpeed=G.U.damp(p.followSpeed||0,dt>0?moved/dt:0,10,dt);
      if(moved>.01)p.moveAngle=Math.atan2(p.y-oy,p.x-ox);p.update(dt);
    }
    // Reserves share level, but contribute neither attacks nor support talents.
    for(const p of roster)p.level=captain.level;
  }
  function recover(){captain.hitKnockback=null;captain.kbImmune=0;for(const p of roster){p.hitKnockback=null;p.kbImmune=0;p.level=captain.level;G.SquadAssault?.reset(p);p.dead=false;p.walking=false;p.walkGrace=0;p.followSpeed=0;p.hp=p.maxHp;p.invuln=1;G.MovePP?.restore(p,p.moves);p.anim._start?.('Idle',false);G.Projectiles.clearOrbs(p);}trail=[{x:captain.x,y:captain.y}];resetFollow();for(const p of roster){p.x=captain.x;p.y=captain.y;}}
  function tags(p){return {types:p.mon.types,eggs:G.EGG_GROUPS[p.dex]||[15],skill:G.SquadBonds.group(p.moves[0]?.kind)};}
  function talent(p){if(G.SquadTraits){const d=G.SquadTraits.def(p);return {...d,name:'',description:G.SquadTraits.description(p)};}const [key,value,name]=support[p.mon.types[0]]||support.normal;return {key,value:value*p.rank,name};}
  function restore(members,slots,savedLevel){roster=members;formation=slots.map(id=>members.find(p=>p.squadId===id)||null);level=savedLevel;nextId=Math.max(0,...members.map(p=>p.squadId))+1;trail=[{x:captain.x,y:captain.y}];syncActorCaches();resetFollow();}
  return {slotReduction,restore,refresh,begin,reset,recruit,canRecruit,release,consume,promote,buffTargets,consolidate,reorder,place,bench,swap,reserves,mysteryEggs,reserveUsed,releaseMysteryEgg,upgrade,syncTrainer,tick,recover,deployed,actors,growth,tags,talent,support,Member,previewMember,rankMove,
    get RESERVE_LIMIT(){return reserveLimit();},get gathering(){return gathering;},get active(){return !!captain;},get roster(){return roster;},get formation(){return formation.slice();},get shopLevel(){return level;},get capacity(){return capacity();}};
})();
