/* ============ homestead.js — 宝可梦家园：局外 24 小时安置与双球捕捉系统 ============ */
G.Homestead = (() => {
  const TTL_MS = 24 * 60 * 60 * 1000;
  const MAX_ENTRIES = 100;

  let seq = 0;
  function uid() {
    seq = (seq + 1) % 1679616;
    return Date.now().toString(36) + '-' + seq.toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function sanitizeEntry(raw, now = Date.now()) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const dex = Math.floor(Number(raw.dex) || 0);
    if (!G.DEX_BY?.[dex]) return null;
    const placedAt = Number.isFinite(Number(raw.placedAt)) && Number(raw.placedAt) > 0
      ? Math.floor(Number(raw.placedAt))
      : now;
    const expiresAt = Number.isFinite(Number(raw.expiresAt)) && Number(raw.expiresAt) > placedAt
      ? Math.min(placedAt + TTL_MS, Math.floor(Number(raw.expiresAt)))
      : placedAt + TTL_MS;
    if (expiresAt <= now) return null;
    const cat = raw.cat === 'boss' || raw.cat === 'elite' ? raw.cat : 'normal';
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 48) : uid(),
      dex,
      shiny: !!raw.shiny,
      locked: !!raw.locked,
      cat,
      placedAt,
      expiresAt
    };
  }

  function normalize(save, now = Date.now()) {
    if (!save || typeof save !== 'object') return [];
    const seen = new Set();
    const cleaned = [];
    for (const raw of Array.isArray(save.homestead) ? save.homestead : []) {
      const entry = sanitizeEntry(raw, now);
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      cleaned.push(entry);
    }
    cleaned.sort((a, b) => a.placedAt - b.placedAt);
    while (cleaned.length > MAX_ENTRIES) {
      const unlockIdx = cleaned.findIndex(e => !e.locked);
      cleaned.splice(unlockIdx >= 0 ? unlockIdx : 0, 1);
    }
    save.homestead = cleaned;
    save.pokeballFails = Math.max(0, Math.min(9999, Math.floor(+save.pokeballFails || 0)));
    return cleaned;
  }

  function prune(save = G.DB?.save, now = Date.now()) {
    return normalize(save, now);
  }

  function list(save = G.DB?.save, now = Date.now()) {
    return normalize(save, now).slice().sort((a, b) => a.expiresAt - b.expiresAt);
  }

  function add(fainted, save = G.DB?.save, now = Date.now()) {
    if (!save || !fainted || !G.DEX_BY?.[+fainted.dex]) return null;
    normalize(save, now);
    if (save.homestead.length >= MAX_ENTRIES) {
      const unlockIdx = save.homestead.findIndex(e => !e.locked);
      if (unlockIdx < 0) return null;
      save.homestead.splice(unlockIdx, 1);
    }
    const entry = {
      id: fainted.id || uid(),
      dex: +fainted.dex,
      shiny: !!fainted.shiny,
      locked: !!fainted.locked,
      cat: fainted.cat === 'boss' || fainted.cat === 'elite' ? fainted.cat : 'normal',
      placedAt: now,
      expiresAt: now + TTL_MS
    };
    save.homestead.push(entry);
    if (save === G.DB?.save) G.DB.commit(true);
    return entry;
  }

  function pokeballChance(save = G.DB?.save) {
    return G.Capture ? G.Capture.catchChance('pokeball', save) : 0.10;
  }

  function pityInfo(save = G.DB?.save) {
    const fails = Math.max(0, Math.floor(save?.pokeballFails || 0));
    const rate = fails < 20 ? 0.10 : Math.min(1, 0.10 + (fails - 19) * 0.02);
    return {
      fails,
      rate,
      pct: Math.round(rate * 100),
      boosted: fails >= 20,
      untilBoost: Math.max(0, 20 - fails)
    };
  }

  function setLocked(entryId, locked, save = G.DB?.save) {
    if (!save) return false;
    normalize(save);
    const entry = save.homestead.find(x => x.id === entryId);
    if (!entry) return false;
    entry.locked = !!locked;
    if (save === G.DB?.save) G.DB.commit(true);
    return entry.locked;
  }

  function toggleLock(entryId, save = G.DB?.save) {
    if (!save) return false;
    normalize(save);
    const entry = save.homestead.find(x => x.id === entryId);
    if (!entry) return false;
    entry.locked = !entry.locked;
    if (save === G.DB?.save) G.DB.commit(true);
    return entry.locked;
  }

  function batchCandidates(save = G.DB?.save, limit = 10) {
    const maxN = Math.max(0, Math.floor(Number(limit) || 10));
    return list(save).filter(e => !e.locked && !e.shiny).slice(0, maxN);
  }

  function attempt(entryId, ballId, save = G.DB?.save, now = Date.now()) {
    if (!save || !G.Capture) return null;
    normalize(save, now);
    const idx = save.homestead.findIndex(x => x.id === entryId);
    if (idx < 0) return { expired: true };
    const entry = save.homestead[idx];
    const res = G.Capture.attempt(ballId, entry, save);
    if (!res) return null;
    // Each housed Pokémon allows a single capture attempt: remove on both success and failure.
    const nextIdx = save.homestead.findIndex(x => x.id === entryId);
    if (nextIdx >= 0) save.homestead.splice(nextIdx, 1);
    if (save === G.DB?.save) G.DB.commit(true);
    return { ...res, entry };
  }

  function dismiss(entryId, save = G.DB?.save) {
    if (!save) return false;
    normalize(save);
    const idx = save.homestead.findIndex(x => x.id === entryId);
    if (idx < 0) return false;
    save.homestead.splice(idx, 1);
    if (save === G.DB?.save) G.DB.commit(true);
    return true;
  }

  return { TTL_MS, MAX_ENTRIES, sanitizeEntry, normalize, prune, list, add, pokeballChance, pityInfo, setLocked, toggleLock, batchCandidates, attempt, dismiss };
})();
