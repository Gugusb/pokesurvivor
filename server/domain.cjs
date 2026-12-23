"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm");
const ROOT = path.resolve(__dirname, "..");
// Reuse the game's progression rules; none of this context is exposed to HTTP.
const ctx = vm.createContext({
  G: { I18n: { add() {}, addChinese() {} } },
  window: {},
  console,
  Date,
  Math,
  Set,
  Map,
  JSON,
});
for (const f of [
  "js/data/pokedex.js",
  "js/data/evolutions.js",
  "js/data/egg-groups.js",
  "js/data/mega-forms.js",
  "js/data/mega-types.js",
  "js/data/fixed-skills.js",
  "js/systems/z-access.js",
  "js/systems/equipment.js",
  "js/systems/nursery-rules.js",
  "js/data/abilities.js",
  "js/data/leader-medals.js",
  "js/systems/progression-mon.js",
  "js/systems/expedition-rules.js",
  "js/systems/difficulty.js",
  "js/systems/league-rank.js",
  "js/systems/champion-road.js",
  "js/systems/failure-protection.js",
  "js/systems/offline.js",
  "js/data/upgrades.js",
  "js/data/items.js",
  "js/data/starter-items.js",
  "js/data/breakthrough-items.js",
  "js/data/expedition-cards.js",
  "js/systems/card-packs.js",
  "js/systems/nobility.js",
  "js/systems/mailbox.js",
  "js/systems/capture.js",
  "js/systems/homestead.js",
  "js/systems/namecard.js",
  "js/systems/save-sync.js",
  "js/core/db.js",
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, {
    filename: f,
  });
}
ctx.G.LeaderAbilitiesConfig=require('../tools/leader_config.cjs').read(ROOT);
ctx.G.LeaderMedals.install();
const G = ctx.G,
  clone = (x) => JSON.parse(JSON.stringify(x));
function fresh(name) {
  const s = clone(G.DB.fresh(name));
  G.CardPacks.normalize(s);
  G.Offline.stamp(s);
  return s;
}
function safeObject(x, depth = 0) {
  if (depth > 25) throw new Error("Save nesting too deep");
  if (typeof x === "number" && !Number.isFinite(x))
    throw new Error("Invalid number");
  if (x && typeof x === "object")
    for (const [k, v] of Object.entries(x)) {
      if (["__proto__", "constructor", "prototype"].includes(k))
        throw new Error("Invalid field");
      safeObject(v, depth + 1);
    }
}
function sanitize(input, old, name, options={}) {
  if (!input || Array.isArray(input) || typeof input !== "object")
    throw new Error("Invalid save");
  safeObject(input);
  const s = Object.assign(fresh(name), clone(input));
  for (const k of [
    "stats",
    "tickets",
    "profile",
    "abilityMedals",
    "abilityEquipped",
    "megaStones",
    "megaEquipped",
    "zStones",
    "zEquipped",
  ])
    if (!s[k] || typeof s[k] !== "object" || Array.isArray(s[k]))
      throw new Error("Invalid " + k);
  for (const v of Object.values(s.stats))
    if (typeof v === "number" && (!Number.isFinite(v) || v < 0 || v > 1e12))
      throw new Error("Invalid statistics");
  const rawProfile = clone(s.profile);
  s.profile = {
    ...rawProfile,
    title:
      typeof rawProfile.title === "string" ? rawProfile.title.slice(0, 96) : "",
    ...(typeof rawProfile.titlePrefix === "string" ? { titlePrefix: rawProfile.titlePrefix.slice(0, 48) } : {}),
    ...(typeof rawProfile.titleSuffix === "string" ? { titleSuffix: rawProfile.titleSuffix.slice(0, 48) } : {}),
    favs: Array.isArray(rawProfile.favs)
      ? rawProfile.favs
          .filter((f) => f && G.DEX_BY[f.dex])
          .slice(0, 3)
          .map((f) => ({ dex: f.dex, shiny: !!f.shiny }))
      : [],
  };
  for (const k of ["coins", "abilityGems", "leagueCoins"])
    if (!Number.isSafeInteger(s[k]) || s[k] < 0 || s[k] > 1e8)
      throw new Error("Invalid currency");
  if (!s.abilityVouchers || typeof s.abilityVouchers !== "object" || Array.isArray(s.abilityVouchers)) s.abilityVouchers = {};
  for (const [id, cnt] of Object.entries(s.abilityVouchers)) {
    const v = Math.floor(+cnt || 0);
    if (!G.AbilityDefs?.BY_ID?.[id] || v <= 0 || v > 9999) delete s.abilityVouchers[id];
    else s.abilityVouchers[id] = v;
  }
  if (!s.tmUnlocked || typeof s.tmUnlocked !== "object" || Array.isArray(s.tmUnlocked)) s.tmUnlocked = {};
  const validInnateIds = new Set((G.INNATE_SKILLS || []).map(x => x.id));
  for (const [id, rec] of Object.entries(s.tmUnlocked)) {
    if (!validInnateIds.has(id) || !rec || typeof rec !== "object" || Array.isArray(rec)) delete s.tmUnlocked[id];
  }
  if (!s.leagueRankRewards || typeof s.leagueRankRewards !== "object" || Array.isArray(s.leagueRankRewards)) s.leagueRankRewards = {};
  if (!s.pokeballs || typeof s.pokeballs !== "object" || Array.isArray(s.pokeballs)) s.pokeballs = { pokeball: 5, masterball: 0 };
  const legacyPoke = Math.max(0, Math.floor(+s.pokeballs.greatball || 0)) * 2 + Math.max(0, Math.floor(+s.pokeballs.ultraball || 0)) * 5;
  s.pokeballs = {
    pokeball: Math.max(0, Math.min(9999, Math.floor(+s.pokeballs.pokeball || 0) + legacyPoke)),
    masterball: Math.max(0, Math.min(9999, Math.floor(+s.pokeballs.masterball || 0))),
  };
  s.pokeballFails = Math.max(0, Math.min(9999, Math.floor(+s.pokeballFails || 0)));
  s.expeditionLossStreak = Math.max(0, Math.min(9999, Math.floor(+s.expeditionLossStreak || 0)));
  const rawDf = s.disabledFruits && typeof s.disabledFruits === "object" && !Array.isArray(s.disabledFruits) ? s.disabledFruits : {};
  const validFruits = G.ExpeditionCards?.FRUITS ? new Set(G.ExpeditionCards.FRUITS.map(f => f.id)) : null;
  s.disabledFruits = Object.fromEntries(Object.keys(rawDf).filter(id => rawDf[id] === true && (validFruits ? validFruits.has(id) : String(id).startsWith("fruit:"))).map(id => [id, true]));
  G.Homestead.normalize(s);
  s.nobility = G.Nobility.normalize(s);
  G.Mailbox.normalize(s);
  for (const k of ["t1", "t10"])
    if (
      !Number.isSafeInteger(s.tickets?.[k]) ||
      s.tickets[k] < 0 ||
      s.tickets[k] > 1e7
    )
      throw new Error("Invalid tickets");
  for (const k of ["owned", "shiny"]) {
    if (!s[k] || typeof s[k] !== "object" || Array.isArray(s[k]))
      throw new Error("Invalid collection");
    for (const [d, v] of Object.entries(s[k])) {
      if (!G.DEX_BY[d] || !v || typeof v !== "object")
        throw new Error("Invalid species");
      if (
        v.iv &&
        (!Array.isArray(v.iv) ||
          ![3,6,8].includes(v.iv.length) ||
          v.iv.some((n) => !Number.isInteger(n) || n < 1 || n > 31))
      )
        throw new Error("Invalid IV");
      if (k === 'owned') {
        const iv=G.MonProgression.normalizeIV(v.iv), before=G.MonProgression.normalizeIV(old.owned?.[d]?.iv);
        v.iv=iv.map((n,i)=>Math.max(n,before[i]));
      }
    }
  }
  if (!s.invites || typeof s.invites !== "object" || Array.isArray(s.invites)) s.invites = {};
  for (const [d, cnt] of Object.entries(s.invites)) {
    const v = Math.floor(+cnt || 0);
    if (!G.DEX_BY[d] || v <= 0 || v > 9999 || s.owned[d]) delete s.invites[d];
    else s.invites[d] = v;
  }
  if (s.partner != null && (!G.DEX_BY[s.partner] || (!s.owned[s.partner] && !(s.invites[s.partner] > 0)))) {
    if (G.DEX_BY[s.partner] && (old.invites?.[s.partner] > 0 || old.partner === s.partner)) {
      const fallback = (old.partner && s.owned[old.partner]) ? old.partner : Number(Object.keys(s.owned)[0]) || null;
      s.partner = fallback;
    } else {
      throw new Error("Partner not owned");
    }
  }
  s.name = name;
  s.updated = Date.now();
  s.created = old.created;
  s.v = old.v;
  // Achievement authority is independent of client saves and account deletion.
  s.difficultyRecords = clone(old.difficultyRecords);
  s.difficulty = {
    ...clone(old.difficulty),
    selected: Math.min(
      G.Difficulty.level(s.difficulty?.selected),
      G.Difficulty.unlocked(old),
    ),
  };
  const prior=clone(old);G.CardPacks.normalize(prior);if(options.localPacks){s.cardPack.refund=prior.cardPack.refund;s.cardPack.refundDue=prior.cardPack.refundDue;s.cardPack.legacyAgility=Math.min(.24,prior.cardPack.legacyAgility+.03*Math.max(0,(s.cardPack.taken?.["stat:cd"]||0)-(prior.cardPack.taken["stat:cd"]||0)));G.CardPacks.normalize(s);}else s.cardPack=prior.cardPack;s.pupg={};s.upgrades={};
  s.offline = clone(old.offline);
  s.failureProtection = clone(old.failureProtection||{});
  s.leagueRank=clone(old.leagueRank||{v:1,results:{}});
  s.championRoad=clone(old.championRoad||{seasons:{}});
  G.ChampionRoad?.normalize?.(s);
  s.titles=Array.isArray(s.titles)?s.titles.filter(t=>typeof t==='string'&&t.length<=64).slice(0,1500):[];
  s.avatars=Array.isArray(s.avatars)?s.avatars.map(Number).filter(d=>G.DEX_BY[d]).slice(0,500):[];
  s.avatarFrames=Array.isArray(old.avatarFrames)?clone(old.avatarFrames):[];
  G.LeagueRank.syncRewards(s);
  G.Namecard.normalize(s);
  Object.assign(s,G.ZAccess.merge(s,old));
  for(const [d,type] of Object.entries(s.zEquipped))
    if(!G.DEX_BY[d] || type!==null && (!G.ZAccess.TYPES.includes(type)||!G.ZAccess.allowed(s,d)))delete s.zEquipped[d];
  if(input.activeEquipped==null)s.activeEquipped=clone(old.activeEquipped||{});
  G.Equipment.normalize(s);
  G.Offline.stamp(s);
  return s;
}
function record(s, run, t, alive, clean) {
  const r = { stars: run.stars, dex: run.dex, eligible: clean, victory: false,mode:run.mode,expedition:run.expedition };
  return G.Difficulty.record(s, r, t, alive, clean);
}
module.exports = { ROOT, G, fresh, sanitize, clone, record, safeObject };
