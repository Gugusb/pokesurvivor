/* Champion Road (冠军之路) shared rules: master flag, seasonal roster lock, Dark Tide & Eternatus mechanics. */
G.ChampionRoad = (() => {
  const CELL_UNITS = 20;
  const NON_COMBAT_MOVE = 100;
  const COMBAT_CLEAR_MIN_MOVE = 20;
  const COMBAT_MAX_MOVE = 160;
  const COMBAT_FULL_REMAIN_RATIO = 0.65;
  const TIDE_START_DAY = 2; // Player acts Day 1 freely; Dark Tide starts advancing from Day 2.
  const TIDE_SPEEDS = Object.freeze([100, 140, 150]); // Units per day for Cycle 1 / 2 / 3+
  const MAX_TIDE_LEAD = 160; // Cap how far ahead Dark Tide can pull past player (8 cells) so comeback stays viable.
  const FRENZY_DMG = Object.freeze([0.5, 1.0, 1.5]); // +50% / +100% / +150%
  const FRENZY_SPD = Object.freeze([0.1, 0.3, 0.5]); // +10% / +30% / +50%
  const FRENZY_ITEM_CHANCE = Object.freeze([0.05, 0.10, 0.15]); // +5% / +10% / +15%
  const FRENZY_DECAY_PER_SEC = 0.02; // 2% current HP/s, silent (no hit/flash/dmg text)
  const ETERNATUS_DEX = 890;
  const ETERNATUS_SCALE = 5; // +400% size (base 100% + 400% = 500%)
  const ETERNATUS_REST_SECONDS = 90;
  const ETERNATUS_FINAL_SECONDS = 180;
  const ETERNATUS_EXTRA_DR = 0.30;
  const ETERNATUS_EXTRA_RES = 30;
  const ETERNATUS_REST_FAIL_HEARTS = 3;
  const ETERNATUS_DAILY_HEAL = 0.01;
  const ETERNATUS_ARCEUS_HP_FLOOR = 0.05;
  const ETERNATUS_SUMMON_INTERVAL = 10;
  const ETERNATUS_SUMMON_COUNTS = Object.freeze([5, 8, 10]);
  const PILLAR_BLESS_INTERVAL = 20;
  const PILLAR_STAND_SECONDS = 2;
  const PILLAR_STAND_RADIUS = 76;
  const PILLAR_BEAM_DELAY = 5;
  const PILLAR_BEAM_COUNT = 5;
  const PILLAR_BEAM_HP_PCT = 0.05;

  let serverEnabled = false;
  let season = 'S1';
  let devPreview = false;

  const DEV_PREVIEW_KEY = 'ps.dev.championRoadPreview';
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(DEV_PREVIEW_KEY) === '1') devPreview = true;
  } catch {}

  function setServerConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    if (typeof cfg.championRoadEnabled === 'boolean') serverEnabled = cfg.championRoadEnabled;
    if (typeof cfg.championRoadSeason === 'string' && cfg.championRoadSeason.trim()) season = cfg.championRoadSeason.trim().slice(0, 24);
  }
  function setDevPreview(on) {
    devPreview = !!on;
    try {
      if (typeof localStorage !== 'undefined') {
        if (devPreview) localStorage.setItem(DEV_PREVIEW_KEY, '1');
        else localStorage.removeItem(DEV_PREVIEW_KEY);
      }
    } catch {}
    return devPreview;
  }
  const canDevPreview = () => !!(G.Dev?.canUse?.() && devPreview);
  const isEnabled = () => serverEnabled || canDevPreview();
  const currentSeason = () => season || 'S1';
  const isUnlocked = (save = G.DB?.save) => (G.LeagueRank?.view?.(save)?.tier || 1) >= 8;
  const canAccess = (save = G.DB?.save) => isEnabled() && isUnlocked(save);

  function familyRoot(dex) {
    const id = Number(dex) || 0;
    if (!id) return 0;
    return G.MonProgression?.rootFor ? G.MonProgression.rootFor(id) : id;
  }

  function normalize(save) {
    if (!save || typeof save !== 'object') return { seasons: {} };
    const src = save.championRoad && typeof save.championRoad === 'object' && !Array.isArray(save.championRoad) ? save.championRoad : {};
    const seasons = {};
    if (src.seasons && typeof src.seasons === 'object' && !Array.isArray(src.seasons)) {
      for (const [sid, raw] of Object.entries(src.seasons)) {
        if (!/^[\w-]{1,24}$/.test(sid) || !raw || typeof raw !== 'object') continue;
        const fams = Array.isArray(raw.families) ? [...new Set(raw.families.map(familyRoot).filter(d => d > 0 && (!G.DEX_BY || G.DEX_BY[d])))] : [];
        const runs = {};
        if (raw.runs && typeof raw.runs === 'object' && !Array.isArray(raw.runs)) {
          for (const [rid, entry] of Object.entries(raw.runs)) {
            if (typeof rid === 'string' && entry && typeof entry === 'object' && Number.isInteger(entry.family)) {
              runs[rid] = { family: familyRoot(entry.family), score: Math.max(0, Math.floor(Number(entry.score) || 0)), at: Math.max(0, Number(entry.at) || 0) };
            }
          }
        }
        seasons[sid] = { families: fams, runs };
      }
    }
    save.championRoad = { seasons };
    return save.championRoad;
  }

  function seasonRoster(save = G.DB?.save, sid = currentSeason()) {
    const cr = normalize(save);
    return cr.seasons[sid]?.families ? cr.seasons[sid].families.slice() : [];
  }

  function isFamilyLocked(save = G.DB?.save, dex = 0, sid = currentSeason()) {
    const root = familyRoot(dex);
    if (!root) return false;
    return seasonRoster(save, sid).includes(root);
  }

  function recordLocalWin(save, dex, runId, score = 0, sid = currentSeason(), at = Date.now()) {
    if (!save) return { granted: false, family: 0, season: sid };
    const cr = normalize(save);
    const root = familyRoot(dex);
    if (!root) return { granted: false, family: 0, season: sid };
    cr.seasons[sid] ||= { families: [], runs: {} };
    const bucket = cr.seasons[sid];
    const already = bucket.families.includes(root);
    if (!already) bucket.families.push(root);
    if (runId && !bucket.runs[runId]) {
      bucket.runs[runId] = { family: root, score: Math.max(0, Math.floor(Number(score) || 0)), at };
    }
    return { granted: !already, family: root, season: sid, total: bucket.families.length };
  }

  function merge(a, b) {
    const na = normalize({ championRoad: a?.championRoad }), nb = normalize({ championRoad: b?.championRoad });
    const out = { seasons: {} };
    for (const sid of new Set([...Object.keys(na.seasons), ...Object.keys(nb.seasons)])) {
      const sa = na.seasons[sid] || { families: [], runs: {} };
      const sb = nb.seasons[sid] || { families: [], runs: {} };
      out.seasons[sid] = {
        families: [...new Set([...sa.families, ...sb.families])],
        runs: { ...sb.runs, ...sa.runs }
      };
    }
    return { championRoad: out };
  }

  // ---- Dark Tide (黑潮) mechanics ----
  function createDarkTide(sid = currentSeason()) {
    return {
      enabled: true,
      season: sid,
      playerPos: 0,
      tidePos: 0,
      daysActed: 0,
      defeated: false,
      eternatusHpRatio: 1.0,
      finalBattleAvailable: false,
      finalBattleDone: false
    };
  }

  function cycleIndex(cycle = 1) {
    return Math.max(0, Math.min(2, Math.floor(Number(cycle) || 1) - 1));
  }

  function tideSpeed(cycle = 1) {
    return TIDE_SPEEDS[cycleIndex(cycle)];
  }

  function frenzyProfile(cycle = 1) {
    const i = cycleIndex(cycle);
    return {
      dmgBonus: FRENZY_DMG[i],
      spdBonus: FRENZY_SPD[i],
      itemChance: FRENZY_ITEM_CHANCE[i],
      decayPerSec: FRENZY_DECAY_PER_SEC
    };
  }

  function eternatusSummonCount(waveIdx = 0) {
    return ETERNATUS_SUMMON_COUNTS[Math.min(ETERNATUS_SUMMON_COUNTS.length - 1, Math.max(0, Math.floor(Number(waveIdx) || 0)))];
  }

  function combatMoveDistance(cleared, remainRatio = 0) {
    if (!cleared) return 0;
    const r = Math.max(0, Math.min(1, Number(remainRatio) || 0));
    if (r >= COMBAT_FULL_REMAIN_RATIO) return COMBAT_MAX_MOVE;
    return Math.round(COMBAT_CLEAR_MIN_MOVE + (COMBAT_MAX_MOVE - COMBAT_CLEAR_MIN_MOVE) * (r / COMBAT_FULL_REMAIN_RATIO));
  }

  function isInDarkTide(run) {
    const dt = run?.darkTide;
    if (!dt || !dt.enabled || dt.defeated) return false;
    return dt.tidePos > dt.playerPos;
  }

  function advanceAfterDay(run, opts = {}) {
    const dt = run?.darkTide;
    if (!dt || !dt.enabled) return null;
    const cycle = Math.max(1, Number(opts.cycle ?? G.ExpeditionRules?.cycleOf?.(run.day) ?? run.cycle ?? 1));
    const day = Math.max(1, Math.floor(Number(opts.day ?? run.day ?? 1)));
    let playerGain = 0;
    let tideGain = 0;

    if (opts.restEternatusFailed) {
      playerGain = 0;
    } else if (opts.isCombat) {
      playerGain = combatMoveDistance(!!opts.cleared, opts.remainRatio || 0);
    } else {
      playerGain = NON_COMBAT_MOVE;
    }

    dt.playerPos += playerGain;
    dt.daysActed = (dt.daysActed || 0) + 1;

    // Dark Tide starts advancing from Day 2 (after Day 1 of player action)
    if (!dt.defeated && day >= TIDE_START_DAY) {
      tideGain = tideSpeed(cycle);
      dt.tidePos += tideGain;
      if (dt.tidePos > dt.playerPos + MAX_TIDE_LEAD) {
        dt.tidePos = dt.playerPos + MAX_TIDE_LEAD;
      }
    }

    // Eternatus slowly recovers 1% max HP per day if wounded and still alive
    if (!dt.defeated && dt.eternatusHpRatio < 1 && !opts.justFoughtEternatus) {
      dt.eternatusHpRatio = Math.min(1, Math.round((dt.eternatusHpRatio + ETERNATUS_DAILY_HEAL) * 10000) / 10000);
    }

    return {
      playerGain,
      tideGain,
      playerPos: dt.playerPos,
      tidePos: dt.tidePos,
      overtaken: isInDarkTide(run)
    };
  }

  return {
    CELL_UNITS, NON_COMBAT_MOVE, COMBAT_CLEAR_MIN_MOVE, COMBAT_MAX_MOVE, COMBAT_FULL_REMAIN_RATIO,
    TIDE_START_DAY, TIDE_SPEEDS, MAX_TIDE_LEAD, FRENZY_DMG, FRENZY_SPD, FRENZY_ITEM_CHANCE, FRENZY_DECAY_PER_SEC,
    ETERNATUS_DEX, ETERNATUS_SCALE, ETERNATUS_REST_SECONDS, ETERNATUS_FINAL_SECONDS,
    ETERNATUS_EXTRA_DR, ETERNATUS_EXTRA_RES, ETERNATUS_REST_FAIL_HEARTS,
    ETERNATUS_DAILY_HEAL, ETERNATUS_ARCEUS_HP_FLOOR, ETERNATUS_SUMMON_INTERVAL, ETERNATUS_SUMMON_COUNTS,
    PILLAR_BLESS_INTERVAL, PILLAR_STAND_SECONDS, PILLAR_STAND_RADIUS, PILLAR_BEAM_DELAY, PILLAR_BEAM_COUNT, PILLAR_BEAM_HP_PCT,
    setServerConfig, setDevPreview, canDevPreview, isEnabled, currentSeason, isUnlocked, canAccess,
    familyRoot, normalize, seasonRoster, isFamilyLocked, recordLocalWin, merge,
    createDarkTide, tideSpeed, frenzyProfile, eternatusSummonCount, combatMoveDistance, isInDarkTide, advanceAfterDay,
    get serverEnabled() { return serverEnabled; },
    get devPreview() { return devPreview; }
  };
})();
