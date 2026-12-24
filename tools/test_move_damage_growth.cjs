const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

test('eight move kinds round base power and damage upgrades upward', () => {
  const { G } = context('zh');
  const examples = [
    ['tackle',       16, 1.05, .40 * 1.08, .50 * 1.12],
    ['quick-attack', 20, 1.07, .40 * 1.12, .60 * 1.18],
    ['hydro-pump',   29, 1.18, .45 * 1.25, .50 * 1.40],
    ['thunderbolt',  21, 1.08, .45 * 1.16, .40 * 1.24],
    ['toxic',         6, 1.08, .40 * 1.13, .50 * 1.20],
    ['heat-wave',   5.4, 1.35, .35 * 1.55, .40 * 1.85],
    ['giga-drain', 14.7, 1.25, .40 * 1.45, .45 * 1.75],
    ['string-shot',  14, 1.08, .50 * 1.15, 0],
  ];
  const close = (actual, expected, id) => assert.ok(Math.abs(actual - expected) < 1e-9, id);
  for (const [id, original, base, early, late] of examples) {
    const move = G.Moves.instance(id);
    const power = Math.ceil(original * base - 1e-9);
    const earlyBonus = Math.ceil(early * 100 - 1e-9) / 100;
    const lateBonus = Math.ceil(late * 100 - 1e-9) / 100;
    close(move.dmg, power, id);
    G.Moves.levelUp(move);
    G.Moves.levelUp(move);
    close(move.dmg, Math.ceil(power * (1 + earlyBonus) - 1e-9), id);
    G.Moves.levelUp(move);
    G.Moves.levelUp(move);
    close(move.dmg, Math.ceil(power * (1 + earlyBonus + lateBonus) - 1e-9), id);
    close(G.Moves.instance(id, 5).dmg, move.dmg, id);
  }
  assert.match(G.Moves.nextUpText(G.Moves.instance('tackle')), /44%/);
  assert.match(G.Moves.levelsFor('thunderbolt')[4].delta, /50%/);
  assert.match(G.Moves.levelsFor('thunderbolt')[4].delta, /跳跃目标/);
  close(G.Moves.instance('ember', 1).dmg, 18, 'unaffected projectile');
  close(G.Moves.instance('ember', 5).dmg, 26.1, 'unaffected projectile growth');
});

test('integer power preserves additive upgrades with overclock and leader bonuses', () => {
  const s = context('zh'), {G} = s;
  s.load('js/systems/combat.js');
  G.Specialization = { move: (p,m) => m };
  G.LeaderAbilities = { move: (p,m) => ({ ...m, dmg: m.dmg * 1.2 }) };
  const p = s.player(25);
  const m = G.Moves.instance('hydro-pump',3);
  m.overclock = 1;
  const rate = G.EconomyConfig.endless.overclockDamagePerPurchase;
  const raw = m.baseDmgBase * (1 + m.baseDmgBonus + rate);
  const expected = Math.ceil(m.baseDmgBase * (1 + m.baseDmgBonus + rate + .2) - 1e-9);
  assert.ok(raw > m.dmg);
  const view = G.Combat.resolveMove(p,m);
  assert.equal(view.dmg,expected);
  assert.equal(G.Combat.resolveMove(p,m).dmg,expected);
  assert.equal(m.dmg,G.Moves.instance(m.id,3).dmg);
});
