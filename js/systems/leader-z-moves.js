/* Expedition Captain Z-Move dispatch.
 * All generations (1–9) execute Z-moves matched to the captain's current Innate Skill (`zMeta`),
 * with long channeling (2.2s–5.3s), enlarged coverage, custom Z VFX palettes, and
 * full cast + 2s post-cast captain invulnerability. Generation modules register utility/advance hooks via registerZ.
 */
(()=>{
 const L=G.LeaderAbilities,Z=L._z;
 const {actors,enemies,captain,state,profile,definition,own,addFx,screenRadius,shield,healTeam,stun,vulnerable,pull,clearShots,direct,blast,percent,budget,field,schedule,synthetic}=Z;
 const durations={aura:4.0,cone:3.0,beam:3.0,nova:2.4,melee:2.4,boomerang:2.6,dash:2.2,mine:2.8,chain:5.0,orbit:5.0,trail:4.0,meteor:3.4,projectile:2.4,turret:5.3,buff:3.0};
 const INNATE_DURATIONS=durations;
 function resolveEffectiveType(p,d,inn,m){
  const gen=d?.generation||1;
  if(gen===4&&d?.root===479&&G.LeaderSinnoh?.applianceType){const app=G.LeaderSinnoh.applianceType();if(app)return app;}
  if(gen===5&&d?.root===646){const km=G.Expedition?.run?.unovaConfig?.kyurem;if(km==='black')return 'electric';if(km==='white')return 'fire';}
  if(gen===5&&d?.root===649&&G.Expedition?.run?.unovaConfig?.drive)return G.Expedition.run.unovaConfig.drive;
  return inn?.type||m?.type||p?.mon?.types?.[0]||'normal';
 }
 const mPower=(p,n,m)=>n/Math.max(1,(m&&p.attackFor?p.attackFor(m):0)||Math.max(p.atk,p.spa));
 const aimNearest=(p,r=520)=>{const e=G.Projectiles?.nearest?G.Projectiles.nearest(enemies(),p.x,p.y,r):enemies()[0];return e?Math.atan2(e.y-p.y,e.x-p.x):p.aim;};
 let innateMap=null;
 function innateById(){
  if(!innateMap){innateMap=Object.create(null);for(const x of G.INNATE_SKILLS||[])innateMap[x.id]=x;}
  return innateMap;
 }
 function resolveInnate(p,d){
  const byId=innateById();
  const sid=G.FIXED_SKILLS?.[p.dex]||G.FIXED_SKILLS?.[d.root]||d.members.map(m=>G.FIXED_SKILLS?.[m]).find(Boolean)||null;
  const inn=sid?byId[sid]:null;
  const live=p.moves.find(m=>m.id===sid)||(sid&&G.Moves?.BY_ID?.[sid]?G.Moves.instance(sid,p.activeMove?.()?.lvl||3):null)||p.activeMove?.()||p.moves[0];
  const m=live?L.move(p,live):{id:sid||'tackle',kind:inn?.kind||'aura',type:inn?.type||p.mon?.types?.[0]||'normal',radius:76,width:32,count:6,speed:300,size:8,arc:1.6,knock:60,life:1.2,pierce:1,spread:.15};
  return {sid,inn,live,m};
 }
 function zStyle(type,m,megaOn=false){
  if(megaOn){
   const pal='mega',P=G.VFX?.PAL?.mega;
   const col=G.Mega?.MEGA_COLOR||'#7c6cff',bright=(P&&P[3])||'#93c5fd';
   const vis=G.VFX?.forMove?G.VFX.forMove({...(m||{}),type,zFx:true,megaFx:true,zPalette:pal}):{pal,proj:'star',trail:'spark'};
   return {pal,col,bright,vis};
  }
  const pal=G.VFX?.zPal?G.VFX.zPal(type):(G.VFX?.PAL?.['z_'+type]?'z_'+type:'normal');
  const P=G.VFX?.PAL?.[pal]||G.VFX?.PAL?.[type];
  const col=(P&&P[2])||G.U.TYPE_COLOR[type]||'#ffe270';
  const bright=(P&&P[4])||'#ffffff';
  const vis=G.VFX?.forMove?G.VFX.forMove({...(m||{}),type,zFx:true,zPalette:pal}):{pal,proj:'star',trail:'spark'};
  return {pal,col,bright,vis};
 }
 function hitCap(c,e,raw,type,cap,totals,opts={}){
  if(!e||e.dead||!(raw>0))return 0;
  const used=totals.get(e)||0,left=Math.max(0,cap-used);if(left<=0)return 0;
  const dealtRaw=Math.min(raw,left);totals.set(e,used+dealtRaw);
  const got=direct(c,e,dealtRaw,type,opts);
  if(opts.stun)stun(e,opts.stun);
  if(opts.slow)e.applySlow(opts.slow,opts.slowDur||1.5);
  if(opts.poison)e.applyPoison(opts.poison,c);
  if(opts.burn)e.applyBurn(opts.burn,c);
  if(opts.pull&&opts.pullX!=null)pull(e,opts.pullX,opts.pullY,opts.pull);
  if(opts.vulnerable)vulnerable(e,opts.vulnerable,3);
  if(opts.breakShield)e.shield=0;
  if(opts.execute&&!e.boss&&!e.elite&&e.hp>0&&e.hp/e.maxHp<opts.execute)direct(c,e,e.hp+e.shield+1,type);
  return got;
 }
 function safePoint(x0,y0,tx,ty,r=14){
  let bx=x0,by=y0;const steps=12;
  for(let i=1;i<=steps;i++){
   const nx=x0+(tx-x0)*i/steps,ny=y0+(ty-y0)*i/steps;
   if(G.World?.arenaContains&&!G.World.arenaContains(nx,ny,r))break;
   if(G.World?.isWall?.(nx,ny))continue;
   if(G.World?.isFree&&!G.World.isFree(nx,ny,r))continue;
   bx=nx;by=ny;
  }
  return [bx,by];
 }
 function triggerGen1Advances(c,f,type,st,totals,bz,zRM=1){
  const s=state();
  if(f.pollen){field(c,'pollen',c.x,c.y,210*zRM,10,budget(c)*.01,'grass',{poison:1,zFx:true,zPal:st.pal});for(const p of actors())own(p).pollenUntil=s.time+10;}
  if(f.wallExplosion)for(const e of enemies())if(!e.boss&&Math.hypot(e.x-c.x,e.y-c.y)>screenRadius()*.7)blast(c,e.x,e.y,110*zRM,budget(c)*.15,'fire',{knock:150});
  if(f.beamVulnerable)for(const e of enemies().filter(e=>e.boss||e.elite)){vulnerable(e,f.beamVulnerable,3);stun(e,2.5);}
  if(f.drillBreak)for(const e of enemies().filter(e=>Math.hypot(e.x-c.x,e.y-c.y)<520*zRM)){e.shield=0;if(e.boss)hitCap(c,e,budget(c)*.2,type,bz*1.2,totals);}
  if(f.quicksand)field(c,'sand',c.x,c.y,240*zRM,3,budget(c)*.015,'ground',{slow:.6,zFx:true,zPal:st.pal});
  if(f.burrowTriple)for(let i=0;i<2;i++)schedule(.6+i*.6,()=>blast(c,c.x,c.y,260*zRM,budget(c)*.18,'ground',{pull:120,stun:.6}));
  if(f.headacheHeal)healTeam(f.headacheHeal,true);
  if(f.headacheBoss||f.stampedeBoss)for(const e of enemies().filter(e=>e.boss))hitCap(c,e,budget(c)*.2,type,bz*1.2,totals);
  if(f.painReleaseHeal){let tot=0;for(const p of actors()){const q=own(p);tot+=q.pain||0;q.pain=0;if(tot>0)Z.heal(p,tot*f.painReleaseHeal/Math.max(1,actors().length));}}
  if(f.overloadShield)for(const p of actors())shield(p,p.maxHp*.15,5);
  if(f.prismFury)for(const p of actors())own(p).rodUntil=s.time+4;
  if(f.genesisNova){const types=Object.keys(G.U.TYPE_COLOR);for(let i=0;i<6;i++)schedule(i*.5,()=>synthetic(c,'nova',{dmg:mPower(c,budget(c)*.025),count:10,type:types[i%types.length],zFx:true,megaFx:zRM>1,zPalette:st.pal,visualScale:2.1*zRM,pierce:3,speed:420*zRM}));}
 }
 function finishRing(x,y,r,st){
  G.FX?.ring?.(x,y,14,r,st.bright,.45,6);
  G.FX?.ring?.(x,y,8,r*.78,st.col,.36,4);
  G.FX?.burst?.(x,y-8,st.col,14,190);
 }
 function runInnateZ(c,d,f,hooks={}){
  const s=state(),{inn,m}=resolveInnate(c,d),gen=d?.generation||1;
  const profileKey=hooks.profile||inn?.zMeta?.profile||inn?.kind||m?.kind||'aura';
  const type=hooks.type||resolveEffectiveType(c,d,inn,m);
  const pf=hooks.powerFactor||inn?.zMeta?.powerFactor||1.2;
  const megaOn=!!G.Mega?.active?.(c),zRM=megaOn?(G.Mega.zRangeFactor?.(c)||1.5):1;
  let bz=budget(c)*.65*(pf/1.2);if(f.overchargeFocus)bz*=1.3;if(hooks.powerScale)bz*=hooks.powerScale;
  const st=zStyle(type,m,megaOn),totals=new Map(),dur=INNATE_DURATIONS[profileKey]||3.0;
  s.zPal=st.pal;
  const genFlags={
   ...(gen===2?{johtoZ:true}:{}),
   ...(gen===3?{hoennZ:true}:{}),
   ...(gen===4?{sinnohZ:true}:{}),
   ...(gen===5?{sinnohZ:true,unovaZ:true}:{}),
   ...(gen>=6?{kalosZ:true}:{})
  };
  const extraOpts={...genFlags,vulnerable:f.thrustVulnerable||0,execute:f.executeThreshold||0,poison:m?.poison||0,burn:m?.burn||0};
  const synBase={...genFlags,type,zFx:true,megaFx:megaOn,zPalette:st.pal,bondColor:st.col,phaseWalls:true,zMove:true,visualScale:2.4*zRM,leaderStun:m?.leaderStun||0};

  if(gen===1)triggerGen1Advances(c,f,type,st,totals,bz,zRM);

  let zRange=0;
  switch(profileKey){
   case 'aura':{
    const r=Math.max(240,Math.min(420,(m.radius||240)*1.5))*zRM;zRange=r;
    addFx({kind:'domain',follow:c,r,life:dur,type,pal:st.pal,dir:1});
    for(let i=0;i<8;i++){
     schedule(i*.5,()=>{
      if(c.dead)return;
      G.FX?.ring?.(c.x,c.y,12,r,st.col,.4,5);G.FX?.ring?.(c.x,c.y,8,r*.65,st.bright,.32,3);
      for(let k=0;k<6;k++){const a=k*Math.PI/3+i*.35;G.FX?.sp?.(st.vis.aura||st.vis.proj||'star',st.pal,c.x+Math.cos(a)*r*.65,c.y+Math.sin(a)*r*.65,{vy:-32,life:.45,scale:2});}
      for(const e of G.EnemyMgr.queryCircle(c.x,c.y,r))hitCap(c,e,bz*.125,type,bz,totals,{...extraOpts,slow:Math.max(.55,m.slow||0),slowDur:1.2,stun:i===7?.8:0});
      if(i===7)finishRing(c.x,c.y,r*1.15,st);
     });
    }
    break;
   }
   case 'cone':{
    const aim=aimNearest(c),arc=Math.min(Math.PI*2,Math.max(1.7,(m.arc||.95)*1.75)*zRM),count=Math.max(11,Math.min(17,((m.count||7)*2)|1));
    const size=Math.max(18,(m.size||6)*3.2)*zRM,speed=Math.max(540,(m.speed||350)*1.8),coneLife=.9*zRM,dmg=bz*1.1/6;zRange=speed*coneLife;
    addFx({kind:'domain',follow:c,r:130*zRM,life:dur,type,pal:st.pal,dir:1});
    for(let i=0;i<6;i++){
     schedule(i*.48,()=>{
      if(c.dead)return;
      const spread=arc/Math.max(1,count);
      synthetic(c,'cone',{...synBase,dmg:mPower(c,dmg,m),count,arc,spread,size,speed,life:coneLife,pierce:999,knock:Math.max(90,m.knock||0),visualScale:2.6*zRM},aim);
      G.FX?.ring?.(c.x,c.y,16,160*zRM,st.col,.3,4);
      if(i===5)finishRing(c.x+Math.cos(aim)*220*zRM,c.y+Math.sin(aim)*220*zRM,240*zRM,st);
     });
    }
    break;
   }
   case 'beam':{
    const ox=c.x,oy=c.y,aim=aimNearest(c,700*zRM),len=Math.max(700,screenRadius()*2.4)*zRM,w=Math.max(120,(m.width||32)*4)*zRM;zRange=w;
    const ca=Math.cos(aim),sa=Math.sin(aim),perTick=bz*1.1/6;
    addFx({kind:'beam',x:ox,y:oy-G.LIFT,angle:aim,len,width:w,pal:st.pal,shape:st.vis.beam||st.vis.proj,life:dur,seed:Math.random()*100,zFx:true,visualScale:2.4*zRM});
    for(let i=0;i<6;i++){
     schedule(i*.5,()=>{
      G.FX?.beam?.(ox,oy-G.LIFT,aim,len,w,st.col,{pal:st.pal,beam:st.vis.beam||st.vis.proj,zFx:true,visualScale:2.4*zRM,life:.45});
      G.FX?.ring?.(ox+ca*Math.min(len*.35,280*zRM),oy+sa*Math.min(len*.35,280*zRM),10,w*1.1,st.bright,.35,4);
      for(const e of enemies()){
       const px=e.x-ox,py=e.y-oy,along=px*ca+py*sa,lat=Math.abs(-px*sa+py*ca);
       if(along>=-e.r&&along<=len+e.r&&lat<=w/2+e.r)hitCap(c,e,perTick,type,bz*1.1,totals,{...extraOpts,stun:.35,knock:60});
      }
      if(i===5)finishRing(ox+ca*260*zRM,oy+sa*260*zRM,Math.max(200*zRM,w*1.4),st);
     });
    }
    break;
   }
   case 'nova':{
    const count=Math.max(20,Math.min(28,Math.round((m.count||8)*2.5))),size=Math.max(18,(m.size||7)*3.0)*zRM,speed=Math.max(420,(m.speed||210)*2.0),novaLife=1.35*zRM;zRange=speed*novaLife;
    addFx({kind:'domain',follow:c,r:160*zRM,life:dur,type,pal:st.pal,dir:1});
    for(let i=0;i<3;i++){
     schedule(i*.55,()=>{
      if(c.dead)return;
      synthetic(c,'nova',{...synBase,dmg:mPower(c,bz*.95/3,m),count,size,speed,life:novaLife,pierce:999,visualScale:2.5*zRM,knock:Math.max(80,m.knock||0)});
      G.FX?.ring?.(c.x,c.y,14,340*zRM,st.col,.45,5);
     });
    }
    schedule(2.1,()=>{if(!c.dead){clearShots(c.x,c.y,screenRadius()*zRM);finishRing(c.x,c.y,380*zRM,st);}});
    break;
   }
   case 'melee':{
    const r1=Math.max(195,(m.radius||62)*3.0)*zRM,r2=Math.max(290,(m.radius||62)*4.5)*zRM;zRange=r2;
    addFx({kind:'domain',follow:c,r:r1,life:1.2,type,pal:st.pal,dir:1});
    for(let i=0;i<3;i++){
     schedule(i*.4,()=>{
      if(c.dead)return;
      const aim=c.aim+i*Math.PI*2/3;
      G.FX?.slash?.(c.x,c.y-G.LIFT*.5,aim,r1,Math.PI*2,st.col,{pal:st.pal,melee:st.vis.melee||'impact',zFx:true,visualScale:2.8*zRM,life:.36});
      G.FX?.ring?.(c.x,c.y,12,r1,st.col,.35,4);
      for(const e of G.EnemyMgr.queryCircle(c.x,c.y,r1))hitCap(c,e,bz*.2,type,bz*1.1,totals,{...extraOpts,knock:Math.max(90,m.knock||0)});
     });
    }
    schedule(1.2,()=>{if(!c.dead)addFx({kind:'charge',follow:c,r:r2*.8,life:1.0,type,pal:st.pal});});
    schedule(2.2,()=>{
     if(c.dead)return;
     const aim=aimNearest(c,r2);
     G.FX?.slash?.(c.x,c.y-G.LIFT*.5,aim,r2,Math.PI*2,st.bright,{pal:st.pal,melee:st.vis.melee||'impact',zFx:true,visualScale:3.6*zRM,life:.45});
     for(const e of G.EnemyMgr.queryCircle(c.x,c.y,r2))hitCap(c,e,bz*.5,type,bz*1.1,totals,{...extraOpts,knock:180,stun:1.0});
     finishRing(c.x,c.y,r2,st);
    });
    break;
   }
   case 'boomerang':{
    const aim=aimNearest(c),range=Math.max(360,(m.radius||210)*2.2)*zRM,size=Math.max(24,(m.size||8)*3.2)*zRM,speed=Math.max(520*zRM,range/1.15);zRange=range;
    addFx({kind:'domain',follow:c,r:140*zRM,life:dur,type,pal:st.pal,dir:1});
    for(const off of [-.38,0,.38]){
     synthetic(c,'boomerang',{...synBase,dmg:mPower(c,bz*.55,m),count:1,spread:0,radius:range,size,speed,pierce:999,life:2.6,visualScale:2.8*zRM,leaderReturnPull:true},aim+off);
    }
    schedule(1.2,()=>{if(!c.dead)G.FX?.ring?.(c.x+Math.cos(aim)*range*.8,c.y+Math.sin(aim)*range*.8,12,240*zRM,st.col,.4,5);});
    schedule(2.4,()=>{if(!c.dead)finishRing(c.x,c.y,260*zRM,st);});
    break;
   }
   case 'dash':{
    const w=Math.max(160,(m.width||35)*4.8)*zRM,dist=Math.max(300,Math.min(520,(m.radius||110)*4.0))*zRM;zRange=w;
    addFx({kind:'domain',follow:c,r:w*.9,life:dur,type,pal:st.pal,dir:1});
    for(let i=0;i<3;i++){
     schedule(.05+i*.6,()=>{
      if(c.dead)return;
      const aim=aimNearest(c,620*zRM),ox=c.x,oy=c.y;
      const [nx,ny]=safePoint(ox,oy,ox+Math.cos(aim)*dist,oy+Math.sin(aim)*dist,c.r||14);
      c.x=nx;c.y=ny;const segLen=Math.max(80,Math.hypot(nx-ox,ny-oy)),ang=Math.atan2(ny-oy,nx-ox)||aim;
      addFx({kind:'dashBand',x:ox,y:oy,angle:ang,len:segLen,w,life:.85,type,pal:st.pal});
      G.FX?.slash?.(nx,ny-G.LIFT*.5,ang,w*.95,2.5,st.col,{pal:st.pal,melee:'impact',zFx:true,visualScale:3.0*zRM,life:.35});
      G.FX?.ring?.(nx,ny,12,w,st.col,.35,5);
      const ca=Math.cos(ang),sa=Math.sin(ang);
      for(const e of enemies()){
       const px=e.x-ox,py=e.y-oy,along=px*ca+py*sa,lat=Math.abs(-px*sa+py*ca);
       if(along>=-w*.5&&along<=segLen+w*.5&&lat<=w*.65+e.r)hitCap(c,e,bz*.28,type,bz*1.1,totals,{...extraOpts,knock:140,stun:.5});
      }
     });
    }
    schedule(1.85,()=>{
     if(c.dead)return;
     const slamR=Math.max(260*zRM,w*1.5);
     for(const e of G.EnemyMgr.queryCircle(c.x,c.y,slamR))hitCap(c,e,bz*.36,type,bz*1.1,totals,{...extraOpts,knock:220,stun:1.0});
     finishRing(c.x,c.y,slamR,st);
    });
    break;
   }
   case 'mine':{
    const mineR=Math.max(150,(m.radius||56)*2.2)*zRM,spots=[];zRange=mineR;
    const list=enemies().filter(e=>Math.hypot(e.x-c.x,e.y-c.y)<=650*zRM);
    for(let i=0;i<6;i++){
     const e=list[i%Math.max(1,list.length)],a=i*Math.PI/3,r=(140+i*48)*zRM;
     const mx=e&&i<list.length?e.x:c.x+Math.cos(a)*r,my=e&&i<list.length?e.y:c.y+Math.sin(a)*r;
     spots.push([mx,my]);
     addFx({kind:'mine',x:mx,y:my,r:mineR,life:.7+i*.25,type,pal:st.pal,shape:st.vis.proj});
     schedule(.7+i*.25,()=>{
      G.FX?.ring?.(mx,my,10,mineR,st.col,.38,5);G.FX?.burst?.(mx,my-6,st.col,12,170);
      for(const tg of G.EnemyMgr.queryCircle(mx,my,mineR))hitCap(c,tg,bz*.14,type,bz*1.1,totals,{...extraOpts,knock:80});
     });
    }
    schedule(2.6,()=>{
     const cx=c.dead?(spots[0]?.[0]||0):c.x,cy=c.dead?(spots[0]?.[1]||0):c.y,finR=Math.max(280*zRM,mineR*1.65);
     for(const tg of G.EnemyMgr.queryCircle(cx,cy,finR))hitCap(c,tg,bz*.5,type,bz*1.1,totals,{...extraOpts,stun:1.0,knock:180});
     finishRing(cx,cy,finR,st);
    });
    break;
   }
   case 'chain':{
    zRange=800*zRM;
    addFx({kind:'domain',follow:c,r:180*zRM,life:dur,type,pal:st.pal,dir:1});
    for(let w=0;w<10;w++){
     schedule(w*.5,()=>{
      if(c.dead)return;
      const pool=enemies().filter(e=>!e.dead);if(!pool.length)return;
      let cur=pool.filter(e=>Math.hypot(e.x-c.x,e.y-c.y)<=800*zRM).sort((a,b)=>(b.boss?1:0)-(a.boss?1:0)||b.hp-a.hp)[0]||pool[0];
      if(!cur)return;
      const hitSet=new Set();let px=c.x,py=c.y-G.LIFT;
      for(let j=0;j<24&&cur;j++){
       const a=Math.atan2(cur.y-py,cur.x-px),d=Math.max(12,Math.hypot(cur.x-px,cur.y-py));
       G.FX?.beam?.(px,py,a,d,20*zRM,st.col,{pal:st.pal,beam:'lightning',zFx:true,visualScale:2.0*zRM,life:.32});
       if(!hitSet.has(cur)){
        hitSet.add(cur);
        hitCap(c,cur,bz*.1,type,bz,totals,{...extraOpts,slow:.8,slowDur:1.2});
        G.FX?.burst?.(cur.x,cur.y-8,st.bright,6,110);
       }
       px=cur.x;py=cur.y-G.LIFT;
       cur=pool.filter(e=>!hitSet.has(e)&&Math.hypot(e.x-px,e.y-py)<=380*zRM).sort((a,b)=>Math.hypot(a.x-px,a.y-py)-Math.hypot(b.x-px,b.y-py))[0]||null;
      }
      if(w===9)finishRing(c.x,c.y,300*zRM,st);
     });
    }
    break;
   }
   case 'orbit':{
    const rOut=Math.max(165,(m.radius||68)*1.9)*zRM,rIn=Math.max(90*zRM,rOut*.55),outN=Math.max(6,(m.count||3)*2),inN=Math.max(4,m.count||3),sz=Math.max(16,(m.size||8)*2.5)*zRM;zRange=rOut;
    addFx({kind:'domain',follow:c,r:rOut,life:dur,type,pal:st.pal,dir:1});
    addFx({kind:'domain',follow:c,r:rIn,life:dur,type,pal:st.pal,dir:-1});
    const baseMods={type,mtype:type,moveKind:'orbit',zFx:true,megaFx:megaOn,zPalette:st.pal,specMove:{leaderGenerated:true,kind:'orbit',type,zFx:true,megaFx:megaOn},hits:new Set()};
    for(let i=0;i<outN;i++)G.Projectiles?.spawnOrb?.({...baseMods,owner:c,mid:'z-orbit-out',orbitSlot:i,x:c.x,y:c.y,r:sz,color:st.col,vis:st.vis,dmg:mPower(c,bz*.1,m)*(c.attackFor?c.attackFor(m):c.atk),oa:i/outN*Math.PI*2,orad:rOut,ospeed:(m.speed||2.5)*3,rehit:.48,visualScale:2.6*zRM});
    for(let i=0;i<inN;i++)G.Projectiles?.spawnOrb?.({...baseMods,owner:c,mid:'z-orbit-in',orbitSlot:i,x:c.x,y:c.y,r:sz*.85,color:st.bright,vis:st.vis,dmg:mPower(c,bz*.125,m)*(c.attackFor?c.attackFor(m):c.atk),oa:i/inN*Math.PI*2,orad:rIn,ospeed:-(m.speed||2.5)*2,rehit:.48,slow:.8,visualScale:2.2*zRM});
    for(let t=0;t<10;t++)schedule(t*.5,()=>{if(c.dead)return;for(const e of G.EnemyMgr.queryCircle(c.x,c.y,rIn))hitCap(c,e,bz*.1,type,bz*1.05,totals,{...extraOpts,slow:.8,slowDur:.8});});
    schedule(dur,()=>{for(const p of [...(G.Projectiles?.all?.()||[])])if(p.orb&&p.owner===c&&(p.mid==='z-orbit-out'||p.mid==='z-orbit-in'))G.Projectiles.remove(p);if(!c.dead)finishRing(c.x,c.y,rOut*1.2,st);});
    break;
   }
   case 'trail':{
    const aim=aimNearest(c),r=Math.max(150,(m.radius||42)*3.2)*zRM,pts=[];zRange=r;
    for(let i=0;i<5;i++){
     const px=c.x+Math.cos(aim)*(40+i*115*zRM),py=c.y+Math.sin(aim)*(40+i*115*zRM);
     pts.push([px,py]);
     addFx({kind:'domain',x:px,y:py,r,life:dur,type,pal:st.pal,dir:i%2?1:-1});
    }
    for(let w=0;w<8;w++){
     schedule(w*.5,()=>{
      const hitSet=new Set();
      for(const [px,py]of pts){
       G.FX?.ring?.(px,py,10,r,st.col,.35,4);
       G.FX?.sp?.(st.vis.aura||st.vis.proj||'fire',st.pal,px,py-8,{vy:-45,life:.45,scale:2.2*zRM});
       for(const e of G.EnemyMgr.queryCircle(px,py,r)){
        if(hitSet.has(e))continue;hitSet.add(e);
        hitCap(c,e,bz*.13,type,bz*1.04,totals,{...extraOpts,slow:Math.max(.45,m.slow||0),slowDur:1.0});
       }
      }
      if(w===7)finishRing(pts[2][0],pts[2][1],r*1.5,st);
     });
    }
    break;
   }
   case 'meteor':{
    const r=Math.max(140,(m.radius||46)*3.0)*zRM,fall=f.foxSpeed?.32:.5;zRange=r;
    addFx({kind:'domain',follow:c,r:200*zRM,life:dur,type,pal:st.pal,dir:1});
    for(let i=0;i<30;i++){
     schedule(i*.095,()=>{
      const pool=enemies().filter(e=>Math.hypot(e.x-c.x,e.y-c.y)<=600*zRM);
      const tg=pool.length?pool[i%pool.length]:null,a=Math.random()*Math.PI*2,dist=Math.random()*360*zRM;
      const mx=tg?tg.x+G.U.rand(-40,40):c.x+Math.cos(a)*dist,my=tg?tg.y+G.U.rand(-30,30):c.y+Math.sin(a)*dist;
      const crowd=Math.min(10,Math.max(2,G.EnemyMgr.queryCircle(mx,my,r*1.2).length));
      addFx({kind:'meteor',x:mx,y:my,r,fall,col:st.col,vis:st.vis,type,pal:st.pal,visualScale:2.2*zRM,zFx:true,life:fall+.04});
      schedule(fall,()=>{
       G.FX?.ring?.(mx,my,10,r,st.col,.36,5);G.FX?.burst?.(mx,my-8,st.col,12,180);
       for(const e of G.EnemyMgr.queryCircle(mx,my,r))hitCap(c,e,bz*.02*crowd,type,bz*1.1,totals,{...extraOpts,knock:80});
      });
     });
    }
    schedule(2.9,()=>{
     const fx=c.x,fy=c.y,bigR=600*zRM;
     addFx({kind:'meteor',x:fx,y:fy,r:bigR,fall:.5,col:st.bright,vis:st.vis,type,pal:st.pal,visualScale:3.6*zRM,zFx:true,life:.55});
     schedule(.5,()=>{
      for(const e of G.EnemyMgr.queryCircle(fx,fy,bigR))hitCap(c,e,bz*.5,type,bz*1.1,totals,{...extraOpts,stun:1.2,knock:200});
      finishRing(fx,fy,bigR,st);
     });
    });
    break;
   }
   case 'projectile':{
    const size=Math.max(22,(m.size||6)*4.2)*zRM,speed=Math.max(520,(m.speed||320)*2.2),projLife=1.7*zRM;zRange=speed*projLife;
    addFx({kind:'domain',follow:c,r:145*zRM,life:dur,type,pal:st.pal,dir:1});
    for(let w=0;w<3;w++){
     schedule(w*.7,()=>{
      if(c.dead)return;
      const aim=aimNearest(c,620*zRM),hitSet=new Set();
      for(let i=0;i<8;i++){
       const a=aim+(i/7-.5)*(Math.PI*2/3),center=i===3||i===4;
       synthetic(c,'projectile',{...synBase,dmg:mPower(c,bz*.22,m),count:1,spread:0,size,speed,life:projLife,pierce:999,homing:center?6:0,visualScale:2.8*zRM,knock:Math.max(80,m.knock||0)},a);
      }
      for(const e of G.EnemyMgr.queryCircle(c.x,c.y,360*zRM))if(!hitSet.has(e)){hitSet.add(e);hitCap(c,e,bz*.14,type,bz*1.1,totals,extraOpts);}
      G.FX?.ring?.(c.x,c.y,14,190*zRM,st.col,.35,5);
      if(w===2)schedule(.7,()=>{if(!c.dead)finishRing(c.x,c.y,300*zRM,st);});
     });
    }
    break;
   }
   case 'turret':{
    const size=Math.max(18,(m.size||6)*3.0)*zRM,speed=Math.max(500,(m.speed||300)*2.0);zRange=900*zRM;
    const turrets=[];
    for(let i=0;i<3;i++){
     const a=c.aim+i*Math.PI*2/3,tx=c.x+Math.cos(a)*115*zRM,ty=c.y+Math.sin(a)*85*zRM;
     turrets.push([tx,ty]);
     addFx({kind:'turret',x:tx,y:ty,r:size*2,life:dur,type,pal:st.pal,shape:st.vis.proj||'star'});
    }
    addFx({kind:'domain',follow:c,r:170*zRM,life:dur,type,pal:st.pal,dir:1});
    for(let w=0;w<10;w++){
     schedule(.3+w*.45,()=>{
      const list=enemies().filter(e=>!e.dead);
      for(const [tx,ty]of turrets){
       const tg=list.filter(e=>Math.hypot(e.x-tx,e.y-ty)<=900*zRM).sort((a,b)=>(b.boss?1:0)-(a.boss?1:0)||b.hp-a.hp)[0];
       const ang=tg?Math.atan2(tg.y-ty,tg.x-tx):c.aim;
       const ox=c.x,oy=c.y;c.x=tx;c.y=ty;
       try{synthetic(c,'projectile',{...synBase,dmg:mPower(c,bz/24,m),count:1,spread:0,size,speed,life:1.8*zRM,pierce:4,homing:2.5,visualScale:2.3*zRM},ang);}finally{c.x=ox;c.y=oy;}
       G.FX?.ring?.(tx,ty,6,52*zRM,st.col,.25,3);
      }
      if(w===9)schedule(.7,()=>{for(const [tx,ty]of turrets)finishRing(tx,ty,220*zRM,st);});
     });
    }
    break;
   }
   case 'buff':
   default:{
    const r=280*zRM;zRange=r;
    addFx({kind:'domain',follow:c,r,life:dur,type,pal:st.pal,dir:1});
    addFx({kind:'domain',follow:c,r:r*.55,life:dur,type,pal:st.pal,dir:-1});
    clearShots(c.x,c.y,r*1.2);
    for(const ally of actors()){shield(ally,ally.maxHp*.15,5);if(!hooks.noBuffHeal)healTeam(.03,false);}
    for(let i=0;i<6;i++){
     schedule(i*.5,()=>{
      if(c.dead)return;
      G.FX?.ring?.(c.x,c.y,14,r,st.col,.42,5);G.FX?.ring?.(c.x,c.y,10,r*.6,st.bright,.32,3);
      for(const e of G.EnemyMgr.queryCircle(c.x,c.y,r))hitCap(c,e,bz*.17,type,bz,totals,{...extraOpts,slow:.6,slowDur:1.2,stun:i===5?1.0:0});
      if(i===5)finishRing(c.x,c.y,r*1.2,st);
     });
    }
    break;
   }
  }
  return {dur,st,type,bz,totals,extraOpts,synBase,zRange,zRangeMul:zRM,hitCap:(target,raw,cap=bz,opts=extraOpts)=>hitCap(c,target,raw,type,cap,totals,opts),profileKey};
 }
 function runGen1InnateZ(c,d,f){return runInnateZ(c,d,f).dur;}

 function allControl(seconds,opts={}){for(const e of enemies()){if(!opts.noBoss||!e.boss)stun(e,seconds);if(opts.slow)e.applySlow(opts.slow,3);if(opts.weak){e.leaderDamage=.7;e.leaderDamageUntil=state().time+3;}if(opts.pull)pull(e,captain().x,captain().y,opts.pull);}}
 const handlers={
  toxicBloom(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  giantCone(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  tripleBeam(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  overcharge(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  sleepPollen(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  twinSting(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  stormBlades(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  furyFang(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  drillWind(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  acidSerpents(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  earthSplit(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  motherBarrier(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  tyrantBarrage(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  foxFire(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  ultrasound(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  petalDance(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  sleepSpores(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  butterflyBeam(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  burrow(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  payDay(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  headache(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  rageFists(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  roarRush(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  hypnosisRain(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  warpBeam(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  fourFists(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  devour(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  toxicCurtain(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  rockDetonation(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  flameGallop(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  painRelease(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  magnetStorm(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  meteorThrust(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  tripleVolley(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  polarBeam(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  toxicEruption(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  shellSmash(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  shadowBall(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  titanTail(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  dreamFeast(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  guillotine(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  overload(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  harvest(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  boneCyclone(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  tongueSweep(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  gasDetonation(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  rockRush(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  thornField(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  parentFury(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  dragonVortex(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  goldenDrill(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  eightBeams(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  mirrorWave(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  crossSlash(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  frostKiss(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  thunderFists(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  fireCannon(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  titanThrow(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  stampede(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  dragonRoar(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  seaHymn(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  quantumEcho(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  prismNova(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  dataOverflow(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  ancientSpikes(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  scytheDance(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  ancientMeteors(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  bellyDrum(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  blizzard(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  thunderstorm(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  phoenixStorm(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  outrage(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  psychicStop(c,f){return runGen1InnateZ(c,definition(c.dex),f);},
  genesis(c,f){return runGen1InnateZ(c,definition(c.dex),f);}
 };
 function activate(p=captain()){
  if(!L.active()||p!==captain()||p.dead||G.Game.state!=='playing'||G.Expedition.run.phase!=='combat'||!G.LeaderMedals.unlocked(p.dex))return false;
  const s=state(),d=definition(p.dex);if(s.charge<1-1e-9||s.zUntil>s.time)return false;
  const fn=handlers[d.active.kind];if(!fn)throw Error('Missing leader Z '+d.active.kind);
  const {inn,m}=resolveInnate(p,d);
  const profileKey=inn?.zMeta?.profile||inn?.kind||m?.kind||'aura';
  const dur=INNATE_DURATIONS[profileKey]||durations[d.active.kind]||3.0;
  const styleType=resolveEffectiveType(p,d,inn,m);
  s.charge=0;s.chargeBoost=0;s.types=[];s.z=d.active.kind;s.zStart=s.time;s.zUntil=s.time+dur;s.zGuardUntil=s.zUntil+2;s.zCasts=(s.zCasts||0)+1;
  const megaOn=!!G.Mega?.active?.(p);
  s.zPal=megaOn?'mega':(G.VFX?.zPal?G.VFX.zPal(styleType):'normal');
  G.Audio.sfx('shot',{kind:'beam',type:styleType});G.Camera.kick(.22);
  G.FX.ring(p.x,p.y,12,180*(megaOn?1.5:1),megaOn?'#7c6cff':'#fff2a3',.5,6);G.FX.ring(p.x,p.y,8,120*(megaOn?1.5:1),megaOn?'#93c5fd':'#ffd028',.38,4);
  if(profile().postZWeakness)for(const ally of actors())own(ally).postZUntil=s.time+7;
  G.Research?.recordZCast?.(p.dex);
  Z.withoutCharge(()=>fn(p,profile()));return true;
 }
 L.activate=activate;L.zKinds=Object.freeze(Object.keys(handlers));
 L.registerZ=(entries,timing={})=>{for(const [id,fn]of Object.entries(entries)){if(handlers[id])throw Error('Duplicate Z handler '+id);handlers[id]=fn;}Object.assign(durations,timing);L.zKinds=Object.freeze(Object.keys(handlers));};
 L._gen1ZResolve=resolveInnate;L._innateZResolve=resolveInnate;L._innateZ=runInnateZ;L._innateZDurations=INNATE_DURATIONS;
})();
