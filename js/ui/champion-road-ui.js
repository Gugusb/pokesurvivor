/* Champion Road UI: Rules Panel, Hall of Fame modal (Personal + Family placeholder), and Dark Tide Route Bar. */
G.ChampionRoadUI = (() => {
  const L = (zh, en, es = en) => (G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'es' ? es : en);
  const T = s => (G.T ? G.T(s) : s);
  const node = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  let hallOverlay = null, hallKeyHandler = null;

  function closeHall() {
    if (hallKeyHandler) { removeEventListener('keydown', hallKeyHandler, true); hallKeyHandler = null; }
    if (hallOverlay) { hallOverlay.remove(); hallOverlay = null; }
  }

  async function openHall() {
    if (!G.ChampionRoad?.isEnabled?.()) return;
    closeHall();
    const overlay = node('div', 'cr-hall-overlay');
    overlay.id = 'cr-hall-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('translate', 'no');
    const panel = node('section', 'cr-hall-panel');
    const head = node('header', 'cr-hall-head');
    const hLeft = node('div', 'cr-hall-title');
    hLeft.append(
      node('span', 'cr-hall-eyebrow', L('✦ 冠军之路 · 赛季排行', '✦ CHAMPION ROAD · SEASON RANKING', '✦ CAMINO DEL CAMPEÓN · TEMPORADA')),
      node('h2', '', L('冠军之路荣誉殿堂', 'Champion Road Hall of Fame', 'Salón de Honor del Camino del Campeón'))
    );
    const closeBtn = node('button', 'cr-hall-close', '×');
    closeBtn.type = 'button';
    closeBtn.onclick = closeHall;
    head.append(hLeft, closeBtn);

    const tabs = node('nav', 'cr-hall-tabs');
    let activeTab = 'personal';
    const body = node('div', 'cr-hall-body');
    const seasonPill = node('span', 'cr-season-pill', L('当前赛季 ', 'Season ', 'Temporada ') + G.ChampionRoad.currentSeason());

    const tabBtns = {};
    for (const [k, label] of [
      ['personal', L('🏆 个人阶', '🏆 Personal Tier', '🏆 Clasificación Personal')],
      ['family', L('🏛️ 家族阶', '🏛️ Family Tier', '🏛️ Clasificación Familiar')]
    ]) {
      const b = node('button', 'cr-hall-tab' + (k === activeTab ? ' active' : ''), label);
      b.type = 'button';
      b.onclick = () => {
        activeTab = k;
        for (const [tk, el] of Object.entries(tabBtns)) el.classList.toggle('active', tk === k);
        renderBody();
      };
      tabBtns[k] = b;
      tabs.append(b);
    }
    tabs.append(seasonPill);

    let data = null;
    let loadErr = '';

    const localFallback = () => {
      const save = G.DB?.save;
      const sid = G.ChampionRoad.currentSeason();
      const fams = G.ChampionRoad.seasonRoster(save, sid);
      const runs = G.ChampionRoad.normalize(save).seasons?.[sid]?.runs || {};
      const totalScore = Object.values(runs).reduce((s, x) => s + (Number(x.score) || 0), 0);
      const name = G.DB?.guest ? G.T('Invitado') : (save?.name || G.DB?.user || L('训练家', 'Trainer', 'Entrenador'));
      const me = { rank: fams.length ? 1 : null, uid: 'local', name, medals: fams.length, totalScore, families: fams, title: '' };
      return { enabled: true, season: sid, personal: fams.length ? [me] : [], family: [], me, localOnly: true };
    };

    const renderBody = () => {
      body.replaceChildren();
      if (activeTab === 'family') {
        const card = node('div', 'cr-hall-placeholder');
        card.append(
          node('div', 'cr-hall-ph-ico', '🏛️'),
          node('h3', '', L('家族阶荣誉殿堂 · 即将开放', 'Family Tier Hall of Fame · Coming Soon', 'Salón Familiar · Próximamente')),
          node('p', '', L(
            '家族阶将在后续版本开放，届时将汇总全家族成员在本赛季的冠军勋章总数并角逐赛季家族榜单。',
            'The Family Tier leaderboard will open in a future update, ranking entire guilds by their combined seasonal Champion Medals.',
            'La clasificación familiar llegará en una próxima actualización para competir por el total de medallas del clan.'
          ))
        );
        body.append(card);
        return;
      }

      if (!data) {
        body.append(node('p', 'cr-hall-loading', loadErr || L('正在加载本赛季荣誉殿堂…', 'Loading seasonal Hall of Fame…', 'Cargando Salón de Honor…')));
        return;
      }

      // Personal summary banner
      const me = data.me;
      if (me) {
        const myCard = node('div', 'cr-hall-me');
        const mInfo = node('div', 'cr-hall-me-copy');
        mInfo.append(
          node('small', '', L('我的本赛季战绩 · ', 'My Season Record · ', 'Mi registro de temporada · ') + data.season),
          node('strong', '', L(`冠军勋章 ×${me.medals}`, `Champion Medals ×${me.medals}`, `Medallas de Campeón ×${me.medals}`) + (me.rank ? ` · #${me.rank}` : ''))
        );
        const mFams = node('div', 'cr-hall-fam-row');
        for (const dex of (me.families || []).slice(0, 12)) {
          const sp = node('span', 'cr-fam-chip');
          if (G.UI?.spriteCanvas && G.DEX_BY?.[dex]) sp.append(G.UI.spriteCanvas(dex, 28, 28, { scale: 1, portrait: true, shadow: false }));
          sp.title = G.DEX_BY?.[dex] ? T(G.DEX_BY[dex].name) : String(dex);
          mFams.append(sp);
        }
        if ((me.families || []).length > 12) mFams.append(node('span', 'cr-fam-more', '+' + (me.families.length - 12)));
        myCard.append(mInfo, mFams);
        body.append(myCard);
      }

      if (data.localOnly) {
        body.append(node('p', 'cr-hall-note', L('离线/游客模式仅展示本机赛季记录，联网登录可查看全服个人阶排行。', 'Offline/guest mode shows local records only. Sign in online for the global leaderboard.', 'Modo local: inicia sesión para ver el ranking global.')));
      }

      const list = data.personal || [];
      if (!list.length) {
        body.append(node('p', 'cr-hall-empty', L('本赛季尚无训练家登上荣誉殿堂，成为首位攻克冠军之路的殿堂大师吧！', 'No trainers have entered the Hall of Fame this season yet. Be the first to conquer Champion Road!', 'Aún no hay campeones esta temporada. ¡Sé el primero!')));
        return;
      }

      const table = node('div', 'cr-hall-list');
      for (const row of list) {
        const item = node('article', 'cr-hall-row' + (row.rank <= 3 ? ' top-' + row.rank : '') + (me && row.uid === me.uid ? ' is-me' : ''));
        const rankEl = node('span', 'cr-hall-rank', row.rank === 1 ? '👑 1' : row.rank === 2 ? '🥈 2' : row.rank === 3 ? '🥉 3' : '#' + row.rank);
        const ident = node('div', 'cr-hall-ident');
        ident.append(node('b', '', row.name || L('训练家', 'Trainer', 'Entrenador')));
        if (row.title) ident.append(node('small', '', row.title));
        const fams = node('div', 'cr-hall-fam-row');
        for (const dex of (row.families || []).slice(0, 8)) {
          const sp = node('span', 'cr-fam-chip');
          if (G.UI?.spriteCanvas && G.DEX_BY?.[dex]) sp.append(G.UI.spriteCanvas(dex, 24, 24, { scale: 1, portrait: true, shadow: false }));
          sp.title = G.DEX_BY?.[dex] ? T(G.DEX_BY[dex].name) : String(dex);
          fams.append(sp);
        }
        if ((row.families || []).length > 8) fams.append(node('span', 'cr-fam-more', '+' + (row.families.length - 8)));
        const scoreCol = node('div', 'cr-hall-score');
        scoreCol.append(
          node('strong', '', '🏆 ' + row.medals),
          node('small', '', L('总分 ', 'Score ', 'Pts ') + Math.round(row.totalScore || 0).toLocaleString())
        );
        item.append(rankEl, ident, fams, scoreCol);
        table.append(item);
      }
      body.append(table);
    };

    panel.append(head, tabs, body);
    overlay.append(panel);
    overlay.onclick = e => { if (e.target === overlay) closeHall(); };
    hallKeyHandler = e => { if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeHall(); } };
    addEventListener('keydown', hallKeyHandler, true);
    document.body.append(overlay);
    hallOverlay = overlay;
    renderBody();

    try {
      const remote = await G.Server?.championRoadHall?.();
      data = remote || localFallback();
    } catch (e) {
      loadErr = e?.message || '';
      data = localFallback();
    }
    if (hallOverlay === overlay) renderBody();
  }

  function rulesCard(save = G.DB?.save) {
    const cr = G.ChampionRoad;
    const sid = cr.currentSeason();
    const roster = cr.seasonRoster(save, sid);
    const card = node('section', 'prep-card cr-rules-card');

    const head = node('div', 'cr-rules-head');
    const titleWrap = node('div');
    titleWrap.append(
      node('span', 'cr-rules-kicker', L('🏆 冠军之路 · 固定难度 N8', '🏆 CHAMPION ROAD · LOCKED N8', '🏆 CAMINO DEL CAMPEÓN · N8 FIJO')),
      node('h3', '', L('黑潮与赛季规则说明', 'Dark Tide & Season Rules', 'Reglas de la Marea Oscura'))
    );
    const hallBtn = node('button', 'cr-hall-open-btn', L('🏛️ 荣誉殿堂', '🏛️ Hall of Fame', '🏛️ Salón de Honor'));
    hallBtn.type = 'button';
    hallBtn.onclick = openHall;
    head.append(titleWrap, hallBtn);
    card.append(head);

    const rules = [
      {
        ico: '🏅',
        t: L('赛季冠军阵容锁定', 'Season Roster Lock', 'Bloqueo de Temporada'),
        d: L('以 N8 为基准难度；通关后队长所属宝可梦家族获颁本赛季冠军勋章并计入荣誉殿堂，本赛季无法再次在冠军之路出战。',
          'Base difficulty is locked to N8. Winning awards a seasonal Champion Medal to the captain’s evolution family and locks that family from re-entering Champion Road this season.',
          'Dificultad base N8 fija. Al ganar, la familia del capitán recibe medalla de temporada y no puede volver a usarse esta temporada.')
      },
      {
        ico: '🌊',
        t: L('黑潮追击进度', 'Dark Tide Pursuit', 'Persecución de Marea Oscura'),
        d: L('第 1 天自由推进，第 2 天起黑潮以 100 / 140 / 150 单位/天（每周期提升）追击；非战斗日 +100（5 格），战斗清场 +20~+160（剩余 ≥65% 满额，超时 +0）。黑潮最多领先 8 格，极速清场仍可反超摆脱。',
          'Free advance on Day 1; from Day 2, Dark Tide advances at 100 / 140 / 150 units/day per cycle. Non-combat days move +100 (5 cells); combat clears move +20 to +160 (full at ≥65% time left, 0 on timeout). Tide lead caps at 8 cells so fast clears can still break free.',
          'Desde el día 2 la Marea avanza 100/140/150 por día según ciclo. Días sin combate +100; combates despejados +20 a +160 (0 si expira). La ventaja de la Marea tiene tope de 8 casillas.')
      },
      {
        ico: '🌫️',
        t: L('黑潮狂躁环境', 'Overtaken by Dark Tide', 'Sumergido en Marea Oscura'),
        d: L('被超越后战场黑雾弥漫，怪物伤害 +50/100/150%、移速 +10/30/50%、每秒静默流失 2% 当前生命（对 BOSS 生效）；战后地面经验直入自身并有 5/10/15% 掉随机道具。',
          'While overtaken, black fog blankets combat: foes gain +50/100/150% DMG, +10/30/50% SPD, and silently lose 2% current HP/s (including bosses). Ground XP is gained directly with +5/10/15% bonus item drop.',
          'Superado por la Marea: enemigos con +50/100/150% daño, +10/30/50% velocidad y −2% PS actuales/s; la EXP del suelo va directa al capitán con +5/10/15% objeto extra.')
      },
      {
        ico: '🐉',
        t: L('直面黑潮与终局决战', 'Eternatus & Finale', 'Eternatus y Batalla Final'),
        d: L('黑潮中可在休整「直面黑潮」（90s 挑战 2× 周期属性的巨型无极汰那，击败即消散黑潮；超时失 3 生命但保留其血量且仅 +1%/天恢复）。第 60 天仍在黑潮中将与阿尔宙斯双战（180s）；未被超越则 60 天后开启「共抗黑潮」圣柱决战（180s）。',
          'In Dark Tide, Rest offers "Face the Dark Tide" (90s vs colossal 2× Eternatus; win dispels Dark Tide, fail loses 3 Trainer HP while preserving Eternatus HP with +1%/day regen). Day 60 inside Dark Tide is a 180s Arceus + Eternatus dual battle; staying ahead unlocks Day 61 "Stand Against Dark Tide" with 4 Sacred Pillars (180s).',
          'En Marea Oscura puedes enfrentar a Eternatus en Descanso (90s). Día 60 en Marea = duelo doble con Arceus (180s); fuera de Marea desbloquea el día 61 con Pilares Sagrados (180s).')
      }
    ];

    const list = node('div', 'cr-rules-list');
    for (const r of rules) {
      const row = node('div', 'cr-rule-row');
      row.append(node('span', 'cr-rule-ico', r.ico));
      const copy = node('div', 'cr-rule-copy');
      copy.append(node('b', '', r.t), node('p', '', r.d));
      row.append(copy);
      list.append(row);
    }
    card.append(list);

    // Current season champion roster preview
    const rosBox = node('div', 'cr-roster-box');
    const rosHead = node('div', 'cr-roster-head');
    rosHead.append(
      node('span', '', L(`本赛季（${sid}）冠军阵容`, `Season ${sid} Champion Roster`, `Plantilla Campeona (${sid})`)),
      node('b', '', L(`${roster.length} 枚冠军勋章`, `${roster.length} Medals`, `${roster.length} medallas`))
    );
    rosBox.append(rosHead);
    if (roster.length) {
      const strip = node('div', 'cr-roster-strip');
      for (const dex of roster) {
        const m = G.DEX_BY?.[dex];
        const chip = node('span', 'cr-roster-chip');
        if (G.UI?.spriteCanvas && m) chip.append(G.UI.spriteCanvas(dex, 26, 26, { scale: 1, portrait: true, shadow: false }));
        chip.append(node('span', '', m ? T(m.name) : '#' + dex));
        strip.append(chip);
      }
      rosBox.append(strip);
    } else {
      rosBox.append(node('small', 'cr-roster-empty', L('暂未获得本赛季冠军勋章，所有宝可梦家族均可出战。', 'No seasonal Champion Medals yet — all families are eligible.', 'Sin medallas aún: todas las familias están disponibles.')));
    }
    card.append(rosBox);
    return card;
  }

  function darkTideBar(run) {
    const dt = run?.darkTide;
    if (!dt || !dt.enabled) return null;
    const cr = G.ChampionRoad;
    const cycle = G.ExpeditionRules?.cycleOf?.(Math.max(1, run.day || 1)) || run.cycle || 1;
    const speed = cr.tideSpeed(cycle);
    const overtaken = cr.isInDarkTide(run);
    const diff = dt.playerPos - dt.tidePos;
    const cellsLead = Math.round(Math.abs(diff) / cr.CELL_UNITS * 10) / 10;

    const bar = node('section', 'cr-tide-tracker' + (dt.defeated ? ' is-cleared' : overtaken ? ' is-overtaken' : ''));
    bar.id = 'cr-tide-tracker';

    const top = node('div', 'cr-tide-top');
    const left = node('div', 'cr-tide-title');
    left.append(
      node('span', 'cr-tide-badge', dt.defeated ? L('✦ 黑潮已消散', '✦ DARK TIDE DISPELLED', '✦ MAREA DISIPADA') : overtaken ? L('⚠ 已被黑潮吞噬', '⚠ OVERTAKEN BY DARK TIDE', '⚠ EN MAREA OSCURA') : L('🌊 黑潮追击进度', '🌊 DARK TIDE PURSUIT', '🌊 MAREA OSCURA')),
      node('small', 'cr-tide-speed', dt.defeated ? L('无极汰那已被击破，恢复常规环境', 'Eternatus defeated — clear skies restored', 'Eternatus derrotado') : (run.day < cr.TIDE_START_DAY - 1 ? L(`黑潮将于第 ${cr.TIDE_START_DAY} 天开始移动（${speed} 单位/天）`, `Dark Tide starts moving Day ${cr.TIDE_START_DAY} (${speed}/day)`, `La Marea avanza desde el día ${cr.TIDE_START_DAY} (${speed}/d)`) : L(`当前流速 ${speed} 单位/天（每 20 单位 = 1 格）`, `Tide speed ${speed} units/day (20 units = 1 cell)`, `Velocidad ${speed}/día (20u = 1 casilla)`)))
    );
    const right = node('div', 'cr-tide-nums');
    right.append(
      node('span', 'cr-tide-stat tide', L('黑潮 ', 'Tide ', 'Marea ') + Math.round(dt.tidePos)),
      node('span', 'cr-tide-stat player', L('玩家 ', 'You ', 'Tú ') + Math.round(dt.playerPos)),
      node('b', 'cr-tide-gap ' + (overtaken ? 'neg' : 'pos'), dt.defeated ? '✓' : (diff >= 0 ? L(`领先 +${diff} (${cellsLead}格)`, `Lead +${diff}`, `Ventaja +${diff}`) : L(`落后 ${diff} (${cellsLead}格)`, `Behind ${diff}`, `Atrás ${diff}`)))
    );
    if (!dt.defeated && dt.eternatusHpRatio < 1) {
      right.append(node('span', 'cr-tide-et-hp', L(`无极汰那 HP ${Math.round(dt.eternatusHpRatio * 100)}%`, `Eternatus ${Math.round(dt.eternatusHpRatio * 100)}%`, `Eternatus ${Math.round(dt.eternatusHpRatio * 100)}%`)));
    }
    top.append(left, right);

    // Visual 20-unit segmented track
    const maxPos = Math.max(400, dt.playerPos + 120, dt.tidePos + 120);
    const winStart = Math.max(0, Math.floor((Math.min(dt.playerPos, dt.tidePos) - 80) / 100) * 100);
    const winSpan = Math.max(400, Math.ceil((maxPos - winStart) / 100) * 100);
    const pctOf = v => Math.max(0, Math.min(100, (v - winStart) / winSpan * 100));
    const cellCount = Math.min(40, Math.max(10, Math.round(winSpan / cr.CELL_UNITS)));

    const track = node('div', 'cr-tide-track');
    track.style.setProperty('--tide-cells', String(cellCount));
    const tideFill = node('div', 'cr-tide-fill');
    tideFill.style.width = (dt.defeated ? 0 : pctOf(dt.tidePos)).toFixed(2) + '%';
    const cellsGrid = node('div', 'cr-tide-grid');
    const tideMark = node('span', 'cr-tide-marker is-tide', '🌊');
    tideMark.style.left = pctOf(dt.tidePos).toFixed(2) + '%';
    tideMark.hidden = !!dt.defeated;
    const playerMark = node('span', 'cr-tide-marker is-player', '⚡');
    playerMark.style.left = pctOf(dt.playerPos).toFixed(2) + '%';
    track.append(tideFill, cellsGrid, tideMark, playerMark);

    bar.append(top, track);
    return bar;
  }

  return { openHall, closeHall, rulesCard, darkTideBar };
})();
