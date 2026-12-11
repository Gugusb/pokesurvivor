/* ============ dex-catalog.js — 道具图鉴与羁绊图鉴（沿用双栏英雄横幅图鉴风格） ============ */
G.DexCatalog = (() => {
  const $ = id => document.getElementById(id);
  const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;
  const typeText = t => G.T(G.U.TYPE_NAME[t] || t);

  const STATE = {
    items: { cat: 'all', sub: 'all', stack: 'all', search: '', sel: null, tab: 'effect' },
    bonds: { cat: 'all', gen: 'all', sub: 'all', search: '', sel: null, tab: 'effect', layers: 100 }
  };

  let currentMode = null;
  let currentCallbacks = {};

  function shadeHex(hex, factor) {
    if (!hex || hex[0] !== '#' || hex.length !== 7) return '#4b5c8a';
    const r = Math.min(255, Math.max(0, Math.round(parseInt(hex.slice(1, 3), 16) * factor)));
    const g = Math.min(255, Math.max(0, Math.round(parseInt(hex.slice(3, 5), 16) * factor)));
    const b = Math.min(255, Math.max(0, Math.round(parseInt(hex.slice(5, 7), 16) * factor)));
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  /* =========================================================
     道具图鉴数据源
     ========================================================= */
  function activeDesc(item) {
    if (item.id === 'superpotion') {
      return L('Activa en combate (tecla 0): recupera 30% de los PS máximos. Recarga: 30s.', 'Active in battle (key 0): restores 30% max HP. Cooldown: 30s.', '战斗中主动使用（按键 0）：恢复自身 30% 最大生命，冷却 30 秒。');
    }
    if (item.id === 'pppotion') {
      return L('Activa en combate (tecla 0): el siguiente movimiento recupera 20 PP. Recarga: 90s.', 'Active in battle (key 0): next move restores 20 PP. Cooldown: 90s.', '战斗中主动使用（按键 0）：下一次施放的招式恢复 20 点 PP，冷却 90 秒。');
    }
    return L('Activa en combate (tecla 0): otorga +15 PP de reserva temporales. Recarga: 90s.', 'Active in battle (key 0): grants +15 temporary reserve PP. Cooldown: 90s.', '战斗中主动使用（按键 0）：立即获得 15 点临时备用 PP，冷却 90 秒。');
  }

  function buildItemCatalog(s) {
    const pack = s && G.CardPacks ? G.CardPacks.normalize(s) : { taken: {}, disabled: {} };
    const starterIds = new Set((G.STARTER_ITEMS || []).map(i => i.id));
    const list = [];

    // 1. 携带主动道具
    for (const a of Object.values(G.Items?.ACTIVE || {})) {
      list.push({
        id: 'active:' + a.id,
        rawId: a.id,
        sub: 'active',
        name: G.T(a.name),
        desc: activeDesc(a),
        icon: a.icon || a.id,
        color: a.id === 'superpotion' ? '#f58457' : a.id === 'pppotion' ? '#4fb4ff' : '#c07ef0',
        unlocked: true,
        enabled: true,
        boss: false,
        expeditionOnly: false,
        unique: true,
        source: L('Equipable en Pokédex (comparte hueco con Mega y Z)', 'Equip in Pokédex (shares slot with Mega & Z)', '图鉴携带槽位（与 Mega 石、Z 招式石共用）'),
        notes: [
          L(`Enfriamiento activo: ${a.cooldown}s`, `Active cooldown: ${a.cooldown}s`, `主动技能冷却：${a.cooldown} 秒`),
          L('Disponible desde el inicio en todos los modos.', 'Available from the start in all game modes.', '初始即可使用，适用于经典、联机与远征模式。')
        ]
      });
    }

    // 2. 局内特殊/被动/首领/远征道具
    for (const it of G.Items?.LIST || []) {
      const isStarter = starterIds.has(it.id);
      const isExp = !!it.expeditionOnly;
      const isBoss = !!it.boss;
      const sub = isExp ? 'expedition' : isBoss ? 'boss' : isStarter ? 'starter' : 'passive';
      const unlocked = !it.unlock || !!pack.taken?.['item:' + it.id];
      const enabled = unlocked && (!it.unlock || !pack.disabled?.[it.id]);
      const packName = isExp
        ? L('Paquete La larga marcha', 'Long March Pack', '长征之路卡包')
        : L('Paquete Primeros pasos', 'Beginner Pack', '初心者包');
      const color = isExp ? '#a87bff' : isBoss ? '#f0a83b' : (it.type ? G.U.TYPE_COLOR[it.type] : isStarter ? '#57b5ff' : '#58cc7b');

      const notes = [];
      if (it.infinite === false) {
        notes.push(L('Objeto único: máximo 1 copia por aventura.', 'Unique item: max 1 copy per run.', '唯一道具：单局最多持有 1 件，获取后不再重复出现。'));
      } else {
        notes.push(L('Acumulable: puedes conseguir varias copias en la misma partida.', 'Stackable: multiple copies stack in the same run.', '可叠加：同一局内可重复获取并叠加效果。'));
      }
      if (isExp) {
        notes.push(L('Exclusivo de Expedición (tienda de objetos o cofre de jefe).', 'Expedition exclusive (Supply Shop or Boss reward).', '远征模式专属：通过远征道具商店或关底首领奖励获得。'));
      } else if (isBoss) {
        notes.push(L('Aparece en cofres de Jefe y de Grieta.', 'Drops from Boss and Rift chests.', '通过首领宝箱或裂隙宝箱三选一获取。'));
      } else {
        notes.push(L('Aparece en cofres y elecciones de objetos durante la aventura.', 'Appears in adventure item drops and chests.', '可在对局宝箱、事件或远征道具商店中获取。'));
      }
      if (it.unlock) {
        notes.push(L(`Requiere desbloqueo previo en ${packName}.`, `Unlocked via ${packName}.`, `需先在「${packName}」抽取解锁，解锁后可在收藏管理自由开关。`));
      }

      list.push({
        id: 'item:' + it.id,
        rawId: it.id,
        sub,
        name: G.T(it.name),
        desc: G.T(it.desc),
        icon: G.Items.icon(it.id),
        color: color || '#58cc7b',
        unlocked,
        enabled,
        packUnlock: !!it.unlock,
        packName,
        boss: isBoss,
        expeditionOnly: isExp,
        unique: it.infinite === false,
        source: it.unlock ? packName : isBoss ? L('Cofre de Jefe / Grieta', 'Boss / Rift Chest', '首领 / 裂隙宝箱') : L('Botín de partida', 'In-run Loot', '局内基础掉落'),
        notes
      });
    }

    // 3. 18 属性 Z 招式石
    const zCount = Object.keys(s?.zAccess || {}).length;
    for (const t of G.ZMoves?.TYPES || []) {
      const col = G.U.TYPE_COLOR[t] || '#6b88ff';
      const tName = typeText(t);
      list.push({
        id: 'z:' + t,
        rawId: t,
        sub: 'z',
        name: tName + ' Z',
        desc: L(
          `Cristal Z de tipo ${tName}: permite potenciar movimientos de tipo ${tName} como ataque Z definitivo durante la batalla.`,
          `${tName}-type Z-Crystal: unleashes a high-power Z-Move from any matching ${tName}-type move in battle.`,
          `${tName}属性 Z 招式石：战斗中充能就绪后可消耗 Z 能量，将任意匹配的${tName}属性招式强化为高威力 Z 招式释放。`
        ),
        icon: 'type:' + t,
        color: col,
        unlocked: zCount > 0,
        enabled: zCount > 0,
        boss: false,
        expeditionOnly: false,
        unique: true,
        source: L('Permiso Z por duplicados de familia o paquete', 'Family Z Access via duplicates or Card Packs', '通过重复获得同进化链宝可梦或卡包解锁家族 Z 权限'),
        notes: [
          L('Comparte el hueco de objeto equipado con Superpociones y Megapiedras.', 'Shares the held item slot with Potions and Mega Stones.', '与伤药、Mega 进化石共用携带槽位。'),
          L(`Actualmente tienes permiso Z en ${zCount} familia(s) evolutiva(s).`, `Currently unlocked for ${zCount} evolution family/families.`, `当前账号已解锁 ${zCount} 个进化家族的 Z 携带权限。`),
          L('Al elegir un movimiento Z el tiempo se ralentiza; el enfriamiento empieza al finalizar el lanzamiento.', 'Time slows while choosing; cooldown begins after casting finishes.', '选择 Z 招式时进入慢动作子弹时间，整段释放完成后开始冷却。')
        ]
      });
    }

    // 4. Mega 进化石
    for (const f of G.Mega?.LIST || []) {
      const mTypes = G.MEGA_TYPES?.[f.id] || G.DEX_BY[f.dex]?.types || ['normal'];
      const col = G.U.TYPE_COLOR[mTypes[0]] || '#b86bff';
      const owned = !!G.Mega?.owns?.(s, f.id);
      const monLabel = G.Mega?.label?.(f.id) || f.name;
      list.push({
        id: 'mega:' + f.id,
        rawId: f.id,
        megaId: f.id,
        megaDex: f.dex,
        sub: 'mega',
        name: monLabel + ' · ' + L('Megapiedra', 'Mega Stone', 'Mega 进化石'),
        desc: L(
          `Permite a ${G.T(G.DEX_BY[f.dex]?.name || f.name)} megaevolucionar en ${monLabel} durante el combate: +30% PS máximos durante 60 s y cambio de tipos (${mTypes.map(typeText).join(' / ')}).`,
          `Allows ${G.T(G.DEX_BY[f.dex]?.name || f.name)} to Mega Evolve into ${monLabel} in battle: +30% Max HP for 60s with types ${mTypes.map(typeText).join(' / ')}.`,
          `装备后可让「${G.T(G.DEX_BY[f.dex]?.name || f.name)}」在战斗中进化为 ${monLabel}：最大生命 +30%、持续 60 秒，并切换为 ${mTypes.map(typeText).join(' / ')} 属性。`
        ),
        icon: 'megaStone',
        color: col,
        unlocked: owned,
        enabled: owned,
        boss: true,
        expeditionOnly: false,
        unique: true,
        source: L('Cofre de Grieta', 'Rift Chest', '裂隙宝箱掉落'),
        notes: [
          L('Comparte el hueco de objeto equipado con Superpociones y Cristales Z.', 'Shares the held item slot with Potions and Z-Crystals.', '与伤药、Z 招式石共用携带槽位。'),
          L('Tras alcanzar la forma final en partida, acumula energía con el tiempo y bajas.', 'Builds energy over time and defeats once in final evolution stage.', '对局内进化至最终形态后随时间与击杀积攒 Mega 能量触发。')
        ]
      });
    }

    return list;
  }

  function itemSummary(s) {
    const list = buildItemCatalog(s);
    const unlocked = list.filter(x => x.unlocked).length;
    return `${unlocked}/${list.length}`;
  }

  function visibleItems(list) {
    const st = STATE.items;
    const q = st.search.trim().toLowerCase();
    return list.filter(it => {
      if (st.cat === 'unlocked' && !it.unlocked) return false;
      if (st.cat === 'locked' && it.unlocked) return false;
      if (st.cat === 'boss' && !it.boss) return false;
      if (st.cat === 'expedition' && !it.expeditionOnly) return false;
      if (st.sub !== 'all' && it.sub !== st.sub) return false;
      if (st.stack === 'stack' && it.unique) return false;
      if (st.stack === 'unique' && !it.unique) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.desc.toLowerCase().includes(q) && !it.rawId.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderItemsMode() {
    const s = G.DB.save;
    const all = buildItemCatalog(s);
    const st = STATE.items;

    // 1. 搜索栏与随机按钮
    const search = $('dex-search');
    if (search) {
      search.placeholder = L('Buscar objeto o efecto...', 'Search item or effect...', '搜索道具名称或效果...');
      search.value = st.search;
      search.oninput = () => {
        st.search = search.value;
        $('dex-search-clear')?.classList.toggle('hidden', !st.search);
        renderItemsMode();
      };
    }
    const clr = $('dex-search-clear');
    if (clr) {
      clr.classList.toggle('hidden', !st.search);
      clr.onclick = () => {
        st.search = '';
        if (search) search.value = '';
        clr.classList.add('hidden');
        renderItemsMode();
      };
    }
    const fBtn = $('dex-filter-toggle');
    const fTray = $('dex-filters');
    if (fBtn && fTray) {
      fBtn.classList.remove('hidden');
      const open = fBtn.dataset.itemOpen === '1';
      fBtn.innerHTML = L('Tipo ▾', 'Stack ▾', '叠加 ▾');
      fBtn.classList.toggle('on', open || st.stack !== 'all');
      fBtn.onclick = () => {
        const next = fBtn.dataset.itemOpen !== '1';
        fBtn.dataset.itemOpen = next ? '1' : '0';
        fBtn.classList.toggle('on', next || st.stack !== 'all');
        fTray.classList.toggle('collapsed', !next);
      };
      fTray.classList.toggle('collapsed', !open);
      fTray.innerHTML = '';
      for (const [k, label] of [
        ['all', L('Todos', 'All', '全部类型')],
        ['stack', L('Acumulables', 'Stackable', '可叠加')],
        ['unique', L('Únicos / Equipo', 'Unique / Held', '唯一 / 携带')]
      ]) {
        const c = document.createElement('button');
        c.className = 'chip' + (st.stack === k ? ' on' : '');
        c.textContent = label;
        c.onclick = () => { st.stack = k; renderItemsMode(); };
        fTray.appendChild(c);
      }
    }

    const vis = visibleItems(all);
    if (!vis.some(x => x.id === st.sel)) st.sel = vis[0]?.id || null;

    const rnd = $('dex-random');
    if (rnd) {
      rnd.innerHTML = '↻ ' + L('Aleatorio', 'Random', '随机');
      rnd.onclick = () => {
        if (!vis.length) return;
        const pick = vis[Math.floor(Math.random() * vis.length)];
        G.Audio?.sfx?.('select');
        st.sel = pick.id;
        renderItemsMode();
        $('dex-grid')?.querySelector(`[data-item-id="${CSS.escape(pick.id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
    }

    // 2. 顶部 5 个状态胶囊
    const catBar = $('dex-cat-bar');
    if (catBar) {
      catBar.classList.remove('is-4col');
      catBar.innerHTML = '';
      for (const [k, label] of [
        ['all', L('Todos', 'All', '全部')],
        ['unlocked', L('Activos', 'Unlocked', '已解锁')],
        ['locked', L('Faltan', 'Locked', '未解锁')],
        ['boss', L('Jefe', 'Boss', '首领')],
        ['expedition', L('Exped.', 'Exped.', '远征')]
      ]) {
        const b = document.createElement('button');
        b.className = 'dex-cat-btn' + (st.cat === k ? ' on' : '');
        b.textContent = label;
        b.onclick = () => { st.cat = k; renderItemsMode(); };
        catBar.appendChild(b);
      }
    }

    // 3. 分类条（复用 dex-gen-strip）
    const gens = $('dex-gens');
    if (gens) {
      gens.innerHTML = '';
      const subs = [
        ['all', L('Todos', 'All', '全部分类')],
        ['active', L('Activos', 'Active', '主动携带')],
        ['passive', L('Básicos', 'Basic', '常规被动')],
        ['starter', L('Paquete', 'Pack', '卡包增益')],
        ['boss', L('Jefe', 'Boss', '首领宝箱')],
        ['expedition', L('Expedición', 'Expedition', '远征专属')],
        ['z', L('Cristal Z', 'Z-Crystal', 'Z 招式石')],
        ['mega', L('Megapiedra', 'Mega Stone', 'Mega 石')]
      ];
      for (const [k, label] of subs) {
        const cnt = k === 'all' ? all.length : all.filter(x => x.sub === k).length;
        const b = document.createElement('button');
        b.className = 'gen-tab' + (k === 'mega' ? ' mega-index' : '') + (st.sub === k ? ' on' : '');
        b.innerHTML = `<b>${label}</b><small>${cnt}</small>`;
        b.onclick = () => { st.sub = k; renderItemsMode(); };
        gens.appendChild(b);
      }
    }

    // 4. 卡片网格
    const grid = $('dex-grid');
    if (grid) {
      grid.innerHTML = '';
      for (const it of vis) {
        const cell = document.createElement('div');
        cell.className = 'cell dex-catalog-cell' + (it.unlocked ? '' : ' locked') + (it.id === st.sel ? ' on' : '');
        cell.dataset.itemId = it.id;
        cell.style.setProperty('--card-c', it.color);

        const tag = it.expeditionOnly
          ? L('Exped.', 'Exp.', '远征')
          : it.boss
            ? L('Jefe', 'Boss', '首领')
            : it.sub === 'active'
              ? L('Activo', 'Active', '主动')
              : it.sub === 'z'
                ? 'Z'
                : it.unique
                  ? L('Único', 'Unique', '唯一')
                  : '';
        if (tag) cell.insertAdjacentHTML('beforeend', `<span class="no">${tag}</span>`);
        if (!it.unlocked) cell.insertAdjacentHTML('beforeend', `<span class="dex-lock-ico" aria-hidden="true">🔒</span>`);
        else if (!it.enabled) cell.insertAdjacentHTML('beforeend', `<span class="badge-r" title="${L('Desactivado', 'Disabled', '卡包已关闭')}">⏸</span>`);

        if (it.megaId) {
          cell.appendChild(G.UI.spriteCanvas(it.megaId, 74, 62, { scale: 2, shadow: it.unlocked }));
        } else {
          const icoWrap = document.createElement('div');
          icoWrap.className = 'dex-catalog-ico';
          icoWrap.innerHTML = G.Icons.html(it.icon, 40);
          cell.appendChild(icoWrap);
        }
        cell.insertAdjacentHTML('beforeend', `<b>${it.name}</b>`);
        cell.onclick = () => { st.sel = it.id; renderItemsMode(); };
        grid.appendChild(cell);
      }
      if (!grid.children.length) {
        grid.innerHTML = `<p class="sub" style="grid-column:1/-1;text-align:center;padding:24px 8px;">${L('Ningún objeto coincide con este filtro.', 'No items match this filter.', '没有符合当前筛选条件的道具。')}</p>`;
      }
    }

    // 5. 底部进度条与快捷项
    const unlockedCount = all.filter(x => x.unlocked).length;
    const pct = all.length ? Math.round((unlockedCount / all.length) * 100) : 0;
    if ($('dex-prog-label')) $('dex-prog-label').textContent = L('Desbloqueo', 'Unlocked', '图鉴解锁');
    if ($('dex-prog-fill')) $('dex-prog-fill').style.width = `${pct}%`;
    if ($('dex-total')) $('dex-total').textContent = `${unlockedCount} / ${all.length}`;

    const strip = $('dex-quick-strip');
    if (strip) {
      strip.innerHTML = '';
      for (const qId of ['item:interestbond', 'item:metronomeitem', 'active:superpotion']) {
        const qi = all.find(x => x.id === qId);
        if (!qi) continue;
        const btn = document.createElement('button');
        btn.className = 'dex-quick-card' + (qi.unlocked ? ' is-ready' : '');
        btn.innerHTML = `<span class="dex-quick-ico">${G.Icons.html(qi.icon, 26)}</span><div class="dex-quick-meta"><small>${qi.expeditionOnly ? L('Expedición', 'Expedition', '远征推荐') : qi.unique ? L('Único', 'Unique', '唯一推荐') : L('Clásico', 'Classic', '常备推荐')}</small><b>${qi.name}</b></div>`;
        btn.onclick = () => {
          st.cat = 'all'; st.sub = 'all'; st.stack = 'all'; st.sel = qi.id;
          renderItemsMode();
        };
        strip.appendChild(btn);
      }
    }

    // 6. 左侧展示区
    const selected = vis.find(x => x.id === st.sel) || all.find(x => x.id === st.sel);
    renderItemDetail(selected, vis);
  }

  function renderItemDetail(it, vis) {
    const box = $('dex-detail');
    if (!box) return;
    if (!it) {
      box.innerHTML = `<div style="flex:1;display:grid;place-items:center;padding:30px;text-align:center;"><p class="sub">${L('Ningún objeto coincide con este filtro.', 'No items match this filter.', '没有符合当前筛选条件的道具。')}</p></div>`;
      return;
    }
    const st = STATE.items;
    const t1 = it.color || '#4b8fe2';
    const t2 = shadeHex(t1, 0.56);
    const subNames = {
      active: L('Objeto activo', 'Active Held Item', '携带主动道具'),
      passive: L('Objeto pasivo', 'Basic Passive Item', '常规被动道具'),
      starter: L('Objeto de paquete', 'Card Pack Item', '卡包基础增益'),
      boss: L('Objeto de Jefe', 'Boss / Rift Item', '首领 / 裂隙道具'),
      expedition: L('Objeto de Expedición', 'Expedition Exclusive', '远征专属道具'),
      z: L('Cristal Z', 'Z-Crystal', 'Z 招式石'),
      mega: L('Megapiedra', 'Mega Stone', 'Mega 进化石')
    };
    const statusText = !it.unlocked
      ? L('Bloqueado', 'Locked', '未解锁')
      : !it.enabled
        ? L('Desbloqueado · Desactivado', 'Unlocked · Disabled', '已解锁 · 卡包关闭中')
        : L('Disponible en partida', 'Active in Pool', '已加入对局池');
    const statusCls = !it.unlocked ? '' : it.enabled ? 'is-owned' : 'is-invite';

    box.innerHTML = '';
    const hero = document.createElement('div');
    hero.className = 'dex-hero dex-catalog-hero' + (it.unlocked ? '' : ' is-locked');
    hero.style.setProperty('--t1', t1);
    hero.style.setProperty('--t2', t2);

    const heroLeft = document.createElement('div');
    heroLeft.className = 'dex-hero-left';
    heroLeft.innerHTML = `
      <div class="dex-meta-row">
        <span class="dex-gen-pill">${subNames[it.sub] || ''}</span>
        <span class="dex-rar-pill">${it.unique ? L('Único ×1', 'Unique ×1', '唯一限持 1 件') : L('Acumulable', 'Stackable', '可无限叠加')}</span>
        ${it.boss ? `<span class="dex-rar-pill">${L('Botín de Jefe', 'Boss Tier', '首领级别')}</span>` : ''}
      </div>
      <div class="dex-name-row">
        <h3 class="dex-name">${it.name}</h3>
        <span class="dex-own-pill ${statusCls}">${it.unlocked ? '✓ ' : '🔒 '}${statusText}</span>
      </div>
      <div class="dex-types-row">
        <span class="dex-type-badge" style="background:rgba(15,20,36,.52);">${it.source}</span>
      </div>
      <p class="dex-catalog-hero-lead">${it.desc}</p>
    `;

    const heroRight = document.createElement('div');
    heroRight.className = 'dex-hero-right dex-catalog-hero-right';
    const pedWrap = document.createElement('div');
    pedWrap.className = 'dex-sprite-wrap';
    const ped = document.createElement('div');
    ped.className = 'dex-pedestal dex-item-pedestal';
    if (it.megaId) {
      const cv = document.createElement('canvas');
      cv.width = 160; cv.height = 142;
      cv.className = 'dex-hero-canvas';
      ped.appendChild(cv);
      pedWrap.appendChild(ped);
      G.UI.sprite(cv, it.megaId, { lively: true, spin: it.unlocked, shadow: false, scale: 3, hero: true });
    } else {
      ped.innerHTML = `<div class="dex-item-hero-ico">${G.Icons.html(it.icon, 76)}</div>`;
      pedWrap.appendChild(ped);
    }
    const sideSummary = document.createElement('div');
    sideSummary.className = 'dex-catalog-kv';
    sideSummary.innerHTML = `
      <div><small>${L('Categoría', 'Category', '道具分类')}</small><b>${subNames[it.sub] || ''}</b></div>
      <div><small>${L('Acumulación', 'Stacking', '叠加规则')}</small><b>${it.unique ? L('Único (1 máx.)', 'Unique (Max 1)', '唯一（上限 1）') : L('Acumulable', 'Stackable', '可多件叠加')}</b></div>
      <div><small>${L('Origen', 'Source', '获取来源')}</small><b>${it.source}</b></div>
    `;
    heroRight.append(pedWrap, sideSummary);
    hero.append(heroLeft, heroRight);
    box.appendChild(hero);

    // 悬浮标签栏
    const tabWrap = document.createElement('div');
    tabWrap.className = 'dex-tabbar-wrap';
    const tabBar = document.createElement('div');
    tabBar.className = 'dex-tabbar';
    for (const [tid, ico, lbl] of [
      ['effect', 'book', L('Efecto y reglas', 'Effect & Mechanics', '效果详情')],
      ['obtain', 'cards', L('Obtención y uso', 'Source & Unlock', '获取与规则')]
    ]) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'dex-tab' + (st.tab === tid ? ' on' : '');
      tb.innerHTML = `<span class="dex-tab-ico">${G.Icons.html(ico, 13)}</span><span>${lbl}</span>`;
      tb.onclick = () => { st.tab = tid; renderItemDetail(it, vis); };
      tabBar.appendChild(tb);
    }
    tabWrap.appendChild(tabBar);
    box.appendChild(tabWrap);

    const body = document.createElement('div');
    body.className = 'dex-body';
    if (st.tab === 'effect') {
      const mainCard = document.createElement('div');
      mainCard.className = 'dex-card';
      mainCard.innerHTML = `
        <div class="dex-card-title">
          <span>${L('Descripción de efecto', 'Effect Description', '效果说明')}</span>
          <span class="dex-status-tag ${it.unlocked ? 'ok' : 'warn'}">${statusText}</span>
        </div>
        <p class="dex-ability-desc" style="font-size:14.5px;color:#fff;">${it.desc}</p>
      `;
      body.appendChild(mainCard);

      const notesCard = document.createElement('div');
      notesCard.className = 'dex-card';
      notesCard.innerHTML = `
        <div class="dex-card-title"><span>${L('Detalles de mecánica', 'Mechanics & Rules', '机制细节与规则')}</span></div>
        <ul class="dex-catalog-notes">${it.notes.map(n => `<li>${n}</li>`).join('')}</ul>
      `;
      body.appendChild(notesCard);
    } else {
      const srcCard = document.createElement('div');
      srcCard.className = 'dex-card';
      srcCard.innerHTML = `
        <div class="dex-card-title"><span>${L('Cómo obtenerlo', 'How to Obtain', '获取途径与状态')}</span></div>
        <div class="dex-kv-table">
          <div class="dex-kv-row"><span>${L('Fuente principal', 'Primary source', '主要来源')}</span><b>${it.source}</b></div>
          <div class="dex-kv-row"><span>${L('Modo aplicable', 'Game modes', '适用模式')}</span><b>${it.expeditionOnly ? L('Solo Expedición', 'Expedition Only', '仅远征模式') : L('Clásico · Cooperativo · Expedición', 'Classic · Co-op · Expedition', '经典 · 联机 · 远征通用')}</b></div>
          <div class="dex-kv-row"><span>${L('Estado actual', 'Account status', '当前账号状态')}</span><b>${statusText}</b></div>
        </div>
      `;
      body.appendChild(srcCard);

      if (it.packUnlock) {
        const actionCard = document.createElement('div');
        actionCard.className = 'dex-card';
        actionCard.innerHTML = `
          <div class="dex-card-title"><span>${L('Gestión en Paquetes de cartas', 'Card Pack Management', '卡包解锁与开关管理')}</span></div>
          <p class="dex-ability-desc">${L(`Este objeto pertenece a「${it.packName}」. Tras desbloquearlo puedes activarlo o desactivarlo en「Mi colección → Objetos」.`, `Belongs to ${it.packName}. Once unlocked, toggle it freely in Card Packs → My Collection → Items.`, `该道具属于「${it.packName}」；解锁后可在「卡包 → 收藏管理 → 道具池」随时启用或关闭。`)}</p>
          <div style="margin-top:10px;"><button type="button" class="btn small gold" id="dex-goto-packs">${L('Ir a Paquetes de cartas', 'Open Card Packs', '前往卡包界面')}</button></div>
        `;
        actionCard.querySelector('#dex-goto-packs')?.addEventListener('click', () => currentCallbacks.openCardPacks?.());
        body.appendChild(actionCard);
      } else if (it.megaDex && G.DEX_BY[it.megaDex]) {
        const mon = G.DEX_BY[it.megaDex];
        const linkCard = document.createElement('div');
        linkCard.className = 'dex-card';
        linkCard.innerHTML = `
          <div class="dex-card-title"><span>${L('Pokémon correspondiente', 'Compatible Pokémon', '对应 Mega 宝可梦')}</span></div>
          <p class="dex-ability-desc">${L(`Equipa esta megapiedra en la ficha de ${G.T(mon.name)}.`, `Equip this Mega Stone on ${G.T(mon.name)}'s Pokédex page.`, `可在「${G.T(mon.name)}」的宝可梦图鉴「特性装备」中佩戴此进化石。`)}</p>
          <div style="margin-top:10px;"><button type="button" class="btn small gold" id="dex-goto-mega-mon">${L('Ver ficha del Pokémon', 'View Pokémon', '前往查看宝可梦')}</button></div>
        `;
        linkCard.querySelector('#dex-goto-mega-mon')?.addEventListener('click', () => currentCallbacks.openPokemon?.(it.megaDex, 'abilities'));
        body.appendChild(linkCard);
      }
    }
    box.appendChild(body);

    const footer = document.createElement('div');
    footer.className = 'dex-footer';
    const fLeft = document.createElement('div');
    fLeft.className = 'dex-footer-left';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'dex-pill-btn';
    backBtn.setAttribute('data-back', '');
    backBtn.innerHTML = '← ' + L('Volver', 'Back', '返回');
    backBtn.onclick = () => currentCallbacks.onBack?.();
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'dex-pill-btn';
    prevBtn.textContent = '◀';
    prevBtn.onclick = () => step('items', -1);
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'dex-pill-btn';
    nextBtn.textContent = '▶';
    nextBtn.onclick = () => step('items', 1);
    fLeft.append(backBtn, prevBtn, nextBtn);

    const fRight = document.createElement('div');
    fRight.className = 'dex-footer-right';
    if (it.megaDex && G.DEX_BY[it.megaDex]) {
      const goMon = document.createElement('button');
      goMon.type = 'button';
      goMon.className = 'dex-cta-btn';
      goMon.innerHTML = G.Icons.html('megaStone', 17) + ' ' + G.T(G.DEX_BY[it.megaDex].name);
      goMon.onclick = () => currentCallbacks.openPokemon?.(it.megaDex, 'abilities');
      fRight.appendChild(goMon);
    } else if (it.packUnlock && !it.unlocked) {
      const goPack = document.createElement('button');
      goPack.type = 'button';
      goPack.className = 'dex-cta-btn';
      goPack.innerHTML = G.Icons.html('cards', 17) + ' ' + L('Desbloquear en Paquetes', 'Unlock in Packs', '前往卡包解锁');
      goPack.onclick = () => currentCallbacks.openCardPacks?.();
      fRight.appendChild(goPack);
    }
    footer.append(fLeft, fRight);
    box.appendChild(footer);
  }

  /* =========================================================
     羁绊图鉴数据源
     ========================================================= */
  const TYPE_VALUE_LABELS = {
    mark: ['Marca', 'Mark', '印记增伤'],
    dot: ['Daño continuo', 'Damage over time', '持续伤害系数'],
    blast: ['Explosión', 'Burst', '爆发伤害系数'],
    slow: ['Ralentización', 'Slow', '减速'],
    heal: ['Curación', 'Healing', '恢复比例'],
    chain: ['Rayo', 'Lightning', '闪电链系数'],
    speed: ['Velocidad', 'Speed', '移速提升'],
    freeze: ['Congelación', 'Freeze', '冻结时长'],
    crit: ['Crítico', 'Critical damage', '暴伤提升'],
    spikes: ['Esquirlas', 'Shards', '冰刺数'],
    knock: ['Empuje', 'Knockback', '击退提升'],
    interval: ['Intervalo', 'Interval', '护盾间隔'],
    shields: ['Escudos', 'Shields', '护盾上限'],
    quake: ['Terremoto', 'Quake', '地震系数'],
    pulse: ['Ráfaga', 'Gust', '风压系数'],
    aura: ['Viento continuo', 'Continuous wind', '持续风压系数'],
    vulnerability: ['Marca', 'Mark', '每层易伤'],
    cluster: ['Enjambre', 'Swarm', '每层继承比例'],
    inherit: ['Herencia', 'Inheritance', '牺牲继承比例'],
    impact: ['Impacto', 'Impact', '悬岩系数'],
    drain: ['Drenaje', 'Drain', '当前生命流失'],
    damage: ['Daño', 'Damage', '伤害提升'],
    size: ['Tamaño', 'Size', '范围提升'],
    meteor: ['Meteoros', 'Meteors', '龙星群系数'],
    chance: ['Probabilidad', 'Chance', '触发几率'],
    reflect: ['Reflejo', 'Reflection', '双防反伤系数'],
    reduction: ['Reducción', 'Reduction', '每名成员减伤'],
    threshold: ['Umbral', 'Threshold', '处决生命线'],
    execute: ['Ejecución', 'Execution', '额外处决伤害']
  };

  function classKindSubs(kind) {
    const groups = G.SquadBonds?.GROUPS || {};
    const names = [];
    for (const [sub, grp] of Object.entries(groups)) {
      if (grp === kind) {
        names.push(G.LeaderAbilitiesUI?.kindLabel?.(sub) || sub);
      }
    }
    return [...new Set(names)];
  }

  function sampleMoveIconForClass(kind) {
    const groups = G.SquadBonds?.GROUPS || {};
    for (const m of G.Moves?.LIST || []) {
      if (groups[m.kind] === kind) return 'move:' + m.id;
    }
    return 'bond';
  }

  function buildBondCatalog() {
    const list = [];

    // 1. 属性羁绊（18）
    for (const def of G.TypeBondDefs?.LIST || []) {
      const tName = typeText(def.id);
      const col = G.U.TYPE_COLOR[def.id] || '#5fcb6a';
      const desc = def.description?.[G.I18n?.lang] || def.description?.en || '';
      list.push({
        id: 'type:' + def.id,
        rawId: def.id,
        cat: 'type',
        name: tName + ' · ' + L('Vínculo de tipo', 'Type Bond', '属性羁绊'),
        shortName: tName,
        badge: '2 / 5',
        icon: 'type:' + def.id,
        color: col,
        color2: shadeHex(col, 0.58),
        thresholds: [2, 5],
        desc,
        def
      });
    }

    // 2. 职业羁绊（9）
    const visuals = G.EconomyConfig?.classBonds?.visuals || {};
    for (const kind of G.SquadBonds?.KINDS || []) {
      const name = G.SquadBonds.label(kind);
      const pal = visuals[kind] || [];
      const col = pal[1] || (kind === 'buff' ? '#5fe08a' : '#7b8cff');
      const col2 = pal[0] || shadeHex(col, 0.56);
      const [th1, th2] = G.SquadBonds?.thresholds ? G.SquadBonds.thresholds(kind) : [3, kind === 'buff' ? 5 : 7];
      list.push({
        id: 'class:' + kind,
        rawId: kind,
        cat: 'class',
        name: name + ' · ' + L('Vínculo de oficio', 'Class Bond', '职业羁绊'),
        shortName: name,
        badge: `${th1} / ${th2}`,
        icon: sampleMoveIconForClass(kind),
        color: col,
        color2: col2,
        palette: pal,
        thresholds: [th1, th2],
        subs: classKindSubs(kind),
        desc: G.SquadBonds.describeAt(kind, 0, th2)
      });
    }

    // 3. 蛋组标签（15）
    const eggColors = ['#e07a5f', '#4ea8de', '#80ed99', '#90dbf4', '#f4a261', '#ffafcc', '#6bcb77', '#b5838d', '#48cae4', '#adb5bd', '#9d4edd', '#3a86ff', '#e7c6ff', '#5e60ce', '#7c8ba1'];
    for (let id = 1; id <= 15; id++) {
      const name = G.ExpeditionTerms?.egg?.(id) || `#${id}`;
      const col = eggColors[id - 1] || '#7c8ba1';
      list.push({
        id: 'egg:' + id,
        rawId: id,
        cat: 'egg',
        name,
        shortName: name,
        badge: L('Huevo', 'Egg', '蛋组'),
        icon: 'luckyegg',
        color: col,
        color2: shadeHex(col, 0.56),
        thresholds: [],
        desc: L(
          `Grupo huevo ${name}: registra capas propias en el equipo (base 1) y sirve para emparejar materiales del mismo rango en la Sala de Entrenamiento Pokémon.`,
          `${name} Egg Group: tracked in squad tags (base 1 stack) and used to match same-star breakthrough materials in the Pokémon Training Room.`,
          `${name}：小队远征蛋组标签（初始基础 1 层），主要用于「宝可梦训练室」突破时匹配同星级、同蛋组的材料队员。`
        )
      });
    }

    // 4. 特殊羁绊（72）
    const genAccents = { 1: '#e06b5c', 2: '#e2b24e', 3: '#56c69c', 4: '#7da8ff', 5: '#9fb0c8', 6: '#d978c8', 7: '#ff9654', 8: '#d4687d', 9: '#9b72ff' };
    const catAccents = { combat: '#64a8ff', econ: '#ffd257', hybrid: '#d684ff' };
    const lang = G.I18n?.lang || 'es';
    for (const sb of G.SPECIAL_BONDS || []) {
      const title = sb.name?.[lang] || sb.name?.en || sb.id;
      const desc = sb.desc?.[lang] || sb.desc?.en || '';
      const familyNames = sb.families.map(f => G.T(G.DEX_BY?.[f]?.name || String(f)));
      const col = genAccents[sb.gen] || '#7ca8ff';
      list.push({
        id: 'special:' + sb.id,
        rawId: sb.id,
        cat: 'special',
        gen: sb.gen,
        category: sb.category || 'combat',
        families: sb.families,
        familyNames,
        name: title + ' · ' + L('Vínculo especial', 'Special Bond', '特殊羁绊'),
        shortName: title,
        badge: 'G' + sb.gen + ' · ' + sb.families.length,
        icon: 'bond',
        leadDex: sb.families[0],
        color: col,
        color2: catAccents[sb.category] || shadeHex(col, 0.56),
        thresholds: [sb.families.length],
        desc,
        specialBond: sb
      });
    }

    return list;
  }

  function bondSummary() {
    const types = (G.TypeBondDefs?.LIST || []).length;
    const classes = (G.SquadBonds?.KINDS || []).length;
    const specials = (G.SPECIAL_BONDS || []).length;
    return String(types + classes + 15 + specials);
  }

  function matchingMonsForBond(b) {
    if (b.cat === 'type') {
      return G.DEX.filter(p => p.types.includes(b.rawId));
    }
    if (b.cat === 'class') {
      const groups = G.SquadBonds?.GROUPS || {};
      return G.DEX.filter(p => {
        const sid = G.startMoveOf?.(p.dex);
        const m = G.Moves?.BY_ID?.[sid];
        return m && (groups[m.kind] || m.kind) === b.rawId;
      });
    }
    if (b.cat === 'special') {
      return G.DEX.filter(p => b.families.includes(G.MonProgression?.rootFor ? G.MonProgression.rootFor(p.dex) : p.dex));
    }
    return G.DEX.filter(p => (G.EGG_GROUPS?.[p.dex] || [15]).includes(b.rawId));
  }

  function visibleBonds(list) {
    const st = STATE.bonds;
    const q = st.search.trim().toLowerCase();
    return list.filter(b => {
      if (st.cat !== 'all' && b.cat !== st.cat) return false;
      if (st.cat === 'special' && st.gen !== 'all' && b.gen !== +st.gen) return false;
      if (q) {
        const subStr = (b.subs || []).join(' ').toLowerCase();
        const famStr = (b.familyNames || []).join(' ').toLowerCase();
        if (!b.name.toLowerCase().includes(q) && !b.desc.toLowerCase().includes(q) && !subStr.includes(q) && !famStr.includes(q)) return false;
      }
      return true;
    });
  }

  function renderBondsMode() {
    const all = buildBondCatalog();
    const st = STATE.bonds;

    const search = $('dex-search');
    if (search) {
      search.placeholder = L('Buscar vínculo o efecto...', 'Search bond or effect...', '搜索羁绊名称或效果...');
      search.value = st.search;
      search.oninput = () => {
        st.search = search.value;
        $('dex-search-clear')?.classList.toggle('hidden', !st.search);
        renderBondsMode();
      };
    }
    const clr = $('dex-search-clear');
    if (clr) {
      clr.classList.toggle('hidden', !st.search);
      clr.onclick = () => {
        st.search = '';
        if (search) search.value = '';
        clr.classList.add('hidden');
        renderBondsMode();
      };
    }
    $('dex-filter-toggle')?.classList.add('hidden');
    $('dex-filters')?.classList.add('collapsed');

    const vis = visibleBonds(all);
    if (!vis.some(x => x.id === st.sel)) st.sel = vis[0]?.id || null;

    const rnd = $('dex-random');
    if (rnd) {
      rnd.innerHTML = '↻ ' + L('Aleatorio', 'Random', '随机');
      rnd.onclick = () => {
        if (!vis.length) return;
        const pick = vis[Math.floor(Math.random() * vis.length)];
        G.Audio?.sfx?.('select');
        st.sel = pick.id;
        renderBondsMode();
        $('dex-grid')?.querySelector(`[data-bond-id="${CSS.escape(pick.id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
    }

    // 分类胶囊（5 栏）
    const catBar = $('dex-cat-bar');
    if (catBar) {
      catBar.classList.remove('is-4col');
      catBar.innerHTML = '';
      for (const [k, label] of [
        ['all', L('Todos', 'All', '全部')],
        ['type', L('Tipo', 'Type', '属性')],
        ['class', L('Oficio', 'Class', '职业')],
        ['egg', L('Huevo', 'Egg', '蛋组')],
        ['special', L('Especiales', 'Special', '特殊羁绊')]
      ]) {
        const b = document.createElement('button');
        b.className = 'dex-cat-btn' + (st.cat === k ? ' on' : '');
        b.textContent = label;
        b.onclick = () => { st.cat = k; if (k !== 'special') st.gen = 'all'; renderBondsMode(); };
        catBar.appendChild(b);
      }
    }

    // 子条带：展示规则速览或特殊羁绊世代筛选
    const gens = $('dex-gens');
    if (gens) {
      gens.innerHTML = '';
      if (st.cat === 'special') {
        const specAll = all.filter(x => x.cat === 'special');
        const pill = (gKey, label, cnt) => {
          const b = document.createElement('button');
          b.className = 'gen-tab' + (st.gen === gKey ? ' on' : '');
          b.innerHTML = `<b>${label}</b><small>${cnt}</small>`;
          b.onclick = () => { st.gen = gKey; renderBondsMode(); };
          gens.appendChild(b);
        };
        pill('all', L('Todas', 'All', '全部'), specAll.length);
        for (let g = 1; g <= 9; g++) {
          pill(String(g), 'G' + g, specAll.filter(x => x.gen === g).length);
        }
      } else {
        const specCount = (G.SPECIAL_BONDS || []).length;
        for (const [k, label, cnt] of [
          ['all', L('Todos', 'All', '全部'), all.length],
          ['type', L('2/5 Tipo', '2/5 Type', '属性'), 18],
          ['class', L('3/5–8 Oficio', '3/5–8 Class', '职业'), 9],
          ['egg', L('15 Huevos', '15 Eggs', '蛋组'), 15],
          ['special', L('Especiales', 'Special', '特殊'), specCount]
        ]) {
          const b = document.createElement('button');
          b.className = 'gen-tab' + (st.cat === k ? ' on' : '');
          b.innerHTML = `<b>${label}</b><small>${cnt}</small>`;
          b.onclick = () => { st.cat = k; if (k !== 'special') st.gen = 'all'; renderBondsMode(); };
          gens.appendChild(b);
        }
      }
    }

    const leadDexes = [...new Set(vis.filter(x => x.leadDex).map(x => x.leadDex))];
    if (leadDexes.length) G.Sprites?.preload?.(leadDexes, 5000, false);

    const grid = $('dex-grid');
    if (grid) {
      grid.innerHTML = '';
      for (const b of vis) {
        const cell = document.createElement('div');
        cell.className = 'cell dex-catalog-cell' + (b.id === st.sel ? ' on' : '');
        cell.dataset.bondId = b.id;
        cell.style.setProperty('--card-c', b.color);
        cell.insertAdjacentHTML('beforeend', `<span class="no" translate="no">${b.badge}</span>`);
        const icoWrap = document.createElement('div');
        icoWrap.className = 'dex-catalog-ico';
        if (b.cat === 'special' && b.leadDex && G.UI?.spriteCanvas) {
          icoWrap.appendChild(G.UI.spriteCanvas(b.leadDex, 40, 40, { portrait: true, static: true, shadow: false }));
        } else {
          icoWrap.innerHTML = G.Icons.html(b.icon, 40);
        }
        cell.appendChild(icoWrap);
        cell.insertAdjacentHTML('beforeend', `<b>${b.shortName}</b>`);
        cell.onclick = () => { st.sel = b.id; renderBondsMode(); };
        grid.appendChild(cell);
      }
      if (!grid.children.length) {
        grid.innerHTML = `<p class="sub" style="grid-column:1/-1;text-align:center;padding:24px 8px;">${L('Ningún vínculo coincide con este filtro.', 'No bonds match this filter.', '没有符合当前筛选条件的羁绊。')}</p>`;
      }
    }

    if ($('dex-prog-label')) $('dex-prog-label').textContent = L('Vínculos', 'Bonds', '图鉴收录');
    if ($('dex-prog-fill')) $('dex-prog-fill').style.width = '100%';
    if ($('dex-total')) $('dex-total').textContent = `${vis.length} / ${all.length}`;

    const strip = $('dex-quick-strip');
    if (strip) {
      strip.innerHTML = '';
      for (const qId of ['type:dragon', 'class:projectile', 'special:sb_g1_starters']) {
        const qb = all.find(x => x.id === qId);
        if (!qb) continue;
        const btn = document.createElement('button');
        btn.className = 'dex-quick-card';
        const icoEl = (qb.cat === 'special' && qb.leadDex && G.UI?.spriteCanvas)
          ? (() => { const sp = document.createElement('span'); sp.className = 'dex-quick-ico'; sp.appendChild(G.UI.spriteCanvas(qb.leadDex, 26, 26, { portrait: true, static: true, shadow: false })); return sp; })()
          : null;
        if (icoEl) {
          btn.appendChild(icoEl);
          btn.insertAdjacentHTML('beforeend', `<div class="dex-quick-meta"><small>${qb.badge}</small><b>${qb.shortName}</b></div>`);
        } else {
          btn.innerHTML = `<span class="dex-quick-ico">${G.Icons.html(qb.icon, 26)}</span><div class="dex-quick-meta"><small>${qb.badge}</small><b>${qb.shortName}</b></div>`;
        }
        btn.onclick = () => { st.cat = 'all'; st.gen = 'all'; st.sel = qb.id; renderBondsMode(); };
        strip.appendChild(btn);
      }
    }

    const selected = vis.find(x => x.id === st.sel) || all.find(x => x.id === st.sel);
    renderBondDetail(selected);
  }

  function renderBondDetail(b) {
    const box = $('dex-detail');
    if (!box) return;
    if (!b) {
      box.innerHTML = `<div style="flex:1;display:grid;place-items:center;padding:30px;text-align:center;"><p class="sub">${L('Ningún vínculo coincide con este filtro.', 'No bonds match this filter.', '没有符合当前筛选条件的羁绊。')}</p></div>`;
      return;
    }
    const st = STATE.bonds;
    const s = G.DB.save;
    const matches = matchingMonsForBond(b);
    const ownedMatches = matches.filter(m => s.owned[m.dex]);
    const catLabel = b.cat === 'type'
      ? L('Vínculo de tipo', 'Type Bond', '属性羁绊')
      : b.cat === 'class'
        ? L('Vínculo de oficio', 'Class Bond', '职业羁绊')
        : b.cat === 'special'
          ? L('Vínculo especial · Gen ' + b.gen, 'Special Bond · Gen ' + b.gen, '特殊羁绊 · 第 ' + b.gen + ' 世代')
          : L('Grupo huevo', 'Egg Group', '种族蛋组');

    box.innerHTML = '';
    const hero = document.createElement('div');
    hero.className = 'dex-hero dex-catalog-hero';
    hero.style.setProperty('--t1', b.color);
    hero.style.setProperty('--t2', b.color2 || shadeHex(b.color, 0.56));

    const heroLeft = document.createElement('div');
    heroLeft.className = 'dex-hero-left';
    const thBadges = b.cat === 'special'
      ? `<span class="dex-rar-pill">${L(`Despliega ${b.families.length} familias`, `Deploy ${b.families.length} families`, `上阵凑齐 ${b.families.length} 个家族`)}</span>`
      : b.thresholds.length
        ? b.thresholds.map((n, i) => `<span class="dex-rar-pill">${L(`Nivel ${i + 1}: ${n} especies`, `Tier ${i + 1}: ${n} species`, `${i + 1}段：${n} 名不同宝可梦`)}</span>`).join('')
        : `<span class="dex-rar-pill">${L('Etiqueta de entrenamiento', 'Training & Tag', '训练室突破匹配')}</span>`;
    heroLeft.innerHTML = `
      <div class="dex-meta-row">
        <span class="dex-gen-pill">${catLabel}</span>
        ${thBadges}
      </div>
      <div class="dex-name-row">
        <h3 class="dex-name">${b.shortName}</h3>
        <span class="dex-own-pill is-owned">${ownedMatches.length} / ${matches.length} ${L('poseídos', 'owned', '已拥有伙伴')}</span>
      </div>
      ${b.subs?.length ? `<div class="dex-types-row">${b.subs.map(sn => `<span class="dex-type-badge" style="background:rgba(15,20,36,.5);">${sn}</span>`).join('')}</div>` : ''}
      <p class="dex-catalog-hero-lead">${b.cat === 'type'
        ? L('Cuenta especies distintas de este tipo desplegadas en expedición (+Emblemas de Jefe). Escala con capas en 0 / 100 / 300.', 'Counts distinct deployed species of this type (+Boss Emblems). Scales across 0 / 100 / 300 stacks.', '统计远征上阵队伍中该属性的不同宝可梦数（叠加首领徽章）；数值按 0 / 100 / 300 羁绊层数线性插值。')
        : b.cat === 'class'
          ? L('Cuenta especies distintas con movimientos de este oficio. Escala con capas en 0 / 200 / 500 (mitad de pendiente >500).', 'Counts distinct deployed species with moves in this class. Scales across 0 / 200 / 500 stacks (half slope above 500).', '统计远征上阵队伍中拥有该职业招式的不同宝可梦数；数值按 0 / 200 / 500 羁绊层数插值（500 层后斜率减半）。')
          : b.cat === 'special'
            ? L('Vínculo de misma generación sin niveles: requiere todas las familias desplegadas a la vez (capitán o formación).', 'Same-generation family bond with no tiers: activates once every listed family is deployed (captain or formation).', '同世代指定家族限定羁绊，不设层数与二级效果；队伍上阵（队长或出战位）凑齐全部家族即生效。')
            : b.desc}</p>
    `;

    const heroRight = document.createElement('div');
    heroRight.className = 'dex-hero-right dex-catalog-hero-right';
    const pedWrap = document.createElement('div');
    pedWrap.className = 'dex-sprite-wrap';
    pedWrap.innerHTML = `<div class="dex-pedestal dex-item-pedestal"><div class="dex-item-hero-ico">${(b.cat === 'special' && b.leadDex) ? '' : G.Icons.html(b.icon, 76)}</div></div>`;
    if (b.cat === 'special' && b.leadDex && G.UI?.spriteCanvas) {
      pedWrap.querySelector('.dex-item-hero-ico')?.appendChild(G.UI.spriteCanvas(b.leadDex, 76, 76, { portrait: true, static: true, shadow: false }));
    }
    const sideKv = document.createElement('div');
    sideKv.className = 'dex-catalog-kv';
    const catNames = { combat: L('Combate', 'Combat', '战斗加成'), econ: L('Economía', 'Economy', '经济辅助'), hybrid: L('Híbrido', 'Hybrid', '战经混合') };
    sideKv.innerHTML = b.cat === 'type'
      ? `<div><small>${L('Activación', 'Thresholds', '激活门槛')}</small><b>2 / 5 ${L('especies', 'species', '名伙伴')}</b></div>
         <div><small>${L('Nodos de capas', 'Stack nodes', '层数插值节点')}</small><b>0 / 100 / 300</b></div>
         <div><small>${L('Especies compatibles', 'Matching Pokémon', '图鉴关联宝可梦')}</small><b>${matches.length}</b></div>`
      : b.cat === 'class'
        ? `<div><small>${L('Activación', 'Thresholds', '激活门槛')}</small><b>${b.thresholds.join(' / ')} ${L('especies', 'species', '名伙伴')}</b></div>
           <div><small>${L('Nodos de capas', 'Stack nodes', '层数插值节点')}</small><b>0 / 200 / 500+</b></div>
           <div><small>${L('Especies iniciales', 'Innate starters', '生得技能所属')}</small><b>${matches.length}</b></div>`
        : b.cat === 'special'
          ? `<div><small>${L('Generación', 'Generation', '所属世代')}</small><b>${L('Gen ' + b.gen, 'Gen ' + b.gen, '第 ' + b.gen + ' 世代')}</b></div>
             <div><small>${L('Familias requeridas', 'Required families', '所需家族')}</small><b>${b.families.length} ${L('familias', 'families', '个')}</b></div>
             <div><small>${L('Tipo de bono', 'Category', '羁绊类型')}</small><b>${catNames[b.category] || catNames.combat}</b></div>`
          : `<div><small>${L('Uso principal', 'Primary use', '主要用途')}</small><b>${L('Sala Pokémon', 'Training Room', '宝可梦训练室突破')}</b></div>
             <div><small>${L('Capas iniciales', 'Base stacks', '初始层数')}</small><b>1</b></div>
             <div><small>${L('Especies del grupo', 'Group species', '同蛋组宝可梦')}</small><b>${matches.length}</b></div>`;
    heroRight.append(pedWrap, sideKv);
    hero.append(heroLeft, heroRight);
    box.appendChild(hero);

    // 悬浮标签栏
    const tabWrap = document.createElement('div');
    tabWrap.className = 'dex-tabbar-wrap';
    const tabBar = document.createElement('div');
    tabBar.className = 'dex-tabbar';
    for (const [tid, ico, lbl] of [
      ['effect', 'bond', L('Efectos y escala', 'Effects & Scaling', '羁绊效果')],
      ['mons', 'friends', L(`Pokémon (${matches.length})`, `Pokémon (${matches.length})`, `关联宝可梦 (${matches.length})`)]
    ]) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'dex-tab' + (st.tab === tid ? ' on' : '');
      tb.innerHTML = `<span class="dex-tab-ico">${G.Icons.html(ico, 13)}</span><span>${lbl}</span>`;
      tb.onclick = () => { st.tab = tid; renderBondDetail(b); };
      tabBar.appendChild(tb);
    }
    tabWrap.appendChild(tabBar);
    box.appendChild(tabWrap);

    const body = document.createElement('div');
    body.className = 'dex-body';

    if (st.tab === 'effect') {
      if (b.cat === 'type') {
        const descCard = document.createElement('div');
        descCard.className = 'dex-card';
        descCard.innerHTML = `
          <div class="dex-card-title">
            <span>${L('Efectos de vínculo (2 / 5 especies)', 'Bond Effects (2 / 5 species)', '属性羁绊效果（2 名 / 5 名激活）')}</span>
            <span class="dex-status-tag ok">${L('Cada especie cuenta 1 vez', 'Unique species only', '同名只计 1 次')}</span>
          </div>
          <p class="dex-ability-desc" style="font-size:14px;color:#fff;">${b.desc}</p>
        `;
        body.appendChild(descCard);

        const simCard = document.createElement('div');
        simCard.className = 'dex-card dex-bond-slider-card';
        const presets = [0, 50, 100, 200, 300];
        const paintPreview = () => {
          const lv = Math.max(0, Math.min(500, st.layers | 0));
          const rows = Object.entries(b.def.values || {}).map(([key, nodes]) => {
            let cur = G.TypeBondDefs.interpolate(nodes, lv);
            if (['spikes', 'shields'].includes(key)) cur = Math.max(1, Math.floor(cur));
            if (key === 'interval') cur = Math.max(0.25, cur);
            if (key === 'threshold') cur = Math.min(0.95, cur);
            if (['slow', 'chance'].includes(key)) cur = Math.min(1, cur);
            const unit = ['freeze', 'interval'].includes(key) ? 's' : ['spikes', 'shields'].includes(key) ? '' : '%';
            const factor = unit === '%' ? 100 : 1;
            const fmt = n => Number((n * factor).toFixed(2)) + unit;
            const lbl = TYPE_VALUE_LABELS[key] ? L(...TYPE_VALUE_LABELS[key]) : key;
            return `<div class="dex-kv-row"><span>${lbl}</span><b translate="no">${fmt(cur)} <small style="color:#8fa2c7;font-weight:600;">(${fmt(nodes[0])} / ${fmt(nodes[1])} / ${fmt(nodes[2])})</small></b></div>`;
          }).join('');
          simCard.querySelector('.dex-kv-table').innerHTML = rows;
          simCard.querySelector('.dex-bond-lv-num').textContent = `${lv} ${L('capas', 'stacks', '层')}`;
          simCard.querySelectorAll('.dex-bond-preset').forEach(pb => pb.classList.toggle('on', +pb.dataset.lv === lv));
        };

        simCard.innerHTML = `
          <div class="dex-card-title">
            <span>${L('Calculadora por capas de vínculo', 'Stack Scaling Preview', '羁绊层数数值预览')}</span>
            <span class="dex-status-tag dex-bond-lv-num" translate="no"></span>
          </div>
          <div class="dex-bond-slider-bar">
            <input type="range" min="0" max="500" step="10" value="${Math.min(500, st.layers)}" id="dex-bond-range" aria-label="${L('Capas de vínculo', 'Bond stacks', '预览层数')}">
            <div class="dex-bond-presets">
              ${presets.map(lv => `<button type="button" class="dex-pill-btn dex-bond-preset" data-lv="${lv}" translate="no">${lv}</button>`).join('')}
            </div>
          </div>
          <div class="dex-kv-table" style="margin-top:10px;"></div>
        `;
        const rng = simCard.querySelector('#dex-bond-range');
        rng.oninput = () => { st.layers = +rng.value; paintPreview(); };
        simCard.querySelectorAll('.dex-bond-preset').forEach(pb => {
          pb.onclick = () => { st.layers = +pb.dataset.lv; rng.value = String(st.layers); paintPreview(); };
        });
        paintPreview();
        body.appendChild(simCard);
      } else if (b.cat === 'class') {
        const descCard = document.createElement('div');
        descCard.className = 'dex-card';
        const presets = [0, 100, 200, 500, 800];
        const paintClassPreview = () => {
          const lv = Math.max(0, Math.min(1000, st.layers | 0));
          const fullText = G.SquadBonds.describeAt(b.rawId, lv, b.thresholds[1]);
          const sc = G.SquadBonds.scale(lv);
          descCard.querySelector('.dex-bond-live-desc').textContent = fullText;
          descCard.querySelector('.dex-bond-lv-num').textContent = `${lv} ${L('capas', 'stacks', '层')} · ×${sc.toFixed(2)}`;
          descCard.querySelectorAll('.dex-bond-preset').forEach(pb => pb.classList.toggle('on', +pb.dataset.lv === lv));
        };
        descCard.innerHTML = `
          <div class="dex-card-title">
            <span>${L(`Efectos de oficio (${b.thresholds.join(' / ')} especies)`, `Class Effects (${b.thresholds.join(' / ')} species)`, `职业羁绊全段效果（${b.thresholds.join(' / ')} 名激活）`)}</span>
            <span class="dex-status-tag dex-bond-lv-num" translate="no"></span>
          </div>
          <p class="dex-ability-desc dex-bond-live-desc" style="font-size:13.5px;color:#fff;"></p>
          <div class="dex-bond-slider-bar" style="margin-top:12px;">
            <input type="range" min="0" max="1000" step="25" value="${Math.min(1000, st.layers)}" id="dex-bond-range" aria-label="${L('Capas de vínculo', 'Bond stacks', '预览层数')}">
            <div class="dex-bond-presets">
              ${presets.map(lv => `<button type="button" class="dex-pill-btn dex-bond-preset" data-lv="${lv}" translate="no">${lv}</button>`).join('')}
            </div>
          </div>
          ${b.palette?.length ? `<div class="dex-chip-row" style="margin-top:10px;align-items:center;"><span style="font-size:11.5px;color:#93a4c6;">${L('Paleta nivel máx.:', 'Max-tier VFX palette:', '满层特效配色：')}</span>${b.palette.map(c => `<span class="dex-palette-dot" style="background:${c};" title="${c}"></span>`).join('')}</div>` : ''}
        `;
        const rng = descCard.querySelector('#dex-bond-range');
        rng.oninput = () => { st.layers = +rng.value; paintClassPreview(); };
        descCard.querySelectorAll('.dex-bond-preset').forEach(pb => {
          pb.onclick = () => { st.layers = +pb.dataset.lv; rng.value = String(st.layers); paintClassPreview(); };
        });
        paintClassPreview();
        body.appendChild(descCard);

        const ruleCard = document.createElement('div');
        ruleCard.className = 'dex-card';
        ruleCard.innerHTML = `
          <div class="dex-card-title"><span>${L('Movimientos incluidos y reglas', 'Included Move Kinds & Rules', '包含招式类型与规则')}</span></div>
          <div class="dex-chip-row" style="margin-top:0;margin-bottom:8px;">${b.subs.map(sn => `<span class="dex-mini-pill info">${sn}</span>`).join('')}</div>
          <p class="dex-ability-desc">${L('Cada Pokémon desplegado cuenta como 1 por cada clase de movimiento que tenga. Los ataques Z no heredan los efectos de vínculo de oficio.', 'Each deployed species counts once per move class it carries. Z-Moves are excluded from class-bond modifications.', '每名出战宝可梦持有的所有招式类别均计入对应职业计数（同种不重复计）；Z 招式不享受职业羁绊加成。')}</p>
        `;
        body.appendChild(ruleCard);
      } else if (b.cat === 'special') {
        const specCard = document.createElement('div');
        specCard.className = 'dex-card';
        specCard.innerHTML = `
          <div class="dex-card-title">
            <span>${L('Efecto del vínculo especial', 'Special Bond Effect', '特殊羁绊效果')}</span>
            <span class="dex-status-tag ok">${L('Sin niveles · activación al completo', 'No tiers · full family set', '无层数 / 全员上阵激活')}</span>
          </div>
          <p class="dex-ability-desc" style="font-size:14.5px;color:#fff;">${b.desc}</p>
        `;
        body.appendChild(specCard);

        const famCard = document.createElement('div');
        famCard.className = 'dex-card';
        famCard.innerHTML = `
          <div class="dex-card-title">
            <span>${L('Familias necesarias (toca para abrir Pokédex)', 'Required Families (click for Pokédex)', '所需家族（点击跳转宝可梦图鉴）')}</span>
            <span class="dex-status-tag ok" translate="no">${b.families.length}</span>
          </div>
          <div class="dex-bond-match-grid"></div>
        `;
        const fGrid = famCard.querySelector('.dex-bond-match-grid');
        G.Sprites?.preload?.(b.families, 5000, false);
        for (const fDex of b.families) {
          const mp = G.DEX_BY?.[fDex];
          if (!mp) continue;
          const own = !!s.owned[fDex] || (s.invites?.[fDex] || 0) > 0;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'dex-mini-mon' + (own ? '' : ' is-locked');
          btn.appendChild(G.UI.spriteCanvas(fDex, 32, 32, { portrait: true, static: true, shadow: false }));
          btn.insertAdjacentHTML('beforeend', `<span>#${String(fDex).padStart(3, '0')} ${G.T(mp.name)}</span>`);
          btn.onclick = () => currentCallbacks.openPokemon?.(fDex);
          fGrid.appendChild(btn);
        }
        body.appendChild(famCard);
      } else {
        const eggCard = document.createElement('div');
        eggCard.className = 'dex-card';
        eggCard.innerHTML = `
          <div class="dex-card-title"><span>${L('Reglas del grupo huevo', 'Egg Group Rules', '蛋组规则说明')}</span></div>
          <p class="dex-ability-desc" style="font-size:14px;color:#fff;">${b.desc}</p>
          <p class="note" style="margin:10px 0 0;">${L('Los Pokémon de la pestaña「Pokémon」muestran todos los miembros de este grupo huevo.', 'Switch to the Pokémon tab to inspect and jump to every species in this egg group.', '切换到「关联宝可梦」页签可查看该蛋组下的全部宝可梦并一键跳转图鉴。')}</p>
        `;
        body.appendChild(eggCard);
      }
    } else {
      const card = document.createElement('div');
      card.className = 'dex-card';
      card.innerHTML = `
        <div class="dex-card-title">
          <span>${L('Pokémon compatibles', 'Compatible Pokémon', '关联宝可梦一览')}</span>
          <span class="dex-status-tag ok" translate="no">${ownedMatches.length} / ${matches.length}</span>
        </div>
        <p class="note" style="margin:0 0 10px;">${L('Pulsa cualquier Pokémon para abrir su ficha en la Pokédex.', 'Click any Pokémon to open its Pokédex entry.', '点击任意宝可梦即可直接跳转到其宝可梦图鉴详情页。')}</p>
        <div class="dex-bond-match-grid"></div>
      `;
      const mGrid = card.querySelector('.dex-bond-match-grid');
      const sorted = [...matches].sort((a, b2) => (!!s.owned[b2.dex] - !!s.owned[a.dex]) || (a.dex - b2.dex));
      for (const mp of sorted.slice(0, 120)) {
        const own = !!s.owned[mp.dex] || (s.invites?.[mp.dex] || 0) > 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dex-mini-mon' + (own ? '' : ' is-locked dex-is-sil');
        btn.appendChild(G.UI.spriteCanvas(mp.dex, 28, 28, { portrait: true }));
        btn.insertAdjacentHTML('beforeend', `<span>#${String(mp.dex).padStart(3, '0')} ${G.T(mp.name)}</span>`);
        btn.onclick = () => currentCallbacks.openPokemon?.(mp.dex);
        mGrid.appendChild(btn);
      }
      if (sorted.length > 120) {
        card.insertAdjacentHTML('beforeend', `<p class="note" style="margin:10px 0 0;">${L(`Mostrando 120 de ${sorted.length} especies.`, `Showing 120 of ${sorted.length} species.`, `当前展示前 120 种，共 ${sorted.length} 种关联宝可梦。`)}</p>`);
      }
      body.appendChild(card);
    }

    box.appendChild(body);

    const footer = document.createElement('div');
    footer.className = 'dex-footer';
    const fLeft = document.createElement('div');
    fLeft.className = 'dex-footer-left';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'dex-pill-btn';
    backBtn.setAttribute('data-back', '');
    backBtn.innerHTML = '← ' + L('Volver', 'Back', '返回');
    backBtn.onclick = () => currentCallbacks.onBack?.();
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'dex-pill-btn';
    prevBtn.textContent = '◀';
    prevBtn.onclick = () => step('bonds', -1);
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'dex-pill-btn';
    nextBtn.textContent = '▶';
    nextBtn.onclick = () => step('bonds', 1);
    fLeft.append(backBtn, prevBtn, nextBtn);

    const fRight = document.createElement('div');
    fRight.className = 'dex-footer-right';
    const toggleTab = document.createElement('button');
    toggleTab.type = 'button';
    toggleTab.className = 'dex-cta-btn';
    toggleTab.innerHTML = st.tab === 'effect'
      ? G.Icons.html('friends', 17) + ' ' + L(`Ver Pokémon (${matches.length})`, `View Pokémon (${matches.length})`, `查看关联宝可梦 (${matches.length})`)
      : G.Icons.html('bond', 17) + ' ' + L('Ver efectos', 'View Effects', '查看羁绊效果');
    toggleTab.onclick = () => { st.tab = st.tab === 'effect' ? 'mons' : 'effect'; renderBondDetail(b); };
    fRight.appendChild(toggleTab);

    footer.append(fLeft, fRight);
    box.appendChild(footer);
  }

  function step(mode, delta) {
    if (mode === 'items') {
      const vis = visibleItems(buildItemCatalog(G.DB.save));
      if (!vis.length) return;
      const idx = vis.findIndex(x => x.id === STATE.items.sel);
      const next = idx < 0 ? 0 : (idx + delta + vis.length) % vis.length;
      STATE.items.sel = vis[next].id;
      renderItemsMode();
      $('dex-grid')?.querySelector(`[data-item-id="${CSS.escape(STATE.items.sel)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else if (mode === 'bonds') {
      const vis = visibleBonds(buildBondCatalog());
      if (!vis.length) return;
      const idx = vis.findIndex(x => x.id === STATE.bonds.sel);
      const next = idx < 0 ? 0 : (idx + delta + vis.length) % vis.length;
      STATE.bonds.sel = vis[next].id;
      renderBondsMode();
      $('dex-grid')?.querySelector(`[data-bond-id="${CSS.escape(STATE.bonds.sel)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  function render(mode, callbacks = {}) {
    currentMode = mode;
    currentCallbacks = callbacks;
    if (mode === 'items') renderItemsMode();
    else if (mode === 'bonds') renderBondsMode();
  }

  return { render, step, itemSummary, bondSummary };
})();
