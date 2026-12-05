const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { context } = require('./battle_fixture.cjs');

const ROOT = path.join(__dirname, '..');
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const noop = () => {};

function setupArea() {
  const s = context('zh', false);
  const { G } = s;
  G.EconomyConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/economy_config.json'), 'utf8'));
  G.VFX = { forMove: () => ({ pal: [] }), forType: () => ({}) };
  G.FX = { ring: noop, burst: noop, sp: noop, spark: noop, dmgText: noop, drawMeteorShadow: noop, drawMeteor: noop };
  G.Sprites.preload = noop;
  G.Sprites.drawShadow = noop;
  G.Sprites.Animator.prototype._start = noop;
  G.Camera.sees = () => true;
  Object.assign(G.World, { propsInCircle: () => [], projectileBlock: () => null, damageProp: noop, isFree: () => true });
  for (const f of [
    'js/core/settings.js',
    'js/data/egg-groups.js',
    'js/data/expedition-quality.js',
    'js/data/type-bonds.js',
    'js/systems/economy.js',
    'js/systems/expedition-rules.js',
    'js/systems/expedition-quality.js',
    'js/systems/specialization.js',
    'js/systems/move-control.js',
    'js/entities/projectile.js',
    'js/systems/move-pp.js',
    'js/systems/player-stats.js',
    'js/systems/squad-bonds.js',
    'js/systems/type-bonds.js',
    'js/systems/squad.js',
    'js/systems/combat.js'
  ]) s.load(f);
  G.Game.state = 'playing';
  G.Game.st = { time: 10 };
  const cap = s.player(6);
  G.Squad.begin(cap);
  return { s, G, cap };
}

test('area strike (meteor & trail) level-ups and super evolution stack radius additively instead of compounding', () => {
  const { G } = setupArea();

  // Public trail: flame-wheel (Lv.4 +30%, Lv.5 +30% -> +60% additive = 1.6x; Evo +25% -> +85% additive = 1.85x)
  const fwDef = G.Moves.BY_ID['flame-wheel'];
  const fw5 = G.Moves.instance('flame-wheel', 5);
  close(fw5.areaRadiusBase, fwDef.radius);
  close(fw5.areaRadiusBonus, 0.6);
  close(fw5.radius, fwDef.radius * 1.6);
  assert.equal(G.Moves.evolve(fw5), true);
  close(fw5.areaRadiusBonus, 0.85);
  close(fw5.radius, fwDef.radius * 1.85);

  // Public meteor: magma-storm (Lv.4 +30% -> 1.3x; Evo +20% -> +50% additive = 1.5x)
  const msDef = G.Moves.BY_ID['magma-storm'];
  const ms5 = G.Moves.instance('magma-storm', 5);
  close(ms5.areaRadiusBonus, 0.3);
  close(ms5.radius, msDef.radius * 1.3);
  assert.equal(G.Moves.evolve(ms5), true);
  close(ms5.areaRadiusBonus, 0.5);
  close(ms5.radius, msDef.radius * 1.5);

  // Innate trail with primary pref = 'radius': innate_gen1_77 (Ponyta: prefs ['radius','damage','duration'])
  const ponyDef = G.Moves.BY_ID['innate_gen1_77'];
  assert.equal(ponyDef.kind, 'trail');
  assert.equal(ponyDef.prefs[0], 'radius');
  const pony5 = G.Moves.instance('innate_gen1_77', 5);
  close(pony5.areaRadiusBonus, 1.2); // 4 * +30% = +120% (2.2x, NOT 1.3^4 = 2.8561x)
  close(pony5.radius, ponyDef.radius * 2.2);
  assert.equal(G.Moves.evolve(pony5), true);
  close(pony5.areaRadiusBonus, 1.8); // +2 * 30% = +180% (2.8x, NOT 1.3^6 = 4.8268x)
  close(pony5.radius, ponyDef.radius * 2.8);
});

test('all non-8-area-bond radius sources for meteor/trail stack additively in one bucket, while 8-area-bond multiplies separately by 2x', () => {
  const { G, cap } = setupArea();

  // Base innate meteor/trail Lv.5 (+120% additive from upgrades)
  const pony = new G.Squad.Member(77, 3, 'innate_gen1_77');
  const m = pony.moves[0];
  const baseR = m.def.radius;
  assert.equal(m.lvl, 5);
  close(m.radius, baseR * 2.2);

  // Specialization t4 (+50% size) -> additive +0.50
  m.specializations = ['t4'];
  // Mock Dragon Type Bond (+40%) + Trainer Talent (+100%) + Leader Ability (+30%)
  G.TypeBonds = { ...G.TypeBonds, move: (p, mv) => ({ ...mv, radius: mv.radius * 1.4, typeSizeApplied: true }) };
  G.TrainerTalents = { rate: () => 1, noPP: () => false, move: (p, mv) => ({ ...mv, radius: mv.radius * 2.0, talentSizeApplied: true }) };
  G.LeaderAbilities = { active: () => false, factor: () => 1, agility: () => 1, rate: () => 1, move: (p, mv) => ({ ...mv, radius: mv.radius * 1.3, leaderApplied: true }) };

  // Expected single additive pool: 1 + 1.20 (Lv5) + 0.50 (spec) + 0.40 (dragon) + 1.00 (talent) + 0.30 (leader) = 4.40x
  const resolved = G.Combat.resolveMove(pony, m);
  close(resolved.areaRadiusBonus, 3.4);
  close(resolved.radius, baseR * 4.4);
  // PlayerStats.move matches Combat.resolveMove identically
  const uiView = G.PlayerStats.move(pony, m).view;
  close(uiView.radius, baseR * 4.4);

  // Non-area skill (aura) merges G5 talent (+1.0) + G6 leader (+0.3) additively, while G4 Dragon (x1.4) multiplies separately
  const aura = G.Moves.instance('giga-drain', 1);
  const auraBase = aura.radius;
  const auraRes = G.Combat.resolveMove(cap, aura);
  // (1 + 1.0 + 0.3) * 1.4 = 2.3 * 1.4 = 3.22x
  close(auraRes.radius, auraBase * 2.3 * 1.4);
});

test('8-area-bond maxRadiusMultiplier is 2x and meteor base windup is extended +50% (0.5s -> 0.75s; 1.5s with 8-area-bond)', () => {
  const { s, G, cap } = setupArea();
  assert.equal(G.EconomyConfig.classBonds.area.maxRadiusMultiplier, 2);
  close(G.Combat.METEOR_BASE_FALL, 0.75);

  // Ordinary meteor without 8-area-bond: lands at 0.75s (not 0.5s)
  const foe = s.enemy();
  foe.x = 40; foe.y = 0; foe.maxHp = foe.hp = 1e6;
  const m = G.Moves.instance('magma-storm', 1);
  m.count = 1;
  cap.moves = [m]; cap.slots = [[m]]; cap.target = foe;
  G.Combat.leaderCast(cap, m);
  assert.equal(G.Combat.fieldCount, 1);

  const hpBefore = foe.hp;
  G.Combat.updateFields(0.5); // old 0.5s windup -> must NOT have landed yet!
  assert.equal(foe.hp, hpBefore, 'meteor should not land at 0.5s anymore');
  assert.equal(G.Combat.fieldCount, 1);

  G.Combat.updateFields(0.25); // reaches 0.75s -> lands!
  assert.ok(foe.hp < hpBefore, 'meteor lands at 0.75s');
  assert.equal(G.Combat.fieldCount, 0);

  // Meteor WITH 8-area-bond: windup = 0.75 * 2 = 1.5s, expands to 2x baseR (separate multiplier)
  const foe2 = s.enemy();
  foe2.x = 40; foe2.y = 0; foe2.maxHp = foe2.hp = 1e6;
  const mb = { ...G.Moves.instance('magma-storm', 1), count: 1, bondArea: true, bondPlacement: 2 };
  const baseR = mb.radius;
  const hp2 = foe2.hp;
  G.Combat.leaderCast(cap, mb);
  assert.equal(G.Combat.fieldCount, 1);

  // At t = 1.0s (old 8-area fall): must NOT have landed yet!
  G.Combat.updateFields(1.0);
  assert.equal(foe2.hp, hp2, '8-area meteor should not land at 1.0s anymore');
  assert.equal(G.Combat.fieldCount, 1);

  // Verify damage hit radius at landing (t = 1.5s): an enemy at 1.5 * baseR gets hit, while 2.6 * baseR does NOT (would be hit under old 3x)
  const nearFoe = s.enemy();
  nearFoe.x = foe2.x + baseR * 1.5; nearFoe.y = foe2.y; nearFoe.maxHp = nearFoe.hp = 1e6;
  const farFoe = s.enemy();
  farFoe.x = foe2.x + baseR * 2.6; farFoe.y = foe2.y; farFoe.maxHp = farFoe.hp = 1e6;

  G.Combat.updateFields(0.5); // reaches 1.5s -> lands at 2x baseR!
  assert.equal(G.Combat.fieldCount, 0);
  assert.ok(foe2.hp < hp2, 'center foe hit at 1.5s');
  assert.ok(nearFoe.hp < 1e6, 'foe within 2x radius hit');
  assert.equal(farFoe.hp, 1e6, 'foe beyond 2x radius (at 2.55x) NOT hit (would have been hit under old 3x)');
});
