/* Same-generation family Special Bonds runtime: cached actor-root matching & additive-pool hooks. */
G.SpecialBonds = (() => {
  const LIST = () => G.SPECIAL_BONDS || [];
  const BY_ID = () => Object.fromEntries(LIST().map(b => [b.id, b]));
  const rootOf = p => {
    const dex = typeof p === 'number' ? p : (p?.dex ?? p?.mon?.dex);
    return dex ? (G.MonProgression?.rootFor ? G.MonProgression.rootFor(dex) : dex) : 0;
  };
  let sig = '', activeList = [], activeRoots = new Set(), actorCache = new WeakMap(), lastActorsRef = null, lastActorsLen = -1;

  function refresh(force = true) {
    if (!G.Squad?.active) {
      if (sig) { sig = ''; activeList = []; activeRoots = new Set(); actorCache = new WeakMap(); lastActorsRef = null; lastActorsLen = -1; }
      return activeList;
    }
    const actors = G.Squad.actors();
    if (!force && actors === lastActorsRef && actors.length === lastActorsLen) return activeList;
    lastActorsRef = actors;
    lastActorsLen = actors.length;
    const roots = actors.map(rootOf).filter(Boolean);
    const nextSig = roots.join(',');
    if (nextSig === sig) return activeList;
    sig = nextSig;
    activeRoots = new Set(roots);
    activeList = LIST().filter(b => b.families.every(f => activeRoots.has(f)));
    actorCache = new WeakMap();
    return activeList;
  }

  function reset() { sig = ''; activeList = []; activeRoots = new Set(); actorCache = new WeakMap(); lastActorsRef = null; lastActorsLen = -1; }

  function forActor(p) {
    if (!p || !G.Squad?.active) return null;
    refresh(false);
    if (!activeList.length) return null;
    const cached = actorCache.get(p);
    if (cached !== undefined) return cached;
    const actors = G.Squad.actors();
    if (!actors.includes(p)) { actorCache.set(p, null); return null; }
    const r = rootOf(p);
    let out = null;
    for (const b of activeList) {
      const e = b.effects || {};
      const apply = src => {
        if (!src) return;
        out ||= {};
        for (const [k, v] of Object.entries(src)) {
          if (typeof v === 'number') {
            if (k.endsWith('Mul')) out[k] = (out[k] || 1) * v;
            else out[k] = (out[k] || 0) + v;
          } else if (v === true) {
            out[k] = true;
          }
        }
      };
      if (e.team && b.families.includes(r)) apply(e.team);
      if (e.byRoot?.[r]) apply(e.byRoot[r]);
    }
    actorCache.set(p, out);
    return out;
  }

  const stat = (p, key) => forActor(p)?.[key] || 0;
  const attackBonus = p => stat(p, 'atkSpaPct');
  const defenseBonus = p => stat(p, 'defPct');
  const maxHpBonus = p => stat(p, 'hpPct');
  const agilityBonus = p => stat(p, 'agilityPct');
  const cooldownSpeedBonus = p => stat(p, 'cooldownSpeed');
  const critDamageBonus = p => stat(p, 'critDmg');
  const poisonImmune = p => !!forActor(p)?.poisonImmune;

  function move(pl, m) {
    const f = forActor(pl);
    if (!f || (!f.moveDmgPct && !f.rangePct)) return m;
    const v = { ...m };
    if (f.moveDmgPct && Number.isFinite(v.dmg) && v.dmg > 0) v.dmg *= (1 + f.moveDmgPct);
    if (f.rangePct) {
      for (const rk of ['radius', 'width', 'size']) {
        if (Number.isFinite(v[rk]) && v[rk] > 0) v[rk] *= (1 + f.rangePct);
      }
    }
    return v;
  }

  function outgoingBonus(attacker, target) {
    const f = forActor(attacker);
    if (!f) return 0;
    let bonus = f.finalDmgPct || 0;
    if (f.bonusVsPoisoned && target && (target.poison > 0 || target.poisonT > 0)) bonus += f.bonusVsPoisoned;
    return bonus;
  }

  function onHit(attacker, target, attack) {
    if (!target || target.dead || attack?.typeBondFraction || attack?.talentPulse || attack?.statusCap || !forActor(attacker)?.onHitPoison) return;
    target.applyPoison?.(1, attacker, false);
  }

  function traitBondAdjacentMul(p) { return forActor(p)?.traitBondAdjacentMul || 1; }
  function traitBondMaxTypeMul(p) { return forActor(p)?.traitBondMaxTypeMul || 1; }
  function traitGoldBonus(p) { return forActor(p)?.traitGoldBonus || 0; }

  function econSum(key) {
    refresh();
    let total = 0;
    for (const b of activeList) {
      const e = b.effects || {};
      if (e[key]) total += e[key];
      if (e.byRoot) for (const sub of Object.values(e.byRoot)) if (sub[key]) total += sub[key];
    }
    return total;
  }

  const shopFreeRefresh = () => econSum('shopFreeRefresh');
  function battleWinGold(eventType) {
    const base = econSum('battleWinGold');
    const extra = ['ELITE_BATTLE', 'BOSS_BATTLE', 'elite', 'boss'].includes(eventType) ? econSum('eliteBossExtraGold') : 0;
    return base + extra;
  }
  const restBonusHealPct = () => econSum('restBonusHealPct');
  const restBonusGold = () => econSum('restBonusGold');
  const restShopBonusHealPct = () => econSum('restShopBonusHealPct');
  const restShopBonusXp = () => econSum('restShopBonusXp');

  function forGen(gens) {
    const set = new Set(Array.isArray(gens) ? gens : [gens]);
    return LIST().filter(b => set.has(b.gen));
  }

  function bondsForRoot(dex) {
    const r = rootOf(dex);
    return r ? LIST().filter(b => b.families.includes(r)) : [];
  }

  function statusFor(b) {
    refresh();
    const present = b.families.filter(f => activeRoots.has(f));
    return {
      bond: b,
      present,
      missing: b.families.filter(f => !activeRoots.has(f)),
      count: present.length,
      need: b.families.length,
      active: present.length === b.families.length
    };
  }

  function shopHint(dex) {
    if (!G.Squad?.active) return null;
    refresh();
    const r = rootOf(dex);
    const matches = bondsForRoot(r).map(b => statusFor(b));
    if (!matches.length) return null;
    // Prioritize bonds already active or closest to completion
    matches.sort((a, b) => Number(b.active) - Number(a.active) || (b.count - (b.missing.includes(r) ? 0 : 1)) - (a.count - (a.missing.includes(r) ? 0 : 1)) || a.need - b.need);
    const top = matches[0];
    const wouldComplete = !top.active && top.missing.length === 1 && top.missing[0] === r;
    const hasProgress = top.active || top.count > 0;
    return { ...top, wouldComplete, hasProgress };
  }

  return {
    LIST, BY_ID, rootOf, refresh, reset, active: () => refresh(),
    forActor, attackBonus, defenseBonus, maxHpBonus, agilityBonus, cooldownSpeedBonus, critDamageBonus, poisonImmune,
    move, outgoingBonus, onHit,
    traitBondAdjacentMul, traitBondMaxTypeMul, traitGoldBonus,
    shopFreeRefresh, battleWinGold, restBonusHealPct, restBonusGold, restShopBonusHealPct, restShopBonusXp,
    forGen, bondsForRoot, statusFor, shopHint
  };
})();
