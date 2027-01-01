/* Supply shop & wandering merchant using the unified Pokémon Shop layout shell. */
G.ExpeditionMarketUI=(()=>{
  const L=(es,en,zh)=>G.I18n.lang==='zh'?zh:G.I18n.lang==='en'?en:es;
  const T=s=>G.T(s);
  const S=()=>G.ExpeditionSupplies,U=()=>G.ExpeditionEventUI;
  const button=(text,fn,cls='btn')=>{const b=U().node('button',cls,text);b.type='button';b.onclick=fn;return b;};
  let marketRefreshAnim=false;

  const services=[
    ['skill','book',()=>L('Afinidad técnica','Skill affinity','招式寻访'),()=>L('Más compañeros con oficios de tu equipo.','Favor your squad’s skill classes.','更容易遇到我方已有技能类型的伙伴。')],
    ['type','gem',()=>L('Afinidad elemental','Type affinity','属性寻访'),()=>L('Más compañeros de tus tipos actuales.','Favor your squad’s Pokémon types.','更容易遇到我方已有属性的伙伴。')],
    ['owned','ball',()=>L('Viejos conocidos','Familiar faces','旧友重逢'),()=>L('Al menos 2 Pokémon de familias que ya tienes.','At least 2 Pokémon from owned evolution families.','至少 2 只我方已有进化链的宝可梦。')],
    ['stars','star',()=>L('Compañeros veteranos','Veteran companions','高星招募'),()=>L('Al menos 2 compañeros de 2–3 estrellas.','At least 2 companions with 2–3 stars.','至少 2 只二至三星伙伴，按对应星级造价出售。')],
    ['quality','medal3',()=>L('Selección exquisita','Premium selection','品质优选'),()=>L('Más probabilidades de calidad alta y opción de +1 nivel.','Favor higher-quality Pokémon with a chance for +1 tier.','更容易遇到高品质宝可梦，并有机会刷出高一档品质的伙伴。')]
  ];

  function open(s,onLeave){
    const supplies=s.phase==='item-shop';
    const isFate=s.fateSubKind===s.phase;
    const n=U().node;
    const svcInfo=!supplies&&s.merchantMode?services.find(d=>d[0]===s.merchantMode):null;
    const badge=svcInfo?n('span','shop-lock-tag',svcInfo[2]()):null;

    const sh=U().shell(s,{
      title:supplies?L('Tienda de objetos','Supply shop','道具商店'):L('Mercader errante','Wandering merchant','流浪商人'),
      isFate,
      badge,
      extraClasses:['market-room',supplies?'item-shop-room':'peddler-room']
    });

    const notice=n('p','market-notice');
    sh.stage.append(notice);
    const fail=()=>{notice.textContent=L('No hay suficientes existencias o espacio. Organiza tu equipo o elige otro servicio.','Not enough stock or space. Arrange your squad or try another service.','库存或仓库空间不足，请整理小队或选择其他选项。');};

    if(supplies){
      S().prepareItems(s);
      const animateDeal=marketRefreshAnim;marketRefreshAnim=false;
      const grid=n('div','shop-cards-grid event-item-grid'+(animateDeal?' is-refreshing':''));
      for(const [index,o]of (s.itemShopOffers||[]).entries()){
        const it=G.Items.BY[o.id];
        if(!it)continue;
        const once=!S().unlimited(o.id);
        const card=n('article','shop-mon-card event-item-card '+(once?'q-4':'q-2')+(o.sold?' is-sold':'')+(animateDeal?' shop-card-deal':''));
        if(animateDeal)card.style.setProperty('--deal-idx',String(index));
        card.dataset.marketItem=o.id;card.dataset.marketIdx=String(index);card.dataset.sold=String(!!o.sold);

        const topRow=n('div','shop-card-top');
        topRow.append(
          n('span','shop-rarity-pill',once?L('Único','Unique','唯一道具'):L('Suministro','Supply','补给道具')),
          n('span','shop-status-pill '+(o.sold?'role':'merge'),o.sold?L('Vendido','Sold','已售出'):L('Día ','Day ','第 ')+(s.day||1)+(G.I18n.lang==='zh'?' 天':''))
        );

        const hero=n('div','shop-card-hero');
        const stage=n('div','shop-sprite-stage event-item-stage');
        stage.innerHTML=G.Icons?.html?G.Icons.html(G.Items.icon(o.id),52):'';
        stage.append(n('span','shop-m-qtag',once?L('Único','Unique','唯一'):L('Objeto','Item','道具')));
        hero.append(stage,n('h3','shop-card-name',T(it.name)));

        const body=n('div','shop-card-body');
        const mTitle=n('div','shop-m-title');
        mTitle.append(n('b','',T(it.name)));
        const tagBox=n('div','journey-tags shop-card-tags');
        for(const k of (G.Items.tagsOf?.(o.id)||[]))tagBox.append(n('span','',G.Items.tagLabel(k)));
        const descBox=n('div','shop-card-trait');
        descBox.append(n('small','',L('Efecto','Effect','道具效果')),T(it.desc));
        body.append(mTitle,tagBox,descBox);

        const foot=n('div','shop-card-foot');
        const price=S().itemPrice(s,o.id);
        const canBuy=!o.sold&&(G.HoennMarket?.canPay(price,'item:'+o.id)??s.gold>=price)&&G.Items.permitted(it);
        const buy=button(o.sold?L('Vendido','Sold','已售出'):price+' '+L('G','G','金币'),()=>{
          const rect=card.getBoundingClientRect?.();
          if(S().buyItem(s,index)){
            G.Audio.sfx('buy');
            open(s,onLeave);
            U().playItemBuyFx?.({rect,cardSelector:'#journey-content .event-item-card[data-market-idx="'+index+'"]'});
          }else fail();
        },'btn gold shop-buy-btn');
        buy.dataset.marketBuy=index;buy.disabled=!canBuy;
        foot.append(buy);

        card.append(topRow,hero,body,foot);
        grid.append(card);
      }
      if(!grid.childElementCount)grid.append(n('article','shop-mon-card journey-empty',L('No hay objetos únicos disponibles.','No unique items available.','暂无可出售的唯一道具。')));
      sh.stage.append(grid);

      const canRef=S().canRefreshItems(s);
      const refBtn=button(canRef?L('Renovar (1 vez)','Refresh (1×)','刷新商品（限1次）'):L('Ya renovado','Refreshed','已刷新'),()=>{
        if(S().refreshItems(s)){marketRefreshAnim=true;G.Audio.sfx('click');open(s,onLeave);}
      },'btn'+(canRef?'':' ghost'));
      refBtn.id='market-item-refresh';refBtn.disabled=!canRef;
      sh.dockLeft.append(refBtn);
    }else if(!s.merchantMode){
      const grid=n('div','event-peddler-services');
      for(const [mode,image,title,desc]of services){
        const card=button('',()=>{if(S().merchant(s,mode)){marketRefreshAnim=true;G.Audio.sfx('confirm');open(s,onLeave);}else fail();},'event-choice-card market-service');
        card.dataset.merchantService=mode;
        card.append(U().icon(image,38),n('h3','',title()),n('p','',desc()));
        grid.append(card);
      }
      sh.stage.append(grid);
    }else{
      const animateDeal=marketRefreshAnim;marketRefreshAnim=false;
      const grid=n('div','shop-cards-grid'+(animateDeal?' is-refreshing':''));
      for(const [index,o]of (s.merchantOffers||[]).entries()){
        const mon=G.DEX_BY[o.dex],rank=o.rank||1,q=G.ExpeditionQuality?.quality(o.dex)||1;
        const m=G.Moves.instance(o.moveId,[0,1,3,5][rank]);
        const candidate={dex:o.dex,mon,rank,moves:[m]};
        const card=n('article','shop-mon-card journey-product journey-product-clickable q-'+q+' quality-'+q+(o.sold?' is-sold':'')+(animateDeal?' shop-card-deal':''));
        if(animateDeal)card.style.setProperty('--deal-idx',String(index));
        card.dataset.quality=q;card.dataset.merchantIdx=String(index);card.dataset.sold=String(!!o.sold);card.tabIndex=0;

        const topRow=n('div','shop-card-top');
        const rarPill=n('span','shop-rarity-pill');
        rarPill.append((G.ExpeditionQuality?.label(mon)||(L('Cal. ','Q','品质 ')+q))+' ',n('span','shop-rarity-stars','★'.repeat(rank)));
        topRow.append(rarPill,n('span','shop-status-pill '+(o.sold?'role':'owned'),o.sold?L('Reclutado','Recruited','已招募'):svcInfo?svcInfo[2]():L('Mercader','Merchant','商人精选')));

        const hero=n('div','shop-card-hero');
        const stage=n('div','shop-sprite-stage journey-product-art');
        stage.append(G.UI.spriteCanvas(o.dex,84,84,{scale:2,hero:true,lively:true}),n('span','shop-m-qtag',(G.I18n.lang==='zh'?q+'品':'Q'+q)+' '+'★'.repeat(rank)));
        hero.append(stage,n('h3','shop-card-name',T(mon.name)));

        const body=n('div','shop-card-body');
        const mTitle=n('div','shop-m-title');mTitle.append(n('b','',T(mon.name)));
        const tagBox=G.Expedition.tags(candidate,{highlightSquad:true});
        tagBox.classList.add('shop-card-tags');
        const moveRow=n('div','shop-card-move journey-shop-move');
        moveRow.append(n('b','',T(m.def.name)),n('span','',G.Moves.kindLabel(m)+' · Lv.'+m.lvl));
        body.append(mTitle,tagBox,moveRow);
        if(G.LeagueRank?.allows('traits')??true){
          const traitBox=n('div','shop-card-trait journey-shop-trait');
          traitBox.setAttribute('translate','no');
          traitBox.append(n('small','',L('Rasgo','Trait','队员特性')),G.Expedition.talentText(candidate));
          body.append(traitBox);
        }

        const foot=n('div','shop-card-foot');
        const buy=button(o.sold?L('Reclutado','Recruited','已招募'):o.cost+' '+L('G','G','金币'),e=>{
          e?.stopPropagation?.();
          const rect=card.getBoundingClientRect?.();
          const fam=G.MonProgression?.rootFor?.(o.dex);
          const beforeCount=(G.Squad?.roster||[]).filter(p=>G.MonProgression?.rootFor?.(p.dex)===fam&&p.rank===rank).length;
          if(S().buyMon(s,index)){
            const merged=beforeCount>=((G.EconomyConfig?.compatibility?.mergeCopies||3)-1)&&rank<(G.EconomyConfig?.compatibility?.maxRank||3);
            G.Audio.sfx('buy');
            open(s,onLeave);
            U().playRecruitFx?.({rect,quality:q,dex:o.dex,merged,cardSelector:'#journey-content .shop-mon-card[data-merchant-idx="'+index+'"]'});
          }else fail();
        },'btn gold shop-buy-btn');
        buy.dataset.marketBuy=index;buy.disabled=o.sold||s.gold<o.cost;
        foot.append(buy);

        const dpVal=G.PlayerStats?.dpForCandidate?.(o.dex,rank,o.moveId);
        const dpRow=n('div','shop-card-dp'+(dpVal==null?' is-none':''));
        dpRow.dataset.dp=dpVal==null?'':String(dpVal);
        dpRow.title=L('DP = ataque combinado (65%/35%) × multiplicador ÷ recarga','DP = blended attack (65%/35%) × power ÷ cooldown','DP = 混合双攻倍率（主65%+副35%）× 技能倍率 ÷ 技能冷却');
        dpRow.append(n('span','dp-label','DP'),n('b','dp-val',dpVal==null?'—':String(dpVal)));

        card.append(dpRow,topRow,hero,body,foot);
        const inspect=()=>G.SquadUI?.showCandidateDetail?.({dex:o.dex,rank,moveId:o.moveId,label:L('Mercader errante','Wandering merchant','流浪商人'),highlightSquad:true,returnFocus:card});
        card.onclick=e=>{if(e.target.closest('button'))return;inspect();};
        card.onkeydown=e=>{if(e.target.closest('button'))return;if(e.code==='Enter'||e.code==='Space'){e.preventDefault();inspect();}};
        grid.append(card);
      }
      sh.stage.append(grid);
    }

    const leave=button(L('Continuar viaje →','Continue →','继续旅程 →'),onLeave,'btn gold');
    leave.id='market-leave';
    sh.dockRight.append(leave);
    G.UI.show('scr-journey');
  }

  return {open};
})();
