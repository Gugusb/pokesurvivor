const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');
const { G: SD_G, fresh, sanitize } = require('../server/domain.cjs');

test('Two-part titles compose prefix + suffix cleanly, support research tokens, and block forged parts', () => {
  const { G } = context('zh', false);
  G.LoadExtras?.();
  const s = context('zh', false);
  s.load('js/data/achievements.js');
  s.load('js/systems/league-rank.js');
  s.load('js/systems/namecard.js');
  s.load('js/systems/research.js');

  const save = fresh('TitleUser');
  save.owned[25] = { at: 1, iv: Array(8).fill(30) };
  save.owned[4] = { at: 1, iv: Array(8).fill(31) };
  save.partner = 25;
  save.titles.push('research:25:z1000', 'research:4:iv30', 'research:25:innate100k');

  save.profile.titlePrefix = 'pre:friendly';
  save.profile.titleSuffix = 'research:25:z1000';
  s.G.Namecard.normalize(save);
  assert.equal(save.profile.title, 'pair:pre:friendly|research:25:z1000');
  assert.equal(s.G.Namecard.resolveTitleLabel(save.profile.title), '友善的皮卡丘训练家');

  // Switch to research prefix + research suffix
  save.profile.titlePrefix = 'research:4:iv30';
  save.profile.titleSuffix = 'research:25:innate100k';
  s.G.Namecard.normalize(save);
  assert.equal(s.G.Namecard.resolveTitleLabel(save.profile.title), '小火龙最爱的皮卡丘之友');

  // Server sanitize rejects locked R7 suffix while keeping unlocked prefix
  const out = sanitize({
    ...save,
    profile: { ...save.profile, titlePrefix: 'pre:friendly', titleSuffix: 'rank:r7', title: 'pair:pre:friendly|rank:r7' }
  }, save, 'TitleUser');
  assert.equal(out.profile.titlePrefix, 'pre:friendly');
  assert.equal(out.profile.titleSuffix, '');
  assert.equal(out.profile.title, 'pre:friendly');
});

test('11 Research tasks track difficulties, 3-star promotions, rifts, Z casts, IV>=30, and innate casts', () => {
  const s = context('zh', false), G = s.G;
  s.load('js/systems/expedition-rules.js');
  s.load('js/systems/economy.js');
  s.load('js/systems/league-rank.js');
  s.load('js/systems/namecard.js');
  s.load('js/systems/research.js');

  const save = G.DB.save;
  G.DB.grantFamily(25, 'capture', save); // Pikachu family (root 172)
  save.owned[25].iv = [30, 31, 30, 30, 31, 30, 30, 31];

  // Clear difficulties 1,3,5,6,7,8 as captain
  for (const star of [1, 3, 5, 6, 7, 8]) {
    G.Research.recordBattle({ captain: { dex: 25, level: 10 }, kills: 10, kind: 'boss', day: 60, arceus: true, stars: star }, true, save);
  }
  for (let i = 0; i < 10; i++) G.Research.recordSquadStar3(25, save);
  for (let i = 0; i < 10; i++) G.Research.recordBattle({ captain: { dex: 25, level: 10 }, kills: 5, kind: 'rift' }, true, save);
  G.Research.recordZCast(25, 1000, save);
  G.Research.recordInnateCast(25, 100000, save);

  const tasks = G.Research.tasksFor(25, save);
  assert.equal(tasks.length, 11);
  assert.equal(tasks.every(t => t.done), true);

  for (const t of tasks) {
    assert.equal(G.Research.claim(25, t.id, save), true, t.id);
  }
  assert.equal(save.leagueCoins, 11 * 200);
  assert.ok(save.avatars.includes(172));
  assert.ok(save.titles.includes('research:172:z1000'));
  assert.ok(save.titles.includes('research:172:iv30'));
  assert.ok(save.titles.includes('research:172:innate100k'));
});

test('Homestead houses fainted mons for 24h, enforces 1 attempt per mon + 50-fail pity, and Master Ball is 100% w/o altering pity', () => {
  const s = context('zh', false), G = s.G;
  s.load('js/systems/capture.js');
  s.load('js/systems/homestead.js');

  const save = G.DB.save;
  save.pokeballs = { pokeball: 100, masterball: 1 };
  save.pokeballFails = 0;

  // Dwell 5s in battle -> moves to Homestead instead of opening battle capture
  G.Capture.reset();
  s.Math.random = () => 0;
  const pl = s.player(1);
  assert.equal(G.Capture.trySpawn({ dex: 25, name: 'Pikachu', x: 0, y: 0 }), true);
  G.Capture.update(5.1, pl);
  assert.equal(G.Homestead.list(save).length, 1);

  // Expiry after 24h removes mon
  const now = save.homestead[0].placedAt;
  assert.equal(G.Homestead.list(save, now + 24 * 3600 * 1000).length, 0);

  // Poké Ball base rate 10%, fail immediately removes mon & increments pity
  const e1 = G.Homestead.add({ dex: 133, shiny: false, cat: 'normal' }, save, now);
  s.Math.random = () => 0.99; // force fail
  const rFail = G.Homestead.attempt(e1.id, 'pokeball', save, now + 1000);
  assert.equal(rFail.caught, false);
  assert.equal(rFail.rate, 0.10);
  assert.equal(save.pokeballFails, 1);
  assert.equal(G.Homestead.list(save, now + 1000).length, 0);

  // At 20 fails, chance jumps +2% per extra fail (19 -> 10%, 20 -> 12%, 21 -> 14%)
  save.pokeballFails = 19;
  assert.ok(Math.abs(G.Homestead.pokeballChance(save) - 0.10) < 1e-9);
  save.pokeballFails = 20;
  assert.ok(Math.abs(G.Homestead.pokeballChance(save) - 0.12) < 1e-9);
  save.pokeballFails = 21;
  assert.ok(Math.abs(G.Homestead.pokeballChance(save) - 0.14) < 1e-9);

  // Master Ball 100% catches without altering pokeballFails (stays 21)
  const e2 = G.Homestead.add({ dex: 150, shiny: true, cat: 'boss' }, save, now);
  const rMaster = G.Homestead.attempt(e2.id, 'masterball', save, now + 2000);
  assert.equal(rMaster.caught, true);
  assert.equal(rMaster.rate, 1);
  assert.equal(save.pokeballFails, 21);
  assert.ok(save.owned[150] && save.shiny[150]);

  // Successful Poké Ball catch resets pokeballFails to 0
  const e3 = G.Homestead.add({ dex: 37, shiny: false, cat: 'normal' }, save, now);
  s.Math.random = () => 0.01;
  const rOk = G.Homestead.attempt(e3.id, 'pokeball', save, now + 3000);
  assert.equal(rOk.caught, true);
  assert.equal(save.pokeballFails, 0);
  assert.ok(save.owned[37]);

  // Domain sanitization converts legacy greatball*2 + ultraball*5 into pokeball
  const migrated = sanitize({ ...fresh('Mig'), pokeballs: { pokeball: 1, greatball: 2, ultraball: 1 } }, fresh('Mig'), 'Mig');
  assert.deepEqual(migrated.pokeballs, { pokeball: 10, masterball: 0 });
});

test('R5 and R8 first-time League Ranks each grant +1 Master Ball', () => {
  const s = fresh('MasterBallRank');
  s.leagueRank = { v: 1, results: {} };
  for (let i = 1; i <= 4; i++) s.leagueRank.results['run_mb_r_' + i] = { kind: 'stars', award: 3, hp: 90, at: i * 1000 }; // 12 pts -> R5
  SD_G.LeagueRank.syncRewards(s);
  assert.equal(SD_G.LeagueRank.view(s).tier, 5);
  assert.equal(s.pokeballs.masterball, 1);
  SD_G.LeagueRank.syncRewards(s); // idempotent
  assert.equal(s.pokeballs.masterball, 1);

  for (let i = 5; i <= 7; i++) s.leagueRank.results['run_mb_r_' + i] = { kind: 'stars', award: 3, hp: 90, at: i * 1000 }; // 21 pts -> R8
  SD_G.LeagueRank.syncRewards(s);
  assert.equal(SD_G.LeagueRank.view(s).tier, 8);
  assert.equal(s.pokeballs.masterball, 2);
});

test('Day 60, 120, 180 spawn Arceus and each Arceus defeat adds an uncapped squad slot', () => {
  const s = context('zh', false), G = s.G;
  G.EconomyConfig = JSON.parse(require('node:fs').readFileSync('config/economy_config.json', 'utf8'));
  s.load('js/systems/expedition-rules.js');
  s.load('js/systems/economy.js');
  s.load('js/systems/expedition-supplies.js');

  const run = G.Economy.create();
  run.pool = G.DEX.slice(0, 30);
  assert.equal(G.ExpeditionSupplies.bossDex(run, 60), 493);
  assert.equal(G.ExpeditionSupplies.bossDex(run, 120), 493);
  assert.equal(G.ExpeditionSupplies.bossDex(run, 180), 493);

  const baseCap = G.Economy.capacity(run);
  run.arceusSquadSlots += 3;
  assert.equal(G.Economy.capacity(run), baseCap + 3);
  run.arceusSquadSlots += 10;
  assert.equal(G.Economy.capacity(run), baseCap + 13);
});
