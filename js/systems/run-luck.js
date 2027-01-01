/* Internal run-luck coefficient & weighted synergy bias (hidden; never expose in UI/announcements). */
G.RunLuck = (() => {
  const RANK_MULT = Object.freeze({ 1: 1.6, 2: 1.4, 3: 1.2, 4: 1.1 });

  function rankMultiplier(tier) {
    return RANK_MULT[Number(tier)] || 1;
  }

  function lossStreakBonus(save) {
    const streak = Math.max(0, Math.floor(Number(save?.expeditionLossStreak) || 0));
    return Math.min(30, streak * 10);
  }

  function compute(base, save, tier) {
    const b = Math.max(0, Math.min(100, Number(base) || 0));
    const lossBonus = lossStreakBonus(save);
    const mult = rankMultiplier(tier);
    return Math.round((b + lossBonus) * mult * 100) / 100;
  }

  function initRun(run, save = G.DB?.save, rng = Math.random) {
    if (!run) return 0;
    const base = Math.min(100, Math.floor(rng() * 101));
    const tier = Number(run.leagueTier ?? G.LeagueRank?.view?.(save)?.tier ?? 1);
    run._luckBase = base;
    run._luckLossBonus = lossStreakBonus(save);
    run._luckRankMult = rankMultiplier(tier);
    run.luck = compute(base, save, tier);
    return run.luck;
  }

  function recordOutcome(save, cleared) {
    if (!save || typeof save !== 'object') return 0;
    if (cleared) save.expeditionLossStreak = 0;
    else save.expeditionLossStreak = Math.min(9999, Math.max(0, Math.floor(Number(save.expeditionLossStreak) || 0)) + 1);
    return save.expeditionLossStreak;
  }

  /**
   * Piecewise linear trigger probability:
   *   luck = 0   -> 10%
   *   luck = 150 -> 30%
   *   luck = 300 -> 35%
   */
  function triggerChance(luck) {
    const x = Number.isFinite(Number(luck)) ? Number(luck) : 0;
    if (x <= 0) return 0.10;
    if (x <= 150) return 0.10 + 0.20 * (x / 150);
    if (x <= 300) return 0.30 + 0.05 * ((x - 150) / 150);
    return 0.35;
  }

  /**
   * Collect current deployed-squad tag weights (excludes reserve bench, backpack items, and egg groups).
   * Strictly includes only skill-class tags and elemental type tags accumulated on deployed squad;
   * egg groups ('eggs') are never used as luck-push criteria.
   */
  function squadTagWeights(run = G.Expedition?.run) {
    const entries = [];
    if (G.Squad?.active && G.SquadBonds) {
      G.SquadBonds.refresh?.();
      for (const k of G.SquadBonds.KINDS || []) {
        const w = G.SquadBonds.count('skill', k) || 0;
        if (w > 0) entries.push({ category: 'skill', id: k, weight: w });
      }
      for (const t of Object.keys(G.U?.TYPE_NAME || {})) {
        const w = G.SquadBonds.count('types', t) || 0;
        if (w > 0) entries.push({ category: 'types', id: t, weight: w });
      }
      return entries.filter(e => e.category !== 'eggs');
    }
    const actor = run?.captain || G.Game?.player;
    if (!actor) return entries;
    const skillSeen = new Set();
    for (const m of actor.moves || []) {
      const grp = G.SquadBonds?.group ? G.SquadBonds.group(m.kind) : m.kind;
      if (grp && !skillSeen.has(grp)) {
        skillSeen.add(grp);
        entries.push({ category: 'skill', id: grp, weight: 1 });
      }
    }
    const typeSeen = new Set();
    for (const t of actor.mon?.types || []) {
      if (t && !typeSeen.has(t)) {
        typeSeen.add(t);
        entries.push({ category: 'types', id: t, weight: 1 });
      }
    }
    return entries;
  }

  function pickSquadTag(run = G.Expedition?.run, rng = Math.random) {
    const entries = squadTagWeights(run);
    const total = entries.reduce((sum, e) => sum + e.weight, 0);
    if (!(total > 0)) return null;
    let roll = Math.floor(rng() * total) + 1; // 1..total inclusive
    for (const e of entries) {
      roll -= e.weight;
      if (roll <= 0) return e;
    }
    return entries[entries.length - 1];
  }

  function activeConcreteSkillKinds(groupId, run = G.Expedition?.run) {
    const actors = G.Squad?.active ? G.Squad.actors() : (run?.captain ? [run.captain] : (G.Game?.player ? [G.Game.player] : []));
    const kinds = new Set();
    for (const p of actors) {
      for (const m of p?.moves || []) {
        const grp = G.SquadBonds?.group ? G.SquadBonds.group(m.kind) : m.kind;
        if (grp === groupId) kinds.add(m.kind);
      }
    }
    return kinds;
  }

  function filterItemsForTag(pool, picked, run = G.Expedition?.run) {
    if (!picked || picked.category === 'eggs' || !Array.isArray(pool) || !pool.length) return [];
    const tagsOf = it => (G.Items?.tagsOf ? G.Items.tagsOf(it.id) : (it.tags || []));
    if (picked.category === 'types') {
      return pool.filter(it => tagsOf(it).includes(picked.id));
    }
    if (picked.category === 'skill') {
      const concrete = activeConcreteSkillKinds(picked.id, run);
      if (concrete.size > 0) {
        const exact = pool.filter(it => tagsOf(it).some(t => concrete.has(t)));
        if (exact.length) return exact;
      }
      const groupFn = G.SquadBonds?.group || (k => k);
      return pool.filter(it => tagsOf(it).some(t => t === picked.id || groupFn(t) === picked.id));
    }
    return [];
  }

  function pickItem(pool, run = G.Expedition?.run, rng = Math.random) {
    if (!Array.isArray(pool) || !pool.length) return null;
    if (run && rng() < triggerChance(run.luck)) {
      const picked = pickSquadTag(run, rng);
      if (picked) {
        const matched = filterItemsForTag(pool, picked, run);
        if (matched.length) {
          return matched[Math.min(matched.length - 1, Math.floor(rng() * matched.length))];
        }
      }
    }
    return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  }

  function matchesMonTag(mon, picked) {
    if (!mon || !picked || picked.category === 'eggs') return false;
    if (picked.category === 'types') {
      return Array.isArray(mon.types) && mon.types.includes(picked.id);
    }
    if (picked.category === 'skill') {
      const moveId = G.FIXED_SKILLS?.[mon.dex] || G.Moves?.startFor?.(mon);
      const move = moveId ? G.Moves?.BY_ID?.[moveId] : null;
      if (!move) return false;
      const grp = G.SquadBonds?.group ? G.SquadBonds.group(move.kind) : move.kind;
      return grp === picked.id;
    }
    return false;
  }

  function drawShopMon(run, pool, level, rng = Math.random) {
    if (!pool) return null;
    if (run && rng() < triggerChance(run.luck)) {
      const picked = pickSquadTag(run, rng);
      if (picked) {
        const card = pool.draw(level, rng, mon => matchesMonTag(mon, picked));
        if (card) return card;
      }
    }
    return pool.draw(level, rng);
  }

  return {
    RANK_MULT,
    rankMultiplier,
    lossStreakBonus,
    compute,
    initRun,
    recordOutcome,
    triggerChance,
    squadTagWeights,
    pickSquadTag,
    filterItemsForTag,
    pickItem,
    matchesMonTag,
    drawShopMon
  };
})();
