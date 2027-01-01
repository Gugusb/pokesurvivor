/* Shared pairing, egg generation and hatching rules. Timers and rewards are server-owned. */
G.NurseryRules = (() => {
  const STAY_HOURS = 8;
  const STAY_MS = STAY_HOURS * 3600000;
  const MAX_EGGS = 8;
  const MAX_DAILY_EGG_GIFTS = 2;
  const RECYCLE_MIN = 500;
  const RECYCLE_MAX = 2000;
  const CYCLE_ACCEL_MS = 3600000;
  // Hatch duration (hours) per Egg Group (1..15)
  const HOURS = {
    1: 6,
    2: 5,
    3: 2,
    4: 3,
    5: 4,
    6: 5,
    7: 4,
    8: 6,
    9: 6,
    10: 8,
    11: 7,
    12: 5,
    13: 6,
    14: 10,
    15: 12,
  };
  const groups = (dex) => G.EGG_GROUPS?.[dex] || [];
  const primaryEggGroup = (dex) => {
    const g = groups(dex);
    return g.length ? g[0] : 5;
  };
  function compatible(a, b, friend = false) {
    const x = groups(a),
      y = groups(b);
    if (!x.length || !y.length) return false;
    if (x.includes(13) || y.includes(13)) return true;
    if (x.includes(15) || y.includes(15))
      return friend && x.includes(15) && y.includes(15);
    return x.some((g) => y.includes(g));
  }
  function stayDuration(a, b, friend = false) {
    return compatible(a, b, friend) ? STAY_MS : null;
  }
  function hatchHours(dex) {
    const g = groups(dex);
    if (!g.length) return HOURS[5];
    return Math.min(12, ...g.map((id) => HOURS[id] || 6));
  }
  function hatchDuration(dex) {
    return hatchHours(dex) * 3600000;
  }
  // Kept for backward compatibility; now returns the fixed 8h lodge stay duration.
  function duration(a, b, friend = false) {
    return stayDuration(a, b, friend);
  }
  function shinyChance(aShiny, bShiny) {
    return ((aShiny ? 1 : 0) + (bShiny ? 1 : 0)) * 0.01;
  }
  function offspring(a, b, friend, rng = Math.random) {
    a = G.MonProgression.normalizeIV(a);
    b = G.MonProgression.normalizeIV(b);
    const iv = Array.from({ length: 8 }, () => 1 + Math.floor(rng() * 31)),
      indices = [0, 1, 2, 3, 4, 5, 6, 7];
    for (let i = 7; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const inherited = indices.slice(0, friend ? 5 : 3);
    for (const i of inherited) iv[i] = (rng() < 0.5 ? a : b)[i];
    return { iv, inherited };
  }
  function generateEgg(dex, aIv, bIv, aShiny, bShiny, friend, rng = Math.random) {
    const roll = offspring(aIv, bIv, friend, rng);
    const chance = shinyChance(aShiny, bShiny);
    const shiny = chance > 0 && rng() < chance;
    const eggGroup = primaryEggGroup(dex);
    const hatchMs = hatchDuration(dex);
    const types = (G.DEX_BY?.[dex]?.types || ['normal']).slice(0, 2);
    return {
      dex,
      iv: roll.iv,
      inherited: roll.inherited,
      shiny,
      eggGroup,
      hatchMs,
      types,
    };
  }
  return {
    STAY_HOURS,
    STAY_MS,
    MAX_EGGS,
    MAX_DAILY_EGG_GIFTS,
    RECYCLE_MIN,
    RECYCLE_MAX,
    CYCLE_ACCEL_MS,
    HOURS,
    groups,
    primaryEggGroup,
    compatible,
    stayDuration,
    hatchHours,
    hatchDuration,
    duration,
    shinyChance,
    offspring,
    generateEgg,
  };
})();
