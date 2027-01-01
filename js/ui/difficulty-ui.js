G.DifficultyUI = (() => {
  function decorate(el, dex) {
    for (const k of ['gold', 'emerald', 'ruby']) el.classList.toggle('victory-' + k, G.Difficulty.frame(G.DB.save, dex) === k);
  }
  function menu() {
    const s = G.DB.save, select = G.UI.$('menu-difficulty'), note = G.UI.$('difficulty-note');
    decorate(G.UI.$('menu-partner'), s.partner);
    if (!select) return;
    select.innerHTML = '';
    for (let n = 1; n <= 8; n++) {
      const option = document.createElement('option'); option.value = n;
      option.textContent = n + '★' + (n > G.Difficulty.unlocked(s) ? ' · ' + G.T('Bloqueada') : '');
      option.disabled = n > G.Difficulty.unlocked(s); select.appendChild(option);
    }
    select.value = s.difficulty.selected;
    const update = () => {
      const n=s.difficulty.selected, tier=G.LeagueRank?.view(s)?.tier||1;
      const lines=[G.T('Multiplicador de puntuación')+' ×'+G.Difficulty.scoreMultiplier(n).toFixed(2),...G.Difficulty.traits(n).map(x=>'• '+G.T(x))];
      if(tier>=4&&n<tier)lines.push('⚠ '+G.T('En R{x}+ solo suma estrellas jugar en dificultad {x}★ o superior.').replace(/\{x\}/g,tier));
      else if(tier<n&&tier<8)lines.push('★ '+G.T('Dificultad superior a tu rango R{x}: +1 ★ extra al completar.').replace(/\{x\}/g,tier));
      if (note) {
        note.style.whiteSpace='pre-line';
        note.textContent=lines.join('\n');
        note.title = G.T('Supera una dificultad para desbloquear la siguiente.');
      }
    };
    select.onchange = () => { if (G.Difficulty.select(s, +select.value)) G.DB.commit(); update(); };
    update();
  }
  const PREP_DIFF_META = [
    { star: 1, tierCls: 't-low', col: '#3fd083', hpGrowth: 1.00, dmgGrowth: 1.00, drBonus: 0, spdBase: 0.67 },
    { star: 2, tierCls: 't-low', col: '#3fd083', hpGrowth: 1.15, dmgGrowth: 1.15, drBonus: 2, spdBase: 0.67 },
    { star: 3, tierCls: 't-mid', col: '#5cb5ff', hpGrowth: 1.38, dmgGrowth: 1.30, drBonus: 6, spdBase: 0.67 },
    { star: 4, tierCls: 't-mid', col: '#5cb5ff', hpGrowth: 1.65, dmgGrowth: 1.48, drBonus: 10, spdBase: 1.00 },
    { star: 5, tierCls: 't-high', col: '#bc89ff', hpGrowth: 1.98, dmgGrowth: 1.68, drBonus: 15, spdBase: 1.00 },
    { star: 6, tierCls: 't-high', col: '#bc89ff', hpGrowth: 2.35, dmgGrowth: 1.90, drBonus: 20, spdBase: 1.00 },
    { star: 7, tierCls: 't-abyss', col: '#ff627c', hpGrowth: 2.75, dmgGrowth: 2.15, drBonus: 25, spdBase: 1.00 },
    { star: 8, tierCls: 't-abyss', col: '#ff4f73', hpGrowth: 3.20, dmgGrowth: 2.40, drBonus: 30, spdBase: 1.00 }
  ];
  const PREP_AFFIX_META = [
    { at: 2, ico: '🛡', col: '#5ce09b', title: ['Físico robusto', 'Sturdy Build', '健壮体魄'], descKey: 'Los Pokémon se vuelven más robustos.' },
    { at: 3, ico: '⚔', col: '#ff9e59', title: ['Ofensiva feroz', 'Fierce Assault', '凶猛攻势'], descKey: 'Los Pokémon se vuelven más feroces.' },
    { at: 4, ico: '💨', col: '#62c4ff', title: ['Paso ágil', 'Swift Stride', '迅捷身法'], descKey: 'Los Pokémon se vuelven más ágiles.' },
    { at: 5, ico: '🎯', col: '#c28fff', title: ['Cerco táctico', 'Encirclement', '合围战术'], descKey: 'Los Pokémon tienden a rodearte.' },
    { at: 5, ico: '🐾', col: '#a4a8ff', title: ['Manadas mixtas', 'Diverse Swarms', '多族群落'], descKey: 'Aparecen más variedades de Pokémon.' },
    { at: 6, ico: '👑', col: '#ffcf5c', title: ['Refuerzos élite', 'Elite Surge', '精英增援'], descKey: 'Aparecen más Pokémon de élite.' },
    { at: 7, ico: '☣', col: '#ff6b8b', title: ['Contaminación', 'Corruption', '污染侵蚀'], descKey: 'Pueden aparecer mejoras contaminadas.', wide: true },
    { at: 8, ico: '🪨', col: '#ff4f73', title: ['Resistencia creciente', 'Rising Resistance', '递增抗性'], descKey: 'Los Pokémon obtienen resistencia que aumenta gradualmente.', wide: true }
  ];
  function prepCard(onChange, uiState) {
    const s = G.DB.save;
    const unlocked = G.Difficulty.unlocked(s);
    const tier = G.LeagueRank?.view(s)?.tier || 1;
    const selected = s.difficulty.selected;
    const L = (es, en, zh) => G.I18n.lang === 'zh' ? zh : G.I18n.lang === 'en' ? en : es;
    let previewStar = uiState?.previewDiff && uiState.previewDiff >= 1 && uiState.previewDiff <= 8 ? uiState.previewDiff : selected;

    const section = document.createElement('section');
    section.className = 'journey-prep-card prep-v2-card prep-diff-card';

    const head = document.createElement('div');
    head.className = 'prep-diff-head';
    const titleEl = document.createElement('h3');
    titleEl.textContent = '🔥 ' + L('Dificultad y modificadores', 'Difficulty & Affixes', '挑战难度与词条');
    const headRight = document.createElement('div');
    headRight.className = 'prep-diff-head-right';
    const rankPill = document.createElement('span');
    if (tier >= 4 && selected < tier) {
      rankPill.className = 'rank-bonus-pill warn';
      rankPill.textContent = L(`⚠ Bajo R${tier}: sin estrellas`, `⚠ Below R${tier}: no ★`, `⚠ 低于 R${tier}：不加星`);
    } else if (tier < selected && tier < 8) {
      rankPill.className = 'rank-bonus-pill extra';
      rankPill.textContent = L(`★ Sobre R${tier}: +1★ extra`, `★ Above R${tier}: +1★ bonus`, `★ 高于 R${tier}：通关额外 +1★`);
    } else {
      rankPill.className = 'rank-bonus-pill';
      rankPill.textContent = L(`Alineado R${tier}`, `Matches R${tier}`, `匹配段位 R${tier}`);
    }
    const multPill = document.createElement('span');
    multPill.className = 'prep-diff-mult';
    multPill.setAttribute('translate', 'no');
    multPill.textContent = L('Puntuación', 'Score', '得分倍率') + ' ×' + G.Difficulty.scoreMultiplier(selected).toFixed(2);
    headRight.append(rankPill, multPill);
    head.append(titleEl, headRight);
    section.appendChild(head);

    const grid = document.createElement('div');
    grid.className = 'diff-strip prep-diff-grid';
    for (let n = 1; n <= 8; n++) {
      const meta = PREP_DIFF_META[n - 1];
      const locked = n > unlocked;
      const mult = G.Difficulty.scoreMultiplier(n);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `diff-tile prep-diff-btn ${meta.tierCls}`
        + (n === selected ? ' selected on' : '')
        + (n === previewStar ? ' previewing' : '')
        + (locked ? ' locked' : '')
        + (!locked && tier < n && tier < 8 ? ' bonus' : '')
        + (!locked && tier >= 4 && n < tier ? ' low-rank' : '');
      b.dataset.diff = String(n);
      b.title = locked
        ? L(`Vista previa ${n}★ (supera ${n - 1}★ para desbloquear)`, `Preview ${n}★ affixes (clear ${n - 1}★ to unlock)`, `点击预览 ${n}★ 词条（通关 ${n - 1}★ 后解锁）`)
        : L(`Seleccionar dificultad ${n}★`, `Select ${n}★ difficulty`, `选择 ${n}★ 难度`);
      const multTxt = '×' + (mult >= 10 ? '10' : mult.toFixed(1));
      b.innerHTML = `<b translate="no">${n}★</b><small translate="no">${multTxt}</small>`;
      b.onclick = () => {
        if (uiState) uiState.previewDiff = n;
        if (!locked && G.Difficulty.select(s, n)) {
          G.DB.commit();
          G.Audio?.sfx?.('select');
          onChange?.();
        } else {
          G.Audio?.sfx?.('select');
          onChange?.();
        }
      };
      grid.appendChild(b);
    }
    section.appendChild(grid);

    // 保留隐藏同步 select 以兼容脚本选择器与无障碍访问
    const select = document.createElement('select');
    select.id = 'menu-difficulty';
    select.className = 'sr-only';
    select.setAttribute('aria-label', G.T('Dificultad'));
    for (let n = 1; n <= 8; n++) {
      const o = document.createElement('option');
      o.value = n;
      o.textContent = n + '★';
      o.disabled = n > unlocked;
      select.appendChild(o);
    }
    select.value = selected;
    select.onchange = () => {
      if (uiState) uiState.previewDiff = +select.value;
      if (G.Difficulty.select(s, +select.value)) { G.DB.commit(); onChange?.(); }
    };
    section.appendChild(select);

    // 4 项可视化威胁仪表（生命成长 / 伤害成长 / 额外减伤 / 移速）
    const viewMeta = PREP_DIFF_META[previewStar - 1];
    const prof = G.Difficulty?.expeditionProfile?.(previewStar);
    const hpGrowth = Number(prof?.hpGrowthMul) || viewMeta.hpGrowth;
    const dmgGrowth = Number(prof?.dmgGrowthMul) || viewMeta.dmgGrowth;
    const drPct = Math.round((Number(prof?.damageReduction) || (viewMeta.drBonus / 100)) * 100);
    const hpPct = Math.min(100, Math.round((hpGrowth / 3.2) * 100));
    const dmgPct = Math.min(100, Math.round((dmgGrowth / 2.4) * 100));
    const drBarPct = Math.min(100, Math.round((drPct / 30) * 100));
    const spdPct = viewMeta.spdBase >= 1 ? (previewStar >= 7 ? 100 : 84) : 52;
    const meters = document.createElement('div');
    meters.className = 'threat-meters';
    meters.innerHTML = `
      <div class="t-meter">
        <div class="t-meter-head"><span>🛡 ${L('Crecim. PS', 'Enemy HP', '敌方生命成长')}</span><b translate="no">×${hpGrowth.toFixed(2)}</b></div>
        <div class="t-track"><div class="t-fill hp" style="width:${hpPct}%"></div></div>
      </div>
      <div class="t-meter">
        <div class="t-meter-head"><span>⚔ ${L('Crecim. daño', 'Enemy DMG', '敌方伤害成长')}</span><b translate="no">×${dmgGrowth.toFixed(2)}</b></div>
        <div class="t-track"><div class="t-fill dmg" style="width:${dmgPct}%"></div></div>
      </div>
      <div class="t-meter">
        <div class="t-meter-head"><span>💠 ${L('Reducción daño', 'Enemy DR', '敌方伤害减免')}</span><b translate="no">+${drPct}%</b></div>
        <div class="t-track"><div class="t-fill dr" style="width:${drBarPct}%"></div></div>
      </div>
      <div class="t-meter">
        <div class="t-meter-head"><span>💨 ${L('Vel. enemiga', 'Enemy SPD', '敌方移动速度')}</span><b>${viewMeta.spdBase >= 1 ? L('Completa', 'Full', '全速') : L('Moderada', 'Reduced', '缓速')}</b></div>
        <div class="t-track"><div class="t-fill spd" style="width:${spdPct}%"></div></div>
      </div>
    `;
    section.appendChild(meters);

    // 完整难度词条徽章墙（本级新增置顶 + NEW 标签）
    const isLockedPreview = previewStar > unlocked;
    const activeAffixes = PREP_AFFIX_META.filter(a => a.at <= previewStar).reverse();
    const affixBox = document.createElement('div');
    affixBox.id = 'difficulty-note';
    affixBox.className = 'affix-box';
    affixBox.style.setProperty('--preview-col', viewMeta.col);

    const affixHead = document.createElement('div');
    affixHead.className = 'affix-box-head';
    const affixTitle = document.createElement('b');
    affixTitle.innerHTML = `<span style="color:${viewMeta.col}">●</span> ${previewStar}★ ${L('Modificadores activos', 'Active Affixes', '生效词条')}`;
    const affixSub = document.createElement('small');
    if (isLockedPreview) {
      affixSub.style.color = '#ffd46a';
      affixSub.textContent = `🔒 ${L(`Vista previa (supera ${previewStar - 1}★)`, `Locked preview (clear ${previewStar - 1}★)`, `预览未解锁词条（通关 ${previewStar - 1}★ 解锁）`)}`;
    } else {
      affixSub.textContent = activeAffixes.length
        ? L(`${activeAffixes.length} modificadores activos`, `${activeAffixes.length} active affixes`, `累计生效 ${activeAffixes.length} 项词条`)
        : L('Sin modificadores negativos', 'No extra affixes', '无额外负面词条');
    }
    affixHead.append(affixTitle, affixSub);
    affixBox.appendChild(affixHead);

    const affixList = document.createElement('div');
    affixList.className = 'affix-list';
    if (!activeAffixes.length) {
      const safe = document.createElement('div');
      safe.className = 'affix-chip is-safe';
      safe.style.setProperty('--ac', '#5ce09b');
      safe.innerHTML = `
        <span class="affix-ico">🌿</span>
        <div class="affix-body">
          <div class="affix-title">${L('Dificultad estándar (sin modificadores)', 'Standard Expedition (no extra affixes)', '标准远征难度（无额外敌方强化词条）')}</div>
          <div class="affix-desc">${L('Los atributos enemigos están en nivel inicial; ideal para probar capitanes y sinergias.', 'Enemy HP and damage stay at entry tier—ideal for testing captains and bond builds.', '敌方基础生命与伤害处于入门档，适合熟悉远征路线、验证新队长与羁绊构筑。')}</div>
        </div>
      `;
      affixList.appendChild(safe);
    } else {
      for (const a of activeAffixes) {
        const isNew = a.at === previewStar;
        const chip = document.createElement('div');
        chip.className = `affix-chip${isNew ? ' is-new' : ''}${a.wide ? ' is-wide' : ''}`;
        chip.style.setProperty('--ac', a.col);
        const ico = document.createElement('span');
        ico.className = 'affix-ico';
        ico.textContent = a.ico;
        const body = document.createElement('div');
        body.className = 'affix-body';
        const tRow = document.createElement('div');
        tRow.className = 'affix-title';
        const tName = document.createElement('span');
        tName.textContent = L(a.title[0], a.title[1], a.title[2]);
        const tAt = document.createElement('span');
        tAt.className = 'affix-at';
        tAt.setAttribute('translate', 'no');
        tAt.textContent = a.at + '★';
        tRow.append(tName, tAt);
        if (isNew) {
          const newTag = document.createElement('span');
          newTag.className = 'affix-new-tag';
          newTag.textContent = 'NEW';
          tRow.appendChild(newTag);
        }
        const desc = document.createElement('div');
        desc.className = 'affix-desc';
        desc.textContent = G.T(a.descKey);
        body.append(tRow, desc);
        chip.append(ico, body);
        affixList.appendChild(chip);
      }
    }
    affixBox.appendChild(affixList);
    section.appendChild(affixBox);

    return section;
  }
  function detail(parent, dex) {
    const section = document.createElement('section'); section.className = 'difficulty-record';
    const rows = G.DB.save.difficultyRecords[dex] || {};
    const count = Array.from({length:8},(_,i)=>rows[i+1]?.won).filter(Boolean).length;
    section.classList.toggle('complete',count===8);
    const head = document.createElement('div'); head.className = 'difficulty-record-head';
    const heading = document.createElement('h4'); heading.textContent = G.T('Medallas de dificultad'); head.appendChild(heading);
    const total = document.createElement('span'); total.className = 'difficulty-medal-count'; total.textContent = count + ' / 8';
    total.title = G.T('Medallas conseguidas'); total.setAttribute('aria-label',G.T('Medallas conseguidas')+': '+count+' / 8');
    head.appendChild(total);section.appendChild(head);
    const medals = document.createElement('div'); medals.className = 'difficulty-medals';
    for (let n = 1; n <= 8; n++) {
      const r = rows[n], badge = document.createElement('span');
      badge.className = 'difficulty-medal tier-' + n + (r?.won ? ' won' : '');
      badge.innerHTML = medalArt(n) + '<span class="difficulty-medal-stars">'+n+'<span aria-hidden="true"> ★</span></span>' +
        '<small class="difficulty-medal-state">'+(r?.won?'<span aria-hidden="true">✓ </span>':'')+G.T(r?.won?'Conseguida':'Sin superar')+'</small>';
      badge.title = n + '★ · ' + G.T(r?.won ? 'Victoria' : 'Sin superar') + (r ? ' · ' + G.U.mmss(r.best) : '');
      badge.setAttribute('role','img');badge.setAttribute('aria-label', badge.title);badge.tabIndex=0;medals.appendChild(badge);
    }
    section.appendChild(medals);
    const best = G.Difficulty.highest(G.DB.save, dex), text = document.createElement('p'); text.className = 'note';
    text.textContent = best ? G.T('Récord en la dificultad más alta') + ': ' + best.stars + '★ · ' + G.U.mmss(best.best) : G.T('Sin récord de dificultad');
    section.appendChild(text);
    const hint = document.createElement('p'); hint.className = 'note';
    hint.textContent = G.T('Las victorias mejoran el marco de la Pokédex.');
    section.appendChild(hint); parent.appendChild(section);
  }
  function medalArt(n) {
    const numeral=['I','II','III','IV','V','VI','VII','VIII'][n-1];
    return '<svg class="difficulty-medal-art" viewBox="0 0 80 88" aria-hidden="true" focusable="false">'+
      '<path class="medal-ribbon-shadow" d="M18 3h16l11 26-16 9L14 11zm28 0h16l4 8-15 27-16-9z"/>'+
      '<path class="medal-ribbon" d="M22 4h10l11 26-11 5L18 10zm26 0h10l4 6-14 25-11-5z"/>'+
      '<path class="medal-ribbon-stripe" d="m25 4 13 29 4-2L29 4zm26 0L38 31l4 2L55 4z"/>'+
      '<path class="medal-edge" d="M29 21h22l16 16v23L51 76H29L13 60V37z"/>'+
      '<path class="medal-bevel-light" d="M29 21h22l16 16-6 3-13-13H32L19 40l-6-3z"/>'+
      '<path class="medal-bevel-dark" d="m13 60 6-3 13 13h16l13-13 6 3-16 16H29z"/>'+
      '<path class="medal-face" d="M32 28h16l12 12v17L48 69H32L20 57V40z"/>'+
      '<path class="medal-engraving" d="M32 31h16l9 10v15l-10 10H33L23 56V41z"/>'+
      '<g class="medal-laurel" fill="none" stroke-width="1.5" stroke-linecap="square">'+
      '<path d="M29 61q-11-11-3-23m-2 15-4-2m4-3-4-4m5 0-2-5m28 22q11-11 3-23m2 15 4-2m-4-3 4-4m-5 0 2-5"/></g>'+
      '<path class="medal-star" d="m40 32 2 4 5 1-4 3 1 5-4-2-4 2 1-5-4-3 5-1z"/>'+
      '<text class="medal-numeral" x="40" y="59" text-anchor="middle">'+numeral+'</text>'+
      '<path class="medal-glint" d="m20 29 2-5 2 5 5 2-5 2-2 5-2-5-5-2z"/>'+
      '</svg>';
  }
  G.I18n.add({
    'Dificultad': 'Difficulty', 'Bloqueada': 'Locked', 'Las estrellas más altas son más difíciles.': 'Higher stars are more difficult.',
    'Dificultad superada': 'Difficulty cleared', 'Victoria': 'Victory', 'Sin superar': 'Not cleared',
    'Medallas de dificultad': 'Difficulty medals', 'Medallas conseguidas': 'Medals earned', 'Conseguida': 'Earned', 'Récord en la dificultad más alta': 'Best time at highest attempted difficulty',
    'Sin récord de dificultad': 'No difficulty record yet', 'Limitada por el desbloqueo del equipo': 'Limited by the team’s shared unlocks',
    'Velocidad de juego': 'Game speed', 'Velocidad: 1×': 'Speed: 1×', 'En grupo, sólo el anfitrión cambia la velocidad.': 'In co-op, only the host changes speed.',
    'Supera una dificultad para desbloquear la siguiente.': 'Clear a difficulty to unlock the next one.',
    'Las victorias mejoran el marco de la Pokédex.': 'Victories improve the Pokédex frame.',
    'En R{x}+ solo suma estrellas jugar en dificultad {x}★ o superior.': 'At R{x}+, only {x}★+ difficulty awards League stars.',
    'Dificultad superior a tu rango R{x}: +1 ★ extra al completar.': 'Difficulty above your R{x} rank: +1 extra ★ on clear.'
  });
  G.I18n.addChinese({
    'Dificultad': '难度', 'Bloqueada': '未解锁', 'Las estrellas más altas son más difíciles.': '星级越高，挑战越难。',
    'Dificultad superada': '难度通关', 'Victoria': '胜利', 'Sin superar': '未通关',
    'Medallas de dificultad': '难度奖牌', 'Medallas conseguidas': '已获得奖牌', 'Conseguida': '已获得', 'Récord en la dificultad más alta': '挑战过的最高难度纪录',
    'Sin récord de dificultad': '暂无难度纪录', 'Limitada por el desbloqueo del equipo': '受全队共同解锁进度限制',
    'Velocidad de juego': '游戏速度', 'Velocidad: 1×': '游戏速度：1×', 'En grupo, sólo el anfitrión cambia la velocidad.': '联机速度由房主统一设置。',
    'Supera una dificultad para desbloquear la siguiente.': '通关一个难度后解锁下一个难度。',
    'Las victorias mejoran el marco de la Pokédex.': '胜利会提升图鉴边框。',
    'En R{x}+ solo suma estrellas jugar en dificultad {x}★ o superior.': '当前段位 R{x}，只有挑战 {x}★ 及以上难度才会在结算时加分。',
    'Dificultad superior a tu rango R{x}: +1 ★ extra al completar.': '难度高于当前段位 R{x}：远征通关后额外 +1 ★。'
  });
  return { menu, prepCard, detail, decorate };
})();
