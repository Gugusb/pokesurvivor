/* ============ nobility.js — 联盟训练家爵位系统（经验、眩晕加成、每日精灵球与爵位称号） ============ */
G.Nobility = (() => {
  const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;

  const TITLES = [
    { id: 'nobility:40', level: 40, color: '#60a5fa', name: { es: 'Baronet de la Liga', en: 'League Baronet', es_short: 'Baronet', zh: '见习勋爵' } },
    { id: 'nobility:80', level: 80, color: '#a78bfa', name: { es: 'Barón Estelar', en: 'Starlight Baron', zh: '星辉男爵' } },
    { id: 'nobility:120', level: 120, color: '#f472b6', name: { es: 'Vizconde del Vacío', en: 'Rift Viscount', zh: '秘境子爵' } },
    { id: 'nobility:160', level: 160, color: '#fbbf24', name: { es: 'Conde Coronado', en: 'Crowned Count', zh: '冠冕伯爵' } },
    { id: 'nobility:200', level: 200, color: '#fb7185', name: { es: 'Archiduque del Génesis', en: 'Genesis Archduke', zh: '创世大公' } }
  ];
  const TITLE_BY = Object.fromEntries(TITLES.map(t => [t.id, t]));

  const IV_TIERS = [
    { id: 'common', index: 0, minAvg: 0, maxAvg: 15, minHigh29: 1, color: '#cbd5e1', glow: 'rgba(203,213,225,.35)', bonus: 0, name: { es: 'Común', en: 'Common', zh: '普通' } },
    { id: 'rare', index: 1, minAvg: 15, maxAvg: 20, minHigh29: 2, color: '#38bdf8', glow: 'rgba(56,189,248,.48)', bonus: 0, name: { es: 'Raro', en: 'Rare', zh: '稀有' } },
    { id: 'epic', index: 2, minAvg: 20, maxAvg: 28, minHigh29: 3, color: '#c084fc', glow: 'rgba(192,132,252,.58)', bonus: 200, name: { es: 'Épico', en: 'Epic', zh: '史诗' } },
    { id: 'legendary', index: 3, minAvg: 28, maxAvg: 30.5, minHigh29: 4, color: '#fbbf24', glow: 'rgba(251,191,36,.7)', bonus: 500, name: { es: 'Legendario', en: 'Legendary', zh: '传说' } },
    { id: 'mythic', index: 4, minAvg: 30.5, maxAvg: 31, minHigh29: 6, color: '#fb7185', glow: 'rgba(251,113,133,.82)', bonus: 3000, name: { es: 'Mítico', en: 'Mythic', zh: '神话' } }
  ];
  for (const t of TITLES) t.label = t.name;
  for (const t of IV_TIERS) t.label = t.name;

  function xpForLevel(level) {
    const lv = Math.max(1, Math.floor(Number(level) || 1));
    return lv <= 20 ? lv * 50 : 1200;
  }

  function stunBoost(levelOrSave) {
    const lv = levelOrSave && typeof levelOrSave === 'object'
      ? normalize(levelOrSave).level
      : Math.max(1, Math.floor(Number(levelOrSave) || 1));
    const lowSteps = Math.floor(Math.min(lv, 100) / 5);
    const highSteps = lv > 100 ? Math.floor((lv - 100) / 5) : 0;
    return Number((lowSteps * 0.02 + highSteps * 0.005).toFixed(6));
  }

  function dailyPokeballs(level) {
    const lv = Math.max(1, Math.floor(Number(level) || 1));
    return lv <= 20 ? 10 : 10 + Math.floor((lv - 1) / 20) * 10;
  }

  function classifyIv(iv) {
    const arr = Array.isArray(iv) && iv.length ? iv : [1];
    let sum = 0, highCount = 0;
    for (let i = 0; i < arr.length; i++) {
      const v = Math.max(1, Math.min(31, Number(arr[i]) || 1));
      sum += v;
      if (v >= 29) highCount++;
    }
    const avg = sum / arr.length;
    const avgIdx = avg >= 30.5 ? 4 : avg > 28 ? 3 : avg > 20 ? 2 : avg > 15 ? 1 : 0;
    const countIdx = highCount >= 6 ? 4 : highCount >= 4 ? 3 : highCount >= 3 ? 2 : highCount >= 2 ? 1 : 0;
    const tier = IV_TIERS[Math.max(avgIdx, countIdx)];
    return { tier, avg, sum, highCount };
  }

  const MYTHICAL_DEX = new Set([
    151, 251, 385, 386, 489, 490, 491, 492, 493, 494,
    647, 648, 649, 719, 720, 721, 801, 802, 807, 808, 809
  ]);

  function speciesKind(dex) {
    const id = Math.floor(Number(dex) || 0);
    if (MYTHICAL_DEX.has(id)) return 'mythical';
    if (G.DEX_BY?.[id]?.leg) return 'legendary';
    return 'normal';
  }

  function speciesMedalMult(dex) {
    const k = speciesKind(dex);
    return k === 'legendary' ? 5 : k === 'mythical' ? 3 : 1;
  }

  function captureMedals(caught, iv = null, dex = null) {
    if (!caught) {
      return {
        total: 50,
        base: 50,
        bonus: 0,
        epicBonus: 0,
        legendaryBonus: 0,
        mythicBonus: 0,
        speciesKind: 'normal',
        speciesMult: 1,
        leagueCoins: 500,
        tier: null,
        avg: 0
      };
    }
    const { tier, avg } = classifyIv(iv);
    const base = 200;
    const epicBonus = tier.index >= 2 ? 200 : 0;
    const legendaryBonus = tier.index >= 3 ? 500 : 0;
    const mythicBonus = tier.index >= 4 ? 3000 : 0;
    const bonus = epicBonus + legendaryBonus + mythicBonus;
    const kind = speciesKind(dex);
    const mult = kind === 'legendary' ? 5 : kind === 'mythical' ? 3 : 1;
    const total = (base + bonus) * mult;
    return {
      total,
      base,
      bonus,
      epicBonus,
      legendaryBonus,
      mythicBonus,
      speciesKind: kind,
      speciesMult: mult,
      leagueCoins: total * 10,
      tier,
      avg
    };
  }

  function normalize(save) {
    if (!save || typeof save !== 'object') return { level: 1, xp: 0, totalMedals: 0 };
    const raw = save.nobility && typeof save.nobility === 'object' && !Array.isArray(save.nobility) ? save.nobility : {};
    let level = Math.max(1, Math.min(10000, Math.floor(+raw.level || 1)));
    let xp = Math.max(0, Math.floor(+raw.xp || 0));
    let totalMedals = Math.max(0, Math.floor(+raw.totalMedals || 0));
    while (xp >= xpForLevel(level) && level < 10000) {
      xp -= xpForLevel(level);
      level++;
    }
    save.nobility = { level, xp, totalMedals };
    return save.nobility;
  }

  function view(save = G.DB?.save) {
    const n = normalize(save ? { nobility: save.nobility } : null);
    const need = xpForLevel(n.level);
    const boost = stunBoost(n.level);
    const nextStep = Math.floor(n.level / 5) * 5 + 5;
    const nextStepGain = nextStep <= 100 ? 0.02 : 0.005;
    const nextTitle = TITLES.find(t => n.level < t.level) || null;
    const balls = dailyPokeballs(n.level);
    return {
      level: n.level,
      xp: n.xp,
      need,
      xpNext: need,
      pct: Math.min(100, (n.xp / Math.max(1, need)) * 100),
      totalMedals: n.totalMedals,
      stunBoost: boost,
      stunBoostPct: Number((boost * 100).toFixed(1)),
      normalChancePct: Number((0.05 * (1 + boost)).toFixed(4)),
      eliteChancePct: Number((0.5 * (1 + boost)).toFixed(3)),
      dailyPokeballs: balls,
      dailyBalls: balls,
      nextStep,
      nextStepGainPct: Number((nextStepGain * 100).toFixed(1)),
      unlockedTitles: TITLES.filter(t => n.level >= t.level),
      nextTitle
    };
  }

  function addMedals(save = G.DB?.save, amount = 0) {
    if (!save) return null;
    const gain = Math.max(0, Math.floor(Number(amount) || 0));
    const n = normalize(save);
    const beforeLevel = n.level;
    const beforeBoost = stunBoost(beforeLevel);
    n.xp += gain;
    n.totalMedals += gain;
    const leagueCoinsGain = gain * 10;
    if (leagueCoinsGain > 0) {
      save.leagueCoins = Math.min(1e8, Math.max(0, Math.floor(Number(save.leagueCoins) || 0)) + leagueCoinsGain);
    }
    while (n.xp >= xpForLevel(n.level) && n.level < 10000) {
      n.xp -= xpForLevel(n.level);
      n.level++;
    }
    const afterLevel = n.level;
    const afterBoost = stunBoost(afterLevel);
    const unlockedTitles = TITLES.filter(t => beforeLevel < t.level && afterLevel >= t.level);
    return {
      added: gain,
      leagueCoins: leagueCoinsGain,
      before: { level: beforeLevel },
      after: { level: afterLevel },
      beforeLevel,
      afterLevel,
      leveledUp: afterLevel > beforeLevel,
      beforeBoost,
      afterBoost,
      unlockedTitles,
      need: xpForLevel(afterLevel),
      xp: n.xp
    };
  }

  function unlockedTitles(save = G.DB?.save) {
    const lv = view(save).level;
    return TITLES.filter(t => lv >= t.level);
  }

  function titleLabel(id) {
    const t = TITLE_BY[id];
    if (!t) return id;
    const lang = G.I18n?.lang || 'es';
    return t.name[lang] || t.name.zh || t.name.en;
  }

  return {
    TITLES, TITLE_BY, IV_TIERS, MYTHICAL_DEX,
    xpForLevel, stunBoost, dailyPokeballs, classifyIv, speciesKind, speciesMedalMult, captureMedals,
    normalize, view, addMedals, unlockedTitles, titleLabel
  };
})();
