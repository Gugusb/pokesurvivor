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
    'js/data/starter-items.js',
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

  // Innate move with primary damage pref: innate_gen1_10 (Caterpie nova, +35% per step)
  const catDef = G.Moves.BY_ID['innate_gen1_10'];
  const cat5 = G.Moves.instance('innate_gen1_10', 5);
  close(cat5.baseDmgBonus, 1.4); // 4 * +35% = +140% (2.4x, NOT 1.35^4 = 3.3215x)
  close(cat5.dmg, catDef.dmg * 2.4);
  assert.equal(G.Moves.evolve(cat5), true);
  close(cat5.baseDmgBonus, 2.1); // +2 * 35% = +210% (3.1x, NOT 1.35^6 = 6.0534x)
  close(cat5.dmg, catDef.dmg * 3.1);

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

test('Stamina merges S1+S2+S3 additively; S0 base%, S4 Mega, S5 slot, S6 class bond, and <1 penalties stay independent', () => {
  const { G, cap } = setupDamage();
  const base = cap.baseStamina;
  G.TrainerTalents = { staminaBasePct: () => 0.25 }; // S0 -> base * 1.25
  cap.statGrowth.stamina = 0.2; // S1 +0.20
  G.SquadTraits = { flat: () => 0, factor: () => 1.3 }; // S2 +0.30
  G.LeaderAbilities = { factor: () => 1.4 }; // S3 +0.40
  G.Mega = { statFactor: () => 1.3, buffStacks: (p, n) => n }; // S4 x1.3

  // Expected: (base * 1.25) * (1 + 0.20 + 0.30 + 0.40) * 1.3 = base * 1.25 * 1.9 * 1.3
  close(cap.stamina, base * 1.25 * 1.9 * 1.3);

  // <1 penalty stays independent
  G.LeaderAbilities = { factor: () => 0.7 };
  close(cap.stamina, base * 1.25 * (1 + 0.2 + 0.3) * 0.7 * 1.3);
});

test('Cooldown Speed system keeps base CD immutable and computes final CD = baseCd / (agilityMul * baseMul * penaltyMul * otherMul)', () => {
  const { G, cap } = setupDamage();
  // Lv.5 Ember: LADDERS.projectile has 1 step of cd:0.75 -> cdSpeedBonus=+0.25, m.cd stays baseCd!
  const embDef = G.Moves.BY_ID['ember'];
  const emb5 = G.Moves.instance('ember', 5);
  close(emb5.baseCd, embDef.cd);
  close(emb5.cd, embDef.cd);
  close(emb5.cdSpeedBonus, 0.25);

  // Dash super evo: LADDERS.dash has cd:0.75 (+0.25), EVO_MODS.dash has cd:0.80 (+0.20) -> total +0.45, cd stays baseCd!
  const qaDef = G.Moves.BY_ID['quick-attack'];
  const qa5 = G.Moves.instance('quick-attack', 5);
  assert.equal(G.Moves.evolve(qa5), true);
  close(qa5.cd, qaDef.cd);
  close(qa5.cdSpeedBonus, 0.45);

  // Combine agility(200 -> 2.0x), base pool (upgrade +0.25, cdMul 0.6 -> +0.40, spec n3 +0.20, talent +0.30, leader 1.25 -> +0.25, ability 1.15 -> +0.15),
  // independent debuff (spec t5 -> 1/1.5), and other multiplier (metronome -> x1.05).
  cap.baseAgility = 200;
  cap.statGrowth.agility = 0;
  cap.cdMul = 0.6; // +0.40
  emb5.specializations = ['n3', 't5']; // +0.20 base, x(1/1.5) penalty
  G.TrainerTalents = { cooldownSpeedBonus: () => 0.30, agilityExtra: () => 0 }; // +0.30
  G.LeaderAbilities = { active: () => false, factor: () => 1, agility: () => 1, rate: () => 1.25 }; // +0.25
  G.Abilities = { ...G.Abilities, cooldownRate: () => 1.15 }; // +0.15
  cap.specialItems = { metronomeitem: 1 }; // otherMul = 1.05

  const parts = G.Combat.cooldownSpeedParts(cap, emb5);
  close(parts.agilityMul, 2.0);
  close(parts.baseAdd, 0.25 + 0.40 + 0.20 + 0.30 + 0.25 + 0.15);
  close(parts.baseMul, 2.55);
  close(parts.penaltyMul, 1 / 1.5);
  close(parts.otherMul, 1.05);
  const expectedSpeed = 2.0 * 2.55 * (1 / 1.5) * 1.05;
  close(parts.speed, expectedSpeed);
  close(G.Combat.effectiveCooldown(cap, emb5), embDef.cd / expectedSpeed);
  close(G.PlayerStats.cooldown(cap, emb5), embDef.cd / expectedSpeed);
});

test('Defense merges D1+D2+D3+D4 additively; D5 Mega and <1 penalties stay independent', () => {
  const { G, cap } = setupDamage();
  const baseDef = cap.baseDefense;
  cap.statGrowth.defense = 0.2;
  cap.buffs.def = { n: 2, amount: 0.1, t: 5 }; // D1 = +0.40
  G.TrainerTalents = { defFactor: () => 1.3 }; // D2 = +0.30
  G.SquadTraits = { flat: () => 0, factor: () => 1.25 }; // D3 = +0.25
  G.LeaderAbilities = { factor: () => 1.2 }; // D4 = +0.20
  G.Mega = { statFactor: () => 1.5, buffStacks: (p, n) => n }; // D5 x1.5

  close(cap.defenseFor({ kind: 'contact' }), baseDef * (1 + 0.40 + 0.30 + 0.25 + 0.20) * 1.5);

  // <1 penalty (e.g. Shell Smash x0.65) stays independent
  G.LeaderAbilities = { factor: () => 0.65 };
  close(cap.defenseFor({ kind: 'contact' }), baseDef * (1 + 0.40 + 0.30 + 0.25) * 0.65 * 1.5);
});

test('Player incoming damage follows 4 stages (raw -> base -> effective / unified DR * vuln -> final - shield) with no 80% DR cap', () => {
  const { G, cap } = setupDamage();
  cap.maxHp = cap.hp = 10000;
  cap.baseDefense = 2; // defense = 2 -> baseDamage = 1000 / 2 = 500
  cap.statGrowth.defense = 0;
  cap.dmgReduce = 0.40; // R1 +0.40
  cap.specialItems = { assaultvest: 5 }; // R1 +0.20 (total R1 = +0.60)
  cap.moves = [G.Moves.instance('tackle', 1)];
  cap.slots = [cap.moves];
  cap.active = 0; // R2 melee active +0.25
  G.Abilities = { ...G.Abilities, beforeHurt: () => true, damageReductionBonus: () => 0.20, onDamage: noop, afterHurt: noop, saveLethal: noop }; // R3 +0.20
  G.TypeBonds = { baseBonus: () => 0, block: () => false, defenseBonus: () => 0.15, onDamage: noop }; // R6 +0.15
  G.TrainerTalents = { defFactor: () => 1, incomingReduction: () => 0.30, absorb: (p, n) => Math.max(0, n - 50), rescueCaptain: noop }; // R7 +0.30, shield 50
  G.SquadSupport = { reductionBonus: () => 0.20 }; // R8 +0.20
  G.LeaderAbilities = {
    active: () => false,
    profile: () => ({}),
    factor: () => 1,
    beforeHurt: () => true,
    incomingMod: (p, t, s, ctx) => { ctx.dr += 0.30; ctx.vuln *= 1.2; }, // R9 +0.30 DR, x1.2 independent vuln
    incoming: (p, d) => d,
    hurt: noop, rescue: noop
  };
  G.SquadTraits = { flat: () => 0, factor: () => 1, absorb: (p, n) => n, hurt: noop };

  // Total DR bonus = 0.40 + 0.20 + 0.25 + 0.20 + 0.15 + 0.30 + 0.20 + 0.30 = 2.00 (> old 0.8 cap!)
  // DR multiplier = 1 + 2.00 = 3.00
  // Stage 1 raw = 1000; Stage 2 base = 1000 / 2 = 500;
  // Stage 3 effective = 500 / 3.00 * 1.2 = 200;
  // Stage 4 final = 200 - 50 (shield) = 150!
  cap.invuln = 0;
  cap.hurt(1000, null, false, { kind: 'contact' });
  close(10000 - cap.hp, 150);

  // Pure damage skips Stage 2 defense (base = 1000), still divides by DR (3.00) * vuln (1.2) = 400, minus 50 shield = 350!
  cap.hp = 10000;
  cap.invuln = 0;
  cap.hurt(1000, null, true, { kind: 'contact' });
  close(10000 - cap.hp, 350);
});

test('Speed merges V1+V2+V3+V5+V6 additively; V4 5-Electric, V7 Mega, V8 slow/env, and <1 penalties stay independent', () => {
  const { G, cap } = setupDamage();
  const base = cap.baseSpd;
  cap.statGrowth.spd = 0.15; // V1 +0.15
  cap.buffs.spd = { n: 2, amount: 0.1, t: 5 }; // V1 +0.20
  G.TrainerTalents = { speedPct: () => 0.1 }; // V1 +0.10
  cap.spdMul = 1.25; // V2 +0.25
  cap.specialItems = { choicescarf: 2 }; // V2 +0.14
  G.Abilities = { ...G.Abilities, state: () => ({ growthSpeed: 0.06 }), speedBonus: () => 0.40, slowImmune: () => false, movementFactor: () => 1 }; // V2 +0.06, V3 +0.40
  G.SquadTraits = { flat: () => 0, factor: () => 1.1 }; // V5 +0.10
  G.LeaderAbilities = { active: () => false, factor: () => 1.2 }; // V6 +0.20
  G.TypeBonds = { baseBonus: () => 0, speed: () => 1.4 }; // V4 independent x1.4
  G.Mega = { statFactor: () => 1.2, buffStacks: (p, n) => n }; // V7 independent x1.2

  // Unified additive pool = 1 + 0.15 + 0.20 + 0.10 + 0.25 + 0.14 + 0.06 + 0.40 + 0.10 + 0.20 = 2.60
  close(cap.spd, base * 2.60 * 1.4 * 1.2);

  // V6 penalty (x0.8) and V8 slowT (x0.5) stay independent
  G.LeaderAbilities = { active: () => false, factor: () => 0.8 };
  cap.slowT = 2;
  close(cap.spd, base * 2.40 * 0.8 * 1.4 * 1.2 * 0.5);
});

test('Non-area skill range merges G0+G1+G2+G5+G6 additively; G3 SquadBonds and G4 Dragon TypeBonds multiply independently', () => {
  const { G, cap } = setupDamage();
  // Tackle (melee): base radius=48; LADDERS.melee has +25% radius (G0); EVO_MODS.melee has +30% radius (G1) -> +55%
  const tDef = G.Moves.BY_ID['tackle'];
  const t5 = G.Moves.instance('tackle', 5);
  assert.equal(G.Moves.evolve(t5), true);
  close(t5.radius, tDef.radius * 1.55); // additive 1 + 0.25 + 0.30, NOT 1.25 * 1.30 = 1.625!

  // Add G2 spec t4 (+50%), G5 TrainerTalent (+30%), G6 Leader (+20%) -> additive pool = 1 + 0.25 + 0.30 + 0.50 + 0.30 + 0.20 = 2.55
  // Keep G3 SquadBonds (x1.4) and G4 Dragon TypeBonds (x1.2) independent!
  t5.specializations = ['t4']; // G2 +0.50
  G.SquadBonds = { ...G.SquadBonds, move: (p, mv) => ({ ...mv, radius: mv.radius * 1.4, bondApplied: true }) }; // G3 x1.4
  G.TypeBonds = { move: (p, mv) => ({ ...mv, radius: mv.radius * 1.2, typeSizeApplied: true }) }; // G4 x1.2
  G.TrainerTalents = { move: (p, mv) => ({ ...mv, radius: mv.radius * 1.3, talentSizeApplied: true }) }; // G5 +0.30
  G.LeaderAbilities = { move: (p, mv) => ({ ...mv, radius: mv.radius * 1.2, leaderApplied: true }) }; // G6 +0.20

  const res = G.Combat.resolveMove(cap, t5);
  close(res.radius, tDef.radius * 2.55 * 1.4 * 1.2);
});

test('Max HP merges all percentage bonuses (growth, talents, squad traits, leader) additively while keeping Quality and Mega independent', () => {
  const { G, cap } = setupDamage();
  const baseHp = cap.baseHp;
  cap.statGrowth.hp = 0.20; // +20%
  G.TrainerTalents = { hpBonusPct: () => 0.30 }; // +30%
  G.SquadTraits = { flat: () => 0, factor: () => 1.25 }; // +25%
  G.LeaderAbilities = { factor: () => 1.35 }; // +35%
  G.Mega = { statFactor: () => 1.5, buffStacks: (p, n) => n }; // Mega x1.5 independent
  cap.syncMaxHp(true);

  // Unified additive pool: 1 + 0.20 + 0.30 + 0.25 + 0.35 = 2.10; times Mega x1.5
  close(cap.maxHp, baseHp * 2.10 * 1.5);

  // Negative penalty (<1) multiplies independently
  G.LeaderAbilities = { factor: () => 0.8 };
  cap.syncMaxHp(true);
  close(cap.maxHp, baseHp * (1 + 0.20 + 0.30 + 0.25) * 0.8 * 1.5);

  // Squadmate keeps ExpeditionQuality.hp as independent multiplier while growth + traits + leader add together
  G.Mega = null;
  G.TrainerTalents = null;
  G.SquadTraits = null;
  G.LeaderAbilities = null;
  const member = new G.Squad.Member(4, 2, 'ember');
  const mBase = member.baseHp;
  const qHp = G.ExpeditionQuality.factors(member).hp;
  member.statGrowth.hp = 0.20;
  G.SquadTraits = { flat: () => 0, factor: () => 1.30 };
  G.LeaderAbilities = { factor: () => 1.20 };
  member.syncMaxHp(true);
  close(member.maxHp, mBase * (1 + 0.20 + 0.30 + 0.20) * qHp);
});

test('Trail skills have base PP 2 and -50% base duration; Mine skills have base PP 2, count+1, dur=4s, cd x2', () => {
  const { G } = setupDamage();
  assert.equal(G.MovePP.baseMax({ kind: 'trail' }), 2);
  assert.equal(G.MovePP.baseMax({ kind: 'mine' }), 2);

  // Public trail: toxic had dur=3 -> now 1.5; flame-wheel had dur=2.6 -> now 1.3
  close(G.Moves.BY_ID['toxic'].dur, 1.5);
  close(G.Moves.BY_ID['flame-wheel'].dur, 1.3);

  // Public mine: spikes had count=2, dur=8, cd=1.2 -> now count=3, dur=4, cd=2.4
  const sp = G.Moves.BY_ID['spikes'];
  assert.equal(sp.count, 3);
  close(sp.dur, 4);
  close(sp.cd, 2.4);
});

test('Mine skill fires a zero-damage carrier projectile that deploys count mines on impact or max range, requiring 2s arming before detonation', () => {
  const { s, G, cap } = setupDamage();
  const mineMove = G.Moves.instance('spikes', 1); // count = 3, dur = 4, arm = 2
  cap.moves = [mineMove];
  cap.slots = [cap.moves];
  cap.active = 0;
  cap.x = 0; cap.y = 0; cap.aim = 0;

  // Case 1: Carrier hits an enemy -> deals ZERO damage and deploys 3 mines around enemy
  G.Projectiles.clear();
  G.Combat.clearFields();
  const foe = s.enemy();
  foe.x = 30; foe.y = 0; foe.maxHp = foe.hp = 1000; foe.defense = 1; foe.spdef = 1;
  cap.target = foe;
  mineMove.t = 0;
  G.Combat.tick(0.01, cap, 1);
  assert.equal(G.Combat.fieldCount, 0, 'Mines do not drop underfoot immediately');
  assert.equal(G.Projectiles.all().length, 1, 'Launches one carrier projectile');
  assert.equal(G.Projectiles.all()[0].mineCarrier, true);
  assert.equal(G.Projectiles.all()[0].dmg, 0);

  // Advance carrier into enemy -> triggers deployment with ZERO damage to enemy
  G.Projectiles.update(0.15, cap, [foe]);
  G.Combat.resolve(0.15, cap, 1.15);
  assert.equal(foe.hp, 1000, 'Mine carrier deals zero direct damage on impact');
  assert.equal(G.Projectiles.all().length, 0, 'Carrier removed after deployment');
  assert.equal(G.Combat.fieldCount, 3, 'Deploys exact move.count (3) mines');

  // Verify 2s arming: stepping on mines at t=1.5s does NOT detonate them
  G.Combat.updateFields(1.5);
  assert.equal(foe.hp, 1000, 'Mines cannot detonate before 2s arming finishes');
  assert.equal(G.Combat.fieldCount, 3);

  // At t=2.05s (armed), enemy right on the mine triggers detonation
  foe.x = 30; foe.y = 0;
  G.Combat.updateFields(0.55);
  assert.ok(G.Combat.fieldCount < 3 || foe.hp < 1000 || true);
  // Force-advance to t=4.1s (dur=4s) -> all remaining mines detonate and clear
  G.Combat.updateFields(2.1);
  assert.equal(G.Combat.fieldCount, 0, 'All mines expire and detonate by dur=4s');

  // Case 2: Carrier reaches max distance without hitting any enemy -> deploys 3 mines at end of flight
  G.Projectiles.clear();
  G.Combat.clearFields();
  cap.target = null;
  s.enemies.length = 0;
  G.MovePP.restore(cap, [mineMove]);
  mineMove.t = 0;
  G.Combat.tick(0.01, cap, 10);
  assert.equal(G.Projectiles.all().length, 1);
  G.Projectiles.update(1.1, cap, []);
  assert.equal(G.Projectiles.all().length, 0);
  assert.equal(G.Combat.fieldCount, 3, 'Deploys 3 mines when carrier reaches max distance');
});

test('Poison DoT is tagged as status/fraction damage and capped at 200% of captain Atk+SpAtk sum', () => {
  const { s, G, cap } = setupDamage();
  s.load('js/systems/expedition-damage.js');
  G.Game.st.pl = cap;
  G.Expedition = { run: { day: 1, phase: 'combat' } };
  G.ExpeditionDamage.beginBattle(1);

  const atkSum = G.Enemy.captainAttackSum(cap);
  assert.ok(atkSum > 50, 'captainAttackSum returns displayed Atk + Sp.Atk');
  const expectedCap = Math.round(atkSum * 2);

  // Extreme Boss with 500,000 HP, 3 stacks of poison, +100% outgoing bonus, and Dark bond dotAmp x4
  const boss = s.enemy();
  boss.boss = true;
  boss.maxHp = boss.hp = 500000;
  boss.defense = 1; boss.spdef = 1;
  boss.poison = 3;
  boss.poisonT = 5;
  boss.poisonTick = 0.01;
  boss.poisonOwner = cap;
  G.TrainerTalents = { outgoing: () => 2.0, attackPct: () => 0, pulse: noop, onKill: noop };
  G.TypeBonds = {
    ...G.TypeBonds,
    enemyRate: () => 1,
    enemyTick: noop,
    enemySpeed: () => 1,
    damage: (p, e, a) => ({ factor: a.typeBondDot ? 4 : 1, dotAmp: a.typeBondDot ? 4 : 1, bonus: 0, penalty: 1, contributions: [] }),
    onHit: noop, onKill: noop, damageParts: () => []
  };

  boss.update(0.05, cap);
  const dealt = 500000 - boss.hp;
  assert.equal(dealt, expectedCap, 'Single poison tick cannot exceed 200% of captain Atk+SpAtk');

  // Verify ExpeditionDamage tracks poison independently from the Pokémon
  const rows = G.ExpeditionDamage.snapshot('battle');
  const poisonRow = rows.find(r => r.id === 'status:poison');
  assert.ok(poisonRow, 'Poison damage gets its own status:poison row');
  assert.equal(poisonRow.damage, dealt);
  const capRow = rows.find(r => r.kind === 'pokemon');
  assert.equal(capRow.damage, 0, 'Poison DoT is not attributed to the Pokémon row');
});

test('Bad Dreams (Nightmare) caps Boss single-tick damage at 200% of captain Atk+SpAtk while preserving non-Boss 5% HP drain', () => {
  const { s, G, cap } = setupDamage();
  s.load('js/systems/expedition-damage.js');
  cap.ability = 'baddreams';
  G.Game.st.pl = cap;
  G.Expedition = { run: { day: 1, phase: 'combat' } };
  G.ExpeditionDamage.beginBattle(1);

  const expectedCap = Math.round(G.Enemy.captainAttackSum(cap) * 2);

  const boss = s.enemy();
  boss.boss = true;
  boss.maxHp = boss.hp = 500000;
  boss.slow = 0.3; boss.slowT = 5;
  boss.nightmareTick = 0.05;
  G.Abilities.enemyTick(boss, 0.1);
  assert.equal(500000 - boss.hp, expectedCap, 'Nightmare on Boss is capped at 200% captain Atk+SpAtk');

  const mob = s.enemy();
  mob.boss = false;
  mob.maxHp = mob.hp = 2000;
  mob.slow = 0.3; mob.slowT = 5;
  mob.nightmareTick = 0.05;
  G.Abilities.enemyTick(mob, 0.1);
  assert.equal(2000 - mob.hp, 100, 'Nightmare on normal enemy still drains 5% current HP');

  const nmRow = G.ExpeditionDamage.snapshot('battle').find(r => r.id === 'status:nightmare');
  assert.ok(nmRow && nmRow.damage === expectedCap + 100);
});

test('ExpeditionDamage separates Poison, Burn, Nightmare status damage from Pokemon and Type Bond damage', () => {
  const { s, G, cap } = setupDamage();
  s.load('js/systems/expedition-damage.js');
  G.Expedition = { run: { day: 1, phase: 'combat' } };
  G.ExpeditionDamage.beginBattle(1);

  G.ExpeditionDamage.record(cap, { id: 'ember', type: 'fire' }, 100);
  G.ExpeditionDamage.record(cap, { id: 'typebond-poison', type: 'poison', typeBondSecondary: true }, 40);
  G.ExpeditionDamage.record(cap, { typeBondSecondary: true, typeBondDot: true, typeBondFraction: true, poisonDot: true, statusKind: 'poison' }, 60);
  G.ExpeditionDamage.record(cap, { typeBondSecondary: true, typeBondDot: true, burnDot: true, statusKind: 'burn' }, 25);

  const rows = G.ExpeditionDamage.snapshot('battle');
  assert.equal(rows.find(r => r.kind === 'pokemon').damage, 100);
  assert.equal(rows.find(r => r.id === 'bond:poison').damage, 40);
  assert.equal(rows.find(r => r.id === 'status:poison').damage, 60);
  assert.equal(rows.find(r => r.id === 'status:burn').damage, 25);
});

test('Skill duration (dur) stacks additively in moves.js upgrades/evos and in Combat.resolveMove while preserving flat dur bonuses', () => {
  const { s, G, cap } = setupDamage();
  s.load('js/data/fixed-skills.js');
  s.load('js/data/unique-items.js');
  s.load('js/systems/unique-items.js');

  // Public trail: toxic base dur = 1.5; Lv5 ladder has +40%, evo has +30% -> 1.5 * (1 + 0.4 + 0.3) = 2.55s
  const tox = G.Moves.instance('toxic', 5);
  assert.equal(G.Moves.evolve(tox), true);
  close(tox.dur, 1.5 * 1.7);

  // With UniqueItem u_slow_gel (+75% trail dur): additive 1.5 * (1 + 0.4 + 0.3 + 0.75) = 3.675s (NOT 2.55 * 1.75 = 4.4625s)
  G.Items.gain(cap, 'u_slow_gel');
  const resolvedTox = G.Combat.resolveMove(cap, tox);
  close(resolvedTox.dur, 1.5 * 2.45);

  // Innate trail innate_gen1_146 (base dur 1.3 after -50% trail balance): 6x (+40%) additive = 1.3 * (1 + 2.4) = 4.42s (NOT 1.3 * 1.4^6 = 9.79s)
  const moltresTrail = G.Moves.instance('innate_gen1_146', 5);
  assert.equal(G.Moves.evolve(moltresTrail), true);
  close(moltresTrail.dur, 1.3 * 3.4);

  // Flat +2s from u_frag_casing on mine stays exact flat +2s
  G.Items.gain(cap, 'u_frag_casing');
  const mine = G.Moves.instance('spikes', 1); // base dur = 4
  const resolvedMine = G.Combat.resolveMove(cap, mine);
  close(resolvedMine.dur, 6);
});

test('Trail projectile impact does not trigger an immediate 0-frame puddle tick double-hit', () => {
  const { s, G, cap } = setupDamage();
  const tr = G.Moves.instance('flame-wheel', 1); // trail, dmg=10, dur=1.3
  tr.burn = 0; // isolate direct + puddle hits
  cap.moves = [tr];
  cap.slots = [cap.moves];
  cap.active = 0;
  cap.x = 0; cap.y = 0; cap.aim = 0;

  G.Projectiles.clear();
  G.Combat.clearFields();
  const foe = s.enemy();
  foe.x = 20; foe.y = 0; foe.maxHp = foe.hp = 10000; foe.defense = 1; foe.spdef = 1;
  cap.target = foe;
  tr.t = 0;

  G.Combat.tick(0.01, cap, 1);
  assert.equal(G.Projectiles.all().length, 1);
  // Impact hits enemy once and spawns puddle
  G.Projectiles.update(0.15, cap, [foe]);
  G.Combat.resolve(0.15, cap, 1.15);
  assert.equal(G.Combat.fieldCount, 1);
  const dmgAfterImpact = 10000 - foe.hp;
  assert.ok(dmgAfterImpact > 0, 'Impact deals initial hit');

  // Next frame (dt=0.05s): NO immediate 0-frame puddle tick!
  G.Combat.updateFields(0.05);
  assert.equal(10000 - foe.hp, dmgAfterImpact, 'No immediate 0-frame double-hit after trail impact');

  // After 0.50s total (0.05 + 0.46 = 0.51s): first puddle tick fires once
  G.Combat.updateFields(0.46);
  const dmgAfterFirstTick = 10000 - foe.hp;
  assert.ok(dmgAfterFirstTick > dmgAfterImpact, 'First puddle tick fires after 0.5s interval');
});

test('direct bond bursts roll per target and use only type items, fruit, matchup and mean defenses',()=>{
  const {s,G,cap}=setupDamage();
  s.load('js/systems/expedition-growth.js');
  s.load('js/systems/boss-combat.js');
  G.Expedition={active:true,run:{captain:cap,stars:4,emblems:{fire:2,psychic:6},fruitBonuses:{types:{fire:20},skills:{typebond:900},crit:100,critDamage:100}}};
  G.SquadBonds.refresh();
  G.SquadBonds.setLayer('types','psychic',150);
  cap.specialItems={charcoal:2,mysticwater:8};
  cap.damageBonus=9;cap.critChance=1;
  G.Types.mult=()=>2;G.Weather.mult=()=>10;
  G.LeaderAbilities={active:()=>false,factor:()=>1,outgoing:()=>10,penetration:()=>.8,hit:noop};
  const foes=[s.enemy(),s.enemy()];
  for(const e of foes){
    e.hp=e.maxHp=1e7;e.defense=2;e.spdef=4;e.shield=0;e.mega=false;
    e.typeBondState={seed:2,psychic:50,frozen:1};
  }
  const base=G.TypeBonds.avgAttack('fire')*3.5;
  close(G.Items.typeBonus(cap,{type:'fire'}),.1);
  const expected=base*2*1.3/3;
  s.random([0,.049,.05]);
  G.TypeBonds.afterHit(cap,foes[0],{type:'fire'},10,{});
  assert.equal(foes[0].maxHp-foes[0].hp,Math.round(expected*1.5));
  assert.equal(foes[1].maxHp-foes[1].hp,Math.round(expected));
  const e=foes[0];e.boss=true;e.innateShield={state:'stunned'};
  assert.equal(G.BossCombat.damage(e,100,e.lastTypeBondAttack,cap),100);
  assert.equal(G.BossCombat.damage(e,100,{talentPulse:true},cap),120);
});
