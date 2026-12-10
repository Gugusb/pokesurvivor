const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { context } = require('./battle_fixture.cjs');

const isBondActive = (g, id) => g.SpecialBonds.active().some(b => b.id === id);

function setup() {
  const s = context('zh', false);
  const g = s.G;
  g.TrainerTalentsConfig = JSON.parse(fs.readFileSync('config/trainer_talents.json', 'utf8'));
  for (const f of [
    'js/data/egg-groups.js',
    'js/data/expedition-quality.js',
    'js/systems/expedition-quality.js',
    'js/entities/projectile.js',
    'js/systems/expedition-rules.js',
    'js/systems/squad.js',
    'js/systems/squad-bonds.js',
    'js/data/special-bonds.js',
    'js/systems/special-bonds.js',
    'js/data/trait-rework.js',
    'js/data/squad-traits.js',
    'js/systems/squad-traits.js',
    'js/systems/actor-status.js',
    'js/systems/combat.js'
  ]) s.load(f);
  g.Sprites.preload = () => {};
  const r = { ...g.Economy.create(), captain: null, pool: g.DEX, phase: 'route', day: 1, gold: 20 };
  const cap = s.player(4);
  r.captain = cap;
  g.Game.player = cap;
  g.Expedition = { run: r, active: true };
  g.Squad.begin(cap);
  return { ...s, g, r, cap };
}

test('all 72 special bonds belong to valid same-generation shop families with 2-4 members and concise zh descriptions', () => {
  const { g } = setup();
  const list = g.SPECIAL_BONDS;
  assert.equal(list.length, 72);
  const shopRoots = new Set(g.ExpeditionRules.shopFamilies(g.DEX).map(m => g.MonProgression.rootFor(m.dex)));
  const counts = {};
  const ids = new Set();
  for (const b of list) {
    assert.ok(!ids.has(b.id), `duplicate bond id ${b.id}`);
    ids.add(b.id);
    counts[b.gen] = (counts[b.gen] || 0) + 1;
    assert.ok(b.families.length >= 2 && b.families.length <= 4, `${b.id} family count`);
    for (const root of b.families) {
      assert.ok(shopRoots.has(root), `${b.id} root ${root} missing in shopFamilies`);
      assert.equal(g.DEX_BY[root].gen, b.gen, `${b.id} root ${root} wrong gen`);
    }
    assert.ok(b.name.zh && b.name.en && b.desc.zh && b.desc.en);
    assert.ok(b.desc.zh.length <= 75, `${b.id} zh desc too long: ${b.desc.zh}`);
  }
  for (let gen = 1; gen <= 9; gen++) assert.equal(counts[gen], 8, `gen ${gen} count`);
});

test('special bonds only activate when every family member is deployed and stay cleanly in solidified buckets', () => {
  const { g, r, cap } = setup();
  r.trainerLevel = 4; // allow 3 squad slots so 1 & 7 stay deployed cleanly
  g.Squad.syncTrainer();
  // Gen 1 关都御三家: 1(妙蛙) + 4(小火龙) + 7(杰尼龟) -> +55% 技能伤害
  assert.ok(g.Squad.recruit(1));
  assert.equal(isBondActive(g, 'sb_g1_starters'), false);
  const atkBefore = cap.atk;
  const spaBefore = cap.spa;
  const squirtle = g.Squad.recruit(7);
  assert.ok(squirtle);
  assert.equal(isBondActive(g, 'sb_g1_starters'), true);
  const boosted = g.SpecialBonds.move(cap, { id: 'ember', kind: 'projectile', type: 'fire', dmg: 100 });
  assert.equal(boosted.dmg, 155);
  assert.equal(cap.atk, atkBefore);
  assert.equal(cap.spa, spaBefore);

  // Moving squirtle to reserve (bench) deactivates the bond
  assert.ok(g.Squad.bench(squirtle));
  assert.equal(isBondActive(g, 'sb_g1_starters'), false);
  const unboosted = g.SpecialBonds.move(cap, { id: 'ember', kind: 'projectile', type: 'fire', dmg: 100 });
  assert.equal(unboosted.dmg, 100);
});

test('specific family targets (Zangoose poison immunity + bonus vs poisoned, Rocket economy & Ekans move dmg) work accurately', () => {
  const { g, r } = setup();
  r.trainerLevel = 5;
  g.Squad.syncTrainer();

  // Hoenn feud: 猫鼬斩 (335) + 饭匙蛇 (336)
  const capZangoose = new g.Player(g.DEX_BY[335]);
  r.captain = capZangoose;
  g.Game.player = capZangoose;
  g.Squad.begin(capZangoose);
  g.Squad.syncTrainer();
  // Apply poison BEFORE bond completes, then recruit Seviper -> immune & 0 poison tick dmg
  assert.equal(g.ActorStatus.apply(capZangoose, 'poison', 5, 2), true);
  const seviper = g.Squad.recruit(336);
  assert.ok(seviper);
  assert.equal(isBondActive(g, 'sb_g3_feud'), true);
  assert.equal(g.SpecialBonds.poisonImmune(capZangoose), true);
  assert.equal(g.ActorStatus.apply(capZangoose, 'poison', 5, 2), false);
  const hpBefore = capZangoose.hp;
  g.ActorStatus.tick(capZangoose, 1);
  assert.equal(capZangoose.hp, hpBefore);

  const target = { poison: 2, dead: false };
  assert.ok(g.SpecialBonds.outgoingBonus(capZangoose, target) >= 0.7);
  assert.equal(g.SpecialBonds.cooldownSpeedBonus(seviper), 0.55);

  // Rocket trio (23, 52, 109) -> Meowth +1G (normal) / +2G (elite/boss), Ekans +75% move dmg
  const ekans = g.Squad.recruit(23);
  const meowth = g.Squad.recruit(52);
  const koffing = g.Squad.recruit(109);
  assert.ok(ekans && meowth && koffing);
  assert.equal(isBondActive(g, 'sb_g1_rocket'), true);
  assert.equal(g.SpecialBonds.battleWinGold('NORMAL_BATTLE'), 1);
  assert.equal(g.SpecialBonds.battleWinGold('ELITE_BATTLE'), 2);
  assert.equal(g.SpecialBonds.move(ekans, { id: 'acid', kind: 'projectile', type: 'poison', dmg: 100 }).dmg, 175);
  assert.equal(g.SpecialBonds.traitBondMaxTypeMul(koffing), 1.8);

  const startGold = r.gold;
  const rep = g.Economy.settleDay(r, { eventType: 'NORMAL_BATTLE', victory: true, cleared: true, remainingHpRatio: 1, lockedGoldAtBattleStart: startGold });
  assert.equal(rep.specialBondGold, 1);
  assert.equal(r.gold, startGold + rep.totalGoldGained);
});
