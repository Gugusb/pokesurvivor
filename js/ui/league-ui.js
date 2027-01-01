/* ============ league-ui.js — 3D League Sanctuary Hub for poookmooon (v0.43.0-alpha.216+) ============
 * Bridges the procedural 3D League Sanctuary diorama (outputs/pokemon-league.html?embed=1)
 * with the latest expedition gameplay, Homestead, Nobility, Mailbox, Mystery Shop, Namecard,
 * Black Tide Rankings, Pokédex, and all native hub sub-UIs.
 */
G.LeagueUI = (() => {
  const $ = id => document.getElementById(id);
  const CHANNEL = 'pokesurvivor-league';

  const ROUTES = {
    'scr-menu': null,
    'scr-journey': 'expedition',
    'scr-dex': 'pokemon',
    'scr-homestead': 'pokemon',
    'scr-upgrades': 'draw',
    'scr-gacha': 'draw',
    'scr-exchange': 'draw',
    'scr-nursery': 'eggs',
    'scr-nobility': 'trophy',
    'scr-rank': 'trophy',
    'scr-offline': 'trophy',
    'scr-goals': 'trophy',
    'scr-mail': 'mail',
    'scr-friends': 'mail',
    'scr-nick': 'mail',
    'scr-lobby': 'expedition',
    'scr-profile': 'pokemon',
    'scr-news': 'tasks',
    'scr-support': 'tasks',
    'scr-mod': 'tasks',
    'scr-settings': 'settings',
    'scr-legal': 'settings'
  };

  const TEXT = {
    title: ['Sede de la Liga', 'League Sanctuary', '宝可梦联盟总部'],
    consoleKicker: ['CONSOLA DE EXPEDICIÓN', 'EXPEDITION COMMAND', 'EXPEDITION COMMAND · 远征指挥台'],
    captainKicker: ['CAPITÁN ACTIVO', 'ACTIVE CAPTAIN', 'ACTIVE CAPTAIN · 出战队长'],
    play: ['Comenzar expedición', 'Begin Expedition', '开始远征'],
    playSub: ['60 días · Jefes y vínculos', '60-day route · Bosses & bonds', '60天远征 · 羁绊与首领'],
    dex: ['Pokédex', 'Pokédex', '宝可梦图鉴'],
    homestead: ['Hogar Pokémon', 'Homestead', '宝可梦家园'],
    nobility: ['Nobleza', 'Nobility', '联盟爵位'],
    mail: ['Correo', 'Mailbox', '联盟邮箱'],
    upgrades: ['Paquetes de cartas', 'Card Packs', '游戏卡包'],
    upgradesSub: ['Cartas permanentes y suministros', 'Permanent perks & supplies', '长征卡包与道具池'],
    gacha: ['Gacha Pokémon', 'Pokémon Gacha', '宝可梦扭蛋'],
    gachaSub: ['9 regiones · Shinies', '9 regions · Shinies', '9大世代 · 异色抽取'],
    'ability-gacha': ['Gacha de habilidad', 'Ability Gacha', '特性扭蛋'],
    'ability-gachaSub': ['Medallas y Z manual', 'Medals & manual Z', '特性勋章与主动Z'],
    exchange: ['Tienda misteriosa', 'Mystery Shop', '神秘商店'],
    exchangeSub: ['Ofertas cada 12 h', '12h offers & sharing', '12小时特惠与好友共享'],
    namecard: ['Tarjeta de jugador', 'Namecard', '训练家名片'],
    namecardSub: ['Avatar, marco y título', 'Avatar, frame & title', '头像 · 边框 · 称号'],
    goals: ['Misiones y logros', 'Quests & Medals', '任务成就'],
    goalsSub: ['Encargos y medallas', 'Commissions & medals', '委托与成就奖励'],
    offline: ['Ingresos pasivos', 'Offline Income', '挂机收益'],
    nursery: ['Guardería', 'Egg Nursery', '联盟孵蛋屋'],
    friends: ['Amigos', 'Friends', '同行好友'],
    rank: ['Ranking', 'Rankings', '荣耀排行榜'],
    rankSub: ['Temporada Marea Oscura', 'Black Tide Season', '黑潮赛季三榜'],
    settings: ['Ajustes', 'Settings', '系统设置'],
    settingsSub: ['Sonido, pantalla y parque', 'Audio, display & park', '音画 · 存档 · 园区'],
    environment: ['Parque de la Liga', 'League Park', '联盟园区'],
    season: ['Estación', 'Season', '季节'],
    time: ['Hora del día', 'Time of day', '时段'],
    seasonAuto: ['Estaciones por hora local', 'Local-time seasons', '跟随本地时间换季'],
    timeAuto: ['Día y noche por hora local', 'Local-time daylight', '跟随本地时间昼夜'],
    autoShort: ['Auto', 'Auto', '自动时序'],
    blur: ['Profundidad de campo', 'Depth of field', '景深虚化'],
    spring: ['Primavera', 'Spring', '春'],
    summer: ['Verano', 'Summer', '夏'],
    autumn: ['Otoño', 'Autumn', '秋'],
    winter: ['Invierno', 'Winter', '冬'],
    dawn: ['Amanecer', 'Dawn', '清晨'],
    day: ['Día', 'Day', '白天'],
    dusk: ['Atardecer', 'Dusk', '黄昏'],
    night: ['Noche', 'Night', '夜晚'],
    help: ['Guía de cámara', 'Camera Guide', '3D 视角指南'],
    helpText: [
      'Arrastra para girar · Rueda para acercar · Toca Pokémon · 1–4 estación · 5–8 hora · Esc volver',
      'Drag to orbit · Scroll to zoom · Tap Pokémon · 1–4 season · 5–8 time · Esc back',
      '拖动旋转 · 滚轮缩放 · 点击宝可梦互动 · 1–4 换季 · 5–8 换时 · Esc 返回'
    ],
    clockHelp: [
      '00:00 inicia en primavera y día. Cambia cada 10 min (estación) y 2 min (día/noche).',
      'Starts in spring & day at local midnight. Rotates every 10m (season) and 2m (day/night).',
      '本地 00:00 起始为春/白天；每 10 分钟换季，每 2 分钟昼夜交替。'
    ],
    back: ['Volver a la sede', 'Back to Sanctuary', '返回联盟总部'],
    focus_home: ['Sede de la Liga · Vista general', 'League Sanctuary · Overview', '宝可梦联盟总部 · 全景'],
    focus_expedition: ['Portal de expedición · Preparación', 'Expedition Portal · Loadout', '远征传送门 · 战前整备'],
    focus_pokemon: ['Terraza Pokémon · Colección y hogar', 'Pokémon Terrace · Dex & Home', '宝可梦露台 · 图鉴与家园'],
    focus_draw: ['Pabellón de cápsulas · Invocación y tienda', 'Capsule Pavilion · Gacha & Shop', '星愿扭蛋台 · 抽卡与商店'],
    focus_eggs: ['Invernadero · Guardería', 'Greenhouse · Egg Nursery', '孵蛋温室 · 精灵蛋照料'],
    focus_trophy: ['Salón del Honor · Rango y clasificación', 'Hall of Honor · Rank & Nobility', '荣耀殿堂 · 爵位与排行'],
    focus_tasks: ['Tablón de la Liga · Misiones y avisos', 'League Bulletin · Quests & News', '联盟布告栏 · 委托与公告'],
    focus_mail: ['Buzón de la ribera · Correo y amigos', 'Riverside Mailbox · Mail & Friends', '河畔红邮筒 · 邮箱与好友'],
    focus_settings: ['Reloj del parque · Ajustes', 'Park Clockwork · Settings', '园区时序 · 系统设置']
  };

  const SEASON_ICONS = ['🌸', '🌿', '🍁', '❄️'];
  const TIME_ICONS = ['🌅', '☀️', '🌇', '🌙'];
  const FOCUS_ICONS = {
    home: '🏛️',
    expedition: '🌀',
    pokemon: '📖',
    draw: '🎰',
    eggs: '🥚',
    trophy: '🏆',
    tasks: '📋',
    mail: '📮',
    settings: '⚙️'
  };

  const tr = key => (TEXT[key] || [key, key, key])[G.I18n.lang === 'zh' ? 2 : G.I18n.lang === 'en' ? 1 : 0];
  G.I18n.add({ 'Parque de la Liga': 'League Park' });
  G.I18n.addChinese({ 'Parque de la Liga': '联盟园区' });

  let initialized = false, frame = null, ready = false, active = false, current = null, lastFocus = null, failed = false, timeout;
  let splashActive = false, enterTimer = 0, loadingEl = null;
  const order = [], environment = { season: 0, time: 1, seasonAuto: true, timeAuto: true, blur: 1, night: false };
  let envBar, focusCard;

  const visible = id => $(id) && !$(id).classList.contains('hidden');
  const PRE_MENU_SCREENS = ['boot', 'tap-start', 'scr-login', 'scr-recover', 'scr-test', 'scr-result', 'scr-starters'];
  const isPreMenuOpen = () => PRE_MENU_SCREENS.some(visible);

  /** #scr-journey is a 3D Hub screen ONLY during pre-run preparation (before locking/departing into gen-roll or route). */
  function isHubScreen(id) {
    if (!id || !(id in ROUTES) || !visible(id)) return false;
    if (id === 'scr-journey') {
      const box = $('journey-content');
      if (!box) return false;
      if (box.classList.contains('gen-roll-shell') || box.classList.contains('route-room') ||
          box.classList.contains('shop-room') || box.classList.contains('training-room') ||
          box.classList.contains('event-room') || box.classList.contains('battle-loot-box')) return false;
      return box.classList.contains('journey-prep-shell') || !!box.querySelector('.journey-prep');
    }
    return true;
  }

  function send(type, data = {}) {
    if (ready && frame?.contentWindow) {
      frame.contentWindow.postMessage({ channel: CHANNEL, type, ...data }, location.origin === 'null' ? '*' : location.origin);
    }
  }

  function focusFor(id) {
    if (id === 'scr-goals') {
      const tabs = $('goals-tabs');
      if (tabs?.querySelector('[data-tab="missions"].on')) return 'tasks';
      if (tabs?.querySelector('[data-tab="profile"].on')) return 'pokemon';
      return 'trophy';
    }
    return ROUTES[id];
  }

  function back() {
    if (!active || !current || current === 'scr-menu') return;
    if ($('pull-fx') && !$('pull-fx').classList.contains('hidden')) return;
    if (document.querySelector('.nc-overlay, .pool-modal-overlay, .cr-hall-overlay')) return;
    if (current === 'scr-journey') {
      const backBtn = $('journey-content')?.querySelector('.journey-prep-actions .prep-btn.ghost, .journey-actions .btn:not(.gold)');
      if (backBtn && !backBtn.disabled) { backBtn.click(); return; }
    }
    const button = $(current)?.querySelector('[data-back],#homestead-close,#nobility-close,#mail-close,.dex-top-actions button,#set-close,#news-close,#nursery-back,#prof-close,#nick-later,#offline-close,#mod-back,#sup-close,#legal-close,#lobby-menu');
    if (button && !button.disabled) button.click();
    else G.MenuUI.open();
  }

  function ensureFrame() {
    if (frame) return;
    const world = document.createElement('div');
    world.id = 'league-world';
    frame = document.createElement('iframe');
    frame.id = 'league-scene';
    frame.title = tr('title');
    frame.allow = 'fullscreen';
    const css = document.querySelector('link[href*="css/style.css"]');
    const root = new URL('../', css ? css.href : location.href);
    frame.src = new URL('outputs/pokemon-league.html?embed=1&v=0.43.0-alpha.217', root).href;
    world.append(frame);
    document.body.insertBefore(world, document.body.firstChild);
    timeout = setTimeout(() => {
      if (!ready) {
        failed = true;
        document.body.classList.add('league-unavailable');
        document.body.style.setProperty('--league-share', '0%');
        $(current)?.removeAttribute('inert');
      }
    }, 12000);
  }

  function updateHudChrome() {
    if (!envBar || !focusCard) return;
    const fk = lastFocus || 'home';
    const seasonKeys = ['spring', 'summer', 'autumn', 'winter'];
    const timeKeys = ['dawn', 'day', 'dusk', 'night'];
    const sIdx = environment.season || 0;
    const tIdx = environment.time ?? 1;

    const titleEl = envBar.querySelector('.league-env-title');
    if (titleEl) titleEl.textContent = tr('title');

    const sBtn = envBar.querySelector('[data-env="season"]');
    if (sBtn) sBtn.innerHTML = `<i>${SEASON_ICONS[sIdx]}</i><span>${tr(seasonKeys[sIdx])}</span>`;

    const tBtn = envBar.querySelector('[data-env="time"]');
    if (tBtn) tBtn.innerHTML = `<i>${TIME_ICONS[tIdx]}</i><span>${tr(timeKeys[tIdx])}</span>`;

    const aBtn = envBar.querySelector('[data-env="auto"]');
    const autoOn = !!(environment.seasonAuto && environment.timeAuto);
    if (aBtn) {
      aBtn.classList.toggle('on', autoOn);
      aBtn.setAttribute('aria-pressed', String(autoOn));
      aBtn.innerHTML = `<i>🕒</i><span>${tr('autoShort')}</span>`;
    }

    const fIcon = focusCard.querySelector('.league-focus-ico');
    const fTitle = focusCard.querySelector('.league-focus-text b');
    const fSub = focusCard.querySelector('.league-focus-text small');
    const fBack = focusCard.querySelector('.league-focus-back span');
    const parts = tr('focus_' + fk).split(' · ');
    if (fIcon) fIcon.textContent = FOCUS_ICONS[fk] || '🏛️';
    if (fTitle) fTitle.textContent = parts[0] || tr('title');
    if (fSub) fSub.textContent = parts[1] || '';
    if (fBack) fBack.textContent = tr('back');
  }

  function setCurrent(id) {
    const key = focusFor(id);
    if (current === id) {
      if (key !== lastFocus) {
        lastFocus = key;
        send('focus', { key });
        updateHudChrome();
      }
      return;
    }
    current = id;
    lastFocus = key;
    document.body.dataset.leagueView = id === 'scr-menu' ? 'home' : 'detail';
    document.body.dataset.leagueScreen = id;
    document.body.dataset.leagueFocus = key || 'home';
    for (const name of Object.keys(ROUTES)) {
      const el = $(name);
      if (!el) continue;
      const on = name === id;
      el.classList.toggle('league-current', on);
      el.inert = !on;
      if (on) el.style.opacity = '1';
    }
    if (!ready || failed) {
      document.body.style.setProperty('--league-share', failed ? '0%' : (id === 'scr-menu' ? 62 : 35) + '%');
    }
    send('focus', { key: lastFocus });
    refreshNotices();
    updateHudChrome();
    $(id).scrollTop = 0;
  }

  function sync() {
    const candidates = order.filter(isHubScreen);
    const id = candidates.at(-1) || Object.keys(ROUTES).find(isHubScreen);
    const preMenu = G.Game.state === 'ui' && (!G.DB.loggedIn || !id) && isPreMenuOpen();
    const nextActive = G.Game.state === 'ui' && ((!!G.DB.loggedIn && !!id) || preMenu);
    if (!nextActive) {
      if (active || splashActive) {
        active = false;
        splashActive = false;
        document.body.classList.remove('league-active', 'league-splash', 'league-entering');
        delete document.body.dataset.leagueView;
        delete document.body.dataset.leagueScreen;
        delete document.body.dataset.leagueFocus;
        send('splash', { splash: false });
        send('active', { active: false });
        for (const k of Object.keys(ROUTES)) {
          const el = $(k);
          if (el) {
            el.inert = false;
            el.classList.remove('league-current');
            el.style.opacity = '';
          }
        }
      }
      return;
    }
    ensureFrame();
    if (preMenu && !(G.DB.loggedIn && id)) {
      active = false;
      document.body.classList.remove('league-active');
      document.body.classList.add('league-splash');
      delete document.body.dataset.leagueView;
      delete document.body.dataset.leagueScreen;
      if (!splashActive) {
        splashActive = true;
        send('active', { active: true });
        send('splash', { splash: true });
      }
      return;
    }
    const fromSplash = splashActive || !active;
    if (splashActive) {
      splashActive = false;
      document.body.classList.remove('league-splash');
      send('splash', { splash: false });
    }
    if (!active) {
      active = true;
      document.body.classList.add('league-active');
      send('active', { active: true });
      current = null;
    }
    if (fromSplash && id === 'scr-menu') {
      playEnterTransition();
    }
    setCurrent(id);
  }

  function playEnterTransition() {
    clearTimeout(enterTimer);
    document.body.classList.remove('league-entering');
    void document.body.offsetWidth;
    document.body.classList.add('league-entering');
    enterTimer = setTimeout(() => document.body.classList.remove('league-entering'), 1050);
  }

  function showExpeditionLoader(opts = {}) {
    if (!loadingEl) {
      loadingEl = document.createElement('section');
      loadingEl.id = 'expedition-loader';
      loadingEl.className = 'expedition-loader hidden';
      loadingEl.setAttribute('translate', 'no');
      loadingEl.innerHTML = `
        <div class="exp-loader-bg">
          <i class="exp-loader-ring r1"></i>
          <i class="exp-loader-ring r2"></i>
          <i class="exp-loader-ring r3"></i>
        </div>
        <div class="exp-loader-card">
          <div class="exp-loader-kicker"></div>
          <div class="exp-loader-stage">
            <div class="exp-loader-portal"></div>
            <canvas id="exp-loader-canvas" width="160" height="130"></canvas>
          </div>
          <h2 class="exp-loader-title"></h2>
          <p class="exp-loader-sub"></p>
          <div class="exp-loader-gens"></div>
          <div class="exp-loader-track"><i class="exp-loader-fill"></i></div>
          <div class="exp-loader-tip"></div>
        </div>
      `;
      document.body.append(loadingEl);
    }
    const lang = G.I18n.lang;
    const L = (es, en, zh) => lang === 'zh' ? zh : lang === 'en' ? en : es;
    const dex = opts.dex || G.DB.save?.partner || 25;
    const shiny = opts.shiny ?? (!!G.DB.save?.partnerShiny && G.DB.ownsShiny(dex));
    const mon = G.DEX_BY[dex] || G.DEX_BY[25];
    const isChamp = !!opts.isChampion;
    const gens = opts.gens || [];
    const GEN_ZH = ['关都', '城都', '丰缘', '神奥', '合众', '卡洛斯', '阿罗拉', '伽勒尔', '帕底亚'];
    const GEN_EN = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar', 'Paldea'];
    const tips = [
      L('Combina vínculos de oficio y tipo para potenciar al equipo.', 'Combine class and type bonds to empower your squad.', '搭配职业与属性羁绊，全面强化小队战力。'),
      L('La EXP sobrante se guarda en el tarro de experiencia.', 'Leftover ground XP is stored in the XP Jar.', '未拾取经验会自动存入经验罐，下场战斗双倍提取。'),
      L('Los campamentos curan al capitán o dan EXP de entrenador.', 'Rest camps heal the captain or grant trainer XP.', '休息站可恢复队长生命或获取训练家经验。'),
      L('Sobrevivir al reloj o derrotar a todos supera la etapa.', 'Surviving the timer or defeating all foes clears the stage.', '坚守至倒计时结束或全歼敌人均可突破关卡。')
    ];

    loadingEl.classList.toggle('is-champion', isChamp);
    loadingEl.querySelector('.exp-loader-kicker').textContent = isChamp
      ? L('CAMINO DEL CAMPEÓN · MAREA OSCURA', 'CHAMPION ROAD · DARK TIDE', 'CHAMPION ROAD · 黑潮传送门开启')
      : L('PORTAL DE EXPEDICIÓN', 'EXPEDITION PORTAL', 'EXPEDITION PORTAL · 远征传送门');
    loadingEl.querySelector('.exp-loader-title').textContent = isChamp
      ? L(`¡${mon.name} desafía el Camino del Campeón!`, `${mon.name} enters Champion Road!`, `与 ${G.T(mon.name)} 踏入冠军之路！`)
      : L(`¡${mon.name} parte a la expedición!`, `${mon.name} sets out on expedition!`, `与 ${G.T(mon.name)} 踏上 60 天远征！`);
    loadingEl.querySelector('.exp-loader-sub').textContent = L('Sincronizando ruta, encuentros y suministros…', 'Synchronizing route, encounters & supplies…', '正在同步远征日程、时空裂隙与补给线…');
    const gensBox = loadingEl.querySelector('.exp-loader-gens');
    gensBox.innerHTML = gens.length
      ? gens.map(g => `<span class="exp-loader-chip">✦ ${(lang === 'zh' ? GEN_ZH : GEN_EN)[g - 1] || ('Gen ' + g)}</span>`).join('')
      : `<span class="exp-loader-chip">✦ ${isChamp ? L('N8 · Marea Oscura', 'N8 · Dark Tide', 'N8 · 黑潮赛季') : L('60 días · 3 ciclos', '60 Days · 3 Cycles', '60 天 · 3 周期远征')}</span>`;
    loadingEl.querySelector('.exp-loader-tip').textContent = tips[Math.floor(Math.random() * tips.length)];

    const cv = loadingEl.querySelector('#exp-loader-canvas');
    if (cv && G.UI?.sprite) G.UI.sprite(cv, mon.dex, { lively: true, scale: 3, hero: true, shiny });

    const fill = loadingEl.querySelector('.exp-loader-fill');
    fill.style.transition = 'none';
    fill.style.width = '10%';
    loadingEl.classList.remove('hidden', 'exp-loader-out');
    requestAnimationFrame(() => {
      fill.style.transition = 'width 0.8s cubic-bezier(0.22, 1, 0.36, 1)';
      fill.style.width = '100%';
    });
    const minWait = new Promise(r => setTimeout(r, opts.duration || 860));
    return {
      async finish(taskPromise) {
        try {
          await Promise.all([taskPromise, minWait]);
        } finally {
          loadingEl.classList.add('exp-loader-out');
          setTimeout(() => {
            loadingEl.classList.add('hidden');
            loadingEl.classList.remove('exp-loader-out');
          }, 300);
        }
      }
    };
  }

  function refreshNotices() {
    if (!G.DB.loggedIn) return;
    applyLabels();
    const s = G.DB.save;
    const unreadMail = G.Mailbox?.unreadCount?.(s) || 0;
    const socialInbox = (G.Social.extras?.gifts.inbox.length || 0) + (G.Social.extras?.nurseryInvites.length || 0);
    const homesteadWait = G.Homestead?.list?.(s)?.length || 0;
    const count = {
      goals: G.Progress.pending(),
      mail: unreadMail,
      homestead: homesteadWait,
      friends: G.Social.friends.filter(f => f.status === 'in').length + socialInbox
    };
    for (const [key, n] of Object.entries(count)) {
      const b = document.querySelector('#scr-menu [data-go="' + key + '"]');
      if (b) {
        if (n) b.dataset.notice = String(n);
        else delete b.dataset.notice;
      }
    }
  }

  function renderSettings(box) {
    box.replaceChildren();
    box.setAttribute('translate', 'no');
    for (const [key, choices] of [['season', ['spring', 'summer', 'autumn', 'winter']], ['time', ['dawn', 'day', 'dusk', 'night']]]) {
      const row = document.createElement('label');
      row.className = 'set-row';
      row.textContent = tr(key);
      const select = document.createElement('select');
      select.className = 'field';
      select.id = 'league-' + key;
      choices.forEach((name, i) => select.add(new Option(tr(name), i)));
      select.value = environment[key];
      select.onchange = () => send('environment', { [key]: Number(select.value) });
      row.append(select);
      box.append(row);
    }
    for (const key of ['seasonAuto', 'timeAuto']) {
      const row = document.createElement('label');
      row.className = 'set-row';
      row.textContent = tr(key);
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = 'league-' + key;
      input.checked = environment[key];
      input.onchange = () => send('environment', { [key]: input.checked });
      row.append(input);
      box.append(row);
    }
    const row = document.createElement('label');
    row.className = 'set-row';
    row.textContent = tr('blur');
    const slider = document.createElement('input');
    slider.id = 'league-blur';
    slider.type = 'range';
    slider.min = 0;
    slider.max = 100;
    slider.value = environment.blur * 100;
    slider.oninput = () => send('environment', { blur: Number(slider.value) / 100 });
    row.append(slider);
    box.append(row);

    const help = document.createElement('details');
    help.className = 'league-help';
    const summary = document.createElement('summary');
    summary.textContent = tr('help');
    const text = document.createElement('p');
    text.textContent = tr('clockHelp');
    help.append(summary, text);
    box.append(help);
  }

  function applyLabels() {
    document.querySelectorAll('#scr-menu [data-go]').forEach(b => {
      const key = b.dataset.go;
      if (!TEXT[key]) return;
      b.setAttribute('translate', 'no');
      for (const node of b.childNodes) {
        if (node.nodeType === 3 && node.textContent.trim()) node.textContent = tr(key);
      }
      let sub = b.querySelector('small');
      if (!sub && TEXT[key + 'Sub']) {
        sub = document.createElement('small');
        b.append(sub);
      }
      if (sub) {
        sub.setAttribute('translate', 'no');
        if (!sub.id && TEXT[key + 'Sub']) {
          sub.textContent = tr(key + 'Sub');
        } else if (sub.id === 'menu-goals-sub') {
          const pend = G.Progress?.pending?.() || 0;
          sub.textContent = pend
            ? (G.I18n.lang === 'zh' ? `${pend} 项奖励待领` : G.I18n.lang === 'en' ? `${pend} to claim` : `${pend} por recoger`)
            : tr('goalsSub');
        } else if (sub.id === 'menu-dex-count' && G.I18n.lang === 'zh') {
          sub.textContent = sub.textContent.replace(/\bshiny\b/gi, '异色');
        }
      }
      b.title = sub?.textContent || tr(key);
    });
    const capKicker = document.querySelector('.league-captain-kicker');
    if (capKicker) capKicker.textContent = tr('captainKicker');
    const conKicker = document.querySelector('.league-console-kicker');
    if (conKicker) conKicker.textContent = tr('consoleKicker');
    updateHudChrome();
  }

  function mountChrome() {
    // 1. Top-Left Floating 3D Sanctuary & Environment Bar
    envBar = document.createElement('aside');
    envBar.id = 'league-env-bar';
    envBar.className = 'league-env-bar';
    envBar.setAttribute('translate', 'no');
    envBar.innerHTML = `
      <div class="league-env-brand">
        <span class="league-env-seal" aria-hidden="true">✦</span>
        <strong class="league-env-title"></strong>
      </div>
      <div class="league-env-controls">
        <button type="button" class="league-env-pill" data-env="season" title="1–4"></button>
        <button type="button" class="league-env-pill" data-env="time" title="5–8"></button>
        <button type="button" class="league-env-pill" data-env="auto" title="A / D"></button>
        <button type="button" class="league-env-pill icon-only" data-env="help" aria-label="Help">?</button>
      </div>
    `;
    envBar.addEventListener('click', e => {
      const btn = e.target.closest('[data-env]');
      if (!btn) return;
      const act = btn.dataset.env;
      if (act === 'season') {
        const next = ((environment.season || 0) + 1) % 4;
        environment.season = next;
        environment.seasonAuto = false;
        send('environment', { season: next, seasonAuto: false });
        updateHudChrome();
      } else if (act === 'time') {
        const next = ((environment.time ?? 1) + 1) % 4;
        environment.time = next;
        environment.timeAuto = false;
        send('environment', { time: next, timeAuto: false });
        updateHudChrome();
      } else if (act === 'auto') {
        const next = !(environment.seasonAuto && environment.timeAuto);
        environment.seasonAuto = next;
        environment.timeAuto = next;
        send('environment', { seasonAuto: next, timeAuto: next });
        updateHudChrome();
      } else if (act === 'help') {
        G.UI.toast(tr('helpText'), 5200);
      }
    });
    document.body.append(envBar);

    // 2. Bottom-Left Floating 3D Landmark Showcase Card (Detail Sub-UI View)
    focusCard = document.createElement('aside');
    focusCard.id = 'league-focus-card';
    focusCard.className = 'league-focus-card';
    focusCard.setAttribute('translate', 'no');
    focusCard.innerHTML = `
      <button type="button" class="league-focus-back">
        <i>‹</i><span></span><kbd>Esc</kbd>
      </button>
      <div class="league-focus-body">
        <span class="league-focus-ico" aria-hidden="true">🌀</span>
        <div class="league-focus-text">
          <b></b>
          <small></small>
        </div>
      </div>
    `;
    focusCard.querySelector('.league-focus-back').onclick = () => back();
    document.body.append(focusCard);

    // 3. Kickers inside #scr-menu
    const partnerCard = document.querySelector('#scr-menu .partner-card');
    if (partnerCard && !partnerCard.querySelector('.league-captain-kicker')) {
      const k = document.createElement('div');
      k.className = 'league-captain-kicker';
      k.setAttribute('translate', 'no');
      partnerCard.prepend(k);
    }
    const rightBox = document.querySelector('#scr-menu .menu-right > .box:first-child');
    if (rightBox && !rightBox.querySelector('.league-console-kicker')) {
      const k = document.createElement('div');
      k.className = 'league-console-kicker';
      k.setAttribute('translate', 'no');
      rightBox.prepend(k);
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    for (const id of Object.keys(ROUTES)) {
      const el = $(id);
      if (el) {
        el.classList.add('league-panel');
        if (visible(id)) order.push(id);
      }
    }
    mountChrome();
    applyLabels();

    const observer = new MutationObserver(records => {
      let changed = false;
      for (const r of records) {
        const wasHidden = (r.oldValue || '').split(/\s+/).includes('hidden');
        const isHidden = r.target.classList.contains('hidden');
        if (wasHidden === isHidden && r.target.id !== 'journey-content') continue;
        changed = true;
        const id = r.target.id;
        if (id in ROUTES && !isHidden) {
          const at = order.indexOf(id);
          if (at >= 0) order.splice(at, 1);
          order.push(id);
        }
      }
      if (changed) sync();
    });
    for (const id of [...Object.keys(ROUTES), ...PRE_MENU_SCREENS, 'topbar', 'journey-content']) {
      if ($(id)) observer.observe($(id), { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    }
    const goalsTabs = $('goals-tabs');
    if (goalsTabs) {
      const goalsObserver = new MutationObserver(() => {
        if (current === 'scr-goals') setCurrent(current);
      });
      goalsObserver.observe(goalsTabs, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }

    // Observe Namecard modal (.nc-overlay) on body so camera gently focuses on Pokémon Terrace while editing Namecard
    const bodyObserver = new MutationObserver(() => {
      if (!active || current !== 'scr-menu') return;
      const ncOpen = !!document.querySelector('.nc-overlay');
      const want = ncOpen ? 'pokemon' : null;
      if (want !== lastFocus) {
        lastFocus = want;
        send('focus', { key: want });
        updateHudChrome();
      }
    });
    bodyObserver.observe(document.body, { childList: true });

    G.Social.on(() => {
      refreshNotices();
    });

    addEventListener('message', e => {
      const m = e.data;
      if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin || m?.channel !== CHANNEL) return;
      if (m.type === 'ready') {
        ready = true;
        failed = false;
        clearTimeout(timeout);
        document.body.classList.remove('league-unavailable');
        send('language', { lang: G.I18n.lang });
        send('active', { active: active || splashActive });
        send('splash', { splash: splashActive });
        send('focus', { key: lastFocus });
      }
      if (m.type === 'layout' && Number.isFinite(m.mix) && m.mix >= 0 && m.mix <= 1) {
        document.body.style.setProperty('--league-share', (62 - 27 * m.mix) + '%');
        if (current) {
          const el = $(current);
          const instant = el.classList.contains('land-module');
          el.inert = instant ? false : !!m.transition;
          el.style.opacity = (instant || !m.transition) ? '1' : String(Math.max(0, (m.progress - 0.22) / 0.78));
        }
      }
      if (m.type === 'environment' && m.state) {
        Object.assign(environment, m.state);
        document.body.classList.toggle('league-night', !!environment.night);
        for (const key of ['season', 'time', 'seasonAuto', 'timeAuto']) {
          const el = $('league-' + key);
          if (el && el !== document.activeElement) {
            if (el.type === 'checkbox') el.checked = environment[key];
            else el.value = environment[key];
          }
        }
        updateHudChrome();
      }
      if (m.type === 'back') back();
    });

    addEventListener('keydown', e => {
      if (!active || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,select,textarea')) return;
      if (e.key === 'Escape') {
        if (document.querySelector('.league-overlay, .nc-overlay, .pool-modal-overlay, .cr-hall-overlay')) return;
        if (current && current !== 'scr-menu') {
          e.preventDefault();
          back();
        }
      } else if (/^[1-8aAdDnN]$/.test(e.key)) {
        e.preventDefault();
        send('key', { key: e.key });
      }
    });

    sync();
  }

  return {
    init,
    sync,
    renderSettings,
    refreshNotices,
    applyLabels,
    playEnterTransition,
    showExpeditionLoader,
    get active() { return active; }
  };
})();
