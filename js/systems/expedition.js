/* Schedule-driven solo expedition. Account resources and expedition gold are separate. */
G.Expedition = (() => {
  const R=G.ExpeditionRules;
  let run=null,draft=null,offer=[],note='',busy=false,lastHud=0,battleResult=null,battleOutro=null,eventSelectTimer=null,eventSelectOverlay=null,poolOverlay=null,poolReturnFocus=null,poolKeyHandler=null,prepModalOverlay=null,prepModalKeyHandler=null;
  const BATTLE_RESULT_MS=1500,EVENT_SELECT_MS=800,OUTRO_SLOWMO_S=1.5,OUTRO_DEPART_S=1.0,OUTRO_SPEED=0.5;
  const eventAccent=k=>({battle:'#67cfff',elite:'#c7a3ff',rift:'#ff70d9',fate:'#e5a6ff',shop:'#f6d584','item-shop':'#e6b3ee',peddler:'#f4b38e',training:'#bb9df0','pokemon-training':'#7fe7ff',wild:'#7ddeb4',rest:'#6df0c2',boss:'#ff7894','dark-tide-boss':'#c94bff','dark-tide-final':'#ff4fa3',start:'#94e6d4'})[k]||'#67cfff';
  function clearEventSelect(){
    if(eventSelectTimer){clearTimeout(eventSelectTimer);eventSelectTimer=null;}
    if(eventSelectOverlay){eventSelectOverlay.remove();eventSelectOverlay=null;}
    const box=$('journey-content');
    if(box){box.classList.remove('route-picking');box.style?.removeProperty?.('--pick-accent');}
  }
  const T=s=>G.T(s),L=(es,en,zh)=>G.I18n.lang==='zh'?zh:G.I18n.lang==='en'?en:es;
  const $=id=>document.getElementById(id),node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
  const eventName=k=>({battle:L('Combate','Battle','战斗'),elite:L('Combate de élite','Elite battle','精英战斗'),rift:L('Zona de grieta','Rift Zone','裂隙区域'),fate:L('Destino','Fate','命运'),shop:L('Tienda Pokémon','Pokémon shop','宝可梦商店'),'item-shop':L('Tienda de objetos','Supply shop','道具商店'),peddler:L('Mercader errante','Wandering merchant','流浪商人'),training:L('Dojo de movimientos','Skill training','技能修炼'),'pokemon-training':L('Sala Pokémon','Pokémon training room','宝可梦训练室'),wild:L('Exploración silvestre','Wild expedition','野外探险'),rest:L('Descanso','Rest stop','休整'),boss:L('Combate de jefe','Boss battle','BOSS战'),'dark-tide-boss':L('Frente a la Marea Oscura','Face the Dark Tide','直面黑潮'),'dark-tide-final':L('Juntos contra la Marea Oscura','Stand Against Dark Tide','共抗黑潮'),start:L('Partida','Start','出发')})[k];
  const eventIcon=k=>({battle:'⚔',elite:'✦',rift:'◈',fate:'✧',shop:'▣','item-shop':'▧',peddler:'♧',training:'✎','pokemon-training':'★',wild:'❧',rest:'⛺',boss:'♛','dark-tide-boss':'🌊','dark-tide-final':'✦',start:'⚑'})[k];
  const genNames=['Kanto','Johto','Hoenn','Sinnoh','Teselia','Kalos','Alola','Galar','Paldea'];
  const summary=()=>run?{...R.progress({day:run.day,arceus:run.arceus,cashout:run.cashout}),squadHp:run.squadHp,leagueTier:run.leagueTier??1,championRoad:!!run.championRoad,championRoadWon:!!run.championRoadWon,championRoadSeason:run.darkTide?.season||null}:null;
  function closePrepModal(){
    if(prepModalKeyHandler){removeEventListener('keydown',prepModalKeyHandler,true);prepModalKeyHandler=null;}
    if(prepModalOverlay){prepModalOverlay.remove();prepModalOverlay=null;}
  }
  function openPrepModal(title,contentEl){
    closePrepModal();
    const overlay=node('div','prep-info-modal open');
    const card=node('div','prep-modal-card');
    const head=node('div','prep-modal-head');
    head.append(node('h4','',title));
    const closeBtn=button('✕',closePrepModal,'prep-modal-close');
    closeBtn.setAttribute('aria-label',L('Cerrar','Close','关闭'));
    head.append(closeBtn);
    const body=node('div','prep-modal-body');
    if(typeof contentEl==='string')body.innerHTML=contentEl;
    else if(contentEl)body.append(contentEl);
    card.append(head,body);
    overlay.append(card);
    overlay.onclick=e=>{if(e.target===overlay)closePrepModal();};
    prepModalKeyHandler=e=>{if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();closePrepModal();}};
    addEventListener('keydown',prepModalKeyHandler,true);
    document.body.append(overlay);
    prepModalOverlay=overlay;
  }
  function header(title,sub){
    closePrepModal();
    document.body?.classList?.remove('journey-prep-active');
    const box=$('journey-content');box.replaceChildren();box.classList.remove('battle-loot-box','training-room','event-room','route-room','route-picking','shop-room','shop-redesign','is-locked','journey-prep-shell');box.style?.removeProperty?.('--pick-accent');const head=node('header','journey-head');head.append(node('small','journey-eyebrow',L('EXPEDICIÓN','EXPEDITION','小队远征')),node('h2','',title),node('p','',sub));box.append(head);if(run&&run.phase!=='shop')box.append(progressPanel());return box;
  }
  let hudCollapsed=null;
  const isHudCollapsed=()=>hudCollapsed===null?(typeof innerHeight==='number'&&innerHeight<=520):hudCollapsed;
  function progressPanel(){
    const panel=node('section','expedition-progress');panel.setAttribute('translate','no');if(!run)return panel;
    const collapsed=isHudCollapsed();
    const toggle=button(collapsed?L('Entrenador Lv.','Trainer Lv.','训练家 Lv.')+run.trainerLevel+' ▸':L('Ocultar panel ▾','Collapse ▾','收起 ▾'),()=>{hudCollapsed=!isHudCollapsed();const xp=$('expedition-progress-hud');if(xp){xp.classList.toggle('collapsed',isHudCollapsed());xp.dataset.state='';hud();}},'expedition-hud-toggle');
    toggle.type='button';panel.append(toggle);
    const p=run.captain,row=G.Economy.levelRow(run.trainerLevel),maxLv=G.Economy.maxLevel(run),cap=Number.isFinite(maxLv)&&run.trainerLevel>=maxLv,fmt=n=>Number(Math.max(0,n||0).toFixed(1)).toLocaleString();
    for(const [key,label,level,current,max,color] of [
      ['trainer',L('Entrenador','Trainer','训练家经验'),run.trainerLevel,run.trainerXp,row.xpToNext,'#ffd166'],
      ['pokemon',L('Pokémon','Pokémon','宝可梦经验'),p.level,p.xp,p.xpNext,'#78d9ff']]){
      const block=node('div','expedition-xp-row');block.dataset.xp=key;
      const head=node('div','expedition-xp-label');head.append(node('b','',label+' · Lv.'+level),node('span','',max?fmt(current)+' / '+fmt(max):'MAX'));
      const track=node('div','expedition-xp-track');track.setAttribute('role','progressbar');track.setAttribute('aria-label',label);track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax',String(max||1));track.setAttribute('aria-valuenow',String(Math.min(max||1,max?current:1)));
      const fill=node('span');fill.style.width=(max?Math.min(1,current/max):1)*100+'%';fill.style.background=color;track.append(fill);block.append(head,track);
      if(key==='trainer'&&cap)block.append(node('small','',L('Límite del ciclo','Cycle level cap','已达当前周期等级上限')));
      panel.append(block);
    }
    const maxH=G.TrainerTalents?.maxHp(run)||G.EconomyConfig.initial.squadHp||4,fmtH=n=>Number(Math.max(0,n||0).toFixed(2));
    const pips=Array.from({length:Math.max(1,Math.ceil(maxH))},(_,i)=>i+1<=run.squadHp+1e-6?'♥':i+0.5<=run.squadHp+1e-6?'❥':'♡').join('');
    const hp=node('div','expedition-squad-hp');hp.dataset.squadHp=run.squadHp;hp.textContent=L('Vida ent.','Trainer HP','训练家生命')+' '+pips+' ('+fmtH(run.squadHp)+' / '+fmtH(maxH)+')';if(run.squadShield>0)hp.append(node('span','squad-shield',' ◈ '+fmtH(run.squadShield)));const cBadge=G.ExpeditionEventUI?.cycleTypeBadge?.(run,true);if(cBadge)hp.append(cBadge);panel.append(hp);if(run.phase!=='combat'){const capHp=node('div','expedition-captain-hp'),track=node('span'),fill=node('i');fill.style.width=Math.max(0,p.hp/p.maxHp)*100+'%';track.append(fill);capHp.append(node('b','',L('Capitán','Captain','队长生命')+' '+Math.ceil(p.hp)+' / '+Math.ceil(p.maxHp)),track);panel.append(capHp);}if(G.TrainerTalentsUI)panel.append(G.TrainerTalentsUI.hud(run));return panel;
  }
  function button(text,fn,cls='btn'){const b=node('button',cls,text);b.type='button';b.onclick=fn;return b;}
  function portrait(p,size=72){return G.UI.spriteCanvas(p.spriteDex||p.dex,size,size,{scale:2,shiny:!!p.shiny,hero:true,lively:true});}
  function prepCard(title){
    const section=node('section','journey-prep-card');
    section.append(node('h3','',title));
    return section;
  }
  const PREP_TYPE_META={
    normal:{ico:'⚪',col:'#c8cdd6'},fire:{ico:'🔥',col:'#ff784f'},water:{ico:'💧',col:'#4da6ff'},
    grass:{ico:'🌿',col:'#56cf7b'},electric:{ico:'⚡',col:'#ffd84a'},ice:{ico:'❄️',col:'#7ae8ff'},
    fighting:{ico:'🥊',col:'#e06652'},poison:{ico:'☠️',col:'#b46ce6'},ground:{ico:'🏜️',col:'#d9a862'},
    flying:{ico:'🕊️',col:'#8ebfff'},psychic:{ico:'🔮',col:'#f075b4'},bug:{ico:'🐞',col:'#99cc47'},
    rock:{ico:'🪨',col:'#baa272'},ghost:{ico:'👻',col:'#886be0'},dragon:{ico:'🐉',col:'#6d7ef5'},
    dark:{ico:'🌙',col:'#787f96'},steel:{ico:'⚙️',col:'#9cb6cc'},fairy:{ico:'✨',col:'#ff99cc'}
  };
  const PREP_SKILL_META={
    projectile:{ico:'🏹',col:'#62b5ff'},melee:{ico:'⚔️',col:'#ff8a5b'},beam:{ico:'🔦',col:'#6ee0ff'},
    chain:{ico:'⛓️',col:'#ffd454'},area:{ico:'☄️',col:'#ff6e84'},meteor:{ico:'☄️',col:'#ff6e84'},
    bloom:{ico:'🌸',col:'#ff94c8'},nova:{ico:'🌸',col:'#ff94c8'},aura:{ico:'🌸',col:'#ff94c8'},
    orbit:{ico:'🪐',col:'#a88cff'},summon:{ico:'🐾',col:'#5cd9a4'},turret:{ico:'🐾',col:'#5cd9a4'},
    support:{ico:'💚',col:'#68e396'},buff:{ico:'💚',col:'#68e396'},dash:{ico:'💨',col:'#ff9c6e'},
    boomerang:{ico:'🪃',col:'#6ec8ff'},cone:{ico:'🌬️',col:'#80d8ff'},mine:{ico:'💣',col:'#ff8066'},trail:{ico:'🔥',col:'#ff9852'}
  };
  const PREP_REGION_META=[
    {ico:'🏔️',col:'#ff7a66',desc:['Clásica · Equilibrada','Classic · Balanced','经典初代伙伴 · 均衡池']},
    {ico:'🏯',col:'#ffd066',desc:['Torres · Aguante','Towers · Sustain','古都圣塔 · 续航偏重']},
    {ico:'🌊',col:'#52c4ff',desc:['Mar y tierra · Daño','Land & Sea · Burst','海陆双系 · 高爆发池']},
    {ico:'🌌',col:'#be89ff',desc:['Espacio-tiempo · Mítico','Spacetime · Legends','时空遗迹 · 传说密集']},
    {ico:'🏙️',col:'#78e0a4',desc:['Metrópoli · Versátil','Metro · Multi-style','都市双轨 · 多流派']},
    {ico:'💎',col:'#ff8cc6',desc:['Mega · Hada','Mega · Fairy focus','超进化核心 · 妖精偏重']},
    {ico:'🌺',col:'#ff9f5a',desc:['Islas · Tropical','Islands · Tropical','阿罗拉群岛 · 热带异彩']},
    {ico:'🛡️',col:'#7aa8ff',desc:['Estadios · Táctico','Stadiums · Tactical','伽勒尔赛场 · 战术池']},
    {ico:'🧭',col:'#74e6c8',desc:['Tesoro · Paradoja','Treasure · Paradox','帕底亚大坑 · 异象池']}
  ];
  const clamp01=v=>Math.max(0.14,Math.min(1,v));
  function hexToRgba(hex,a){
    const h=(hex||'#62b5ff').replace('#','');
    const n=parseInt(h.length===3?h.split('').map(c=>c+c).join(''):h,16);
    return `rgba(${(n>>16)&255},${(n>>8)&255},${n&255},${a})`;
  }
  function buildCaptainRadarSvg(stats,accent){
    const dims=[
      {label:L('PS','HP','生命'),val:clamp01((stats.hp-45)/130)},
      {label:L('ATQ','OFF','输出'),val:clamp01((Math.max(stats.atk,stats.spa)-0.45)/1.25)},
      {label:L('DEF','DEF','防御'),val:clamp01((((stats.defense+stats.spdef)/2)-0.45)/1.15)},
      {label:L('VEL','SPD','移速'),val:clamp01((stats.spd-70)/95)},
      {label:L('AGI','AGI','敏捷'),val:clamp01((stats.agility-35)/95)},
      {label:L('AGU','STA','耐力'),val:clamp01((stats.stamina-22)/65)}
    ];
    const cx=80,cy=68,r=44,n=dims.length;
    const pt=(i,ratio)=>{const a=-Math.PI/2+(i*Math.PI*2)/n;return [cx+Math.cos(a)*r*ratio,cy+Math.sin(a)*r*ratio];};
    const poly=ratio=>Array.from({length:n},(_,i)=>pt(i,ratio).map(v=>v.toFixed(1)).join(',')).join(' ');
    const valPoly=dims.map((d,i)=>pt(i,d.val).map(v=>v.toFixed(1)).join(',')).join(' ');
    const axes=dims.map((_,i)=>{const [x,y]=pt(i,1);return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(130,178,225,0.22)" stroke-width="1"/>`;}).join('');
    const dots=dims.map((d,i)=>{const [x,y]=pt(i,d.val);return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.8" fill="${accent}" stroke="#081424" stroke-width="1"/>`;}).join('');
    const labels=dims.map((d,i)=>{const [x,y]=pt(i,1.28);return `<text x="${x.toFixed(1)}" y="${(y+3).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#a8c7e4">${d.label}</text>`;}).join('');
    return `<svg viewBox="0 0 160 136" class="prep-radar-svg" xmlns="http://www.w3.org/2000/svg"><polygon points="${poly(1)}" fill="rgba(14,34,58,0.65)" stroke="rgba(120,170,220,0.3)" stroke-width="1"/><polygon points="${poly(0.66)}" fill="none" stroke="rgba(120,170,220,0.2)" stroke-width="1"/><polygon points="${poly(0.33)}" fill="none" stroke="rgba(120,170,220,0.16)" stroke-width="1"/>${axes}<polygon points="${valPoly}" fill="${accent}" fill-opacity="0.26" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>${dots}${labels}</svg>`;
  }
  function prepCaptain(mon,isChampionMode=false){
    const save=G.DB.save,perks=G.Upgrades.perks(G.DB.upgradesOf(mon.dex));
    const section=node('section','journey-prep-card prep-v2-card prep-captain-card');
    const head=node('div','prep-card-head');
    head.append(node('h3','','⚡ '+L('Capitán y equipo','Captain & Loadout','队长与配置')));
    const select=node('select','prep-captain-select');select.id='journey-captain';
    select.setAttribute('aria-label',L('Cambiar capitán','Change captain','更换队长'));
    for(const p of G.DEX.filter(p=>(G.DB.canUse?G.DB.canUse(p.dex):G.DB.owns(p.dex))&&G.SPRITE_META[p.dex])){
      const inv=!G.DB.owns(p.dex)?(save.invites?.[p.dex]||0):0;
      const locked=isChampionMode&&G.ChampionRoad?.isFamilyLocked?.(save,p.dex);
      const option=node('option','',T(p.name)+(inv?' (✉ ×'+inv+')':'')+(locked?L(' 🏆 [Campeón temporada]',' 🏆 [Season Champion]',' 🏆 [本赛季冠军阵容]'):''));
      option.value=p.dex;option.selected=p.dex===mon.dex;if(locked)option.disabled=true;select.append(option);
    }
    head.append(select);
    section.append(head);

    const move=G.Moves.instance(G.startMoveOf(mon.dex));
    const shiny=mon.dex===save.partner&&!!save.partnerShiny&&G.DB.ownsShiny(mon.dex);
    const primaryType=mon.types?.[0]||'normal';
    const accent=(PREP_TYPE_META[primaryType]?.col)||'#62b5ff';
    const glow=hexToRgba(accent,0.26);
    const stats=G.MonProgression.stats(mon.dex);

    const stage=node('div','cap-stage');
    const leftStack=node('div','cap-left-stack');

    // Hero banner
    const hero=node('div','cap-hero-banner');
    hero.style.setProperty('--cap-accent',accent);
    hero.style.setProperty('--cap-glow',glow);
    const avatarRing=node('div','cap-avatar-ring');
    avatarRing.append(portrait({...mon,shiny},56));
    const idBlock=node('div','cap-id-block');
    const nameRow=node('h4','');
    nameRow.append(document.createTextNode(T(mon.name)+' '));
    const kindTag=node('span','cap-role-tag',G.Moves.kindLabel(move)+' · '+G.Moves.classLabel(move));
    nameRow.append(kindTag);
    const badgeRow=node('div','cap-badges-row');
    for(const t of (mon.types||[])){
      const tb=node('span','prep-type-badge');
      const tc=PREP_TYPE_META[t]?.col||'#9cb6cc';
      tb.style.setProperty('--tc',tc);
      if(G.Icons?.html)tb.innerHTML=G.Icons.html('type:'+t,12);
      tb.append(node('span','',T(G.U.TYPE_NAME?.[t]||t)));
      badgeRow.append(tb);
    }
    const skillGrp=move?G.SquadBonds?.group?.(move.kind):'';
    if(skillGrp){
      const sb=node('span','prep-type-badge is-kind');
      const sm=PREP_SKILL_META[skillGrp]||PREP_SKILL_META[move.kind];
      sb.textContent=(sm?sm.ico+' ':'')+(G.SquadBonds?.label?.(skillGrp)||G.Moves.kindLabel(move));
      badgeRow.append(sb);
    }
    idBlock.append(nameRow,badgeRow);
    hero.append(avatarRing,idBlock);

    // 3 graphical loadout slots
    const ability=G.Abilities.equipped(save,mon.dex);
    const medal=G.AbilityDefs.BY_ID[save.abilityEquipped?.[mon.dex]];
    const leaderDef=G.LeaderAbilities?.definition(mon.dex);
    const leaderUnlocked=!!(leaderDef&&G.LeaderMedals?.unlocked?.(mon.dex));
    const leaderName=leaderDef?(leaderDef.name[G.I18n.lang]||leaderDef.name.en):'';
    const abilText=leaderDef?(leaderUnlocked?leaderName:L('Bloqueada · ','Locked · ','未解锁 · ')+leaderName):(ability&&medal?T(medal.name):L('Ninguna','None','未装备'));
    const abilTip=leaderDef?(leaderUnlocked?`${L('Habilidad de capitán activa','Active captain ability','队长特性已激活')}：${leaderName}`:L('Desbloquea la gema de habilidad de esta familia para usar la habilidad de capitán y su movimiento Z.','Unlock this family’s ability gem to use its captain ability and Z move.','解锁对应特性宝石后才可使用队长特性及主动Z招式。')):`${L('Habilidad equipada','Equipped ability','已装备特性')}：${abilText}`;
    const abilCol=leaderDef?(leaderUnlocked?'#ffd46a':'#94a3b8'):'#ffd46a';
    const mega=save.megaEquipped?.[mon.dex];
    const active=G.Items.ACTIVE[G.Equipment.active(save,mon.dex)];
    const carried=G.Mega.owns(save,mega)?G.Mega.label(mega):active?T(active.name):L('Ninguno','None','未携带');

    const slots=node('div','loadout-slots');
    const addSlot=(icoCls,icoTxt,labelTxt,valTxt,titleTxt,valCol)=>{
      const slot=node('div','loadout-slot');
      slot.title=titleTxt||valTxt;
      const ico=node('span','slot-ico '+icoCls,icoTxt);
      const txt=node('div','slot-txt');
      txt.append(node('small','',labelTxt));
      const b=node('b','',valTxt);
      if(valCol)b.style.color=valCol;
      txt.append(b);
      slot.append(ico,txt);
      slots.append(slot);
    };
    addSlot('move','⚡',L('Mov. inicial','Start move','起始招式'),T(move.name),`${T(move.name)} · ${G.Moves.kindLabel(move)} · ${G.Moves.classLabel(move)}`);
    addSlot('ability','✨',L('Habilidad','Ability','队长特性'),abilText,abilTip,abilCol);
    addSlot('item','🧪',L('Equipo','Equipment','起始携带'),carried,`${L('Equipo inicial','Starting equipment','起始携带')}：${carried}`);

    leftStack.append(hero,slots);

    const bans=(save.pban?.[mon.dex]||[]).slice(0,perks.bans).map(id=>G.Moves.BY_ID[id]).filter(Boolean);
    if(bans.length){
      const banNote=node('div','prep-ban-pill',`🚫 ${L('Vetados','Banned','禁学招式')}: ${bans.map(m=>T(m.name)).join(' / ')}`);
      leftStack.append(banNote);
    }

    // 5-tier captain ability star-track button
    if(leaderDef){
      const trackBtn=node('button','tier-track'+(leaderUnlocked?'':' locked'));
      trackBtn.type='button';
      trackBtn.innerHTML=`<div class="tier-nodes"><span class="tier-dot">Ⅰ</span><span class="tier-line"></span><span class="tier-dot">Ⅱ</span><span class="tier-line"></span><span class="tier-dot">Ⅲ</span><span class="tier-line"></span><span class="tier-dot">Ⅳ</span><span class="tier-line"></span><span class="tier-dot">Ⅴ</span></div><span class="tier-track-label">${leaderUnlocked?L('Habilidad del capitán','Captain 5-tier ability','队长五段特性详情'):L('Requiere gema de habilidad','Requires ability gem','队长特性 · 需解锁特性宝石')} ▸</span>`;
      trackBtn.onclick=()=>{
        const card=G.LeaderAbilitiesUI?.card(mon.dex,1);
        if(card)openPrepModal(`⚡ ${T(mon.name)} · ${L('Habilidad del capitán','Captain Ability','队长五段特性')}`,card);
      };
      leftStack.append(trackBtn);
    }

    // Right: clickable 6-axis SVG Radar Card -> opens 8-dim stats modal
    const radarBtn=node('button','radar-card');
    radarBtn.type='button';
    radarBtn.title=L('Ver los 8 atributos base','View 8 base stats','点击查看 8 维基础数值');
    radarBtn.innerHTML=buildCaptainRadarSvg(stats,accent)+`<span class="radar-caption">📊 ${L('8 atributos','8-stat details','8 维数值详情')} ▸</span>`;
    radarBtn.onclick=()=>{
      const rows=[
        [L('PS','HP','生命'),stats.hp,clamp01((stats.hp-45)/130),'#5ce09b'],
        [L('Ataque','Attack','物攻'),stats.atk,clamp01((stats.atk-0.45)/1.25),'#ff9f5a'],
        [L('At. esp.','Sp. Atk','特攻'),stats.spa,clamp01((stats.spa-0.45)/1.25),'#c48eff'],
        [L('Defensa','Defense','物防'),stats.defense,clamp01((stats.defense-0.45)/1.15),'#62b5ff'],
        [L('Def. esp.','Sp. Def','特防'),stats.spdef,clamp01((stats.spdef-0.45)/1.15),'#74d6ff'],
        [L('Velocidad','Speed','移速'),stats.spd,clamp01((stats.spd-70)/95),'#ffd46a'],
        [L('Agilidad','Agility','敏捷'),stats.agility,clamp01((stats.agility-35)/95),'#7df0d4'],
        [L('Aguante','Stamina','耐力'),stats.stamina,clamp01((stats.stamina-22)/65),'#ff8eb0']
      ];
      const html=`<div class="stat-bars-modal">${rows.map(([k,v,pct,col])=>`<div class="sbm-row"><div class="sbm-top"><span>${k}</span><b translate="no">${G.PlayerStats.fmt(v)}</b></div><div class="t-track"><div class="t-fill" style="width:${Math.round(pct*100)}%;background:${col}"></div></div></div>`).join('')}</div>`;
      openPrepModal(`📊 ${T(mon.name)} · ${L('8 atributos base (con IV)','8 Base Stats (with IVs)','8 维基础属性（含个体修正）')}`,html);
    };

    stage.append(leftStack,radarBtn);
    section.append(stage);
    return {section,select};
  }
  function prepItemsData(){
    const pack=G.CardPacks.normalize(G.DB.save);
    const available=[],disabled=[],locked=[];
    for(const item of G.Items.LIST){
      if(G.Items.permitted(item))available.push(item);
      else if(pack.taken['item:'+item.id]&&pack.disabled[item.id])disabled.push(item);
      else locked.push(item);
    }
    return {available,disabled,locked,total:G.Items.LIST.length};
  }
  function prepItems(){
    const wrap=node('div','prep-items-pane');
    const {available,disabled,locked}=prepItemsData();
    const renderTile=(item,kind)=>{
      const tile=node('div','item-tile'+(kind==='available'&&item.boss?' boss':'')+(kind==='disabled'?' disabled':'')+(kind==='locked'?' locked':''));
      tile.dataset.itemId=item.id;
      tile.title=`${T(item.name)}\n${T(item.desc||'')}`;
      const ico=node('span','ico');
      if(G.Icons?.html)ico.innerHTML=G.Icons.html(G.Items.icon(item.id),24);
      else ico.textContent='🎒';
      tile.append(ico,node('span','item-tile-name',T(item.name)));
      return tile;
    };
    const makeGroup=(title,entries,kind,noteTxt,col)=>{
      const box=node('div','fruit-group-box');
      const head=node('div','fg-head');
      const b=node('b','',title+' ');
      const cnt=node('span','',entries.length+L('',' items',' 项'));
      if(col)cnt.style.color=col;
      b.append(cnt);
      head.append(b);
      if(noteTxt)head.append(node('small','fg-sub',noteTxt));
      box.append(head);
      if(!entries.length){
        box.append(node('p','note',L('Ninguno','None','无')));
      }else{
        const grid=node('div','item-icon-grid');
        for(const item of entries)grid.append(renderTile(item,kind));
        box.append(grid);
      }
      return box;
    };
    wrap.append(makeGroup(L('Objetos activos','Active item pool','已启用道具池'),available,'available',L('Ajusta en colección de paquetes','Manage in Pack Collection','可在卡包收藏中调整')));
    if(disabled.length)wrap.append(makeGroup(L('Objetos desactivados','Disabled items','已禁用道具'),disabled,'disabled',null,'#ff94a8'));
    if(locked.length){
      const det=node('details','prep-locked-items');
      det.append(node('summary','',`${L('Sin desbloquear','Locked items','未解锁道具')} · ${locked.length}`));
      const grid=node('div','item-icon-grid');
      for(const item of locked)grid.append(renderTile(item,'locked'));
      det.append(grid);
      wrap.append(det);
    }
    return wrap;
  }
  function prepFruitsData(){
    const save=G.DB.save,pack=G.CardPacks.normalize(save),taken=pack.taken||{};
    const all=(G.ExpeditionCards?.FRUITS||[]).map(f=>({
      def:f,
      id:f.id,
      unlocked:!!taken[f.id]||(f.id.startsWith('fruit:type:')&&!!taken['fruit:type'])||(f.id.startsWith('fruit:skill:')&&!!taken['fruit:skill'])||(f.id.startsWith('fruit:slot:')&&!!taken['fruit:slot']),
      disabled:G.ExpeditionGrowth?.isFruitDisabled?.(f.id,save)||false
    }));
    const unlockedAll=all.filter(x=>x.unlocked);
    const enabledCount=unlockedAll.filter(x=>!x.disabled).length;
    return {save,unlockedAll,enabledCount,total:unlockedAll.length};
  }
  function fruitVisualMeta(id,fullTitle){
    if(id==='fruit:crit')return {ico:'🎯',col:'#ff9c54',short:L('Crítico','Crit','暴击')};
    if(id==='fruit:critDamage')return {ico:'💥',col:'#ff667a',short:L('Daño crít.','Crit DMG','爆伤')};
    if(id==='fruit:hormone')return {ico:'🧪',col:'#be89ff',short:L('Hormona','Hormone','激素')};
    if(id.startsWith('fruit:skill:')){
      const k=id.slice(12);
      const m=PREP_SKILL_META[k]||{ico:'✨',col:'#70c5ff'};
      return {ico:m.ico,col:m.col,short:G.SquadBonds?.label?.(k)||fullTitle.replace(/^全队|技能果实$/g,'')};
    }
    if(id.startsWith('fruit:type:')){
      const t=id.slice(11);
      const m=PREP_TYPE_META[t]||{ico:'⚪',col:'#c8cdd6'};
      return {ico:m.ico,col:m.col,short:T(G.U.TYPE_NAME?.[t]||t)};
    }
    if(id.startsWith('fruit:slot:')){
      const idx=Math.max(1,parseInt(id.slice(11),10)||1);
      const circled=['①','②','③','④','⑤','⑥','⑦','⑧','⑨'];
      return {ico:circled[idx-1]||String(idx),col:'#70c5ff',short:L(`Puesto ${idx}`,`Slot ${idx}`,`${idx} 号位`)};
    }
    return {ico:'🍓',col:'#5ce09b',short:fullTitle};
  }
  function prepFruits(onChange,uiState){
    const wrap=node('div','prep-fruits-pane');
    const {save,unlockedAll,enabledCount,total}=prepFruitsData();
    const ratio=total>0?enabledCount/total:0;
    const pct=Math.round(ratio*100);
    const dash=119.4,offset=(dash*(1-ratio)).toFixed(1);
    const purityLabel=total===0
      ?L('Solo frutas base','Base fruits only','仅基础 3 果')
      :enabledCount<=6?L('Alta pureza · Enfoque directo','High purity · Focused build','极高纯度 · 构筑定向聚焦')
      :enabledCount<=15?L('Equilibrado · Progreso estable','Balanced · Steady growth','均衡卡池 · 稳定成长')
      :L('Amplio · Mayor variedad','Wide pool · High variety','宽泛卡池 · 随机度较高');

    const banner=node('div','purity-banner');
    banner.innerHTML=`
      <div class="purity-ring" title="${L('Proporción de frutas activas','Active advanced fruit ratio','已启用非基础果实占比')}">
        <svg viewBox="0 0 44 44">
          <circle cx="22" cy="22" r="19" fill="none" stroke="rgba(92,224,155,0.16)" stroke-width="4.5"/>
          <circle cx="22" cy="22" r="19" fill="none" stroke="#5ce09b" stroke-width="4.5" stroke-dasharray="${dash}" stroke-dashoffset="${offset}" stroke-linecap="round"/>
        </svg>
        <b translate="no">${enabledCount}</b>
      </div>
      <div class="purity-info">
        <div class="purity-top">
          <b>${L('Pureza del grupo','Pool focus','卡池聚焦度')}：${purityLabel}</b>
          <span translate="no">${L('Activas','Active','已启')} ${enabledCount} / ${total} (${pct}%)</span>
        </div>
        <div class="base-pills">
          <span class="base-pill">🔒 ${L('PS','HP','生命')}</span>
          <span class="base-pill">🔒 ${L('Ataques','Attacks','双攻')}</span>
          <span class="base-pill">🔒 ${L('Defensas','Defenses','双防')}</span>
          <span class="base-pills-note">${L('3 frutas base siempre activas','Base 3 always active','基础 3 果固定启用')}</span>
        </div>
      </div>
    `;
    wrap.append(banner);

    if(!unlockedAll.length){
      const empty=node('div','fruit-group-box prep-empty-box');
      empty.append(node('p','note',L('Desbloquea frutas avanzadas en el paquete La larga marcha.','Unlock advanced fruits in the Long March Pack.','尚未解锁非基础果实，可在「长征之路卡包」中抽取解锁。')));
      wrap.append(empty);
      return wrap;
    }

    const groups=[
      {key:'general',label:L('Frutas generales','General fruits','通用果实'),list:unlockedAll.filter(x=>['fruit:crit','fruit:critDamage','fruit:hormone'].includes(x.id))},
      {key:'skill',label:L('Frutas de habilidad','Skill fruits','技能流派果实'),list:unlockedAll.filter(x=>x.id.startsWith('fruit:skill:'))},
      {key:'type',label:L('Frutas de tipo','Type fruits','属性果实'),list:unlockedAll.filter(x=>x.id.startsWith('fruit:type:'))},
      {key:'slot',label:L('Frutas de puesto','Slot fruits','号位果实'),list:unlockedAll.filter(x=>x.id.startsWith('fruit:slot:'))}
    ].filter(g=>g.list.length>0);

    const filterKey=uiState?.fruitFilter||'all';
    const filters=[
      ['all',L('Todas','All','全部')],
      ...groups.map(g=>[g.key,{general:L('General','General','通用'),skill:L('Habilidad','Skill','技能'),type:L('Tipo','Type','属性'),slot:L('Puesto','Slot','号位')}[g.key]||g.label])
    ];
    const catBar=node('div','fruit-cat-pills');
    for(const [k,lbl] of filters){
      const b=button(lbl,()=>{if(uiState)uiState.fruitFilter=k;onChange?.();},'cat-pill'+(filterKey===k?' active':''));
      b.dataset.fcat=k;
      catBar.append(b);
    }
    wrap.append(catBar);

    const visible=groups.filter(g=>filterKey==='all'||filterKey===g.key);
    for(const grp of visible){
      const activeN=grp.list.filter(x=>!x.disabled).length;
      const box=node('div','fruit-group-box');
      box.dataset.fruitGroup=grp.key;
      const head=node('div','fg-head');
      const b=node('b','',grp.label+' ');
      b.append(node('span','',`${activeN}/${grp.list.length}`));
      const batch=node('div','fg-batch');
      const allOn=button(L('Activar','All on','全启'),()=>{G.ExpeditionGrowth?.setFruitsDisabled?.(grp.list.map(x=>x.id),false,save);onChange?.();},'prep-mini-btn');
      const allOff=button(L('Desactivar','All off','全禁'),()=>{G.ExpeditionGrowth?.setFruitsDisabled?.(grp.list.map(x=>x.id),true,save);onChange?.();},'prep-mini-btn');
      allOn.disabled=activeN===grp.list.length;
      allOff.disabled=activeN===0;
      batch.append(allOn,allOff);
      head.append(b,batch);
      box.append(head);

      const grid=node('div','fruit-tiles-grid');
      for(const item of grp.list){
        const title=G.CardPacks?.local?G.CardPacks.local(item.def.name):(item.def.name?.zh||item.def.name?.en||item.id);
        const desc=G.CardPacks?.local?G.CardPacks.local(item.def.desc):'';
        const vm=fruitVisualMeta(item.id,title);
        const tile=button('',()=>{G.ExpeditionGrowth?.toggleFruitDisabled?.(item.id,save);onChange?.();},'f-tile'+(item.disabled?'':' enabled'));
        tile.style.setProperty('--fc',vm.col);
        tile.dataset.fruitToggle=item.id;
        tile.setAttribute('aria-pressed',String(!item.disabled));
        tile.title=desc?`${title}\n${desc}`:title;
        tile.append(node('span','f-tile-ico',vm.ico),node('span','f-tile-name',vm.short),node('span','f-tile-check','✓'));
        grid.append(tile);
      }
      box.append(grid);
      wrap.append(box);
    }
    return wrap;
  }
  function buildPoolData(gens){
    const pool=R.pool(gens);
    const fallback=entries=>entries.length?entries:pool;
    const foes=new Map();
    for(const day of [1,5,9,13])for(const mon of fallback(R.encounterCandidates(pool,day,false)))foes.set(mon.dex,mon);
    const bosses=fallback(R.encounterCandidates(pool,20,true));
    const bossDex=new Set(bosses.map(mon=>mon.dex));
    const recruitByLoot=new Set(R.shopFamilies([...foes.values()]).map(mon=>mon.dex));
    const encounters=new Map([...foes,...bosses.map(mon=>[mon.dex,mon])]);
    if(G.DEX_BY[493])encounters.set(493,G.DEX_BY[493]);
    const enrich=(mon,isRecruit)=>{
      const moveId=G.FIXED_SKILLS?.[mon.dex]||G.Moves.startFor(mon);
      const move=G.Moves.BY_ID[moveId]||null;
      const skillGroup=move?G.SquadBonds.group(move.kind):'';
      const eggs=G.EGG_GROUPS?.[mon.dex]||[15];
      const quality=G.ExpeditionQuality?.quality?G.ExpeditionQuality.quality(mon):1;
      return {mon,dex:mon.dex,name:T(mon.name),types:mon.types||[],eggs,moveId,move,skillGroup,quality,isRecruit};
    };
    const recruit=R.shopFamilies(pool).sort((a,b)=>a.dex-b.dex).map(m=>enrich(m,true));
    const enemy=[...encounters.values()].sort((a,b)=>a.dex-b.dex).map(m=>enrich(m,false));
    return {gens,pool,foes,bossDex,recruitByLoot,sources:{recruit,enemy}};
  }
  function filterRunPool(gens,opts={}){
    const data=buildPoolData(gens);
    const mode=opts.mode==='enemy'?'enemy':'recruit';
    const type=opts.type||'all',tag=opts.tag||'all',quality=opts.quality||'all',query=(opts.query||'').trim().toLowerCase();
    return data.sources[mode].filter(entry=>{
      if(type!=='all'&&!entry.types.includes(type))return false;
      if(tag!=='all'){
        if(tag.startsWith('skill:')){if(entry.skillGroup!==tag.slice(6))return false;}
        else if(tag.startsWith('egg:')){if(!entry.eggs.includes(Number(tag.slice(4))))return false;}
      }
      if(quality!=='all'&&entry.quality!==Number(quality))return false;
      if(query){
        const typeNames=entry.types.map(t=>T(G.U.TYPE_NAME[t]||t));
        const eggNames=entry.eggs.map(e=>G.ExpeditionTerms?.egg?G.ExpeditionTerms.egg(e):String(e));
        const skillName=entry.move?T(entry.move.name):'';
        const kindName=entry.move?G.Moves.kindLabel(entry.move):'';
        const bondName=entry.skillGroup?G.SquadBonds.label(entry.skillGroup):'';
        const hay=[entry.name,entry.mon.name,'#'+entry.dex,...typeNames,...eggNames,skillName,kindName,bondName];
        if(!hay.some(v=>String(v||'').toLowerCase().includes(query)))return false;
      }
      return true;
    });
  }
  const poolModalOpen=()=>!!poolOverlay&&poolOverlay.isConnected;
  function closePoolModal(focus=true){
    if(poolKeyHandler){removeEventListener('keydown',poolKeyHandler,true);poolKeyHandler=null;}
    if(poolOverlay){poolOverlay.remove();poolOverlay=null;}
    const rf=poolReturnFocus;poolReturnFocus=null;
    if(focus&&rf?.isConnected)rf.focus({preventScroll:true});
  }
  function openPoolModal(gens,returnFocus=null){
    gens=gens||run?.gens||draft?.gens;
    if(!gens?.length)return false;
    closePoolModal(false);
    poolReturnFocus=returnFocus||document.activeElement;
    const data=buildPoolData(gens);
    let mode='recruit',typeFilter='all',tagFilter='all',qualityFilter='all',query='';
    const overlay=node('div','pool-modal-overlay');overlay.id='expedition-pool-modal';
    overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
    overlay.setAttribute('aria-labelledby','pool-modal-heading');overlay.setAttribute('translate','no');
    const dialog=node('section','pool-modal-card');
    const head=node('header','pool-modal-head');
    const headLeft=node('div');
    headLeft.append(node('small','journey-eyebrow',L('CATÁLOGO DE LA EXPEDICIÓN','EXPEDITION POOL','本局宝可梦图鉴')),node('h2','',L('Pokémon de esta partida','Pokémon in this run','本局宝可梦')));
    headLeft.lastChild.id='pool-modal-heading';
    const regions=node('div','journey-prep-regions pool-modal-regions');
    for(const g of gens)regions.append(node('span','',T(genNames[g-1])));
    headLeft.append(regions);
    const closeBtn=button('×',()=>closePoolModal(),'btn small pool-modal-close');closeBtn.id='pool-modal-close';closeBtn.setAttribute('aria-label',L('Cerrar','Close','关闭'));
    head.append(headLeft,closeBtn);

    const tabs=node('div','pool-modal-tabs');
    const tabRecruit=button(L('Reclutables','Recruitable','可招募')+' · '+data.sources.recruit.length,()=>{mode='recruit';rebuildFilterOptions();renderGrid();},'btn small pool-tab on');
    tabRecruit.dataset.poolSource='recruit';
    const tabEnemy=button(L('Encuentros','Encounters','战斗遭遇')+' · '+data.sources.enemy.length,()=>{mode='enemy';rebuildFilterOptions();renderGrid();},'btn small pool-tab');
    tabEnemy.dataset.poolSource='enemy';
    tabs.append(tabRecruit,tabEnemy);

    const filters=node('div','pool-modal-filters');
    const typeSel=node('select');typeSel.dataset.poolFilter='type';typeSel.setAttribute('aria-label',L('Filtrar por tipo','Filter by type','按属性筛选'));
    const tagSel=node('select');tagSel.dataset.poolFilter='tag';tagSel.setAttribute('aria-label',L('Filtrar por etiqueta','Filter by tag','按标签筛选'));
    const qualitySel=node('select');qualitySel.dataset.poolFilter='quality';qualitySel.setAttribute('aria-label',L('Filtrar por rareza','Filter by rarity','按稀有度筛选'));
    const searchInput=node('input');searchInput.type='search';searchInput.dataset.poolFilter='query';
    searchInput.placeholder=L('Nombre, #dex o movimiento','Name, #dex or move','搜索名称、编号或招式');
    searchInput.setAttribute('aria-label',searchInput.placeholder);
    const resetBtn=button(L('Limpiar','Reset','重置'),()=>{typeFilter='all';tagFilter='all';qualityFilter='all';query='';typeSel.value='all';tagSel.value='all';qualitySel.value='all';searchInput.value='';renderGrid();},'btn small pool-reset-btn');
    filters.append(typeSel,tagSel,qualitySel,searchInput,resetBtn);

    const summaryBar=node('div','pool-modal-summary');
    const grid=node('div','pool-modal-grid');

    function rebuildFilterOptions(){
      tabRecruit.classList.toggle('on',mode==='recruit');
      tabEnemy.classList.toggle('on',mode==='enemy');
      const list=data.sources[mode];
      const presentTypes=[...new Set(list.flatMap(e=>e.types))].sort((a,b)=>T(G.U.TYPE_NAME[a]||a).localeCompare(T(G.U.TYPE_NAME[b]||b)));
      typeSel.replaceChildren(new Option(L('Todos los tipos','All types','全部属性'),'all'));
      for(const t of presentTypes)typeSel.append(new Option(T(G.U.TYPE_NAME[t]||t),t));
      if(![...typeSel.options].some(o=>o.value===typeFilter))typeFilter='all';
      typeSel.value=typeFilter;

      tagSel.replaceChildren(new Option(L('Todas las etiquetas','All tags','全部标签'),'all'));
      const presentSkills=[...new Set(list.map(e=>e.skillGroup).filter(Boolean))];
      if(presentSkills.length){
        const grpSkill=document.createElement('optgroup');grpSkill.label=L('Vínculo de oficio','Class bond','职业羁绊');
        for(const k of G.SquadBonds.KINDS.filter(k=>presentSkills.includes(k)))grpSkill.append(new Option(G.SquadBonds.label(k),'skill:'+k));
        tagSel.append(grpSkill);
      }
      if(![...tagSel.querySelectorAll('option')].some(o=>o.value===tagFilter))tagFilter='all';
      tagSel.value=tagFilter;

      qualitySel.replaceChildren(new Option(L('Todas las rarezas','All rarities','全部稀有度'),'all'));
      const presentQualities=[...new Set(list.map(e=>e.quality))].sort((a,b)=>a-b);
      for(const q of presentQualities){
        const sample=list.find(e=>e.quality===q)?.mon;
        const label=sample&&G.ExpeditionQuality?.label?G.ExpeditionQuality.label(sample):(G.I18n.lang==='zh'?q+'品':'Q'+q);
        qualitySel.append(new Option(label,String(q)));
      }
      if(![...qualitySel.options].some(o=>o.value===qualityFilter))qualityFilter='all';
      qualitySel.value=qualityFilter;
    }

    function renderGrid(){
      const matched=filterRunPool(gens,{mode,type:typeFilter,tag:tagFilter,quality:qualityFilter,query});
      const total=data.sources[mode].length;
      const activeFilters=typeFilter!=='all'||tagFilter!=='all'||qualityFilter!=='all'||!!query.trim();
      resetBtn.disabled=!activeFilters;
      summaryBar.textContent=L(`Mostrando ${matched.length} de ${total} Pokémon`,`Showing ${matched.length} of ${total} Pokémon`,`共显示 ${matched.length} / ${total} 只宝可梦`)+(mode==='recruit'?L(' · Pulsa una ficha para ver detalles',' · Click a card to view details',' · 点击卡片查看详情'):'');
      grid.replaceChildren();
      if(!matched.length){
        grid.append(node('p','pool-modal-empty',L('Ningún Pokémon coincide con los filtros actuales.','No Pokémon match the current filters.','没有符合当前筛选条件的宝可梦。')));
        return;
      }
      for(const entry of matched){
        const mon=entry.mon;
        const card=node('article','pool-mon-card quality-'+entry.quality+(entry.isRecruit?' pool-mon-clickable':''));
        card.dataset.poolDex=mon.dex;card.dataset.quality=entry.quality;
        card.style.setProperty('--quality-color',G.ExpeditionQuality?.color?.(mon)||'#8ec5e8');
        const glyph=G.UI.spriteCanvas(mon.dex,52,52,{portrait:true,hero:true,shadow:false});
        glyph.setAttribute('aria-hidden','true');
        const info=node('div','pool-mon-info');
        const titleRow=node('div','pool-mon-title');
        titleRow.append(node('h4','',entry.name),node('span','pool-mon-rarity',G.ExpeditionQuality?.label?G.ExpeditionQuality.label(mon):('Q'+entry.quality)));
        info.append(titleRow);
        const chips=node('div','pool-mon-chips');
        for(const t of entry.types){const c=node('span','pool-chip pool-chip-type',T(G.U.TYPE_NAME[t]||t));chips.append(c);}
        if(entry.skillGroup)chips.append(node('span','pool-chip pool-chip-skill',G.SquadBonds.label(entry.skillGroup)));
        info.append(chips);
        if(entry.isRecruit){
          info.append(node('p','pool-mon-move',(entry.move?T(entry.move.name)+' · '+G.Moves.kindLabel(entry.move):'')+' · '+L('Tienda','Shop','商店')));
          card.tabIndex=0;card.setAttribute('role','button');
          const openDetail=()=>G.SquadUI?.showCandidateDetail?.({dex:mon.dex,rank:1,moveId:entry.moveId,label:L('Pokémon de esta partida','Run Pokémon pool','本局宝可梦'),returnFocus:card});
          card.onclick=openDetail;
          card.onkeydown=e=>{if(e.code==='Enter'||e.code==='Space'){e.preventDefault();openDetail();}};
        }else{
          const labels=[];
          if(data.foes.has(mon.dex))labels.push(L('Oleadas','Waves','战斗波次'));
          if(data.bossDex.has(mon.dex))labels.push('BOSS');
          if(mon.dex===493)labels.push(L('Jefe cada 60 días','Every 60 days boss','每 60 天首领'));
          info.append(node('p','pool-mon-move',labels.join(' · ')));
        }
        card.append(glyph,info);
        grid.append(card);
      }
    }

    typeSel.onchange=()=>{typeFilter=typeSel.value;renderGrid();};
    tagSel.onchange=()=>{tagFilter=tagSel.value;renderGrid();};
    qualitySel.onchange=()=>{qualityFilter=qualitySel.value;renderGrid();};
    searchInput.oninput=()=>{query=searchInput.value;renderGrid();};

    dialog.append(head,tabs,filters,summaryBar,grid);
    overlay.append(dialog);
    document.body.append(overlay);
    poolOverlay=overlay;
    overlay.onclick=e=>{if(e.target===overlay)closePoolModal();};
    poolKeyHandler=e=>{
      if(poolOverlay!==overlay)return;
      if(G.SquadUI?.previewOpen?.())return;
      if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();closePoolModal();}
    };
    addEventListener('keydown',poolKeyHandler,true);
    rebuildFilterOptions();renderGrid();
    closeBtn.focus({preventScroll:true});
    return true;
  }
  function prepCandidates(gens,onGenerate,uiState){
    const wrap=node('div','prep-pool-pane');
    if(!gens){
      const slots=node('div','region-slots');
      for(let i=1;i<=3;i++){
        const card=node('div','region-slot-card');
        card.innerHTML=`<div class="region-emblem">❓</div><b>${L(`Región ${i}`,`Region Slot ${i}`,`地区槽位 ${i}`)}</b><small>${L('Por sortear','Pending roll','待抽取世代')}</small>`;
        slots.append(card);
      }
      const callout=node('div','fruit-group-box prep-pool-callout');
      callout.append(
        node('b','',L('Las regiones se sortean al iniciar la partida','Regions roll live when you start','点击「开始游戏」后现场抽取本局世代')),
        node('span','',L('Al pulsar «Iniciar partida» se sortearán 3 generaciones (la de tu capitán + 2 aleatorias) y quedará bloqueada la expedición.','Clicking "Start Game" rolls 3 generations (captain’s region + 2 random) and immediately locks the expedition.','配置完成后点击「开始游戏」，系统将滚动随机抽取本局 3 个世代（含队长世代 + 2 个随机世代）并锁定本局出征。'))
      );
      wrap.append(slots,callout);
      return wrap;
    }

    const slots=node('div','region-slots');
    for(const g of gens){
      const m=PREP_REGION_META[g-1]||{ico:'🗺️',col:'#62b5ff',desc:['Región','Region','远征世代']};
      const card=node('div','region-slot-card filled');
      card.style.setProperty('--rc',m.col);
      card.innerHTML=`<div class="region-emblem">${m.ico}</div><b>${T(genNames[g-1])}</b><small>${L(m.desc[0],m.desc[1],m.desc[2])}</small>`;
      slots.append(card);
    }
    wrap.append(slots);

    const data=buildPoolData(gens);
    const bar=node('div','prep-pool-head');
    bar.append(node('span','prep-pool-count',L(`Reclutables: ${data.sources.recruit.length} familias`,`Recruitable: ${data.sources.recruit.length} families`,`本局可招募（共 ${data.sources.recruit.length} 家族）`)));
    const openFullBtn=button('🔍 '+L('Catálogo y filtros','Full Pool & Filters','筛选全部候选'),()=>openPoolModal(gens,openFullBtn),'prep-mini-btn');
    openFullBtn.id='prep-pool-btn';openFullBtn.dataset.prepPoolBtn='true';
    bar.append(openFullBtn);
    wrap.append(bar);

    let mode=uiState?.poolMode==='enemy'?'enemy':'recruit';
    let page=uiState?.poolPage||0;
    const toolbar=node('div','prep-pool-toolbar');
    const picker=node('select');picker.setAttribute('aria-label',L('Origen','Source','来源'));
    for(const [id,name] of [['recruit',L('Reclutables','Recruitable','可招募')],['enemy',L('Encuentros','Encounters','战斗遭遇')]]){
      const o=node('option','',name+' · '+data.sources[id].length);
      o.value=id;o.selected=id===mode;picker.append(o);
    }
    const search=node('input');search.type='search';search.value=uiState?.poolQuery||'';
    search.placeholder=L('Buscar nombre, tipo o mov.','Search name, type or move','搜索名称、属性或招式');
    search.setAttribute('aria-label',search.placeholder);
    toolbar.append(picker,search);
    wrap.append(toolbar);

    const results=node('div','pool-grid');
    const nav=node('div','prep-pool-nav'),counter=node('span');
    const previous=button('◀',()=>{page--;if(uiState)uiState.poolPage=page;renderList();},'prep-mini-btn');
    const nextPage=button('▶',()=>{page++;if(uiState)uiState.poolPage=page;renderList();},'prep-mini-btn');
    nav.append(previous,counter,nextPage);

    function renderList(){
      const query=search.value.trim().toLowerCase();
      if(uiState)uiState.poolQuery=search.value;
      const found=data.sources[mode].filter(entry=>{
        if(!query)return true;
        const typeNames=entry.types.map(t=>T(G.U.TYPE_NAME?.[t]||t));
        const moveName=entry.move?T(entry.move.name):'';
        return [entry.name,entry.mon.name,'#'+entry.dex,...typeNames,moveName].some(v=>v.toLowerCase().includes(query));
      });
      const perPage=10,pages=Math.max(1,Math.ceil(found.length/perPage));
      page=Math.max(0,Math.min(page,pages-1));
      if(uiState)uiState.poolPage=page;
      previous.disabled=page===0;nextPage.disabled=page+1>=pages;
      counter.textContent=found.length?`${page+1} / ${pages}`:L('Sin resultados','No results','没有匹配结果');
      results.replaceChildren();
      for(const entry of found.slice(page*perPage,(page+1)*perPage)){
        const mon=entry.mon;
        const card=node('article','pool-mon'+(entry.isRecruit?' is-clickable':''));
        card.dataset.candidate=mon.dex;
        const qCol=G.ExpeditionQuality?.color?.(mon)||'#8ec5e8';
        card.style.setProperty('--q',qCol);
        const icoWrap=node('div','pool-mon-ico');
        const glyph=G.UI.spriteCanvas(mon.dex,34,34,{portrait:true,hero:true,shadow:false});
        glyph.setAttribute('aria-hidden','true');
        icoWrap.append(glyph);
        const text=node('div','pool-mon-text');
        const titleRow=node('b','');
        titleRow.append(document.createTextNode(entry.name+' '));
        if(entry.isRecruit){
          const qBadge=node('span','pool-mon-q',G.ExpeditionQuality?.label?G.ExpeditionQuality.label(mon):`${entry.quality}品`);
          titleRow.append(qBadge);
        }
        const typeStr=entry.types.map(t=>T(G.U.TYPE_NAME?.[t]||t)).join('/');
        let subStr=typeStr;
        if(entry.isRecruit&&entry.move){
          subStr+=` · ${T(entry.move.name)}`;
        }else if(!entry.isRecruit){
          const labels=[];
          if(data.foes.has(mon.dex))labels.push(L('Oleadas','Waves','波次'));
          if(data.bossDex.has(mon.dex))labels.push('BOSS');
          if(mon.dex===493)labels.push(L('Jefe 60d','Day 60 Boss','60天首领'));
          if(labels.length)subStr+=' · '+labels.join('/');
        }
        text.append(titleRow,node('small','',subStr));
        card.append(icoWrap,text);
        if(entry.isRecruit){
          card.tabIndex=0;card.setAttribute('role','button');
          const openDetail=()=>G.SquadUI?.showCandidateDetail?.({dex:mon.dex,rank:1,moveId:entry.moveId,label:L('Pokémon de esta partida','Run Pokémon pool','本局宝可梦'),returnFocus:card});
          card.onclick=openDetail;
          card.onkeydown=e=>{if(e.code==='Enter'||e.code==='Space'){e.preventDefault();openDetail();}};
        }
        results.append(card);
      }
    }
    picker.onchange=()=>{mode=picker.value;page=0;if(uiState){uiState.poolMode=mode;uiState.poolPage=0;}renderList();};
    search.oninput=()=>{page=0;if(uiState)uiState.poolPage=0;renderList();};
    wrap.append(results,nav);
    renderList();
    return wrap;
  }
  let genRollTimers=[];
  function clearGenRollTimers(){for(const t of genRollTimers)clearTimeout(t);genRollTimers=[];}
  async function setup(){
    if(!await G.EconomyReady||G.TrainerTalentsReady&&!await G.TrainerTalentsReady){G.UI.toast(L('No se pudo cargar la economía. Recarga la página.','Economy configuration failed to load. Reload the page.','经济配置加载失败，请刷新页面。'));return;}
    const crAccess=!!G.ChampionRoad?.canAccess?.(G.DB.save);
    draft={dex:G.DB.save.partner,gens:null,mode:'normal'};
    const uiState={rTab:'fruits',mTab:'core',fruitFilter:'all',previewDiff:G.DB.save.difficulty?.selected||1,poolMode:'recruit',poolPage:0,poolQuery:''};
    const pickEligibleCaptain=()=>{
      const usable=G.DEX.filter(p=>(G.DB.canUse?G.DB.canUse(p.dex):G.DB.owns(p.dex))&&G.SPRITE_META[p.dex]);
      const ok=usable.find(p=>!G.ChampionRoad?.isFamilyLocked?.(G.DB.save,p.dex));
      return ok?ok.dex:draft.dex;
    };
    const render=()=>{
      const prevBodyScroll=$('journey-content')?.querySelector('.cabin-body')?.scrollTop||0;
      const isChamp=crAccess&&draft.mode==='champion';
      if(isChamp&&G.ChampionRoad?.isFamilyLocked?.(G.DB.save,draft.dex)){
        const alt=pickEligibleCaptain();
        if(alt&&alt!==draft.dex)draft.dex=alt;
      }
      const mon=G.DEX_BY[draft.dex],stars=isChamp?8:(G.DB.save.difficulty?.selected||1);
      const mult=G.Difficulty?.scoreMultiplier?.(stars)||1;
      const affixCount=(G.Difficulty?.traits?.(stars)||[]).length;
      const fruitInfo=prepFruitsData();
      const itemInfo=prepItemsData();
      const captainLocked=isChamp&&G.ChampionRoad?.isFamilyLocked?.(G.DB.save,draft.dex);

      const box=header(
        isChamp?L('Camino del Campeón','Champion Road','冠军之路 · 战前准备'):L('Preparar expedición','Expedition Preparation','远征战前准备'),
        isChamp?L('Desafío N8 con Marea Oscura · Cada familia campeona solo puede salir una vez por temporada.','N8 Dark Tide Challenge · Each winning captain family is locked for the rest of the season.','固定 N8 难度 · 黑潮追击与无极汰那终局挑战 · 本赛季冠军阵容不可重复出战。')
               :L('Ajusta tu capitán, dificultad y frutas, y pulsa Iniciar partida para sortear las regiones.','Configure captain, difficulty, and fruits, then click Start Game to roll regions and launch.','调整队长、难度与成长果实后点击「开始游戏」，现场随机本局世代并出征。')
      );
      box.classList.add('journey-prep-shell');
      box.classList.toggle('prep-mode-champion',isChamp);
      document.body?.classList?.add('journey-prep-active');
      G.LeagueRankUI?.mountHeader(box.querySelector('.journey-head'));

      // Mode switcher bar (ONLY visible when Master Switch is ON AND player is R8 Hall of Fame Master!)
      if(crAccess){
        const modeBar=node('nav','prep-mode-switcher');
        const btnStd=button('⚡ '+L('Expedición normal','Standard Expedition','常规远征'),()=>{if(draft.mode==='normal')return;draft.mode='normal';G.Audio?.sfx?.('select');render();},'prep-mode-tab'+(draft.mode==='normal'?' active':''));
        const btnCr=button('🏆 '+L('Camino del Campeón','Champion Road','冠军之路'),()=>{if(draft.mode==='champion')return;draft.mode='champion';if(G.ChampionRoad?.isFamilyLocked?.(G.DB.save,draft.dex))draft.dex=pickEligibleCaptain();G.Audio?.sfx?.('select');render();},'prep-mode-tab is-champ'+(draft.mode==='champion'?' active':''));
        const hallBtn=button('🏛️ '+L('Salón de Honor','Hall of Fame','荣誉殿堂'),()=>G.ChampionRoadUI?.openHall?.(),'prep-mode-hall-btn');
        modeBar.append(btnStd,btnCr,hallBtn);
        box.append(modeBar);
      }

      // Mobile portrait 3-tab switcher
      const mNav=node('nav','prep-m-nav');
      for(const [k,lbl,badgeTxt] of [
        ['core','⚡ '+L('Capitán','Core',isChamp?'队长与规则':'队长与难度'),null],
        ['fruits','🍓 '+L('Frutas','Fruits','果实'),`${fruitInfo.enabledCount}/${fruitInfo.total}`],
        ['pool','🗺️ '+L('Candidatos','Pool','候选与道具'),null]
      ]){
        const b=button('',()=>{uiState.mTab=k;if(k==='fruits')uiState.rTab='fruits';else if(k==='pool'&&uiState.rTab==='fruits')uiState.rTab='pool';render();},'prep-m-tab'+(uiState.mTab===k?' active':''));
        b.dataset.mtab=k;
        b.append(document.createTextNode(lbl));
        if(badgeTxt)b.append(node('span','tab-badge',badgeTxt));
        mNav.append(b);
      }
      box.append(mNav);

      const scrollBody=node('div','journey-prep-body');
      scrollBody.dataset.mobileTab=uiState.mTab;
      const prep=node('div','journey-prep');
      const leftCol=node('div','journey-prep-col prep-col-left');
      const rightCol=node('div','journey-prep-col prep-col-right');

      const {section:capSec,select:capSel}=prepCaptain(mon,isChamp);
      capSel.onchange=()=>{draft.dex=+capSel.value;render();$('journey-captain')?.focus();};
      leftCol.append(capSec);
      if(isChamp&&G.ChampionRoadUI?.rulesCard)leftCol.append(G.ChampionRoadUI.rulesCard(G.DB.save));
      else if(G.DifficultyUI?.prepCard)leftCol.append(G.DifficultyUI.prepCard(render,uiState));

      // Right 3-tab graphical config cabin
      const cabinTabs=node('div','cabin-tabs');
      for(const [k,lbl,badgeTxt,isReady] of [
        ['fruits','🍓 '+L('Frutas','Fruits','成长果实'),`${fruitInfo.enabledCount}/${fruitInfo.total}`,false],
        ['pool','🗺️ '+L('Regiones','Regions','本局世代'),L('Al iniciar','On start','开局随机'),false],
        ['items','🎒 '+L('Objetos','Items','道具池'),`${itemInfo.available.length}/${itemInfo.total}`,false]
      ]){
        const tb=button('',()=>{uiState.rTab=k;render();},'cabin-tab'+(uiState.rTab===k?' active':''));
        tb.dataset.rtab=k;
        tb.append(document.createTextNode(lbl+' '));
        const bd=node('span','tab-badge'+(isReady?' ready':''),badgeTxt);
        tb.append(bd);
        cabinTabs.append(tb);
      }
      const cabinBody=node('div','cabin-body');
      if(uiState.rTab==='fruits')cabinBody.append(prepFruits(render,uiState));
      else if(uiState.rTab==='pool')cabinBody.append(prepCandidates(null,null,uiState));
      else cabinBody.append(prepItems());
      rightCol.append(cabinTabs,cabinBody);

      prep.append(leftCol,rightCol);
      scrollBody.append(prep);

      // Sticky bottom footer
      const footer=node('footer','journey-prep-footer');
      const summaryRow=node('div','journey-prep-summary');
      const addChip=(lbl,val,extraCls='')=>{
        const c=node('span','sum-chip'+(extraCls?' '+extraCls:''));
        c.append(document.createTextNode(lbl+' '),node('b','',val));
        summaryRow.append(c);
      };
      addChip(L('Capitán','Captain','队长'),T(mon.name));
      addChip(L('Dif.','Diff','难度'),isChamp?'N8 (×10.00)':`${stars}★ (×${mult.toFixed(2)})`);
      if(!isChamp)addChip(L('Mod.','Affix','词条'),affixCount?L(`${affixCount}`,`${affixCount}`,`${affixCount} 项`):L('Estándar','Std','标准'));
      else addChip(L('Temporada','Season','赛季'),G.ChampionRoad.currentSeason(),'ready');
      addChip(L('Frutas','Fruits','果实'),`${fruitInfo.enabledCount} / ${fruitInfo.total}`);

      const actions=node('div','journey-actions journey-prep-actions');
      actions.append(button('← '+L('Volver','Back','返回'),()=>{closePrepModal();draft=null;G.MenuUI.open();},'prep-btn ghost'));
      const startBtn=button(isChamp?('🏆 '+L('Iniciar Camino del Campeón','Start Champion Road','开始冠军之路')):('⚡ '+L('Iniciar partida','Start Game','开始游戏')),async()=>{
        if(busy)return;
        if(captainLocked){
          G.UI.toast(L('Esta familia ya está en el Salón de Campeones esta temporada.','This family already won a Champion Medal this season.','该宝可梦家族已进入本赛季冠军阵容，请更换其他队长。'),4000);
          return;
        }
        if(G.ExpeditionSave?.hasSave){
          const ok=confirm(L(
            'Tienes una expedición sin terminar. Iniciar una nueva partida finalizará inmediatamente la partida en curso. ¿Continuar?',
            'You have an unfinished expedition in progress. Starting a new game will immediately end your current run. Continue?',
            '你当前有一局尚未结束的远征对局，开始新游戏将立即结束正在进行的对局，是否确认？'
          ));
          if(!ok)return;
          await G.ExpeditionSave.abandonSavedRun();
        }
        busy=true;
        try{
          closePrepModal();
          if(G.DB.save.partner!==draft.dex)G.DB.save.partnerShiny=false;
          G.DB.save.partner=draft.dex;
          G.DB.commit();
          await G.Game.startRun(null,true,{championRoad:isChamp,showGenRoll:true});
        }finally{busy=false;}
      },'prep-btn '+(isChamp?'champion':'gold')+' prep-cta');
      startBtn.id='prep-start-btn';
      if(captainLocked)startBtn.disabled=true;
      actions.append(startBtn);
      footer.append(summaryRow,actions);
      box.append(scrollBody,footer);
      G.UI.show('scr-journey');
      if(prevBodyScroll)cabinBody.scrollTop=prevBodyScroll;
    };
    render();
  }

  function showGenRoll(instant=false){
    if(!run)return;
    clearGenRollTimers();
    run.phase='gen-roll';
    G.Game.expeditionPause();
    const isChamp=!!run.championRoad;
    const calm=instant||!!G.Settings?.get?.('calm');
    const box=header(
      isChamp?L('Camino del Campeón · Regiones','Champion Road · Regions','冠军之路 · 本局世代抽取'):L('Sorteando regiones de la expedición','Rolling Expedition Regions','正在随机本局世代'),
      L('La partida ya ha comenzado y las regiones quedarán fijadas para esta expedición.','The expedition has begun — rolled regions are permanently locked for this run.','游戏已经开始，抽取到的本局世代将永久锁定，退出视为结束本局。')
    );
    box.classList.add('journey-prep-shell','gen-roll-shell');
    box.classList.toggle('prep-mode-champion',isChamp);
    document.body?.classList?.add('journey-prep-active');

    const body=node('div','gen-roll-body');
    const notice=node('div','gen-roll-lock-pill',L('🔒 Partida iniciada · No se puede retroceder para volver a sortear','🔒 Run locked · Cannot back out to re-roll','🔒 对局已锁定 · 不可返回重随'));
    const strip=node('div','gen-reel-grid');
    const slotEls=[];
    for(let i=0;i<3;i++){
      const targetGen=run.gens[i]||1;
      const meta=PREP_REGION_META[targetGen-1]||{ico:'🗺️',col:'#62b5ff',desc:['Región','Region','远征世代']};
      const slot=node('article','gen-reel-card'+(calm?' settled':' rolling'));
      slot.style.setProperty('--rc',meta.col);
      const viewport=node('div','gen-reel-viewport');
      const track=node('div','gen-reel-track');
      // Build spinning reel items ending on targetGen
      const seq=[];
      const spinSteps=calm?0:(10+i*4);
      for(let sIdx=0;sIdx<spinSteps;sIdx++)seq.push(((targetGen+sIdx)%9)+1);
      seq.push(targetGen);
      for(const gNum of seq){
        const gm=PREP_REGION_META[gNum-1]||{ico:'🗺️',col:'#62b5ff',desc:['','','']};
        const item=node('div','gen-reel-item');
        item.append(node('span','gen-reel-ico',gm.ico),node('b','',T(genNames[gNum-1])),node('small','',L(gm.desc[0],gm.desc[1],gm.desc[2])));
        track.append(item);
      }
      if(calm){
        track.style.transform='translateY(0px)';
      }else{
        track.style.transform='translateY(0px)';
        const finalOffset=(seq.length-1)*108;
        const durMs=620+i*360;
        requestAnimationFrame(()=>{
          track.style.transition=`transform ${durMs}ms cubic-bezier(0.14, 0.85, 0.22, 1)`;
          track.style.transform=`translateY(-${finalOffset}px)`;
        });
      }
      viewport.append(track);
      slot.append(
        node('span','gen-reel-idx',i===0?L('Región del capitán','Captain Region','队长所属世代'):L(`Región aleatoria ${i}`,`Random Region ${i}`,`随机世代 ${i}`)),
        viewport
      );
      strip.append(slot);
      slotEls.push({slot,durMs:620+i*360});
    }

    const poolInfo=node('div','gen-roll-pool-summary'+(calm?' ready':''));
    const data=buildPoolData(run.gens);
    poolInfo.append(
      node('span','',L(`Familias reclutables: ${data.sources.recruit.length}`,`Recruitable families: ${data.sources.recruit.length}`,`本局可招募宝可梦：${data.sources.recruit.length} 家族`)),
      node('span','',L(`Encuentros posibles: ${data.sources.enemy.length}`,`Possible encounters: ${data.sources.enemy.length}`,`本局战斗遭遇：${data.sources.enemy.length} 种`))
    );
    body.append(notice,strip,poolInfo);

    // Sticky footer matching Prep screen CTA position!
    const footer=node('footer','journey-prep-footer');
    const sumRow=node('div','journey-prep-summary');
    sumRow.append(node('span','sum-chip',L('Capitán ','Captain ','队长 ')+T(run.captain.mon.name)));
    sumRow.append(node('span','sum-chip'+(isChamp?' ready':''),isChamp?'🏆 N8 · '+L('Marea Oscura','Dark Tide','黑潮'):`${run.stars}★`));

    const actions=node('div','journey-actions journey-prep-actions');
    const quitBtn=button(L('Terminar partida','End run','放弃并结束本局'),()=>{
      if(confirm(L('Salir ahora contará como el fin de esta expedición. ¿Confirmar?','Exiting now ends this expedition immediately. Confirm?','游戏已开始，退出将直接结束本局远征，确定吗？'))){
        clearGenRollTimers();
        G.Game.expeditionEnd();
      }
    },'prep-btn ghost danger');
    const poolBtn=button('🗺️ '+L('Pokémon de partida','Run Pool','本局宝可梦'),()=>openPoolModal(run.gens,poolBtn),'prep-btn');
    poolBtn.disabled=!calm;
    const departBtn=button('⚡ '+L('Comenzar expedición','Begin Expedition','开始出征'),()=>{
      clearGenRollTimers();
      G.Audio?.sfx?.('confirm');
      showRoute();
      G.ExpeditionSave?.mark?.();
    },'prep-btn '+(isChamp?'champion':'gold')+' prep-cta');
    departBtn.id='prep-depart-btn';
    departBtn.disabled=!calm;
    if(!calm)departBtn.textContent=L('Sorteando regiones…','Rolling regions…','正在抽取世代…');
    actions.append(quitBtn,poolBtn,departBtn);
    footer.append(sumRow,actions);
    box.append(body,footer);
    G.UI.show('scr-journey');

    if(!calm){
      slotEls.forEach(({slot,durMs},idx)=>{
        genRollTimers.push(setTimeout(()=>{
          slot.classList.remove('rolling');
          slot.classList.add('settled');
          G.Audio?.sfx?.('select');
          if(idx===slotEls.length-1){
            poolInfo.classList.add('ready');
            poolBtn.disabled=false;
            departBtn.disabled=false;
            departBtn.textContent='⚡ '+L('Comenzar expedición','Begin Expedition','开始出征');
            departBtn.focus();
          }
        },durMs+60));
      });
    }
  }
  const ARENA_HALF_W=30,ARENA_HALF_H=20;
  function initCycleMap(s,freshSeed=true){
    if(!s)return null;
    const prevSeed=s.cycleMap?.seed||1;
    let nextSeed=freshSeed?((Math.random()*0x7fffffff)|0)||1:prevSeed;
    if(freshSeed&&nextSeed===prevSeed)nextSeed=((prevSeed+104729)&0x7fffffff)||1;
    s.cycleMap={cycle:s.cycle||1,seed:nextSeed,type:s.cycleType||'normal',halfW:ARENA_HALF_W,halfH:ARENA_HALF_H};
    return s.cycleMap;
  }
  function applyCycleMap(s,refreshProps=true){
    if(!s||!G.World?.setRectArena)return;
    if(!s.cycleMap||s.cycleMap.cycle!==s.cycle||s.cycleMap.type!==s.cycleType)initCycleMap(s,true);
    const cur=G.World.arena,cm=s.cycleMap;
    if(cur?.shape==='rect'&&cur.seed===cm.seed&&cur.type===cm.type&&cur.halfW===cm.halfW&&cur.halfH===cm.halfH){
      if(refreshProps)G.World.refreshRectProps?.();
    }else{
      G.World.setRectArena(cm);
    }
  }
  function begin(captain,opts={}){
    clearBattleResult();clearEventSelect();clearGenRollTimers();
    const isChamp=!!opts?.championRoad;
    const gens=R.generations(captain.mon),leagueTier=G.LeagueRank?.view(G.DB.save).tier||1,pool=R.pool(gens),stars=isChamp?8:(G.Difficulty?.level?.(G.Game?.challenge?.stars||G.Difficulty?.current||1)||1);
    run={...G.Economy.create(),...R.initMonsterState(),captain,gens,pool,stars,championRoad:isChamp,championRoadWon:false,darkTide:isChamp?G.ChampionRoad?.createDarkTide?.():null,cycleType:R.rollCycleType(pool),fateWeights:R.initFateWeights(),fateSubKind:null,trainingModes:null,day:0,row:0,col:3,cycle:1,map:R.matrix(1,Math.random,leagueTier),leagueTier,phase:opts?.showGenRoll?'gen-roll':'route',xpJar:0,xpJarStored:0,xpJarSpent:0,arceus:false,cashout:false,history:[],kills:0,battlesCompleted:0};
    initCycleMap(run,true);applyCycleMap(run,true);
    G.ExpeditionSupplies?.begin(run);G.RunLuck?.initRun?.(run,G.DB?.save);run.map=R.matrix(1,Math.random,leagueTier,run.permanentPerks?.events);offer=[];run.shopLocked=false;run.emblems={};G.Squad.begin(captain);G.TrainerTalents?.begin(run);run.unitPool=new G.UnitPool(run.pool);G.Squad.syncTrainer();G.LeaderAbilities?.begin(run);const starters=G.ExpeditionSupplies?.grantStartingCompanions?.(run)||[];G.ExpeditionRecorder?.beginRun();draft=null;note=starters.length?L('Compañeros iniciales: ','Starting companions: ','随行伙伴已加入：')+starters.map(p=>T(p.mon.name)).join(' / '):'';
    if(opts?.showGenRoll)showGenRoll(false);else showRoute();
    G.ExpeditionSave?.begin();
  }
  function showRoute(){
    if(!run)return;run.phase='route';G.Game.expeditionPause();renderRoute();if(run.pendingTalentPicks?.length)G.TrainerTalentsUI?.showPickModal(renderRoute);
  }
  function renderRoute(){
    clearEventSelect();
    const box=header(L('Tu itinerario','Your itinerary','日程表'),L('Elige una carta adyacente de la siguiente fila.','Choose an adjacent card in the next row.','选择下一行相邻的事件，踏上新一天的旅程。'));
    G.LeagueRank?.filterMap(run);box.classList.add('route-room');
    const inTide=!!G.ChampionRoad?.isInDarkTide?.(run);
    box.classList.toggle('route-champion-road',!!run.championRoad);
    box.classList.toggle('route-dark-tide',inTide);
    G.LeagueRankUI?.mountHeader(box.querySelector('.journey-head'));
    const dashboard=node('div','route-dashboard'),left=node('aside','route-sidebar route-resources'),main=node('main','route-main'),right=node('aside','route-sidebar route-status');
    if(run.darkTide?.enabled&&G.ChampionRoadUI?.darkTideBar){const tb=G.ChampionRoadUI.darkTideBar(run);if(tb)main.append(tb);}
    left.setAttribute('aria-label',L('Recursos y equipo','Resources and squad','资源与小队'));right.setAttribute('aria-label',L('Progreso de la expedición','Expedition progress','远征进度'));
    const wallet=node('section','route-wallet'),walletTitle=node('span','',L('Oro disponible','Available gold','可用金币'));wallet.append(G.ExpeditionEventUI.icon('coin',30),walletTitle,node('b','journey-gold',G.Economy.formatGold(run.gold)),node('small','','G'));left.append(wallet,squadShortcut(),box.querySelector('.expedition-progress'),xpJarPanel());
    const info=node('section','route-overview'),day=node('div','route-day-number');day.append(node('small','',L('Día','Day','远征天数')),node('b','',String(run.day)),node('span','',L('Ciclo ','Cycle ','第 ')+run.cycle+(G.I18n.lang==='zh'?' 周期':'')));info.append(day,node('div','route-boss-countdown',L('BOSS en ','BOSS in ','距BOSS ')+(G.EconomyConfig.cycleLengthDays-run.row)+L(' días',' days',' 天')),node('small','route-generations',run.gens.map(g=>T(genNames[g-1])).join(' · ')));const cycleTag=G.ExpeditionEventUI?.cycleTypeBadge?.(run,false);if(cycleTag){const wrap=node('div','route-cycle-type');wrap.append(cycleTag);info.append(wrap);}const scout=G.ExpeditionSupplies?.scoutPanel(run);if(scout)info.append(scout);right.append(info);
    const report=node('section','route-recent');report.append(node('h3','',L('Último combate','Last battle','上场战况')));
    if(run.battlesCompleted){report.append(node('b',run.battleCleared?'route-clear':'route-hp-loss',run.battleCleared?L('Todos derrotados','All enemies defeated','全歼敌人'):L('Expedición fallida','Expedition failed','出征失败')));const stats=node('div','route-battle-stats');stats.append(node('span','',L('Bajas ','Defeated ','击败 ')+(run.kills||0)),node('span','',Math.ceil(run.elapsed||0)+'s'),node('span',(run.squadDamage?.applied||0)?'route-hp-loss':'',L('Vida ent. perdida ','Trainer HP lost ','损失生命 ')+Number((run.squadDamage?.applied||0).toFixed(2))));report.append(stats);}else report.append(node('p','route-empty',L('La aventura acaba de empezar.','Your adventure has just begun.','旅途刚刚开始，伙伴们准备就绪。')));
    if(note)report.append(node('p','journey-notice',note));
    const divineBanner=G.DivineGrace?.pendingBanner?.(run,renderRoute);if(divineBanner)report.append(divineBanner);
    right.append(report);
    if(G.LeagueRank?.allows('pokemon-training')??true){const eggs=G.PokemonTraining?.eggPanel(run,renderRoute);if(eggs)right.append(eggs);else{const empty=node('section','journey-eggs route-eggs-empty');empty.append(node('h3','',L('Incubación','Incubation','孵蛋进度')),G.ExpeditionEventUI.icon('luckyegg',30),node('p','route-empty',L('No hay huevos en incubación.','No eggs incubating.','暂无孵化中的蛋')));right.append(empty);}}
    const layout=node('section','journey-layout journey-layout-wide'),route=node('div','journey-route'),grid=node('div','journey-grid');const mapHeading=node('div','route-map-heading');mapHeading.append(node('h3','',L('Mapa de ruta','Route map','日程地图')));const headCycle=G.ExpeditionEventUI?.cycleTypeBadge?.(run,false);if(headCycle)mapHeading.append(headCycle);mapHeading.append(node('small','',L('Desplázate para explorar','Scroll to explore','滚动查看完整路线')));route.tabIndex=0;route.setAttribute('aria-label',L('Mapa de ruta desplazable','Scrollable route map','可滚动日程地图'));layout.append(mapHeading);grid.setAttribute('role','group');grid.setAttribute('aria-label',L('Itinerario','Schedule','事件日程'));
    const hasFinalTide=!!(run.darkTide?.finalBattleAvailable&&!run.darkTide?.finalBattleDone);
    if(hasFinalTide){
      const finalBanner=node('div','cr-final-day-banner');
      finalBanner.append(
        node('span','cr-final-day-kicker',L('DÍA 61 · BATALLA FINAL DEL CAMINO DEL CAMPEÓN','DAY 61 · CHAMPION ROAD FINALE','第 61 天 · 冠军之路终局之战')),
        node('h4','',L('✦ Juntos contra la Marea Oscura','✦ Stand Against Dark Tide','✦ 共抗黑潮')),
        node('p','',L('Arceus bendecirá los 4 Pilares Sagrados en las esquinas cada 20s: permanece 2s cerca de un pilar bendecido para sanar al equipo y lanzar 5 pilares de luz contra Eternatus (180s).','Arceus blesses 1 of the 4 corner Sacred Pillars every 20s: stand nearby for 2s to full-heal your squad and unleash 5 sacred light beams onto Eternatus (180s).','地图四角将出现四根圣柱，每隔 20 秒阿尔宙斯赐福其中一根；停留 2 秒即可激活圣柱回复全队全部生命，并于 5 秒后向无极汰那降下 5 道圣光柱（每道造成 5% 最大生命伤害并击破生得护盾，限时 180 秒）。'))
      );
      const goFinal=button('✦ '+L('Iniciar batalla: 共抗黑潮','Begin: Stand Against Dark Tide','出战 · 共抗黑潮'),()=>{
        run.day=61;run.totalDay=61;run.eventKind='dark-tide-final';run.history.push({day:61,col:3,kind:'dark-tide-final'});startBattle('dark-tide-final');
      },'btn gold cr-final-btn');
      finalBanner.append(goFinal);
      layout.append(finalBanner);
    }
    const hasEliteScout=!!(G.Items?.count(run.captain,'elitescout')>0);
    for(const row of run.map)for(const cell of row){
      const allowed=!hasFinalTide&&R.reachable(run.row,run.col,cell.row,cell.col),current=cell.row===run.row&&cell.col===run.col,visited=run.history.some(h=>h.day===cell.day&&h.col===cell.col);
      if(cell.kind==='elite'&&!cell.eliteType)cell.eliteType=G.U.pick(Object.keys(G.Types.CHART));
      const title=(cell.day>=60&&cell.day%60===0)&&cell.kind==='boss'?'Arceus':eventName(cell.kind),b=button('',()=>pickEvent(cell.row,cell.col,b),'journey-event '+cell.kind+(allowed?' reachable':'')+(current?' current':'')+(visited?' visited':''));
      b.dataset.row=cell.row;b.dataset.col=cell.col;b.dataset.event=cell.kind;b.disabled=!allowed;
      b.append(node('small','',cell.row?String(cell.day):'⚑'),node('b','',eventIcon(cell.kind)),node('span','',T(title)));
      if(hasEliteScout&&cell.kind==='elite'&&cell.eliteType){const badge=node('div','route-elite-type');badge.innerHTML=G.UI.typeChips([cell.eliteType]);b.append(badge);}
      b.setAttribute('aria-label',L('Día','Day','第')+' '+cell.day+' · '+T(title)+' · '+(cell.col+1));grid.append(b);
    }
    route.append(grid);layout.append(route);main.append(layout);dashboard.append(left,main,right);box.append(dashboard);
    const actions=node('div','journey-actions');actions.append(button(L('Retirarse','End expedition','结束远征'),()=>{if(confirm(L('¿Terminar y recoger las recompensas?','End the expedition and collect rewards?','结束本次远征并领取奖励？')))G.Game.expeditionEnd();}));box.append(actions);
    G.UI.show('scr-journey');requestAnimationFrame(()=>{const c=grid.querySelector('.reachable');if(c)route.scrollTop=Math.max(0,c.offsetTop-grid.offsetTop-route.clientHeight/2+c.clientHeight/2);box.scrollTop=0;});
  }
  const skillNames={projectile:'Proyectil',melee:'Cuerpo a cuerpo',beam:'Rayo',orbit:'Órbita',chain:'Cadena',dash:'Embestida',meteor:'Meteoro',buff:'Atributos',boomerang:'Bumerán',nova:'Onda',aura:'Aura',mine:'Mina',turret:'Torreta',trail:'Rastro',cone:'Abanico'};
  function tags(p,opts={}){
    const t=G.Squad.tags(p),wrap=node('div','journey-tags');
    if(opts.highlightSquad){
      G.SquadBonds?.refresh?.();
      wrap.classList.add('journey-tags-split');
      const allowEggs=opts.detail&&(G.LeagueRank?.allows('eggTags')??true);
      const chip=(kind,id,text,title,category)=>{
        const s=node('span','',text);
        s.title=title;s.dataset.tagKind=kind;s.dataset.tagId=String(id);
        if((G.SquadBonds?.count?.(category,id)||0)>0){
          s.classList.add('journey-tag-match');
          s.dataset.squadMatch='true';
        }
        wrap.append(s);
      };
      for(const x of t.types)chip('type',x,T(G.U.TYPE_NAME[x]||x),L('Tipo','Type','属性'),'types');
      if(allowEggs)for(const x of t.eggs)chip('egg',x,G.ExpeditionTerms.egg(x),L('Talento de especie','Species talent','种族天赋'),'eggs');
      if(t.skill)chip('skill',t.skill,G.SquadBonds.label(t.skill),L('Vínculo de oficio','Class bond','职业羁绊'),'skill');
      return wrap;
    }
    const groups=[[L('Tipo','Type','属性'),t.types.map(x=>T(G.U.TYPE_NAME[x]||x))], [L('Talento de especie','Species talent','种族天赋'),t.eggs.map(x=>G.ExpeditionTerms.egg(x))], [L('Vínculo de oficio','Class bond','职业羁绊'),[G.SquadBonds.label(t.skill)]]];
    for(const [label,names]of groups.filter((_,i)=>i!==1||opts.detail&&(G.LeagueRank?.allows('eggTags')??true))){const s=node('span','',names.join(' / '));s.title=label;wrap.append(s);}return wrap;
  }
  function talentText(p){
    if(G.LeagueRank&&!G.LeagueRank.allows('traits'))return '';
    if(G.SquadTraits)return G.SquadTraits.description(p);
    const t=G.Squad.talent(p),effect={atk:L('ataques','attacks','双攻'),hp:L('vida base','base HP','基础生命'),stamina:L('aguante','stamina','耐力'),agility:L('agilidad','agility','敏捷'),regen:L('vida base/s','base HP/s','基础生命/秒')}[t.key];
    return G.ExpeditionTerms.talent(t.name)+' · '+L('Todo el equipo','Whole squad','全队')+' '+effect+' +'+Number((t.value*100).toFixed(1))+'%';
  }
  function squadShortcut(){return button(L('Ver equipo','View squad','查看小队')+' · '+(G.Squad.deployed().length+1)+' / '+G.Squad.capacity,()=>G.Game.toggleSquad(),'btn small journey-squad-link');}
  function openMarket(kind){run.phase=kind;G.Game.expeditionPause();G.ExpeditionMarketUI.open(run,()=>{G.ExpeditionSupplies.leave(run);finishStage();});}
  function refreshScreen(){if(['item-shop','peddler'].includes(run?.phase))openMarket(run.phase);else if(run?.phase==='shop')renderShop();else if(run?.phase==='route')renderRoute();else if(run?.phase==='loot')renderLoot();else if(run?.phase==='wild')renderWild();}
  function pickEvent(row,col,btn){
    if(!run||run.phase!=='route'||eventSelectTimer||!R.reachable(run.row,run.col,row,col))return false;
    const cell=run.map?.[row]?.[col];
    if(!cell||typeof document==='undefined'||!btn||typeof btn.getBoundingClientRect!=='function')return choose(row,col);
    const rect=btn.getBoundingClientRect();
    if(!rect||rect.width<=0||rect.height<=0)return choose(row,col);
    G.Audio?.sfx?.('click');
    const accent=eventAccent(cell.kind);
    const box=$('journey-content');
    if(box){
      box.classList.add('route-picking');
      box.style.setProperty('--pick-accent',accent);
      for(const el of box.querySelectorAll('.journey-event'))el.disabled=true;
    }
    btn.classList.add('picking');
    const vw=window.innerWidth||1280,vh=window.innerHeight||720;
    const dx=Math.round(vw/2-(rect.left+rect.width/2)),dy=Math.round(vh/2-(rect.top+rect.height/2));
    const scale=Math.min(4.0,Math.max(2.4,Math.min((vw*0.48)/Math.max(56,rect.width),(vh*0.42)/Math.max(56,rect.height))));
    const overlay=node('div','route-event-overlay');
    overlay.dataset.event=cell.kind;
    overlay.style.setProperty('--pick-accent',accent);
    const backdrop=node('div','route-event-backdrop');
    const card=node('div','route-event-card '+cell.kind);
    card.style.left=rect.left+'px';
    card.style.top=rect.top+'px';
    card.style.width=rect.width+'px';
    card.style.height=rect.height+'px';
    card.style.setProperty('--dx',dx+'px');
    card.style.setProperty('--dy',dy+'px');
    card.style.setProperty('--expand-scale',scale.toFixed(3));
    const title=(cell.day>=60&&cell.day%60===0)&&cell.kind==='boss'?'Arceus':eventName(cell.kind);
    card.append(node('small','',cell.row?String(cell.day):'⚑'),node('b','',eventIcon(cell.kind)),node('span','',T(title)));
    if(cell.kind==='elite'&&cell.eliteType&&G.Items?.count(run.captain,'elitescout')>0){
      const badge=node('div','route-elite-type');badge.innerHTML=G.UI.typeChips([cell.eliteType]);card.append(badge);
    }
    overlay.append(backdrop,card);
    (document.body||$('scr-journey')).append(overlay);
    eventSelectOverlay=overlay;
    eventSelectTimer=setTimeout(()=>{
      clearEventSelect();
      if(run&&run.phase==='route')choose(row,col);
    },EVENT_SELECT_MS);
    return true;
  }
  function openFate(){
    run.fateWeights=R.initFateWeights(run.fateWeights);
    const sub=R.rollFate(run.fateWeights);
    run.fateSubKind=sub;
    run.eventKind=sub;
    run.trainingModes=null;
    if(sub==='item-shop'){run.itemShopOffers=null;run.itemShopRefreshed=false;run.itemShopRefreshesUsed=0;openMarket('item-shop');}
    else if(sub==='peddler'){run.merchantMode=null;run.merchantOffers=null;openMarket('peddler');}
    else if(sub==='wild')openWild();
    else if(sub==='fate-captain-skill'){run.trainingModes=['up','learn'];run.phase='training';G.Game.expeditionPause();G.ExpeditionTraining.open(run,()=>finishStage());}
    else if(sub==='fate-member-replace'){run.trainingModes=['replace'];run.phase='training';G.Game.expeditionPause();G.ExpeditionTraining.open(run,()=>finishStage());}
    else if(sub==='fate-specialize'){run.trainingModes=['specialize'];run.phase='training';G.Game.expeditionPause();G.ExpeditionTraining.open(run,()=>finishStage());}
    else if(sub==='fate-link'){run.trainingModes=['link'];run.phase='training';G.Game.expeditionPause();G.ExpeditionTraining.open(run,()=>finishStage());}
    else if(sub==='pokemon-training'){run.phase='pokemon-training';G.Game.expeditionPause();G.PokemonTraining.open(run,()=>{if(run.labChoice==='train'){run.phase='upgrades';G.UI.hideAll();G.Game.expeditionResume();}else finishStage();});}
    else openRest();
  }
  function choose(row,col){
    clearEventSelect();
    if(!run||run.phase!=='route'||!R.reachable(run.row,run.col,row,col))return false;
    G.LeagueRank?.filterMap(run);G.ExpeditionSave?.beforeEvent({row,col});const cell=run.map[row][col];run.row=row;run.col=col;run.day=cell.day;run.totalDay=cell.day;run.dayInCycle=cell.row;run.history.push({day:run.day,col,kind:cell.kind});note='';run.eventKind=cell.kind;run.fateSubKind=null;run.trainingModes=null;
    G.Mega?.onNewDay?.(run.captain,run.day);
    if(cell.kind==='shop')openShop();
    else if(cell.kind==='fate')openFate();
    else if(['item-shop','peddler'].includes(cell.kind))openMarket(cell.kind);
    else if(cell.kind==='training'){run.phase='training';G.ExpeditionTraining.open(run,()=>finishStage());}
    else if(cell.kind==='pokemon-training'){run.phase='pokemon-training';G.PokemonTraining.open(run,()=>{if(run.labChoice==='train'){run.phase='upgrades';G.UI.hideAll();G.Game.expeditionResume();}else finishStage();});}
    else if(cell.kind==='rest')openRest();
    else if(cell.kind==='wild')openWild();
    else startBattle(cell.kind,cell.eliteType||null);
    return true;
  }
  function restChoice(kind){
    if(run?.phase!=='rest'||run.restUsed||!['sleep','exercise','dark-tide'].includes(kind))return false;
    if(kind==='dark-tide'){
      if(!G.ChampionRoad?.isInDarkTide?.(run))return false;
      run.restUsed=true;run.eventKind='dark-tide-boss';startBattle('dark-tide-boss');return true;
    }
    run.restUsed=true;
    const bonusXp=G.EconomyConfig.rest.trainerXp,baseXp=G.EconomyConfig.freeXpByEvent.REST||0;
    if(kind==='sleep')run.captain.heal(run.captain.maxHp*G.EconomyConfig.rest.healFraction);else G.Economy.addXp(run,bonusXp);
    const sbHeal=(G.SpecialBonds?.restBonusHealPct?.()||0)+(G.SpecialBonds?.restShopBonusHealPct?.()||0),sbGold=G.SpecialBonds?.restBonusGold?.()||0,sbXp=G.SpecialBonds?.restShopBonusXp?.()||0;
    if(sbHeal>0)run.captain.heal(run.captain.maxHp*sbHeal);
    if(sbGold>0)run.gold+=sbGold;
    if(sbXp>0)G.Economy.addXp(run,sbXp);
    G.Squad.syncTrainer();G.SquadTraits?.restEnd();finishStage(kind==='sleep'?L('Descanso completo (+'+baseXp+' EXP).','Rested well (+'+baseXp+' XP).','睡饱了，继续出发（训练家经验 +'+baseXp+'）。'):L('Entrenamiento completo (+'+(bonusXp+baseXp)+' EXP).','Exercise complete (+'+(bonusXp+baseXp)+' XP).','锻炼完成，训练家经验 +'+(bonusXp+baseXp)+'。'));return true;
  }
  function openRest(){
    run.phase='rest';run.restUsed=false;G.Game.expeditionPause();
    const bonusXp=G.EconomyConfig.rest.trainerXp,baseXp=G.EconomyConfig.freeXpByEvent.REST||0;
    const sh=G.ExpeditionEventUI.shell(run,{title:L('Campamento de descanso','Rest stop','休整'),extraClasses:['rest-event-room']});
    const grid=node('div','shop-cards-grid event-rest-grid');
    const restOptions=[
      ['sleep',L('Dormir','Sleep','睡觉'),'heart',L('Recuperación','Recovery','生命恢复'),L('Recupera un 50% de la vida máxima del capitán y recibe '+baseXp+' EXP al terminar.','Restore 50% of captain max HP and gain '+baseXp+' XP on completion.','恢复队长 50% 最大生命（不溢出），并获得事件结束保底 '+baseXp+' 点训练家经验。'),L('Descansar','Rest now','选择睡觉')],
      ['exercise',L('Ejercicio','Exercise','锻炼'),'star',L('Experiencia','Trainer XP','经验成长'),L('Gana '+bonusXp+' EXP extra ('+(bonusXp+baseXp)+' EXP en total).','Gain '+bonusXp+' bonus XP ('+(bonusXp+baseXp)+' trainer XP total).','额外获得 '+bonusXp+' 点训练家经验（含保底共计 '+(bonusXp+baseXp)+' 点），不额外回复生命。'),L('Entrenar','Exercise now','选择锻炼')]
    ];
    if(run.darkTide?.enabled&&!run.darkTide.defeated&&G.ChampionRoad?.isInDarkTide?.(run)){
      const hpPct=Math.round((run.darkTide.eternatusHpRatio??1)*100);
      restOptions.push(['dark-tide',L('Frente a la Marea Oscura','Face the Dark Tide','直面黑潮'),'skull',L('Jefe especial · 90s','Special Boss · 90s','特殊BOSS · 90秒'),L('Desafía a Eternatus gigante (PS actuales '+hpPct+'%). Si lo derrotas, la Marea Oscura desaparece; si fallas, pierdes 3 PS de entrenador pero conservas su desgaste.','Challenge colossal Eternatus (current HP '+hpPct+'%). Defeat it within 90s to dispel the Dark Tide; failure costs 3 Trainer HP but preserves its remaining HP (+1%/day regen).','挑战 2× 周期属性、+30% 减伤与 +30 抗性的巨型无极汰那（当前血量 '+hpPct+'%）。90 秒内击败将彻底消散黑潮；超时则损失 3 点训练家生命、本日不前进，但保留其剩余血量（每日恢复 1%）。'),L('Desafiar a Eternatus','Face Eternatus','直面黑潮')]);
    }
    if(restOptions.length>=3)grid.classList.add('is-3col');
    for(const [id,title,image,tag,desc,cta]of restOptions){
      const card=node('article','shop-mon-card event-choice-tile '+(id==='sleep'?'q-2':id==='dark-tide'?'q-5 cr-rest-dark-tide':'q-4'));
      const top=node('div','shop-card-top');top.append(node('span','shop-rarity-pill',tag),node('span','shop-status-pill owned',L('Gratis','Free','免费')));
      const hero=node('div','shop-card-hero'),st=node('div','shop-sprite-stage event-item-stage');st.append(G.ExpeditionEventUI.icon(image,42));hero.append(st,node('h3','shop-card-name',title));
      const body=node('div','shop-card-body');body.append(node('div','shop-card-trait',desc));
      const foot=node('div','shop-card-foot');const act=button(cta,()=>restChoice(id),'btn gold shop-buy-btn');act.dataset.restAction=id;foot.append(act);
      card.append(top,hero,body,foot);grid.append(card);
    }
    sh.stage.append(grid);
    sh.dockLeft.append(node('div','event-dock-summary',L('Al terminar recibes +'+baseXp+' EXP de entrenador','Finishing grants +'+baseXp+' Trainer XP','休整结束固定获得 +'+baseXp+' 点训练家经验')));
    G.UI.show('scr-journey');
  }
  function openWild(){
    run.phase='wild';G.Game.expeditionPause();const cfg=G.EconomyConfig.wild,count=cfg.minEncounters+Math.floor(Math.random()*(cfg.maxEncounters-cfg.minEncounters+1)),active=new Set();
    G.SquadBonds.refresh();for(const type of Object.keys(G.U.TYPE_NAME))if(G.SquadBonds.count('types',type)>=2)active.add(type);
    const matching=mon=>mon.types.some(type=>active.has(type))||G.SquadBonds.state(G.Moves.BY_ID[G.FIXED_SKILLS?.[mon.dex]||G.Moves.startFor(mon)]?.kind).tier>0;
    const encounters=[];if(active.size||G.SquadBonds.KINDS.some(k=>G.SquadBonds.state(k).tier))encounters.push(run.unitPool.draw(run.trainerLevel,Math.random,matching)||run.unitPool.draw(G.EconomyConfig.levels.at(-1).level,Math.random,matching));
    while(encounters.filter(Boolean).length<count){const card=run.unitPool.draw(run.trainerLevel);if(!card)break;encounters.push(card);}run.wildOffers=encounters.filter(Boolean);
    renderWild();
  }
  function renderWild(){
    const sh=G.ExpeditionEventUI.shell(run,{title:L('Exploración silvestre','Wild expedition','野外探险'),isFate:run.fateSubKind==='wild',extraClasses:['wild-event-room']});
    const goods=node('div','shop-cards-grid journey-goods');
    for(const o of run.wildOffers){
      const mon=G.DEX_BY[o.dex],rank=o.rank||1,q=G.ExpeditionQuality?.quality(mon)||1,canReceive=G.Squad.canRecruit(o.dex,rank);
      const move=G.Moves.instance(o.moveId||G.FIXED_SKILLS?.[o.dex]||G.Moves.startFor(mon),[0,1,3,5][rank]);
      const candidate={mon,dex:o.dex,rank,moves:[move]};
      const card=node('article','shop-mon-card journey-product journey-product-clickable q-'+q+' quality-'+q+(o.sold?' is-sold':''));
      card.dataset.shopDex=o.dex;card.tabIndex=0;

      const topRow=node('div','shop-card-top');
      const rarPill=node('span','shop-rarity-pill');
      rarPill.append((G.ExpeditionQuality?.label(mon)||(L('Cal. ','Q','品质 ')+q))+' ',node('span','shop-rarity-stars','★'.repeat(rank)));
      topRow.append(rarPill,node('span','shop-status-pill '+(o.sold?'role':'owned'),o.sold?L('Recibido','Received','已领取'):L('Gratis','Free','免费捕获')));

      const hero=node('div','shop-card-hero'),st=node('div','shop-sprite-stage journey-product-art');
      st.append(portrait(mon,84),node('span','shop-m-qtag',(G.I18n.lang==='zh'?q+'品':'Q'+q)+' '+'★'.repeat(rank)));
      hero.append(st,node('h3','shop-card-name',T(mon.name)));

      const body=node('div','shop-card-body');
      const mTitle=node('div','shop-m-title');mTitle.append(node('b','',T(mon.name)));
      const tagBox=tags(candidate,{highlightSquad:true});tagBox.classList.add('shop-card-tags');
      const moveRow=node('div','shop-card-move journey-shop-move');moveRow.append(node('b','',T(move.def.name)),node('span','',G.Moves.kindLabel(move)+' · Lv.'+move.lvl));
      body.append(mTitle,tagBox,moveRow);
      if(G.LeagueRank?.allows('traits')??true){
        const traitBox=node('div','shop-card-trait journey-shop-trait');traitBox.setAttribute('translate','no');
        traitBox.append(node('small','',L('Rasgo','Trait','队员特性')),talentText(candidate));
        body.append(traitBox);
      }

      const foot=node('div','shop-card-foot');
      const capture=button(o.sold?L('Recibido','Received','已领取'):canReceive?L('Capturar (Gratis)','Capture (Free)','免费捕获'):L('Organizar reserva','Arrange reserves','整理仓库后领取'),e=>{
        e?.stopPropagation?.();
        if(o.sold||run.phase!=='wild')return;
        const rect=card.getBoundingClientRect?.();
        const fam=G.MonProgression?.rootFor?.(o.dex);
        const beforeCount=(G.Squad?.roster||[]).filter(p=>G.MonProgression?.rootFor?.(p.dex)===fam&&p.rank===rank).length;
        if(!G.Squad.recruit(o.dex,o.moveId,rank,o.poolCopies===0?{poolCopies:0}:{})){G.UI.toast(L('Sin espacio. El compañero sigue esperando.','No space. The companion is still waiting.','仓库已满，伙伴仍在等待领取，请先整理小队。'));G.Game.toggleSquad();return;}
        const merged=beforeCount>=((G.EconomyConfig?.compatibility?.mergeCopies||3)-1)&&rank<(G.EconomyConfig?.compatibility?.maxRank||3);
        G.Audio?.sfx?.('buy');
        o.sold=true;renderWild();
        G.ExpeditionEventUI?.playRecruitFx?.({rect,quality:q,dex:o.dex,merged,label:L('¡Capturado!','Captured!','捕获成功！'),cardSelector:'#journey-content .shop-mon-card[data-shop-dex="'+o.dex+'"]'});
      },'btn gold shop-buy-btn');
      capture.dataset.wildCapture=o.dex;capture.disabled=!!o.sold;
      foot.append(capture);

      const dpVal=G.PlayerStats?.dpForCandidate?.(o.dex,rank,o.moveId||move.id);
      const dpRow=node('div','shop-card-dp'+(dpVal==null?' is-none':''));
      dpRow.dataset.dp=dpVal==null?'':String(dpVal);
      dpRow.title=L('DP = ataque combinado (65%/35%) × multiplicador ÷ recarga','DP = blended attack (65%/35%) × power ÷ cooldown','DP = 混合双攻倍率（主65%+副35%）× 技能倍率 ÷ 技能冷却');
      dpRow.append(node('span','dp-label','DP'),node('b','dp-val',dpVal==null?'—':String(dpVal)));

      const openDetail=()=>G.SquadUI?.showCandidateDetail?.({dex:o.dex,rank,moveId:o.moveId||move.id,label:L('Encuentro silvestre','Wild encounter','野外伙伴'),highlightSquad:true,returnFocus:card});
      card.onclick=e=>{if(e.target.closest('button,a'))return;openDetail();};
      card.onkeydown=e=>{if(e.target!==card)return;if(e.code==='Enter'||e.code==='Space'){e.preventDefault();openDetail();}};
      card.append(dpRow,topRow,hero,body,foot);
      goods.append(card);
    }
    sh.stage.append(goods);
    const pending=run.wildOffers.some(o=>!o.sold);
    const next=button(pending?L('Omitir restantes y seguir →','Skip & continue →','跳过未领并继续 →'):L('Continuar ruta →','Continue route →','继续旅程 →'),()=>{for(const o of run.wildOffers)run.unitPool.putBack(o);run.wildOffers=[];finishStage();},'btn gold');
    next.id='journey-wild-next';
    sh.dockRight.append(next);
    G.UI.show('scr-journey');
  }
  let shopActivePot=0,shopMobileDrawerOpen=false,shopRefreshAnim=false;
  function openShop(free=false){
    run.phase='shop';G.Game.expeditionPause();run.postBossShop=free;run.talentShopBought=false;run.shopPaidRefreshes=0;run.shopFreeRefreshes=(G.EconomyConfig.shop.shopDayFreeRefreshes??1)+(G.SpecialBonds?.shopFreeRefresh?.()||0);
    if(!free&&run.specialShopRestDay!==run.day){run.specialShopRestDay=run.day;const sbHeal=G.SpecialBonds?.restShopBonusHealPct?.()||0,sbXp=G.SpecialBonds?.restShopBonusXp?.()||0;if(sbHeal>0)run.captain.heal(run.captain.maxHp*sbHeal);if(sbXp>0){G.Economy.addXp(run,sbXp);G.Squad.syncTrainer();}}
    G.SquadTraits?.visitShop();rollShop();G.HoennMarket?.enterShop(run,offer);shopRefreshAnim=true;renderShop();
  }
  function rollShop(force=false,manual=false){
    if(run.shopLocked&&!force)return;
    for(const o of offer)run.unitPool.putBack(o);
    offer=Array.from({length:G.EconomyConfig.shop.unitSlotCount},()=>G.RunLuck?.drawShopMon?.(run,run.unitPool,run.trainerLevel)??run.unitPool.draw(run.trainerLevel));G.TrainerTalents?.shop(run,offer);if(manual){G.HoennMarket?.rolled(run,offer);}
  }
  function buy(index,ticket=false){
    if(run?.phase!=='shop'||G.TrainerTalentsUI?.busy)return false;const o=offer[index];if(!o||o.kind!=='mon'||o.sold)return false;const cost=G.HoennMarket?.price((G.TrainerTalents?.price(run,G.SquadTraits?.price(o.cost,o.kind)??o.cost)??o.cost),'mon')??o.cost;if(ticket?!(run.traitRecruitTickets>0):!(G.HoennMarket?.canPay(cost,o.hoennToken)??run.gold>=cost))return false;
    const q=G.ExpeditionQuality?.quality(o.dex)||1,promo=(run.talentThreeStarCharges||0)>0&&q<=(run.talentThreeStarMaxQ||3);
    const recruitRank=promo?3:(o.rank||1),recruitDex=promo?G.ExpeditionRules.formForRank(G.MonProgression.rootFor(o.dex),3):o.dex;
    const cardEl=typeof document!=='undefined'&&document.querySelector?document.querySelector('#journey-content .shop-mon-card[data-product="'+index+'"]'):null;
    const rect=cardEl?.getBoundingClientRect?.();
    const fam=G.MonProgression?.rootFor?.(recruitDex);
    const beforeCount=(G.Squad?.roster||[]).filter(p=>G.MonProgression?.rootFor?.(p.dex)===fam&&p.rank===recruitRank).length;
    if(!G.Squad.recruit(recruitDex,o.moveId,recruitRank)){G.UI.toast(L('La reserva está llena. Libera un compañero.','Reserves are full. Release a companion first.','候补仓库已满，请先放生伙伴。'));return false;}
    const merged=beforeCount>=((G.EconomyConfig?.compatibility?.mergeCopies||3)-1)&&recruitRank<(G.EconomyConfig?.compatibility?.maxRank||3);
    if(promo)run.talentThreeStarCharges=Math.max(0,(run.talentThreeStarCharges||0)-1);
    if(ticket)run.traitRecruitTickets--;else{if(G.HoennMarket)G.HoennMarket.pay(cost,o.hoennToken);else run.gold-=cost;run.talentShopBought=true;}o.sold=true;G.Audio?.sfx?.('buy');renderShop();
    G.ExpeditionEventUI?.playRecruitFx?.({rect,quality:q,dex:recruitDex,merged,cardSelector:'#journey-content .shop-mon-card[data-product="'+index+'"]'});
    return true;
  }
  function upgrade(){if(!run||!G.Economy.buyXp(run))return false;G.Squad.syncTrainer();renderShop();if(!$('squad-rankup')&&!G.TrainerTalentsUI?.busy)$('journey-upgrade')?.focus({preventScroll:true});$('journey-shop-progress')?.classList.add('xp-purchased');G.UI.toast(L('Experiencia de entrenador','Trainer XP','训练家经验')+' +'+G.EconomyConfig.buyXp.xpGain+' · Lv.'+run.trainerLevel);return true;}
  function toggleShopLock(){if(run?.phase!=='shop')return false;run.shopLocked=!run.shopLocked;renderShop();return true;}
  function refreshShop(){
    if(run?.phase!=='shop'||G.TrainerTalentsUI?.busy)return false;
    if(run.shopFreeRefreshes>0)run.shopFreeRefreshes--;
    else if(run.talentFreeRefreshes>0)run.talentFreeRefreshes--;
    else if(run.traitFreeRefresh>0)run.traitFreeRefresh--;
    else{
      const cost=G.Economy.refreshCost(run);
      if(run.gold<cost)return false;
      run.gold-=cost;
      if(run.traitRefreshDiscounts>0)run.traitRefreshDiscounts--;
      run.shopPaidRefreshes=(run.shopPaidRefreshes||0)+1;
    }
    run.shopLocked=false;run.rankRefreshCount=(run.rankRefreshCount||0)+1;G.ExpeditionSupplies?.refreshed(run);rollShop(true,true);shopRefreshAnim=true;renderShop();return true;
  }
  function renderShop(){
    document.body?.classList?.remove('journey-prep-active');
    const lv=G.Squad.shopLevel,cap=run.captain,row=G.Economy.levelRow(lv);
    const fmt=n=>Number(Math.max(0,n||0).toFixed(1)).toLocaleString(G.I18n?.lang==='zh'?'zh-CN':G.I18n?.lang||'en');
    const fmtH=n=>Number(Math.max(0,n||0).toFixed(2));
    const maxH=G.TrainerTalents?.maxHp(run)||G.EconomyConfig.initial.squadHp||4;
    const pips=Array.from({length:Math.max(1,Math.ceil(maxH))},(_,i)=>i+1<=run.squadHp+1e-6?'♥':i+0.5<=run.squadHp+1e-6?'❥':'♡').join('');
    const deployedCount=G.Squad.deployed().length+1;
    const free=(run.shopFreeRefreshes||0)+(run.traitFreeRefresh||0)+(run.talentFreeRefreshes||0);
    const refreshPrice=G.Economy.refreshCost(run);
    const activeTalents=(run.trainerTalents||[]).filter(a=>G.TrainerTalents?.permitted(G.TrainerTalents.by(a.id),run));

    const box=$('journey-content');
    box.replaceChildren();
    box.classList.remove('battle-loot-box','training-room','event-room','route-room','route-picking','journey-prep-shell');
    box.style?.removeProperty?.('--pick-accent');
    box.classList.add('shop-room','shop-redesign');
    box.classList.toggle('is-locked',!!run.shopLocked);

    // 1. Compact top bar (no redundant subtitle)
    const topbar=node('header','shop-topbar');
    const titleGroup=node('div','shop-title-group');
    titleGroup.append(
      node('span','shop-eyebrow-pill',L('EXPEDICIÓN','EXPEDITION','小队远征')),
      node('h2','',L('Tienda Pokémon','Pokémon shop','宝可梦商店')),
      node('span','shop-lv-chip','Lv.'+lv)
    );
    const shopTopCycle=G.ExpeditionEventUI?.cycleTypeBadge?.(run,true);
    if(shopTopCycle)titleGroup.append(shopTopCycle);
    if(run.shopLocked)titleGroup.append(node('span','shop-lock-tag','🔒 '+L('Bloqueada','Locked','已锁定')));
    const metrics=node('div','shop-top-metrics');
    const goldPill=node('div','shop-gold-pill');
    goldPill.setAttribute('aria-label',L('Oro','Gold','局内金币'));
    const coinIco=G.ExpeditionEventUI?.icon?.('coin',20);
    if(coinIco)goldPill.append(coinIco);
    goldPill.append(node('span','label',L('Oro','Gold','局内金币')),node('span','val journey-gold',G.Economy.formatGold(run.gold)));
    const squadBtn=button('',()=>G.Game.toggleSquad(),'btn shop-squad-btn journey-squad-link');
    squadBtn.append(node('span','',L('Ver escuadrón','View squad','查看小队')),node('span','shop-squad-cap',deployedCount+' / '+G.Squad.capacity));
    metrics.append(goldPill,squadBtn);
    topbar.append(titleGroup,metrics);
    box.append(topbar);

    // Build real telemetry blocks (shared between desktop rail & mobile collapsible drawer)
    const peakOdds=Math.max(...row.odds);
    const makeBar=(labelText,valueText,pct,cls)=>{
      const item=node('div','shop-bar-item');
      const lbl=node('div','shop-bar-label');lbl.append(node('b','',labelText),node('span','',valueText));
      const track=node('div','shop-bar-track'),fill=node('span','shop-bar-fill '+cls);
      fill.style.width=Math.max(0,Math.min(100,pct))+'%';
      track.append(fill);item.append(lbl,track);return item;
    };
    const makeOddsBar=cls=>{
      const bar=node('div',cls);
      row.odds.forEach((chance,idx)=>{
        if(chance<=0)return;
        const seg=node('span','shop-odds-seg q-'+(idx+1));seg.style.width=chance+'%';bar.append(seg);
      });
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

    // Mobile portrait collapsible telemetry capsule (hidden on desktop via CSS)
    const mTele=node('section','shop-m-telemetry'+(shopMobileDrawerOpen?' open':''));
    const mSummary=button('',()=>{
      shopMobileDrawerOpen=!shopMobileDrawerOpen;
      mTele.classList.toggle('open',shopMobileDrawerOpen);
      mSummary.setAttribute('aria-expanded',String(shopMobileDrawerOpen));
      mArrow.textContent=shopMobileDrawerOpen?L('Ocultar ▴','Hide ▴','收起 ▴'):L('Prob. y EXP ▾','Odds & EXP ▾','概率与经验 ▾');
    },'shop-m-tele-summary');
    mSummary.setAttribute('aria-expanded',String(shopMobileDrawerOpen));
    const mPills=node('div','shop-m-tele-pills');
    mPills.append(node('span','hp','♥ '+fmtH(run.squadHp)+'/'+fmtH(maxH)));
    if(run.squadShield>0)mPills.append(node('span','sh','◈ '+fmtH(run.squadShield)));
    mPills.append(node('span','cap',L('Cap. ','Cap ','队长 ')+Math.ceil(cap.hp)+'/'+Math.ceil(cap.maxHp)));
    mPills.append(node('span','pot',L('Tal. ','Tal ','潜能')+'×'+activeTalents.length));
    const mArrow=node('span','shop-m-tele-toggle',shopMobileDrawerOpen?L('Ocultar ▴','Hide ▴','收起 ▴'):L('Prob. y EXP ▾','Odds & EXP ▾','概率与经验 ▾'));
    mSummary.append(mPills,mArrow);
    const mDrawer=node('div','shop-m-tele-drawer');
    mDrawer.append(
      makeBar(L('EXP entrenador','Trainer XP','训练家经验')+' · Lv.'+lv,row.xpToNext?fmt(run.trainerXp)+' / '+fmt(row.xpToNext):'MAX',row.xpToNext?run.trainerXp/row.xpToNext*100:100,'trainer'),
      makeBar(L('EXP Pokémon','Pokémon XP','宝可梦经验')+' · Lv.'+cap.level,cap.xpNext?fmt(cap.xp)+' / '+fmt(cap.xpNext):'MAX',cap.xpNext?cap.xp/cap.xpNext*100:100,'pokemon'),
      makeOddsGrid()
    );
    if(activeTalents.length&&G.TrainerTalentsUI){
      const mPotBtn=button(L('Ver talentos activos ('+activeTalents.length+')','View active talents ('+activeTalents.length+')','查看已激活潜能 ('+activeTalents.length+')'),()=>G.TrainerTalentsUI.openOwned(),'btn small ghost');
      mDrawer.append(mPotBtn);
    }
    mTele.append(mSummary,makeOddsBar('shop-m-micro-odds'),mDrawer);
    box.append(mTele);

    // 2. Core 2-column workspace: left main stage (3 cards + action dock) | right telemetry rail
    const workspace=node('div','shop-workspace');
    const mainStage=node('div','shop-main');
    const animateDeal=shopRefreshAnim;shopRefreshAnim=false;
    const goods=node('div','shop-cards-grid journey-goods'+(animateDeal?' is-refreshing':''));

    offer.forEach((o,i)=>{
      if(!o){const empty=node('article','shop-mon-card journey-product journey-empty'+(animateDeal?' shop-card-deal':''),L('Reserva agotada','Pool exhausted','当前费用档位暂无可招募伙伴'));if(animateDeal)empty.style.setProperty('--deal-idx',String(i));goods.append(empty);return;}
      const cost=G.HoennMarket?.price((G.TrainerTalents?.price(run,G.SquadTraits?.price(o.cost,o.kind)??o.cost)??o.cost),'mon')??o.cost;
      const mon=G.DEX_BY[o.dex],rank=o.rank||1,q=G.ExpeditionQuality?.quality(o.dex)||1;
      const move=G.Moves.instance(o.moveId,[0,1,3,5][rank]);
      const need=(G.EconomyConfig?.compatibility?.mergeCopies||3)-1,family=G.MonProgression.rootFor(o.dex);
      const owned=[run.captain,...G.Squad.roster].filter(p=>G.MonProgression.rootFor(p.dex)===family);
      const merge=(o.rank||1)<(G.EconomyConfig?.compatibility?.maxRank||3)&&G.Squad.roster.filter(p=>G.MonProgression.rootFor(p.dex)===family&&p.rank===(o.rank||1)).length>=need;
      const stock=run.unitPool.stock.get(family);

      const card=node('article','shop-mon-card journey-product journey-product-clickable q-'+q+' quality-'+q+(o.sold?' is-sold':'')+(animateDeal?' shop-card-deal':''));
      if(animateDeal)card.style.setProperty('--deal-idx',String(i));
      card.dataset.product=i;card.dataset.shopDex=o.dex;card.tabIndex=0;
      if(!o.sold&&owned.length){card.classList.add('journey-owned',merge?'is-merge':'is-owned');card.dataset.owned='true';card.dataset.merge=String(merge);}

      const dpVal=G.PlayerStats?.dpForCandidate?.(o.dex,rank,o.moveId);
      const dpRow=node('div','shop-card-dp'+(dpVal==null?' is-none':''));
      dpRow.dataset.dp=dpVal==null?'':String(dpVal);
      dpRow.title=L('DP = ataque combinado (65%/35%) × multiplicador ÷ recarga','DP = blended attack (65%/35%) × power ÷ cooldown','DP = 混合双攻倍率（主65%+副35%）× 技能倍率 ÷ 技能冷却');
      dpRow.append(node('span','dp-label','DP'),node('b','dp-val',dpVal==null?'—':String(dpVal)));

      // Card top row: quality + stars | status pill
      const topRow=node('div','shop-card-top');
      const rarPill=node('span','shop-rarity-pill');
      rarPill.append(document.createTextNode((G.ExpeditionQuality?.label(mon)||(L('Cal. ','Q','品质 ')+q))+' '),node('span','shop-rarity-stars','★'.repeat(rank)));
      const statusPill=node('span','shop-status-pill '+(!o.sold&&owned.length?(merge?'merge journey-owned-badge':'owned journey-owned-badge'):'role'),
        !o.sold&&owned.length?(merge?L('★ Ascenso','★ Merge!','★ 可合成升星'):L('✓ En equipo','✓ Owned','✓ 队伍已有')):L('Compañero','Companion','队员'));
      topRow.append(rarPill,statusPill);

      // Card hero: sprite stage + name
      const hero=node('div','shop-card-hero');
      const stage=node('div','shop-sprite-stage journey-product-art');
      stage.append(portrait(mon,84));
      stage.append(node('span','shop-m-qtag',(G.I18n.lang==='zh'?q+'品':'Q'+q)+' '+'★'.repeat(rank)));
      const nameEl=node('h3','shop-card-name',T(mon.name));
      hero.append(stage,nameEl);

      // Card info body (tags fixed to 2-row centered box + move + trait)
      const body=node('div','shop-card-body');
      const mTitle=node('div','shop-m-title');
      mTitle.append(node('b','',T(mon.name)));
      if(!o.sold&&owned.length)mTitle.append(node('span','shop-status-pill '+(merge?'merge':'owned'),merge?L('★ Ascenso','★ Merge','★ 可升星'):L('✓ En equipo','✓ Owned','✓ 已有')));
      body.append(mTitle);

      const dummy={mon,dex:mon.dex,rank,moves:[move]};
      const tagBox=tags(dummy,{highlightSquad:true});
      tagBox.classList.add('shop-card-tags');
      const sb=G.SpecialBonds?.shopHint?.(o.dex);
      if(sb){
        const b=sb.bond,bName=b.name[G.I18n.lang]||b.name.en;
        const chip=node('span','journey-tag-special'+(sb.wouldComplete||sb.active?' journey-tag-match':''),(sb.wouldComplete?'★ ':'✦ ')+bName+' ('+sb.count+'/'+sb.need+')');
        chip.title=b.desc[G.I18n.lang]||b.desc.en||'';
        tagBox.append(chip);
      }
      body.append(tagBox);

      const moveRow=node('div','shop-card-move journey-shop-move');
      moveRow.append(node('b','',T(move.name)),node('span','',G.Moves.kindLabel(move)+' · '+(move.evolved?L('Definitivo','Ultimate','超武'):'Lv.'+move.lvl)));
      body.append(moveRow);

      if(G.SquadTraits&&(G.LeagueRank?.allows('traits')??true)){
        const traitBox=node('div','shop-card-trait journey-shop-trait');
        traitBox.setAttribute('translate','no');
        traitBox.append(node('small','',L('Rasgo','Squad trait','队员特性')),node('span','',G.SquadTraits.description(dummy)));
        body.append(traitBox);
      }

      // Card foot: pool stock + recruit button (+ optional ticket)
      const foot=node('div','shop-card-foot journey-product-foot');
      const metaRow=node('div','shop-card-meta');
      metaRow.append(node('span','',L('En reserva ','In pool ','池内剩余 ')+stock));
      const canPay=G.HoennMarket?.canPay(cost,o.hoennToken)??run.gold>=cost;
      const buyBtn=button(o.sold?L('Adquirido','Recruited','已购入'):cost+' '+L('G','G','金币'),()=>buy(i),'btn gold shop-buy-btn');
      buyBtn.dataset.buy=i;buyBtn.disabled=o.sold||!canPay;
      foot.append(metaRow,buyBtn);
      if(run.traitRecruitTickets>0){
        const tBtn=button(L('Invitación dirigida','Recruit ticket','定向招募券')+' · '+run.traitRecruitTickets,()=>buy(i,true),'btn shop-ticket-btn');
        tBtn.dataset.recruitTicket=i;tBtn.disabled=!!o.sold;
        foot.append(tBtn);
      }

      const openShopDetail=()=>G.SquadUI?.showCandidateDetail?.({dex:o.dex,rank,moveId:o.moveId,label:L('Candidato de tienda','Shop candidate','商店候选'),highlightSquad:true,returnFocus:card});
      card.onclick=e=>{if(e.target.closest('button,a'))return;openShopDetail();};
      card.onkeydown=e=>{if(e.target!==card)return;if(e.code==='Enter'||e.code==='Space'){e.preventDefault();openShopDetail();}};
      card.append(dpRow,topRow,hero,body,foot);
      goods.append(card);
    });

    // Action dock right beneath the 3 cards (no redundant lock note!)
    const dock=node('div','shop-action-dock journey-shop-controls');
    const dockLeft=node('div','shop-dock-left');
    const lockBtn=button(run.shopLocked?'🔓 '+L('Desbloquear','Unlock shop','解锁整店'):'🔒 '+L('Bloquear','Lock shop','锁定整店'),toggleShopLock,'btn ghost shop-lock-btn'+(run.shopLocked?' lock-on':''));
    lockBtn.id='journey-shop-lock';lockBtn.setAttribute('aria-pressed',String(!!run.shopLocked));
    dockLeft.append(lockBtn);

    const dockRight=node('div','shop-dock-right');
    const refreshBtn=button(
      '🔄 '+L('Renovar','Refresh','刷新商品')+' · '+(free?L('Gratis','Free','免费')+' ('+free+')':refreshPrice+' G')+
      (run.traitRefreshDiscounts>0?' · '+L('Descuento','Discount','折扣')+' -1 G ×'+run.traitRefreshDiscounts:''),
      refreshShop,
      'btn shop-refresh-btn'
    );
    refreshBtn.id='journey-refresh';
    refreshBtn.disabled=!free&&run.gold<refreshPrice;
    const leaveBtn=button(L('Salir →','Leave →','离开商店 →'),()=>{if(run.postBossShop){run.postBossShop=false;showRoute();}else finishStage();},'btn gold shop-leave-btn');
    dockRight.append(refreshBtn,leaveBtn);
    dock.append(dockLeft,dockRight);

    mainStage.append(goods,dock);

    // 3. Right expedition telemetry rail (real data!)
    const rail=node('aside','shop-rail');
    rail.id='journey-shop-progress';
    rail.setAttribute('aria-label',L('Estado de expedición y probabilidades','Expedition telemetry and shop odds','远征状态与概率'));

    // Block 1: Trainer level & shop quality odds
    const blkTrainer=node('div','shop-rail-block');
    const hTrainer=node('div','shop-rail-head');
    hTrainer.append(node('h3','',L('Entrenador y probabilidades','Trainer & shop odds','训练家与卡池概率')),node('span','sub','Lv.'+lv+' · '+L('Máx. ','Cap ','编队上限 ')+G.Squad.capacity));
    blkTrainer.append(
      hTrainer,
      makeBar(L('EXP entrenador','Trainer XP','训练家经验'),row.xpToNext?fmt(run.trainerXp)+' / '+fmt(row.xpToNext):'MAX',row.xpToNext?run.trainerXp/row.xpToNext*100:100,'trainer'),
      makeOddsBar('shop-odds-bar'),
      makeOddsGrid()
    );

    // Block 2: Captain Pokémon XP + Cycle Fixed Type
    const blkMon=node('div','shop-rail-block');
    blkMon.append(makeBar(L('EXP Pokémon','Pokémon XP','宝可梦经验')+' · Lv.'+cap.level,cap.xpNext?fmt(cap.xp)+' / '+fmt(cap.xpNext):'MAX',cap.xpNext?cap.xp/cap.xpNext*100:100,'pokemon'));
    const shopCycle=G.ExpeditionEventUI?.cycleTypeBadge?.(run,false);
    if(shopCycle)blkMon.append(shopCycle);

    // Block 3: Trainer HP / Shield & Captain HP
    const blkVital=node('div','shop-rail-block');
    const hVital=node('div','shop-rail-head');
    hVital.append(node('h3','',L('Supervivencia','Survival status','队伍生存状态')));
    if(run.squadShield>0)hVital.append(node('span','shop-shield-chip','◈ '+L('Escudo ','Shield ','护心护盾 ')+fmtH(run.squadShield)));
    const hpBar=makeBar(L('Vida ent.','Trainer HP','训练家生命'),pips+' '+fmtH(run.squadHp)+' / '+fmtH(maxH),maxH>0?run.squadHp/maxH*100:0,'squad-hp');
    hpBar.classList.add('expedition-squad-hp');hpBar.dataset.squadHp=run.squadHp;
    const capHpBar=makeBar(L('Capitán','Captain HP','队长生命'),Math.ceil(cap.hp)+' / '+Math.ceil(cap.maxHp),cap.maxHp>0?cap.hp/cap.maxHp*100:0,'cap-hp');
    blkVital.append(hVital,hpBar,capHpBar);

    // Block 4: Active Trainer Talents (interactive Pokéball orb strip + real detail preview)
    const blkPot=node('div','shop-rail-block');
    const hPot=node('div','shop-rail-head');
    hPot.append(node('h3','',L('Talentos activos','Active talents','已激活潜能')));
    const potCountBtn=button(L('Talentos ','Talents ','潜能 ')+activeTalents.length,()=>G.TrainerTalentsUI?.openOwned?.(),'shop-pot-count-btn');
    hPot.append(potCountBtn);
    blkPot.append(hPot);
    if(activeTalents.length&&G.TrainerTalents){
      if(shopActivePot>=activeTalents.length)shopActivePot=0;
      const potRow=node('div','shop-pot-row'),potDetail=node('div','shop-pot-detail');
      const setDetail=idx=>{
        shopActivePot=idx;
        const a=activeTalents[idx],d=a&&G.TrainerTalents.definition(a.id,a.enhanced);
        if(!d)return;
        potDetail.replaceChildren(node('b','',G.TrainerTalents.local(d.name)+'：'),document.createTextNode(G.TrainerTalents.local(d.desc)));
        potRow.querySelectorAll('.shop-pot-orb').forEach((btn,k)=>btn.classList.toggle('active',k===idx));
      };
      activeTalents.forEach((a,idx)=>{
        const d=G.TrainerTalents.definition(a.id,a.enhanced);if(!d)return;
        const orb=button('',()=>setDetail(idx),'shop-pot-orb'+(idx===shopActivePot?' active':''));
        const ball=node('span','talent-ball '+(d.tier||'silver'));
        if(d.tier==='master')ball.append(node('i','','M'));
        orb.append(ball);
        orb.title=G.TrainerTalents.local(d.name)+' · '+G.TrainerTalents.local(d.desc);
        orb.onmouseenter=()=>setDetail(idx);
        potRow.append(orb);
      });
      setDetail(shopActivePot);
      blkPot.append(potRow,potDetail);
    }else{
      blkPot.append(node('div','shop-pot-detail empty',L('Sube de nivel para desbloquear talentos.','Level up trainer to unlock talents.','升级训练家后解锁本局潜能。')));
    }

    rail.append(blkTrainer,blkMon,blkVital,blkPot);
    workspace.append(mainStage,rail);
    box.append(workspace);

    G.HoennMarketUI?.renderShop(box,run);
    G.UI.show('scr-journey');
    if(run.pendingTalentPicks?.length)G.TrainerTalentsUI?.showPickModal(renderShop);
  }
  function startBattle(kind,eliteType=null){
    const isTideBoss=kind==='dark-tide-boss',isTideFinal=kind==='dark-tide-final';
    const isDay60Dual=!!(run.championRoad&&kind==='boss'&&run.day>=60&&run.day%60===0&&G.ChampionRoad?.isInDarkTide?.(run));
    run.phase='combat';run.squadHealing={};run.kind=kind;run.stars=run.championRoad?8:(G.Difficulty?.level?.(G.Game?.challenge?.stars||run.stars||G.Difficulty?.current||1)||1);G.Difficulty?.restore?.(run.stars);R.ensureMonsterState(run,run.stars);run.elapsed=0;run.spawned=0;run.acc=0;run.kills=0;
    const waveKind=(isTideBoss||isTideFinal)?'boss':kind;
    run.wave=R.wave(Math.min(run.day,isTideFinal?60:run.day),waveKind,run.stars,run.monsterLv);
    if(isTideBoss){run.wave.duration=G.ChampionRoad.ETERNATUS_REST_SECONDS;run.wave.enrageAt=9999;run.wave.standardDuration=run.wave.duration;}
    else if(isTideFinal||isDay60Dual){run.wave.duration=G.ChampionRoad.ETERNATUS_FINAL_SECONDS;run.wave.enrageAt=9999;run.wave.standardDuration=run.wave.duration;}
    run.bossDead=false;run.etDead=false;run.etWaveIdx=0;run.etSummonT=G.ChampionRoad?.ETERNATUS_SUMMON_INTERVAL||10;run.isDay60Dual=isDay60Dual;run._restEternatusFailed=false;run._justFoughtEternatus=isTideBoss||isTideFinal||isDay60Dual;
    run.sacredPillars=isTideFinal?createSacredPillars():null;
    run.sacredBeams=[];
    G.Game.resetBattleScore?.();
    const poolTypes=[...new Set(run.pool.flatMap(p=>p.types))];
    if(!run.cycleType)run.cycleType=R.rollCycleType(run.pool);
    run.eliteType=kind==='elite'?(eliteType||G.U.pick(poolTypes.length?poolTypes:Object.keys(G.Types.CHART))):null;
    run.waveType=kind==='elite'?run.eliteType:kind==='battle'?run.cycleType:null;
    run.appeared=new Set();run.xpJarStored=0;run.xpJarSpent=0;run.pokemonXpGained=0;run.battleCleared=false;
    run.bossEmblemChoices=null;run.bossEmblemClaimed=false;run.companion=null;run.companionOffer=null;run.companionResolved=false;run.loot={};run.pendingChestItems=[];run.unboxedItems=[];run._confettiPlayed=false;run._lootFlashPlayed=false;run.goldStart=run.gold;run.lockedGoldAtBattleStart=run.gold;run.inWaveCoinDrops=0;run.settlement=null;run.traitBattleRewards={};
    run.extraStart=JSON.parse(JSON.stringify(G.Game.loot||{}));
    run.pendingSpawns=[];G.EnemyMgr.clear();G.Projectiles.clear();G.Combat.clearFields();G.Pickups.clear();G.Hazards.clear();G.Path.clear();G.Weather?.reset?.();G.Capture?.reset();
    applyCycleMap(run,true);run.captain.x=0;run.captain.y=0;run.captain.vx=0;run.captain.vy=0;if(G.Camera){G.Camera.x=0;G.Camera.y=0;}G.Squad.recover();
    G.ExpeditionDamage?.beginBattle(run.day);G.TypeBonds?.beginStage();G.SquadTraits?.beginBattle();G.TrainerTalents?.beginBattle(run);G.SquadSupport?.beginBattle();G.LeaderAbilities?.beginBattle();G.ExpeditionGrowth?.beginBattle();G.ExpeditionRecorder?.beginBattle(run);G.UniqueItems?.beginBattle?.(G.Squad.actors());
    for(const p of G.Squad.actors())G.Abilities.resetStage(p,run.day);
    if(kind==='dark-tide-boss'||kind==='dark-tide-final'){
      run.waveSchedule=null;
      run.spawned=spawnEternatus(false)?1:0;
    }else if(kind==='boss'||kind==='rift'){
      run.waveSchedule=null;
      run.spawned=spawn(true)?1:0;
      if(run.isDay60Dual){spawnEternatus(true);}
    }else{
      const total=Math.max(3,run.wave.count||3);
      const c1=Math.max(1,Math.round(total*0.4));
      const c2=Math.max(1,Math.round(total*0.3));
      const c3=Math.max(1,total-c1-c2);
      run.waveSchedule=[
        {index:1,startAt:2,duration:3,baseTarget:c1,target:c1,spawned:0,earlyBoosted:false},
        {index:2,startAt:12,duration:3,baseTarget:c2,target:c2,spawned:0,earlyBoosted:false},
        {index:3,startAt:22,duration:3,baseTarget:c3,target:c3,spawned:0,earlyBoosted:false}
      ];
      run.wave.count=c1+c2+c3;
    }
    G.UI.hideAll();G.Touch.reset();G.Game.expeditionResume();G.Audio.sfx('confirm');
  }
  function spawn(boss=false){
    const cap=run.captain,wave=run.wave,candidates=R.encounterCandidates(run.pool,run.day,boss);
    const riftPool=run.kind==='rift'?G.DEX.filter(p=>G.SPRITE_META[p.dex]&&(p.leg||G.Mega?.LIST?.some(f=>f.dex===p.dex))&&p.dex!==493):null;
    const bias=run.kind==='elite'?.8:.5,same=Math.random()<bias;
    let typed=!boss&&run.waveType?candidates.filter(p=>p.types.includes(run.waveType)===same):null;
    if(!boss&&same&&(!typed||!typed.length)&&run.waveType)typed=run.pool.filter(p=>p.types.includes(run.waveType));
    const isArceusDay=run.day>=60&&run.day%60===0;
    const mon=run.kind==='rift'&&boss?G.U.pick(riftPool?.length?riftPool:candidates):boss&&G.ExpeditionSupplies?G.DEX_BY[G.ExpeditionSupplies.bossDex(run,run.day)]:boss&&isArceusDay?G.DEX_BY[493]:G.U.pick(typed?.length?typed:candidates.length?candidates:run.pool);
    let x=cap.x,y=cap.y,free=false;
    if(G.World.arena?.shape==='rect'){
      const pad=Math.max(64,G.World.TS*2),hw=Math.max(32,G.World.arena.halfW*G.World.TS-pad),hh=Math.max(32,G.World.arena.halfH*G.World.TS-pad);
      for(let i=0;i<36;i++){
        const px=(Math.random()*2-1)*hw,py=(Math.random()*2-1)*hh,dist=Math.hypot(px-cap.x,py-cap.y);
        if(dist<150||(i<20&&dist>480))continue;
        if(G.World.isFree(px,py,20)&&G.World.arenaContains(px,py,24)){x=px;y=py;free=true;break;}
      }
      if(!free){
        for(const minD of [120,0]){
          for(let py=-hh;py<=hh&&!free;py+=48)for(let px=-hw;px<=hw;px+=48){
            if(Math.hypot(px-cap.x,py-cap.y)<minD)continue;
            if(G.World.isFree(px,py,20)&&G.World.arenaContains(px,py,24)){x=px;y=py;free=true;break;}
          }
        }
      }
    }else{
      for(let i=0;i<24;i++){const a=Math.random()*Math.PI*2,d=100+Math.sqrt(Math.random())*Math.max(180,G.Camera.outerRadius());x=cap.x+Math.cos(a)*d;y=cap.y+Math.sin(a)*d;if(G.World.isFree(x,y,20)){free=true;break;}}if(!free){
        // A deterministic search keeps random misses from delaying the finite wave.
        for(let radius=100;radius<=Math.max(180,G.Camera.outerRadius())+180&&!free;radius+=40)for(let j=0;j<32;j++){
          const angle=j*Math.PI/16,px=cap.x+Math.cos(angle)*radius,py=cap.y+Math.sin(angle)*radius;
          if(G.World.isFree(px,py,20)){x=px;y=py;free=true;break;}
        }
      }
    }if(!free)return null;
    const behavior=boss?'chase':G.Enemies.behaviorOf(mon),def={dex:mon.dex,name:mon.name,hp:boss?3*(350+run.day*16):12+(mon.baseStats?.hp||60)*.2,spd:boss?55:48+(mon.baseStats?.spe||60)*.15,dmg:boss?14:4+Math.min(8,mon.rarity),xp:boss?80:10+Math.floor(run.day/2),behavior,shotDmg:boss?14:5,shotCd:3.5,range:200};
    const frenzy=G.ChampionRoad?.isInDarkTide?.(run)?G.ChampionRoad.frenzyProfile(R.cycleOf(run.day)):null;
    const e=new G.Enemy(def,x,y,{hp:wave.hp*(boss?1.35:1),spd:wave.speed*(frenzy?1+frenzy.spdBonus:1),dmg:wave.dmg*(frenzy?1+frenzy.dmgBonus:1),dr:wave.dr,res:wave.res},boss);e.expedition=true;e.expeditionArceus=boss&&run.day>=60&&run.day%60===0;
    const eliteRatios=G.EconomyConfig?.eliteEnemyRatioByCycle||[.25,.35,.5],eliteRate=eliteRatios[Math.min(eliteRatios.length-1,Math.max(0,R.cycleOf(run.day)-1))];
    const promoteElite=run.kind==='elite'&&!boss&&(Math.floor((run.spawned+1)*eliteRate)>Math.floor(run.spawned*eliteRate));
    if(promoteElite)e.makeElite();if(!boss&&!e.elite&&Math.random()<G.Difficulty.eliteChance())e.makeElite();
    if(G.Sprites.hasShiny(mon.dex)&&Math.random()<G.Spawner.SHINY_RATE)e.makeShiny();
    run.pendingSpawns.push({enemy:e,left:2});G.Sprites.preload([mon.dex],8000,false,boss?G.Sprites.ANIMS:['Idle','Walk','Attack','Shoot','Hurt','Faint']);return e;
  }
  function spawnEternatus(hasArceusFloor=false){
    const cr=G.ChampionRoad,mon=G.DEX_BY?.[cr.ETERNATUS_DEX];if(!mon||!run)return null;
    const cyc=R.cycleOf(Math.min(run.day||1,60));
    const bossDay=Math.max(20,cyc*20);
    const bw=R.wave(bossDay,'boss',run.stars,run.monsterLv);
    const ts=G.World?.TS||32,hh=(G.World?.arena?.halfH||ARENA_HALF_H)*ts;
    const x=0,y=-Math.min(185,hh*0.32);
    const frenzy=cr.isInDarkTide(run)?cr.frenzyProfile(cyc):null;
    const def={dex:mon.dex,name:mon.name,hp:3*(350+bossDay*16)*2,spd:0,dmg:14*2,xp:240,behavior:'ranged',shotDmg:16*2,shotCd:2.2,range:1400,immobile:true,eternatus:true,exactScale:4.6,hpFloorRatio:hasArceusFloor?cr.ETERNATUS_ARCEUS_HP_FLOOR:0};
    const e=new G.Enemy(def,x,y,{hp:bw.hp*1.35,spd:1,dmg:bw.dmg*(frenzy?1+frenzy.dmgBonus:1),dr:bw.dr,res:bw.res},true);
    e.addDamageReduction?.(cr.ETERNATUS_EXTRA_DR,0,'eternatus_dr');
    e.addResistance?.(cr.ETERNATUS_EXTRA_RES,0,'eternatus_res');
    e.expedition=true;e.eternatus=true;e.immobile=true;
    const ratio=Math.max(0.05,Math.min(1,run.darkTide?.eternatusHpRatio??1));
    e.hp=Math.max(1,Math.round(e.maxHp*ratio));
    run.pendingSpawns.push({enemy:e,left:1.5});
    G.Sprites.preload([mon.dex],8000,false,G.Sprites.ANIMS);
    return e;
  }
  function spawnNearPoint(ax,ay){
    const wave=run.wave,candidates=R.encounterCandidates(run.pool,Math.min(run.day||1,60),false);
    const mon=G.U.pick(candidates.length?candidates:run.pool);if(!mon)return null;
    const a=Math.random()*Math.PI*2,d=75+Math.random()*135;
    const ts=G.World?.TS||32,hw=((G.World?.arena?.halfW||ARENA_HALF_W)-2)*ts,hh=((G.World?.arena?.halfH||ARENA_HALF_H)-2)*ts;
    const x=G.U.clamp(ax+Math.cos(a)*d,-hw,hw),y=G.U.clamp(ay+Math.sin(a)*d,-hh,hh);
    const frenzy=G.ChampionRoad?.isInDarkTide?.(run)?G.ChampionRoad.frenzyProfile(R.cycleOf(Math.min(run.day||1,60))):null;
    const def={dex:mon.dex,name:mon.name,hp:12+(mon.baseStats?.hp||60)*.2,spd:48+(mon.baseStats?.spe||60)*.15,dmg:4+Math.min(8,mon.rarity),xp:10+Math.floor(Math.min(run.day||1,60)/2),behavior:G.Enemies.behaviorOf(mon),shotDmg:5,shotCd:3.5,range:200};
    const e=new G.Enemy(def,x,y,{hp:wave.hp,spd:wave.speed*(frenzy?1+frenzy.spdBonus:1),dmg:wave.dmg*(frenzy?1+frenzy.dmgBonus:1),dr:wave.dr,res:wave.res},false);
    e.expedition=true;if(Math.random()<0.18)e.makeElite();
    run.pendingSpawns.push({enemy:e,left:1.4});
    return e;
  }
  function createSacredPillars(){
    const ts=G.World?.TS||32,hw=((G.World?.arena?.halfW||ARENA_HALF_W)-5)*ts,hh=((G.World?.arena?.halfH||ARENA_HALF_H)-4)*ts;
    return {blessTimer:6,activeIdx:-1,pillars:[{x:-hw,y:-hh,charge:0},{x:hw,y:-hh,charge:0},{x:-hw,y:hh,charge:0},{x:hw,y:hh,charge:0}]};
  }
  function isArceusAlive(){
    if(!run||run.phase!=='combat')return false;
    return G.EnemyMgr.all().some(e=>e.expeditionArceus&&!e.dead)||(run.pendingSpawns||[]).some(w=>w.enemy?.expeditionArceus);
  }
  let eternatusVfx=null,darkFogTex=null;
  function triggerEternatusDefeat(e){
    eternatusVfx={x:e?.x||0,y:e?.y||0,t:0,dur:2.2};
    G.Camera.shake=Math.max(G.Camera.shake||0,14);
    G.Audio?.sfx?.('legend');
  }
  function drawDarkTideFog(ctx,w,h){
    if(!run||run.phase!=='combat'&&run.phase!=='battle-outro')return;
    if(!G.ChampionRoad?.isInDarkTide?.(run)&&run.kind!=='dark-tide-boss'&&run.kind!=='dark-tide-final')return;
    if(!darkFogTex&&typeof document!=='undefined'){
      const c=document.createElement('canvas');c.width=256;c.height=256;const g=c.getContext('2d');
      const rg=g.createRadialGradient(128,128,36,128,128,136);
      rg.addColorStop(0,'rgba(12,6,22,0.06)');
      rg.addColorStop(0.52,'rgba(16,8,30,0.34)');
      rg.addColorStop(0.84,'rgba(8,4,18,0.68)');
      rg.addColorStop(1,'rgba(4,2,10,0.88)');
      g.fillStyle=rg;g.fillRect(0,0,256,256);darkFogTex=c;
    }
    if(!darkFogTex)return;
    const reduce=!!G.Settings?.get?.('reduceEnvFx');
    const breath=reduce?0.62:(0.84+0.12*Math.sin(performance.now()/950));
    ctx.save();ctx.globalAlpha=breath;ctx.imageSmoothingEnabled=true;ctx.drawImage(darkFogTex,0,0,w,h);ctx.restore();
  }
  function drawSacredPillars(ctx){
    const sp=run?.sacredPillars;if(!sp||run.phase!=='combat'&&run.phase!=='battle-outro')return;
    const t=performance.now()/1000,cr=G.ChampionRoad;
    ctx.save();
    sp.pillars.forEach((p,idx)=>{
      const blessed=sp.activeIdx===idx;
      ctx.save();ctx.translate(p.x,p.y);
      if(blessed){
        const pulse=0.75+0.25*Math.sin(t*6);
        ctx.fillStyle='rgba(255,222,108,'+(0.16*pulse)+')';
        ctx.beginPath();ctx.arc(0,0,cr.PILLAR_STAND_RADIUS,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='rgba(255,232,140,'+(0.75*pulse)+')';ctx.lineWidth=2.5;
        ctx.beginPath();ctx.arc(0,0,cr.PILLAR_STAND_RADIUS,0,Math.PI*2);ctx.stroke();
        if(p.charge>0){
          const prog=Math.min(1,p.charge/cr.PILLAR_STAND_SECONDS);
          ctx.strokeStyle='#fff5c2';ctx.lineWidth=5;
          ctx.beginPath();ctx.arc(0,0,cr.PILLAR_STAND_RADIUS-6,-Math.PI/2,-Math.PI/2+Math.PI*2*prog);ctx.stroke();
        }
        ctx.fillStyle='rgba(255,244,190,'+(0.22*pulse)+')';
        ctx.fillRect(-16,-220,32,220);
      }
      ctx.fillStyle=blessed?'#ffe48f':'#6a7fa8';
      ctx.strokeStyle=blessed?'#fff7d1':'#253452';ctx.lineWidth=2;
      ctx.fillRect(-11,-34,22,36);ctx.strokeRect(-11,-34,22,36);
      ctx.fillStyle=blessed?'#ffffff':'#9cb6dc';
      ctx.beginPath();ctx.arc(0,-38,7,0,Math.PI*2);ctx.fill();
      ctx.restore();
    });
    for(const bm of (run.sacredBeams||[])){
      if(bm.strikeT>0){
        const k=bm.strikeT/0.55;
        ctx.fillStyle='rgba(255,246,196,'+(0.85*k)+')';
        ctx.fillRect(bm.tx-18,bm.ty-340,36,350);
        ctx.strokeStyle='rgba(255,220,100,'+k+')';ctx.lineWidth=3;
        ctx.beginPath();ctx.arc(bm.tx,bm.ty,38*(1.3-k*0.6),0,Math.PI*2);ctx.stroke();
      }else if(bm.delay>0){
        const prog=1-bm.delay/cr.PILLAR_BEAM_DELAY;
        ctx.strokeStyle='rgba(255,232,126,'+(0.3+0.5*prog)+')';ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(bm.sx,bm.sy-36);ctx.lineTo(bm.tx,bm.ty-40);ctx.stroke();
      }
    }
    ctx.restore();
  }
  function drawEternatusDefeat(ctx,w,h){
    if(!eternatusVfx)return;
    const p=eternatusVfx.t/eternatusVfx.dur;
    const cam=G.Camera;
    const sx=w/2+(eternatusVfx.x-cam.x+(cam._sx||0))*cam.scale;
    const sy=h/2+(eternatusVfx.y-cam.y+(cam._sy||0))*cam.scale;
    ctx.save();
    if(p<0.65){
      const k=p/0.65,maxR=Math.hypot(w,h)*k*1.1;
      ctx.save();ctx.translate(sx,sy);
      const rays=14;
      for(let i=0;i<rays;i++){
        const a=(i/rays)*Math.PI*2+k*0.5;
        ctx.fillStyle=i%2?'rgba(255,248,214,0.72)':'rgba(255,140,210,0.52)';
        ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,maxR,a-0.06,a+0.06);ctx.closePath();ctx.fill();
      }
      ctx.fillStyle='rgba(255,255,255,'+Math.min(1,k*1.35)+')';
      ctx.beginPath();ctx.arc(0,0,Math.max(20,maxR*0.65),0,Math.PI*2);ctx.fill();
      ctx.restore();
    }
    const whiteAlpha=p<0.4?0:p<0.68?(p-0.4)/0.28:Math.max(0,1-(p-0.68)/0.32);
    if(whiteAlpha>0.01){
      ctx.globalAlpha=Math.min(1,whiteAlpha)*(G.Settings?.get?.('calm')?0.65:1);
      ctx.fillStyle='#ffffff';
      ctx.fillRect(0,0,w,h);
    }
    ctx.restore();
  }
  function requeueEnemy(enemy,anchor=run?.captain){
    if(!run||run.phase!=='combat'||!enemy||!anchor)return false;
    const pt=G.EnemyMgr?.findFreeNear?G.EnemyMgr.findFreeNear(anchor,Math.max(20,enemy.r||20)):[anchor.x,anchor.y];
    enemy.resetFullState(pt[0],pt[1]);
    run.pendingSpawns||=[];run.pendingSpawns.push({enemy,left:2});
    return true;
  }
  function battlePressure(){
    if(run.elapsed<(run.wave.enrageAt??run.wave.standardDuration))return null;
    return run.kind==='battle'?'chase':'enraged';
  }
  function applyPressure(){
    const pressure=battlePressure();
    if(!pressure)return;
    const t=G.EconomyConfig.battleTiming,level=pressure==='enraged'?1+Math.floor(Math.max(0,run.elapsed-run.wave.enrageAt)/t.enrageStepSeconds):1;
    const speed=pressure==='enraged'?t.enrageSpeed+(level-1)*t.enrageSpeedStep:1.30;
    for(const enemy of G.EnemyMgr.all()){
      if(!enemy.expedition||enemy.dead||enemy.expeditionPressure===pressure&&enemy.expeditionPressureLevel===level)continue;
      // Replace only the previous pressure multiplier, retaining enemy-specific speed changes.
      enemy.spd=enemy.spd/(enemy.expeditionPressureSpeed||1)*speed;
      if(pressure==='enraged'&&enemy.expeditionPressure!=='enraged')enemy.dmg*=t.enrageDamage;
      enemy.expeditionPressure=pressure;enemy.expeditionPressureSpeed=speed;enemy.expeditionPressureLevel=level;
    }
  }

  function tick(dt){
    if(!run||run.phase!=='combat'||run.captain.dead)return;
    dt=Math.max(0,Math.min(dt,run.wave.duration-run.elapsed));run.elapsed+=dt;
    G.ExpeditionRecorder?.tick(dt);
    for(const warning of run.pendingSpawns||[])warning.left-=dt;
    const ready=(run.pendingSpawns||[]).filter(w=>w.left<=0);run.pendingSpawns=(run.pendingSpawns||[]).filter(w=>w.left>0);
    for(const {enemy} of ready){
      G.EnemyMgr.add(enemy);
      run.appeared.add(enemy.dex);
    }
    if(eternatusVfx){eternatusVfx.t+=dt;if(eternatusVfx.t>=eternatusVfx.dur)eternatusVfx=null;}
    // Dark Tide silent HP decay (2% current HP/s, no hurt flash or dmg numbers, applies to bosses too)
    if(G.ChampionRoad?.isInDarkTide?.(run)){
      const keep=Math.exp(-G.ChampionRoad.FRENZY_DECAY_PER_SEC*dt);
      const arceusUp=isArceusAlive();
      for(const e of G.EnemyMgr.all()){
        if(e.dead||!e.expedition)continue;
        const minHp=(e.eternatus&&e.hpFloorRatio>0&&arceusUp)?Math.max(1,Math.ceil(e.maxHp*e.hpFloorRatio)):1;
        if(e.hp>minHp)e.hp=Math.max(minHp,e.hp*keep);
      }
    }
    // Eternatus 10s summon waves
    const liveEt=G.EnemyMgr.all().find(e=>e.eternatus&&!e.dead);
    if(liveEt){
      run.etSummonT=(run.etSummonT??10)-dt;
      if(run.etSummonT<=0){
        run.etSummonT=G.ChampionRoad.ETERNATUS_SUMMON_INTERVAL;
        const cnt=G.ChampionRoad.eternatusSummonCount(run.etWaveIdx||0);
        run.etWaveIdx=(run.etWaveIdx||0)+1;
        for(let i=0;i<cnt;i++)spawnNearPoint(liveEt.x,liveEt.y);
      }
    }
    // Sacred Pillars (Day 61 共抗黑潮)
    const sp=run.sacredPillars;
    if(sp){
      const cr=G.ChampionRoad;
      if(sp.activeIdx<0){
        sp.blessTimer-=dt;
        if(sp.blessTimer<=0){
          sp.blessTimer=cr.PILLAR_BLESS_INTERVAL;
          sp.activeIdx=Math.floor(Math.random()*sp.pillars.length);
          sp.pillars[sp.activeIdx].charge=0;
          G.Audio?.sfx?.('select');
        }
      }else{
        const pil=sp.pillars[sp.activeIdx];
        const near=Math.hypot(run.captain.x-pil.x,run.captain.y-pil.y)<=cr.PILLAR_STAND_RADIUS;
        if(near)pil.charge+=dt;else pil.charge=Math.max(0,pil.charge-dt*0.5);
        if(pil.charge>=cr.PILLAR_STAND_SECONDS){
          pil.charge=0;sp.activeIdx=-1;sp.blessTimer=cr.PILLAR_BLESS_INTERVAL;
          for(const ally of G.Squad.actors())if(ally&&!ally.dead)ally.heal(ally.maxHp);
          G.Audio?.sfx?.('legend');
          G.FX?.ring?.(pil.x,pil.y,12,120,'#ffe788',0.6,4);
          const et=G.EnemyMgr.all().find(e=>e.eternatus&&!e.dead);
          if(et){
            for(let bi=0;bi<cr.PILLAR_BEAM_COUNT;bi++){
              run.sacredBeams.push({sx:pil.x,sy:pil.y,tx:et.x+(bi-2)*18,ty:et.y,delay:cr.PILLAR_BEAM_DELAY+bi*0.18,strikeT:0,fired:false});
            }
          }
        }
      }
      for(let i=(run.sacredBeams||[]).length-1;i>=0;i--){
        const bm=run.sacredBeams[i];
        if(!bm.fired){
          bm.delay-=dt;
          if(bm.delay<=0){
            bm.fired=true;bm.strikeT=0.55;
            const et=G.EnemyMgr.all().find(e=>e.eternatus&&!e.dead);
            if(et){
              bm.tx=et.x;bm.ty=et.y;
              const dmgVal=Math.max(1,Math.round(et.maxHp*cr.PILLAR_BEAM_HP_PCT));
              if(et.innateShield>0){et.innateShield=0;et.innateShieldBroken=true;G.BossCombat?.onShieldBreak?.(et);}
              if(et.shield>0)et.shield=0;
              et.hp-=dmgVal;
              G.FX?.dmgText?.(et.x,et.y-(et.bodyH||40)-8,dmgVal,'#ffe788',1.45);
              G.FX?.ring?.(et.x,et.y,16,95,'#fff1a8',0.45,4);
              G.Audio?.sfx?.('boom');
              if(et.hp<=0)et.die();
            }
          }
        }else{
          bm.strikeT-=dt;
          if(bm.strikeT<=0)run.sacredBeams.splice(i,1);
        }
      }
    }
    applyPressure();
    if(run.kind==='dark-tide-boss'||run.kind==='dark-tide-final'||run.isDay60Dual){
      const anyBossAlive=G.EnemyMgr.all().some(e=>e.boss&&!e.dead)||(run.pendingSpawns||[]).some(w=>w.enemy?.boss);
      const anyAlive=G.EnemyMgr.all().some(e=>!e.dead)||(run.pendingSpawns||[]).length>0;
      const cleared=run.kind==='dark-tide-boss'?(run.etDead&&!anyBossAlive):(!anyAlive&&run.spawned>0);
      if(cleared){if(!G.Capture?.hasActive())beginBattleOutro(true);}
      else if(run.elapsed>=run.wave.duration){beginBattleOutro(false);}
    }else if(run.kind!=='boss'&&run.kind!=='rift'){
      const sched=run.waveSchedule;
      if(sched&&sched.length){
        const fieldEmpty=G.EnemyMgr.count===0&&!(run.pendingSpawns?.length)&&!G.EnemyMgr.all().some(e=>!e.dead);
        for(let i=0;i<sched.length-1;i++){
          const cur=sched[i],next=sched[i+1];
          if(cur.spawned>=cur.target&&next.spawned===0&&run.elapsed<next.startAt&&fieldEmpty){
            next.startAt=run.elapsed;
            next.earlyBoosted=true;
            next.target=Math.max(next.baseTarget+1,Math.round(next.baseTarget*1.25));
            run.wave.count=sched.reduce((sum,w)=>sum+w.target,0);
            break;
          }
        }
        for(const w of sched){
          if(run.elapsed<w.startAt||w.spawned>=w.target)continue;
          const prog=Math.min(1,Math.max(0,(run.elapsed-w.startAt)/w.duration));
          const due=prog>=1?w.target:Math.min(w.target,Math.floor(w.target*prog)+1);
          while(w.spawned<due){if(!spawn())break;w.spawned++;run.spawned++;}
        }
      }else{
        const due=Math.min(run.wave.count,Math.floor(run.wave.count*run.elapsed/run.wave.spawnDuration+1e-8));
        while(run.spawned<due){if(!spawn())break;run.spawned++;}
      }
      const cleared=run.spawned>=run.wave.count&&G.EnemyMgr.count===0&&!run.pendingSpawns?.length&&!G.EnemyMgr.all().some(e=>!e.dead);
      if(cleared||run.elapsed>=run.wave.duration){if(!G.Capture?.hasActive())beginBattleOutro(cleared);}
    }else if(run.bossDead&&!G.EnemyMgr.all().some(e=>e.boss&&!e.dead)){if(!G.Capture?.hasActive())beginBattleOutro(true);}else if(run.elapsed>=run.wave.duration){if(run.kind==='rift')G.UI.toast(L('¡Se acabó el tiempo! Expulsado de la grieta.','Time up! Expelled from the rift.','时间到！你被驱逐出了裂隙区域。'),3500);beginBattleOutro(false);}else if(!run.spawned){if(spawn(true))run.spawned=1;}
  }
  const warnSpriteCache = {};
  function getWarnSprites(tier, col) {
    if (warnSpriteCache[tier]) return warnSpriteCache[tier];
    if (typeof document === 'undefined') return null;
    const sz = 64, half = 32, r = 24;
    const halo = document.createElement('canvas');
    halo.width = sz; halo.height = sz;
    const hg = halo.getContext && halo.getContext('2d');
    if (!hg) return null;
    const g = hg.createRadialGradient(half, half, r * 0.15, half, half, r * 1.18);
    g.addColorStop(0, col + '55');
    g.addColorStop(0.7, col + '24');
    g.addColorStop(1, col + '00');
    hg.fillStyle = g;
    hg.beginPath(); hg.arc(half, half, r * 1.18, 0, Math.PI * 2); hg.fill();

    const ring = document.createElement('canvas');
    ring.width = sz; ring.height = sz;
    const rg = ring.getContext('2d');
    rg.strokeStyle = col;
    rg.lineWidth = tier === 'boss' ? 2.8 : 2.2;
    rg.setLineDash([7, 5]);
    rg.beginPath(); rg.arc(half, half, r, 0, Math.PI * 2); rg.stroke();
    return (warnSpriteCache[tier] = { halo, ring });
  }
  function drawWarnings(ctx){
    if(!run||run.phase!=='combat'||!(run.pendingSpawns?.length))return;
    ctx.save();
    for(const w of run.pendingSpawns){
      const e=w.enemy,tier=e.boss?'boss':e.elite?'elite':'normal',r=e.boss?58:e.elite?34:24;
      const k=G.U.clamp(1-w.left/2,0,1),ease=k*k*(3-2*k);
      const col=e.boss?'#ff3b5c':e.elite?'#ffaa2c':'#ff5c93';
      const rim=e.boss?'#ffe27a':e.elite?'#fff2b2':'#ffd4e6';
      const urgent=w.left<0.38?0.5+0.5*Math.sin(w.left*38):0;
      const spr=getWarnSprites(tier,col);
      const drawR=r*(32/24);
      ctx.save();
      ctx.translate(e.x,e.y);
      ctx.scale(1,0.68);
      if(spr){
        ctx.imageSmoothingEnabled=true;
        ctx.drawImage(spr.halo,-drawR,-drawR,drawR*2,drawR*2);
        ctx.save();
        ctx.rotate(k*Math.PI*1.35);
        ctx.globalAlpha=0.55+0.35*k;
        ctx.drawImage(spr.ring,-drawR,-drawR,drawR*2,drawR*2);
        ctx.restore();
      }
      // Expanding inner charge disk + crisp rim
      const ir=r*(0.16+0.84*ease);
      ctx.globalAlpha=0.18+0.28*ease+0.16*urgent;
      ctx.fillStyle=col;
      ctx.beginPath();ctx.arc(0,0,ir,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=0.72+0.28*urgent;
      ctx.strokeStyle=rim;
      ctx.lineWidth=e.boss?2.6:1.6;
      ctx.beginPath();ctx.arc(0,0,ir,0,Math.PI*2);ctx.stroke();
      // 4 converging cardinal ticks (single batched path)
      const tickR=r*(1.22-0.36*ease),tickLen=e.boss?8:5;
      ctx.strokeStyle=rim;ctx.lineWidth=e.boss?2.4:1.5;ctx.globalAlpha=0.45+0.5*k;
      ctx.beginPath();
      for(let a=0;a<4;a++){
        const ang=a*Math.PI/2+Math.PI/4;
        const c0=Math.cos(ang),s0=Math.sin(ang);
        ctx.moveTo(c0*(tickR+tickLen),s0*(tickR+tickLen));
        ctx.lineTo(c0*tickR,s0*tickR);
      }
      ctx.stroke();
      // Subtle center core beacon
      ctx.globalAlpha=0.65+0.35*urgent;
      ctx.fillStyle=rim;
      ctx.beginPath();ctx.arc(0,0,e.boss?4.5:2.6,0,Math.PI*2);ctx.fill();
      ctx.restore();
      if(e.boss||e.elite){
        ctx.save();
        ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.font=e.boss?'700 13px system-ui,sans-serif':'700 11px system-ui,sans-serif';
        const txt=Math.max(0,w.left).toFixed(1)+'s';
        const tw=e.boss?42:34;
        ctx.fillStyle='#160a14cc';
        ctx.fillRect(e.x-tw/2,e.y-10,tw,18);
        ctx.strokeStyle=rim;ctx.lineWidth=1.2;ctx.strokeRect(e.x-tw/2,e.y-10,tw,18);
        ctx.fillStyle=rim;ctx.fillText(txt,e.x,e.y-1);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  function drawEnemyPointers(ctx,w,h){
    if(run?.phase!=='combat')return;
    const pressure=battlePressure(),allSpawned=run.spawned>=(run.wave?.count||0)&&!(run.pendingSpawns?.length);
    if(!pressure&&!allSpawned)return;
    const cam=G.Camera,cap=run.captain,markers=new Map(),segments=12,step=Math.PI*2/segments;
    const footX=w/2+(cap.x-cam.x+(cam._sx||0))*cam.scale,footY=h/2+(cap.y-cam.y+(cam._sy||0))*cam.scale;
    const radius=Math.max(28,Math.min(44,cap.r*cam.scale+22));
    for(const enemy of G.EnemyMgr.all()){
      if(enemy.dead||!enemy.expedition)continue;
      const sx=w/2+(enemy.x-cam.x+(cam._sx||0))*cam.scale;
      const sy=h/2+(enemy.y-(enemy.bodyH||0)*.5-cam.y+(cam._sy||0))*cam.scale;
      if(sx>=16&&sx<=w-16&&sy>=16&&sy<=h-16)continue;
      const angle=Math.atan2(enemy.y-cap.y,enemy.x-cap.x),sector=(Math.round(angle/step)+segments)%segments;
      const marker=markers.get(sector);if(marker)marker.count++;else markers.set(sector,{angle:sector*step,count:1});
    }
    if(!markers.size)return;
    ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 10px system-ui';
    ctx.beginPath();ctx.ellipse(footX,footY,Math.max(6,cap.r*cam.scale),Math.max(4,cap.r*cam.scale*.45),0,0,Math.PI*2);ctx.fillStyle='#10233599';ctx.fill();
    for(const {angle,count} of markers.values()){
      const x=footX+Math.cos(angle)*radius,y=footY+Math.sin(angle)*radius;
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.beginPath();ctx.moveTo(8,0);ctx.lineTo(-5,-5);ctx.lineTo(-3,0);ctx.lineTo(-5,5);ctx.closePath();ctx.fillStyle='#ffdb7b';ctx.strokeStyle='#14202b';ctx.lineWidth=3;ctx.stroke();ctx.fill();ctx.restore();
      if(count>1){const tx=footX+Math.cos(angle)*(radius+15),ty=footY+Math.sin(angle)*(radius+15);ctx.fillStyle='#0c1c2ce6';ctx.fillRect(tx-9,ty-7,18,14);ctx.fillStyle='#fff1bf';ctx.fillText(String(count),tx,ty);}
    }
    ctx.restore();
  }
  function killed(e){
    if(!run||run.phase!=='combat'||!e.expedition)return;
    run.kills++;
    if(e.boss){run.bossDead=true;G.Mega?.onBossDefeated?.(run.captain);}
    if(e.eternatus){run.etDead=true;if(run.darkTide)run.darkTide.eternatusHpRatio=0;triggerEternatusDefeat(e);}
  }
  function clearBattleOutro(){battleOutro=null;}
  function beginBattleOutro(cleared){
    if(!run||run.phase!=='combat')return;
    const snapshotDamage=run.kind==='rift'&&!cleared?{normal:0,elite:0,boss:0,raw:0,cap:0,applied:0}:R.squadDamage([...G.EnemyMgr.all(),...(run.pendingSpawns||[]).map(w=>w.enemy)],R.cycleOf(run.day),!!cleared);
    const remainingHpRatio=Math.max(0,run.captain.hp/run.captain.maxHp);
    run.pendingSpawns=[];
    run.phase='battle-outro';
    battleOutro={run,cleared:!!cleared,stage:'slowmo',elapsed:0,slowmoDur:OUTRO_SLOWMO_S,departDur:OUTRO_DEPART_S,departT:0,snapshotDamage,remainingHpRatio};
  }
  function tickOutro(realDt){
    if(!battleOutro)return null;
    if(run!==battleOutro.run||run?.phase!=='battle-outro'||run.captain?.dead||['over','ui'].includes(G.Game.state)){clearBattleOutro();return null;}
    const dt=Math.max(0,Math.min(0.1,Number(realDt)||0));
    if(eternatusVfx){eternatusVfx.t+=dt;if(eternatusVfx.t>=eternatusVfx.dur)eternatusVfx=null;}
    if(battleOutro.stage==='slowmo'){
      battleOutro.elapsed+=dt;
      if(battleOutro.elapsed>=battleOutro.slowmoDur-1e-9){
        battleOutro.stage='depart';battleOutro.departT=0;
        G.Projectiles?.clear?.();G.Combat?.clearFields?.();G.Hazards?.clear?.();
        G.Audio?.sfx?.('confirm');
        if(G.FX){
          for(const e of G.EnemyMgr?.all?.()||[]){if(!e.dead)G.FX.ring(e.x,e.y,Math.max(4,e.r*.4),Math.max(22,e.r*1.8),'#d8b4ff',0.65,2.5);}
          const allies=G.Squad?.actors?.()||[run.captain];
          for(const a of allies){if(a&&!a.dead)G.FX.ring(a.x,a.y,4,Math.max(28,(a.r||14)*2.5),'#7beeff',0.85,3);}
        }
      }
      return 'slowmo';
    }
    if(battleOutro.stage==='depart'){
      battleOutro.departT+=dt;
      if(battleOutro.departT>=battleOutro.departDur-1e-9){
        const {cleared,snapshotDamage,remainingHpRatio}=battleOutro;
        clearBattleOutro();
        finishBattle(cleared,snapshotDamage,remainingHpRatio);
        return 'done';
      }
      return 'depart';
    }
    return null;
  }
  function enemyDepartProgress(){return run?.phase==='battle-outro'&&battleOutro?.stage==='depart'?Math.max(0,Math.min(1,battleOutro.departT/battleOutro.departDur)):0;}
  function allyTeleportProgress(){return run?.phase==='battle-outro'&&battleOutro?.stage==='depart'?Math.max(0,Math.min(1,battleOutro.departT/battleOutro.departDur)):0;}
  function onCaptainDown(){
    if(!run||run.phase!=='combat')return false;
    finishBattle(false,null,0);
    return true;
  }
  function finishBattle(cleared,precomputedDamage=null,precomputedHpRatio=null){
    if(run.phase!=='combat'&&run.phase!=='battle-outro')return;
    clearBattleOutro();
    G.Mega?.finish?.(run.captain,true);
    run.captain?.clearPower?.();
    G.LeaderAbilities?.finishBattle();G.ExpeditionGrowth?.endBattle();
    const isTideBoss=run.kind==='dark-tide-boss',isTideFinal=run.kind==='dark-tide-final',isDual60=!!run.isDay60Dual;
    // Save Eternatus remaining HP ratio if Rest challenge failed
    if(isTideBoss&&!cleared&&run.darkTide){
      const liveEt=G.EnemyMgr.all().find(e=>e.eternatus&&!e.dead);
      if(liveEt&&liveEt.maxHp>0)run.darkTide.eternatusHpRatio=Math.max(0.01,Math.min(1,liveEt.hp/liveEt.maxHp));
      run._restEternatusFailed=true;
    }
    if(cleared&&(isTideBoss||isTideFinal||isDual60)&&run.darkTide){run.darkTide.defeated=true;run.darkTide.eternatusHpRatio=0;}
    // Failure on Day 60 Dual Boss or Day 61 共抗黑潮 = immediate Champion Road expedition defeat
    if(!cleared&&(isTideFinal||isDual60)){G.ExpeditionRecorder?.finish('defeat');run.phase='squad-defeat';run.pendingSpawns=[];G.EnemyMgr.clear();G.Projectiles.clear();G.Combat.clearFields();G.Hazards.clear();G.Game.expeditionDefeat();return;}
    // Speed-clear score bonus
    const remainRatio=cleared?Math.max(0,Math.min(1,(run.wave.duration-run.elapsed)/Math.max(1,run.wave.duration))):0;
    run.lastRemainRatio=remainRatio;
    if(cleared)G.Game.awardSpeedClear?.(remainRatio,['boss','dark-tide-boss','dark-tide-final'].includes(run.kind));
    const damage=isTideBoss&&!cleared?{normal:0,elite:0,boss:1,raw:3,cap:3,applied:G.ChampionRoad.ETERNATUS_REST_FAIL_HEARTS}:(precomputedDamage||(run.kind==='rift'&&!cleared?{normal:0,elite:0,boss:0,raw:0,cap:0,applied:0}:R.squadDamage([...G.EnemyMgr.all(),...(run.pendingSpawns||[]).map(w=>w.enemy)],R.cycleOf(run.day),!!cleared)));
    G.ExpeditionSupplies?.absorb(run,damage);damage.before=run.squadHp;run.squadHp=Math.max(0,Math.round((run.squadHp-damage.applied)*100)/100);damage.after=run.squadHp;run.squadDamage=damage;
    if(run.squadHp<=0&&G.DivineGrace?.trigger?.(run)){damage.after=run.squadHp;damage.divineGrace=true;}
    if(run.squadHp<=0){G.ExpeditionRecorder?.finish('defeat');run.phase='squad-defeat';run.pendingSpawns=[];G.EnemyMgr.clear();G.Projectiles.clear();G.Combat.clearFields();G.Hazards.clear();G.Game.expeditionDefeat();return;}
    if(run.captain?.dead){run.captain.dead=false;run.captain.hp=Math.max(1,run.captain.maxHp*0.5);}
    run.battleCleared=cleared;G.ExpeditionRecorder?.finish(cleared?'cleared':'failed');run.battlesCompleted++;run.companion=null;run.companionOffer=null;run.companionResolved=true;
    if(run.kind==='boss'&&(G.LeagueRank?.allows('types')??true)){const types=Object.keys(G.U.TYPE_NAME);run.bossEmblemChoices=[];while(run.bossEmblemChoices.length<G.EconomyConfig.bossEmblem.choices)run.bossEmblemChoices.push(types.splice(Math.floor(Math.random()*types.length),1)[0]);run.bossEmblemClaimed=false;}
    run.remainingHpRatio=precomputedHpRatio!=null?precomputedHpRatio:Math.max(0,run.captain.hp/run.captain.maxHp);
    const isArceusBoss=cleared&&run.kind==='boss'&&run.day>=60&&run.day%60===0;
    if(run.championRoad&&cleared){
      if(isTideFinal||isDual60){run.arceus=true;run.championRoadWon=true;if(run.darkTide)run.darkTide.finalBattleDone=true;}
      else if(isArceusBoss){
        if(run.darkTide?.defeated){run.championRoadWon=true;}
        else if(run.darkTide){run.darkTide.finalBattleAvailable=true;}
      }
    }
    if(cleared)G.Mega?.onBattleClear?.(run.captain,run.kind);
    G.SquadTraits?.finishBattle(cleared);if(isArceusBoss){run.arceus=true;if(run.day===G.EconomyConfig.cycleLengthDays*G.EconomyConfig.clearCycleThreshold)run.cashout=true;run.arceusDefeats=(run.arceusDefeats||0)+1;run.arceusSquadSlots=(run.arceusSquadSlots||0)+1;G.Squad.syncTrainer();run.loot.arceusSlot=(run.loot.arceusSlot||0)+1;}run.phase='battle-result';run.pendingSpawns=[];
    G.EnemyMgr.update(0,G.Squad.actors());
    if(G.ChampionRoad?.isInDarkTide?.(run)){
      let directXp=0;
      for(const pk of [...(G.Pickups.all?.()||[])]){if(pk.kind==='xp'||pk.kind==='xpBig'){G.Pickups.removeId(pk.id);const v=Number(pk.value);if(Number.isFinite(v)&&v>0)directXp+=v;}}
      if(directXp>0)G.Game.expeditionGainXp?.(directXp);
      bankGroundXp();
    }else{
      bankGroundXp();
    }
    G.TrainerTalents?.battleEnd(run);G.ExpeditionSupplies?.battleEnd(run,cleared);
    note=(cleared?L('¡Todos derrotados!','All foes defeated!','全歼奖励！'):run.kind==='rift'?L('Expulsado de la grieta (sin pérdida de PS ent.)','Expelled from rift (no Trainer HP lost)','未能清理裂隙（不损失训练家生命）'):L('Expedición fallida (−1 PS ent.)','Expedition failed (-1 Trainer HP)','出征失败（未能清理全部敌人，失去 1 点训练家生命）'))+(isArceusBoss?L(' ¡Arceus derrotado: +1 plaza de equipo!',' Arceus defeated: +1 squad slot!',' 击败阿尔宙斯：额外获得 +1 队伍位置！'):'');
    G.EnemyMgr.clear();G.Projectiles.clear();G.Combat.clearFields();G.Hazards.clear();G.FX?.clear?.();
    if(G.Sprites?.sheetCount>140)G.Sprites.trim([run.captain.spriteDex||run.captain.dex,...(G.Squad?.roster||[]).map(p=>p.spriteDex||p.dex)],90);
    const rewards=G.EconomyConfig.compatibility,itemCount=cleared&&run.kind==='elite'?rewards.eliteVictoryItems+(G.LeaderAbilities?.extraEliteItems()||0):cleared&&run.kind==='battle'?rewards.normalClearItems:0;
    let dropTotal=itemCount;
    if(cleared&&G.ChampionRoad?.isInDarkTide?.(run)){
      const ch=G.ChampionRoad.frenzyProfile(R.cycleOf(Math.min(run.day||1,60))).itemChance;
      if(Math.random()<ch)dropTotal++;
    }
    for(let i=0;i<dropTotal;i++)G.Pickups.drop('item',run.captain.x,run.captain.y,G.Items.roll());
    G.Research?.recordBattle(run,cleared);
    showBattleResult(cleared);
  }
  function clearBattleResult(){
    battleResult?.element.remove();battleResult=null;
  }
  function showBattleResult(cleared){
    clearBattleResult();G.Game.expeditionPause();G.Touch.reset();
    const banner=node('div','expedition-battle-result');banner.id='expedition-battle-result';banner.dataset.cleared=String(cleared);
    banner.setAttribute('role','status');banner.setAttribute('aria-live','polite');
    const strip=node('div','expedition-battle-result-strip');
    strip.append(node('small','',L('Día ','Day ','第')+run.day+(G.I18n.lang==='zh'?'天':'')+' · '+L('Combate terminado','Battle complete','战斗结束')),
      node('strong','expedition-battle-result-title',cleared?L('¡Todos los enemigos derrotados!','ALL ENEMIES DEFEATED','全灭敌人'):L('EXPEDICIÓN FALLIDA','EXPEDITION FAILED','出征失败')),
      node('span','',cleared?L('Preparando el botín','Preparing battle loot','准备结算战利品'):run.kind==='rift'?L('Grieta sin limpiar · sin pérdida de PS ent.','Rift not cleared · no Trainer HP lost','未能清理裂隙 · 不损失训练家生命'):L('No limpiaste a todos · −1 PS ent.','Failed to clear all foes · -1 Trainer HP','未能清理所有敌人 · 失去 1 点训练家生命')));
    banner.append(strip);document.body.append(banner);
    battleResult={run,element:banner,until:performance.now()+BATTLE_RESULT_MS};
  }
  // Presentation uses wall time, independently of simulation speed and hit stops.
  function tickPresentation(){
    if(!battleResult)return;
    if(run!==battleResult.run||run?.phase!=='battle-result'||run.captain.dead||['over','ui'].includes(G.Game.state)){clearBattleResult();return;}
    if(performance.now()<battleResult.until)return;
    clearBattleResult();run.phase='rewards';G.Game.expeditionResume();
  }
  function bankGroundXp(){
    if(!run||!['battle-result','rewards'].includes(run.phase))return 0;
    let stored=0;for(const p of [...(G.Pickups.all?.()||[])]){if(p.kind==='xp'||p.kind==='xpBig'){G.Pickups.removeId(p.id);const amount=Number(p.value);if(Number.isFinite(amount)&&amount>0)stored+=amount;}else if(p.kind==='pokeball'){G.Pickups.removeId(p.id);const cnt=Math.max(1,Math.floor(Number(p.value)||1));run.loot.pokeball=(run.loot.pokeball||0)+cnt;if(G.DB?.save?.pokeballs){G.DB.save.pokeballs.pokeball=Math.min(9999,(G.DB.save.pokeballs.pokeball||0)+cnt);G.DB.commit(true);}}}
    const added=G.ExpeditionSupplies?G.ExpeditionSupplies.deposit(run,stored):stored;if(!G.ExpeditionSupplies)run.xpJar=(run.xpJar||0)+stored;run.xpJarStored=(run.xpJarStored||0)+added;return added;
  }
  function takeStoredXp(amount){
    if(run?.phase!=='combat'||!Number.isFinite(amount)||amount<=0)return 0;
    const bonus=Math.min(run.xpJar||0,amount*(G.ExpeditionSupplies?.extraction(run)||1));run.xpJar=Math.max(0,(run.xpJar||0)-bonus);run.xpJarSpent=(run.xpJarSpent||0)+bonus;return bonus;
  }
  function xpJarPanel(){
    const panel=node('p','journey-xp-jar');panel.dataset.xpJar=run.xpJar||0;
    const cap=G.ExpeditionSupplies?.jarMax?.(run)||5000,ratio=G.ExpeditionSupplies?.extraction?.(run)||1;panel.append(node('b','',L('Reserva de experiencia','Experience jar','经验罐')+' · '+Math.round(run.xpJar||0).toLocaleString()+' / '+cap),node('small','',L('Retirada por XP: ','Withdrawal per XP: ','拾取经验额外提取 ×')+Number(ratio.toFixed(2))));const track=node('span','expedition-xp-track'),fill=node('span');fill.style.width=Math.min(1,(run.xpJar||0)/cap)*100+'%';track.append(fill);panel.append(track);return panel;
  }
  function queueChestItem(id){
    if(!run||!['combat','rewards'].includes(run.phase))return null;
    run.pendingChestItems=run.pendingChestItems||[];
    if(G.Items.BY[id]?.unlock&&!G.CardPacks?.enabled?.(G.DB.save,id))id='leftovers';
    const unavailable=cid=>{
      const def=G.Items.BY[cid];
      if(!def)return true;
      const isUnique=def.infinite===false||!!def.unique||!!def.uniquePool;
      if(!isUnique)return false;
      return (G.Items.count(run.captain,cid)>0)||run.pendingChestItems.includes(cid);
    };
    if(unavailable(id)){
      for(let tries=0;tries<24;tries++){
        const alt=G.Items.roll?.(run.captain);
        if(alt&&!unavailable(alt)){id=alt;break;}
      }
      if(unavailable(id))id='leftovers';
    }
    run.pendingChestItems.push(id);
    if(run.phase==='combat'&&run.captain&&G.FX?.dmgText){
      G.FX.dmgText(run.captain.x,run.captain.y-(run.captain.bodyH||24)-10,L('¡Cofre!','Chest!','获得宝箱道具！'),'#ffd966',true);
    }
    return id;
  }
  function resolveChestItem(id,accept=true){
    if(!run||!id||!G.Items.BY[id])return false;
    if(!accept)return false;
    if(!G.Items.gain(run.captain,id))return false;
    G.Progress?.event?.('item',{id});
    run.loot['item:'+id]=(run.loot['item:'+id]||0)+1;
    run.unboxedItems=run.unboxedItems||[];
    run.unboxedItems.push(id);
    return true;
  }
  function recordPickup(p){
    if(!run||!['combat','rewards'].includes(run.phase))return;
    if(!G.EconomyConfig.combatGoldDrops&&['coin','treasure'].includes(p.kind))return;
    G.LeaderAbilities?.pickup();if(p.kind==='coin'||p.kind==='treasure')run.inWaveCoinDrops+=Math.max(0,Number(p.value)||0);
    const k=p.kind;
    if(k==='item')return; // Expedition item pickups are decided via pre-settlement chest unboxing.
    const key=k;
    if(['xp','xpBig','coin','treasure'].includes(k))run.loot[key]=(run.loot[key]||0)+Number(p.value||0);
    else if(['ticket','ticket10','bossChest','pokeball'].includes(k))run.loot[key]=(run.loot[key]||0)+1;
  }
  function showLoot(levels=0){
    if(run?.phase!=='rewards')return;
    G.Economy.settleDay(run,{eventType:run.kind,victory:!run.captain.dead||run.squadHp>0,cleared:run.battleCleared,remainingHpRatio:run.remainingHpRatio,inWaveCoinDrops:run.inWaveCoinDrops,lockedGoldAtBattleStart:run.lockedGoldAtBattleStart});
    G.Squad.syncTrainer();run.freeShopPending=run.settlement.grantFreePostBossShop;run.levels=levels;run.phase='loot';G.Game.expeditionPause();
    const afterTalents=()=>{
      if(run?.pendingChestItems?.length&&G.ExpeditionLootUI?.openChestModal){
        G.ExpeditionLootUI.openChestModal(run,()=>{
          if(run)run.pendingChestItems=[];
          renderLoot();
        });
      }else renderLoot();
    };
    const afterDivine=()=>{
      if(run.pendingTalentPicks?.length)G.TrainerTalentsUI.showPickModal(afterTalents);else afterTalents();
    };
    if(run.divineGracePending&&G.DivineGrace?.openModal)G.DivineGrace.openModal(run,afterDivine);else afterDivine();
  }
  function claimCompanion(){return false;}
  function renderLoot(){
    const box=$('journey-content'),first=!box.classList.contains('battle-loot-box'),scroll=first?0:box.scrollTop;box.replaceChildren();box.classList.remove('training-room','event-room','route-room','shop-room','shop-redesign','is-locked');box.classList.add('battle-loot-box');
    G.ExpeditionLootUI.render(box,run,{
      onEmblem:type=>{if(run.bossEmblemClaimed||run.phase!=='loot'||!run.bossEmblemChoices.includes(type))return;run.bossEmblemClaimed=true;run.emblems[type]=(run.emblems[type]||0)+G.EconomyConfig.bossEmblem.countBonus;G.Squad.refresh();renderLoot();},
      onSquad:()=>G.Game.toggleSquad(),
      onNext:()=>{if(run.phase!=='loot'||run.bossEmblemChoices&&!run.bossEmblemClaimed)return;G.ExpeditionLootUI?.stopConfetti?.();if(run.companionOffer)run.unitPool.putBack(run.companionOffer);run.companionOffer=null;run.companion=null;run.companionResolved=true;run.phase='upgrades';G.UI.hideAll();G.Game.expeditionResume();}
    });const divineBanner=G.DivineGrace?.pendingBanner?.(run,renderLoot);if(divineBanner)box.prepend(divineBanner);G.UI.show('scr-journey');box.scrollTop=scroll;G.ExpeditionSave?.mark();
  }
  function recordPokemonXp(p,amount){if(run&&run.captain===p&&['combat','rewards'].includes(run.phase)&&Number.isFinite(amount)&&amount>0)run.pokemonXpGained=(run.pokemonXpGained||0)+amount;}
  function depart(){if(run?.phase!=='upgrades')return;finishStage(note);}
  function finishStage(message=''){
    if(!run)return;run.fateSubKind=null;run.trainingModes=null;if(run.traitNeedsUpgrades){run.traitNeedsUpgrades=false;note=message||note;run.phase='upgrades';G.UI.hideAll();G.Game.expeditionResume();return;}if(!run.settledDays.has(run.day)){G.Economy.settleDay(run,{eventType:run.eventKind});G.Squad.syncTrainer();}R.settleMonsterDayXp(run,{eventKind:run.eventKind,cleared:!!run.battleCleared,day:run.day});G.ExpeditionSupplies?.eventEnd(run);if(run.traitNeedsUpgrades){finishStage(message);return;}G.SquadTraits?.dayEnd();G.Game.scoreEvent();G.TypeBonds?.beginStage();G.Squad.recover();note=message;if(run.settlement?.investmentReturn)note+=' '+L('Retorno de inversión +','Investment repayment +','投资回收 +')+G.Economy.formatGold(run.settlement.investmentReturn)+' G';
    const hatched=G.PokemonTraining?.hatch(run)||0;if(hatched&&(G.LeagueRank?.allows('pokemon-training')??true))note+=' '+L('Huevos eclosionados: ','Hatched companions: ','孵化伙伴：')+hatched;
    if(run.darkTide?.enabled&&!run.darkTide.finalBattleAvailable){
      const wasCombat=['battle','elite','rift','boss','dark-tide-boss','dark-tide-final'].includes(run.eventKind||run.kind);
      G.ChampionRoad.advanceAfterDay(run,{isCombat:wasCombat,cleared:!!run.battleCleared,remainRatio:run.lastRemainRatio||0,restEternatusFailed:!!run._restEternatusFailed,justFoughtEternatus:!!run._justFoughtEternatus,day:run.day,cycle:R.cycleOf(run.day)});
      run._restEternatusFailed=false;run._justFoughtEternatus=false;
    }
    if(run.championRoad&&run.championRoadWon){G.Game.expeditionEnd();return;}
    if(run.championRoad&&run.darkTide?.finalBattleAvailable&&!run.darkTide.finalBattleDone){showRoute();G.ExpeditionSave?.auto();return;}
    if(run.day%G.EconomyConfig.cycleLengthDays===0&&run.day>0){run.cycle++;R.settleMonsterCycleEndXp(run,run.stars);run.cycleType=R.rollCycleType(run.pool,run.cycleType);initCycleMap(run,true);G.Economy.addXp(run,0);G.Squad.syncTrainer();run.map=R.matrix(run.cycle,Math.random,run.leagueTier,run.permanentPerks?.events);run.row=0;run.history=[{day:run.day,col:run.col}];const cName=T(G.U.TYPE_NAME?.[run.cycleType]||run.cycleType);note+=' '+L('Un nuevo ciclo (tipo '+cName+'): los rivales se han fortalecido.','A new cycle ('+cName+' type): foes have grown much stronger.','新的周期开始了（本周期属性：'+cName+'），对手变得更强了。');}
    if(run.day===G.EconomyConfig.cycleLengthDays*G.EconomyConfig.clearCycleThreshold&&run.cashout){G.Game.expeditionVictory();return;}
    if(run.freeShopPending){run.freeShopPending=false;openShop(true);}else showRoute();G.ExpeditionSave?.auto();
  }
  function continueAfterVictory(){if(!run)return;run.cashout=false;G.Server?.heartbeat?.().catch(()=>{});if(run.freeShopPending){run.freeShopPending=false;openShop(true);}else showRoute();}
  function reset(){clearGenRollTimers();eternatusVfx=null;if(G.World?.arena?.shape==='rect')G.World.setArena(null);G.TrainerTalentsUI?.reset();G.ExpeditionLootUI?.reset?.();G.SquadUI?.closeCandidateDetail?.(false);closePoolModal(false);clearBattleOutro();clearBattleResult();clearEventSelect();G.ExpeditionRecorder?.reset();G.ExpeditionDamage?.reset?.();run=null;G.Squad.reset();G.ExpeditionSave?.reset();$('journey-content')?.replaceChildren();$('squad-list')?.replaceChildren();const el=$('journey-status');if(el)el.hidden=true;const xp=$('expedition-progress-hud');if(xp)xp.hidden=true;}
  function hud(){
    const inCombatPlaying=run?.phase==='combat'&&G.Game.state==='playing';
    const xp=$('expedition-progress-hud');if(xp){
      const wantHide=!inCombatPlaying;
      if(xp.hidden!==wantHide)xp.hidden=wantHide;
      if(!wantHide){
        const collapsed=isHudCollapsed();
        if(xp.classList.contains('collapsed')!==collapsed)xp.classList.toggle('collapsed',collapsed);
        const p=run.captain,key=[collapsed?1:0,run.trainerLevel,run.trainerXp,p.level,p.xp,p.xpNext,run.cycle,run.cycleType||'',run.squadHp,run.squadShield,run.trainerTalents?.length,run.talentGifts?.length].join(':');
        if(xp.dataset.state!==key){xp.dataset.state=key;xp.replaceChildren(progressPanel());}
      }
    }
    const el=$('journey-status');if(!el)return;
    const wantStatusHide=!inCombatPlaying;
    if(el.hidden!==wantStatusHide)el.hidden=wantStatusHide;
    if(wantStatusHide||performance.now()-lastHud<150)return;lastHud=performance.now();
    const pressure=battlePressure(),seconds=Math.max(0,Math.ceil(run.wave.duration-run.elapsed));
    let objective=seconds+'s';
    if(pressure==='chase')objective+=L(' · Enemigos señalados',' · Enemies marked',' · 已标记屏外敌人');
    else if(pressure==='enraged')objective+=L(' · Furia ',' · Enrage ',' · 激怒 ')+(1+Math.floor(Math.max(0,run.elapsed-run.wave.enrageAt)/G.EconomyConfig.battleTiming.enrageStepSeconds));
    else if(run.kind!=='battle'&&run.wave.enrageAt<9000)objective+=L(' · Furia en ',' · Enrage in ',' · 距激怒 ')+Math.max(0,Math.ceil(run.wave.enrageAt-run.elapsed))+'s';
    el.dataset.pressure=pressure||'';
    el.dataset.timerWarn=seconds<=10?'10':seconds<=20?'20':'';
    const top=node('div','journey-status-timer'),meta=node('div','journey-status-meta');
    top.append(node('strong','',L('Restante ','Left ','本局剩余 ')+objective));
    const diff=(G.Difficulty?.current||1)+'★ · '+(G.Game.speed||1)+'×';
    const cycleTxt=run.cycleType&&G.U?.TYPE_NAME?.[run.cycleType]?' · '+L('Tipo ','Type ','周期属性 ')+T(G.U.TYPE_NAME[run.cycleType]):'';
    meta.textContent=L('Día','Day','第')+' '+run.day+(G.I18n.lang==='zh'?' 天':'')+' · '+L('Ciclo','Cycle','周期')+' '+R.cycleOf(run.day)+cycleTxt+' · '+G.Economy.formatGold(run.gold)+' '+L('oro','gold','金币')+' · '+(G.Squad.deployed().filter(p=>!p.dead).length+1)+'/'+G.Squad.capacity+' · '+diff+((run.xpJar||0)>0?' · '+L('Reserva XP ','XP jar ','经验罐 ')+Math.round(run.xpJar):'');
    el.replaceChildren(top,meta);
  }
  function restoreData(saved,goods){run=saved;run.stars=G.Difficulty?.level?.(run.stars||G.Game?.challenge?.stars||1)||1;G.Difficulty?.restore?.(run.stars);R.ensureMonsterState(run,run.stars);G.LeaderAbilities?.restore?.();G.ExpeditionSupplies?.restore(run);run.leagueTier??=G.LeagueRank?.view(G.DB.save).tier||1;if(run.luck==null)G.RunLuck?.initRun?.(run,G.DB?.save);if(!run.cycleType)run.cycleType=R.rollCycleType(run.pool);if(!run.cycleMap||run.cycleMap.cycle!==run.cycle)initCycleMap(run,!run.cycleMap);applyCycleMap(run,false);run.fateWeights=R.initFateWeights(run.fateWeights);G.LeagueRank?.filterMap(run);if(!(G.LeagueRank?.allows('types',run)??true))run.bossEmblemChoices=null;if(!(G.LeagueRank?.allows(run.phase,run)??true)){run.phase='rest';run.eventKind='rest';}offer=goods||[];draft=null;note='';clearBattleOutro();clearBattleResult();}
  function restoreView(){G.Game.expeditionPause();if(run.phase==='gen-roll')showGenRoll(true);else if(run.phase==='training')G.ExpeditionTraining.open(run,()=>finishStage(),true);else if(run.phase==='pokemon-training')G.PokemonTraining.open(run,()=>{if(run.labChoice==='train'){run.phase='upgrades';G.UI.hideAll();G.Game.expeditionResume();}else finishStage();});else if(run.phase==='rest')openRest();else refreshScreen();if(run.pendingTalentPicks?.length)G.TrainerTalentsUI.showPickModal(()=>restoreView());}
  return {restoreData,restoreView,skillLabel:kind=>G.SquadBonds.label(kind),tags,talentText,progressPanel,refreshScreen,restChoice,recordPokemonXp,recordPickup,queueChestItem,resolveChestItem,bankGroundXp,takeStoredXp,showLoot,claimCompanion,onCaptainDown,setup,begin,reset,choose,pickEvent,EVENT_SELECT_MS,OUTRO_SLOWMO_S,OUTRO_DEPART_S,OUTRO_SPEED,openPoolModal,closePoolModal,poolModalOpen,filterRunPool,buy,refreshShop,toggleShopLock,upgrade,tick,tickOutro,tickPresentation,enemyDepartProgress,allyTeleportProgress,killed,depart,continueAfterVictory,hud,summary,showRoute,
    drawWarnings,drawEnemyPointers,drawDarkTideFog,drawSacredPillars,drawEternatusDefeat,isArceusAlive,requeueEnemy,get active(){return !!run;},get inCombat(){return run?.phase==='combat';},get inOutro(){return run?.phase==='battle-outro'&&!!battleOutro;},get outroStage(){return run?.phase==='battle-outro'&&battleOutro?battleOutro.stage:null;},get phase(){return run?.phase;},get run(){return run;},get offers(){return offer;}};
})();
