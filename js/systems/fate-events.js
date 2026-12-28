/* Fate special events: Treasure, Barter, Berry Manor, Berry Planting (+Arena Trees), Mystery Eggs (+Hatch Modal & Transcendent Pokémon), and Fun Contest. */
G.FateEvents = (() => {
  const L = (zh, en, es = en) => (G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'es' ? es : en);
  const T = s => (G.T ? G.T(s) : s);
  const node = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const btn = (text, fn, cls = 'btn') => {
    const b = node('button', cls, text);
    b.type = 'button';
    b.onclick = fn;
    return b;
  };

  // Curated explorer/adventurous evolution families (starters + treasure hunters / iconic explorers)
  const ADVENTURE_ROOTS = new Set([
    1, 4, 7, 25, 52, 54, 58, 83, 104, 115, 133, 152, 155, 158, 172, 183, 190, 216, 231,
    252, 255, 258, 263, 276, 302, 303, 311, 312, 359, 387, 390, 393, 418, 427, 441, 446, 447,
    495, 498, 501, 570, 587, 610, 619, 650, 653, 656, 674, 701, 702, 722, 725, 728, 744, 766, 778,
    810, 813, 816, 819, 831, 835, 870, 877, 906, 909, 912, 921, 924, 935, 957, 999
  ]);

  const BERRY_TREES = Object.freeze([
    {
      id: 'cheri', color: '#ff5c6c', leaf: '#2d7c49', icon: '🍒',
      name: { zh: '樱子果树', en: 'Cheri Berry Tree', es: 'Árbol Zreza' },
      effect: { zh: '全员技能增伤 +50%（20s）', en: 'All skill DMG +50% (20s)', es: 'Daño de habilidades +50% (20s)' },
      dur: 20
    },
    {
      id: 'chesto', color: '#8f7aff', leaf: '#2d6c78', icon: '🍇',
      name: { zh: '零余果树', en: 'Chesto Berry Tree', es: 'Árbol Atania' },
      effect: { zh: '全员减伤倍率 +50%（20s）', en: 'All DR multiplier +50% (20s)', es: 'Reducción de daño +50% (20s)' },
      dur: 20
    },
    {
      id: 'pecha', color: '#ff96c5', leaf: '#378255', icon: '🍑',
      name: { zh: '桃桃果树', en: 'Pecha Berry Tree', es: 'Árbol Meloc' },
      effect: { zh: '全员每秒回血 +40（20s）', en: 'All HP regen +40/s (20s)', es: 'Regeneración +40 PS/s (20s)' },
      dur: 20
    },
    {
      id: 'rawst', color: '#5be3c8', leaf: '#26786b', icon: '🍓',
      name: { zh: '莓莓果树', en: 'Rawst Berry Tree', es: 'Árbol Safre' },
      effect: { zh: '全员暴击率 +50%（20s）', en: 'All crit chance +50% (20s)', es: 'Prob. crítica +50% (20s)' },
      dur: 20
    },
    {
      id: 'lum', color: '#70f28b', leaf: '#2e8844', icon: '🍏',
      name: { zh: '利木果树', en: 'Lum Berry Tree', es: 'Árbol Ziuela' },
      effect: { zh: '全队立即恢复 50% 最大生命', en: 'Heal squad 50% max HP', es: 'Cura 50% de PS máx. al equipo' },
      dur: 0
    },
    {
      id: 'persim', color: '#ffb554', leaf: '#387d44', icon: '🍊',
      name: { zh: '柿仔果树', en: 'Persim Berry Tree', es: 'Árbol Caquic' },
      effect: { zh: '全员敏捷 +50%（20s）', en: 'All agility +50% (20s)', es: 'Agilidad +50% (20s)' },
      dur: 20
    },
    {
      id: 'aspear', color: '#ffe56b', leaf: '#3b8662', icon: '🍋',
      name: { zh: '木子果树', en: 'Aspear Berry Tree', es: 'Árbol Perasi' },
      effect: { zh: '全队无敌（5s）', en: 'Squad invulnerable (5s)', es: 'Equipo invulnerable (5s)' },
      dur: 5
    }
  ]);
  const TREE_BY = Object.fromEntries(BERRY_TREES.map(t => [t.id, t]));

  const CONTESTS = Object.freeze([
    {
      id: 'fight', icon: '🥊', color: '#ff7864',
      name: { zh: '格斗大赛', en: 'Fighting Contest', es: 'Torneo de Lucha' },
      hint: { zh: '格斗/钢/岩/龙/恶 · 高物攻优势', en: 'Fighting/Steel/Rock/Dragon/Dark or high ATK', es: 'Lucha/Acero/Roca/Dragón/Siniestro o ATQ alto' }
    },
    {
      id: 'race', icon: '⚡', color: '#58c8ff',
      name: { zh: '赛跑大赛', en: 'Speed Race', es: 'Carrera Veloz' },
      hint: { zh: '电/飞行/火 · 高移速/敏捷优势', en: 'Electric/Flying/Fire or high SPD/AGI', es: 'Eléctrico/Volador/Fuego o VEL/AGI alta' }
    },
    {
      id: 'beauty', icon: '✨', color: '#f08cff',
      name: { zh: '选美大赛', en: 'Beauty Contest', es: 'Concurso de Belleza' },
      hint: { zh: '妖精/超能/水/冰/草 · 闪光/高特攻优势', en: 'Fairy/Psychic/Water/Ice/Grass, Shiny or high Sp.ATK', es: 'Hada/Psíquico/Agua/Hielo/Planta, Shiny o AT.ESP alto' }
    }
  ]);

  const loc = obj => (obj?.[G.I18n?.lang] || obj?.zh || obj?.en || '');
  const rootOf = dex => (G.MonProgression?.rootFor ? G.MonProgression.rootFor(dex) : dex);

  function isAdventurous(monOrActor) {
    const dex = monOrActor?.dex || monOrActor?.mon?.dex || 0;
    if (!dex) return false;
    return ADVENTURE_ROOTS.has(rootOf(dex));
  }

  function findAdventurousActor(run) {
    const all = [run?.captain, ...(G.Squad?.roster || [])].filter(Boolean);
    return all.find(isAdventurous) || null;
  }

  function nonInfiniteHeldItems(captain) {
    const held = captain?.specialItems || {};
    return Object.entries(held)
      .filter(([id, cnt]) => cnt > 0 && G.Items?.BY?.[id]?.infinite === false)
      .map(([id, cnt]) => ({ id, count: cnt, def: G.Items.BY[id] }));
  }

  function hasBarterItems(captain) {
    return nonInfiniteHeldItems(captain).length > 0;
  }

  function rollRandomSpecialItem(captain, excludeId = null, preferNonInfinite = false, rng = Math.random) {
    const allPermitted = (G.Items?.LIST || []).filter(i => i.id !== excludeId && !i.boss && G.Items.permitted(i));
    let pool = preferNonInfinite ? allPermitted.filter(i => i.infinite === false) : allPermitted;
    if (!pool.length) pool = allPermitted;
    if (!pool.length) return null;
    const picked = G.RunLuck?.pickItem?.(pool, G.Expedition?.run, rng) || pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
    return picked?.id || null;
  }

  function hasContestAdvantage(contestId, actor) {
    const mon = actor?.mon || G.DEX_BY?.[actor?.dex];
    if (!mon) return false;
    const types = mon.types || [];
    if (contestId === 'fight') {
      return types.some(t => ['fighting', 'steel', 'rock', 'dragon', 'dark'].includes(t)) || (mon.atk || 0) >= 95;
    }
    if (contestId === 'race') {
      return types.some(t => ['electric', 'flying', 'fire'].includes(t)) || (mon.spd || 0) >= 100 || (actor?.baseAgility || 0) >= 95;
    }
    if (contestId === 'beauty') {
      return types.some(t => ['fairy', 'psychic', 'water', 'ice', 'grass'].includes(t)) || !!actor?.shiny || (mon.spa || 0) >= 100;
    }
    return false;
  }

  function resolveContest(contestId, actor, rng = Math.random) {
    const adv = hasContestAdvantage(contestId, actor);
    const direct = rng() < 0.30;
    const won = direct || rng() < (adv ? 0.50 : 0.10);
    return { adv, direct, won };
  }

  function itemIconHtml(id, size = 34) {
    const iconId = G.Items?.icon ? G.Items.icon(id) : id;
    return G.Icons?.html ? G.Icons.html(iconId, size) : '🎁';
  }

  function itemCard(id, badgeText = null) {
    const def = G.Items?.BY?.[id];
    const card = node('article', 'shop-mon-card fate-result-card ' + (def?.boss ? 'q-5' : def?.infinite === false ? 'q-4' : 'q-2'));
    const top = node('div', 'shop-card-top');
    top.append(node('span', 'shop-rarity-pill', badgeText || (def?.infinite === false ? L('唯一道具', 'Unique', 'Único') : L('特殊道具', 'Item', 'Objeto'))));
    const hero = node('div', 'shop-card-hero');
    const st = node('div', 'shop-sprite-stage event-item-stage');
    st.innerHTML = itemIconHtml(id, 42);
    hero.append(st, node('h3', 'shop-card-name', T(def?.name || id)));
    const body = node('div', 'shop-card-body');
    body.append(node('div', 'shop-card-trait', T(def?.desc || '')));
    card.append(top, hero, body);
    return card;
  }

  // ==================== (1) 发现宝藏！ ====================
  function openTreasure(run, onDone) {
    run.phase = 'fate-treasure';
    run.fateState = { opened: false, rewards: [], advDex: findAdventurousActor(run)?.dex || 0 };
    renderTreasure(run, onDone);
  }

  function renderTreasure(run, onDone) {
    const st = run.fateState || { opened: false, rewards: [], advDex: 0 };
    const advActor = st.advDex ? ([run.captain, ...(G.Squad?.roster || [])].find(p => p?.dex === st.advDex) || findAdventurousActor(run)) : findAdventurousActor(run);
    const sh = G.ExpeditionEventUI.shell(run, { title: L('发现宝藏！', 'Treasure Found!', '¡Tesoro hallado!'), isFate: true, extraClasses: ['fate-event-room'] });

    if (!st.opened) {
      const wrap = node('div', 'fate-center-stage');
      const chestCard = node('article', 'shop-mon-card fate-chest-card q-5');
      const top = node('div', 'shop-card-top');
      top.append(node('span', 'shop-rarity-pill', L('命运宝箱', 'Fate Chest', 'Cofre del destino')));
      if (advActor) {
        top.append(node('span', 'shop-status-pill merge', '✦ ' + T(advActor.mon.name) + L(' · 额外 +1', ' · Bonus +1', ' · Extra +1')));
      }
      const hero = node('div', 'shop-card-hero');
      const ico = node('div', 'shop-sprite-stage event-item-stage fate-chest-ico', '🧰');
      hero.append(ico, node('h3', 'shop-card-name', advActor ? L('双倍冒险宝箱', 'Double Adventure Chest', 'Cofre doble') : L('神秘宝箱', 'Mystery Chest', 'Cofre misterioso')));
      const foot = node('div', 'shop-card-foot');
      const openBtn = btn(L('开启宝箱', 'Open Chest', 'Abrir cofre'), () => {
        if (st.opened) return;
        st.opened = true;
        const count = advActor ? 2 : 1;
        const gained = [];
        for (let i = 0; i < count; i++) {
          const id = rollRandomSpecialItem(run.captain, gained[0] || null, false);
          if (id && G.Items.gain(run.captain, id)) {
            gained.push(id);
            G.Progress?.event?.('item', { id });
          }
        }
        st.rewards = gained;
        G.Audio?.sfx?.('confirm');
        G.Squad?.refresh?.();
        renderTreasure(run, onDone);
      }, 'btn gold shop-buy-btn');
      openBtn.dataset.fateAction = 'open-treasure';
      foot.append(openBtn);
      chestCard.append(top, hero, foot);
      wrap.append(chestCard);
      sh.stage.append(wrap);
    } else {
      const grid = node('div', 'shop-cards-grid fate-result-grid' + (st.rewards.length === 1 ? ' is-single' : ' is-double'));
      st.rewards.forEach((id, idx) => {
        grid.append(itemCard(id, idx === 1 ? L('冒险伙伴额外发现', 'Explorer Bonus', 'Extra de aventurero') : L('宝箱获得', 'Treasure', 'Tesoro')));
      });
      if (!st.rewards.length) grid.append(node('p', 'pool-modal-empty', L('道具池已空', 'No items remaining', 'Sin objetos disponibles')));
      sh.stage.append(grid);
      const leave = btn(L('继续旅程 →', 'Continue →', 'Continuar →'), () => onDone(), 'btn gold');
      leave.dataset.fateAction = 'done';
      sh.dockRight.append(leave);
    }
    G.UI.show('scr-journey');
  }

  // ==================== (2) 以物易物 ====================
  function openBarter(run, onDone) {
    run.phase = 'fate-barter';
    run.fateState = { swapped: false, oldId: null, newId: null };
    renderBarter(run, onDone);
  }

  function renderBarter(run, onDone) {
    const st = run.fateState || { swapped: false };
    const sh = G.ExpeditionEventUI.shell(run, { title: L('以物易物', 'Item Barter', 'Trueque'), isFate: true, extraClasses: ['fate-event-room'] });

    if (!st.swapped) {
      const list = nonInfiniteHeldItems(run.captain);
      const grid = node('div', 'fate-barter-grid');
      for (const entry of list) {
        const card = node('button', 'fate-barter-card');
        card.type = 'button';
        card.dataset.barterItem = entry.id;
        const ico = node('div', 'fate-barter-ico');
        ico.innerHTML = itemIconHtml(entry.id, 36);
        const info = node('div', 'fate-barter-info');
        info.append(node('b', '', T(entry.def.name)), node('small', '', T(entry.def.desc)));
        card.append(ico, info, node('span', 'fate-barter-cta', L('交换', 'Swap', 'Cambiar')));
        card.onclick = () => {
          if (st.swapped) return;
          const nextId = rollRandomSpecialItem(run.captain, entry.id, true);
          if (!nextId) { G.UI.toast(L('没有可交换的道具', 'No item available', 'Sin objetos')); return; }
          if (!G.Items.remove(run.captain, entry.id)) return;
          G.Items.gain(run.captain, nextId);
          G.Progress?.event?.('item', { id: nextId });
          G.Squad?.refresh?.();
          G.Audio?.sfx?.('buy');
          st.swapped = true;
          st.oldId = entry.id;
          st.newId = nextId;
          renderBarter(run, onDone);
        };
        grid.append(card);
      }
      if (!list.length) grid.append(node('p', 'pool-modal-empty', L('没有可交换的非无限道具', 'No exchangeable items', 'Sin objetos intercambiables')));
      sh.stage.append(grid);
      const skip = btn(L('离开 →', 'Leave →', 'Salir →'), () => onDone(), 'btn ghost');
      skip.dataset.fateAction = 'done';
      sh.dockRight.append(skip);
    } else {
      const pair = node('div', 'fate-swap-showcase');
      pair.append(itemCard(st.oldId, L('已交出', 'Given', 'Entregado')), node('div', 'fate-swap-arrow', '⇄'), itemCard(st.newId, L('新获得', 'Received', 'Recibido')));
      sh.stage.append(pair);
      const leave = btn(L('继续旅程 →', 'Continue →', 'Continuar →'), () => onDone(), 'btn gold');
      leave.dataset.fateAction = 'done';
      sh.dockRight.append(leave);
    }
    G.UI.show('scr-journey');
  }

  // ==================== (3) 发现树果庄园！ ====================
  function rollManorBatch(run) {
    const cards = G.ExpeditionGrowth?.rollAllFruits?.(run.captain, 6) || [];
    return cards.map((c, idx) => ({ idx, card: c, eaten: false }));
  }

  function openBerryManor(run, onDone) {
    run.phase = 'fate-berry-manor';
    run.fateState = { batch: 1, items: rollManorBatch(run) };
    renderBerryManor(run, onDone);
  }

  function renderBerryManor(run, onDone) {
    const st = run.fateState || { batch: 1, items: [] };
    if (!st.items.length || !st.items[0]?.card?.apply) st.items = rollManorBatch(run);
    const sh = G.ExpeditionEventUI.shell(run, {
      title: L('发现树果庄园！', 'Berry Manor!', '¡Finca de Bayas!'),
      isFate: true,
      badge: node('span', 'shop-status-pill owned', L(`第 ${st.batch} 批`, `Batch ${st.batch}`, `Lote ${st.batch}`)),
      extraClasses: ['fate-event-room']
    });

    const grid = node('div', 'fate-manor-grid');
    let eatenCount = 0;
    st.items.forEach((slot, idx) => {
      if (slot.eaten) eatenCount++;
      const c = slot.card;
      const tier = c.fruitRarity?.tier || 1;
      const tile = node('button', `fate-fruit-card tier-${tier}${slot.eaten ? ' is-eaten' : ''}`);
      tile.type = 'button';
      tile.disabled = slot.eaten;
      tile.dataset.manorFruit = idx;
      tile.style.setProperty('--fc', c.color || '#6de6a8');
      const top = node('div', 'fate-fruit-top');
      top.append(node('span', 'fate-fruit-rar', c.fruitRarity?.label || L('普通', 'Common', 'Común')));
      if (slot.eaten) top.append(node('span', 'fate-fruit-done', '✓ ' + L('已食用', 'Eaten', 'Comida')));
      const ico = node('div', 'fate-fruit-ico');
      ico.innerHTML = G.Icons?.html ? G.Icons.html(c.icon || 'berry', 34) : '🍓';
      tile.append(top, ico, node('b', '', c.title || ''), node('small', '', c.desc || ''));
      tile.onclick = () => {
        if (slot.eaten) return;
        slot.eaten = true;
        c.apply?.(run.captain);
        G.Squad?.refresh?.();
        G.Audio?.sfx?.('heal');
        renderBerryManor(run, onDone);
      };
      grid.append(tile);
    });
    sh.stage.append(grid);

    const allEaten = eatenCount >= st.items.length;
    if (allEaten) {
      const nextCost = st.batch * 10;
      const moreBtn = btn(`🍓 ${L('再来一批！', 'Another Batch!', '¡Otra tanda!')} · ${nextCost} G`, () => {
        if (run.gold < nextCost) { G.UI.toast(L('金币不足', 'Not enough gold', 'Oro insuficiente')); return; }
        run.gold -= nextCost;
        st.batch++;
        st.items = rollManorBatch(run);
        G.Audio?.sfx?.('buy');
        renderBerryManor(run, onDone);
      }, 'btn gold');
      moreBtn.dataset.fateAction = 'manor-more';
      moreBtn.disabled = run.gold < nextCost;
      sh.dockLeft.append(moreBtn);
    } else {
      sh.dockLeft.append(node('span', 'event-dock-summary', `${L('已食用', 'Eaten', 'Comidas')} ${eatenCount} / ${st.items.length}`));
    }
    const leave = btn(L('离开 →', 'Leave →', 'Salir →'), () => onDone(), allEaten ? 'btn' : 'btn ghost');
    leave.dataset.fateAction = 'done';
    sh.dockRight.append(leave);
    G.UI.show('scr-journey');
  }

  // ==================== (4) 树果种植活动 + 竞技场果树 ====================
  function pickTreeSpot(existing = []) {
    const ts = G.World?.TS || 32;
    const hw = Math.max(120, ((G.World?.arena?.halfW || 30) - 5) * ts);
    const hh = Math.max(96, ((G.World?.arena?.halfH || 20) - 5) * ts);
    for (let i = 0; i < 40; i++) {
      const x = Math.round((Math.random() * 2 - 1) * hw * 0.65);
      const y = Math.round((Math.random() * 2 - 1) * hh * 0.65);
      if (Math.hypot(x, y) < 110) continue;
      if (existing.some(t => Math.hypot(t.x - x, t.y - y) < 110)) continue;
      if (!G.World?.isFree || G.World.isFree(x, y, 24)) return { x, y };
    }
    const ang = (existing.length * 1.9) % (Math.PI * 2);
    return { x: Math.round(Math.cos(ang) * 160), y: Math.round(Math.sin(ang) * 120) };
  }

  function openBerryPlant(run, onDone) {
    run.phase = 'fate-berry-plant';
    run.fateState = { paid: false, seeds: [] };
    renderBerryPlant(run, onDone);
  }

  function renderBerryPlant(run, onDone) {
    const st = run.fateState || { paid: false, seeds: [] };
    const sh = G.ExpeditionEventUI.shell(run, { title: L('树果种植活动', 'Berry Planting', 'Plantación de Bayas'), isFate: true, extraClasses: ['fate-event-room'] });

    if (!st.paid) {
      const wrap = node('div', 'fate-center-stage');
      const card = node('article', 'shop-mon-card fate-chest-card q-2');
      const top = node('div', 'shop-card-top');
      top.append(node('span', 'shop-rarity-pill', L('周期果树', 'Cycle Tree', 'Árbol del ciclo')), node('span', 'shop-status-pill owned', '5 G'));
      const hero = node('div', 'shop-card-hero');
      hero.append(node('div', 'shop-sprite-stage event-item-stage fate-chest-ico', '🌱'), node('h3', 'shop-card-name', L('参与种植', 'Join Planting', 'Plantar semilla')));
      const foot = node('div', 'shop-card-foot');
      const payBtn = btn(L('参与种植 · 5 G', 'Plant · 5 G', 'Plantar · 5 G'), () => {
        if (run.gold < 5) { G.UI.toast(L('金币不足', 'Not enough gold', 'Oro insuficiente')); return; }
        run.gold -= 5;
        st.paid = true;
        const shuffled = [...BERRY_TREES].sort(() => Math.random() - 0.5);
        st.seeds = shuffled.slice(0, 3).map(t => t.id);
        G.Audio?.sfx?.('buy');
        renderBerryPlant(run, onDone);
      }, 'btn gold shop-buy-btn');
      payBtn.dataset.fateAction = 'plant-pay';
      payBtn.disabled = run.gold < 5;
      foot.append(payBtn);
      card.append(top, hero, foot);
      wrap.append(card);
      sh.stage.append(wrap);
      const leave = btn(L('离开 →', 'Leave →', 'Salir →'), () => onDone(), 'btn ghost');
      leave.dataset.fateAction = 'done';
      sh.dockRight.append(leave);
    } else {
      const grid = node('div', 'shop-cards-grid fate-result-grid');
      for (const sid of st.seeds) {
        const tree = TREE_BY[sid];
        if (!tree) continue;
        const card = node('article', 'shop-mon-card fate-seed-card q-3');
        card.style.setProperty('--q', tree.color);
        const top = node('div', 'shop-card-top');
        top.append(node('span', 'shop-rarity-pill', L('本周期每战生效', 'Every battle this cycle', 'Cada combate del ciclo')));
        const hero = node('div', 'shop-card-hero');
        hero.append(node('div', 'shop-sprite-stage event-item-stage fate-chest-ico', tree.icon), node('h3', 'shop-card-name', loc(tree.name)));
        const body = node('div', 'shop-card-body');
        body.append(node('div', 'shop-card-trait', loc(tree.effect)));
        const foot = node('div', 'shop-card-foot');
        const pickBtn = btn(L('种下此树', 'Plant Tree', 'Plantar'), () => {
          run.plantedTrees ||= [];
          const pt = pickTreeSpot(run.plantedTrees);
          run.plantedTrees.push({ id: tree.id, x: pt.x, y: pt.y, triggered: false });
          G.Audio?.sfx?.('confirm');
          G.UI.toast(`🌳 ${loc(tree.name)} · ${L('已种在本周期场地', 'Planted in cycle arena', 'Plantado en la arena')}`);
          onDone();
        }, 'btn gold shop-buy-btn');
        pickBtn.dataset.plantSeed = tree.id;
        foot.append(pickBtn);
        card.append(top, hero, body, foot);
        grid.append(card);
      }
      sh.stage.append(grid);
    }
    G.UI.show('scr-journey');
  }

  // Arena Berry Tree combat runtime
  let pechaPopupAcc = 0;

  function beginBattle(run) {
    if (!run) return;
    run.treeBuffs = { cheri: 0, chesto: 0, pecha: 0, rawst: 0, persim: 0, aspear: 0 };
    pechaPopupAcc = 0;
    if (Array.isArray(run.plantedTrees)) {
      for (const t of run.plantedTrees) t.triggered = false;
    }
  }

  function onNewCycle(run) {
    if (!run) return;
    run.plantedTrees = [];
    run.treeBuffs = {};
  }

  function triggerTree(run, tree) {
    const def = TREE_BY[tree.id];
    if (!def) return;
    tree.triggered = true;
    run.treeBuffs ||= {};
    const actors = G.Squad?.actors?.() || [run.captain].filter(Boolean);
    if (tree.id === 'lum') {
      for (const p of actors) if (p && !p.dead) p.heal(p.maxHp * 0.5);
    } else if (tree.id === 'aspear') {
      run.treeBuffs.aspear = Math.max(run.treeBuffs.aspear || 0, def.dur);
      for (const p of actors) if (p && !p.dead) p.invuln = Math.max(p.invuln || 0, def.dur);
    } else {
      run.treeBuffs[tree.id] = Math.max(run.treeBuffs[tree.id] || 0, def.dur);
    }
    G.Audio?.sfx?.('heal');
    G.FX?.ring?.(tree.x, tree.y, 12, 90, def.color, 0.55, 4);
    G.FX?.burst?.(tree.x, tree.y - 16, def.color, 14, 120);
    G.FX?.dmgText?.(tree.x, tree.y - 38, `${def.icon} ${loc(def.name)}`, def.color, true);
  }

  function tickBattle(run, dt) {
    if (!run || !dt) return;
    const tb = run.treeBuffs;
    if (tb) {
      for (const k of ['cheri', 'chesto', 'pecha', 'rawst', 'persim', 'aspear']) {
        if (tb[k] > 0) tb[k] = Math.max(0, tb[k] - dt);
      }
      const actors = G.Squad?.actors?.() || [run.captain].filter(Boolean);
      if (tb.pecha > 0) {
        pechaPopupAcc += dt;
        const showPop = pechaPopupAcc >= 1;
        if (showPop) pechaPopupAcc -= 1;
        for (const p of actors) {
          if (!p || p.dead) continue;
          const before = p.hp;
          p.hp = Math.min(p.maxHp, p.hp + 40 * dt);
          if (showPop && p.hp > before) G.FX?.dmgText?.(p.x, p.y - p.bodyH - 6, '+40', '#ff96c5');
        }
      }
      if (tb.aspear > 0) {
        for (const p of actors) if (p && !p.dead) p.invuln = Math.max(p.invuln || 0, Math.min(0.4, tb.aspear));
      }
    }
    const trees = run.plantedTrees;
    if (!trees?.length || !run.captain || run.captain.dead) return;
    for (const t of trees) {
      if (t.triggered) continue;
      if (Math.hypot(run.captain.x - t.x, run.captain.y - t.y) <= 60) {
        triggerTree(run, t);
      }
    }
  }

  function drawPlantedTrees(ctx, run) {
    const trees = run?.plantedTrees;
    if (!trees?.length || !ctx) return;
    const now = performance.now() / 1000;
    ctx.save();
    for (const t of trees) {
      if (G.Camera && !G.Camera.sees(t.x, t.y, 70)) continue;
      const def = TREE_BY[t.id] || BERRY_TREES[0];
      const active = !t.triggered;
      ctx.save();
      ctx.translate(t.x, t.y);
      // Ground shadow & pulsing trigger ring
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      if (active) {
        const pulse = 0.55 + 0.35 * Math.sin(now * 4);
        ctx.strokeStyle = def.color;
        ctx.globalAlpha = pulse;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(0, 2, 46, 28, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // Trunk
      ctx.fillStyle = active ? '#6e4527' : '#4a3525';
      ctx.fillRect(-5, -12, 10, 18);
      // Lush canopy
      ctx.fillStyle = active ? def.leaf : '#2b3b36';
      ctx.beginPath();
      ctx.arc(0, -24, 19, 0, Math.PI * 2);
      ctx.arc(-12, -16, 13, 0, Math.PI * 2);
      ctx.arc(12, -16, 13, 0, Math.PI * 2);
      ctx.fill();
      // Glowing berries when ready
      if (active) {
        ctx.fillStyle = def.color;
        for (const [bx, by] of [[-9, -24], [8, -26], [0, -16], [-13, -13], [11, -14]]) {
          ctx.beginPath();
          ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.fillText(loc(def.name), 0, -47);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  const activeBuff = key => {
    const r = G.Expedition?.run;
    return r?.phase === 'combat' && (r.treeBuffs?.[key] || 0) > 0;
  };
  const dmgBonus = attacker => (attacker && G.Squad?.actors?.().includes(attacker) && activeBuff('cheri')) ? 0.5 : 0;
  const drBonus = player => (player && G.Squad?.actors?.().includes(player) && activeBuff('chesto')) ? 0.5 : 0;
  const critBonus = player => (player && G.Squad?.actors?.().includes(player) && activeBuff('rawst')) ? 0.5 : 0;
  const agilityBonus = player => (player && G.Squad?.actors?.().includes(player) && activeBuff('persim')) ? 0.5 : 0;

  // ==================== (5) 神秘的蛋 + 独立孵化动画 ====================
  let eggSeq = 1;
  function freeReserveSlots() {
    const limit = G.Squad?.RESERVE_LIMIT || 4;
    const used = G.Squad?.reserveUsed ? G.Squad.reserveUsed() : ((G.Squad?.reserves?.().length || 0) + (G.Expedition?.run?.mysteryEggs?.length || 0));
    return Math.max(0, limit - used);
  }

  function createMysteryEgg(rng = Math.random) {
    const days = 10 + Math.floor(rng() * 21); // 10..30 days
    return { id: 'megg_' + Date.now() + '_' + (eggSeq++), daysLeft: days, totalDays: days, hue: Math.floor(rng() * 360) };
  }

  function openMysteryEgg(run, onDone) {
    run.phase = 'fate-mystery-egg';
    run.fateState = { bought: 0 };
    renderMysteryEgg(run, onDone);
  }

  function renderMysteryEgg(run, onDone) {
    const st = run.fateState || { bought: 0 };
    const free = freeReserveSlots();
    const sh = G.ExpeditionEventUI.shell(run, {
      title: L('神秘的蛋', 'Mystery Eggs', 'Huevos Misteriosos'),
      isFate: true,
      badge: node('span', 'shop-status-pill owned', `${L('候补空位', 'Reserve free', 'Espacio libre')} ${free}`),
      extraClasses: ['fate-event-room']
    });

    const grid = node('div', 'shop-cards-grid fate-result-grid');
    for (const [count, cost, qCls] of [[1, 10, 'q-2'], [2, 20, 'q-3'], [3, 30, 'q-5']]) {
      const card = node('article', `shop-mon-card ${qCls}`);
      const top = node('div', 'shop-card-top');
      top.append(node('span', 'shop-rarity-pill', `${count} ${L('颗', count > 1 ? 'Eggs' : 'Egg', count > 1 ? 'Huevos' : 'Huevo')}`), node('span', 'shop-status-pill owned', `${cost} G`));
      const hero = node('div', 'shop-card-hero');
      hero.append(node('div', 'shop-sprite-stage event-item-stage fate-chest-ico fate-egg-icons', '🥚'.repeat(count)), node('h3', 'shop-card-name', L(`购买 ${count} 颗神秘的蛋`, `Buy ${count} Mystery Egg${count > 1 ? 's' : ''}`, `Comprar ${count} huevo${count > 1 ? 's' : ''}`)));
      const body = node('div', 'shop-card-body');
      body.append(node('div', 'shop-card-trait', L('占候补位 · 10–30天孵化 · 放生 +5G', 'Uses reserve slot · 10–30d hatch · Release +5G', 'Ocupa reserva · 10–30 días · Soltar +5G')));
      const foot = node('div', 'shop-card-foot');
      const buyBtn = btn(st.bought ? L('已购买', 'Purchased', 'Comprado') : `${cost} G`, () => {
        if (st.bought) return;
        if (run.gold < cost) { G.UI.toast(L('金币不足', 'Not enough gold', 'Oro insuficiente')); return; }
        if (freeReserveSlots() < count) { G.UI.toast(L('候补仓库空位不足', 'Not enough reserve slots', 'Sin espacio en reserva')); return; }
        run.gold -= cost;
        run.mysteryEggs ||= [];
        for (let i = 0; i < count; i++) run.mysteryEggs.push(createMysteryEgg());
        st.bought = count;
        G.Audio?.sfx?.('buy');
        G.UI.toast(`🥚 ${L(`获得 ${count} 颗神秘的蛋`, `Received ${count} Mystery Egg(s)`, `Recibidos ${count} huevos`)}`);
        renderMysteryEgg(run, onDone);
      }, 'btn gold shop-buy-btn');
      buyBtn.dataset.buyEgg = count;
      buyBtn.disabled = !!st.bought || run.gold < cost || free < count;
      foot.append(buyBtn);
      card.append(top, hero, body, foot);
      grid.append(card);
    }
    sh.stage.append(grid);

    const leave = btn(st.bought ? L('继续旅程 →', 'Continue →', 'Continuar →') : L('离开 →', 'Leave →', 'Salir →'), () => onDone(), st.bought ? 'btn gold' : 'btn ghost');
    leave.dataset.fateAction = 'done';
    sh.dockRight.append(leave);
    G.UI.show('scr-journey');
  }

  function rollMysteryEggOutcome(run, rng = Math.random) {
    const pool = (run?.pool || G.DEX || []).filter(m => m && G.SPRITE_META?.[m.dex]);
    const pickPool = () => pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]?.dex || 25;
    const r = rng();
    if (r < 0.25) {
      return { kind: 'random1', dex: pickPool(), rank: 1, transcendent: false };
    }
    if (r < 0.60) {
      const squadMons = [run?.captain, ...(G.Squad?.roster || [])].filter(Boolean);
      const picked = squadMons.length ? squadMons[Math.min(squadMons.length - 1, Math.floor(rng() * squadMons.length))] : null;
      const dex = picked ? rootOf(picked.dex) : pickPool();
      return { kind: 'squad1', dex: G.DEX_BY?.[dex] ? dex : pickPool(), rank: 1, transcendent: false };
    }
    if (r < 0.85) {
      return { kind: 'random2', dex: pickPool(), rank: 2, transcendent: false };
    }
    if (r < 0.95) {
      return { kind: 'random3', dex: pickPool(), rank: 3, transcendent: false };
    }
    return { kind: 'transcendent1', dex: pickPool(), rank: 1, transcendent: true };
  }

  function advanceMysteryEggs(run, rng = Math.random) {
    if (!run?.mysteryEggs?.length) return [];
    const ready = [];
    const keep = [];
    for (const egg of run.mysteryEggs) {
      egg.daysLeft = Math.max(0, (egg.daysLeft || 1) - 1);
      if (egg.daysLeft <= 0) ready.push(egg);
      else keep.push(egg);
    }
    run.mysteryEggs = keep;
    const hatched = [];
    for (const egg of ready) {
      const outcome = rollMysteryEggOutcome(run, rng);
      const finalDex = G.ExpeditionRules?.formForRank ? G.ExpeditionRules.formForRank(outcome.dex, outcome.rank) : outcome.dex;
      const mon = G.DEX_BY?.[finalDex] || G.DEX_BY?.[outcome.dex];
      const p = G.Squad?.recruit?.(outcome.dex, null, outcome.rank, { poolCopies: 0, transcendent: outcome.transcendent });
      hatched.push({ egg, ...outcome, dex: p?.dex || finalDex, mon, recruited: !!p });
    }
    return hatched;
  }

  let hatchModal = null;
  function openHatchModal(results, onDone) {
    if (!results?.length || typeof document === 'undefined') { onDone?.(); return; }
    if (hatchModal) { hatchModal.remove(); hatchModal = null; }
    let idx = 0;

    const overlay = node('div', 'megg-hatch-overlay');
    overlay.id = 'megg-hatch-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    document.body.append(overlay);
    hatchModal = overlay;

    const showOne = () => {
      overlay.replaceChildren();
      const item = results[idx];
      const calm = !!G.Settings?.get?.('calm');
      const card = node('section', 'megg-hatch-card' + (item.transcendent ? ' is-transcendent' : ''));
      const stage = node('div', 'megg-hatch-stage');
      const eggEl = node('div', 'megg-hatch-egg', '🥚');
      eggEl.style.setProperty('--egg-hue', String(item.egg?.hue || 260));
      const flash = node('div', 'megg-hatch-flash');
      const reveal = node('div', 'megg-hatch-reveal hidden');
      const sprite = G.UI?.spriteCanvas ? G.UI.spriteCanvas(item.dex, 112, 112, { portrait: true, hero: true, shadow: false }) : node('span', '', '✨');
      const title = node('h3', '', T(item.mon?.name || String(item.dex)) + ' ' + '★'.repeat(item.rank));
      const tag = node('span', 'megg-hatch-tag' + (item.transcendent ? ' rainbow' : ''),
        item.transcendent
          ? L('✦ 超凡宝可梦 · 等级属性成长 ×2', '✦ Transcendent · 2× Level Growth', '✦ Trascendente · Crecimiento ×2')
          : item.rank === 3 ? L('三星稀有孵化！', '3★ Rare Hatch!', '¡Eclosión 3★!')
          : item.rank === 2 ? L('二星孵化！', '2★ Hatch!', '¡Eclosión 2★!')
          : item.kind === 'squad1' ? L('小队同族孵化', 'Squad Match Hatch', 'Compañero del equipo')
          : L('神秘蛋孵化', 'Mystery Egg Hatch', 'Eclosión misteriosa'));
      reveal.append(sprite, title, tag);
      stage.append(eggEl, flash, reveal);

      const nextBtn = btn(idx + 1 < results.length ? L('下一颗蛋 →', 'Next Egg →', 'Siguiente →') : L('收下伙伴', 'Welcome!', '¡Genial!'), () => {
        idx++;
        if (idx < results.length) showOne();
        else { overlay.remove(); hatchModal = null; onDone?.(); }
      }, 'btn gold megg-hatch-btn');
      nextBtn.disabled = !calm;

      card.append(node('small', 'megg-hatch-kicker', L(`神秘的蛋孵化 (${idx + 1}/${results.length})`, `Mystery Egg Hatch (${idx + 1}/${results.length})`, `Eclosión (${idx + 1}/${results.length})`)), stage, nextBtn);
      overlay.append(card);

      const finishReveal = () => {
        eggEl.classList.add('hidden');
        reveal.classList.remove('hidden');
        nextBtn.disabled = false;
        G.Audio?.sfx?.('confirm');
      };
      if (calm) {
        finishReveal();
      } else {
        eggEl.classList.add('wobble');
        setTimeout(() => { flash.classList.add('boom'); }, 950);
        setTimeout(() => { finishReveal(); }, 1220);
      }
    };
    showOne();
  }

  // ==================== (6) 趣味竞赛 ====================
  function openContest(run, onDone) {
    run.phase = 'fate-contest';
    run.fateState = { step: 'pick-contest', contestId: null, result: null };
    renderContest(run, onDone);
  }

  function renderContest(run, onDone) {
    const st = run.fateState || { step: 'pick-contest' };
    const sh = G.ExpeditionEventUI.shell(run, { title: L('趣味竞赛', 'Fun Contest', 'Concurso'), isFate: true, extraClasses: ['fate-event-room'] });

    if (st.step === 'pick-contest') {
      const grid = node('div', 'shop-cards-grid fate-result-grid');
      for (const ct of CONTESTS) {
        const card = node('article', 'shop-mon-card q-4');
        card.style.setProperty('--q', ct.color);
        const top = node('div', 'shop-card-top');
        top.append(node('span', 'shop-rarity-pill', L('趣味赛事', 'Contest', 'Concurso')), node('span', 'shop-status-pill owned', '10 G'));
        const hero = node('div', 'shop-card-hero');
        hero.append(node('div', 'shop-sprite-stage event-item-stage fate-chest-ico', ct.icon), node('h3', 'shop-card-name', loc(ct.name)));
        const body = node('div', 'shop-card-body');
        body.append(node('div', 'shop-card-trait', loc(ct.hint)));
        const foot = node('div', 'shop-card-foot');
        const joinBtn = btn(L('报名 · 10 G', 'Enter · 10 G', 'Participar · 10 G'), () => {
          if (run.gold < 10) { G.UI.toast(L('金币不足', 'Not enough gold', 'Oro insuficiente')); return; }
          run.gold -= 10;
          st.contestId = ct.id;
          st.step = 'pick-mon';
          G.Audio?.sfx?.('buy');
          renderContest(run, onDone);
        }, 'btn gold shop-buy-btn');
        joinBtn.dataset.contestPick = ct.id;
        joinBtn.disabled = run.gold < 10;
        foot.append(joinBtn);
        card.append(top, hero, body, foot);
        grid.append(card);
      }
      sh.stage.append(grid);
      const leave = btn(L('离开 →', 'Leave →', 'Salir →'), () => onDone(), 'btn ghost');
      leave.dataset.fateAction = 'done';
      sh.dockRight.append(leave);
    } else if (st.step === 'pick-mon') {
      const ct = CONTESTS.find(c => c.id === st.contestId) || CONTESTS[0];
      const bar = node('div', 'fate-contest-bar');
      bar.append(node('b', '', `${ct.icon} ${loc(ct.name)}`), node('span', '', loc(ct.hint)));
      sh.stage.append(bar);
      const grid = node('div', 'fate-contest-roster');
      const team = [run.captain, ...(G.Squad?.roster || [])].filter(Boolean);
      for (const p of team) {
        const adv = hasContestAdvantage(ct.id, p);
        const card = node('button', 'fate-contest-mon' + (adv ? ' has-adv' : ''));
        card.type = 'button';
        card.dataset.contestMon = p.dex;
        const sprite = G.UI?.spriteCanvas ? G.UI.spriteCanvas(p.dex, 56, 56, { portrait: true, hero: true, shadow: false, shiny: !!p.shiny }) : node('span', '', '⚡');
        card.append(sprite, node('b', '', T(p.mon.name)));
        if (adv) card.append(node('span', 'fate-adv-pill', '★ ' + L('优势', 'Adv.', 'Ventaja')));
        card.onclick = () => {
          const res = resolveContest(ct.id, p);
          if (res.won) {
            const gold = 20 + Math.floor(Math.random() * 11); // 20..30G
            run.gold += gold;
            const itemId = rollRandomSpecialItem(run.captain, null, false);
            const gotItem = itemId && G.Items.gain(run.captain, itemId) ? itemId : null;
            if (gotItem) G.Progress?.event?.('item', { id: gotItem });
            G.Squad?.refresh?.();
            G.Audio?.sfx?.('confirm');
            st.result = { won: true, adv: res.adv, dex: p.dex, name: T(p.mon.name), gold, itemId: gotItem };
          } else {
            const fruits = G.ExpeditionGrowth?.rollAllFruits?.(run.captain, 3) || [];
            for (const f of fruits) f.apply?.(run.captain);
            G.Squad?.refresh?.();
            G.Audio?.sfx?.('select');
            st.result = { won: false, adv: res.adv, dex: p.dex, name: T(p.mon.name), fruits: fruits.map(f => ({ title: f.title, desc: f.desc, color: f.color, rar: f.fruitRarity?.label || '' })) };
          }
          st.step = 'result';
          renderContest(run, onDone);
        };
        grid.append(card);
      }
      sh.stage.append(grid);
    } else {
      const r = st.result || {};
      const box = node('div', 'fate-contest-result' + (r.won ? ' is-win' : ' is-lose'));
      box.append(node('h3', '', r.won ? `🏆 ${r.name} ${L('夺冠！', 'Won!', '¡Ganó!')}` : `🍓 ${r.name} ${L('遗憾落败', 'Lost', 'Perdió')}`));
      if (r.won) {
        box.append(node('div', 'fate-win-gold', `+${r.gold} G`));
        if (r.itemId) box.append(itemCard(r.itemId, L('冠军奖品', 'Trophy Item', 'Premio')));
      } else {
        const fGrid = node('div', 'fate-consolation-grid');
        for (const f of r.fruits || []) {
          const fc = node('div', 'fate-consolation-chip');
          fc.style.setProperty('--fc', f.color || '#6de6a8');
          fc.append(node('b', '', f.title), node('small', '', f.desc));
          fGrid.append(fc);
        }
        box.append(fGrid);
      }
      sh.stage.append(box);
      const leave = btn(L('继续旅程 →', 'Continue →', 'Continuar →'), () => onDone(), 'btn gold');
      leave.dataset.fateAction = 'done';
      sh.dockRight.append(leave);
    }
    G.UI.show('scr-journey');
  }

  function open(kind, run, onDone) {
    if (kind === 'fate-treasure') return openTreasure(run, onDone);
    if (kind === 'fate-barter') return openBarter(run, onDone);
    if (kind === 'fate-berry-manor') return openBerryManor(run, onDone);
    if (kind === 'fate-berry-plant') return openBerryPlant(run, onDone);
    if (kind === 'fate-mystery-egg') return openMysteryEgg(run, onDone);
    if (kind === 'fate-contest') return openContest(run, onDone);
    return false;
  }

  function restoreView(run, onDone) {
    const ph = run?.phase;
    if (ph === 'fate-treasure') return renderTreasure(run, onDone);
    if (ph === 'fate-barter') return renderBarter(run, onDone);
    if (ph === 'fate-berry-manor') return renderBerryManor(run, onDone);
    if (ph === 'fate-berry-plant') return renderBerryPlant(run, onDone);
    if (ph === 'fate-mystery-egg') return renderMysteryEgg(run, onDone);
    if (ph === 'fate-contest') return renderContest(run, onDone);
    return false;
  }

  return {
    ADVENTURE_ROOTS, BERRY_TREES, TREE_BY, CONTESTS,
    isAdventurous, findAdventurousActor, nonInfiniteHeldItems, hasBarterItems,
    hasContestAdvantage, resolveContest, createMysteryEgg, rollMysteryEggOutcome,
    advanceMysteryEggs, openHatchModal, open, restoreView,
    beginBattle, onNewCycle, tickBattle, drawPlantedTrees,
    dmgBonus, drBonus, critBonus, agilityBonus
  };
})();
