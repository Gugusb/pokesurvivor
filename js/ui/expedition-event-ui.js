/* Shared high-density shell matching the redesigned Pokémon Shop layout for all noncombat expedition events. */
G.ExpeditionEventUI=(()=>{
  const L=(es,en,zh)=>G.I18n.lang==='zh'?zh:G.I18n.lang==='en'?en:es;
  const T=s=>G.T(s);
  const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
  const button=(text,fn,cls='btn')=>{const b=node('button',cls,text);b.type='button';b.onclick=fn;return b;};
  let activePot=0,mobileDrawerOpen=false;

  function icon(id,size=28){
    const el=node('span','training-icon');
    el.innerHTML=G.Icons?.html?G.Icons.html(id,size):'';
    el.setAttribute('aria-hidden','true');
    return el;
  }

  function cycleTypeBadge(run,compact=false){
    const type=run?.cycleType;
    if(!type||!G.U?.TYPE_NAME?.[type])return null;
    const col=G.U.TYPE_COLOR?.[type]||'#76d8ff';
    const wrap=node('span','cycle-type-pill'+(compact?' is-compact':''));
    wrap.dataset.cycleType=type;
    wrap.style.setProperty('--cycle-type-color',col);
    if(!compact)wrap.append(node('small','',L('Tipo del ciclo','Cycle type','周期属性')));
    const chip=node('b','cycle-type-chip');
    chip.innerHTML=(G.Icons?.html?G.Icons.html('type:'+type,compact?13:14):'')+'<span>'+T(G.U.TYPE_NAME[type])+'</span>';
    wrap.append(chip);
    if(!compact)wrap.append(node('i','',L('50% normal','50% battles','普通战 50%')));
    return wrap;
  }

  function shell(run,opts={}){
    document.body?.classList?.remove('journey-prep-active');
    const lv=G.Squad?.shopLevel||run.trainerLevel||1,cap=run.captain,row=G.Economy.levelRow(lv);
    const fmt=n=>Number(Math.max(0,n||0).toFixed(1)).toLocaleString(G.I18n?.lang==='zh'?'zh-CN':G.I18n?.lang||'en');
    const fmtInt=n=>Math.round(Math.max(0,n||0)).toLocaleString(G.I18n?.lang==='zh'?'zh-CN':G.I18n?.lang||'en');
    const fmtH=n=>Number(Math.max(0,n||0).toFixed(2));
    const maxH=G.TrainerTalents?.maxHp(run)||G.EconomyConfig.initial.squadHp||4;
    const pips=Array.from({length:Math.max(1,Math.ceil(maxH))},(_,i)=>i+1<=run.squadHp+1e-6?'♥':i+0.5<=run.squadHp+1e-6?'❥':'♡').join('');
    const deployedCount=(G.Squad?.deployed?.().length||0)+1;
    const activeTalents=(run.trainerTalents||[]).filter(a=>G.TrainerTalents?.permitted?.(G.TrainerTalents.by(a.id),run));

    const box=document.getElementById('journey-content');
    box.replaceChildren();
    box.classList.remove('battle-loot-box','training-room','event-room','route-room','route-picking','shop-room','shop-redesign','is-locked','journey-prep-shell','market-room');
    box.style?.removeProperty?.('--pick-accent');
    box.classList.add('shop-redesign');
    if(opts.extraClasses)for(const c of opts.extraClasses)if(c)box.classList.add(c);
    if(opts.locked)box.classList.add('is-locked');

    // 1. Compact Top Bar
    const topbar=node('header','shop-topbar');
    const titleGroup=node('div','shop-title-group');
    const eyebrowText=opts.eyebrow||(opts.isFate?L('EVENTO DEL DESTINO','FATE EVENT','命运事件'):L('EXPEDICIÓN','EXPEDITION','小队远征'));
    const eyebrow=node('span','shop-eyebrow-pill'+(opts.isFate?' is-fate':''),eyebrowText);
    titleGroup.append(eyebrow,node('h2','',opts.title||''),node('span','shop-lv-chip','Lv.'+lv));
    const topCycle=cycleTypeBadge(run,true);
    if(topCycle)titleGroup.append(topCycle);
    if(opts.badge)titleGroup.append(opts.badge);
    const topMetrics=node('div','shop-top-metrics');
    const goldPill=node('div','shop-gold-pill');
    const goldIco=node('span','shop-gold-ico');goldIco.innerHTML=G.Icons?.html?G.Icons.html('coin',18):'🪙';
    goldPill.append(goldIco,node('span','label',L('Oro','Gold','局内金币')),node('span','val',G.Economy.formatGold(run.gold)));
    const squadBtn=button('',()=>G.Game.toggleSquad(),'btn small journey-squad-link shop-squad-btn');
    squadBtn.append(node('span','',L('Equipo','Squad','查看小队')),node('b','shop-squad-cap',deployedCount+' / '+(G.Squad?.capacity||2)));
    topMetrics.append(goldPill,squadBtn);
    topbar.append(titleGroup,topMetrics);
    box.append(topbar);

    const makeBar=(label,valText,pct,cls)=>{
      const item=node('div','shop-bar-item');
      const head=node('div','shop-bar-label');
      head.append(node('b','',label),node('span','',valText));
      const track=node('div','shop-bar-track');
      const fill=node('div','shop-bar-fill '+cls);
      fill.style.width=Math.max(0,Math.min(100,pct))+'%';
      track.append(fill);
      item.append(head,track);
      return item;
    };
    const peakOdds=Math.max(...row.odds);
    const makeOddsBar=cls=>{
      const bar=node('div',cls);
      row.odds.forEach((chance,idx)=>{if(chance>0){const seg=node('span','shop-odds-seg q-'+(idx+1));seg.style.width=chance+'%';bar.append(seg);}});
      return bar;
    };
    const makeOddsGrid=()=>{
      const grid=node('div','shop-odds-grid journey-odds');
      row.odds.forEach((chance,idx)=>{
        const cell=node('div','shop-odds-cell q-'+(idx+1)+' quality-'+(idx+1)+(chance===peakOdds&&chance>0?' peak':''));
        cell.append(node('small','',G.I18n.lang==='zh'?(idx+1)+'品':'Q'+(idx+1)),node('b','',chance+'%'));
        grid.append(cell);
      });
      return grid;
    };

    // 2. Mobile Portrait Collapsible Telemetry Capsule
    const mTele=node('section','shop-m-telemetry'+(mobileDrawerOpen?' open':''));
    const mSummary=button('',()=>{
      mobileDrawerOpen=!mobileDrawerOpen;
      mTele.classList.toggle('open',mobileDrawerOpen);
      mSummary.setAttribute('aria-expanded',String(mobileDrawerOpen));
      mArrow.textContent=mobileDrawerOpen?L('Ocultar ▴','Hide ▴','收起 ▴'):L('Prob. y EXP ▾','Odds & EXP ▾','概率与经验 ▾');
    },'shop-m-tele-summary');
    mSummary.setAttribute('aria-expanded',String(mobileDrawerOpen));
    const mPills=node('div','shop-m-tele-pills');
    mPills.append(node('span','hp','♥ '+fmtH(run.squadHp)+'/'+fmtH(maxH)));
    if(run.squadShield>0)mPills.append(node('span','sh','◈ '+fmtH(run.squadShield)));
    mPills.append(node('span','cap',L('Cap. ','Cap ','队长 ')+Math.ceil(cap.hp)+'/'+Math.ceil(cap.maxHp)));
    mPills.append(node('span','pot',L('Tal. ','Tal ','潜能')+'×'+activeTalents.length));
    const mArrow=node('span','shop-m-tele-toggle',mobileDrawerOpen?L('Ocultar ▴','Hide ▴','收起 ▴'):L('Prob. y EXP ▾','Odds & EXP ▾','概率与经验 ▾'));
    mSummary.append(mPills,mArrow);
    const mDrawer=node('div','shop-m-tele-drawer');
    const mCycle=cycleTypeBadge(run,false);
    if(mCycle)mDrawer.append(mCycle);
    mDrawer.append(
      makeBar(L('EXP entrenador','Trainer XP','训练家经验')+' · Lv.'+lv,row.xpToNext?fmt(run.trainerXp)+' / '+fmt(row.xpToNext):'MAX',row.xpToNext?run.trainerXp/row.xpToNext*100:100,'trainer'),
      makeBar(L('EXP Pokémon','Pokémon XP','宝可梦经验')+' · Lv.'+cap.level,cap.xpNext?fmtInt(cap.xp)+' / '+fmtInt(cap.xpNext):'MAX',cap.xpNext?cap.xp/cap.xpNext*100:100,'pokemon'),
      makeOddsGrid()
    );
    if(activeTalents.length&&G.TrainerTalentsUI){
      mDrawer.append(button(L('Ver talentos activos ('+activeTalents.length+')','View active talents ('+activeTalents.length+')','查看已激活潜能 ('+activeTalents.length+')'),()=>G.TrainerTalentsUI.openOwned(),'btn small ghost'));
    }
    mTele.append(mSummary,makeOddsBar('shop-m-micro-odds'),mDrawer);
    box.append(mTele);

    // 3. Core 2-Column Workspace
    const workspace=node('div','shop-workspace');
    const main=node('div','shop-main');
    const stage=node('div','event-stage');
    const dock=node('footer','shop-action-dock journey-shop-controls');
    const dockLeft=node('div','shop-dock-left');
    const dockRight=node('div','shop-dock-right');
    dock.append(dockLeft,dockRight);
    main.append(stage,dock);

    // 4. Right Expedition Telemetry Rail
    const rail=node('aside','shop-rail');

    const blkTrainer=node('section','shop-rail-block');
    const trHead=node('div','shop-rail-head');
    trHead.append(node('h3','',L('Entrenador y tasas','Trainer & Odds','训练家与卡池概率')),node('span','sub','Lv.'+lv+' · '+L('Cupo ','Cap ','编队上限 ')+(G.Squad?.capacity||2)));
    blkTrainer.append(trHead,makeBar(L('EXP entrenador','Trainer XP','训练家经验'),row.xpToNext?fmt(run.trainerXp)+' / '+fmt(row.xpToNext):'MAX',row.xpToNext?run.trainerXp/row.xpToNext*100:100,'trainer'),makeOddsBar('shop-odds-bar'),makeOddsGrid());

    const blkMon=node('section','shop-rail-block');
    blkMon.append(makeBar(L('EXP Pokémon','Pokémon XP','宝可梦经验')+' · Lv.'+cap.level,cap.xpNext?fmtInt(cap.xp)+' / '+fmtInt(cap.xpNext):'MAX',cap.xpNext?cap.xp/cap.xpNext*100:100,'pokemon'));
    const railCycle=cycleTypeBadge(run,false);
    if(railCycle)blkMon.append(railCycle);

    const blkVital=node('section','shop-rail-block');
    const vHead=node('div','shop-rail-head');
    vHead.append(node('h3','',L('Estado del equipo','Survival Status','队伍生存状态')));
    if(run.squadShield>0)vHead.append(node('span','shop-shield-chip squad-shield','◈ '+L('Escudo ','Shield ','护心护盾 ')+fmtH(run.squadShield)));
    const hpBar=makeBar(L('Vida ent.','Trainer HP','训练家生命'),pips+' '+fmtH(run.squadHp)+' / '+fmtH(maxH),maxH>0?run.squadHp/maxH*100:0,'squad-hp');
    hpBar.classList.add('expedition-squad-hp');hpBar.dataset.squadHp=run.squadHp;
    const capBar=makeBar(L('Vida capitán','Captain HP','队长生命'),Math.ceil(cap.hp)+' / '+Math.ceil(cap.maxHp),cap.maxHp>0?cap.hp/cap.maxHp*100:0,'cap-hp');
    blkVital.append(vHead,hpBar,capBar);

    const blkPot=node('section','shop-rail-block');
    const pHead=node('div','shop-rail-head');
    pHead.append(node('h3','',L('Talentos activos','Active Talents','已激活潜能')));
    const potCountBtn=button(L('Talentos ','Talents ','潜能 ')+activeTalents.length,()=>G.TrainerTalentsUI?.openOwned?.(),'shop-pot-count-btn');
    pHead.append(potCountBtn);
    blkPot.append(pHead);
    if(activeTalents.length){
      if(activePot>=activeTalents.length)activePot=0;
      const orbRow=node('div','shop-pot-row'),detailBox=node('div','shop-pot-detail');
      const renderPotDetail=idx=>{
        const entry=activeTalents[idx],def=G.TrainerTalents.definition(entry.id,entry.enhanced);
        detailBox.replaceChildren();
        if(!def)return;
        const nameB=node('b','',G.TrainerTalents.local(def.name)+(entry.enhanced?' ★':'')+': ');
        detailBox.append(nameB,G.TrainerTalents.local(def.desc));
      };
      activeTalents.slice(0,10).forEach((entry,idx)=>{
        const def=G.TrainerTalents.definition(entry.id,entry.enhanced);
        const orb=button('',()=>{
          activePot=idx;
          for(const el of orbRow.children)el.classList.toggle('active',Number(el.dataset.potIdx)===idx);
          renderPotDetail(idx);
        },'shop-pot-orb'+(idx===activePot?' active':''));
        orb.dataset.potIdx=String(idx);
        orb.title=def?G.TrainerTalents.local(def.name):entry.id;
        const ballEl=node('span','talent-ball '+(def?.tier||'silver'));
        if(def?.tier==='master')ballEl.append(node('i','','M'));
        orb.append(ballEl);
        orbRow.append(orb);
      });
      renderPotDetail(activePot);
      blkPot.append(orbRow,detailBox);
    }else{
      blkPot.append(node('div','shop-pot-detail empty',L('Sube de nivel para desbloquear talentos.','Level up trainer to unlock talents.','升级训练家后解锁本局潜能。')));
    }

    rail.append(blkTrainer,blkMon,blkVital,blkPot);
    workspace.append(main,rail);
    box.append(workspace);

    return {root:box,topbar,titleGroup,workspace,main,stage,dock,dockLeft,dockRight,rail};
  }

  // Compatibility wrapper delegating to unified shell
  function room(run,title,image,desc,opts={}){
    const s=shell(run,{title,isFate:!!opts.isFate,eyebrow:opts.eyebrow,extraClasses:opts.extraClasses});
    return {root:s.root,nav:s.rail,main:s.stage,dock:s.dock,dockLeft:s.dockLeft,dockRight:s.dockRight,shell:s};
  }

  function reducedMotion(){
    return !!(G.Settings?.get?.('calm')||typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  }

  function pulseEl(selector,cls,delay=0,duration=460){
    if(typeof document==='undefined'||!document.querySelector)return;
    const runPulse=()=>{
      const el=document.querySelector(selector);
      if(!el?.classList)return;
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
      setTimeout(()=>el.classList?.remove?.(cls),duration);
    };
    if(delay>0)setTimeout(runPulse,delay);
    else runPulse();
  }

  function playRecruitFx(opts={}){
    if(typeof document==='undefined'||!document.body)return;
    const q=Math.max(1,Math.min(5,Number(opts.quality)||1));
    if(opts.cardSelector)pulseEl(opts.cardSelector,'shop-card-bought-fx',0,540);
    pulseEl('#journey-content .shop-gold-pill','shop-gold-pop',0,420);
    if(reducedMotion()){
      pulseEl('#journey-content .shop-squad-btn','shop-squad-pop',0,420);
      return;
    }
    const r=opts.rect;
    const cx=r&&r.width>0?r.left+r.width*0.5:(window.innerWidth||800)*0.5;
    const cy=r&&r.height>0?r.top+r.height*0.42:(window.innerHeight||600)*0.45;
    const squadEl=document.querySelector('#journey-content .shop-squad-btn');
    const sr=squadEl?.getBoundingClientRect?.();
    const tx=sr&&sr.width>0?(sr.left+sr.width*0.5-cx):220;
    const ty=sr&&sr.height>0?(sr.top+sr.height*0.5-cy):-240;

    const layer=node('div','recruit-buy-fx q-'+q+(opts.merged?' is-merge':''));
    layer.setAttribute('aria-hidden','true');
    layer.style.left=cx+'px';
    layer.style.top=cy+'px';

    const ring1=node('span','recruit-fx-ring');
    const ring2=node('span','recruit-fx-ring2');
    layer.append(ring1,ring2);

    const sparkCount=opts.merged?10:8;
    for(let i=0;i<sparkCount;i++){
      const ang=(Math.PI*2*i)/sparkCount+(i%2?0.18:-0.12);
      const dist=(opts.merged?84:68)+(i%3)*16;
      const sp=node('span','recruit-fx-spark');
      sp.style.setProperty('--sx',(Math.cos(ang)*dist).toFixed(1)+'px');
      sp.style.setProperty('--sy',(Math.sin(ang)*dist).toFixed(1)+'px');
      sp.style.setProperty('--sd',(i*22)+'ms');
      layer.append(sp);
    }

    const orb=node('span','recruit-fx-orb');
    orb.style.setProperty('--tx',tx.toFixed(1)+'px');
    orb.style.setProperty('--ty',ty.toFixed(1)+'px');
    orb.innerHTML=G.Icons?.html?G.Icons.html(opts.icon||'ball',26):'●';
    layer.append(orb);

    const labelText=opts.merged
      ?L('★ ¡Ascenso!','★ Star Up!','★ 合成升星！')
      :(opts.label||L('+1 Reclutado','+1 Recruited','+1 已入队'));
    const tag=node('span','recruit-fx-tag',labelText);
    layer.append(tag);

    document.body.append(layer);
    pulseEl('#journey-content .shop-squad-btn','shop-squad-pop',340,460);
    setTimeout(()=>layer.remove(),860);
  }

  function playItemBuyFx(opts={}){
    if(typeof document==='undefined'||!document.body)return;
    if(opts.cardSelector)pulseEl(opts.cardSelector,'shop-card-bought-fx',0,520);
    pulseEl('#journey-content .shop-gold-pill','shop-gold-pop',0,420);
    if(reducedMotion())return;
    const r=opts.rect;
    const cx=r&&r.width>0?r.left+r.width*0.5:(window.innerWidth||800)*0.5;
    const cy=r&&r.height>0?r.top+r.height*0.42:(window.innerHeight||600)*0.45;
    const layer=node('div','recruit-buy-fx q-4');
    layer.setAttribute('aria-hidden','true');
    layer.style.left=cx+'px';
    layer.style.top=cy+'px';
    layer.append(node('span','recruit-fx-ring'),node('span','recruit-fx-tag',L('¡Adquirido!','Acquired!','已获得！')));
    for(let i=0;i<6;i++){
      const ang=(Math.PI*2*i)/6;
      const sp=node('span','recruit-fx-spark');
      sp.style.setProperty('--sx',(Math.cos(ang)*58).toFixed(1)+'px');
      sp.style.setProperty('--sy',(Math.sin(ang)*58).toFixed(1)+'px');
      sp.style.setProperty('--sd',(i*20)+'ms');
      layer.append(sp);
    }
    document.body.append(layer);
    setTimeout(()=>layer.remove(),760);
  }

  return {shell,room,icon,node,button,cycleTypeBadge,playRecruitFx,playItemBuyFx};
})();
