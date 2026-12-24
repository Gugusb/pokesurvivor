"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { G } = require("../server/domain.cjs");
const { createApp } = require("../server/server.cjs");

test("New scoring removes survival, keeps BOSS=100x normal, and calibrates loot score near ~30%", () => {
  const s1 = G.Difficulty.score({ normal: 100, elite: 10, boss: 1, rift: 0, events: 0, speedClear: 0, loot: 0 }, 10, 1);
  const s2 = G.Difficulty.score({ normal: 100, elite: 10, boss: 1, rift: 0, events: 0, speedClear: 0, loot: 0 }, 3600, 1);
  assert.equal(s1.survival, 0);
  assert.equal(s2.survival, 0);
  assert.equal(s1.total, s2.total, "Time must no longer add survival score");
  assert.equal(s1.kills, 100 + 50 + 100, "Boss must equal 100 normal kills");

  // Realistic 60-day run loot share check (~30%)
  const items = { leftovers: 1, choicescarf: 1, luckymedal: 1, expboost: 1, u_precision_scope: 1, u_crit_lens: 1, u_bloom_echo: 1, u_speed_spark: 1, u_hp_core: 1, u_atk_core: 1, u_def_core: 1, u_cd_core: 1, u_range_core: 1, u_pierce_core: 1 };
  const bossIds = Object.values(G.Items?.BY || {}).filter(x => x.boss).slice(0, 2).map(x => x.id);
  for (const id of bossIds) items[id] = 1;
  const lootInfo = G.Difficulty.computeLootScore(30, items);
  const full = G.Difficulty.score({ normal: 2100, elite: 60, boss: 3, rift: 1, events: 60, speedClear: 1700, loot: lootInfo.total }, 1800, 4);
  const share = full.loot / full.base;
  assert.ok(share >= 0.24 && share <= 0.36, `Expected loot share ~30%, got ${(share * 100).toFixed(1)}% (loot=${full.loot}, base=${full.base})`);
});

test("Champion Road master flag, R8 gate, and seasonal family roster lock", () => {
  const cr = G.ChampionRoad;
  cr.setServerConfig({ championRoadEnabled: false, championRoadSeason: "S1" });
  const r7Save = { leagueRank: { v: 1, results: { "run-a-0001": { kind: "stars", award: 3, hp: 4, at: 1 } } } };
  const r8Save = { leagueRank: { v: 1, results: Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`run-r8-000${i}`, { kind: "stars", award: 3, hp: 4, at: i + 1 }])) } };
  assert.equal(cr.isEnabled(), false);
  assert.equal(cr.canAccess(r8Save), false);

  cr.setServerConfig({ championRoadEnabled: true, championRoadSeason: "S1" });
  assert.equal(cr.canAccess(r7Save), false);
  assert.equal(cr.canAccess(r8Save), true);

  // Winning with Pikachu (25) locks Pichu (172), Pikachu (25), Raichu (26) in S1
  const res = cr.recordLocalWin(r8Save, 25, "cr-run-1", 120000, "S1");
  assert.equal(res.granted, true);
  assert.equal(cr.isFamilyLocked(r8Save, 25, "S1"), true);
  assert.equal(cr.isFamilyLocked(r8Save, 172, "S1"), true);
  assert.equal(cr.isFamilyLocked(r8Save, 26, "S1"), true);
  assert.equal(cr.isFamilyLocked(r8Save, 6, "S1"), false);
  // New season S2 resets lock cleanly
  assert.equal(cr.isFamilyLocked(r8Save, 25, "S2"), false);
});

test("Dark Tide waits Day 1, advances 100/140/150 from Day 2, caps lead at 160, and handles combat/rest movement + Eternatus HP regen", () => {
  const cr = G.ChampionRoad;
  const run = { day: 1, cycle: 1, darkTide: cr.createDarkTide("S1") };
  assert.equal(cr.isInDarkTide(run), false);
  assert.equal(cr.combatMoveDistance(false, 0.5), 0);
  assert.equal(cr.combatMoveDistance(true, 0), 20);
  assert.equal(cr.combatMoveDistance(true, 0.65), 160);

  // Day 1: tide does not move yet
  let step = cr.advanceAfterDay(run, { isCombat: false, day: 1, cycle: 1 });
  assert.equal(step.playerGain, 100);
  assert.equal(step.tideGain, 0);
  assert.equal(run.darkTide.playerPos, 100);
  assert.equal(run.darkTide.tidePos, 0);

  // Day 2+: tide advances 100 (C1), 140 (C2), 150 (C3)
  step = cr.advanceAfterDay(run, { isCombat: true, cleared: true, remainRatio: 0.7, day: 2, cycle: 1 });
  assert.equal(step.playerGain, 160);
  assert.equal(step.tideGain, 100);
  assert.equal(run.darkTide.playerPos, 260);
  assert.equal(run.darkTide.tidePos, 100);

  step = cr.advanceAfterDay(run, { isCombat: true, cleared: false, remainRatio: 0, day: 25, cycle: 2 });
  assert.equal(step.playerGain, 0);
  assert.equal(step.tideGain, 140);

  step = cr.advanceAfterDay(run, { isCombat: true, cleared: false, remainRatio: 0, day: 45, cycle: 3 });
  assert.equal(step.tideGain, 150);
  // Tide lead past player is capped at MAX_TIDE_LEAD (160)
  assert.ok(run.darkTide.tidePos <= run.darkTide.playerPos + cr.MAX_TIDE_LEAD);

  // Push tide past player -> overtaken!
  run.darkTide.tidePos = run.darkTide.playerPos + 20;
  assert.equal(cr.isInDarkTide(run), true);

  // Eternatus wounded to 50% on rest fail: player moves 0, next non-Eternatus day heals +1%
  run.darkTide.eternatusHpRatio = 0.5;
  step = cr.advanceAfterDay(run, { restEternatusFailed: true, justFoughtEternatus: true, day: 46, cycle: 3 });
  assert.equal(step.playerGain, 0);
  assert.equal(run.darkTide.eternatusHpRatio, 0.5);

  cr.advanceAfterDay(run, { isCombat: false, day: 47, cycle: 3 });
  assert.equal(run.darkTide.eternatusHpRatio, 0.51);

  // Wave summon counts & frenzy values
  assert.equal(cr.eternatusSummonCount(0), 5);
  assert.equal(cr.eternatusSummonCount(1), 8);
  assert.equal(cr.eternatusSummonCount(2), 10);
  assert.equal(cr.eternatusSummonCount(9), 10);
  assert.deepEqual({ ...cr.frenzyProfile(1) }, { dmgBonus: 0.5, spdBonus: 0.1, itemChance: 0.05, decayPerSec: 0.02 });
  assert.deepEqual({ ...cr.frenzyProfile(2) }, { dmgBonus: 1.0, spdBonus: 0.3, itemChance: 0.10, decayPerSec: 0.02 });
  assert.deepEqual({ ...cr.frenzyProfile(3) }, { dmgBonus: 1.5, spdBonus: 0.5, itemChance: 0.15, decayPerSec: 0.02 });
});

test("Server Champion Road flag, seasonal roster enforcement, and Hall of Fame ranking", async () => {
  const srv = createApp({ dbFile: ":memory:" });
  await new Promise(r => srv.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  let cookie = "";
  const call = async (path, method = "GET", body = null) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json", "X-PS-Client": "1" } : {}),
        ...(cookie ? { Cookie: cookie } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const sc = res.headers.get("set-cookie");
    if (sc) cookie = sc.split(";")[0];
    return { status: res.status, data: await res.json() };
  };
  try {
    // 1. Default flag is OFF
    const cfg0 = await call("/api/config");
    assert.equal(cfg0.status, 200);
    assert.equal(cfg0.data.championRoadEnabled, false);
    assert.equal(cfg0.data.championRoadSeason, "S1");

    // 2. Register user, promote to R8 & unlock difficulties (non-prod dev route)
    const reg = await call("/api/register", "POST", { name: "ChampTester", pass: "Pass123456" });
    assert.ok(reg.status === 200 || reg.status === 201, `register failed: ${reg.status}`);
    await call("/api/dev/unlock-difficulties", "POST", {});
    await call("/api/dev/set-master-rank", "POST", {});

    // 3. Enable Champion Road via admin endpoint
    const en = await call("/api/admin/champion-road", "POST", { enabled: true, season: "S1" });
    assert.equal(en.status, 200);
    assert.equal(en.data.championRoadEnabled, true);

    // 4. Start & win a Champion Road run with starter Pikachu (dex 25)
    const ses = await call("/api/session");
    const dex = ses.data.save.partner || Object.keys(ses.data.save.owned)[0] * 1 || 25;
    if (!ses.data.save.owned[dex]) {
      ses.data.save.owned[25] = { at: Date.now(), from: "starter", iv: [20,20,20,20,20,20,20,20] };
      await call("/api/save", "POST", { rev: ses.data.rev, save: ses.data.save });
    }
    const useDex = ses.data.save.owned[dex] ? dex : 25;
    const st1 = await call("/api/run/start", "POST", { mode: "q", dex: useDex, stars: 8, clean: true, championRoad: true });
    assert.equal(st1.status, 200);
    const end1 = await call("/api/run/end", "POST", {
      id: st1.data.id, t: 1200, alive: true, failed: false, clean: true, speed: 1, lv: 25, kills: 100,
      scoreCounts: { normal: 97, elite: 0, boss: 3, rift: 0, events: 60, speedClear: 500, loot: 8000 },
      expedition: { day: 61, arceus: true, cashout: false, squadHp: 3, championRoadWon: true }
    });
    assert.equal(end1.status, 200);

    // 5. Same family cannot start Champion Road again in S1 (409)
    const stDup = await call("/api/run/start", "POST", { mode: "q", dex: useDex, stars: 8, clean: true, championRoad: true });
    assert.equal(stDup.status, 409);

    // 6. Hall of Fame ranks ChampTester #1 with 1 medal
    const hall = await call("/api/champion-road/hall");
    assert.equal(hall.status, 200);
    assert.equal(hall.data.season, "S1");
    assert.equal(hall.data.personal.length, 1);
    assert.equal(hall.data.personal[0].name, "ChampTester");
    assert.equal(hall.data.personal[0].medals, 1);

    // 7. Switching to S2 resets seasonal lock & leaderboard
    await call("/api/admin/champion-road", "POST", { season: "S2" });
    const stS2 = await call("/api/run/start", "POST", { mode: "q", dex: useDex, stars: 8, clean: true, championRoad: true });
    assert.equal(stS2.status, 200);
    const hall2 = await call("/api/champion-road/hall");
    assert.equal(hall2.data.season, "S2");
    assert.equal(hall2.data.personal.length, 0);

    // 8. Dev set-league-rank supports set / star / up cleanly in non-prod
    const rSet = await call("/api/dev/set-league-rank", "POST", { mode: "set", tier: 3 });
    assert.equal(rSet.status, 200);
    assert.equal(G.LeagueRank.view(rSet.data.save).tier, 3);
    const rStar = await call("/api/dev/set-league-rank", "POST", { mode: "star" });
    assert.equal(rStar.status, 200);
    assert.equal(G.LeagueRank.view(rStar.data.save).stars, 1);
    const rUp = await call("/api/dev/set-league-rank", "POST", { mode: "up" });
    assert.equal(rUp.status, 200);
    assert.equal(G.LeagueRank.view(rUp.data.save).tier, 4);
  } finally {
    await srv.close();
  }
});
