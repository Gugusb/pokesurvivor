/* ============ exchange.js — 神秘商店客户端核心（500 格周期池 / 折扣 / 好友分享） ============ */
G.Exchange = (() => {
  const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;
  const LOCAL_KEY = 'ps.mystery_shop.local.v1';

  const POOL_SIZE = 500;
  const USER_SLOTS = 10;
  const MAX_ACCEPTED_INVITES = 3;
  const HALF_DAY_MS = 12 * 3600 * 1000;
  const BJ_SHIFT_MS = 2 * 3600 * 1000; // 北京时间 10:00 / 22:00 刷新

  const ITEM_POOL = Object.freeze([
    { kind: 'pokeball_1', limit: 10, price: 1800, weight: 200 },
    { kind: 'pokeball_5', limit: 5, price: 8100, weight: 50 },
    { kind: 'pokeball_20', limit: 3, price: 32400, weight: 20 },
    { kind: 'ticket_1', limit: 10, price: 1000, weight: 50 },
    { kind: 'ticket_10', limit: 3, price: 9800, weight: 20 },
    { kind: 'ability_gem_1', limit: 10, price: 2500, weight: 50 },
    { kind: 'ability_gem_10', limit: 3, price: 20000, weight: 20 },
    { kind: 'mega_stone', limit: 1, price: 180000, weight: 1, concrete: 'mega' },
    { kind: 'skill_tm', limit: 1, price: 8000, weight: 20, concrete: 'tm' },
    { kind: 'ability_medal', limit: 1, price: 90000, weight: 5, concrete: 'medal' },
    { kind: 'coins_10000', limit: 10, price: 3000, weight: 50 },
    { kind: 'masterball_1', limit: 3, price: 60000, weight: 2 },
    { kind: 'shiny_egg', limit: 1, price: 80000, weight: 2, placeholder: true }
  ]);
  const ITEM_BY_KIND = Object.fromEntries(ITEM_POOL.map(x => [x.kind, x]));
  const ITEM_TOTAL_WEIGHT = ITEM_POOL.reduce((s, x) => s + x.weight, 0);

  const DISCOUNT_POOL = Object.freeze([
    { discount: 1.0, weight: 100 },
    { discount: 0.9, weight: 50 },
    { discount: 0.8, weight: 15 },
    { discount: 0.5, weight: 10 },
    { discount: 0.2, weight: 2 },
    { discount: 0.1, weight: 1 }
  ]);
  const DISCOUNT_TOTAL_WEIGHT = DISCOUNT_POOL.reduce((s, x) => s + x.weight, 0);

  function cycleInfo(nowMs = Date.now()) {
    const num = Math.floor((nowMs - BJ_SHIFT_MS) / HALF_DAY_MS);
    const startAt = num * HALF_DAY_MS + BJ_SHIFT_MS;
    const nextRefreshAt = (num + 1) * HALF_DAY_MS + BJ_SHIFT_MS;
    const bj = new Date(startAt + 8 * 3600 * 1000);
    const yyyy = bj.getUTCFullYear();
    const mm = String(bj.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(bj.getUTCDate()).padStart(2, '0');
    const hh = String(bj.getUTCHours()).padStart(2, '0');
    return { cycleId: `${yyyy}-${mm}-${dd}-${hh}`, cycleNum: num, startAt, nextRefreshAt };
  }

  function hashStr(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t = (t + 0x6d2b79f5) >>> 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pickWeighted(list, totalWeight, rng) {
    let roll = rng() * totalWeight;
    for (const entry of list) {
      roll -= entry.weight;
      if (roll < 0) return entry;
    }
    return list[list.length - 1];
  }

  function pickUserPositions(cycleId, uid) {
    const seed = hashStr(`mystery-shop:${cycleId}:${uid}`);
    const rng = mulberry32(seed);
    const chosen = [];
    const used = new Set();
    while (chosen.length < USER_SLOTS) {
      const pos = Math.floor(rng() * POOL_SIZE);
      if (used.has(pos)) continue;
      used.add(pos);
      chosen.push(pos);
    }
    return chosen;
  }

  function finalUnitPrice(basePrice, discount) {
    return Math.max(1, Math.ceil(basePrice * discount));
  }

  function formatPrice(n) {
    const num = Math.max(0, Math.round(Number(n) || 0));
    if (G.I18n?.lang === 'zh') {
      if (num >= 10000) {
        const wan = num / 10000;
        const s = (Math.round(wan * 100) / 100).toString();
        return s + '万';
      }
      return String(num);
    }
    if (num >= 10000) {
      const k = num / 1000;
      const s = (Math.round(k * 10) / 10).toString();
      return s + 'k';
    }
    return num.toLocaleString(G.I18n?.lang === 'en' ? 'en' : 'es');
  }

  function formatCountdown(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
  }

  function discountMeta(discount) {
    const d = Number(discount || 1);
    if (d <= 0.105) return { label: L('-90%', '90% OFF', '1折'), isDiscount: true, tier: 'd1' };
    if (d <= 0.205) return { label: L('-80%', '80% OFF', '2折'), isDiscount: true, tier: 'd2' };
    if (d <= 0.505) return { label: L('-50%', '50% OFF', '5折'), isDiscount: true, tier: 'd5' };
    if (d <= 0.805) return { label: L('-20%', '20% OFF', '8折'), isDiscount: true, tier: 'd8' };
    if (d <= 0.905) return { label: L('-10%', '10% OFF', '9折'), isDiscount: true, tier: 'd9' };
    return { label: L('Precio base', 'Base', '原价'), isDiscount: false, tier: 'd10' };
  }

  function isTmUnlocked(save, moveId) {
    if (!save || !moveId) return false;
    if (save.tmUnlocked?.[moveId]) return true;
    if (G.Research?.unlockedInnateTMs) {
      return G.Research.unlockedInnateTMs(save).includes(moveId);
    }
    return false;
  }

  let _megaById = null;
  function megaFormById(id) {
    if (!_megaById) {
      _megaById = Object.create(null);
      for (const f of (G.MEGA_FORMS || [])) {
        if (f?.id) _megaById[f.id] = f;
      }
    }
    return _megaById[id] || null;
  }

  let _tmById = null;
  function tmDefById(id) {
    if (!_tmById) {
      _tmById = Object.create(null);
      for (const s of (G.INNATE_SKILLS || [])) {
        if (s?.id) _tmById[s.id] = s;
      }
    }
    return _tmById[id] || null;
  }

  function slotMeta(slot, save = G.DB?.save) {
    const kind = slot?.kind;
    const subId = slot?.subId || null;
    const ico = (name, sz = 36) => G.Icons ? G.Icons.html(name, sz) : '';
    switch (kind) {
      case 'pokeball_1':
        return {
          kind, rarity: 'common', owned: false, placeholder: false,
          name: L('Poké Ball', 'Poké Ball', '宝可梦球'),
          sub: L('×1 · Captura en el Hogar', '×1 · Homestead capture', '×1 · 家园捕捉道具'),
          iconHtml: ico('ball', 36),
          qtyBadge: '×1'
        };
      case 'pokeball_5':
        return {
          kind, rarity: 'uncommon', owned: false, placeholder: false,
          name: L('Poké Ball ×5', 'Poké Ball ×5', '宝可梦球 ×5'),
          sub: L('Paquete de 5 bolas', 'Bundle of 5 Poké Balls', '含 5 颗宝可梦球'),
          iconHtml: ico('ball', 36),
          qtyBadge: '×5'
        };
      case 'pokeball_20':
        return {
          kind, rarity: 'rare', owned: false, placeholder: false,
          name: L('Poké Ball ×20', 'Poké Ball ×20', '宝可梦球 ×20'),
          sub: L('Paquete grande de 20 bolas', 'Bulk pack of 20 Poké Balls', '含 20 颗宝可梦球'),
          iconHtml: ico('ball', 36),
          qtyBadge: '×20'
        };
      case 'masterball_1':
        return {
          kind, rarity: 'legend', owned: false, placeholder: false,
          name: L('Master Ball', 'Master Ball', '大师球'),
          sub: L('Captura garantizada (100%)', 'Guaranteed 100% capture', '必定成功捕捉家园宝可梦'),
          iconHtml: ico('ball4', 36),
          qtyBadge: '×1'
        };
      case 'ticket_1':
        return {
          kind, rarity: 'common', owned: false, placeholder: false,
          name: L('Cupón de Gacha', 'Gacha Ticket', '抽奖券'),
          sub: L('1 tirada en el Gacha', '1 pull in Pokémon Gacha', '用于宝可梦单抽'),
          iconHtml: ico('ticket', 36),
          qtyBadge: '×1'
        };
      case 'ticket_10':
        return {
          kind, rarity: 'rare', owned: false, placeholder: false,
          name: L('Cupón ×10', '10-Pull Ticket', '十连抽奖券'),
          sub: L('10 tiradas en el Gacha', '10-pull in Pokémon Gacha', '用于宝可梦十连抽'),
          iconHtml: ico('ticket10', 36),
          qtyBadge: '×10'
        };
      case 'ability_gem_1':
        return {
          kind, rarity: 'common', owned: false, placeholder: false,
          name: L('Gema de habilidad', 'Ability Gem', '特性宝石'),
          sub: L('Para el Gacha de habilidades', 'For Ability Gacha pulls', '用于抽取队长特性卡池'),
          iconHtml: ico('gem', 36),
          qtyBadge: '×1'
        };
      case 'ability_gem_10':
        return {
          kind, rarity: 'rare', owned: false, placeholder: false,
          name: L('Gema de habilidad ×10', 'Ability Gem ×10', '特性宝石 ×10'),
          sub: L('10 gemas de habilidad', 'Bundle of 10 Ability Gems', '含 10 颗特性宝石'),
          iconHtml: ico('gem', 36),
          qtyBadge: '×10'
        };
      case 'coins_10000':
        return {
          kind, rarity: 'uncommon', owned: false, placeholder: false,
          name: L('Monedas Pokémon ×10k', 'Poké Coins ×10k', '宝可梦币 ×1万'),
          sub: L('10.000 monedas para cartas y gacha', '10,000 Poké Coins', '获得 10,000 宝可梦币'),
          iconHtml: ico('coin', 36),
          qtyBadge: '1万'
        };
      case 'mega_stone': {
        const mf = megaFormById(subId);
        const mon = mf ? G.DEX_BY?.[mf.dex] : null;
        const baseName = mon ? (G.T ? G.T(mon.name) : mon.name) : (mf?.name || subId || 'Mega');
        const suffix = mf?.form === 'Mega_X' ? ' X' : mf?.form === 'Mega_Y' ? ' Y' : mf?.form === 'Mega_Z' ? ' Z' : '';
        const owned = !!(subId && save?.megaStones?.[subId]);
        return {
          kind, subId, rarity: 'mythic', owned, placeholder: false,
          name: L(`Megapiedra · ${baseName}${suffix}`, `${baseName}${suffix} Mega Stone`, `${baseName}${suffix} Mega进化石`),
          sub: L('Desbloquea la Megaevolución', 'Unlocks Mega Evolution stone', '购买后永久解锁该 Mega 进化石'),
          iconHtml: ico('megaStone', 36),
          qtyBadge: 'MEGA'
        };
      }
      case 'skill_tm': {
        const move = G.Moves?.BY_ID?.[subId];
        const raw = tmDefById(subId);
        const moveName = move ? (G.T ? G.T(move.name) : move.name) : (raw?.n || subId || 'TM');
        const typeKey = move?.type || raw?.t || 'normal';
        const typeLabel = G.T ? G.T(G.TYPE_NAME?.[typeKey] || typeKey) : typeKey;
        const owned = isTmUnlocked(save, subId);
        const iconHtml = (G.Icons && move) ? G.Icons.html('move:' + subId, 36) : ico('book', 36);
        return {
          kind, subId, rarity: 'rare', owned, placeholder: false,
          name: L(`MT · ${moveName}`, `TM · ${moveName}`, `技能学习机 · ${moveName}`),
          sub: L(`Tipo ${typeLabel} · Se añade al catálogo`, `${typeLabel} type · Added to learnable pool`, `${typeLabel}系 · 解锁至同属性可学技能库`),
          iconHtml,
          qtyBadge: 'TM'
        };
      }
      case 'ability_medal': {
        const def = G.AbilityDefs?.BY_ID?.[subId];
        const mon = def ? G.DEX_BY?.[def.dex] : null;
        const monName = mon ? (G.T ? G.T(mon.name) : mon.name) : (def ? '#' + def.dex : subId || '');
        const abName = def ? (G.T ? G.T(def.name) : def.name) : '';
        const owned = !!(subId && save?.abilityMedals?.[subId]);
        return {
          kind, subId, rarity: 'legend', owned, placeholder: false,
          name: L(`Medalla · ${monName}`, `Ability Medal · ${monName}`, `特性宝石 · ${monName}`),
          sub: abName ? L(`Capitán: ${abName}`, `Captain: ${abName}`, `队长特性：${abName}`) : L('Medalla de habilidad de capitán', 'Captain Ability Medal', '永久解锁该家族队长特性'),
          iconHtml: ico('medal3', 36),
          qtyBadge: L('Medalla', 'Medal', '特性')
        };
      }
      case 'shiny_egg':
      default:
        return {
          kind: 'shiny_egg', rarity: 'mythic', owned: false, placeholder: true,
          name: L('Huevo Shiny aleatorio', 'Random Shiny Egg', '随机闪光蛋'),
          sub: L('Próximamente (en preparación)', 'Coming soon (placeholder)', '暂未开放购买（功能占位）'),
          iconHtml: `<span class="ms-egg-ico">${ico('luckyegg', 36)}<span class="ms-egg-spark">${ico('shiny', 16)}</span></span>`,
          qtyBadge: L('Pronto', 'Soon', '占位')
        };
    }
  }

  function isServerMode() {
    return !!(G.DB?.online && !G.DB?.guest && G.Server?.user);
  }

  function localUid() {
    return G.DB?.guest ? 'guest' : ('local:' + (G.DB?.user || 'player'));
  }

  function localName() {
    return G.DB?.guest ? L('Invitado', 'Guest', '游客') : (G.DB?.user || L('Jugador', 'Player', '玩家'));
  }

  function readLocalLedger() {
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return (obj && typeof obj === 'object') ? obj : {};
    } catch { return {}; }
  }

  function writeLocalLedger(obj) {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(obj)); } catch {}
  }

  function localConcretePools() {
    const megaIds = (G.MEGA_FORMS || [])
      .filter(f => f && f.available && f.basicComplete && G.MEGA_TYPES?.[f.id])
      .map(f => f.id);
    const tmIds = (G.INNATE_SKILLS || []).map(s => s && s.id).filter(Boolean);
    const medalIds = Object.values(G.AbilityDefs?.BY_ID || {})
      .filter(d => d && d.leader)
      .map(d => d.id);
    return { megaIds, tmIds, medalIds };
  }

  function localGenerateCycle(cycleId) {
    const rng = mulberry32(hashStr('local-mystery-cycle:' + cycleId));
    const { megaIds, tmIds, medalIds } = localConcretePools();
    const pickOne = arr => (arr.length ? arr[Math.floor(rng() * arr.length)] : null);
    const items = new Array(POOL_SIZE);
    const discounts = new Array(POOL_SIZE);
    for (let i = 0; i < POOL_SIZE; i++) {
      const def = pickWeighted(ITEM_POOL, ITEM_TOTAL_WEIGHT, rng);
      let subId = null;
      if (def.concrete === 'mega') subId = pickOne(megaIds);
      else if (def.concrete === 'tm') subId = pickOne(tmIds);
      else if (def.concrete === 'medal') subId = pickOne(medalIds);
      items[i] = subId ? { kind: def.kind, subId } : { kind: def.kind };
    }
    for (let i = 0; i < POOL_SIZE; i++) {
      discounts[i] = pickWeighted(DISCOUNT_POOL, DISCOUNT_TOTAL_WEIGHT, rng).discount;
    }
    return { items, discounts };
  }

  function buildLocalShop() {
    const nowMs = Date.now();
    const info = cycleInfo(nowMs);
    const uid = localUid();
    const payload = localGenerateCycle(info.cycleId);
    const positions = pickUserPositions(info.cycleId, uid);
    const ledger = readLocalLedger();
    const boughtMap = ledger?.[info.cycleId]?.[uid] || {};

    const slots = positions.map((pos, slotIdx) => {
      const rawItem = payload.items[pos] || { kind: 'pokeball_1' };
      const def = ITEM_BY_KIND[rawItem.kind] || ITEM_BY_KIND.pokeball_1;
      const discount = Number(payload.discounts[pos] ?? 1.0);
      const bought = Number(boughtMap[slotIdx] || 0);
      return {
        slotIdx,
        poolPos: pos,
        kind: def.kind,
        subId: rawItem.subId || null,
        basePrice: def.price,
        discount,
        finalPrice: finalUnitPrice(def.price, discount),
        limit: def.limit,
        bought,
        remaining: Math.max(0, def.limit - bought),
        placeholder: !!def.placeholder
      };
    });

    return {
      ok: true,
      local: true,
      cycleId: info.cycleId,
      startAt: info.startAt,
      nextRefreshAt: info.nextRefreshAt,
      serverNow: nowMs,
      poolSize: POOL_SIZE,
      hostUid: uid,
      hostName: localName(),
      isSelf: true,
      slots,
      myAcceptedCount: 0,
      maxAccepted: MAX_ACCEPTED_INVITES,
      sentInvites: [],
      incomingInvites: [],
      accessibleShops: [{ hostUid: uid, hostName: localName(), isSelf: true }],
      friends: []
    };
  }

  async function fetchShop(hostUid) {
    if (isServerMode()) {
      const q = hostUid ? ('?host=' + encodeURIComponent(hostUid)) : '';
      return G.Server.exchangeAction('/mystery-shop' + q);
    }
    return buildLocalShop();
  }

  async function buySlot(hostUid, slotIdx, qty = 1) {
    if (isServerMode()) {
      return G.Server.exchangeAction('/mystery-shop/buy', { hostUid, slotIdx, qty });
    }
    const shop = buildLocalShop();
    const slot = shop.slots[slotIdx];
    if (!slot) throw new Error(L('Casilla no válida.', 'Invalid shop slot.', '无效的商品位置。'));
    if (slot.placeholder) throw new Error(L('Este artículo aún no está disponible.', 'This item is not yet open for purchase.', '该商品暂未开放购买。'));
    const count = Math.floor(Number(qty) || 1);
    if (count < 1 || count > slot.remaining) {
      throw new Error(L('Límite de compra alcanzado.', 'Purchase limit reached for this slot.', '超出该商品本期剩余购买次数。'));
    }
    const totalCost = slot.finalPrice * count;
    const s = G.DB.save;
    if ((s.leagueCoins || 0) < totalCost) {
      throw new Error(L('Monedas Liga insuficientes.', 'Insufficient League Coins.', '联盟币余额不足。'));
    }

    s.pokeballs ||= { pokeball: 0, masterball: 0 };
    s.tickets ||= { t1: 0, t10: 0 };
    s.megaStones ||= {};
    s.tmUnlocked ||= {};
    s.abilityMedals ||= {};

    switch (slot.kind) {
      case 'pokeball_1': s.pokeballs.pokeball = Math.min(9999, (s.pokeballs.pokeball || 0) + 1 * count); break;
      case 'pokeball_5': s.pokeballs.pokeball = Math.min(9999, (s.pokeballs.pokeball || 0) + 5 * count); break;
      case 'pokeball_20': s.pokeballs.pokeball = Math.min(9999, (s.pokeballs.pokeball || 0) + 20 * count); break;
      case 'masterball_1': s.pokeballs.masterball = Math.min(9999, (s.pokeballs.masterball || 0) + 1 * count); break;
      case 'ticket_1': s.tickets.t1 = Math.min(1e7, (s.tickets.t1 || 0) + 1 * count); break;
      case 'ticket_10': s.tickets.t10 = Math.min(1e7, (s.tickets.t10 || 0) + 1 * count); break;
      case 'ability_gem_1': s.abilityGems = Math.min(1e8, (s.abilityGems || 0) + 1 * count); break;
      case 'ability_gem_10': s.abilityGems = Math.min(1e8, (s.abilityGems || 0) + 10 * count); break;
      case 'coins_10000':
        s.coins = Math.min(1e8, (s.coins || 0) + 10000 * count);
        if (s.stats) s.stats.coinsEarned = (s.stats.coinsEarned || 0) + 10000 * count;
        break;
      case 'mega_stone':
        if (!slot.subId || !G.MEGA_TYPES?.[slot.subId]) throw new Error(L('Megapiedra no válida.', 'Invalid Mega Stone.', '无效的 Mega 进化石。'));
        if (s.megaStones[slot.subId]) throw new Error(L('Ya posees esta Megapiedra.', 'Mega Stone already owned.', '已拥有该 Mega 进化石。'));
        s.megaStones[slot.subId] = { at: Date.now(), from: 'mystery_shop' };
        break;
      case 'skill_tm':
        if (!slot.subId) throw new Error(L('MT no válida.', 'Invalid Skill TM.', '无效的技能学习机。'));
        if (isTmUnlocked(s, slot.subId)) throw new Error(L('Ya has desbloqueado esta MT.', 'Skill TM already unlocked.', '已解锁该技能学习机。'));
        s.tmUnlocked[slot.subId] = { at: Date.now(), from: 'mystery_shop' };
        break;
      case 'ability_medal':
        if (!slot.subId || !G.AbilityDefs?.BY_ID?.[slot.subId]?.leader) throw new Error(L('Medalla no válida.', 'Invalid Ability Medal.', '无效的特性宝石。'));
        if (s.abilityMedals[slot.subId]) throw new Error(L('Ya posees esta medalla.', 'Ability Medal already owned.', '已拥有该队长特性宝石。'));
        s.abilityMedals[slot.subId] = { at: Date.now(), from: 'mystery_shop' };
        break;
      default:
        throw new Error(L('Objeto no compatible.', 'Unsupported item.', '暂不支持该商品。'));
    }

    s.leagueCoins -= totalCost;
    const ledger = readLocalLedger();
    // Keep only current cycle to prevent localStorage growth.
    const nextLedger = { [shop.cycleId]: ledger[shop.cycleId] || {} };
    nextLedger[shop.cycleId][shop.hostUid] ||= {};
    nextLedger[shop.cycleId][shop.hostUid][slotIdx] = slot.bought + count;
    writeLocalLedger(nextLedger);
    G.DB.commit(true);
    G.UI?.refreshCoins?.();
    return {
      ok: true,
      cycleId: shop.cycleId,
      hostUid: shop.hostUid,
      slotIdx,
      qty: count,
      totalCost,
      bought: slot.bought + count,
      remaining: Math.max(0, slot.limit - (slot.bought + count))
    };
  }

  async function shareToFriend(friendUid) {
    if (!isServerMode()) {
      throw new Error(L('Inicia sesión en línea para compartir con amigos.', 'Sign in online to share with friends.', '请先登录在线账号后再向好友分享神秘商店。'));
    }
    return G.Server.exchangeAction('/mystery-shop/share', { friendUid });
  }

  async function acceptInvite(inviteId) {
    if (!isServerMode()) {
      throw new Error(L('Inicia sesión en línea para aceptar invitaciones.', 'Sign in online to accept invitations.', '请先登录在线账号后再接受好友邀请。'));
    }
    return G.Server.exchangeAction('/mystery-shop/accept', { inviteId });
  }

  return {
    POOL_SIZE,
    USER_SLOTS,
    MAX_ACCEPTED_INVITES,
    ITEM_POOL,
    DISCOUNT_POOL,
    cycleInfo,
    pickUserPositions,
    finalUnitPrice,
    formatPrice,
    formatCountdown,
    discountMeta,
    slotMeta,
    isTmUnlocked,
    isServerMode,
    fetchShop,
    buySlot,
    shareToFriend,
    acceptInvite
  };
})();
G.MysteryShop = G.Exchange;
