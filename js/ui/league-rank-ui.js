/* League trainer card and final-settlement honors. Account progress remains authoritative. */
G.LeagueRankUI=(()=>{
  const R=()=>G.LeagueRank,L=(es,en,zh)=>G.I18n.lang==='zh'?zh:G.I18n.lang==='en'?en:es;
  const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
  let modal=null,returnFocus=null,resultId=null;
  function crest(state,size=64){
    const e=node('span','league-crest');e.style.setProperty('--league-color',state.color);e.style.width=size+'px';e.style.height=size*1.1+'px';e.setAttribute('aria-hidden','true');
    e.innerHTML='<svg viewBox="0 0 100 110" focusable="false"><path class="league-ribbon" d="M22 63h22l-8 43-10-12-14 4zm34 0h22l10 35-14-4-10 12z"/><path class="league-edge" d="M50 3 87 21v40L75 80 50 94 25 80 13 61V21z"/><path class="league-face" d="M50 10 80 26v33L69 75 50 86 31 75 20 59V26z"/><path class="league-engraving" d="M50 15 75 29v28L65 71 50 80 35 71 25 57V29z"/><path class="league-wings" d="m25 46 12 5-4-12m42 7-12 5 4-12M31 61l9 4m29-4-9 4"/><circle class="league-orb" cx="50" cy="37" r="12"/><path class="league-orb-line" d="M38 37h24"/><circle class="league-orb-center" cx="50" cy="37" r="4"/><text x="50" y="69" text-anchor="middle">'+(state.protocol?'P'+state.protocol:'R'+state.tier)+'</text><path class="league-glint" d="m24 18 2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></svg>';
    return e;
  }
  function stars(n){const total=Math.max(3,n),e=node('span','league-stars');e.setAttribute('aria-label',n+' / '+total);for(let i=0;i<total;i++)e.append(node('i',i<n?'lit':'',i<n?'★':'☆'));return e;}
  function subtitle(v){return v.tier===8?(v.protocol?L('Camino del Campeón ','Champion Road ','冠军之路 · ')+v.protocol+' / 20':L('Camino del Campeón desbloqueado','Champion Road unlocked','冠军之路已开启')):v.stars+' / 3 '+L('estrellas','stars','星');}
  function badge(){const v=R().view(G.DB.save),b=node('button','league-badge');b.type='button';b.dataset.leagueBadge='';b.style.setProperty('--league-color',v.color);const text=node('span','league-badge-copy');text.append(node('small','',L('LIGA POKÉMON','POKÉMON LEAGUE','宝可梦联盟')),node('b','',v.name),node('span','',subtitle(v)));b.append(crest(v,44),text,node('span','league-badge-arrow','›'));b.onclick=open;return b;}
  function menu(){const parent=document.querySelector('#scr-menu .partner-card');if(!parent)return;document.getElementById('menu-league')?.remove();const b=badge();b.id='menu-league';parent.append(b);}
  function mountHeader(head){if(!head)return;head.querySelector('[data-league-badge]')?.remove();head.classList.add('league-headed');head.append(badge());}
  function refreshBadges(){for(const b of document.querySelectorAll('[data-league-badge]')){const next=badge();if(b.id)next.id=b.id;b.replaceWith(next);}}
  function close(){if(!modal)return;modal.remove();modal=null;returnFocus?.focus({preventScroll:true});returnFocus=null;}
  function open(){
    if(modal)return;returnFocus=document.activeElement;const save=G.DB.save;R().syncRewards?.(save);const v=R().view(save);
    modal=node('div','league-overlay');modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-labelledby','league-card-title');
    const card=node('section','league-card');card.style.setProperty('--league-color',v.color);const head=node('header','league-card-head'),identity=node('div');identity.append(node('small','league-kicker',L('CERTIFICACIÓN DE LA LIGA','LEAGUE CERTIFICATION','宝可梦联盟 · 训练家认证')),node('h2','',''));identity.lastChild.id='league-card-title';identity.lastChild.textContent=L('Tarjeta de entrenador','League Trainer Card','联盟训练家卡');const exit=node('button','league-close','×');exit.type='button';exit.setAttribute('aria-label',L('Cerrar','Close','关闭'));exit.onclick=close;head.append(identity,exit);card.append(head);
    const layout=node('div','league-card-layout'),profile=node('aside','league-profile'),large=crest(v,126);profile.append(large,node('span','league-rank-code',v.protocol?'R8 · P'+v.protocol:'R'+v.tier),node('h3','',v.name),stars(v.stars),node('p','league-profile-progress',subtitle(v)));
    const mon=G.DEX_BY[save.profile?.partnerDex||save.profile?.avatar||save.partner];if(mon)profile.append(G.UI.spriteCanvas(mon.dex,132,100,{scale:4,hero:true,shiny:!!(save.profile?.partnerDex?save.profile.partnerShiny:save.partnerShiny&&mon.dex===save.partner)}));
    const titleLabel=G.Namecard?.resolveTitleLabel?G.Namecard.resolveTitleLabel(save.profile?.title):save.profile?.title;
    const displayName=G.DB.guest?G.T('Invitado'):(save.name||G.DB.user||L('Entrenador','Trainer','训练家'));
    profile.append(node('b','league-trainer-name',displayName+(titleLabel?' · '+titleLabel:'')),node('small','league-profile-note',L('La Liga conserva tus estrellas.','Your stars are protected.','联盟保护：只升不降')));
    if(G.NamecardUI){const ncBtn=node('button','league-card-nc-btn','✦ '+L('Personalizar tarjeta','Customize Namecard','自定义玩家名片'));ncBtn.type='button';ncBtn.onclick=()=>{close();G.NamecardUI.open();};profile.append(ncBtn);}
    const content=node('main','league-card-content'),path=node('section','league-path');path.append(node('h3','',L('Ascenso en la Liga y recompensas únicas','League Ascent & One-Time Rewards','联盟晋升之路与一次性段位奖励')));const grid=node('div','league-tier-grid');
    for(const t of R().TIERS){
      const unlocked=t.tier<=v.tier,e=node('article','league-tier'+(unlocked?' unlocked':'')+(t.tier===v.tier?' current':''));
      e.dataset.leagueTier=t.tier;e.style.setProperty('--league-color',t.color);
      e.append(crest({...t,protocol:0},46),node('small','','R'+t.tier),node('b','',R().local(t.name)),node('span','',t.tier===v.tier?L('Actual','Current','当前段位'):unlocked?'✓':t.tier===8?L('Salón de la Fama','Hall of Fame','满星毕业'):L('3 estrellas','3 stars','3星晋升')));
      const ms=R().milestone?.(t.tier);
      const rw=node('div','league-tier-rewards');
      if(ms){
        if(ms.coins)rw.append(node('span','league-rw-chip rw-coin','🏅 '+ms.coins.toLocaleString()));
        if(ms.title)rw.append(node('span','league-rw-chip rw-title','🏷 '+R().local(ms.title)));
        if(ms.frame)rw.append(node('span','league-rw-chip rw-frame','🖼 '+R().local(ms.frame)));
        if(ms.ball)rw.append(node('span','league-rw-chip rw-ball','🟣 '+L('Master Ball ×','Master Ball ×','大师球 ×')+(ms.ballCount||1)));
        if(unlocked)rw.append(node('span','league-rw-status',L('Reclamado ✓','Claimed ✓','已领取 ✓')));
      }else{
        rw.append(node('span','league-rw-chip',L('Rango inicial','Starting tier','起始段位')));
      }
      e.append(rw);
      grid.append(e);
    }
    path.append(grid);content.append(path);
    const protocol=node('section','league-protocol');
    const pHead=node('div','league-protocol-head');
    pHead.append(node('div','league-section-title',L('Camino del Campeón','Champion Road','冠军之路')));
    const p1=R().milestone?.('p1');
    if(p1){
      const pRw=node('div','league-protocol-rewards');
      pRw.append(node('span','league-rw-chip rw-coin','P1 · 🏅 '+p1.coins.toLocaleString()));
      if(p1.title)pRw.append(node('span','league-rw-chip rw-title','🏷 '+R().local(p1.title)));
      if(v.protocol>=1)pRw.append(node('span','league-rw-status',L('Reclamado ✓','Claimed ✓','已领取 ✓')));
      pHead.append(pRw);
    }
    protocol.append(pHead,node('small','',v.tier===8?L('Cada victoria avanza una etapa.','Each successful settlement advances one stage.','每次成功结算推进1阶'):L('Se abre al llegar a R8.','Opens at R8.','达到殿堂大师后开启')));const steps=node('div','league-protocol-steps');for(let i=1;i<=20;i++){const e=node('span',i<=v.protocol?'done':v.tier===8&&i===v.protocol+1?'next':'',String(i));e.setAttribute('aria-label',L('Etapa ','Stage ','第 ')+i+(i<=v.protocol?' ✓':''));steps.append(e);}protocol.append(steps);content.append(protocol);
    const rules=node('section','league-rules');rules.append(node('h3','',L('Evaluación R1–R7','R1–R7 assessment','R1—R7 · 训练家生命评级')));const grades=node('div','league-grade-grid');for(const [grade,hp,n]of [['SSS','HP ≥ 3',3],['S','2 ≤ HP < 3',2],['A','0 < HP < 2',1]]){const e=node('div','league-grade');e.append(node('b','',grade),node('span','',hp),node('strong','','+'+n+' ★'));grades.append(e);}rules.append(grades,node('p','',L('Completa el día 60 y finaliza la expedición. Una evaluación por partida; una derrota no resta estrellas. En R4+, solo cuentan victorias en dificultad igual o superior a tu rango; si tu rango es inferior a la dificultad, ganas +1 ★ extra.','Complete day 60 and settle the expedition. One evaluation per run; defeats never remove stars. At R4+, only clears at your rank difficulty or higher award points; clearing above your rank grants +1 extra ★.','完成第60天后，在整局最终结算时评定；一局仅一次，失败不扣星、不降段。到达R4后仅挑战对应或更高难度（如R5需N5+）才加分；若段位低于所选难度，额外+1 ★。')));content.append(rules);layout.append(profile,content);card.append(layout);modal.append(card);modal.onclick=e=>{if(e.target===modal)close();};document.body.append(modal);exit.focus();
  }
  const reasonText=r=>r.reason==='difficulty'?L('Dificultad inferior a R'+(r.before?.tier||4)+' · sin estrellas','Difficulty below R'+(r.before?.tier||4)+' · no stars','难度低于当前段位 R'+(r.before?.tier||4)+' · 本次不加分'):r.reason==='cleared'&&!r.applied?L('Rango ordinario completado','Regular ranks completed','常规段位已满星'):r.reason==='defeat'?L('Protección de la Liga · no pierdes estrellas','League protection · no stars lost','联盟保护 · 本次不扣星'):r.reason==='incomplete'?L('Completa el día 60 para optar al ascenso.','Complete day 60 to qualify for promotion.','完成第60天后，才可获得升段评定'):r.reason==='maxed'?L('Camino del Campeón completado','Champion Road completed','冠军之路已满阶'):r.reason==='duplicate'?L('Esta partida ya fue certificada.','This run has already been certified.','本局已完成认证'):L('Partida no válida para la certificación.','This run does not qualify for certification.','本局不计入联盟段位');
  function renderResult(box,r){
    r={...r,before:{...r.before,name:R().local(R().TIERS[r.before.tier-1].name)},after:{...r.after,name:R().local(R().TIERS[r.after.tier-1].name)}};
    box.replaceChildren();box.dataset.runId=r.id;box.dataset.pending=String(!!r.pending);box.style.setProperty('--league-color',r.after.color);box.classList.toggle('league-promoted',!!r.promoted&&!r.pending);
    const text=node('div','league-result-copy');text.append(node('small','league-kicker',L('EVALUACIÓN DE LA LIGA','LEAGUE ASSESSMENT','联盟段位评定')));
    if(r.pending){text.append(node('b','',L('Certificación pendiente','Awaiting certification','联盟认证中…')),node('p','',L('La solicitud se guarda para reintentar.','Your settlement request is saved for retry.','结算请求已保存，联网后自动确认。')));box.append(crest(r.before,56),text);return;}
    if(r.applied>0){const extra=r.bonus?L(' (+1 ★ dificultad superior)',' (+1 ★ above rank)','（含跨级 +1 ★）'):'';text.append(node('b','',r.kind==='protocol'?L('Camino del Campeón +1 etapa','Champion Road +1 stage','冠军之路 +1阶'):r.grade+' · +'+r.award+' ★'+extra),node('p','',L('Vida de entrenador ','Trainer HP ','训练家生命 ')+Number(r.hp.toFixed(2))+' · '+r.before.name+' → '+r.after.name+(r.after.protocol?' · P'+r.after.protocol:'')));}else text.append(node('b','',reasonText(r)),node('p','',r.after.name+' · '+subtitle(r.after)));
    const info=node('button','btn small',L('Ver tarjeta','View card','查看训练家卡'));info.type='button';info.onclick=open;box.append(crest(r.after,64),text,info);if(r.applied>0)box.append(stars(r.kind==='stars'?r.award:1));
  }
  function showResult(r){document.getElementById('league-result')?.remove();resultId=r?.id||null;if(!r)return;const box=node('section','league-result');box.id='league-result';const slot=document.getElementById('over-league-slot');if(slot)slot.replaceChildren(box);else document.getElementById('over-stats').insertAdjacentElement('beforebegin',box);renderResult(box,r);}
  function updateResult(r){if(!r||r.id!==resultId)return;const box=document.getElementById('league-result');if(box)renderResult(box,r);refreshBadges();}
  function pendingResult(id){const box=document.getElementById('league-result');if(box?.dataset.runId===id)box.dataset.pending='true';}
  addEventListener('keydown',e=>{if(!modal)return;e.stopImmediatePropagation();if(e.code==='Escape'){e.preventDefault();close();}else if(e.code==='Tab'){const nodes=[...modal.querySelectorAll('button')],i=nodes.indexOf(document.activeElement);e.preventDefault();nodes[(i+(e.shiftKey?-1:1)+nodes.length)%nodes.length].focus();}},true);
  return {menu,mountHeader,refreshBadges,open,close,showResult,updateResult,pendingResult};
})();
