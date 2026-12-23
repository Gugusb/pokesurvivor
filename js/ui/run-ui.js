/* ============ run-ui.js — cartas de nivel, pausa y fin de run ============ */
G.RunUI = (() => {
  const $ = G.UI.$;
  let offers = null, offerCb = null, coopMode = false, evolutionMode=false;

    const byId = id => typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document.getElementById(id) : null;
  const tr = (es, en, zh) => {
    const lang = G.I18n?.lang;
    return lang === 'zh' ? zh : lang === 'en' ? en : es;
  };
  const cardAccent = c => {
    if (c.corrupted) return '#ff5f7e';
    if (c.type === 'evo' || c.type === 'evolution') return '#ffd23f';
    if (c.color) return c.color;
    return '#67cfff';
  };

  /** @param coop  en grupo: tras elegir, se queda esperando a los demás */
  function showLevelUp(level, list, cb, coop = false, evolution=false) {
    offerCb = cb; coopMode = coop;evolutionMode=evolution;
    const heading=$('lvl-num').parentElement;
    let evolutionHeading=byId('lvl-evolution-title');
    if(!evolutionHeading){evolutionHeading=document.createElement('h2');evolutionHeading.id='lvl-evolution-title';heading.insertAdjacentElement('afterend',evolutionHeading);}
    heading.classList.toggle('hidden',evolution);evolutionHeading.classList.toggle('hidden',!evolution);
    evolutionHeading.textContent=G.T('Dirección evolutiva');
    $('lvl-num').textContent = level;
    const scr = byId('scr-levelup');
    if (scr?.classList) {
      scr.classList.toggle('levelup-calm', !!G.Save?.reducedMotion?.());
      scr.classList.toggle('levelup-squad', !!G.Squad?.active && !evolution);
      scr.classList.toggle('levelup-evo', !!evolution);
    }
    const eyebrow = byId('lvl-eyebrow');
    if (eyebrow) eyebrow.textContent = evolution
      ? tr('RUTA EVOLUTIVA', 'EVOLUTION PATH', '进化路线 · 抉择')
      : G.Squad?.active
        ? tr(`SUBIDA DE CAPITÁN · NV.${level}`, `CAPTAIN LEVEL UP · LV.${level}`, `队长升级 · LV.${level}`)
        : tr(`SUBIDA DE NIVEL · NV.${level}`, `LEVEL UP · LV.${level}`, `等级提升 · LV.${level}`);
    const sub = byId('lvl-sub');
    if (sub) sub.textContent = evolution
      ? tr('Elige la rama evolutiva de tu Pokémon', 'Choose an evolution branch for your Pokémon', '为当前宝可梦选择进化方向')
      : G.Squad?.active
        ? tr('Elige una fruta de mejora para todo tu equipo', 'Pick one growth fruit to empower your whole squad', '在三枚成长果实中选择一枚，强化全队战力')
        : tr('Elige una recompensa', 'Choose one reward', '选择一项升级奖励');
    const meta = byId('lvl-meta');
    if (meta) {
      const capMon = G.Game?.player?.mon || (G.Game?.player?.dex ? G.DEX_BY?.[G.Game.player.dex] : null);
      if (G.Squad?.active && !evolution && capMon) {
        const capName = G.T(capMon.name);
        meta.innerHTML =
          `<span class="levelup-pill">${tr('Capitán', 'Captain', '队长')} · <b>${capName}</b></span>` +
          `<span class="levelup-pill">${tr('Escuadrón', 'Squad Cap', '编队上限')} · <b>${G.Squad.capacity}</b></span>`;
        meta.classList.remove('hidden');
      } else {
        meta.innerHTML = '';
        meta.classList.add('hidden');
      }
    }
    const hint = byId('lvl-hint');
    if (hint) hint.textContent = tr('Pulsa 1–3 o haz clic en una carta', 'Press 1–3 or click a card to claim', '按 1–3 快捷选择 · 点击卡片领取');
    $('lvl-wait').textContent = '';
    $('lvl-wait').classList.toggle('hidden', !coop);
    $('cards').classList.remove('done');
    renderCards(list);
    $('lvl-reroll').onclick = reroll;
    G.UI.show('scr-levelup');
  }

  /**
   * Cambiar las cartas: 1 vez gratis por partida y 1 más por cada jefe
   * derrotado (en grupo cuentan los jefes del equipo; cada uno tiene los suyos).
   */
  function rerollsLeft() {
    const p = G.Game.player;
    // 1 gratis + los comprados en Mejoras (antes, 1 más por cada jefe).
    return p ? Math.max(0, 1 + (p.rerollBonus || 0) - (p.rerolls || 0)) : 0;
  }

  function reroll() {
    if (!offers || rerollsLeft() <= 0) return;
    const p = G.Game.player;
    p.rerolls = (p.rerolls || 0) + 1;
    G.Audio.sfx('select');
    renderCards(evolutionMode?G.LevelUp.evolutionOffer(p):G.LevelUp.offer(p));
  }

  function renderCards(list) {
    offers = list;
    const left = rerollsLeft();
    $('lvl-rr-n').textContent = left;
    $('lvl-reroll').classList.toggle('hidden', left <= 0);
    const box = $('cards');
    box.innerHTML = '';
    if (box.style && typeof box.style.setProperty === 'function') {
      box.style.setProperty('--lvl-cols', String(Math.min(Math.max(list.length, 1), 3)));
    }
    list.forEach((c, i) => {
      const el = document.createElement('div');
      const rarity = c.fruitRarity || null;
      const accent = rarity ? rarity.color : cardAccent(c);
      el.className = 'card' + (rarity ? ` fruit-rarity-${rarity.tier}` : '');
      if (rarity) el.dataset.fruitRarity = String(rarity.tier);
      if (el.style && typeof el.style.setProperty === 'function') el.style.setProperty('--card-accent', accent);
      if(c.corrupted)el.classList.add('corrupted');
      const chipText = c.type === 'new'
        ? tr(`Nuevo · ${c.tag}`, `New · ${c.tag}`, `新招式 · ${c.tag}`)
        : (c.tag || '');
      const tag = chipText ? `<span class="tag-chip">${chipText}</span>` : '';
      if (c.type === 'evo'||c.type==='evolution') el.classList.add('evo');
      const pickLabel = tr('Elegir', 'Select', '点击选择');
      el.innerHTML =
        `<div class="card-top"><div class="card-top-tags">${tag}${rarity ? `<span class="fruit-rarity-pill tier-${rarity.tier}">${rarity.label}</span>` : ''}</div><div class="key">${i + 1}</div></div>` +
        `<div class="ico">${G.Icons.html(c.icon, 40)}</div>` +
        `<div class="txt"><div class="nm">${c.corrupted?G.T('CONTAMINADA')+' · ':''}${c.title}</div><div class="ds">${c.desc}</div></div>` +
        `<div class="card-cta"><span>${pickLabel}</span><span class="card-cta-key">${i + 1}</span></div>`;
      if(c.type==='evolution'){
        el.dataset.evolutionDex=c.evolutionDex;el.dataset.statId=c.statId;
        const direction=document.createElement('div');direction.className='evolution-target';
        direction.appendChild(G.UI.spriteCanvas(c.evolutionDex,64,56,{scale:1,shiny:!!G.Game.player?.shiny}));
        const name=document.createElement('strong');name.textContent=G.T(G.DEX_BY[c.evolutionDex].name);direction.appendChild(name);
        el.prepend(direction);
      }
      el.dataset.sfx = 'none';             // el juego pone su propio sonido al elegir
      el.onclick = () => pick(i);
      box.appendChild(el);
    });
  }

  function pick(i) {
    if (!offers || !offers[i]) return;
    const c = offers[i], cb = offerCb;
    offers = null; offerCb = null;
    $('lvl-reroll').classList.add('hidden');
    if (coopMode) {
      // Se queda la carta elegida a la vista mientras eligen los demás.
      $('cards').querySelectorAll('.card').forEach((el, j) => el.classList.toggle('picked', j === i));
      $('cards').classList.add('done');
    } else G.UI.hide('scr-levelup');
    cb(c);
  }

  /** Cooperativo: quién falta por elegir. */
  function setWaiting(names) {
    const me = G.Social.me ? G.Social.me.name : '';
    const others = names.filter(n => n !== me);
    const list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : a[0];
    $('lvl-wait').textContent = !names.length ? ''
      : !others.length ? 'Elige tu carta'
      : names.includes(me) ? 'Faltan por elegir: ' + list([...others, 'tú'])
      : 'Esperando a ' + list(others) + '…';
  }

  function closeLevelUp() {
    offers = null; offerCb = null;
    $('cards').classList.remove('done');
    G.UI.hide('scr-levelup');
  }

  /**
   * Mensaje de apoyo (Ko-fi) al acabar: tras un récord o cada 10 partidas,
   * nunca en la primera y como mucho una vez al día. Se cierra con la X.
   */
  function askSupport(r) {
    if (!G.Funding || !G.Funding.url) return false;
    const runs = (G.DB.save && G.DB.save.stats && G.DB.save.stats.runs) || 0;
    if (runs < 2 || !(r.record || runs % 10 === 0)) return false;
    const today = new Date().toISOString().slice(0, 10);
    try { if (localStorage.getItem('ps.ask') === today) return false; localStorage.setItem('ps.ask', today); } catch (e) { return false; }
    return true;
  }

  function showVictory(stars,bonus,team,waiting,onCashout,onContinue){
    const vEye=byId('victory-eyebrow');
    if(vEye)vEye.textContent=G.Expedition?.active?tr('✦ VICTORIA DE EXPEDICIÓN','✦ EXPEDITION VICTORY','✦ 远征通关 · 抉择'):tr(`✦ VICTORIA · ${stars}★`,`✦ VICTORY · ${stars}★`,`✦ 挑战通关 · ${stars}★`);
    $('victory-title').textContent=G.T(waiting?'El equipo ha cumplido el objetivo de supervivencia.':'¡Has ganado esta partida!');
    for(const id of ['victory-unlock','victory-question','victory-bonus'])$(id).classList.toggle('hidden',waiting);
    $('victory-question').textContent=G.Expedition?.active?(G.I18n.lang==='zh'?'阿尔宙斯已被击败！现在收获战果，还是继续下一段远征？':G.I18n.lang==='en'?'Arceus has been defeated! Collect your rewards now or continue the expedition?':'¡Arceus ha sido derrotado! ¿Cobrar ahora o continuar la expedición?'):G.T(bonus?'¿Terminar ahora con el doble de monedas o seguir sobreviviendo hasta el jefe más poderoso?':'¿Terminar ahora o seguir sobreviviendo hasta el jefe más poderoso?');
    $('victory-unlock').textContent=G.Expedition?.active?(G.I18n.lang==='zh'?'本局最终结算时评定联盟段位':G.I18n.lang==='en'?'League rank is evaluated at final settlement.':'La Liga evalúa el rango al finalizar la expedición.'):stars<8?G.I18n.f('Ya puedes desafiar la dificultad {x}★.',stars+1):G.T('¡Has superado las ocho dificultades!');
    $('victory-bonus').textContent=G.T(bonus?'Recoge el doble de monedas o guarda esta recompensa para otra victoria.':'Puedes recoger tus monedas o continuar la aventura.');
    $('victory-team').classList.toggle('hidden',!team);
    $('victory-team').textContent=G.T('En grupo decide el anfitrión. Cada jugador cobra según su propia oportunidad disponible.');
    const cash=$('victory-cashout'),next=$('victory-continue'),status=$('victory-status');
    if(G.Expedition?.active)next.textContent=G.I18n.lang==='zh'?'继续远征':G.I18n.lang==='en'?'Continue expedition':'Continuar expedición';
    cash.textContent=G.T(bonus?'Terminar y cobrar el doble de monedas':'Terminar y cobrar las monedas');
    cash.classList.toggle('hidden',waiting);next.classList.toggle('hidden',waiting);
    cash.disabled=next.disabled=false;status.textContent=waiting?G.T('Esperando la decisión del anfitrión…'):'';
    let busy=false,done=false;
    cash.onclick=async()=>{
      if(busy||done||waiting)return;busy=true;cash.disabled=next.disabled=true;status.textContent=G.T('Guardando la recompensa…');
      if(await onCashout()){done=true;return;}
      busy=false;cash.disabled=next.disabled=false;status.textContent=G.T('No se pudo guardar. Tu recompensa sigue esperándote.');
    };
    next.onclick=()=>{if(busy||done||waiting)return;done=true;onContinue();};
    G.UI.show('scr-victory');
  }

  let lootResult=null;
  function updateLoot(loot){
    if(!lootResult)return;lootResult.loot=loot||{};const box=$('over-loot');if(!box?.replaceChildren)return;box.replaceChildren();
    const title=document.createElement('h3');title.textContent=G.T('Botín de la aventura');box.append(title);
    const entries=[];if(lootResult.t1)entries.push(['ticket',G.T('Tickets')+' ×'+lootResult.t1]);if(lootResult.t10)entries.push(['ticket10',G.T('Ticket ×10')+' ×'+lootResult.t10]);
    if(loot.gems)entries.push(['gem',G.T('Gemas de habilidad')+' ×'+loot.gems]);
    for(const key of ['stones','duplicateStones'])for(const [id,n]of Object.entries(loot[key]||{}))entries.push(['megaStone',G.Mega.label(id)+' ×'+n+(key==='duplicateStones'?' · '+G.T('Ya obtenido'):'')]);
    for(const [id,n]of Object.entries(loot.packs||{}))if(G.CardPacks.packBy[id])entries.push(['cards',G.CardPacks.local(G.CardPacks.packBy[id].name)+' ×'+n]);
    for(const [icon,text]of entries){const row=document.createElement('div');row.className='run-loot-entry';row.innerHTML=G.Icons.html(icon,24);const label=document.createElement('span');label.textContent=text;row.append(label);box.append(row);}
    if(!entries.length){const empty=document.createElement('p');empty.className='note';empty.textContent=G.T('Sin botín adicional');box.append(empty);}
    const seconds=(loot.hatchAcceleration||[]).reduce((sum,h)=>sum+h.seconds,0);if(seconds){const p=document.createElement('p');p.className='note';p.textContent=G.T('Incubación acelerada')+' · '+Math.ceil(seconds/60)+' '+G.T('minutos');box.append(p);}
  }
  function showOver(r, onBack) {
    lootResult=r;updateLoot(r.loot||{});
    G.LeagueRankUI?.showResult(r.leagueResult);
    const quip=G.FishQuips.pick(r);
    $('over-fish').dataset.quip=quip.id;
    $('over-fish-title').textContent=G.I18n.lang==='en'?'Dafeiyu’s little musings':G.T('Las pequeñas charlas de Dafeiyu');
    $('over-fish-text').textContent=quip.text;
    const groupInvite=$('over-fish-group');
    groupInvite.textContent=G.T('Grupo de juego')+' · '+G.Community.groupId;
    groupInvite.hidden=!G.Community.shouldInviteAtEnd();
    $('over-title').textContent = r.victory ? 'Dificultad superada' : r.completed ? G.T('Objetivo de supervivencia cumplido') : r.dead ? 'Has caído…' : 'Run terminada';
    if(r.expedition&&!r.dead)$('over-title').textContent=G.I18n.lang==='zh'?(r.completed?'远征成功结算':'远征结束'):G.I18n.lang==='en'?(r.completed?'Expedition cleared':'Expedition ended'):(r.completed?'Expedición completada':'Expedición finalizada');
    if(G.Expedition?.run?.phase==='squad-defeat')$('over-title').textContent=G.I18n.lang==='zh'?'训练家生命耗尽':G.I18n.lang==='en'?'Trainer HP exhausted':'PS de entrenador agotados';
    const isWin = !!(r.victory || r.completed || (r.expedition && !r.dead));
    const overScr = byId('scr-over');
    if (overScr?.classList) {
      overScr.classList.toggle('over-win', isWin);
      overScr.classList.toggle('over-defeat', !isWin);
    }
    const overEye = byId('over-eyebrow');
    if (overEye) {
      overEye.textContent = isWin
        ? tr('✦ RESUMEN DE EXPEDICIÓN · VICTORIA', '✦ EXPEDITION SUMMARY · CLEARED', '✦ 远征结算 · 凯旋')
        : tr('RESUMEN DE EXPEDICIÓN · FINAL', 'EXPEDITION SUMMARY · ENDED', '远征结算 · 结束');
    }
    if(G.ExpeditionDamage){let damage=document.getElementById('over-damage');if(!damage){damage=document.createElement('section');damage.id='over-damage';$('over-stats').insertAdjacentElement('afterend',damage);}damage.hidden=!r.damage?.length;if(r.damage?.length)G.ExpeditionDamage.render(damage,{run:r.damage,battle:r.damageBattle||[],day:r.damageBattleDay||0},'result');}
    $('over-stats').innerHTML = `
      ${r.expedition ? `<div class="over-days-card"><span>${G.I18n.lang==='zh'?'远征天数':G.I18n.lang==='en'?'Expedition days':'Días de expedición'}</span><b>${r.expedition.day}</b></div>`:''}
      ${r.difficulty && !r.expedition ? `<div><span>Dificultad</span><b>${r.difficulty}★ · ${r.victory ? G.T('Victoria') : r.completed ? G.T('Objetivo cumplido, sin registrar') : G.T('Sin superar')}</b></div>` : ''}
      ${r.progressExcluded ? `<p class="note" style="grid-column:1/-1">${G.T('Esta aventura no cuenta para las medallas.')}</p>` : ''}
      ${r.score?`<div class="run-score-result" style="grid-column:1/-1"><span>${G.T('Puntuación de aventura')}</span><b class="gold">${r.score.total.toLocaleString()}</b><small>${G.T('Derrotas')} ${r.score.kills.toLocaleString()} · ${G.T('Supervivencia')} ${r.score.survival.toLocaleString()} · ${G.T('Eventos')} ${r.score.events.toLocaleString()} · ×${r.score.multiplier}</small></div>`:''}
      <div><span>Tiempo</span><b>${G.U.mmss(r.time)}</b></div>
      <div><span>Nivel</span><b>${r.level}</b></div>
      <div><span>Derrotados</span><b>${r.kills}</b></div>
      <div><span>Jefes</span><b>${r.bosses}</b></div>
      ${r.judge ? `<div style="grid-column:1/-1"><span>Ante Arceus</span><b class="gold">${G.U.mmss(r.judge.time)} · ${r.judge.bosses} ${r.judge.bosses === 1 ? 'legendario' : 'legendarios'}</b></div>` : ''}
      <div style="grid-column:1/-1"><span>Pokémonedas ganadas</span>
        <b class="gold"><span class="coin"></span> +${r.coins}</b>
        <div style="font-size:12px;color:var(--muted)">${r.breakdown}</div></div>
      ${r.t1 || r.t10 ? `<div style="grid-column:1/-1"><span>Tickets del gacha</span><b>
        ${r.t1 ? G.Icons.html('ticket', 22) + ' +' + r.t1 + ' ' : ''}${r.t10 ? G.Icons.html('ticket10', 22) + ' +' + r.t10 + ' ×10' : ''}</b></div>` : ''}
      <div style="grid-column:1/-1"><span>Movimientos</span><b style="font-size:15px">
        ${r.moves.map(m => `${G.Icons.html('move:' + m.id, 16)} ${m.name} Nv.${m.lvl}`).join(' · ') || '—'}</b></div>
      ${r.caught && r.caught.length ? `<div style="grid-column:1/-1" class="caught"><span>${G.Icons.html('shiny', 12)} Pokémon encontrados</span>
        <div class="caught-row" id="over-caught"></div></div>` : ''}${r.homesteadTransferred && r.homesteadTransferred.length ? `<div style="grid-column:1/-1" class="caught"><span>${G.Icons.html('home', 12)} ${G.T('本局移送到宝可梦家园')}</span><div class="caught-row" id="over-homestead"></div></div>` : ''}
      ${r.record ? `<div style="grid-column:1/-1;text-align:center" class="gold">${G.T('¡Nueva mejor puntuación!')}</div>` : ''}
      ${askSupport(r) ? `<div class="support-ask" id="over-ask" style="grid-column:1/-1">
        <button class="x" type="button" aria-label="Cerrar">×</button>
        <p>${G.T('Esta versión se desarrolla sobre la obra de JPTER78 por Gugusb.')}</p>
        <p>${G.T('El juego original fue creado en solitario por JPTER78.')}</p>
        <a class="btn small gold" href="${G.Funding.url}" target="_blank" rel="noopener">${G.Icons.html('heart', 14)} ${G.T('Apoyar al autor original')}</a>
      </div>` : ''}`;
    const ask = $('over-ask');
    if (ask) ask.querySelector('.x').onclick = () => ask.remove();
    $('btn-again').onclick = onBack;
    if (r.caught && r.caught.length) {
      const row = $('over-caught');
      for (const c of r.caught) {
        const w = document.createElement('div');
        const art = document.createElement('div'); art.className = 'iv-improved-art';
        art.appendChild(G.UI.spriteCanvas(c.dex, 90, 72, { shiny: !c.captured, lively: true, scale: 2 }));
        if (c.ivUp) art.insertAdjacentHTML('beforeend', '<span class="iv-up" title="' + G.T('IV mejorados') + '" aria-label="' + G.T('IV mejorados') + '">↑</span>');
        w.appendChild(art);
        w.insertAdjacentHTML('beforeend', `<small>${G.DEX_BY[c.dex].name}${c.isNew ? ' · ¡nuevo!' : ''}</small>`);
        row.appendChild(w);
      }
    }
    if (r.homesteadTransferred && r.homesteadTransferred.length) {
      const row = $('over-homestead');
      const catTag = { normal: G.T('普通'), elite: G.T('精英'), boss: 'BOSS' };
      for (const h of r.homesteadTransferred) {
        if (!G.DEX_BY?.[h.dex]) continue;
        const w = document.createElement('div');
        const art = document.createElement('div'); art.className = 'iv-improved-art';
        art.appendChild(G.UI.spriteCanvas(h.dex, 90, 72, { shiny: !!h.shiny, lively: true, scale: 2 }));
        w.appendChild(art);
        w.insertAdjacentHTML('beforeend', `<small>${G.T(G.DEX_BY[h.dex].name)}${h.shiny ? ' ★' : ''} · ${catTag[h.cat] || catTag.normal}</small>`);
        row.appendChild(w);
      }
    }
    G.UI.show('scr-over');
  }

  function showSpecialChoice(options,cb){
    const box=$('item-cards');box.innerHTML='';
    options.forEach((id,i)=>{
      const it=G.Items.BY[id],el=document.createElement('div');el.className='card'+(it.boss?' evo':'');el.dataset.item=id;
      const tags=(G.Items.tagsOf?.(id)||[]).map(k=>`<span>${G.Items.tagLabel(k)}</span>`).join('');el.innerHTML=`<div class="ico">${G.Icons.html(G.Items.icon(id),36)}</div><div class="txt"><div class="nm">${G.T(it.name)}</div>${tags?`<div class="item-tags">${tags}</div>`:''}<div class="ds">${G.T(it.desc)}</div></div><div class="key">${i+1}</div>`;
      el.onclick=()=>{G.UI.hide('scr-item');cb(id);};box.appendChild(el);
    });G.UI.show('scr-item');
  }
  function showItemChoice(cur,next,cb){showSpecialChoice([cur,next],cb);}

  // ---------------- vínculo: qué movimientos se fusionan ----------------

  let bond = null;          // { opt, cb, first, list }

  /**
   * @param opt  pl.bondOptions(): 'add' (uno suelto al grupo) o 'pair' (dos sueltos, en dos pasos)
   * @param cb   recibe la lista de movimientos que se juntan
   */
  function showBond(opt, cb) {
    bond = { opt, cb, first: null, list: [] };
    $('bond-back').onclick = bondBack;
    renderBond();
    G.UI.show('scr-bond');
  }

  function renderBond() {
    const { opt, first } = bond;
    const names = ms => ms.map(m => m.name).join(' + ');
    const step2 = opt.mode === 'pair' && first;
    $('bond-sub').textContent = opt.mode === 'add' ? 'Elige qué movimiento se une a ' + names(opt.group)
      : step2 ? '¿Con cuál unes ' + first.name + '?' : 'Elige el primer movimiento que vas a unir';
    $('bond-back').classList.toggle('hidden', !step2);
    bond.list = step2 ? opt.loose.filter(m => m !== first) : opt.loose;
    const box = $('bond-cards');
    box.innerHTML = '';
    bond.list.forEach((m, i) => {
      const col = G.U.TYPE_COLOR[m.type];
      const desc = opt.mode === 'add' ? 'Se lanzará a la vez que ' + names(opt.group) + '.'
        : step2 ? 'Se lanzará a la vez que ' + first.name + '. Queda un hueco libre.'
        : m.desc || '';
      const el = document.createElement('div');
      el.className = 'card' + (opt.mode === 'add' || step2 ? ' bond' : '');
      el.innerHTML =
        `<div class="ico" style="background:${col}33">${G.Icons.html('move:' + m.id, 32)}</div>
         <div class="txt"><div class="nm">${m.name} <span class="tag-chip" style="background:${col}">Nv.${m.lvl}</span></div><div class="ds">${desc}</div></div>
         <div class="key">${i + 1}</div>`;
      el.dataset.sfx = 'none';
      el.onclick = () => pickBond(i);
      box.appendChild(el);
    });
  }

  function pickBond(i) {
    if (!bond || !bond.list[i]) return;
    const m = bond.list[i];
    if (bond.opt.mode === 'pair' && !bond.first) {
      bond.first = m;
      G.Audio.sfx('select');
      renderBond();
      return;
    }
    const picked = bond.opt.mode === 'add' ? [m] : [bond.first, m];
    const cb = bond.cb;
    bond = null;
    G.UI.hide('scr-bond');
    cb(picked);
  }

  function bondBack() {
    if (!bond) return;
    bond.first = null;
    renderBond();
  }

  function showPause(coop = false) {
    G.UI.soundControls($('pause-sound'));
    const bag=$('pause-items');if(bag){const entries=Object.entries(G.Game.player?.specialItems||{}).filter(([,n])=>n>0);bag.classList?.toggle('is-empty',!entries.length);bag.innerHTML=entries.length?('<h3>'+G.T('Objetos especiales')+' <small>'+entries.length+'</small></h3><div class="pause-items-grid">'+entries.map(([id,n])=>'<div class="pause-item-chip">'+G.Icons.html(G.Items.icon(id),24)+'<div class="pause-item-copy"><b>'+G.T(G.Items.BY[id].name)+(n>1?' ×'+n:'')+'</b><small>'+G.T(G.Items.BY[id].desc)+'</small></div></div>').join('')+'</div>'):'';}
    $('pause-coop').classList.toggle('hidden', !coop);
    $('btn-quit').textContent = G.Expedition?.active?(G.I18n.lang==='zh'?'保存并返回主菜单':G.I18n.lang==='en'?'Save and return to menu':'Guardar y salir al menú'):coop ? 'Salir de la partida' : 'Abandonar run';
    const speed = $('btn-run-speed');
    const refresh = () => { speed.textContent = G.T('Velocidad de juego') + ': ' + (G.Game.speed || 1) + '× · V'; };
    refresh(); speed.disabled = coop && !G.Coop.isHost;
    speed.title = G.T('En grupo, sólo el anfitrión cambia la velocidad.');
    speed.onclick = () => { G.Game.cycleSpeed(); refresh(); };
    G.UI.show('scr-pause');
  }

  function wirePause(onResume, onQuit) {
    $('btn-resume').onclick = onResume;
    $('btn-quit').onclick = onQuit;
  }

  return { showLevelUp, reroll, showSpecialChoice, showItemChoice, showBond, pickBond, bondBack, pick, setWaiting, closeLevelUp, showVictory, showOver,updateLoot, wirePause, showPause };
})();
