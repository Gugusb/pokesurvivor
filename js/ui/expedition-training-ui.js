/* Unified Pokémon Shop shell for Fate / expedition skill training rooms. */
G.ExpeditionTrainingUI=(()=>{
  const L=(es,en,zh)=>G.I18n.lang==='zh'?zh:G.I18n.lang==='en'?en:es,T=s=>G.T(s);
  const U=()=>G.ExpeditionEventUI;
  const node=(tag,cls,text)=>U().node(tag,cls,text);
  const button=(text,fn,cls='btn')=>U().button(text,fn,cls);
  const icon=(id,n=24)=>U().icon(id,n);
  const icons={up:'star',learn:'book',replace:'cards',breakthrough:'megaStone',specialize:'gem',link:'bond',overclock:'clock'};

  function subtitle(kind){
    return ({
      up:L('Hasta nivel 3 / 5','Straight to level 3 / 5','一次升至 3 级／5 级'),
      learn:L('Un nuevo movimiento','A new captain move','学习一个全新招式'),
      replace:L('Tres opciones aleatorias','Three fixed random options','随机三选一，可保留原招式'),
      breakthrough:L('Consume un compañero ★★★','Consume a matching ★★★ ally','消耗匹配属性的三星队员'),
      specialize:L('Desde 5G por movimiento','From 5G per move','单招式 5G 起，每次 ×1.5'),
      link:L('Comparte una ranura','Combine moves in one slot','合并技能槽并同时释放'),
      overclock:L('Disponible desde ciclo 4','Unlocks in cycle four','第 4 轮解锁额外伤害强化')
    })[kind];
  }

  function roomTitle(run){
    const sub=run?.fateSubKind;
    if(sub==='fate-captain-skill')return L('Entrenamiento del capitán','Captain skill training','队长技能修炼');
    if(sub==='fate-member-replace')return L('Cambio de movimiento','Companion skill swap','队员技能更换');
    if(sub==='fate-specialize')return L('Especialización de movimiento','Skill specialization','技能专精');
    if(sub==='fate-link')return L('Vínculo de movimientos','Skill linking','技能联结');
    return L('Dojo de movimientos','Skill training','技能修炼');
  }

  function open(run,done){
    const C=G.ExpeditionTraining,cache=new Map();
    const allowedKinds=Object.keys(C.names()).filter(k=>C.permitted(k,run));
    const isModalKind=k=>k==='specialize'||k==='replace';
    let kind=allowedKinds[0]||'up',owner=['up','learn','link','overclock'].includes(kind)?run.captain:null,move=null,selected=null,material=null,modalOpen=false;
    let modalKeyHandler=null;
    const options=()=>{if(!cache.has(kind))cache.set(kind,C.choices(kind,run));return cache.get(kind);};

    function removeModal(){
      const old=document.getElementById('training-choice-modal');
      if(old)old.remove();
      if(modalKeyHandler){
        document.removeEventListener('keydown',modalKeyHandler);
        modalKeyHandler=null;
      }
    }
    const finish=()=>{removeModal();run.trainingModes=null;done();};
    const change=k=>{removeModal();kind=k;owner=['up','learn','link','overclock'].includes(k)?run.captain:null;move=null;selected=null;material=null;modalOpen=false;render();};

    function moveTags(m){
      const row=node('div','training-move-tags');
      if(m.type&&G.U.TYPE_NAME[m.type]){const t=node('span','training-tag-type',T(G.U.TYPE_NAME[m.type]));if(G.U.TYPE_COLOR?.[m.type])t.style.setProperty('--tag-color',G.U.TYPE_COLOR[m.type]);row.append(t);}
      if(G.Moves?.kindLabel)row.append(node('span','training-tag-kind',G.Moves.kindLabel(m)));
      if(G.SquadBonds?.label&&G.SquadBonds.group(m.kind)!==m.kind)row.append(node('span','training-tag-bond',G.SquadBonds.label(m.kind)));
      if(G.Moves?.classLabel)row.append(node('span','training-tag-class',G.Moves.classLabel(m)));
      return row;
    }

    function ownerCard(p,list){
      const n=list.filter(c=>c.owner===p).length;
      const b=button('',()=>{owner=p;move=null;selected=null;material=null;render();},'training-owner');
      b.dataset.trainingOwner=p.isSquadMember?p.squadId:'captain';
      b.setAttribute('aria-pressed',String(owner===p));
      b.style.setProperty('--quality',G.ExpeditionQuality.color(p));
      const art=G.UI.spriteCanvas(p.spriteDex||p.dex,46,44,{scale:2,hero:true,shiny:!!p.shiny});
      const text=node('div');
      text.append(node('b','',T(p.mon.name)),node('small','',(p.isSquadMember?'★'.repeat(p.rank):L('Capitán','Captain','队长'))+' · '+n+' '+L('opciones','options','项')));
      b.append(art,text);b.disabled=!n;
      return b;
    }

    function pickerCard(p,list){
      const pChoices=list.filter(c=>c.owner===p);
      const eligibleMoves=[...new Set(pChoices.map(c=>c.move).filter(Boolean))];
      const enabled=pChoices.length>0&&!run.trainingUsed;
      const b=button('',()=>{
        if(!enabled)return;
        owner=p;
        move=eligibleMoves[0]||null;
        selected=null;
        material=null;
        modalOpen=true;
        renderModal();
      },'training-owner training-picker-card');
      b.dataset.trainingOwner=p.isSquadMember?p.squadId:'captain';
      b.setAttribute('aria-pressed',String(modalOpen&&owner===p));
      b.style.setProperty('--quality',G.ExpeditionQuality.color(p));
      b.disabled=!enabled;

      const roleLine=node('div','training-picker-top');
      roleLine.append(
        node('span','training-picker-role',p.isSquadMember?('★'.repeat(p.rank)+' · '+G.ExpeditionQuality.label(p)):L('Capitán','Captain','队长')),
        node('span','training-picker-count',enabled?L('3 opciones','3 options','3 选 1'):L('No disponible','Unavailable','暂不可选'))
      );

      const artWrap=node('div','training-picker-art');
      artWrap.append(G.UI.spriteCanvas(p.spriteDex||p.dex,60,58,{scale:2,hero:true,shiny:!!p.shiny}));

      const title=node('b','training-picker-name',T(p.mon.name));
      const moveBox=node('div','training-picker-moves');

      if(kind==='replace'){
        const cur=p.moves[0];
        if(cur){
          const pill=node('div','training-picker-move-pill');
          pill.append(icon('move:'+cur.id,18),node('span','',T(cur.name)+' · Lv.'+cur.lvl));
          moveBox.append(pill);
          if(cur.def)moveBox.append(moveTags(cur.def));
        }
      }else{
        const displayMoves=eligibleMoves.length?eligibleMoves:p.moves;
        for(const m of displayMoves){
          const specs=G.Specialization.ids(m).length;
          const cost=C.specializationCost(m);
          const pill=node('div','training-picker-move-pill'+(specs>=5?' is-max':''));
          pill.append(
            icon('move:'+m.id,16),
            node('span','',T(m.name)),
            node('small','',specs>=5?L('Máx.','Max','已满'):`${specs}/5 · ${cost}G`)
          );
          moveBox.append(pill);
        }
      }

      const cta=node('div','training-picker-cta',enabled
        ?(kind==='replace'?L('Elegir para cambiar ›','Choose to swap ›','点击选择更换 ›'):L('Elegir para especializar ›','Choose to specialize ›','点击选择专精 ›'))
        :L('Sin opciones disponibles','No options available','暂无可用选项'));

      b.append(roleLine,artWrap,title,moveBox,cta);
      return b;
    }

    function renderModal(){
      removeModal();
      if(!modalOpen||!owner||!isModalKind(kind))return;

      const list=options();
      let entries=list.filter(c=>c.owner===owner);
      const moves=[...new Set(entries.map(c=>c.move).filter(Boolean))];
      if(kind==='specialize'&&moves.length){
        if(!move||!moves.includes(move))move=moves[0];
        entries=entries.filter(c=>c.move===move);
      }

      const overlay=node('div','training-choice-modal');
      overlay.id='training-choice-modal';
      overlay.setAttribute('role','dialog');
      overlay.setAttribute('aria-modal','true');

      const dialog=node('div','training-choice-dialog');
      dialog.style.setProperty('--quality',G.ExpeditionQuality.color(owner));

      const closePopup=()=>{
        modalOpen=false;
        selected=null;
        material=null;
        removeModal();
        render();
      };

      // Modal Header
      const head=node('div','training-modal-head');
      const who=node('div','training-modal-who');
      who.append(G.UI.spriteCanvas(owner.spriteDex||owner.dex,48,46,{scale:2,hero:true,shiny:!!owner.shiny}));
      const whoMeta=node('div','training-modal-meta');
      whoMeta.append(
        node('small','',kind==='replace'
          ?L('Paso 2 / 2 · Elige un nuevo movimiento','Step 2 / 2 · Pick a replacement move','第 2 步 · 从以下 3 个技能中任选其一')
          :L('Paso 2 / 2 · Elige una especialización','Step 2 / 2 · Pick a specialization','第 2 步 · 从以下 3 个专精中任选其一')),
        node('h3','',T(owner.mon.name)+' · '+(owner.isSquadMember?'★'.repeat(owner.rank):L('Capitán','Captain','队长')))
      );
      if(kind==='replace'&&owner.moves[0]){
        const cur=owner.moves[0];
        whoMeta.append(node('span','training-modal-cur',L('Movimiento actual: ','Current move: ','当前技能：')+T(cur.name)+' · Lv.'+cur.lvl));
      }
      who.append(whoMeta);

      const closeBtn=button('×',closePopup,'training-modal-close');
      closeBtn.setAttribute('aria-label',L('Cerrar','Close','关闭'));
      head.append(who,closeBtn);
      dialog.append(head);

      // Move selector tabs inside modal if Captain has >1 eligible move for specialize
      if(kind==='specialize'&&moves.length>1){
        const tabs=node('div','training-move-tabs training-modal-move-tabs');
        for(const m of moves){
          const specs=G.Specialization.ids(m).length;
          const b=button(`${T(m.name)} · Lv.${m.lvl} (${specs}/5 · ${C.specializationCost(m)}G)`,()=>{move=m;selected=null;material=null;renderModal();},'training-move-tab');
          b.dataset.trainingMove=m.id;
          b.setAttribute('aria-pressed',String(move===m));
          tabs.append(b);
        }
        dialog.append(tabs);
      }else if(kind==='specialize'&&move){
        const curLine=node('div','training-modal-rule');
        curLine.append(
          icon('move:'+move.id,18),
          node('span','',`${T(move.name)} · Lv.${move.lvl} · ${L('Especializaciones','Specializations','当前专精')} ${G.Specialization.ids(move).length}/5 · ${L('Oro disponible','Your Gold','当前金币')} ${run.gold} G`)
        );
        dialog.append(curLine);
      }else if(kind==='replace'){
        const curLine=node('div','training-modal-rule');
        curLine.append(icon('cards',18),node('span','',L('Se conserva el nivel del movimiento; se pierden definitivo y especializaciones.','Keeps move level; clears ultimate and specializations.','更换后保留原技能等级，清除突破和专精。')));
        dialog.append(curLine);
      }

      // 3-Choice Cards Grid
      const grid=node('div','training-options training-modal-cards');
      grid.dataset.count=entries.length;
      const ownInnate=G.FIXED_SKILLS?.[owner.dex];

      entries.forEach((c,idx)=>{
        const m=c.moveId?G.Moves.BY_ID[c.moveId]:c.move;
        const b=button('',()=>{selected=c;material=null;renderModal();},'training-option training-modal-card');
        b.style.setProperty('--deal-idx',String(idx));
        b.dataset.trainingChoice=kind;
        if(c.moveId)b.dataset.newMove=c.moveId;
        if(c.specId)b.dataset.specialization=c.specId;
        b.setAttribute('aria-pressed',String(selected===c));

        const top=node('div','training-option-top');
        const isTmMove=!c.specId&&m?.innate&&m.id!==ownInnate;
        const badgeText=c.specId
          ?`${G.Specialization.ids(c.move).length}/5`
          :isTmMove
            ?L('MT · Innata','TM · Innate','学习机 · 生得')
            :(m.kind==='buff'?L('Apoyo','Support','辅助'):T(G.U.TYPE_NAME[m.type]));
        const badge=node('small',isTmMove?'is-tm-badge':'',badgeText);
        top.append(icon(c.specId?'gem':'move:'+m.id,30),badge);
        b.append(top,node('b','training-option-name',c.title));

        if(!c.specId&&m){
          b.append(moveTags(m));
          const stats=[];
          if(m.dmg)stats.push((L('Daño ','DMG ','威力 '))+(m.count&&m.count>1?`${G.Moves.displayNumber(m.dmg)}×${m.count}`:G.Moves.displayNumber(m.dmg)));
          if(m.cd)stats.push((L('Recarga ','CD ','冷却 '))+G.Moves.cooldownText(m.cd));
          if(stats.length)b.append(node('div','training-modal-stats',stats.join(' · ')));
        }

        b.append(node('p','',c.desc));
        if(kind==='specialize'){
          const cost=C.price(kind,run,c);
          const priceEl=node('strong','training-option-price'+(run.gold<cost?' is-short':''),cost+' G');
          b.append(priceEl);
        }
        grid.append(b);
      });

      if(!entries.length){
        grid.append(node('p','training-empty',L('No hay opciones válidas disponibles.','No valid options available.','暂无可选项目。')));
      }
      dialog.append(grid);

      // Smeargle Sketch immediate specialization inside the modal when replacing
      if(selected&&kind==='replace'&&C.sketch(run)){
        const box=node('section','training-materials training-modal-sketch');
        box.append(node('h4','',L('Especialización inmediata (Esquema)','Immediate specialization (Sketch)','写生特权：立即选择一项专精')));
        selected.sketchSpecs=C.replacementSpecs(run,owner,selected.moveId);
        const sGrid=node('div','training-options training-modal-cards');
        for(const id of selected.sketchSpecs){
          const d=G.Specialization.BY[id],b=button('',()=>{material=id;renderModal();},'training-option');
          b.dataset.sketchSpec=id;b.setAttribute('aria-pressed',String(material===id));
          b.append(node('b','',T(d.name)),node('p','',T(d.desc)));
          sGrid.append(b);
        }
        box.append(sGrid);dialog.append(box);
      }

      // Modal Footer
      const foot=node('div','training-modal-foot');
      const summary=node('div','event-dock-summary');
      if(selected){
        const cost=C.price(kind,run,selected);
        summary.append(
          node('b','',selected.title),
          node('span','',cost?L('Coste ','Cost ','消耗 ')+cost+' G':L('Gratis','Free','免费'))
        );
      }else{
        summary.append(node('span','',L('Selecciona una de las 3 opciones.','Select one of the 3 options above.','请先点选上方 3 个选项之一。')));
      }

      const actions=node('div','training-modal-actions');
      const backBtn=button(
        kind==='replace'?L('Conservar / Volver','Keep / Back','保留原技能 · 重选'):L('Elegir otro Pokémon','Choose another','返回重选宝可梦'),
        closePopup,
        'btn ghost'
      );
      const confirmBtn=button(
        kind==='replace'?L('Confirmar cambio','Confirm swap','确认更换'):L('Confirmar especialización','Confirm specialization','确认专精'),
        ()=>{if(C.purchase(kind,selected,run,material)){G.Audio.sfx('confirm');finish();}},
        'btn gold'
      );
      confirmBtn.id='training-confirm';
      confirmBtn.disabled=!selected||run.gold<C.price(kind,run,selected)||(kind==='replace'&&C.sketch(run)&&!material)||run.trainingUsed;
      actions.append(backBtn,confirmBtn);
      foot.append(summary,actions);
      dialog.append(foot);

      overlay.append(dialog);
      overlay.addEventListener('click',ev=>{if(ev.target===overlay)closePopup();});
      modalKeyHandler=ev=>{if(ev.key==='Escape'){ev.preventDefault();closePopup();}};
      document.addEventListener('keydown',modalKeyHandler);
      document.body.appendChild(overlay);
    }

    function render(){
      const sh=U().shell(run,{
        title:roomTitle(run),
        isFate:!!run.fateSubKind,
        extraClasses:['training-event-room']
      });
      const stage=sh.stage;
      stage.classList.add('event-training-stage');

      // Show mode switch tabs only when multiple projects are available (e.g. Captain Skill Training: up + learn)
      if(allowedKinds.length>1){
        const tabs=node('div','event-mode-tabs');
        for(const key of allowedKinds){
          const allowed=C.unlocked(key,run);
          const b=button('',()=>change(key),'event-mode-tab'+(key===kind?' on':''));
          b.dataset.training=key;b.setAttribute('aria-pressed',String(key===kind));
          b.disabled=!allowed||run.trainingUsed;
          b.append(icon(icons[key],18),node('span','',C.names()[key]));
          tabs.append(b);
        }
        stage.append(tabs);
      }

      const list=options();
      const owners=['replace'].includes(kind)?G.Squad.roster:['specialize','breakthrough'].includes(kind)?C.owned(run):[run.captain];

      // Two-step flow for Skill Specialization & Skill Replacement:
      // Step 1: pick the target Pokémon; Step 2: pop-up modal with 3 options.
      if(isModalKind(kind)){
        const lead=node('div','training-picker-lead');
        lead.append(
          icon(icons[kind],20),
          node('div','',kind==='replace'
            ?L('Paso 1: elige el compañero cuyo movimiento quieres cambiar para abrir 3 opciones.','Step 1: choose the companion whose move you want to replace to open 3 options.','第 1 步：先选择要更换技能的队员，点击后将弹出 3 个可选招式。')
            :L('Paso 1: elige el Pokémon que quieres especializar para abrir 3 opciones.','Step 1: choose the Pokémon to specialize to open 3 options.','第 1 步：先选择要进行技能专精的宝可梦，点击后将弹出 3 个专精选项。'))
        );
        stage.append(lead);

        if(owners.length){
          const pickerGrid=node('div','training-picker-grid');
          pickerGrid.setAttribute('aria-label',L('Elige Pokémon','Choose Pokémon','选择宝可梦'));
          for(const p of owners)pickerGrid.append(pickerCard(p,list));
          stage.append(pickerGrid);
        }else{
          stage.append(node('p','training-empty',kind==='replace'
            ?L('No hay compañeros elegibles en el equipo.','No eligible companions in squad.','当前队伍中没有可更换技能的队员。')
            :L('No hay Pokémon elegibles para especializar.','No eligible Pokémon to specialize.','当前没有可进行技能专精的宝可梦。')));
        }

        const selInfo=node('div','event-dock-summary');
        selInfo.append(node('span','',subtitle(kind)||''));
        sh.dockLeft.append(selInfo);

        const leave=button(L('Salir','Leave','离开'),finish,'btn ghost');
        sh.dockRight.append(leave);

        G.UI.show('scr-journey');
        if(modalOpen&&owner)renderModal();
        else removeModal();
        return;
      }

      removeModal();
      if(!owner&&owners.length)owner=owners.find(p=>list.some(c=>c.owner===p))||owners[0];

      if(owners.length>1){
        const targetGrid=node('div','training-owners');
        targetGrid.setAttribute('aria-label',L('Elige Pokémon','Choose Pokémon','选择宝可梦'));
        for(const p of owners)targetGrid.append(ownerCard(p,list));
        stage.append(targetGrid);
      }else if(owner){
        const brief=node('div','training-owner-brief');
        brief.append(G.UI.spriteCanvas(owner.spriteDex||owner.dex,42,40,{scale:2,hero:true}),node('b','',T(owner.mon.name)),node('span','',owner.isSquadMember?'★'.repeat(owner.rank)+' · '+G.ExpeditionQuality.label(owner):L('Capitán','Captain','队长')));
        stage.append(brief);
      }

      if(!owner){
        stage.append(node('p','training-empty',owners.length?L('Elige un Pokémon para ver sus opciones.','Choose a Pokémon to see its options.','选择一位宝可梦查看可修炼选项。'):L('No hay compañeros elegibles en el equipo.','No eligible companions in squad.','当前队伍中没有可更换技能的队员。')));
      }else{
        const entries=list.filter(c=>c.owner===owner);
        const grid=node('div','training-options event-training-options');grid.dataset.count=entries.length;
        for(const c of entries){
          const m=c.moveId?G.Moves.BY_ID[c.moveId]:c.move;
          const b=button('',()=>{selected=c;material=null;render();},'training-option');
          b.dataset.trainingChoice=kind;
          if(c.moveId)b.dataset.newMove=c.moveId;
          if(c.specId)b.dataset.specialization=c.specId;
          b.setAttribute('aria-pressed',String(selected===c));
          const top=node('div','training-option-top');
          top.append(icon(c.specId?'gem':'move:'+m.id,28),node('small','',c.specId?G.Specialization.ids(c.move).length+'/5':c.targetLevel?'Lv.'+c.move.lvl+' → '+c.targetLevel:m.kind==='buff'?L('Apoyo','Support','辅助'):T(G.U.TYPE_NAME[m.type])));
          b.append(top,node('b','training-option-name',c.title));
          if(!c.specId&&m)b.append(moveTags(m));
          b.append(node('p','',c.desc));
          grid.append(b);
        }
        if(!entries.length){
          const emptyMsg=kind==='link'?L('El capitán necesita al menos 2 movimientos sueltos para vincular.','Captain needs at least 2 unlinked moves to link.','队长当前不足 2 个可联结的招式。'):L('No hay movimientos válidos disponibles.','No eligible moves available.','暂无符合条件的招式。');
          grid.append(node('p','training-empty',emptyMsg));
        }
        stage.append(grid);
      }

      if(selected&&kind==='breakthrough'){
        const type=selected.move.kind==='buff'?'normal':selected.move.type,box=node('section','training-materials');
        box.append(node('h4','',L('Material: ','Material: ','突破材料：')+T(G.U.TYPE_NAME[type])+' ★★★'));
        const candidates=C.materials(run,owner,selected.move),grid=node('div','training-owners');
        for(const p of candidates){
          const b=button('',()=>{material=p;render();},'training-owner training-material');
          b.dataset.trainingMaterial=p.squadId;b.setAttribute('aria-pressed',String(material===p));
          const info=node('div');info.append(node('b','',T(p.mon.name)),node('small','','★★★ · '+G.ExpeditionQuality.label(p)));
          b.append(G.UI.spriteCanvas(p.spriteDex||p.dex,42,40,{scale:2,hero:true}),info);
          grid.append(b);
        }
        if(!candidates.length)grid.append(node('p','training-empty',L('Sin material válido','No matching material','尚无符合条件的三星材料')));
        box.append(grid);stage.append(box);
      }

      const selInfo=node('div','event-dock-summary');
      if(selected){
        const cost=C.price(kind,run,selected);
        selInfo.append(node('b','',T(owner.mon.name)+' · '+selected.title),node('span','',cost?L('Coste ','Cost ','消耗 ')+cost+' G':L('Gratis','Free','免费')));
      }else{
        selInfo.append(node('span','',subtitle(kind)||''));
      }
      sh.dockLeft.append(selInfo);

      const confirm=button(L('Confirmar','Confirm','确认执行'),()=>{if(C.purchase(kind,selected,run,material)){G.Audio.sfx('confirm');finish();}},'btn gold');
      confirm.id='training-confirm';
      confirm.disabled=!selected||run.gold<C.price(kind,run,selected)||kind==='breakthrough'&&!material||run.trainingUsed;
      const leave=button(L('Salir','Leave','离开'),finish,'btn ghost');
      sh.dockRight.append(leave,confirm);

      G.UI.show('scr-journey');
    }

    render();
  }

  return {open};
})();
