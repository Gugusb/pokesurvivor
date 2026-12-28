'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { context } = require('./battle_fixture.cjs');

const close = (a, b, eps = 1e-5) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

function setup() {
  const s = context('zh', false);
  const { G } = s;
  G.TrainerTalentsConfig = JSON.parse(fs.readFileSync('config/trainer_talents.json', 'utf8'));
  const files = [
    'js/data/egg-groups.js',
    'js/data/expedition-quality.js',
    'js/systems/expedition-quality.js',
    'js/data/starter-items.js',
    'js/data/breakthrough-items.js',
    'js/data/expedition-cards.js',
    'js/data/unique-items.js',
    'js/systems/card-packs.js',
    'js/systems/expedition-supplies.js',
    'js/systems/move-control.js',
    'js/systems/move-pp.js',
    'js/systems/unique-items.js',
    'js/entities/projectile.js',
    'js/systems/boss-combat.js',
    'js/systems/expedition-rules.js',
    'js/systems/squad.js',
    'js/systems/squad-bonds.js',
    'js/systems/type-bonds.js',
    'js/systems/squad-traits.js',
    'js/systems/expedition-growth.js',
    'js/systems/trainer-talents.js',
    'js/systems/combat.js',
    'js/ui/icons.js',
    'js/data/unique-item-icons.js'
  ];
  for (const f of files) s.load(f);
  G.VFX = { forMove: () => ({ pal: [] }), forType: () => ({}) };
  G.FX = { ring: () => {}, burst: () => {}, dmgText: () => {}, spark: () => {}, slash: () => {}, beam: () => {}, sp: () => {} };
  G.Audio = { sfx: () => {} };
  G.Camera = { x: 0, y: 0, kick: () => {}, sees: () => true };
  G.Sprites.preload = () => {};
  Object.assign(G.World, { isFree: () => true, isWall: () => false, arenaContains: () => true, propsInCircle: () => [], projectileBlock: () => null, damageProp: () => {}, collide: () => {}, liquidEffect: () => ({ slow: 0.5 }) });
  G.Weather = { current: null, mult: () => 1, speedFor: () => 0.7 };
  G.Judgment = { noteDmg: () => {} };
  G.Game.state = 'playing';

  const cap = s.player(9); // Blastoise
  G.Game.player = cap;
  const run = { ...G.Economy.create(), captain: cap, pool: G.DEX, phase: 'combat', day: 1, cycle: 1, trainerLevel: 10, emblems: {} };
  G.Expedition = { run, active: true };
  G.Squad.begin(cap);
  G.Squad.syncTrainer();
  G.ExpeditionSupplies.restore(run);
  return { s, G, cap, run };
}

test('1. Catalog integrity: 109 unique items, 28 unified tags (no orphan tags), dedicated pixel icons, strict uniqueness', () => {
  const { G, cap } = setup();
  assert.equal(G.UNIQUE_ITEMS.length, 109);
  assert.equal(Object.keys(G.UNIQUE_ITEM_TAGS).length, 28);

  const ids = new Set();
  const icons = new Set();
  const tagCounts = Object.fromEntries(Object.keys(G.UNIQUE_ITEM_TAGS).map(k => [k, 0]));

  for (const it of G.UNIQUE_ITEMS) {
    assert.ok(!ids.has(it.id), 'duplicate id ' + it.id);
    ids.add(it.id);
    assert.equal(it.infinite, false, it.id);
    assert.ok(it.zh && it.en && it.name && it.descZh && it.descEn && it.desc, 'missing i18n ' + it.id);
    assert.ok(it.tags.length >= 1 && it.tags.length <= 3, 'tag count ' + it.id);
    for (const t of it.tags) {
      assert.ok(t in tagCounts, 'unknown tag ' + t + ' on ' + it.id);
      tagCounts[t]++;
    }
    assert.ok(/^pixel:[\w-]+$/.test(it.icon), 'expected pixel icon on ' + it.id + ', got ' + it.icon);
    assert.ok(!icons.has(it.icon), 'duplicate icon ' + it.icon + ' on ' + it.id);
    icons.add(it.icon);
    assert.ok(G.Icons.UI[it.icon], 'missing icon definition in G.Icons.UI for ' + it.icon);
    assert.ok(G.Items.BY[it.id] === it);
  }

  for (const [tag, cnt] of Object.entries(tagCounts)) {
    assert.ok(cnt >= 3, `Tag "${tag}" only used ${cnt} times (must be >= 3)`);
  }

  // Strict uniqueness: gaining twice fails on second attempt
  assert.equal(G.Items.gain(cap, 'u_king_mirror'), true);
  assert.equal(G.Items.gain(cap, 'u_king_mirror'), false);
  assert.equal(G.Items.count(cap, 'u_king_mirror'), 1);
});

test('2. Mine & Trail base PP is 2 and out-of-run skill:maxpp bonus is completely removed', () => {
  const { G, cap } = setup();
  assert.equal(G.MovePP.BASE_MAX.mine, 2);
  assert.equal(G.MovePP.BASE_MAX.trail, 2);

  // Even if legacy save had taken skill:maxpp = 6, perks.maxPpBonus is 0 and pack no longer offers it
  G.DB.save.cardPack = G.CardPacks.normalize(G.DB.save);
  G.DB.save.cardPack.taken['skill:maxpp'] = 6;
  assert.ok(!G.CardPacks.skills.some(c => c.key === 'maxpp'));
  assert.ok(!G.CardPacks.packBy.beginner.cards.some(c => c.id === 'skill:maxpp'));
  const perks = G.Upgrades.perks(G.CardPacks.levels(G.DB.save));
  assert.equal(perks.maxPpBonus, 0);

  const p = new G.Player(G.DEX_BY[6], perks);
  const mine = G.Moves.instance('spikes');
  p.moves = [mine]; p.slots = [[mine]];
  assert.equal(G.MovePP.max(p, mine), 2);

  // A05 Expanded PP Tank: +50% rounded up -> 2 -> 3, 24 -> 36
  G.Items.gain(cap, 'u_pp_tank');
  assert.equal(G.MovePP.max(cap, mine), 3);
  const proj = G.Moves.instance('ember');
  assert.equal(G.MovePP.max(cap, proj), 36);
});

test('3. Stat & Squad Synergy items A01–A24 all work in unified base additive buckets', () => {
  const { s, G, cap } = setup();
  G.SquadTraits = null; // isolate unique-item effects
  // Recruit 4 squad members: idx 0, 1, 2, 3
  const m0 = G.Squad.recruit(1, null, 1);
  const m1 = G.Squad.recruit(4, null, 1);
  const m2 = G.Squad.recruit(7, null, 1);
  const m3 = G.Squad.recruit(25, null, 1);
  const members = [m0, m1, m2, m3];
  G.Squad.refresh();

  // A01 Captain Max HP +30% (additive pool)
  const capHpAdd0 = cap.maxHpParts().add, m0HpAdd0 = m0.maxHpParts().add;
  G.Items.gain(cap, 'u_king_mirror');
  close(cap.maxHpParts().add - capHpAdd0, 0.30);
  close(m0.maxHpParts().add - m0HpAdd0, 0);

  // A11 Squad Max HP +35%
  G.Items.gain(cap, 'u_behemoth_fruit');
  close(m0.maxHpParts().add - m0HpAdd0, 0.35);

  // A02 & A10 Squad flat Atk/SpAtk = 30% of captain Atk/SpAtk
  const m0BaseAtk = m0.attackParts('atk').base;
  const m0BaseSpa = m0.attackParts('spa').base;
  G.Items.gain(cap, 'u_marshal_banner');
  G.Items.gain(cap, 'u_psy_resonance_wand');
  close(m0.attackParts('atk').base, m0BaseAtk + cap.atk * 0.30);
  close(m0.attackParts('spa').base, m0BaseSpa + cap.spa * 0.30);

  // A03 Last 3 squad members (m1, m2, m3) Def/SpDef +50%; m0 unaffected
  G.Items.gain(cap, 'u_rearguard_badge');
  close(m0.defenseParts('defense').add, 0);
  close(m1.defenseParts('defense').add, 0.50);
  close(m2.defenseParts('spdef').add, 0.50);
  close(m3.defenseParts('defense').add, 0.50);

  // A04 Squad Agility +30%, A14 Captain Agility +40% & CD speed +20%
  const m0Agi0 = m0.agilityParts().mul, capAgi0 = cap.agilityParts().mul;
  G.Items.gain(cap, 'u_gale_whistle');
  G.Items.gain(cap, 'u_captain_charm');
  close(m0.agilityParts().mul - m0Agi0, 0.30);
  close(cap.agilityParts().mul - capAgi0, 0.40);
  const testMove = G.Moves.instance('ember');
  cap.moves = [testMove]; cap.slots = [[testMove]];
  close(G.UniqueItems.cooldownSpeedBonus(cap, testMove), 0.20);

  // A15 All Stamina +45%
  const capSta0 = cap.staminaParts().add, m0Sta0 = m0.staminaParts().add;
  G.Items.gain(cap, 'u_stamina_core');
  close(cap.staminaParts().add - capSta0, 0.45);
  close(m0.staminaParts().add - m0Sta0, 0.45);

  // A13 Speed +35%, walking Atk/SpAtk +20%
  G.Items.gain(cap, 'u_tailwind_boots');
  close(cap.speedParts().add, 0.35);
  cap.walking = false;
  const capAtk0 = cap.attackParts('atk').add;
  cap.walking = true;
  close(cap.attackParts('atk').add - capAtk0, 0.20);
  cap.walking = false;

  // A12 Vanguard Armor: captain + frontmost 2 squad members (m0, m1) DR +40%; m2/m3 unaffected
  G.Items.gain(cap, 'u_vanguard_armor');
  close(G.UniqueItems.drBonus(cap), 0.40);
  close(G.UniqueItems.drBonus(m0), 0.40);
  close(G.UniqueItems.drBonus(m1), 0.40);
  close(G.UniqueItems.drBonus(m2), 0);
  close(G.UniqueItems.drBonus(m3), 0);

  // A19 Opening Barrier: battle start grants 25% max HP shield for 15s
  G.Items.gain(cap, 'u_barrier_gen');
  G.UniqueItems.beginBattle(G.Squad.actors());
  close(G.UniqueItems.state(cap).shield, cap.maxHp * 0.25);
  close(G.UniqueItems.state(m0).shield, m0.maxHp * 0.25);
  assert.equal(G.UniqueItems.absorb(cap, 10), 0);
  close(G.UniqueItems.state(cap).shield, cap.maxHp * 0.25 - 10);

  // A09 Guardian Bell: squad member drops <50% HP -> heals 30% of captain displayed Def+SpDef once per battle
  G.Items.gain(cap, 'u_guardian_bell');
  G.UniqueItems.state(m0).shield = 0; // clear shield so hurt lands
  m0.invuln = 0;
  m0.hp = m0.maxHp * 0.55;
  const expectedHeal = G.UniqueItems.displayedDefSum(cap) * 0.30;
  assert.ok(expectedHeal > 30, 'expected meaningful captain defense-scaled heal');
  m0.hurt(m0.maxHp * 0.20, null, true, { kind: 'contact' });
  assert.equal(G.UniqueItems.state(m0).guardianUsed, true);
  assert.ok(m0.hp > m0.maxHp * 0.45, 'm0 should be healed immediately upon dropping below 50% HP');

  // A20 Revival Dew: +1.5% maxHp/s regen and +25% Def/SpDef for 5s when healed
  G.Items.gain(cap, 'u_revival_dew');
  close(G.UniqueItems.flatRegenBonus(cap), cap.maxHp * 0.015);
  cap.hp = cap.maxHp * 0.5;
  cap.heal(5);
  close(cap.defenseParts('defense').add, 0.25);

  // A21 Tactical Windup: all cooldown speed +25%
  G.Items.gain(cap, 'u_tactical_windup');
  close(G.UniqueItems.cooldownSpeedBonus(cap, testMove), 0.45); // 0.20 + 0.25
  close(G.UniqueItems.cooldownSpeedBonus(m0, testMove), 0.25);

  // A22 Quick Mag: reload delay 0.5s + full PP grants +35% Agility for 3s
  G.Items.gain(cap, 'u_quick_mag');
  const ppState = G.MovePP.state(cap, testMove);
  ppState.current = 0;
  assert.equal(G.MovePP.consume(cap, testMove), false);
  close(ppState.reloadDelay, 0.5);
  ppState.reloadDelay = 0;
  ppState.current = ppState.max - 0.1;
  G.MovePP.tick(cap, 1);
  close(cap.agilityParts().mul - capAgi0, 0.40 + 0.35); // A14 + A22

  // A23 Command Seal: captain cast -> team +25% final dmg for 3s
  G.Items.gain(cap, 'u_command_seal');
  G.Items.onCast(cap, testMove);
  close(G.UniqueItems.outgoingBonus(m0, null, testMove), 0.25);
  close(G.UniqueItems.outgoingBonus(cap, null, testMove), 0.25);

  // A24 Anchor Stone: captain immune to weather/terrain slow + post-hurt +60% DR for 3s
  G.Items.gain(cap, 'u_iron_anchor_stone');
  cap.inLiquid = true;
  assert.equal(G.UniqueItems.terrainSlowImmune(cap), true);
  close(cap.speedParts().env, 1);
  G.UniqueItems.state(cap).shield = 0;
  cap.invuln = 0;
  cap.hurt(5, null, true, { kind: 'contact' });
  close(G.UniqueItems.drBonus(cap), 0.40 + 0.60); // A12 + A24

  // A06, A07, A08, A16, A17, A18
  G.Items.gain(cap, 'u_last_stand_crest');
  G.Items.gain(cap, 'u_rift_prism');
  G.Items.gain(cap, 'u_weather_compass');
  G.Items.gain(cap, 'u_precision_scope');
  G.Items.gain(cap, 'u_weakness_lens');
  G.Items.gain(cap, 'u_shield_breaker');

  ppState.current = 1;
  close(G.UniqueItems.critBonus(cap, testMove), 0.50); // A16 0.20 + A06 0.30
  close(G.UniqueItems.critDamage(cap), 0.75);
  G.Weather.current = { kind: 'rain' };
  close(G.UniqueItems.penetration(cap, null, testMove), 0.15);
  const foe = s.enemy(); foe.burn = 1;
  close(G.UniqueItems.outgoingBonus(cap, foe, testMove), 0.25 + 0.35); // A23 + A17
  close(G.UniqueItems.shieldShredFactor(cap), 1.6);
  assert.equal(members.length, 4);
});

test('4. All 15 skill kinds unique items S01–S74 modify resolveMove, cooldowns, and combat hooks', () => {
  const { s, G, cap } = setup();
  const sampleMove = (kind, extra = {}) => ({
    id: 'test_' + kind, kind, type: 'fire', damageClass: 'special',
    dmg: 20, cd: 2, baseCd: 2, count: 2, pierce: 0, speed: 200,
    size: 8, life: 1, radius: 100, width: 24, arc: 1.0, dur: 4,
    rate: 0.6, range: 300, knock: 20, amount: 0.2, stacks: 2,
    ...extra
  });

  // Projectile S01–S07
  for (const id of ['u_pierce_arrow','u_heavy_powder','u_rapid_trigger','u_split_barrel','u_long_tailfin','u_rail_accel','u_giant_mold']) G.Items.gain(cap, id);
  let m = G.Combat.resolveMove(cap, sampleMove('projectile'));
  assert.equal(m.pierce, 2); close(m.dmg, 30); assert.equal(m.count, 4);
  close(m.life, 1.6); close(m.speed, 320); close(m.size, 12);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.35);

  // Cone S08–S13
  for (const id of ['u_wide_nozzle','u_blaze_canister','u_turbo_blower','u_multi_shower','u_long_shroud','u_wind_buckshot']) G.Items.gain(cap, id);
  m = G.Combat.resolveMove(cap, sampleMove('cone'));
  close(m.arc, 1.0 + Math.PI / 3); close(m.dmg, 30); assert.equal(m.count, 6);
  close(m.life, 1.5); assert.equal(m.pierce, 2); close(m.size, 8 * 1.35);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.35);

  // Boomerang S14–S18
  for (const id of ['u_aero_wing','u_serrated_edge','u_dual_quiver','u_long_tether','u_heavy_flywheel']) G.Items.gain(cap, id);
  m = G.Combat.resolveMove(cap, sampleMove('boomerang'));
  close(m.speed, 300); close(m.dmg, 30); assert.equal(m.count, 3);
  close(m.radius, 150); close(m.size, 12);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.25);
  close(G.UniqueItems.outgoingBonus(cap, null, { kind: 'boomerang', leaderReturning: true }), 0.25);
  let foe = s.enemy();
  G.UniqueItems.onHit(cap, foe, { kind: 'boomerang' }, 50, false);
  close(foe.slow, 0.25);

  // Melee S19–S23
  for (const id of ['u_spirit_wristband','u_iron_gauntlet','u_polearm_blade','u_combo_wrap','u_vamp_fang']) G.Items.gain(cap, id);
  const meleeM = sampleMove('melee'); cap.moves = [meleeM]; cap.slots = [[meleeM]];
  m = G.Combat.resolveMove(cap, meleeM);
  close(m.dmg, 30); close(m.radius, 145); close(m.arc, 1.0 + Math.PI / 4); close(m.knock, 30);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.35);
  cap.hp = cap.maxHp * 0.5;
  G.MovePP.state(cap, meleeM).current = 1;
  s.Math.random = () => 0.01;
  G.UniqueItems.onHit(cap, foe, { id: meleeM.id, kind: 'melee' }, 100, true);
  close(G.MovePP.state(cap, meleeM).current, 2);
  close(cap.hp, cap.maxHp * 0.5 + 8);

  // Dash S24–S28
  for (const id of ['u_siege_horn','u_dozer_blade','u_nitro_boots','u_raid_aegis','u_shock_spur']) G.Items.gain(cap, id);
  m = G.Combat.resolveMove(cap, sampleMove('dash'));
  close(m.dmg, 30); close(m.width, 24 * 1.6); close(m.radius, 130);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.40);
  close(G.UniqueItems.critBonus(cap, m), 0.20);
  cap.dashGuardT = 0; cap.grantDashGuard(1.0); close(cap.dashGuardT, 0.55);
  G.UniqueItems.onDashEnd(cap); close(G.UniqueItems.state(cap).shield, cap.maxHp * 0.10);
  foe = s.enemy(); G.UniqueItems.onHit(cap, foe, { kind: 'dash' }, 50, false); close(foe.classStunT, 0.6);

  // Beam S29–S33
  for (const id of ['u_beam_expander','u_focus_prism','u_tele_mirror','u_super_cap','u_melt_core']) G.Items.gain(cap, id);
  m = G.Combat.resolveMove(cap, sampleMove('beam'));
  close(m.width, 36); close(m.dmg, 30); close(m.radius, 150); assert.equal(m.phaseWalls, true);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.35);
  close(G.UniqueItems.penetration(cap, null, { kind: 'beam' }), 0.25);

  // Chain S34–S38
  for (const id of ['u_multi_coil','u_arc_rod','u_lightning_rod','u_hf_relay','u_numb_electrode']) G.Items.gain(cap, id);
  m = G.Combat.resolveMove(cap, sampleMove('chain'));
  assert.equal(m.count, 5); close(m.dmg, 30); close(m.radius, 160); assert.equal(m.noChainDecay, true);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.35);
  foe = s.enemy(); G.UniqueItems.onHit(cap, foe, { kind: 'chain' }, 30, false); close(foe.slow, 0.20);

  // Meteor S39–S43
  for (const id of ['u_star_shard','u_shock_amp','u_starfall_dial','u_gravity_anchor','u_astral_hourglass']) G.Items.gain(cap, id);
  m = G.Combat.resolveMove(cap, sampleMove('meteor'));
  close(m.dmg, 30); close(m.radius, 150); assert.equal(m.count, 4); close(m.delay, 0.65);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.35);

  // Trail S44–S47
  for (const id of ['u_slime_jar','u_acid_solvent','u_slow_gel','u_spill_bucket']) G.Items.gain(cap, id);
  const trailM = sampleMove('trail');
  m = G.Combat.resolveMove(cap, trailM);
  close(m.dmg, 30); close(m.dur, 7); close(m.radius, 150);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.30);
  assert.equal(G.MovePP.max(cap, trailM), 3); // 2 base + 1 S47
  foe = s.enemy(); G.UniqueItems.onHit(cap, foe, { kind: 'trail' }, 30, false); close(foe.slow, 0.30);

  // Nova S48–S52
  for (const id of ['u_nova_accel_ring','u_supernova_core','u_starburst_core','u_pulse_pacer','u_nebula_sphere']) G.Items.gain(cap, id);
  const novaM = sampleMove('nova', { count: 2, radius: 80 });
  m = G.Combat.resolveMove(cap, novaM);
  close(m.dmg, 30); assert.equal(m.count, 4); close(m.radius, 120);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.35);
  close(G.UniqueItems.bloomMarkBonus(cap, m), 0.40);
  close(G.UniqueItems.bloomSplashMul(cap, m), 1.5);
  assert.equal(G.MovePP.max(cap, novaM), 7); // 5 base + 2 S52

  // Aura S53–S56
  for (const id of ['u_echo_ring','u_flame_domain','u_hf_chime','u_siphon_censer']) G.Items.gain(cap, id);
  m = G.Combat.resolveMove(cap, sampleMove('aura', { radius: 240 }));
  close(m.radius, 348); assert.equal(m.extraAuraMarks, 2); close(m.dmg, 30);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.40);
  close(G.UniqueItems.bloomMarkBonus(cap, m), 0.30);
  cap.hp = cap.maxHp * 0.5;
  foe = s.enemy(); G.UniqueItems.onHit(cap, foe, { kind: 'aura' }, 30, false);
  close(foe.slow, 0.25); close(cap.hp, cap.maxHp * 0.52);

  // Orbit S57–S61
  for (const id of ['u_orbit_catapult','u_satellite_core','u_orbit_ring_plus','u_wide_orrery','u_turbo_gyro']) G.Items.gain(cap, id);
  m = G.Combat.resolveMove(cap, sampleMove('orbit'));
  close(m.dmg, 30); assert.equal(m.count, 4); close(m.radius, 145); close(m.size, 8 * 1.35); close(m.speed, 320);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.25);
  close(G.UniqueItems.outgoingBonus(cap, null, { kind: 'orbit', bondOrbitShot: true }), 0.50);

  // Mine S62–S66
  for (const id of ['u_concussion_fuse','u_he_mine_core','u_cluster_pouch','u_frag_casing','u_instant_trigger']) G.Items.gain(cap, id);
  m = G.Combat.resolveMove(cap, sampleMove('mine'));
  close(m.dmg, 30); assert.equal(m.count, 4); close(m.radius, 150); close(m.dur, 6);
  close(G.UniqueItems.mineArmFactor(cap), 0.5);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.35);
  foe = s.enemy(); G.UniqueItems.onHit(cap, foe, { kind: 'mine' }, 30, false); close(foe.classStunT, 1.0);
  const boss = s.enemy(); boss.boss = true; G.UniqueItems.onHit(cap, boss, { kind: 'mine' }, 30, false); close(boss.classStunT, 0.5);

  // Turret S67–S71
  for (const id of ['u_scatter_muzzle','u_heavy_barrel','u_rapid_belt','u_sapper_kit','u_twin_radar']) G.Items.gain(cap, id);
  m = G.Combat.resolveMove(cap, sampleMove('turret'));
  close(m.dmg, 30); close(m.rate, 0.4); assert.equal(m.count, 3); close(m.dur, 6);
  close(m.range, 420); assert.equal(m.bondTargets, 2);
  s.Math.random = () => 0.1; assert.equal(G.UniqueItems.turretScatter(cap), true);
  s.Math.random = () => 0.5; assert.equal(G.UniqueItems.turretScatter(cap), false);

  // Buff S72–S74
  for (const id of ['u_potent_horn','u_lasting_sachet','u_resonance_baton']) G.Items.gain(cap, id);
  m = G.Combat.resolveMove(cap, sampleMove('buff'));
  close(m.amount, 0.3); close(m.dur, 6.4); assert.equal(m.stacks, 4);
  close(G.UniqueItems.cooldownSpeedBonus(cap, m), 0.35);
  G.MovePP.state(cap, meleeM).current = 1;
  G.UniqueItems.onBuffApplied(cap, [cap]);
  close(G.MovePP.state(cap, meleeM).current, 2);
});

test('Formation DR follows actual slots, not compressed deployment order',()=>{
  const {G,cap}=setup();
  G.SquadTraits=null; // fixture omits the full trait catalog
  const a=G.Squad.recruit(1),b=G.Squad.recruit(4);
  close(G.Squad.slotReduction(cap),0);
  close(G.Squad.slotReduction(a),.25);
  close(G.Squad.slotReduction(b),.30);
  G.Squad.bench(a);
  close(G.Squad.slotReduction(a),0);
  close(G.Squad.slotReduction(b),.30);
  for(let i=0;i<9;i++){
    G.Squad.place(b,i);
    close(G.Squad.slotReduction(b),Math.min(.6,.25+.05*i));
  }
});

test('Frontline items protect melee and dash users with individual cooldowns',()=>{
  const {G,cap}=setup(),u=G.UniqueItems;
  for(const id of ['breach_plate','last_stand','parry_wrap','field_gauze','second_wind'])assert.ok(G.Items.gain(cap,'u_'+id));
  const m=G.Moves.instance('tackle');cap.moves=[m];cap.slots=[[m]];cap.active=0;
  u.beginBattle([cap]);close(u.state(cap).shield,cap.maxHp*.45);
  u.tick(cap,12);close(u.state(cap).shield,0);
  cap.hp=cap.maxHp*.4;close(u.drBonus(cap),.6);
  u.onCast(cap,{kind:'dash'});close(u.drBonus(cap),1.05);
  u.tick(cap,2);close(u.drBonus(cap),.6);
  const hp=cap.hp;
  u.onHit(cap,{},m,10,false);u.onHit(cap,{},m,10,false);close(cap.hp,hp+8);
  u.tick(cap,1);u.onHit(cap,{},{kind:'dash'},10,false);close(cap.hp,hp+16);
  cap.hp=cap.maxHp*.1;u.afterHurt(cap,5);u.afterHurt(cap,5);close(cap.hp,cap.maxHp*.3);
  cap.slots=[[G.Moves.instance('ember')]];close(u.drBonus(cap),0);
});

test('Summon crowd items split mine rings and only splash once on piercing shots',()=>{
  const {G,cap,s}=setup();
  for(const id of ['bore_tip','shell_cap','tripwire','shard_belt','swarm_scope'])assert.ok(G.Items.gain(cap,'u_'+id));
  const base={type:'normal',dmg:10,cd:2,count:1,radius:50,dur:5,pierce:0,damageClass:'physical'};
  const mine=G.Combat.resolveMove(cap,{...base,id:'spikes',kind:'mine'});
  const gun=G.Combat.resolveMove(cap,{...base,id:'gun',kind:'turret'});
  assert.equal(gun.pierce,2);assert.ok(gun.shellSplash&&mine.shardRing&&mine.wideTrigger);
  const targets=[30,47,75,200].map((x,id)=>Object.assign(s.enemy(),{x,y:0,r:2,id:id+1,hits:[],hurt(n){this.hits.push(n);return n;}}));
  G.EnemyMgr.queryCircle=(x,y,r)=>targets.filter(t=>Math.hypot(t.x-x,t.y-y)<=t.r+r);
  cap.x=-500;cap.y=0;cap.onDealt=()=>{};
  close(G.UniqueItems.outgoingBonus(cap,targets[0],gun),.5);
  close(G.UniqueItems.outgoingBonus(cap,targets[3],mine),0);
  close(G.UniqueItems.outgoingBonus(cap,targets[0],{kind:'melee'}),0);
  G.Combat.deployMines(cap,mine,0,0);
  G.Combat.updateFields(2.1);
  assert.deepEqual(targets.map(t=>t.hits.length),[1,1,1,0]);
  for(const t of targets)t.hits=[];
  G.Projectiles.spawn({owner:cap,specMove:gun,moveKind:'turret',hits:new Set(),mtype:'normal',dmg:10,pierce:2,x:48,px:20,y:0,py:0,r:2,color:'#fff'});
  G.Combat.resolve(.01,cap,1);
  assert.deepEqual(targets.map(t=>t.hits.length),[1,2,1,0]);
});
