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
  // ---------------- graficos y cronica de fin de expedicion ----------------
  const mk = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const fmtCompact = n => {
    const v = Math.round(Number(n) || 0);
    if (G.I18n?.lang === 'zh') {
      if (v >= 1e8) return (v / 1e8).toFixed(2).replace(/\.?0+$/, '') + '亿';
      if (v >= 1e4) return (v / 1e4).toFixed(1).replace(/\.?0+$/, '') + '万';
      return v.toLocaleString('zh-CN');
    }
    if (v >= 1e6) return (v / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
    if (v >= 1e4) return (v / 1e3).toFixed(1).replace(/\.?0+$/, '') + 'K';
    return v.toLocaleString();
  };
  const svgRingHtml = (pct, mainTxt, subTxt, color, size = 86) => {
    const r = 34, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct || 0));
    const dash = (c * p).toFixed(2), gap = (c * (1 - p)).toFixed(2);
    return `<svg class="over-ring-svg" viewBox="0 0 84 84" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="42" cy="42" r="${r}" fill="none" stroke="rgba(120,164,218,.18)" stroke-width="7"/>
      <circle cx="42" cy="42" r="${r}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"
        stroke-dasharray="${dash} ${gap}" transform="rotate(-90 42 42)"/>
      <text x="42" y="40" text-anchor="middle" class="over-ring-main">${mainTxt}</text>
      <text x="42" y="55" text-anchor="middle" class="over-ring-sub">${subTxt}</text>
    </svg>`;
  };
  const svgDonutHtml = (slices, centerTop, centerSub) => {
    const r = 46, c = 2 * Math.PI * r, total = slices.reduce((a, b) => a + b.value, 0) || 1;
    let offset = 0;
    const arcs = slices.map(sl => {
      const frac = sl.value / total;
      const len = Math.max(0, c * frac - (slices.length > 1 ? 1.8 : 0));
      const seg = `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${sl.color}" stroke-width="14" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 60 60)"/>`;
      offset += c * frac;
      return seg;
    }).join('');
    return `<svg class="over-donut-svg" viewBox="0 0 120 120" width="124" height="124" aria-hidden="true">
      <circle cx="60" cy="60" r="${r}" fill="none" stroke="rgba(116,162,216,.16)" stroke-width="14"/>
      ${arcs}
      <text x="60" y="56" text-anchor="middle" class="over-donut-main">${centerTop}</text>
      <text x="60" y="72" text-anchor="middle" class="over-donut-sub">${centerSub}</text>
    </svg>`;
  };
  const damageRowColor = row => {
    if (!row) return '#67cfff';
    if (row.kind === 'pokemon') return G.U?.TYPE_COLOR?.[row.types?.[0]] || '#67cfff';
    if (row.kind === 'status') return G.U?.TYPE_COLOR?.[row.type] || '#f08cff';
    if (G.U?.TYPE_COLOR?.[row.type]) return G.U.TYPE_COLOR[row.type];
    const firstEl = Object.keys(row.elements || {}).find(k => G.U?.TYPE_COLOR?.[k]);
    return firstEl ? G.U.TYPE_COLOR[firstEl] : '#8fb8ff';
  };
  const damageRowName = row => {
    if (!row) return '';
    if (row.kind === 'status') {
      if (row.statusKind === 'poison') return tr('Veneno', 'Poison', '中毒伤害');
      if (row.statusKind === 'burn') return tr('Quemadura', 'Burn', '灼烧伤害');
      if (row.statusKind === 'nightmare') return tr('Pesadilla', 'Nightmare', '梦魇伤害');
      if (row.statusKind === 'bloom') return tr('Floración', 'Bloom', '绽放伤害');
      return tr('Estado', 'Status', '异常伤害');
    }
    if (row.kind === 'bond') {
      if (row.type?.startsWith('trait:')) {
        const d = G.SquadTraitDefs?.BY?.[row.type.slice(6)];
        return (d && G.SquadTraits?.local ? G.SquadTraits.local(d.name) : row.type.slice(6)) + tr(' · rasgo', ' trait', '特性');
      }
      return (G.U?.TYPE_NAME?.[row.type] ? G.T(G.U.TYPE_NAME[row.type]) : (G.SquadBonds?.label?.(row.type) || row.type)) + tr(' · vínculo', ' bond', '羁绊');
    }
    return G.T(row.name || '');
  };
  const divineInfo = id => ({
    transform: { title: tr('Reencarnación', 'Metamorphosis', '改头换面'), desc: tr('Todos los Pokémon del equipo se transformaron en +1★ aleatorios.', 'All squad Pokémon transformed into random +1★ species.', '持有宝可梦全部变为 +1★ 的随机宝可梦。') },
    rally: { title: tr('Reagrupamiento', 'Rally the Squad', '重振旗鼓'), desc: tr('5 objetos especiales, 30 de oro y 10 EXP de entrenador.', '5 special items, 30 gold, and 10 trainer XP.', '随机获得 5 件特殊道具、30 金币与 10 点训练家经验。') },
    reinforce: { title: tr('Refuerzo Legendario', 'Mythic Reinforcement', '强劲增援'), desc: tr('Un Pokémon legendario de 3★ se unió a la expedición.', 'A 3★ legendary Pokémon joined your squad.', '获得 1 只三星神兽宝可梦驰援队伍。') }
  })[id] || null;

  function renderOverChronicle(r, isWin) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return false;
    const metaEl = byId('over-meta');
    const heroEl = byId('over-hero');
    const squadEl = byId('over-squad');
    const dmgCard = byId('over-damage-card');
    const dmgChart = byId('over-damage-chart');
    const talentsEl = byId('over-talents');
    const fruitsEl = byId('over-fruits');
    const itemsEl = byId('over-items');
    if (!heroEl || !squadEl || !talentsEl || !fruitsEl || !itemsEl) return false;

    const b = r.build || null;
    const isExp = !!(r.expedition || b?.expedition);
    const totalDmg = (r.damage || []).reduce((sum, x) => sum + (Number(x.damage) || 0), 0);

    // 1. Header meta pills
    if (metaEl) {
      metaEl.replaceChildren();
      const pills = [];
      const stars = b?.squad?.stars || r.difficulty || 0;
      if (stars) pills.push({ txt: `${stars}★`, cls: 'meta-star' });
      if (isExp) {
        const day = r.expedition?.day ?? 0;
        const cyc = b?.squad?.cycle || Math.max(1, Math.ceil(Math.max(1, day) / 20));
        pills.push({ txt: tr(`Ciclo ${cyc}`, `Cycle ${cyc}`, `周期 ${cyc}`), cls: 'meta-cycle' });
        if (b?.squad?.trainerLevel) pills.push({ txt: tr(`Entrenador Lv.${b.squad.trainerLevel}`, `Trainer Lv.${b.squad.trainerLevel}`, `训练家 Lv.${b.squad.trainerLevel}`) });
      }
      pills.push({ txt: tr(`Capitán Lv.${r.level || 1}`, `Captain Lv.${r.level || 1}`, `队长 Lv.${r.level || 1}`) });
      if (r.record) pills.push({ txt: tr('★ Nuevo récord', '★ New Record', '★ 新冒险纪录'), cls: 'meta-record' });
      for (const p of pills) metaEl.append(mk('span', 'over-meta-pill ' + (p.cls || ''), p.txt));
    }

    // 2. Hero Graphical Strip (Expedition mode)
    heroEl.replaceChildren();
    heroEl.classList.toggle('hidden', !isExp);
    if (isExp) {
      const day = r.expedition?.day ?? 0;
      const endless = day > 60;
      const pct = Math.min(1, day / 60);
      const ringColor = endless ? '#ffd166' : isWin ? '#5ee8a8' : '#66b8ff';
      const cA = mk('article', 'over-hero-tile over-hero-journey');
      const ringWrap = mk('div', 'over-ring-wrap');
      ringWrap.innerHTML = svgRingHtml(pct, `D${day}`, endless ? tr('Sin fin', 'Endless', '无尽') : '/ 60', ringColor, 86);
      const jInfo = mk('div', 'over-hero-copy');
      jInfo.append(mk('span', 'over-tile-label', tr('Progreso de expedición', 'Expedition Progress', '远征进度')));
      const cycRow = mk('div', 'over-cycle-dots');
      for (let i = 1; i <= 3; i++) {
        const cleared = day >= i * 20;
        const active = !cleared && day >= (i - 1) * 20;
        cycRow.append(mk('span', 'over-cycle-dot' + (cleared ? ' done' : active ? ' cur' : ''), 'C' + i));
      }
      if (endless) cycRow.append(mk('span', 'over-cycle-dot endless', tr('∞', '∞', '无尽')));
      jInfo.append(cycRow);
      const maxHp = b?.squad?.maxSquadHp || 4;
      const curHp = b?.squad?.squadHp ?? r.expedition?.squadHp ?? 0;
      const hpRow = mk('div', 'over-hp-line');
      hpRow.append(mk('span', '', tr('Vida entrenador', 'Trainer HP', '训练家生命')), mk('b', curHp > 0 ? 'ok' : 'zero', `${Number(Number(curHp).toFixed(1))} / ${maxHp}`));
      const hpTrack = mk('div', 'over-mini-track'), hpFill = mk('span', 'over-mini-fill hp');
      hpFill.style.width = Math.max(0, Math.min(100, (curHp / Math.max(1, maxHp)) * 100)) + '%';
      hpTrack.append(hpFill);
      const timeRow = mk('small', 'over-hero-sub', `${tr('Duración', 'Time', '耗时')} ${G.U.mmss(r.time)} · ${tr('Combates', 'Battles', '战斗')} ${b?.squad?.battlesCompleted ?? '—'}`);
      jInfo.append(hpRow, hpTrack, timeRow);
      cA.append(ringWrap, jInfo);

      // Card B: Score composition stacked bar
      const cB = mk('article', 'over-hero-tile over-hero-score');
      const sc = r.score || { total: 0, kills: 0, speedClear: 0, events: 0, loot: 0, multiplier: 1 };
      const scHead = mk('div', 'over-score-head');
      const scTitle = mk('div');
      scTitle.append(mk('span', 'over-tile-label', tr('Puntuación de aventura', 'Adventure Score', '冒险得分')));
      scTitle.append(mk('strong', 'over-score-big', (sc.total || 0).toLocaleString()));
      const scBadges = mk('div', 'over-score-badges');
      scBadges.append(mk('span', 'over-mul-pill', `×${sc.multiplier ?? 1}`));
      if (r.record) scBadges.append(mk('span', 'over-rec-pill', tr('RÉCORD', 'BEST', '新纪录')));
      scHead.append(scTitle, scBadges);
      const sumParts = Math.max(1, (sc.kills || 0) + (sc.speedClear || 0) + (sc.events || 0) + (sc.loot || 0));
      const segs = [
        { k: 'kills', label: tr('Derrotas', 'Kills', '击败'), val: sc.kills || 0, color: '#ff8a65' },
        { k: 'speed', label: tr('Velocidad', 'Speed Clear', '速清'), val: sc.speedClear || 0, color: '#4fc3f7' },
        { k: 'events', label: tr('Eventos', 'Events', '事件'), val: sc.events || 0, color: '#b388ff' },
        { k: 'loot', label: tr('Botín', 'Loot', '战利品'), val: sc.loot || 0, color: '#ffd166' }
      ];
      const bar = mk('div', 'over-stack-bar');
      for (const sg of segs) {
        if (sg.val <= 0) continue;
        const piece = mk('span', 'over-stack-seg');
        piece.style.width = (sg.val / sumParts * 100).toFixed(2) + '%';
        piece.style.background = sg.color;
        piece.title = `${sg.label}: ${sg.val.toLocaleString()}`;
        bar.append(piece);
      }
      const leg = mk('div', 'over-stack-legend');
      for (const sg of segs) {
        const it = mk('span', 'over-leg-item');
        const dot = mk('i'); dot.style.background = sg.color;
        it.append(dot, document.createTextNode(sg.label + ' '), mk('b', '', fmtCompact(sg.val)));
        leg.append(it);
      }
      cB.append(scHead, bar, leg);

      // Card C: Combat KPI quartet
      const cC = mk('article', 'over-hero-tile over-hero-kpis');
      const kpis = [
        { lbl: tr('Derrotados', 'Defeated', '击败敌人数'), val: (r.kills || 0).toLocaleString(), accent: '#ff9676' },
        { lbl: tr('Jefes', 'Bosses', '击败首领'), val: String(r.bosses || 0), accent: '#ffd166' },
        { lbl: tr('Monedas', 'Poké Coins', '获得宝可币'), val: '+' + (r.coins || 0).toLocaleString(), accent: '#ffe17d', gold: true },
        { lbl: tr('Daño total', 'Total Damage', '全队总伤害'), val: fmtCompact(totalDmg), accent: '#6ce5ff' }
      ];
      for (const k of kpis) {
        const cell = mk('div', 'over-kpi-cell');
        cell.style.setProperty('--kpi-accent', k.accent);
        cell.append(mk('span', '', k.lbl), mk('b', k.gold ? 'gold' : '', k.val));
        cC.append(cell);
      }
      heroEl.append(cA, cB, cC);
    }

    // 3. Final Squad Showcase & Active Bonds
    squadEl.replaceChildren();
    const deployed = b?.squad?.deployed || [];
    const reserves = b?.squad?.reserves || [];
    squadEl.classList.toggle('hidden', !deployed.length);
    if (deployed.length) {
      const head = mk('div', 'over-sec-head');
      const hLeft = mk('div', 'over-sec-title');
      hLeft.append(mk('h3', '', tr('Formación final y vínculos', 'Final Squad & Active Bonds', '最终阵容与激活羁绊')));
      const counts = mk('div', 'over-sec-pills');
      counts.append(mk('span', 'over-pill', `${tr('Desplegados', 'Deployed', '出战')} ${deployed.length}/${b.squad.capacity || deployed.length}`));
      if (reserves.length) counts.append(mk('span', 'over-pill muted', `${tr('Reserva', 'Bench', '备战')} ${reserves.length}`));
      const bondTotal = (b.bonds?.type?.length || 0) + (b.bonds?.class?.length || 0) + (b.bonds?.special?.length || 0);
      if (bondTotal) counts.append(mk('span', 'over-pill accent', `${tr('Vínculos', 'Bonds', '激活羁绊')} ${bondTotal}`));
      hLeft.append(counts);

      // Elemental composition bar across deployed squad
      const typeCounts = new Map();
      for (const u of deployed) for (const t of (u.types || [])) typeCounts.set(t, (typeCounts.get(t) || 0) + 1);
      const totalTypes = [...typeCounts.values()].reduce((a, c) => a + c, 0) || 1;
      const elemWrap = mk('div', 'over-elem-ribbon');
      elemWrap.title = [...typeCounts.entries()].sort((a, b2) => b2[1] - a[1]).map(([t, n]) => `${G.T(G.U?.TYPE_NAME?.[t] || t)} ×${n}`).join(' · ');
      const elemBar = mk('div', 'over-elem-bar');
      for (const [t, n] of [...typeCounts.entries()].sort((a, b2) => b2[1] - a[1])) {
        const seg = mk('span');
        seg.style.width = (n / totalTypes * 100).toFixed(2) + '%';
        seg.style.background = G.U?.TYPE_COLOR?.[t] || '#88a8cc';
        elemBar.append(seg);
      }
      elemWrap.append(mk('small', '', tr('Composición elemental', 'Elemental Mix', '阵容属性占比')), elemBar);
      head.append(hLeft, elemWrap);
      squadEl.append(head);

      // Find MVP damage
      let mvpIdx = -1, mvpDmg = 0;
      const denomDmg = totalDmg > 0 ? totalDmg : deployed.reduce((sum, u) => sum + (u.damage || 0), 0);
      deployed.forEach((u, idx) => { if ((u.damage || 0) > mvpDmg) { mvpDmg = u.damage; mvpIdx = idx; } });

      const grid = mk('div', 'over-squad-grid');
      deployed.forEach((u, idx) => {
        const card = mk('article', 'over-unit-card' + (u.isCaptain ? ' is-captain' : '') + (idx === mvpIdx && mvpDmg > 0 ? ' is-mvp' : ''));
        const tColor = G.U?.TYPE_COLOR?.[u.types?.[0]] || '#6cb4ff';
        card.style.setProperty('--u-type', tColor);
        card.style.setProperty('--u-qual', u.qualityColor || '#8aa4c8');

        const top = mk('div', 'over-unit-top');
        const leftBadge = mk('span', 'over-unit-role', u.isCaptain ? tr('★ Capitán', '★ Captain', '★ 队长') : `Q${u.quality || 1}`);
        const rightMeta = mk('span', 'over-unit-stars', '★'.repeat(Math.max(1, u.rank || 1)));
        top.append(leftBadge, rightMeta);
        if (idx === mvpIdx && mvpDmg > 0) top.append(mk('span', 'over-mvp-tag', 'MVP'));

        const mid = mk('div', 'over-unit-body');
        const art = mk('div', 'over-unit-art');
        if (G.UI?.spriteCanvas) art.append(G.UI.spriteCanvas(u.spriteDex || u.dex, 60, 54, { scale: 2, shiny: !!u.shiny, portrait: true, shadow: false }));
        const info = mk('div', 'over-unit-info');
        info.append(mk('b', 'over-unit-name', G.T(u.name) + (u.shiny ? ' ★' : '')));
        const tRow = mk('div', 'over-unit-types');
        for (const t of (u.types || [])) {
          const tp = mk('span', 'over-type-chip', G.T(G.U?.TYPE_NAME?.[t] || t));
          tp.style.background = (G.U?.TYPE_COLOR?.[t] || '#5a7ea6') + '33';
          tp.style.borderColor = (G.U?.TYPE_COLOR?.[t] || '#5a7ea6') + '88';
          tRow.append(tp);
        }
        if (u.dp != null) tRow.append(mk('span', 'over-dp-chip', 'DP ' + u.dp));
        info.append(tRow);
        const mv = u.moves?.[0];
        if (mv) {
          const mvLine = mk('div', 'over-unit-move');
          mvLine.innerHTML = (G.Icons?.html ? G.Icons.html('move:' + mv.id, 14) : '') + `<span>${G.T(mv.name)} · ${mv.evolved ? tr('Ult.', 'Ult.', '超武') : 'Lv.' + mv.lvl}</span>`;
          if (u.moves.length > 1) mvLine.append(mk('em', '', `+${u.moves.length - 1}`));
          info.append(mvLine);
        }
        mid.append(art, info);

        const share = denomDmg > 0 ? (u.damage || 0) / denomDmg * 100 : 0;
        const dmgFoot = mk('div', 'over-unit-dmg');
        const dmgRow = mk('div', 'over-unit-dmg-nums');
        dmgRow.append(mk('span', '', fmtCompact(u.damage || 0)), mk('b', '', share.toFixed(1) + '%'));
        const dmgTrack = mk('div', 'over-mini-track'), dmgFill = mk('span', 'over-mini-fill');
        dmgFill.style.width = Math.min(100, share).toFixed(1) + '%';
        dmgFill.style.background = tColor;
        dmgTrack.append(dmgFill);
        dmgFoot.append(dmgRow, dmgTrack);

        card.append(top, mid, dmgFoot);
        grid.append(card);
      });
      squadEl.append(grid);

      if (reserves.length) {
        const bench = mk('div', 'over-bench-strip');
        bench.append(mk('span', 'over-bench-label', tr('En reserva', 'Bench', '备战仓库')));
        for (const u of reserves) {
          const chip = mk('span', 'over-bench-chip');
          if (G.UI?.spriteCanvas) chip.append(G.UI.spriteCanvas(u.spriteDex || u.dex, 26, 26, { scale: 1, shiny: !!u.shiny, portrait: true, shadow: false }));
          chip.append(mk('b', '', G.T(u.name)), mk('em', '', '★'.repeat(Math.max(1, u.rank || 1))));
          bench.append(chip);
        }
        squadEl.append(bench);
      }

      // Active Bonds strip
      const spBonds = b.bonds?.special || [], tpBonds = b.bonds?.type || [], clBonds = b.bonds?.class || [];
      if (spBonds.length || tpBonds.length || clBonds.length) {
        const bWrap = mk('div', 'over-bonds-strip');
        for (const sb of spBonds) {
          const pill = mk('span', 'over-bond-pill is-special', '✦ ' + (sb.name?.[G.I18n?.lang] || sb.name?.en || sb.id));
          pill.title = sb.desc?.[G.I18n?.lang] || sb.desc?.en || '';
          bWrap.append(pill);
        }
        for (const tb of tpBonds) {
          const col = G.U?.TYPE_COLOR?.[tb.id] || '#67cfff';
          const pill = mk('span', 'over-bond-pill is-type');
          pill.style.setProperty('--bond-col', col);
          pill.append(mk('b', '', `${G.T(G.U?.TYPE_NAME?.[tb.id] || tb.id)} ${tb.tier}`), mk('small', '', tb.layers > 0 ? `${tb.layers}${tr(' cap.', ' stk', '层')}` : `×${tb.count}`));
          bWrap.append(pill);
        }
        for (const cb of clBonds) {
          const pill = mk('span', 'over-bond-pill is-class' + (cb.tier >= cb.t2 ? ' tier2' : ''));
          pill.append(mk('b', '', `${G.SquadBonds?.label?.(cb.id) || cb.id} ${cb.tier}`), mk('small', '', cb.layers > 0 ? `${cb.layers}${tr(' cap.', ' stk', '层')}` : `×${cb.count}`));
          bWrap.append(pill);
        }
        squadEl.append(bWrap);
      }
    }

    // 4. Graphical Damage Donut + Existing Interactive Meter
    if (dmgCard && dmgChart) {
      const hasDmg = !!(r.damage && r.damage.length);
      dmgCard.classList.toggle('hidden', !hasDmg);
      dmgChart.replaceChildren();
      if (hasDmg && totalDmg > 0) {
        const top5 = r.damage.slice(0, 5);
        const restVal = r.damage.slice(5).reduce((sum, x) => sum + (Number(x.damage) || 0), 0);
        const slices = top5.map(row => ({ name: damageRowName(row), value: Number(row.damage) || 0, color: damageRowColor(row) }));
        if (restVal > 0) slices.push({ name: tr('Otros', 'Others', '其他'), value: restVal, color: '#5b7296' });
        const donutBox = mk('div', 'over-donut-box');
        donutBox.innerHTML = svgDonutHtml(slices, fmtCompact(totalDmg), tr('Daño total', 'Total DMG', '总伤害'));
        const leg = mk('div', 'over-donut-legend');
        leg.append(mk('h4', '', tr('Distribución de daño', 'Damage Share', '伤害占比构成')));
        for (const sl of slices) {
          const row = mk('div', 'over-donut-row');
          const dot = mk('i'); dot.style.background = sl.color;
          const pctTxt = (sl.value / totalDmg * 100).toFixed(1) + '%';
          row.append(dot, mk('span', 'over-donut-name', sl.name), mk('b', '', pctTxt));
          leg.append(row);
        }
        dmgChart.append(donutBox, leg);
      }
    }

    // 5. Trainer Talents + Divine Grace
    talentsEl.replaceChildren();
    const talList = (b?.talents || []).map(t => {
      const def = G.TrainerTalents?.definition?.(t.id, t.enhanced);
      return def ? { ...t, def } : null;
    }).filter(Boolean);
    const divChoice = b?.divineGrace ? divineInfo(b.divineGrace) : null;
    talentsEl.classList.toggle('hidden', !isExp && !talList.length && !divChoice);
    if (isExp || talList.length || divChoice) {
      const head = mk('div', 'over-sec-head compact');
      head.append(mk('h3', '', tr('Talentos del entrenador', 'Trainer Talents', '本局潜能')), mk('span', 'over-pill', String(talList.length + (divChoice ? 1 : 0))));
      talentsEl.append(head);
      if (divChoice) {
        const divCard = mk('div', 'over-divine-chip');
        divCard.append(mk('span', 'over-divine-badge', tr('✦ Favor Divino', '✦ Divine Grace', '✦ 神眷潜能')), mk('b', '', divChoice.title), mk('small', '', divChoice.desc));
        talentsEl.append(divCard);
      }
      if (talList.length) {
        const grid = mk('div', 'over-talents-grid');
        for (const t of talList) {
          const def = t.def;
          const tier = def.tier || t.tier || 'silver';
          const accent = G.TrainerTalentsConfig?.tiers?.[tier]?.color || '#9ec5ff';
          const row = mk('article', 'over-talent-chip' + (t.enhanced ? ' enhanced' : ''));
          row.style.setProperty('--tal-accent', accent);
          const ball = mk('span', 'talent-ball ' + tier);
          if (tier === 'master') ball.append(mk('i', '', 'M'));
          const copy = mk('div', 'over-talent-copy');
          const tTop = mk('div', 'over-talent-top');
          tTop.append(mk('b', '', (G.TrainerTalents?.local ? G.TrainerTalents.local(def.name) : t.id) + (t.enhanced ? ' ✦' : '')));
          tTop.append(mk('small', '', 'Lv.' + (t.level || 1)));
          copy.append(tTop, mk('p', '', G.TrainerTalents?.local ? G.TrainerTalents.local(def.desc) : ''));
          row.append(ball, copy);
          grid.append(row);
        }
        talentsEl.append(grid);
      } else if (!divChoice) {
        talentsEl.append(mk('p', 'over-empty-note', tr('No se seleccionaron talentos en esta expedición.', 'No trainer talents were acquired in this run.', '本局未获取训练家潜能。')));
      }
    }

    // 6. Growth Fruits Visual Bar Chart & Rarity Distribution
    fruitsEl.replaceChildren();
    const fr = b?.fruits || null;
    fruitsEl.classList.toggle('hidden', !isExp && !fr);
    if (isExp) {
      const head = mk('div', 'over-sec-head compact');
      head.append(mk('h3', '', tr('Frutas de crecimiento', 'Growth Fruits', '局内果实成长')), mk('span', 'over-pill', `${fr?.totalPicks || 0} ${tr('uds.', 'picks', '枚')}`));
      fruitsEl.append(head);
      const statBars = fr ? [
        { k: 'hp', lbl: tr('Vida base', 'Base HP', '基础生命'), val: fr.base?.hp || 0, color: '#5fe08a' },
        { k: 'atk', lbl: tr('Ataque base', 'Base Atk', '基础物攻'), val: fr.base?.atk || 0, color: '#ff8a65' },
        { k: 'spa', lbl: tr('At. Esp. base', 'Base Sp.A', '基础特攻'), val: fr.base?.spa || 0, color: '#ffb74d' },
        { k: 'def', lbl: tr('Defensa base', 'Base Def', '基础物防'), val: fr.base?.defense || 0, color: '#4fc3f7' },
        { k: 'spd', lbl: tr('Def. Esp. base', 'Base Sp.D', '基础特防'), val: fr.base?.spdef || 0, color: '#80deea' },
        { k: 'crit', lbl: tr('Crítico', 'Crit Rate', '全队暴击率'), val: fr.crit || 0, color: '#ffd166' },
        { k: 'cdmg', lbl: tr('Daño crítico', 'Crit DMG', '全队暴击伤害'), val: fr.critDamage || 0, color: '#ff8da1' }
      ].filter(x => x.val > 0) : [];
      const hasAdv = !!(fr && ((fr.types?.length) || (fr.skills?.length) || (fr.slots?.length)));

      if (statBars.length) {
        const maxVal = Math.max(...statBars.map(x => x.val), 10);
        const barsBox = mk('div', 'over-fruit-bars');
        for (const sb of statBars) {
          const row = mk('div', 'over-fbar-row');
          const track = mk('div', 'over-fbar-track'), fill = mk('span', 'over-fbar-fill');
          fill.style.width = Math.max(6, Math.min(100, sb.val / maxVal * 100)).toFixed(1) + '%';
          fill.style.background = sb.color;
          track.append(fill);
          row.append(mk('span', 'over-fbar-lbl', sb.lbl), track, mk('b', 'over-fbar-val', '+' + sb.val + '%'));
          barsBox.append(row);
        }
        fruitsEl.append(barsBox);
      }

      if (hasAdv) {
        const pillsBox = mk('div', 'over-fruit-pills');
        for (const tf of (fr.types || [])) {
          const col = G.U?.TYPE_COLOR?.[tf.type] || '#9ad0ff';
          const chip = mk('span', 'over-fruit-chip');
          chip.style.setProperty('--fc', col);
          chip.append(mk('span', '', G.T(G.U?.TYPE_NAME?.[tf.type] || tf.type)), mk('b', '', '+' + tf.pct + '%'));
          pillsBox.append(chip);
        }
        for (const sf of (fr.skills || [])) {
          const chip = mk('span', 'over-fruit-chip');
          chip.style.setProperty('--fc', '#67cfff');
          chip.append(mk('span', '', G.SquadBonds?.label?.(sf.kind) || sf.kind), mk('b', '', '+' + sf.pct + '%'));
          pillsBox.append(chip);
        }
        for (const sl of (fr.slots || [])) {
          const chip = mk('span', 'over-fruit-chip');
          chip.style.setProperty('--fc', '#6de6a8');
          chip.append(mk('span', '', tr(`Puesto ${sl.slot}`, `Slot ${sl.slot}`, `${sl.slot}号位`) ), mk('b', '', '+' + sl.pct + '%'));
          pillsBox.append(chip);
        }
        fruitsEl.append(pillsBox);
      }

      // Fruit Rarity Distribution stacked bar
      const rarEntries = (G.ExpeditionGrowth?.FRUIT_RARITIES || []).map(def => ({
        tier: def.tier, color: def.color,
        label: def.name?.[G.I18n?.lang] || def.name?.en || String(def.tier),
        count: Number(fr?.rarities?.[def.tier] || 0)
      })).filter(x => x.count > 0);
      if (rarEntries.length) {
        const rTotal = rarEntries.reduce((sum, x) => sum + x.count, 0);
        const rWrap = mk('div', 'over-rarity-wrap');
        rWrap.append(mk('small', 'over-sub-label', tr('Distribución de rareza de frutas', 'Fruit Rarity Breakdown', '果实品质分布')));
        const rBar = mk('div', 'over-stack-bar slim');
        const rLeg = mk('div', 'over-stack-legend');
        for (const re of rarEntries) {
          const seg = mk('span', 'over-stack-seg');
          seg.style.width = (re.count / rTotal * 100).toFixed(2) + '%';
          seg.style.background = re.color;
          rBar.append(seg);
          const li = mk('span', 'over-leg-item');
          const dot = mk('i'); dot.style.background = re.color;
          li.append(dot, document.createTextNode(re.label + ' '), mk('b', '', '×' + re.count));
          rLeg.append(li);
        }
        rWrap.append(rBar, rLeg);
        fruitsEl.append(rWrap);
      }

      if (!statBars.length && !hasAdv) {
        fruitsEl.append(mk('p', 'over-empty-note', tr('No se recogieron frutas de crecimiento en esta partida.', 'No growth fruits were collected in this run.', '本局暂未获得成长果实。')));
      }
    }

    // 7. Held Special Items Vault with interactive preview bar
    itemsEl.replaceChildren();
    const itemList = b?.items || [];
    itemsEl.classList.toggle('hidden', !isExp && !itemList.length);
    if (isExp || itemList.length) {
      const totalItems = itemList.reduce((sum, x) => sum + (x.count || 1), 0);
      const head = mk('div', 'over-sec-head compact');
      head.append(mk('h3', '', tr('Objetos obtenidos en la partida', 'Run Special Items', '本局持有道具')), mk('span', 'over-pill', `${itemList.length}${totalItems !== itemList.length ? ' · ×' + totalItems : ''}`));
      itemsEl.append(head);
      if (itemList.length) {
        const grid = mk('div', 'over-items-grid');
        const detail = mk('div', 'over-item-preview');
        const showDetail = (entry, tileEl) => {
          grid.querySelectorAll('.over-item-tile.active').forEach(x => x.classList.remove('active'));
          if (tileEl) tileEl.classList.add('active');
          const def = G.Items?.BY?.[entry.id];
          if (!def) return;
          detail.replaceChildren();
          const dHead = mk('div', 'over-item-preview-head');
          dHead.append(mk('b', '', G.T(def.name) + (entry.count > 1 ? ' ×' + entry.count : '')));
          const tags = G.Items?.tagsOf?.(entry.id) || [];
          if (tags.length) {
            const tWrap = mk('div', 'over-item-preview-tags');
            for (const tk of tags) tWrap.append(mk('span', '', G.Items.tagLabel(tk)));
            dHead.append(tWrap);
          }
          detail.append(dHead, mk('p', '', G.T(def.desc)));
        };
        itemList.forEach((entry, idx) => {
          const def = G.Items?.BY?.[entry.id];
          if (!def) return;
          const tile = mk('button', 'over-item-tile' + (entry.boss ? ' is-boss' : ''));
          tile.type = 'button';
          tile.title = G.T(def.name) + ' · ' + G.T(def.desc);
          const ico = mk('span', 'over-item-ico');
          if (G.Icons?.html && G.Items?.icon) ico.innerHTML = G.Icons.html(G.Items.icon(entry.id), 26);
          tile.append(ico, mk('span', 'over-item-nm', G.T(def.name)));
          if (entry.count > 1) tile.append(mk('em', 'over-item-cnt', '×' + entry.count));
          tile.onmouseenter = () => showDetail(entry, tile);
          tile.onclick = () => showDetail(entry, tile);
          grid.append(tile);
          if (idx === 0) showDetail(entry, tile);
        });
        itemsEl.append(grid, detail);
      } else {
        itemsEl.append(mk('p', 'over-empty-note', tr('No se obtuvieron objetos especiales en esta expedición.', 'No special items were collected in this run.', '本局未获得特殊道具。')));
      }
    }

    return isExp;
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
    const hasExpeditionChronicle = renderOverChronicle(r, isWin);
    if(G.ExpeditionDamage){let damage=byId('over-damage');if(!damage){damage=document.createElement('section');damage.id='over-damage';$('over-stats').insertAdjacentElement('afterend',damage);}damage.hidden=!r.damage?.length;if(r.damage?.length)G.ExpeditionDamage.render(damage,{run:r.damage,battle:r.damageBattle||[],day:r.damageBattleDay||0},'result');}
    $('over-stats').innerHTML = hasExpeditionChronicle ? `
      ${r.progressExcluded ? `<p class="note" style="grid-column:1/-1">${G.T('Esta aventura no cuenta para las medallas.')}</p>` : ''}
      ${r.judge ? `<div style="grid-column:1/-1"><span>Ante Arceus</span><b class="gold">${G.U.mmss(r.judge.time)} · ${r.judge.bosses} ${r.judge.bosses === 1 ? 'legendario' : 'legendarios'}</b></div>` : ''}
      ${r.breakdown ? `<div style="grid-column:1/-1"><span>${tr('Desglose de monedas', 'Coin Breakdown', '宝可币明细')}</span><b class="gold"><span class="coin"></span> +${r.coins}</b><div style="font-size:12px;color:var(--muted)">${r.breakdown}</div></div>` : ''}
      ${r.moves && r.moves.length ? `<div style="grid-column:1/-1"><span>${tr('Movimientos del capitán', 'Captain Moves', '队长最终招式')}</span><b style="font-size:14.5px">${r.moves.map(m => `${G.Icons.html('move:' + m.id, 16)} ${G.T(m.name)} Nv.${m.lvl}`).join(' · ')}</b></div>` : ''}
      ${r.caught && r.caught.length ? `<div style="grid-column:1/-1" class="caught"><span>${G.Icons.html('shiny', 12)} Pokémon encontrados</span><div class="caught-row" id="over-caught"></div></div>` : ''}${r.homesteadTransferred && r.homesteadTransferred.length ? `<div style="grid-column:1/-1" class="caught"><span>${G.Icons.html('home', 12)} ${G.T('本局移送到宝可梦家园')}</span><div class="caught-row" id="over-homestead"></div></div>` : ''}
      ${askSupport(r) ? `<div class="support-ask" id="over-ask" style="grid-column:1/-1">
        <button class="x" type="button" aria-label="Cerrar">×</button>
        <p>${G.T('Esta versión se desarrolla sobre la obra de JPTER78 por Gugusb.')}</p>
        <p>${G.T('El juego original fue creado en solitario por JPTER78.')}</p>
        <a class="btn small gold" href="${G.Funding.url}" target="_blank" rel="noopener">${G.Icons.html('heart', 14)} ${G.T('Apoyar al autor original')}</a>
      </div>` : ''}` : `
      ${r.expedition ? `<div class="over-days-card"><span>${G.I18n.lang==='zh'?'远征天数':G.I18n.lang==='en'?'Expedition days':'Días de expedición'}</span><b>${r.expedition.day}</b></div>`:''}
      ${r.difficulty && !r.expedition ? `<div><span>Dificultad</span><b>${r.difficulty}★ · ${r.victory ? G.T('Victoria') : r.completed ? G.T('Objetivo cumplido, sin registrar') : G.T('Sin superar')}</b></div>` : ''}
      ${r.progressExcluded ? `<p class="note" style="grid-column:1/-1">${G.T('Esta aventura no cuenta para las medallas.')}</p>` : ''}
      ${r.score?`<div class="run-score-result" style="grid-column:1/-1"><span>${G.T('Puntuación de aventura')}</span><b class="gold">${r.score.total.toLocaleString()}</b><small>${G.T('Derrotas')} ${(r.score.kills||0).toLocaleString()} · ${tr('Velocidad','Speed','速清')} ${(r.score.speedClear||0).toLocaleString()} · ${G.T('Eventos')} ${(r.score.events||0).toLocaleString()} · ${tr('Botín','Loot','战利品')} ${(r.score.loot||0).toLocaleString()} · ×${r.score.multiplier}</small></div>`:''}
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
