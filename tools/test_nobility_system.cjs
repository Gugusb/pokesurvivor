const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');
const domain = require('../server/domain.cjs');

function setup() {
  const s = context('zh', false), G = s.G;
  G.Sprites.preload = () => {};
  G.UI.toast = msg => { (G._toasts ||= []).push(msg); };
  s.load('js/systems/z-access.js');
  s.load('js/systems/nobility.js');
  s.load('js/systems/mailbox.js');
  s.load('js/systems/capture.js');
  s.load('js/systems/homestead.js');
  s.load('js/systems/namecard.js');
  s.load('js/ui/capture-stage.js');
  return { s, G };
}

test('Nobility XP curve, stun boost milestones (+2% up to Lv.100, +0.5% above), daily balls, and 5 titles', () => {
  const { G } = setup();
  // Level 1..20 rises linearly from 50 to 1000; 21+ fixed at 1200
  assert.equal(G.Nobility.xpForLevel(1), 50);
  assert.equal(G.Nobility.xpForLevel(10), 500);
  assert.equal(G.Nobility.xpForLevel(20), 1000);
  assert.equal(G.Nobility.xpForLevel(21), 1200);
  assert.equal(G.Nobility.xpForLevel(150), 1200);

  // Stun boost per 5 levels: Lv.1-4 = 0, Lv.5 = +2%, Lv.100 = +40%, Lv.105 = +40.5%
  assert.equal(G.Nobility.stunBoost(1), 0);
  assert.equal(G.Nobility.stunBoost(4), 0);
  assert.ok(Math.abs(G.Nobility.stunBoost(5) - 0.02) < 1e-9);
  assert.ok(Math.abs(G.Nobility.stunBoost(100) - 0.40) < 1e-9);
  assert.ok(Math.abs(G.Nobility.stunBoost(105) - 0.405) < 1e-9);

  // Daily Poké Balls: Lv.1-20 = 10, 21-40 = 20, 41-60 = 30
  assert.equal(G.Nobility.dailyPokeballs(1), 10);
  assert.equal(G.Nobility.dailyPokeballs(20), 10);
  assert.equal(G.Nobility.dailyPokeballs(21), 20);
  assert.equal(G.Nobility.dailyPokeballs(40), 20);
  assert.equal(G.Nobility.dailyPokeballs(41), 30);

  // Titles every 40 levels up to Lv.200
  assert.equal(G.Nobility.TITLES.length, 5);
  assert.deepEqual([...G.Nobility.TITLES.map(t => t.level)], [40, 80, 120, 160, 200]);

  // Nobility view exposes complete defined UI numbers (no undefined xpNext / dailyBalls)
  const v1 = G.Nobility.view({ nobility: { level: 1, xp: 15, totalMedals: 15 } });
  assert.equal(v1.xpNext, 50);
  assert.equal(v1.need, 50);
  assert.equal(v1.dailyBalls, 10);
  assert.equal(v1.dailyPokeballs, 10);
  for (const [k, val] of Object.entries(v1)) {
    if (k !== 'nextTitle') assert.notEqual(val, undefined, `Nobility view field ${k} must be defined`);
  }
});

test('IV tier boundaries and cumulative medal rewards (50 fail; 200/400/900/3900 caught)', () => {
  const { G } = setup();
  const tier = avg => {
    const base = Math.floor(avg);
    const rem = Math.round((avg - base) * 8);
    const arr = Array.from({ length: 8 }, (_, i) => i < rem ? base + 1 : base);
    return G.Nobility.classifyIv(arr).tier.id;
  };
  assert.equal(tier(15), 'common');     // <= 15
  assert.equal(tier(15.125), 'rare');   // (15, 20]
  assert.equal(tier(20), 'rare');       // <= 20
  assert.equal(tier(20.125), 'epic');   // (20, 28]
  assert.equal(tier(28), 'epic');       // <= 28
  assert.equal(tier(28.125), 'legendary'); // (28, 30.5)
  assert.equal(tier(30.375), 'legendary'); // < 30.5
  assert.equal(tier(30.5), 'mythic');   // >= 30.5

  assert.equal(G.Nobility.captureMedals(false, null).total, 50);
  assert.equal(G.Nobility.captureMedals(true, Array(8).fill(15)).total, 200);
  assert.equal(G.Nobility.captureMedals(true, Array(8).fill(20)).total, 200);
  assert.equal(G.Nobility.captureMedals(true, Array(8).fill(25)).total, 400);
  assert.equal(G.Nobility.captureMedals(true, Array(8).fill(29)).total, 900);
  assert.equal(G.Nobility.captureMedals(true, Array(8).fill(31)).total, 3900);

  // Legendary (神兽 dex=150 Mewtwo, 383 Groudon) -> 5x medals & 10x league coins
  const legCommon = G.Nobility.captureMedals(true, Array(8).fill(15), 150);
  assert.equal(legCommon.speciesKind, 'legendary');
  assert.equal(legCommon.speciesMult, 5);
  assert.equal(legCommon.total, 1000);
  assert.equal(legCommon.leagueCoins, 10000);
  assert.equal(G.Nobility.captureMedals(true, Array(8).fill(31), 383).total, 19500);

  // Mythical (幻兽 dex=151 Mew, 493 Arceus) -> 3x medals & 10x league coins
  const mythEpic = G.Nobility.captureMedals(true, Array(8).fill(25), 151);
  assert.equal(mythEpic.speciesKind, 'mythical');
  assert.equal(mythEpic.speciesMult, 3);
  assert.equal(mythEpic.total, 1200);
  assert.equal(mythEpic.leagueCoins, 12000);
  assert.equal(G.Nobility.captureMedals(true, Array(8).fill(31), 493).total, 11700);
});

test('Stun base probabilities scale multiplicatively and Boss requires 5s dwell with rest toast', () => {
  const { s, G } = setup();
  const save = G.DB.save;
  G.Capture.resetRun();
  assert.ok(Math.abs(G.Capture.stunChance('normal', save) - 0.0005) < 1e-9);
  assert.ok(Math.abs(G.Capture.stunChance('elite', save) - 0.005) < 1e-9);
  save.nobility = { level: 100, xp: 0, totalMedals: 0 }; // +40%
  assert.ok(Math.abs(G.Capture.stunChance('normal', save) - 0.0007) < 1e-9);
  assert.ok(Math.abs(G.Capture.stunChance('elite', save) - 0.007) < 1e-9);

  s.Math.random = () => 0;
  G._toasts = [];
  assert.equal(G.Capture.trySpawn({ dex: 25, name: 'Pikachu', x: 10, y: 10 }), true);
  assert.ok(G._toasts.some(t => t.includes('已经被移送到宝可梦家园中休息')));
  assert.equal(G.Homestead.list(save).length, 1);

  assert.equal(G.Capture.trySpawn({ dex: 150, name: 'Mewtwo', boss: true, x: 0, y: 0 }), true);
  assert.equal(G.Capture.list().length, 1);
  G.Capture.update(5.1, { x: 0, y: 0, dead: false });
  assert.equal(G.Capture.list().length, 0);
  assert.equal(G.Homestead.list(save).length, 2);
  assert.equal(G.Capture.runTransferred().length, 2);
});

test('Homestead capture awards medals, 10x leagueCoins, rolls random IVs keeping max per stat, and levels up Nobility', () => {
  const { s, G } = setup();
  const save = G.DB.save;
  save.leagueCoins = 0;
  save.pokeballs = { pokeball: 5, masterball: 2 };
  save.owned[4] = { at: 1000, from: 'starter', iv: [25, 25, 25, 25, 25, 25, 25, 25] };
  const entry = G.Homestead.add({ id: 'hs-1', dex: 4, shiny: false, cat: 'normal' }, save);
  // Force pokeball fail -> +50 medals -> +500 leagueCoins -> lv1 (need 50) levels to lv2
  s.random([0.99]);
  const failRes = G.Homestead.attempt(entry.id, 'pokeball', save);
  assert.equal(failRes.caught, false);
  assert.equal(failRes.medals.total, 50);
  assert.equal(save.leagueCoins, 500);
  assert.equal(save.nobility.level, 2);
  assert.equal(save.nobility.xp, 0);

  // Force Master Ball mythic roll (all 31) -> +3900 medals + 39000 leagueCoins + IV max merge
  const entry2 = G.Homestead.add({ id: 'hs-2', dex: 4, shiny: false, cat: 'boss' }, save);
  s.Math.random = () => 0.9999; // all 31
  const winRes = G.Homestead.attempt(entry2.id, 'masterball', save);
  assert.equal(winRes.caught, true);
  assert.equal(winRes.ivTier.id, 'mythic');
  assert.equal(winRes.medals.total, 3900);
  assert.equal(save.leagueCoins, 39500);
  assert.deepEqual(save.owned[4].iv, [31, 31, 31, 31, 31, 31, 31, 31]);
  assert.ok(save.nobility.level >= 10);

  // Capture Legendary (dex=150 Mewtwo) with all-31 IV -> 3900 * 5 = 19500 medals + 195000 leagueCoins
  const entryLeg = G.Homestead.add({ id: 'hs-leg', dex: 150, shiny: false, cat: 'boss' }, save);
  s.Math.random = () => 0.9999;
  const legRes = G.Homestead.attempt(entryLeg.id, 'masterball', save);
  assert.equal(legRes.caught, true);
  assert.equal(legRes.medals.total, 19500);
  assert.equal(save.leagueCoins, 39500 + 195000);
});

test('Daily Mailbox grants level-scaled Poké Balls once per day and Namecard unlocks Nobility titles at Lv.40+', () => {
  const { G } = setup();
  const save = G.DB.save;
  save.pokeballs = { pokeball: 0, masterball: 0 };
  save.nobility = { level: 45, xp: 0, totalMedals: 50000 };
  const day1 = new Date('2026-12-03T10:00:00Z').getTime();
  const day2 = new Date('2026-12-04T10:00:00Z').getTime();

  const m1 = G.Mailbox.ensureDaily(save, day1);
  assert.equal(m1.created, true);
  assert.equal(m1.entry.balls, 30); // Lv 41..60 -> 30 balls
  assert.equal(G.Mailbox.ensureDaily(save, day1).created, false);
  assert.equal(G.Mailbox.unreadCount(save), 1);

  const c1 = G.Mailbox.claim(m1.entry.id, save, day1);
  assert.equal(c1.balls, 30);
  assert.equal(save.pokeballs.pokeball, 30);
  assert.equal(G.Mailbox.unreadCount(save), 0);

  const m2 = G.Mailbox.ensureDaily(save, day2);
  assert.equal(m2.created, true);
  const all = G.Mailbox.claimAll(save, day2);
  assert.equal(all.count, 1);
  assert.equal(save.pokeballs.pokeball, 60);

  // Titles: Lv.40 unlocked, Lv.80 locked
  assert.equal(G.Namecard.isTitleUnlocked(save, 'pair:pre:friendly|nobility:40'), true);
  assert.equal(G.Namecard.isTitleUnlocked(save, 'nobility:80'), false);
  assert.equal(G.Namecard.resolveTitleLabel('pair:pre:friendly|nobility:40'), '友善的见习勋爵');

  // Server domain sanitization preserves valid nobility, mailbox, and nobility:40 title while stripping locked nobility:80
  const old = domain.fresh('NobilityTester');
  const cleaned = domain.sanitize({
    ...old,
    nobility: { level: 45, xp: 100, totalMedals: 50000 },
    mailbox: save.mailbox,
    profile: { favs: [], avatar: 0, title: 'pair:pre:friendly|nobility:40' }
  }, old, 'NobilityTester');
  assert.equal(cleaned.nobility.level, 45);
  assert.equal(cleaned.mailbox.length, 2);
  assert.equal(cleaned.profile.title, 'pair:pre:friendly|nobility:40');

  const blocked = domain.sanitize({
    ...old,
    nobility: { level: 10, xp: 0, totalMedals: 0 },
    profile: { favs: [], avatar: 0, title: 'nobility:80' }
  }, old, 'NobilityTester');
  assert.equal(blocked.profile.title, '');
});

test('CaptureStage 0->100 wrapping gauge accelerates then slows to stop, separates result, and is deterministic', () => {
  const { G } = setup();
  const { zoneStart, zoneEnd } = G.CaptureStage.DEFAULT_CONFIG.gauge;

  // Verify speed curve: normal at u=0 -> faster at peak (u=0.34) -> slows to 0 at u=1
  const s0 = G.CaptureStage.gaugeSpeedStats(0);
  const sPeak = G.CaptureStage.gaugeSpeedStats(0.34);
  const sLate = G.CaptureStage.gaugeSpeedStats(0.85);
  const sEnd = G.CaptureStage.gaugeSpeedStats(1);
  assert.ok(s0.speed > 0 && sPeak.speed > s0.speed * 2, 'Gauge accelerates from normal to fast');
  assert.ok(sLate.speed < s0.speed && sEnd.speed === 0, 'Gauge decelerates smoothly to zero at stop');

  for (let i = 1; i <= 200; i++) {
    const seed = i * 977;
    const winA = G.CaptureStage.planTrajectory(true, seed);
    const winB = G.CaptureStage.planTrajectory(true, seed);
    const lose = G.CaptureStage.planTrajectory(false, seed);

    // Deterministic replay for identical seed
    assert.equal(winA.finalPos, winB.finalPos);
    assert.equal(winA.arcSide, winB.arcSide);
    assert.equal(winA.laps, lose.laps);
    assert.equal(winA.arcSide, lose.arcSide);

    // Strict zone enforcement & exact endpoint
    assert.equal(winA.sampleAt(1), winA.finalPos);
    assert.equal(lose.sampleAt(1), lose.finalPos);
    assert.ok(winA.finalPos > zoneStart && winA.finalPos < zoneEnd, `win finalPos ${winA.finalPos} must be inside (${zoneStart}, ${zoneEnd})`);
    assert.ok(lose.finalPos < zoneStart || lose.finalPos > zoneEnd, `lose finalPos ${lose.finalPos} must be outside [${zoneStart}, ${zoneEnd}]`);

    // Unidirectional 0->1 wrapping check across 50 steps (only wraps downward when crossing 1->0)
    let wraps = 0;
    let prev = winA.sampleAt(0);
    for (let step = 1; step <= 50; step++) {
      const cur = winA.sampleAt(step / 50);
      if (cur < prev - 1e-6) wraps++;
      prev = cur;
    }
    assert.equal(wraps, winA.laps, 'Pointer wraps 0->100 exact lap count');
  }
});

test('Homestead lock persistence, 10x batch exclusions (locked & shiny), and 10% base / 20-fail pity', () => {
  const { G } = setup();
  const save = G.DB.save;
  save.homestead = [];
  save.pokeballFails = 0;

  // Base rate 10%, pity starts after 20 fails (+2% per fail from fail 20 onward)
  assert.ok(Math.abs(G.Homestead.pokeballChance(save) - 0.10) < 1e-9);
  assert.equal(G.Homestead.pityInfo(save).untilBoost, 20);
  save.pokeballFails = 19;
  assert.ok(Math.abs(G.Homestead.pokeballChance(save) - 0.10) < 1e-9);
  assert.equal(G.Homestead.pityInfo(save).untilBoost, 1);
  save.pokeballFails = 20;
  assert.ok(Math.abs(G.Homestead.pokeballChance(save) - 0.12) < 1e-9);
  assert.equal(G.Homestead.pityInfo(save).untilBoost, 0);
  save.pokeballFails = 25;
  assert.ok(Math.abs(G.Homestead.pokeballChance(save) - 0.22) < 1e-9);

  // Add mix of normal, shiny, and locked entries
  const now = Date.now();
  const eNormal1 = G.Homestead.add({ id: 'n1', dex: 1, shiny: false, cat: 'normal' }, save, now);
  const eShiny = G.Homestead.add({ id: 'sh1', dex: 25, shiny: true, cat: 'elite' }, save, now + 1);
  const eLocked = G.Homestead.add({ id: 'lk1', dex: 150, shiny: false, cat: 'boss' }, save, now + 2);
  const eNormal2 = G.Homestead.add({ id: 'n2', dex: 4, shiny: false, cat: 'normal' }, save, now + 3);
  assert.equal(eLocked.locked, false);

  assert.equal(G.Homestead.toggleLock(eLocked.id, save), true);
  assert.equal(G.Homestead.list(save, now + 10).find(x => x.id === eLocked.id).locked, true);

  // 10x batch candidates exclude both locked and shiny
  const cands = G.Homestead.batchCandidates(save, 10, now + 10);
  assert.deepEqual([...cands.map(x => x.id)], [eNormal1.id, eNormal2.id]);
  assert.ok(!cands.some(x => x.locked || x.shiny));

  // Unlocking puts it back into batch candidates
  assert.equal(G.Homestead.setLocked(eLocked.id, false, save), false);
  const candsAfterUnlock = G.Homestead.batchCandidates(save, 10, now + 10);
  assert.deepEqual([...candsAfterUnlock.map(x => x.id)], [eNormal1.id, eLocked.id, eNormal2.id]);

  // Re-lock and verify server domain sanitization preserves locked flag
  G.Homestead.setLocked(eLocked.id, true, save);
  const old = domain.fresh('LockTester');
  const cleaned = domain.sanitize({ ...old, homestead: save.homestead }, old, 'LockTester');
  const cleanedLocked = cleaned.homestead.find(x => x.id === eLocked.id);
  const cleanedNormal = cleaned.homestead.find(x => x.id === eNormal1.id);
  assert.equal(cleanedLocked.locked, true);
  assert.equal(cleanedNormal.locked, false);
});

test('Homestead enforces 100-entry capacity cap across client and server while protecting locked entries', () => {
  const { G } = setup();
  const save = G.DB.save;
  save.homestead = [];
  assert.equal(G.Homestead.MAX_ENTRIES, 100);

  const baseNow = Date.now();
  // Lock the very first Pokémon, then add 104 unlocked Pokémon -> cap stays 100 and locked entry survives
  const firstLocked = G.Homestead.add({ id: 'keep-locked', dex: 150, shiny: true, locked: true, cat: 'boss' }, save, baseNow);
  assert.ok(firstLocked && firstLocked.locked);
  for (let i = 1; i <= 104; i++) {
    G.Homestead.add({ id: 'u-' + i, dex: 25, shiny: false, cat: 'normal' }, save, baseNow + i);
  }
  assert.equal(G.Homestead.list(save, baseNow + 200).length, 100);
  assert.ok(save.homestead.some(e => e.id === 'keep-locked'), 'Locked Pokémon survives FIFO eviction at 100 cap');
  assert.ok(!save.homestead.some(e => e.id === 'u-1'), 'Oldest unlocked Pokémon evicted on overflow');
  assert.ok(save.homestead.some(e => e.id === 'u-104'), 'Newest Pokémon retained');

  // If all 100 slots are locked, adding another returns null without overwriting locked entries
  save.homestead = [];
  for (let i = 1; i <= 100; i++) {
    G.Homestead.add({ id: 'lk-' + i, dex: 133, locked: true, cat: 'normal' }, save, baseNow + i);
  }
  assert.equal(save.homestead.length, 100);
  const blockedAdd = G.Homestead.add({ id: 'overflow-101', dex: 4, locked: false, cat: 'normal' }, save, baseNow + 200);
  assert.equal(blockedAdd, null);
  assert.equal(save.homestead.length, 100);
  assert.ok(!save.homestead.some(e => e.id === 'overflow-101'));

  // Server domain sanitization also enforces 100-entry cap cleanly
  const old = domain.fresh('CapTester');
  const rawMany = Array.from({ length: 120 }, (_, i) => ({
    id: 'srv-' + i,
    dex: 25,
    shiny: false,
    locked: i === 0,
    cat: 'normal',
    placedAt: baseNow + i,
    expiresAt: baseNow + i + G.Homestead.TTL_MS
  }));
  const cleaned = domain.sanitize({ ...old, homestead: rawMany }, old, 'CapTester');
  assert.equal(cleaned.homestead.length, 100);
  assert.ok(cleaned.homestead.some(e => e.id === 'srv-0' && e.locked === true));
});
