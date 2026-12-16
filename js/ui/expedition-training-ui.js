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
    let kind=allowedKinds[0]||'up',owner=['up','learn','link','overclock'].includes(kind)?run.captain:null,move=null,selected=null,material=null;
    const options=()=>{if(!cache.has(kind))cache.set(kind,C.choices(kind,run));return cache.get(kind);};
    const finish=()=>{run.trainingModes=null;done();};
    const change=k=>{kind=k;owner=['up','learn','link','overclock'].includes(k)?run.captain:null;move=null;selected=null;material=null;render();};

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
        let entries=list.filter(c=>c.owner===owner);
        const moves=[...new Set(entries.map(c=>c.move).filter(Boolean))];
        if(kind==='specialize'&&moves.length>1){
          if(!move||!moves.includes(move))move=moves[0];
          const tabs=node('div','training-move-tabs');
          for(const m of moves){
            const b=button(T(m.name)+' · Lv.'+m.lvl,()=>{move=m;selected=null;render();},'training-move-tab');
            b.dataset.trainingMove=m.id;b.setAttribute('aria-pressed',String(move===m));
            tabs.append(b);
          }
          stage.append(tabs);
          entries=entries.filter(c=>c.move===move);
        }
        if(kind==='replace'){
          const notice=node('div','training-rule');
          notice.append(icon('cards',18),node('span','',L('Se conserva el nivel; se pierden definitivo y especializaciones.','Keeps move level; clears ultimate and specializations.','保留原技能等级，清除突破和专精。')),button(L('Conservar','Keep original','保留原技能'),()=>{owner=null;selected=null;render();},'btn small'));
          stage.append(notice);
        }
        const grid=node('div','training-options event-training-options');grid.dataset.count=entries.length;
        const moveTags=m=>{
          const row=node('div','training-move-tags');
          if(m.type&&G.U.TYPE_NAME[m.type]){const t=node('span','training-tag-type',T(G.U.TYPE_NAME[m.type]));if(G.U.TYPE_COLOR?.[m.type])t.style.setProperty('--tag-color',G.U.TYPE_COLOR[m.type]);row.append(t);}
          if(G.Moves?.kindLabel)row.append(node('span','training-tag-kind',G.Moves.kindLabel(m)));
          if(G.SquadBonds?.label&&G.SquadBonds.group(m.kind)!==m.kind)row.append(node('span','training-tag-bond',G.SquadBonds.label(m.kind)));
          if(G.Moves?.classLabel)row.append(node('span','training-tag-class',G.Moves.classLabel(m)));
          return row;
        };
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
          if(kind==='specialize')b.append(node('strong','training-option-price',C.price(kind,run,c)+' G'));
          grid.append(b);
        }
        if(!entries.length){
          const emptyMsg=kind==='link'?L('El capitán necesita al menos 2 movimientos sueltos para vincular.','Captain needs at least 2 unlinked moves to link.','队长当前不足 2 个可联结的招式。'):L('No hay movimientos válidos disponibles.','No eligible moves available.','暂无符合条件的招式。');
          grid.append(node('p','training-empty',emptyMsg));
        }
        stage.append(grid);
      }

      if(selected&&kind==='replace'&&C.sketch(run)){
        const box=node('section','training-materials');
        box.append(node('h4','',L('Especialización inmediata','Immediate specialization','写生特权：立即学习一次专精')));
        selected.sketchSpecs=C.replacementSpecs(run,owner,selected.moveId);
        const grid=node('div','training-options');
        for(const id of selected.sketchSpecs){
          const d=G.Specialization.BY[id],b=button('',()=>{material=id;render();},'training-option');
          b.dataset.sketchSpec=id;b.setAttribute('aria-pressed',String(material===id));
          b.append(node('b','',T(d.name)),node('p','',T(d.desc)));
          grid.append(b);
        }
        box.append(grid);stage.append(box);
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
      confirm.disabled=!selected||run.gold<C.price(kind,run,selected)||kind==='breakthrough'&&!material||kind==='replace'&&C.sketch(run)&&!material||run.trainingUsed;
      const leave=button(L('Salir','Leave','离开'),finish,'btn ghost');
      sh.dockRight.append(leave,confirm);

      G.UI.show('scr-journey');
    }

    render();
  }

  return {open};
})();
