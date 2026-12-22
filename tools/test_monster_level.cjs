'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

function createHarness() {
  const econ = JSON.parse(fs.readFileSync(path.join(root, 'config/economy_config.json'), 'utf8'));
  const ctx = {
    console,
    Math,
    Date,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    JSON,
    performance: { now: () => 1000 },
    G: {
      EconomyConfig: econ,
      U: {
        clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
        rand: (a, b) => (a + b) / 2,
        pick: (arr) => arr[0],
        TYPE_NAME: { normal: 'Normal' }
      },
      DEX: [{ dex: 25, name: 'Pikachu', types: ['electric'], baseStats: { hp: 35, spe: 90 }, bst: 320, rarity: 1, gen: 1 }],
      DEX_BY: { 25: { dex: 25, name: 'Pikachu', types: ['electric'], baseStats: { hp: 35, spe: 90 }, bst: 320, rarity: 1, gen: 1 } },
      SPRITE_META: { 25: { w: 32, h: 32 } },
      Sprites: {
        Animator: class { constructor() {} play() {} },
        bodyRadius: () => 14,
        bodyHeight: () => 24,
        hovers: () => false,
        preload: () => {}
      },
      Game: { st: { time: 0 }, debugMark: () => {} },
      UI: { toast: () => {} },
      T: (s) => s,
      Types: { CHART: { normal: 1, electric: 1 } }
    }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const rel of ['js/systems/difficulty.js', 'js/systems/expedition-rules.js', 'js/entities/enemy.js']) {
    const code = fs.readFileSync(path.join(root, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return ctx.G;
}

test('Monster XP rules: non-battle +30, battle victory +60, defeat +0, idempotent per day, potential tiers & cycle multipliers', () => {
  const G = createHarness();
  const R = G.ExpeditionRules;
  const run = { ...R.initMonsterState(), day: 1, cycle: 1, stars: 1 };

  assert.equal(run.monsterLv, 1);
  assert.equal(run.monsterXp, 0);
  assert.equal(run.monsterPotentialMult, 1);

  // Day 1: non-battle (+30 * 1.0)
  let res = R.settleMonsterDayXp(run, { eventKind: 'shop', cleared: false, day: 1 });
  assert.equal(res.gainedXp, 30);
  assert.equal(run.monsterLv, 1);
  assert.equal(run.monsterXp, 30);
  // Idempotent on same day
  assert.equal(R.settleMonsterDayXp(run, { eventKind: 'shop', cleared: false, day: 1 }), null);
  assert.equal(run.monsterXp, 30);

  // Day 2: battle defeat (+0)
  run.day = 2;
  res = R.settleMonsterDayXp(run, { eventKind: 'battle', cleared: false, day: 2 });
  assert.equal(res.gainedXp, 0);
  assert.equal(res.failed, true);
  assert.equal(run.monsterLv, 1);
  assert.equal(run.monsterXp, 30);

  // Day 3: battle victory (+60 * 1.0 = 60 -> total 90)
  run.day = 3;
  res = R.settleMonsterDayXp(run, { eventKind: 'battle', cleared: true, day: 3 });
  assert.equal(res.gainedXp, 60);
  assert.equal(run.monsterLv, 1);
  assert.equal(run.monsterXp, 90);

  // Pick potentials: silver (+0), great (+0.03), ultra (+0.06), master (+0.10) => 1.19
  R.onPotentialPicked(run, 'silver');
  R.onPotentialPicked(run, 'great');
  R.onPotentialPicked(run, 'ultra');
  R.onPotentialPicked(run, 'master');
  assert.ok(Math.abs(run.monsterPotentialMult - 1.19) < 1e-6);

  // Day 4: non-battle (+30 * 1.19 = 35.7 -> 125.7 -> Lv2, xp 25.7)
  run.day = 4;
  res = R.settleMonsterDayXp(run, { eventKind: 'rest', cleared: false, day: 4 });
  assert.equal(run.monsterLv, 2);
  assert.ok(Math.abs(run.monsterXp - 25.7) < 1e-4);

  // Enter cycle 2: cycleEndXp for 1★ = 320 * (4.5 * 1.19) = 1713.6
  run.cycle = 2;
  res = R.settleMonsterCycleEndXp(run, 1);
  assert.ok(Math.abs(res.gainedXp - 320 * 4.5 * 1.19) < 1e-3);
  assert.equal(run.monsterLv, 19); // floor((25.7 + 1713.6)/100) = 17 levels gained -> 2 + 17 = 19
  // Idempotent on same cycle
  assert.equal(R.settleMonsterCycleEndXp(run, 1), null);
});

test('1★-8★ difficulty scaling: linear per-level growth, higher cycleEndXp, +2%~+30% DR, 8★ +1 res/lv, no DR/res scaling on 1★-7★', () => {
  const G = createHarness();
  const R = G.ExpeditionRules;
  const expectedDr = [0, 0.02, 0.06, 0.10, 0.15, 0.20, 0.25, 0.30];

  let prevCycleXp = 0;
  let prevHp60 = 0;
  let prevDmg60 = 0;
  for (let s = 1; s <= 8; s++) {
    const prof = R.monsterDifficultyProfile(s);
    assert.ok(Math.abs(prof.damageReduction - expectedDr[s - 1]) < 1e-9, `star ${s} DR`);
    assert.ok(prof.baseCycleEndXp > prevCycleXp, `star ${s} cycleEndXp strictly increases`);
    prevCycleXp = prof.baseCycleEndXp;

    const w1 = R.wave(1, 'battle', s, 1);
    const w10 = R.wave(10, 'battle', s, 10);
    const w19 = R.wave(19, 'battle', s, 19);
    // Strict linearity with monsterLv (before countComp at day 36)
    assert.ok(Math.abs((w10.hp - w1.hp) - (w19.hp - w10.hp)) < 1e-6, `star ${s} linear HP`);
    assert.ok(Math.abs((w10.dmg - w1.dmg) - (w19.dmg - w10.dmg)) < 1e-6, `star ${s} linear DMG`);
    // Monster level does NOT change DR, and only 8★ grants resistance
    assert.equal(w1.dr, w19.dr);
    if (s < 8) {
      assert.equal(w1.res, 0);
      assert.equal(w19.res, 0);
    } else {
      assert.equal(w1.res, 1);
      assert.equal(w10.res, 10);
      assert.equal(w19.res, 19);
    }

    const w60 = R.wave(60, 'battle', s);
    assert.ok(w60.hp > prevHp60, `star ${s} D60 HP > prev`);
    assert.ok(w60.dmg > prevDmg60, `star ${s} D60 DMG > prev`);
    prevHp60 = w60.hp;
    prevDmg60 = w60.dmg;
  }
});

test('Enemy applies 2★-8★ multiplicative DR and 8★ per-level resistance, and 8★ onHurt no longer slows/dispels', () => {
  const G = createHarness();
  const R = G.ExpeditionRules;
  const def = { dex: 25, name: 'Pikachu', hp: 100, spd: 50, dmg: 10, xp: 10, behavior: 'chase' };

  // 1★: base DR 10%, res 0
  G.Difficulty.restore(1);
  const w1 = R.wave(10, 'battle', 1, 50);
  const e1 = new G.Enemy(def, 0, 0, { hp: w1.hp, spd: w1.speed, dmg: w1.dmg, dr: w1.dr, res: w1.res }, false);
  assert.ok(Math.abs(e1.damageReductionRate() - 0.10) < 1e-6);
  assert.equal(e1.resistanceValue(), 0);

  // 2★: base 10% * diff +2% => 1 - 0.90*0.98 = 11.8%, res 0
  G.Difficulty.restore(2);
  const w2 = R.wave(10, 'battle', 2, 50);
  const e2 = new G.Enemy(def, 0, 0, { hp: w2.hp, spd: w2.speed, dmg: w2.dmg, dr: w2.dr, res: w2.res }, false);
  assert.ok(Math.abs(e2.damageReductionRate() - (1 - 0.90 * 0.98)) < 1e-6);
  assert.equal(e2.resistanceValue(), 0);

  // 8★ Lv 120: base 10% * diff +30% => 1 - 0.90*0.70 = 37%, res = 120
  G.Difficulty.restore(8);
  const w8 = R.wave(40, 'battle', 8, 120);
  const e8 = new G.Enemy(def, 0, 0, { hp: w8.hp, spd: w8.speed, dmg: w8.dmg, dr: w8.dr, res: w8.res }, false);
  assert.ok(Math.abs(e8.damageReductionRate() - (1 - 0.90 * 0.70)) < 1e-6);
  assert.equal(e8.resistanceValue(), 120);

  // 8★ onHurt no longer slows or clears buffs
  const fakePlayer = { dead: false, slowT: 0, buffs: { atk: { n: 2, t: 10 } } };
  assert.equal(G.Difficulty.onHurt(fakePlayer), false);
  assert.equal(fakePlayer.slowT, 0);
  assert.equal(fakePlayer.buffs.atk.n, 2);
  assert.ok(G.Difficulty.traits(8).includes('Los Pokémon obtienen resistencia que aumenta gradualmente.'));
  assert.ok(!G.Difficulty.traits(8).includes('Recibir daño puede ralentizarte y eliminar tus beneficios.'));
});

test('Old checkpoint migration seamlessly derives monsterLv and reconstructs potential multiplier', () => {
  const G = createHarness();
  const R = G.ExpeditionRules;
  const legacyRun = {
    day: 40,
    cycle: 2,
    stars: 4,
    trainerTalents: [{ id: 'a', tier: 'ultra' }, { id: 'b', tier: 'master' }]
  };
  R.ensureMonsterState(legacyRun, 4);
  assert.ok(legacyRun.monsterLv > 60, `derived lv ${legacyRun.monsterLv} > 60`);
  assert.ok(Math.abs(legacyRun.monsterPotentialMult - 1.16) < 1e-6);
  assert.equal(legacyRun.monsterXpSettledDay, 40);
  assert.equal(legacyRun.monsterCycleXpSettled, 2);
});
