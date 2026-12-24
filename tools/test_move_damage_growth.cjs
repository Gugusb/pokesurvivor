const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

test('eight move kinds receive the configured base and level damage boosts', () => {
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
    close(move.dmg, original * base, id);
    G.Moves.levelUp(move);
    G.Moves.levelUp(move);
    close(move.dmg, original * base * (1 + early), id);
    G.Moves.levelUp(move);
    G.Moves.levelUp(move);
    close(move.dmg, original * base * (1 + early + late), id);
    close(G.Moves.instance(id, 5).dmg, move.dmg, id);
  }
  assert.match(G.Moves.nextUpText(G.Moves.instance('tackle')), /43\.2%/);
  assert.match(G.Moves.levelsFor('thunderbolt')[4].delta, /49\.6%/);
  assert.match(G.Moves.levelsFor('thunderbolt')[4].delta, /跳跃目标/);
  close(G.Moves.instance('ember', 1).dmg, 18, 'unaffected projectile');
  close(G.Moves.instance('ember', 5).dmg, 26.1, 'unaffected projectile growth');
});
