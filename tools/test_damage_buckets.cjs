const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { context } = require('./battle_fixture.cjs');

const ROOT = path.join(__dirname, '..');
const close = (a, b, eps = 1e-5) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const noop = () => {};

function setupDamage() {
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

test('A1+A2+A3+A4 attack bonuses stack additively in one base pool; debuffs/penalties, A5 Mega, and A6 Quality multiply separately', () => {
  const { G, cap } = setupDamage();
  const baseAtk = cap.baseAtk;
  cap.statGrowth.atk = 0.2;
  cap.buffs.atk = { n: 2, amount: 0.15, t: 5 }; // +0.30
  cap.atkMul = 1.5; // +0.50
  G.LeaderAbilities = { factor: () => 1.4 }; // +0.40
  G.Mega = { statFactor: () => 1.5, buffStacks: (p, n) => n }; // A5 independent x1.5

  // Expected: base * (1 + 0.20 + 0.30 + 0.50 + 0.40) * 1.5 = base * 2.40 * 1.50
  close(cap.atk, baseAtk * 2.4 * 1.5);

  // Debuff and <1 penalty multiply independently (never washed out by +140% additive pool)
  cap.attackDebuff = 0.3; // x0.7
  G.LeaderAbilities = { factor: () => 0.8 }; // x0.8 trade-off
  // Add pool now = 1 + 0.20 + 0.30 + 0.50 = 2.00; penalty = 0.7 * 0.8 = 0.56; Mega = 1.5
  close(cap.atk, baseAtk * 2.0 * 0.7 * 0.8 * 1.5);

  // Squadmate keeps A6 ExpeditionQuality.ad as separate multiplier while A1+A2+A3+A4 add together
  G.Mega = null;
  G.LeaderAbilities = null;
  const member = new G.Squad.Member(4, 2, 'ember');
  const mBase = member.baseAtk;
  const qAd = G.ExpeditionQuality.factors(member).ad;
  member.statGrowth.atk = 0.2;
  G.SquadTraits = { flat: () => 0, factor: () => 1.3 }; // A3 +0.30
  G.LeaderAbilities = { factor: () => 1.2 }; // A4 +0.20
  close(member.atk, mBase * (1 + 0.2 + 0.3 + 0.2) * qAd);
});

test('B1 merges upgrades, super evo, A7 overclock, and B4 leader move gains additively; B2 spec, B3 squad bonds, and B4 penalties multiply separately', () => {
  const { G, cap } = setupDamage();

  // Public move: ember (base dmg=18, LADDERS.projectile has one +45% dmg step -> Lv5 +45% = 1.45x; Evo +80% -> +125% = 2.25x)
  const embDef = G.Moves.BY_ID['ember'];
  const emb5 = G.Moves.instance('ember', 5);
  close(emb5.baseDmgBase, embDef.dmg);
  close(emb5.baseDmgBonus, 0.45);
  close(emb5.dmg, embDef.dmg * 1.45);
  assert.equal(G.Moves.evolve(emb5), true);
  close(emb5.baseDmgBonus, 1.25);
  close(emb5.dmg, embDef.dmg * 2.25);

  // Innate move with primary damage pref: innate_gen1_10 (Caterpie nova, +40% per step)
  const catDef = G.Moves.BY_ID['innate_gen1_10'];
  const cat5 = G.Moves.instance('innate_gen1_10', 5);
  close(cat5.baseDmgBonus, 1.6); // 4 * +40% = +160% (2.6x, NOT 1.4^4 = 3.8416x)
  close(cat5.dmg, catDef.dmg * 2.6);
  assert.equal(G.Moves.evolve(cat5), true);
  close(cat5.baseDmgBonus, 2.4); // +2 * 40% = +240% (3.4x, NOT 1.4^6 = 7.5295x)
  close(cat5.dmg, catDef.dmg * 3.4);

  // A7 overclock is NOT applied in player.attackFor; it merges into B1 in Combat.resolveMove
  const m = G.Moves.instance('ember', 5); // baseDmgBonus = +0.45
  m.overclock = 2;
  const ocPer = G.EconomyConfig.endless.overclockDamagePerPurchase;
  close(cap.attackFor(m), cap.spa * 0.65 + cap.atk * 0.35);

  // Combine: Lv5 (+0.45) + A7 overclock (+2*ocPer) + B4 Leader (+0.30) in B1; B2 Spec n1 (x1.1) and B3 SquadBonds (x1.4) separate!
  m.specializations = ['n1']; // B2 power = 1.1
  G.SquadBonds = { ...G.SquadBonds, move: (p, mv) => ({ ...mv, dmg: mv.dmg * 1.4, bondApplied: true }) };
  G.LeaderAbilities = { move: (p, mv) => ({ ...mv, dmg: mv.dmg * 1.3, leaderApplied: true }) };

  const res = G.Combat.resolveMove(cap, m);
  const expectedB1 = 1 + 0.45 + 2 * ocPer + 0.3;
  close(res.baseDmgBonus, 0.45 + 2 * ocPer + 0.3);
  close(res.dmg, embDef.dmg * expectedB1 * 1.1 * 1.4);

  // B4 negative trade-off (< 1) multiplies independently
  G.LeaderAbilities = { move: (p, mv) => ({ ...mv, dmg: mv.dmg * 0.7, leaderApplied: true }) };
  const penRes = G.Combat.resolveMove(cap, m);
  const expectedB1NoLeader = 1 + 0.45 + 2 * ocPer;
  close(penRes.dmg, embDef.dmg * expectedB1NoLeader * 0.7 * 1.1 * 1.4);
});

test('C3 + C4 (unpacked) + C5 + C6 + C7 stack additively in one final damage bucket; <1 penalties multiply independently and 0 immunity stays 0', () => {
  const { s, G, cap } = setupDamage();

  const makeFoe = () => {
    const e = s.enemy();
    e.defense = 1; e.spdef = 1; e.maxHp = e.hp = 1e7; e.shield = 0; e.mega = false;
    return e;
  };

  // Mock C3 (+40%), C4 unpacked ([+30%, +25%, +20%, +15%] = +90%), C5 (+20%), C6 (+25%), C7 (+15%)
  G.LeaderAbilities = { active: () => false, outgoing: () => 1.4, penetration: () => 0, hit: noop };
  G.TypeBonds = {
    beforeHit: () => ({ factor: 1.9, bonuses: [0.30, 0.25, 0.20, 0.15], contributions: [], critFactor: 1, dotAmp: 1, execute: false }),
    knock: () => 1, afterHit: noop
  };
  cap.damageBonus = 0.20; // C5 = 1.20
  G.TrainerTalents = { outgoing: () => 1.25, pulse: noop }; // C6 = 1.25
  G.ExpeditionGrowth = { damageFactor: () => 1.15 }; // C7 = 1.15

  const e1 = makeFoe();
  const dealt1 = e1.hurt(1000, '#fff', 0, 0, 0, null, cap, { id: 'ember', kind: 'projectile', type: 'fire', damageClass: 'special' });
  // Total = 1000 * (1 + 0.40 + 0.30 + 0.25 + 0.20 + 0.15 + 0.20 + 0.25 + 0.15) = 1000 * 2.90 = 2900
  assert.equal(dealt1, 2900);

  // Penalty in C3 (x0.7) multiplies independently against the rest of the additive pool
  G.LeaderAbilities = { active: () => false, outgoing: () => 0.7, penetration: () => 0, hit: noop };
  const e2 = makeFoe();
  const dealt2 = e2.hurt(1000, '#fff', 0, 0, 0, null, cap, { id: 'ember', kind: 'projectile', type: 'fire', damageClass: 'special' });
  // Pool = 1 + 0.90 + 0.20 + 0.25 + 0.15 = 2.50; penalty = 0.7 -> 1000 * 2.50 * 0.7 = 1750
  assert.equal(dealt2, 1750);

  // 0 immunity in C3 still yields 0 damage
  G.LeaderAbilities = { active: () => false, outgoing: () => 0, penetration: () => 0, hit: noop };
  const e3 = makeFoe();
  const dealt3 = e3.hurt(1000, '#fff', 0, 0, 0, null, cap, { id: 'ember', kind: 'projectile', type: 'fire', damageClass: 'special' });
  assert.equal(dealt3, 0);
});
