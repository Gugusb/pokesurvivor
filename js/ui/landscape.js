// The original controls own all navigation and game state.
(()=>{
  const media=matchMedia('(orientation:landscape) and (max-height:550px), (orientation:landscape) and (pointer:coarse)');
  const modules={
    rank:['[data-back]','#rk-mode button','冠军阶梯|爵位榜|最高分'],
    dex:['.dex-top-actions button','.dex-mode-btn','宝可梦|道具|羁绊'],
    backpack:['#backpack-close',null,'技能|装备|道具','Moves|Gear|Items','Movimientos|Equipo|Objetos'],
    settings:['#set-close','#set-tabs button','声音|画面|操作|远征|账号|关于|开发'],
    goals:['[data-back]','#goals-tabs .tab'],
    exchange:['[data-back]','#exchange-tabs button','货架|分享|邀请'],
    upgrades:['[data-back]','.pack-tabs button,.pack-selectors button','成长|道具池|名片'],
    gacha:['[data-back]','.gacha-mode button','宝可梦|特性'],
    nursery:['#nursery-back','.nursery-tab','寄养|孵化'],
    mail:['#mail-close',null,'全部|未领|已领','All|New|Claimed','Todo|Nuevo|Recibido'],
    homestead:['#homestead-close',null,'家园','Home','Hogar'],
    nobility:['#nobility-close',null,'爵位','Nobility','Nobleza'],
    friends:['[data-back]',null,'好友','Friends','Amigos'],
    offline:['#offline-close',null,'收益','Income','Ingresos']
  };
  const el=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls});
  for(const [key,[back,selector,zh,en,es]] of Object.entries(modules)){
    const root=document.getElementById('scr-'+key);
    if(!root)continue;
    const rail=el('aside','lr'),exit=el('button','lr-exit'),tabs=el('nav','lr-tabs'),badge=el('b','lr-badge');
    rail.append(exit,tabs,badge);
    exit.onclick=()=>root.querySelector(back)?.click();
    let selected=0,queued=false;
    function draw(){
      queued=false;
      if(!media.matches||root.classList.contains('hidden'))return;
      const lang=G.I18n.lang, labels=(lang==='zh'?zh:lang==='es'?es:en)?.split('|');
      const controls=selector?[...root.querySelectorAll(selector)].filter(b=>!b.hidden&&!b.classList.contains('hidden')&&b.style.display!=='none'):[];
      const choices=selector?controls:labels;
      exit.textContent='◀  '+(lang==='zh'?'返回':lang==='es'?'Volver':'Back');
      const active=selector?Math.max(0,controls.findIndex(b=>b.matches('.on,.active,.gold,[aria-pressed=true]'))):selected;
      if(key==='dex'){
        for(const part of root.querySelectorAll('.dex-bond-tier-desc,.dex-ability-desc,.dex-move-desc')){
          const metrics=part.textContent.match(/[+×−-]?\d+(?:\.\d+)?(?:%|秒|层|码|次|点|s\b)?/g);
          const tags=lang==='zh'?part.textContent.match(/标记|爆炸|麻痹|减速|击退|点燃|中毒|暴击|穿透|护盾|伤害|生命|攻击|防御|冷却|回复|冻结|眩晕|寄生|失重|感电|潮湿|闪电链/g):null;
          part.dataset.metrics=[...new Set(tags||[])].slice(0,2).concat(metrics||[]).join(' · ')||'—';
        }
      }
      if(key==='nobility')root.querySelectorAll('.nobility-stat-card small').forEach((n,i)=>{
        n.dataset.short=({'zh':['眩晕加成','普通眩晕','精英眩晕','每日补给'],en:['Stun','Normal','Elite','Daily'],es:['Bono','Normal','Élite','Diario']}[lang]||[])[i]||'';
      });
      const count=root.querySelector('.dex-mode-btn.on small,#rk-season,#exchange-balance,#homestead-count-pill,.nobility-lv-badge b')?.textContent;
      const bag=root.querySelectorAll(['.bag-move','#backpack-active .bag-item','#backpack-passive .bag-item'][selected]).length;
      badge.textContent=key==='mail'?String(root.querySelectorAll('.mail-item.unread').length):key==='backpack'?String(bag):count?.trim().replace(/^.*·\s*/,'')||(choices.length?(active+1)+' / '+choices.length:'—');
      while(tabs.children.length>choices.length)tabs.lastChild.remove();
      choices.forEach((c,i)=>{
        let btn=tabs.children[i];
        if(!btn){btn=el('button','lr-tab');tabs.append(btn);}
        const text=(c.matches?.('[data-pack-select]')?c.textContent.replace('长征之路','长征'):labels?.[i])||c.textContent.trim().split('(')[0];
        if(btn.textContent!==text)btn.textContent=text;
        btn.setAttribute('aria-pressed',i===active);
        btn.disabled=!!c.disabled;
        btn.onclick=()=>{selected=i;if(selector)c.click();schedule();};
      });
      if(root.dataset.page!==String(active)){root.dataset.page=String(active);tabs.children[active]?.scrollIntoView({block:'nearest'});}
    }
    function schedule(){if(!queued){queued=true;requestAnimationFrame(draw);}}
    const updates=new MutationObserver(schedule);
    function toggle(){
      updates.disconnect();
      const on=media.matches&&!root.classList.contains('hidden');
      if(!on){rail.remove();selected=0;return;}
      root.classList.add('land-module');
      root.prepend(rail);
      for(const child of root.children)if(child!==rail)updates.observe(child,{subtree:true,childList:true,attributes:true,attributeFilter:['class','aria-pressed']});
      draw();
    }
    new MutationObserver(()=>{if(root.classList.contains('hidden')===rail.isConnected)toggle();}).observe(root,{attributes:true,attributeFilter:['class']});
    media.addEventListener('change',toggle);
    toggle();
  }
})();
