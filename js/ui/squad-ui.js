/* A separate formation and companion-details page; combat opens a read-only paused view. */
G.SquadUI=(()=>{
  const $=id=>document.getElementById(id),T=s=>G.T(s),L=(es,en,zh)=>G.I18n.lang==='zh'?zh:G.I18n.lang==='en'?en:es;
  const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
  let selected=null,editable=false,done=null,last=0,stats=[],moves=[],health=null,drag=null,bondMode='types',bondRevision=-1;
  let rankQueue=[],rankTimer=0,rankOverlay=null,rankFocus=null,scrollState={board:0,warehouse:0},previewOverlay=null,previewReturnFocus=null,previewKeyHandler=null;
  let itemsOverlay=null,itemsReturnFocus=null,itemsKeyHandler=null;
  function rememberScroll(){const list=$('squad-list');if(!list)return;scrollState.board=list.querySelector('.squad-battle-scroll')?.scrollTop??scrollState.board;scrollState.warehouse=list.querySelector('.squad-warehouse-strip')?.scrollTop??scrollState.warehouse;}
  function clearRankUps(){clearTimeout(rankTimer);rankQueue=[];rankOverlay?.remove();rankOverlay=null;rankFocus=null;}
  function rankUp(before,after){rankQueue.push({before:{...before},after:{...after}});if(!rankOverlay)showNextRankUp();}
  function showNextRankUp(){
    clearTimeout(rankTimer);rankOverlay?.remove();rankOverlay=null;
    if(!rankQueue.length){const focus=rankFocus?.isConnected?rankFocus:$('journey-upgrade')||$('squad-close');focus?.focus({preventScroll:true});rankFocus=null;return;}
    const {before,after}=rankQueue.shift();if(!rankFocus)rankFocus=document.activeElement;
    G.Sprites?.preload?.([before.spriteDex||before.dex,after.spriteDex||after.dex],1500,!!(before.shiny||after.shiny));
    const overlay=node('div','squad-rankup'+(G.Settings?.get?.('calm')?' rankup-calm':''));overlay.id='squad-rankup';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label',L('¡Ascenso!','Star up!','升星成功'));overlay.setAttribute('translate','no');overlay.dataset.rank=after.rank;overlay.dataset.dex=after.dex;
    const card=node('section','squad-rankup-card');card.append(node('small','',L('UN NUEVO PASO','A NEW MILESTONE','伙伴成长时刻')),node('h2','',L('¡Ascenso!','Star up!','升星成功')));
    const art=node('div','squad-rankup-art'),oldArt=node('div','rankup-before'),newArt=node('div','rankup-after'),ring=node('i','rankup-ring'),burst=node('i','rankup-burst');
    ring.setAttribute('aria-hidden','true');burst.setAttribute('aria-hidden','true');
    oldArt.append(portrait(before,150));newArt.append(portrait(after,150));art.append(ring,burst,oldArt,newArt);
    card.append(art,node('strong','rankup-stars','★'.repeat(after.rank)),node('b','rankup-name',T(after.name)),node('p','',T(before.name)+' '+('★'.repeat(before.rank))+' → '+T(after.name)+' '+('★'.repeat(after.rank))));
    const skip=button(L('Continuar','Continue','继续'),showNextRankUp,'btn gold');skip.dataset.sfx='none';card.append(skip);overlay.append(card);document.body.append(overlay);rankOverlay=overlay;G.UI?.tick?.(0);G.Audio.sfx('levelup');skip.focus({preventScroll:true});
    overlay.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();showNextRankUp();}else if(e.key==='Tab'){e.preventDefault();skip.focus();}};
    rankTimer=setTimeout(showNextRankUp,2400);
  }
  const isOpen=()=>G.UI.isOpen('scr-squad');
  const leader=()=>G.Expedition.run?.captain;
  const all=()=>[leader(),...G.Squad.roster].filter(Boolean);
  const id=p=>p.isSquadMember?String(p.squadId):'captain';
  const deployed=p=>G.Squad.actors().includes(p);
  const canEdit=()=>editable&&(['route','shop','loot','wild','rest','item-shop','peddler','training'].includes(G.Expedition.phase)||!!G.Expedition.phase?.startsWith('fate-'));
  function status(p){return p===leader()?L('Capitán','Captain','队长'):!deployed(p)?L('Suplente','Reserve','候补'):p.dead?L('Caído · rasgo inactivo','Fainted · trait inactive','已倒下 · 特性暂停'):L('En formación','Deployed','已上阵');}
  function button(text,fn,cls='btn'){const b=node('button',cls,text);b.type='button';b.onclick=fn;return b;}
  function portrait(p,size){const canvas=node('canvas');canvas.width=canvas.height=size;const view=G.UI.sprite(canvas,p.spriteDex||p.dex,{scale:3,hero:true,shiny:!!p.shiny,lively:false,anim:'Walk'});if(p.dead){view.a.play('Faint',{hold:true});canvas.style.filter='grayscale(1)';}canvas.setAttribute('aria-hidden','true');return canvas;}
  function init(){const b=$('squad-open');b.innerHTML=G.Icons.html('friends',24)+'<kbd>E</kbd>';b.title=b.ariaLabel=L('Ver equipo','View squad','查看小队');b.onclick=()=>G.Game.toggleSquad();}
  function show(options={}){scrollState={board:0,warehouse:0};editable=!!options.editable;done=options.onClose||null;selected=null;render();G.UI.show('scr-squad');$('squad-close').focus();last=performance.now();}
  const detailsOpen=()=>!!$('squad-member-dialog')&&!$('squad-member-dialog').classList.contains('hidden');
  const previewOpen=()=>!!previewOverlay&&previewOverlay.isConnected;
  const itemsModalOpen=()=>!!itemsOverlay&&itemsOverlay.isConnected;
  function closeCandidateDetail(focus=true){
    if(previewKeyHandler){removeEventListener('keydown',previewKeyHandler,true);previewKeyHandler=null;}
    if(previewOverlay){previewOverlay.remove();previewOverlay=null;}
    const rf=previewReturnFocus;previewReturnFocus=null;
    if(focus&&rf?.isConnected)rf.focus({preventScroll:true});
  }
  function closeItemsModal(focus=true){
    if(itemsKeyHandler){removeEventListener('keydown',itemsKeyHandler,true);itemsKeyHandler=null;}
    if(itemsOverlay){itemsOverlay.remove();itemsOverlay=null;}
    const rf=itemsReturnFocus;itemsReturnFocus=null;
    if(focus&&rf?.isConnected)rf.focus({preventScroll:true});
  }
  function closeDetails(focus=true){if(!detailsOpen())return;$('squad-member-dialog').classList.add('hidden');if(focus&&selected)$('squad-list').querySelector('[data-squad-select="'+id(selected)+'"]')?.focus();}
  function back(){if(previewOpen())closeCandidateDetail();else if(itemsModalOpen())closeItemsModal();else if(G.Expedition?.poolModalOpen?.())G.Expedition.closePoolModal();else if(detailsOpen())closeDetails();else close();}
  function close(){if(!isOpen())return;drag?.destroy();drag=null;closeCandidateDetail(false);closeItemsModal(false);G.Expedition?.closePoolModal?.();closeDetails(false);G.UI.hide('scr-squad');const cb=done;done=null;cb?.();}
  function collectRunItems(){
    const cap=leader(),raw=cap?.specialItems||{},items=[];
    let totalStacks=0;
    for(const [itemId,n]of Object.entries(raw)){
      const count=Math.max(0,Math.floor(Number(n)||0));
      const def=G.Items?.BY?.[itemId];
      if(!count||!def)continue;
      totalStacks+=count;
      const tags=G.Items.tagsOf?.(itemId)||[];
      items.push({
        id:itemId,
        def,
        count,
        name:T(def.name),
        desc:T(def.desc),
        tags,
        tagLabels:tags.map(k=>G.Items.tagLabel?G.Items.tagLabel(k):k),
        unique:def.infinite===false,
        boss:!!def.boss
      });
    }
    items.sort((a,b)=>Number(b.unique)-Number(a.unique)||Number(b.boss)-Number(a.boss)||b.count-a.count||a.name.localeCompare(b.name));
    const noItems=!!(G.LeaderAbilities?.active?.()&&G.LeaderAbilities?.profile?.()?.noItems);
    return {items,totalStacks,distinctCount:items.length,specTokens:Math.max(0,cap?.specTokens||0),bonds:Math.max(0,cap?.bonds||0),noItems};
  }
  function openItemsModal(returnFocus=null){
    closeItemsModal(false);
    itemsReturnFocus=returnFocus||document.activeElement;
    const data=collectRunItems();
    let kindFilter='all',tagFilter='all',query='';
    const overlay=node('div','pool-modal-overlay squad-items-overlay');
    overlay.id='squad-items-modal';
    overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
    overlay.setAttribute('aria-labelledby','squad-items-heading');overlay.setAttribute('translate','no');
    const dialog=node('section','pool-modal-card squad-items-card');

    const head=node('header','pool-modal-head');
    const headLeft=node('div');
    headLeft.append(node('small','journey-eyebrow',L('INVENTARIO DE LA PARTIDA','RUN INVENTORY','本局道具一览')));
    const h2=node('h2','',L('Objetos especiales','Held special items','持有道具'));
    h2.id='squad-items-heading';
    headLeft.append(h2);
    const pills=node('div','squad-items-head-pills');
    pills.append(node('span','squad-items-stat-pill',L(`${data.distinctCount} tipos · ${data.totalStacks} en total`,`${data.distinctCount} types · ${data.totalStacks} total`,`共 ${data.distinctCount} 种 · 累计 ${data.totalStacks} 件`)));
    if(data.specTokens>0)pills.append(node('span','squad-items-stat-pill is-accent',L('MT Especialización','Mastery TM','专精学习器')+' ×'+data.specTokens));
    if(data.bonds>0)pills.append(node('span','squad-items-stat-pill is-accent',L('Enlazador','Linker','招式连结器')+' ×'+data.bonds));
    if(data.noItems)pills.append(node('span','squad-items-stat-pill is-warn',L('Efectos anulados por el líder','Item effects suppressed by leader','受队长特性影响，道具效果暂不生效')));
    headLeft.append(pills);
    const closeBtn=button('×',()=>closeItemsModal(),'btn small pool-modal-close');
    closeBtn.id='squad-items-close';closeBtn.setAttribute('aria-label',L('Cerrar','Close','关闭'));
    head.append(headLeft,closeBtn);
    dialog.append(head);

    const grid=node('div','squad-items-grid');
    const summaryBar=node('div','pool-modal-summary');

    if(data.items.length){
      const filters=node('div','squad-items-filters');
      const kindSel=node('select');kindSel.dataset.itemsFilter='kind';kindSel.setAttribute('aria-label',L('Filtrar por categoría','Filter by category','按分类筛选'));
      kindSel.append(
        new Option(L('Todas las categorías','All categories','全部分类'),'all'),
        new Option(L('Únicos','Unique','唯一特殊道具'),'unique'),
        new Option(L('De jefe','Boss','首领道具'),'boss'),
        new Option(L('Acumulables','Stackable','可叠加道具'),'stackable')
      );
      const tagSel=node('select');tagSel.dataset.itemsFilter='tag';tagSel.setAttribute('aria-label',L('Filtrar por etiqueta','Filter by tag','按标签筛选'));
      tagSel.append(new Option(L('Todas las etiquetas','All tags','全部标签'),'all'));
      const presentTags=[...new Set(data.items.flatMap(it=>it.tags))].sort((a,b)=>(G.Items.tagLabel?.(a)||a).localeCompare(G.Items.tagLabel?.(b)||b));
      for(const tk of presentTags)tagSel.append(new Option(G.Items.tagLabel?.(tk)||tk,tk));
      const searchInput=node('input');searchInput.type='search';searchInput.dataset.itemsFilter='query';
      searchInput.placeholder=L('Buscar por nombre, efecto o etiqueta','Search name, effect or tag','搜索道具名称、效果或标签');
      searchInput.setAttribute('aria-label',searchInput.placeholder);
      const resetBtn=button(L('Limpiar','Reset','重置'),()=>{
        kindFilter='all';tagFilter='all';query='';
        kindSel.value='all';tagSel.value='all';searchInput.value='';
        renderItems();
      },'btn small pool-reset-btn');
      filters.append(kindSel,tagSel,searchInput,resetBtn);
      dialog.append(filters,summaryBar,grid);

      function renderItems(){
        const q=query.trim().toLowerCase();
        const matched=data.items.filter(it=>{
          if(kindFilter==='unique'&&!it.unique)return false;
          if(kindFilter==='boss'&&!it.boss)return false;
          if(kindFilter==='stackable'&&(it.unique||it.boss))return false;
          if(tagFilter!=='all'&&!it.tags.includes(tagFilter))return false;
          if(q&&!it.name.toLowerCase().includes(q)&&!it.desc.toLowerCase().includes(q)&&!it.tagLabels.some(l=>l.toLowerCase().includes(q)))return false;
          return true;
        });
        resetBtn.disabled=kindFilter==='all'&&tagFilter==='all'&&!q;
        summaryBar.textContent=L(`Mostrando ${matched.length} de ${data.items.length} objetos especiales`,`Showing ${matched.length} of ${data.items.length} special items`,`显示 ${matched.length} / ${data.items.length} 种特殊道具`);
        grid.replaceChildren();
        if(!matched.length){
          grid.append(node('p','pool-modal-empty',L('Ningún objeto coincide con los filtros actuales.','No held items match the current filters.','没有符合筛选条件的持有道具。')));
          return;
        }
        for(const it of matched){
          const card=node('article','squad-item-card'+(it.unique?' is-unique':'')+(it.boss?' is-boss':''));
          card.dataset.itemId=it.id;
          const icoWrap=node('div','squad-item-ico');
          icoWrap.innerHTML=G.Icons?.html?G.Icons.html(G.Items.icon(it.id),36):'';
          const info=node('div','squad-item-info');
          const top=node('div','squad-item-head');
          const badges=node('div','squad-item-badges');
          if(it.count>1)badges.append(node('span','squad-item-badge is-count','×'+it.count));
          if(it.unique)badges.append(node('span','squad-item-badge is-unique',L('Único','Unique','唯一')));
          if(it.boss)badges.append(node('span','squad-item-badge is-boss',L('Jefe','Boss','首领')));
          top.append(node('h4','',it.name),badges);
          info.append(top);
          if(it.tagLabels.length){
            const tagsEl=node('div','squad-item-tags');
            for(const lbl of it.tagLabels)tagsEl.append(node('span','',lbl));
            info.append(tagsEl);
          }
          info.append(node('p','squad-item-desc',it.desc));
          card.append(icoWrap,info);
          grid.append(card);
        }
      }
      kindSel.onchange=()=>{kindFilter=kindSel.value;renderItems();};
      tagSel.onchange=()=>{tagFilter=tagSel.value;renderItems();};
      searchInput.oninput=()=>{query=searchInput.value;renderItems();};
      renderItems();
    }else{
      grid.append(node('p','pool-modal-empty',L('Aún no has obtenido objetos especiales en esta partida. Consíguelos en cofres, eventos o la tienda de objetos.','No special items obtained in this run yet. Find them in battle chests, events, or the item shop.','本局尚未获得特殊道具，可通过战斗宝箱、事件与道具商店获取。')));
      dialog.append(grid);
    }

    overlay.append(dialog);
    document.body.append(overlay);
    itemsOverlay=overlay;
    overlay.onclick=e=>{if(e.target===overlay)closeItemsModal();};
    itemsKeyHandler=e=>{
      if(itemsOverlay!==overlay)return;
      if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeItemsModal();}
    };
    addEventListener('keydown',itemsKeyHandler,true);
    closeBtn.focus({preventScroll:true});
    return true;
  }
  function render(){
    rememberScroll();drag?.destroy();$('squad-member-dialog')?.remove();const root=$('squad-content');root.replaceChildren();
    const header=node('header','squad-header'),heading=node('div');heading.append(node('small','journey-eyebrow','TEAM FORMATION'),node('h2','',L('Formación del equipo','Squad formation','队伍组建')));
    const closeButton=button('←',close,'btn squad-back-btn');closeButton.id='squad-close';closeButton.setAttribute('aria-label',L('Volver','Back','返回'));
    const wallet=node('div','squad-wallet');wallet.append(node('span','',L('Oro','Gold','局内金币')+' '+G.Economy.formatGold(G.Expedition.run.gold)),node('span','',T('Gemas de habilidad')+' '+(G.DB.save.abilityGems||0)));header.append(closeButton,heading,wallet);root.append(header);
    root.append(G.Expedition.progressPanel());
    const bar=node('div','squad-mode');bar.append(node('b','',(G.Squad.deployed().length+1)+' / '+G.Squad.capacity+' · '+L('Plazas','Squad limit','编队上限')));
    if(G.Expedition?.openPoolModal&&G.Expedition.run?.gens?.length){
      const poolBtn=button(L('Pokémon de esta partida','Run Pokémon pool','本局宝可梦'),()=>G.Expedition.openPoolModal(G.Expedition.run.gens,poolBtn),'btn small squad-pool-btn');
      poolBtn.id='squad-pool-btn';poolBtn.dataset.squadPoolBtn='true';
      bar.append(poolBtn);
    }
    const heldCount=collectRunItems().totalStacks;
    const itemsBtn=button('',()=>openItemsModal(itemsBtn),'btn small squad-items-btn');
    itemsBtn.id='squad-items-btn';itemsBtn.dataset.squadItemsBtn='true';
    itemsBtn.append(node('span','',L('Objetos','Held items','持有道具')),node('b','squad-items-count',String(heldCount)));
    bar.append(itemsBtn);root.append(bar);
    const list=node('div','squad-formation-surface');list.id='squad-list';root.append(list);renderList();
    drag=G.ReorderGrid.bind(list,{enabled:()=>canEdit()&&!detailsOpen(),onDrop:(key,drop)=>{
      const p=G.Squad.roster.find(p=>id(p)===key);if(!p||!canEdit())return;let changed=false;
      if(drop.startsWith('slot:'))changed=G.Squad.place(p,Number(drop.slice(5)));
      else if(drop==='bench')changed=G.Squad.bench(p);
      else if(drop==='release'){releaseMember(p,false,$('squad-release-slot'));return;}
      else if(drop.startsWith('unit:'))changed=G.Squad.swap(p,G.Squad.roster.find(q=>id(q)===drop.slice(5)));
      if(changed){renderList();bar.firstChild.textContent=(G.Squad.deployed().length+1)+' / '+G.Squad.capacity+' · '+L('Plazas','Squad limit','编队上限');}
    }});
  }
  function playReleaseGoldFx(amount,origin){
    if(!(amount>0)||typeof document==='undefined')return;
    G.Audio?.sfx?.('coin');
    const walletGold=document.querySelector('.squad-wallet > span:first-child');
    if(walletGold){walletGold.classList.remove('squad-wallet-pop');void walletGold.offsetWidth;walletGold.classList.add('squad-wallet-pop');}
    const calm=!!G.Settings?.get?.('calm')||matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const x=origin?.x??innerWidth*.5,y=origin?.y??innerHeight*.5;
    const layer=node('div','release-gold-fx');layer.setAttribute('aria-hidden','true');
    const badge=node('div','release-gold-pop');
    badge.style.left=x+'px';badge.style.top=y+'px';
    badge.innerHTML=(G.Icons?.html?G.Icons.html('coin',18):'🪙')+'<span>+'+G.Economy.formatGold(amount)+' G</span>';
    layer.append(badge);
    if(!calm){
      const wr=walletGold?.getBoundingClientRect?.();
      const tx=wr?wr.left+wr.width*.5:x,ty=wr?wr.top+wr.height*.5:Math.max(24,y-110);
      const count=Math.min(7,Math.max(5,amount+4));
      for(let i=0;i<count;i++){
        const spark=node('span','release-gold-coin');
        const ang=(Math.PI*2*i)/count+(Math.random()-.5)*.45,rad=22+Math.random()*28;
        spark.style.left=x+'px';spark.style.top=y+'px';
        spark.style.setProperty('--bx',Math.round(Math.cos(ang)*rad)+'px');
        spark.style.setProperty('--by',Math.round(Math.sin(ang)*rad)+'px');
        spark.style.setProperty('--tx',Math.round(tx-x+(Math.random()-.5)*14)+'px');
        spark.style.setProperty('--ty',Math.round(ty-y+(Math.random()-.5)*10)+'px');
        spark.style.animationDelay=(i*28)+'ms';
        layer.append(spark);
      }
    }
    document.body.append(layer);
    setTimeout(()=>layer.remove(),920);
  }
  function releaseMember(p,ask=true,anchor=null){
    if(!canEdit()||!G.Squad.roster.includes(p))return false;
    if(ask&&G.Expedition.phase!=='loot'&&!confirm(L('¿Liberar a este compañero? No podrás recuperarlo.','Release this companion? This cannot be undone.','确定放生这位伙伴吗？本次远征中无法找回。')))return false;
    const earned=G.Expedition.run.unitPool?.sellValue(p)||0;
    const el=anchor||$('squad-release')||$('squad-release-slot');
    const rect=el?.getBoundingClientRect?.();
    const origin=rect&&rect.width?{x:rect.left+rect.width*.5,y:rect.top+rect.height*.5}:null;
    if(!G.Squad.release(p))return false;closeDetails(false);selected=null;render();
    playReleaseGoldFx(earned,origin);
    G.UI.toast(L('Compañero liberado','Companion released','已放生伙伴')+' · '+T(p.mon.name)+(earned?' (+'+G.Economy.formatGold(earned)+' G)':''));return true;
  }
  function choose(p){
    selected=p;for(const e of $('squad-list').querySelectorAll('[data-squad-select]')){const on=e.dataset.squadSelect===id(p);e.classList.toggle('selected',on);e.setAttribute('aria-pressed',on);}
    let modal=$('squad-member-dialog');if(!modal){modal=node('div','squad-modal hidden');modal.id='squad-member-dialog';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label',L('Ficha del compañero','Companion details','宝可梦详情'));const detail=node('article','squad-detail');detail.id='squad-detail';modal.append(detail);$('scr-squad').append(modal);modal.onclick=e=>{if(e.target===modal)closeDetails();};}
    renderDetails();modal.classList.remove('hidden');$('squad-member-close').focus();
  }
  function unit(p,bench=false){
    const article=node('div','squad-unit squad-card'+(bench?' squad-bench-card':'')+(p.dead?' fainted':'')+(p===leader()?' captain':'')+(p.transcendent?' is-transcendent':''));article.style.setProperty('--unit-color',G.U.TYPE_COLOR[p.mon.types[0]]||'#67b9ec');article.style.setProperty('--quality-color',G.ExpeditionQuality.color(p));article.dataset.quality=G.ExpeditionQuality.quality(p);article.dataset.cardLang=G.I18n.lang;
    if(p.transcendent)article.append(node('span','squad-transcendent-pill','✦ '+L('Trascendente','Transcendent','超凡')));
    if(p.isSquadMember){article.dataset.dragKey=id(p);if(bench)article.dataset.squadDrop='unit:'+id(p);}
    const pick=button('',()=>choose(p),'squad-pick'+(p===selected?' selected':''));pick.dataset.squadSelect=id(p);pick.setAttribute('aria-pressed',String(p===selected));
    let dpText='';
    if(p.isSquadMember){
      const dpVal=G.PlayerStats?.dp?.(p);
      const dpRow=node('span','squad-card-dp'+(dpVal==null?' is-none':''));
      dpRow.dataset.dp=dpVal==null?'':String(dpVal);
      dpRow.title=L('DP = ataque combinado (65%/35%) × multiplicador ÷ recarga','DP = blended attack (65%/35%) × power ÷ cooldown','DP = 混合双攻倍率（主65%+副35%）× 技能倍率 ÷ 技能冷却');
      dpRow.append(node('span','dp-label','DP'),node('b','dp-val',dpVal==null?'—':String(dpVal)));
      pick.append(dpRow);
      dpText=' · DP '+(dpVal==null?'—':dpVal);
    }
    const art=node('span','squad-unit-art');art.append(portrait(p,bench?64:100));art.style.setProperty('--hp',Math.max(0,p.hp/p.maxHp)*100+'%');
    const name=node('b','squad-unit-name',T(p.mon.name)),rank=node('strong','squad-unit-rank','★'.repeat(p.isSquadMember?p.rank:p.trainerRank||1));rank.dataset.stars=p.isSquadMember?p.rank:p.trainerRank||1;rank.setAttribute('aria-label',rank.textContent);
    const identity=node('span','squad-card-identity');name.title=T(p.mon.name);
    if(bench){
      const headRow=node('span','squad-warehouse-head');
      headRow.append(name,rank);
      identity.append(art,headRow);
    }else{
      identity.append(art,name);
    }
    const info=node('span','squad-card-info'),top=node('span','squad-card-top'),types=node('span','squad-card-types');types.title=p.mon.types.map(t=>T(G.U.TYPE_NAME[t])).join(' / ');for(const type of p.mon.types){const chip=node('span','squad-card-type');chip.innerHTML=G.Icons.html('type:'+type,14);chip.append(node('span','',T(G.U.TYPE_NAME[type])));types.append(chip);}
    if(bench)top.append(types);else top.append(types,rank);const tags=node('span','squad-card-tags');for(const kind of new Set(p.moves.map(m=>G.SquadBonds.group(m.kind)))){const chip=node('span','squad-card-tag skill',G.SquadBonds.label(kind));chip.dataset.tagCategory='skill';tags.append(chip);}info.append(top,tags);pick.append(identity,info);pick.setAttribute('aria-label',T(p.mon.name)+dpText+' · '+rank.textContent+' · '+types.title+' · '+tags.textContent);article.append(pick);article.onclick=e=>{if(!e.target.closest('button,.squad-drag-handle'))choose(p);};if(p===leader())article.append(node('small','squad-captain-label',L('Capitán','Captain','队长')));
    if(p.isSquadMember&&canEdit()){const grip=node('span','squad-drag-handle','⠿');grip.title=L('Arrastrar','Drag to move','拖动调整位置');grip.setAttribute('aria-label',grip.title);article.append(grip);}return article;
  }
  function renderList(){
    rememberScroll();const list=$('squad-list');list.replaceChildren();
    if(canEdit()){
      const release=node('div','squad-release-slot');
      release.id='squad-release-slot';
      release.dataset.squadDrop='release';
      release.setAttribute('aria-label',L('Arrastra aquí para liberar','Drag here to release','拖入此处放生伙伴'));
      release.append(node('span','squad-release-mark','↗'),node('b','',L('Liberar','Release','放生')),node('small','',L('Arrastra aquí (+1G)','Drop here (+1G)','拖入伙伴 (+1G)')));
      list.append(release);
    }
    const board=node('section','squad-field-panel');board.append(node('h3','',L('Equipo de combate','Battle squad','出战队伍')));
    const viewport=node('div','squad-battle-scroll');viewport.setAttribute('role','region');viewport.setAttribute('aria-label',L('Formación desplazable','Scrollable formation','可滚动出战队列'));viewport.tabIndex=0;
    const grid=node('div','squad-battle-grid'),capacity=G.Squad.capacity,columns=Math.min(capacity,innerWidth<=760?2:innerWidth<1100?3:5),rows=Math.ceil(capacity/columns);grid.style.setProperty('--squad-columns',columns);grid.style.setProperty('--squad-rows',rows);grid.dataset.rows=rows;
    const line=document.createElementNS('http://www.w3.org/2000/svg','svg');line.setAttribute('viewBox','0 0 '+(columns*160)+' '+(rows*260));line.setAttribute('preserveAspectRatio','none');line.setAttribute('class','squad-snake-path');line.setAttribute('aria-hidden','true');let path='M80 130';for(let row=0;row<rows;row++){const end=row%2?80:(columns-.5)*160;path+=' H'+end;if(row<rows-1)path+=' V'+((row+1)*260+130);}line.innerHTML='<path d="'+path+'" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="3 13" stroke-linecap="round"/>';grid.append(line);
    const formation=G.Squad.formation;
    for(let n=0;n<G.Squad.capacity;n++){
      const locked=n>=G.Squad.capacity,slot=node('div','squad-field-slot'+(locked?' locked':''));slot.style.gridRow=String(Math.floor(n/columns)+1);slot.style.gridColumn=String(Math.floor(n/columns)%2?columns-n%columns:n%columns+1);slot.dataset.squadDrop=n===0||locked?'locked':'slot:'+(n-1);slot.dataset.slot=n;
      const p=n===0?leader():formation[n-1];if(p)slot.append(unit(p));else{const empty=node('div','squad-vacancy');empty.append(node('b','',locked?'◇':'+'),node('small','',locked?L('Cerrado','Locked','未解锁'):L('Plaza libre','Open slot','空位')));slot.append(empty);}
      slot.append(node('small','squad-slot-number',String(n+1)));grid.append(slot);
    }
    viewport.append(grid);board.append(viewport);list.append(board);viewport.scrollTop=scrollState.board;
    const bonds=node('aside','squad-bonds');bonds.id='squad-bonds';list.append(bonds);renderBonds();
    const warehouse=node('section','squad-warehouse');
    const eggs=G.Squad.mysteryEggs?G.Squad.mysteryEggs():[];
    const usedReserve=G.Squad.reserveUsed?G.Squad.reserveUsed():(G.Squad.reserves().length+eggs.length);
    const label=node('div','squad-warehouse-label');label.append(node('h3','',L('Reserva de compañeros','Companion reserves','候补仓库')+' '+usedReserve+' / '+G.Squad.RESERVE_LIMIT));
    warehouse.append(label);
    const strip=node('div','squad-warehouse-strip'),reserve=G.Squad.reserves();strip.dataset.squadDrop='bench';strip.style.setProperty('--reserve-rows',Math.max(1,Math.ceil(G.Squad.RESERVE_LIMIT/2)));
    const benchItems=[...reserve.map(p=>({kind:'mon',p})),...eggs.map(egg=>({kind:'egg',egg}))];
    for(let i=0;i<G.Squad.RESERVE_LIMIT;i++){
      const slot=node('div','squad-reserve-slot');slot.dataset.squadDrop='bench';slot.dataset.reserveSlot=i;
      const entry=benchItems[i];
      if(entry?.kind==='mon')slot.append(unit(entry.p,true));
      else if(entry?.kind==='egg'){
        const eg=entry.egg;
        const card=node('div','squad-unit squad-card squad-bench-card squad-megg-card');
        card.dataset.mysteryEgg=eg.id;
        card.style.setProperty('--egg-hue',String(eg.hue||260));
        card.append(
          node('div','squad-megg-ico','🥚'),
          node('b','squad-unit-name',L('Huevo misterioso','Mystery Egg','神秘的蛋')),
          node('span','squad-megg-days',L(`Faltan ${eg.daysLeft}d`,`${eg.daysLeft}d left`,`剩余 ${eg.daysLeft} 天`))
        );
        if(canEdit()){
          const relBtn=button(L('Soltar +5G','Release +5G','放生 +5G'),e=>{
            e.stopPropagation();
            const rect=relBtn.getBoundingClientRect?.();
            const earned=G.Squad.releaseMysteryEgg(eg.id);
            if(earned){render();playReleaseGoldFx(earned,rect?{x:rect.left+rect.width/2,y:rect.top+rect.height/2}:null);}
          },'btn small squad-megg-release');
          card.append(relBtn);
        }
        slot.append(card);
      }else slot.append(node('div','squad-bench-empty','+ '+L('Reserva','Reserve','候补空位')));
      strip.append(slot);
    }warehouse.append(strip);list.append(warehouse);strip.scrollTop=scrollState.warehouse;
    const finish=node('div','squad-finish');finish.append(button(canEdit()?L('Formación lista','Formation ready','完成编队'):L('Volver al combate','Return to battle','返回战斗'),close,'btn gold'));list.append(finish);
  }
  function renderBonds(){
    G.SquadBonds?.refresh();G.SpecialBonds?.refresh?.();bondRevision=G.SquadBonds?.revision??-1;
    if(bondMode!=='special'&&bondMode!=='talents'&&!(G.LeagueRank?.allows(bondMode)??true))bondMode='skill';
    const box=$('squad-bonds'),previous=box.dataset.mode===bondMode?(box.querySelector('.squad-bond-rows')?.scrollTop||0):0;box.dataset.mode=bondMode;box.replaceChildren();box.append(node('h3','',L('Etiquetas del equipo','Squad tags','小队标签')));
    const tabs=node('div','squad-bond-tabs');for(const [key,name]of [['types',L('Tipo','Type','属性')],['skill',L('Oficio','Class','职业')],['special',L('Especiales','Special','特殊羁绊')],['talents',L('Potenciales','Talents','潜能')]].filter(([key])=>key==='special'||key==='talents'||(G.LeagueRank?.allows(key)??true))){const b=button(name,()=>{bondMode=key;renderBonds();},'squad-bond-tab'+(bondMode===key?' on':''));tabs.append(b);}box.append(tabs);
    if(bondMode==='talents'){box.append(G.TrainerTalentsUI.ownedPanel(G.Expedition.run));return;}
    if(bondMode==='special'){
      const teamRoots=new Set([leader(),...G.Squad.roster].filter(Boolean).map(p=>G.SpecialBonds?.rootOf?.(p)).filter(Boolean));
      const pool=(G.SpecialBonds?.LIST?.()||G.SPECIAL_BONDS||[]).filter(b=>b.families.some(f=>teamRoots.has(f)));
      G.Sprites?.preload?.([...new Set(pool.flatMap(b=>b.families))],5000,false);
      const rows=node('div','squad-bond-rows');
      const items=pool.map(b=>G.SpecialBonds.statusFor(b)).sort((a,b)=>Number(b.active)-Number(a.active)||b.count-a.count||a.need-b.need);
      const genAccents={1:'#e06b5c',2:'#e2b24e',3:'#56c69c',4:'#7da8ff',5:'#9fb0c8',6:'#d978c8',7:'#ff9654',8:'#d4687d',9:'#9b72ff'};
      const catAccents={combat:'#64a8ff',econ:'#ffd257',hybrid:'#d684ff'};
      for(const st of items){
        const b=st.bond,title=b.name[G.I18n.lang]||b.name.en||b.id,desc=b.desc[G.I18n.lang]||b.desc.en||'';
        const row=node('div','squad-bond-row squad-special-row'+(st.active?' active':''));
        row.dataset.specialBond=b.id;
        row.dataset.bondCat=b.category||'combat';
        row.style.setProperty('--bond-accent',genAccents[b.gen]||catAccents[b.category]||'#7ca8ff');
        row.style.setProperty('--bond-accent-2',catAccents[b.category]||'#ffd257');
        row.append(node('b','',title),node('span','',st.count+' / '+st.need));
        const memRow=node('div','squad-special-members');
        for(const r of b.families){
          const has=st.present.includes(r),mon=G.DEX_BY?.[r],monName=T(mon?.name||String(r));
          const slot=node('span','squad-special-icon'+(has?' owned':' missing'));
          slot.title=monName;slot.setAttribute('aria-label',monName+(has?L(' (en equipo)',' (deployed)','（已上阵）'):''));
          slot.dataset.dex=r;
          slot.append(G.UI.spriteCanvas(r,34,34,{portrait:true,static:true,shadow:false}));
          if(has)slot.append(node('i','squad-special-check','✓'));
          memRow.append(slot);
        }
        row.append(memRow,node('p','squad-bond-effect '+(st.active?'is-met':'is-unmet'),desc));
        rows.append(row);
      }
      if(!items.length)rows.append(node('p','note',L('Sin vínculos especiales','No Special Bonds','暂无特殊羁绊')));
      box.append(rows);
      rows.scrollTop=previous;
      return;
    }
    G.SquadBonds?.refresh();const labels=new Map();
    for(const p of G.Squad.actors()){const t=G.Squad.tags(p),values=bondMode==='types'?t.types.map(id=>[id,T(G.U.TYPE_NAME[id])]):p.moves.map(m=>[G.SquadBonds.group(m.kind),G.SquadBonds.label(m.kind)]);for(const [id,name]of values)labels.set(id,name);}

    const skillColors={projectile:'#5ab8ff',melee:'#ff7a64',beam:'#c285ff',chain:'#ffd456',area:'#ff9b4a',bloom:'#ff78c4',orbit:'#65e8c2',summon:'#8bd65c',buff:'#7ce0ff'};
    const fillParts=(el,parts)=>{for(const part of parts||[]){if(part.scaled){el.append(node('span','bond-scale-val',part.text));}else{el.append(document.createTextNode(part.text));}}return el;};
    const rows=node('div','squad-bond-rows');for(const [id,name]of [...labels].sort((a,b)=>(G.SquadBonds?.count(bondMode,b[0])||0)-(G.SquadBonds?.count(bondMode,a[0])||0))){
      const count=G.SquadBonds?.count(bondMode,id)||0,isType=bondMode==='types'&&G.TypeBondDefs?.BY[id],designed=isType||bondMode==='skill'&&G.SquadBonds?.KINDS.includes(id),s=isType?G.TypeBonds.state(id):designed?G.SquadBonds.state(id):null,row=node('div','squad-bond-row'+(s?.tier?' active':''));row.dataset.bond=id;
      const accent=bondMode==='types'?(G.U.TYPE_COLOR[id]||'#65b4ff'):(skillColors[id]||'#65b4ff');
      row.style.setProperty('--bond-accent',accent);
      row.append(node('b','',name),node('span','',count+(designed?' / '+(isType?(count<3?3:6):(G.SquadBonds?.thresholds?(([t1,t2])=>count<t1?t1:t2)(G.SquadBonds.thresholds(id)):(count<3?3:id==='buff'?5:G.EconomyConfig.classBonds.thresholds[1]))):'')),node('small','squad-bond-stack',Number((G.SquadBonds?.layer(bondMode,id)??0).toFixed(1))+L(' c',' stacks','层')));
      if(isType&&isType.tiers){
        const tierList=node('div','squad-bond-tiers');
        const lang=G.I18n.lang;
        isType.tiers.forEach((t,idx)=>{
          const met=count>=t.threshold;
          const item=node('div','squad-bond-tier '+(met?'met':'unmet'));
          const descP=node('p','tier-desc');
          const parts=G.TypeBondDefs.tierParts?.(id,idx,s.level,lang);
          if(parts?.length)fillParts(descP,parts);
          else descP.textContent=t.desc[lang]||t.desc.en;
          item.append(node('span','tier-req',t.threshold+L('','+','人')),descP);
          tierList.append(item);
        });
        row.append(tierList);
      }else if(bondMode==='skill'&&G.SquadBonds?.tiersFor){
        const tiers=G.SquadBonds.tiersFor(id);
        if(tiers.length){
          const tierList=node('div','squad-bond-tiers');
          for(const t of tiers){
            const item=node('div','squad-bond-tier '+(t.active?'met':'unmet'));
            const descP=node('p','tier-desc');
            if(t.parts?.length)fillParts(descP,t.parts);
            else descP.textContent=t.text;
            item.append(node('span','tier-req',t.threshold+L('','+','人')),descP);
            tierList.append(item);
          }
          row.append(tierList);
        }else row.append(node('p','squad-bond-effect',G.SquadBonds.description(id)));
      }else if(designed||bondMode==='skill')row.append(node('p','squad-bond-effect',isType?(isType.description[G.I18n.lang]||isType.description.en):G.SquadBonds.description(id)));
      if(isType){
        const detail=node('div','squad-bond-current');
        detail.append(node('b','',L('Valores actuales','Current values','当前结算')));
        const metaMap=G.TypeBondDefs.META||{};
        for(const key of Object.keys(isType.values)){
          const meta=metaMap[key]||{};
          if(!s.tier||(meta.tier===6&&s.tier<6))continue;
          const current=G.TypeBonds.value(id,key);
          const lbl=meta.label?L(...meta.label):key;
          const p=node('p','');
          p.append(document.createTextNode(lbl+' · '),node('span','bond-scale-val',G.TypeBondDefs.formatKey(key,current)));
          detail.append(p);
        }
        if(s.tier>=3&&['fire','grass','electric','poison','dark'].includes(id)){
          const avgA=G.TypeBonds.avgAttack?.(id)||0,sw=G.TypeBonds.starWeightMult?.(id)||1;
          detail.append(node('p','',L('Ataque medio (×peso)','Avg Attack (×star)','平均攻击力（含星级权重）')+' · '+Math.round(avgA)+' (×'+sw.toFixed(2)+')'));
        }
        if(s.tier>=3&&id==='steel'){
          const avgD=G.TypeBonds.avgDefense?.('steel')||0,sw=G.TypeBonds.starWeightMult?.('steel')||1;
          detail.append(node('p','',L('Defensa media (×peso)','Avg Defense (×star)','平均防御力（含星级权重）')+' · '+Math.round(avgD)+' (×'+sw.toFixed(2)+')'));
        }
        if(s.tier>=3&&id==='dragon'){
          const roar=G.TypeBonds.dragonRoar||0;
          detail.append(node('p','',L('Rugido Dragón','Dragon Roar','龙鸣层数')+' · '+roar+' ('+L('Pen. ','Pen. ','穿透 ')+Math.floor(roar/50)+'%)'));
        }
        if(s.tier>=3&&id==='ground'){
          detail.append(node('p','',L('Escombros actuales','Current Debris','当前碎石层数')+' · '+(G.TypeBonds.groundChips||0)));
        }
        row.append(detail);
      }const extra=[...row.children].slice(3);if(extra.length){const inspect=button('i',()=>showBondDetail(name,extra),'squad-bond-info');inspect.setAttribute('aria-label',L('Detalles de ','Details: ','查看羁绊：')+name);row.append(inspect);}rows.append(row);
    }box.append(rows,node('p','note',L('Cada especie cuenta una vez por etiqueta.','Each species counts once per tag.','同名伙伴对同一羁绊只计一次生效数。')));
    rows.scrollTop=previous;
    if(G.SquadTraits)return;
    box.append(node('h4','',L('Apoyo activo','Active support','当前支援')));let found=false;for(const [key,label]of [['atk',L('Ataques','Attacks','基础双攻')],['hp',L('Vida','HP','基础生命')],['agility',L('Agilidad','Agility','基础敏捷')],['stamina',L('Aguante','Stamina','基础耐力')],['regen',L('Vida/s','HP/s','基础生命/秒')]]){const value=G.Squad.growth(leader(),key);if(value){found=true;box.append(node('p','squad-support-line',label+' +'+Number((value*100).toFixed(1))+'%'));}}if(!found)box.append(node('p','note',L('Sin apoyo todavía','No support yet','暂无队员支援')));
  }
  function showBondDetail(name,extra){
    selected=null;health=null;$('squad-member-dialog')?.remove();const modal=node('div','squad-modal');modal.id='squad-member-dialog';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label',name);const detail=node('article','squad-detail squad-bond-dialog'),closeBar=node('div','squad-detail-closebar'),dismiss=button('×',()=>closeDetails(),'btn small');dismiss.id='squad-member-close';closeBar.append(dismiss);detail.append(closeBar,node('h3','',name));for(const e of extra)detail.append(e.cloneNode(true));modal.append(detail);$('scr-squad').append(modal);modal.onclick=e=>{if(e.target===modal)closeDetails();};dismiss.focus({preventScroll:true});
  }
  function statRows(p){
    return G.PlayerStats.rows(p).map(r=>{
      if(p.isSquadMember&&r.key==='agility'){const value=p.agilityFor(p.moves[0]),factor=G.MonProgression.cooldownFactor(value);r.battle=L('Agilidad efectiva','Effective agility','技能结算敏捷')+' '+G.Moves.displayNumber(value)+' · '+T('Recarga')+' '+G.Moves.displayNumber(factor*100)+'%';}
      if(p.isSquadMember&&r.key==='stamina')r.battle=L('Aguante efectivo','Effective stamina','技能结算耐力')+' '+G.PlayerStats.fmt(p.staminaFor(p.moves[0]))+' · '+T('Recuperación base')+' '+G.PlayerStats.fmt(1/p.ppIntervalFor(p.moves[0]))+' PP/s';
      return r;
    });
  }
  function renderDetails(){
    if(!all().includes(selected))selected=leader();const p=selected,box=$('squad-detail');box.replaceChildren();stats=[];moves=[];const closeBar=node('div','squad-detail-closebar'),dismiss=button('×',()=>closeDetails(),'btn small');dismiss.id='squad-member-close';dismiss.setAttribute('aria-label',L('Cerrar detalles','Close details','关闭详情'));closeBar.append(dismiss);box.append(closeBar);
    const hero=node('div','squad-hero');const art=portrait(p,144);if(G.ExpeditionQuality){art.style.border='3px solid '+G.ExpeditionQuality.color(p);art.style.borderRadius='14px';}hero.append(art);const title=node('div');title.append(node('small','squad-status',status(p)),node('h3','',T(p.mon.name)),node('p','',L('Nivel','Level','等级')+' '+p.level+(p.isSquadMember?' · '+'★'.repeat(p.rank):'')));
    const dr=G.Squad.slotReduction(p);
    if(dr)title.append(node('small','',L('Reducción por posición','Slot DR multiplier','站位减伤倍率')+' +'+Math.round(dr*100)+'%'));
    health=node('p','squad-health-value');title.append(health);hero.append(title);box.append(hero,G.Expedition.tags(p,{detail:true}));
    const talent=node('section','squad-talent');talent.append(node('h4','',L('Habilidad','Ability','特性')));
    if(p.isSquadMember){const text=node('p','',G.Expedition.talentText(p));text.setAttribute('translate','no');talent.append(text);talent.append(node('small','',L('Activa mientras está vivo y en formación.','Active while alive and deployed.','仅上阵且存活时触发；候补和倒下者不触发。')));}
    else if(G.LeaderAbilities?.definition(p.dex)){talent.append(G.LeaderAbilitiesUI.card(p.dex));}else{const def=G.AbilityDefs.LIST.find(a=>a.ability===p.ability);talent.append(node('p','',def?T(def.name)+' · '+T(def.desc):L('Sin habilidad','No ability','尚未装备特性勋章')));}if(!p.isSquadMember||(G.LeagueRank?.allows('traits')??true))box.append(talent);
    if(G.ExpeditionQuality){const f=G.ExpeditionQuality.factors(p);box.append(node('p','squad-quality-factors',G.ExpeditionQuality.label(p)+(p.isSquadMember?' · '+L('Ataques','Attacks','双攻')+' ×'+f.ad+' · '+L('Vida','HP','生命')+' ×'+f.hp:'')));}if(G.SquadAssault?.controls(p))box.append(node('p','squad-assault-status',G.SquadAssault.label(p)+' · '+L('Busca a 4× alcance. Sin regeneración natural de PP fuera de la formación; vuelve y espera la recarga completa.','Searches at 4× attack reach. No natural PP regeneration away; returns and waits for full PP.','索敌距离为攻击距离4倍；离队期间停止自然回复PP，归队后充满再出击。')));
    box.append(node('h4','squad-section-title',L('Atributos actuales','Current stats','当前属性')));
    const table=node('div','squad-stats');for(const r of statRows(p)){const cell=node('div','squad-stat');cell.dataset.stat=r.key;const value=node('b','',G.PlayerStats.fmt(r.total)),battle=node('small','',r.battle);cell.append(node('span','',T(r.name)),value,battle);table.append(cell);stats.push({key:r.key,value,battle});}box.append(table);
    box.append(node('h4','squad-section-title',L('Movimientos (pulsa para ver detalles)','Moves (click for details)','招式（点击按钮查看基础与升级详情）')));
    for(const m of p.moves){const info=G.PlayerStats.move(p,m),card=node('button','squad-skill squad-skill-btn');card.type='button';card.dataset.skill=m.id;const heading=node('div','squad-skill-heading'),pp=node('b','squad-pp');const origin=node('span','skill-origin-pill '+(m.def?.innate?'is-innate':'is-public'),m.def?.innate?L('Innata','Innate','生得'):L('Pública','Public','公有'));const kindPill=node('span','skill-kind-pill',G.Moves.kindLabel(m));const leftHead=node('span','squad-skill-title-group');leftHead.append(origin,kindPill,node('strong','',T(m.name)+' · '+(m.evolved?L('Definitivo','Ultimate','超武'):'Lv.'+m.lvl)));heading.append(leftHead,pp);card.append(heading,node('p','',T(m.def.desc)));
      const facts=node('p','squad-skill-facts'),power=m.kind==='buff'?T('Efecto de apoyo'):T('Multiplicador del movimiento')+' ×'+G.Moves.displayNumber(info.power),bondLabel=G.SquadBonds?.label?.(m.kind),kindText=G.Moves.kindLabel(m)+(bondLabel&&G.SquadBonds?.group?.(m.kind)!==m.kind?' ('+bondLabel+')':'');facts.textContent=kindText+' · '+G.Moves.classLabel(m)+' · '+T('Recarga')+' '+G.Moves.cooldownText(info.cd)+' · '+power;card.append(facts);
      if(p.isSquadMember)card.append(node('small','',L('Automático · 80% de agilidad y 50% de aguante','Automatic · 80% agility and 50% stamina','自动释放 · 按80%敏捷和50%耐力结算')));
      if(m.kind==='buff')card.append(node('p','',L('Apoya al usuario y a sus vecinos de formación al 30% del efecto original.','Supports the user and adjacent formation partners at 30% of the original effect.','增益自身与编队中前、后各一位队友，效果为原来的30%。')));
      card.append(node('span','squad-skill-cta',L('Ver ficha y progresión ›','Inspect stats & upgrades ›','查看基础参数与升级成长 ›')));
      card.onclick=()=>G.SkillDetail?.open(m,{owner:p,mount:$('scr-squad'),returnFocus:card});
      box.append(card);moves.push({m,pp});
    }
    if(p.isSquadMember&&canEdit()){
      const release=button(L('Liberar compañero','Release companion','放生伙伴')+' · +'+(G.Expedition.run.unitPool?.sellValue(p)||0)+' G',()=>releaseMember(p,true,release),'btn squad-release');release.id='squad-release';box.append(release);
    }
    refreshDetails();
  }
  function refreshDetails(){
    if(!selected||!health)return;health.textContent=Math.ceil(selected.hp)+' / '+Math.ceil(selected.maxHp)+' HP';
    const trait=document.querySelector?.('#squad-detail .squad-talent p');if(trait&&selected.isSquadMember&&G.SquadTraits)trait.textContent=G.SquadTraits.description(selected);
    const rows=statRows(selected);for(const el of stats){const r=rows.find(r=>r.key===el.key);el.value.textContent=G.PlayerStats.fmt(r.total);el.battle.textContent=r.battle;}
    for(const el of moves){const p=G.MovePP.state(selected,el.m);el.pp.textContent=G.PlayerStats.fmt(p.current)+' / '+p.max+' PP';}
  }
  function showCandidateDetail(opts={}){
    const dex=Number(opts.dex);if(!dex||!G.DEX_BY?.[dex])return false;
    closeCandidateDetail(false);
    previewReturnFocus=opts.returnFocus||document.activeElement;
    const rank=Math.max(1,Math.min(3,Number(opts.rank)||1));
    const p=G.Squad.previewMember?G.Squad.previewMember(dex,rank,opts.moveId||null):(()=>{const m=new G.Squad.Member(dex,rank,opts.moveId||null);m.level=G.Expedition?.run?.captain?.level||1;m.syncMaxHp?.(true);m.hp=m.maxHp;return m;})();
    const modal=node('div','squad-modal squad-preview-modal');modal.id='squad-preview-dialog';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label',T(p.mon.name)+' · '+L('Detalles','Details','宝可梦详情'));modal.setAttribute('translate','no');
    const box=node('article','squad-detail');box.id='squad-preview-detail';
    const closeBar=node('div','squad-detail-closebar'),dismiss=button('×',()=>closeCandidateDetail(),'btn small');dismiss.id='squad-preview-close';dismiss.setAttribute('aria-label',L('Cerrar detalles','Close details','关闭详情'));closeBar.append(dismiss);box.append(closeBar);
    const hero=node('div','squad-hero');const art=portrait(p,144);if(G.ExpeditionQuality){art.style.border='3px solid '+G.ExpeditionQuality.color(p);art.style.borderRadius='14px';}hero.append(art);
    const title=node('div');
    title.append(node('small','squad-status',opts.label||L('Candidato','Candidate','宝可梦详情')),node('h3','',T(p.mon.name)),node('p','',L('Nivel','Level','等级')+' '+p.level+' · '+'★'.repeat(p.rank)),node('p','squad-health-value',Math.ceil(p.hp)+' / '+Math.ceil(p.maxHp)+' HP'));
    hero.append(title);box.append(hero,G.Expedition.tags(p,{detail:true,highlightSquad:opts.highlightSquad}));
    if(G.LeagueRank?.allows('traits')??true){
      const talent=node('section','squad-talent');talent.append(node('h4','',L('Habilidad','Ability','特性')));
      const text=node('p','',G.Expedition.talentText(p));text.setAttribute('translate','no');talent.append(text);
      talent.append(node('small','',L('Activa mientras está vivo y en formación.','Active while alive and deployed.','仅上阵且存活时触发；候补和倒下者不触发。')));
      box.append(talent);
    }
    if(G.ExpeditionQuality){const f=G.ExpeditionQuality.factors(p);box.append(node('p','squad-quality-factors',G.ExpeditionQuality.label(p)+' · '+L('Ataques','Attacks','双攻')+' ×'+f.ad+' · '+L('Vida','HP','生命')+' ×'+f.hp));}
    if(G.SquadAssault?.controls(p))box.append(node('p','squad-assault-status',G.SquadAssault.label(p)+' · '+L('Busca a 4× alcance. Sin regeneración natural de PP fuera de la formación; vuelve y espera la recarga completa.','Searches at 4× attack reach. No natural PP regeneration away; returns and waits for full PP.','索敌距离为攻击距离4倍；离队期间停止自然回复PP，归队后充满再出击。')));
    box.append(node('h4','squad-section-title',L('Atributos estimados','Estimated stats','当前属性')));
    const table=node('div','squad-stats');for(const r of statRows(p)){const cell=node('div','squad-stat');cell.dataset.stat=r.key;cell.append(node('span','',T(r.name)),node('b','',G.PlayerStats.fmt(r.total)),node('small','',r.battle));table.append(cell);}box.append(table);
    box.append(node('h4','squad-section-title',L('Movimientos (pulsa para ver detalles)','Moves (click for details)','招式（点击按钮查看基础与升级详情）')));
    for(const m of p.moves){
      const info=G.PlayerStats.move(p,m),ppState=G.MovePP?.state?.(p,m);
      const card=node('button','squad-skill squad-skill-btn');card.type='button';card.dataset.skill=m.id;
      const heading=node('div','squad-skill-heading'),pp=node('b','squad-pp',ppState?(G.PlayerStats.fmt(ppState.current)+' / '+ppState.max+' PP'):'');
      const origin=node('span','skill-origin-pill '+(m.def?.innate?'is-innate':'is-public'),m.def?.innate?L('Innata','Innate','生得'):L('Pública','Public','公有'));
      const kindPill=node('span','skill-kind-pill',G.Moves.kindLabel(m));
      const leftHead=node('span','squad-skill-title-group');leftHead.append(origin,kindPill,node('strong','',T(m.name)+' · '+(m.evolved?L('Definitivo','Ultimate','超武'):'Lv.'+m.lvl)));
      heading.append(leftHead,pp);card.append(heading,node('p','',T(m.def.desc)));
      const facts=node('p','squad-skill-facts'),power=m.kind==='buff'?T('Efecto de apoyo'):T('Multiplicador del movimiento')+' ×'+G.Moves.displayNumber(info.power),bondLabel=G.SquadBonds?.label?.(m.kind),kindText=G.Moves.kindLabel(m)+(bondLabel&&G.SquadBonds?.group?.(m.kind)!==m.kind?' ('+bondLabel+')':'');
      facts.textContent=kindText+' · '+G.Moves.classLabel(m)+' · '+T('Recarga')+' '+G.Moves.cooldownText(info.cd)+' · '+power;card.append(facts);
      card.append(node('small','',L('Automático · 80% de agilidad y 50% de aguante','Automatic · 80% agility and 50% stamina','自动释放 · 按80%敏捷和50%耐力结算')));
      if(m.kind==='buff')card.append(node('p','',L('Apoya al usuario y a sus vecinos de formación al 30% del efecto original.','Supports the user and adjacent formation partners at 30% of the original effect.','增益自身与编队中前、后各一位队友，效果为原来的30%。')));
      card.append(node('span','squad-skill-cta',L('Ver ficha y progresión ›','Inspect stats & upgrades ›','查看基础参数与升级成长 ›')));
      card.onclick=()=>G.SkillDetail?.open(m,{owner:p,mount:modal,returnFocus:card});
      box.append(card);
    }
    modal.append(box);document.body.append(modal);previewOverlay=modal;
    modal.onclick=e=>{if(e.target===modal)closeCandidateDetail();};
    previewKeyHandler=e=>{
      if(previewOverlay!==modal)return;
      if(e.code==='Escape'){
        if(document.querySelector('.skill-detail-modal'))return;
        e.preventDefault();e.stopImmediatePropagation();closeCandidateDetail();
      }
    };
    addEventListener('keydown',previewKeyHandler,true);
    dismiss.focus({preventScroll:true});
    return true;
  }
  function tick(){
    const launcher=$('squad-open'),wantHide=!G.Expedition?.active||G.Game.state!=='playing';
    if(launcher&&launcher.classList.contains('hidden')!==wantHide)launcher.classList.toggle('hidden',wantHide);
    if(document.body?.classList?.contains('squad-drag-active'))return;
    if(isOpen()&&performance.now()-last>300){last=performance.now();if(G.SquadBonds&&bondRevision!==G.SquadBonds.revision)renderBonds();if(detailsOpen())refreshDetails();}
  }
  let resizeTimer=0;addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(isOpen()&&!detailsOpen()&&!document.body.classList.contains('squad-drag-active'))render();},80);});
  return {init,show,refresh:render,close,back,detailsOpen,closeDetails,showCandidateDetail,closeCandidateDetail,previewOpen,openItemsModal,closeItemsModal,itemsModalOpen,collectRunItems,isOpen,tick,statRows,rankUp,clearRankUps,get editable(){return canEdit();}};
})();
