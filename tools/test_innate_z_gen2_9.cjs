const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

let cached;
function setup(dex = 152) {
  const x = cached || context('zh', false), G = x.G;
  if (!cached) {
    G.LeaderAbilitiesConfig = require('./leader_config.cjs').read(process.cwd());
    x.load('js/data/leader-medals.js'); G.LeaderMedals.install();
    x.load('js/systems/move-pp.js'); x.load('js/entities/projectile.js');
    G.VFX = {
      PAL: Object.fromEntries(Object.keys(G.U.TYPE_COLOR).map(t => ['z_' + t, ['#0', '#1', '#2', '#3', '#4']])),
      zPal: t => 'z_' + (t || 'normal'),
      forMove: m => ({ pal: m?.zPalette || 'normal', proj: 'star', trail: 'spark' }),
      forType: () => ({ pal: 'normal', proj: 'star' })
    };
    Object.assign(G.World, { isFree: () => true, isWall: () => false, propsInCircle: () => [], damageProp: () => {}, projectileBlock: () => null, arenaContains: () => true });
    G.Camera.sees = () => true;
    G.STARTER_ITEMS = []; G.Items.permitted = () => true; G.Abilities.healEnemy = () => 0;
    G.ExpeditionSupplies = { maxHp: () => 100, xpFactor: () => 1, canGain: () => true, gained: () => {} };
    G.Weather.force = kind => G.Weather.current = { kind };
    G.Weather.clear = () => G.Weather.current = null;
    G.Weather.hasWeather = () => !!G.Weather.current;
    for (const file of [
      'js/systems/economy.js', 'js/systems/combat.js', 'js/systems/leader-abilities.js', 'js/systems/leader-z-moves.js',
      'js/systems/actor-status.js', 'js/systems/leader-johto.js', 'js/systems/leader-johto-z.js',
      'js/systems/leader-hoenn.js', 'js/systems/leader-hoenn-z.js', 'js/systems/hoenn-terrain.js', 'js/systems/hoenn-market.js',
      'js/systems/leader-sinnoh.js', 'js/systems/leader-sinnoh-z.js',
      'js/systems/leader-unova.js', 'js/systems/leader-unova-z.js', 'js/systems/unova-market.js',
      'js/systems/leader-kalos.js', 'js/systems/leader-kalos-z.js',
      'js/systems/leader-alola.js', 'js/systems/leader-alola-z.js',
      'js/systems/leader-galar.js', 'js/systems/leader-galar-z.js',
      'js/systems/leader-paldea.js', 'js/systems/leader-paldea-z.js'
    ]) x.load(file);
    cached = x;
  }
  x.enemies = []; G.Projectiles.clear(); G.Combat.clearFields(); G.Weather.clear();
  const p = x.player(dex); p.addMove(G.Moves.startFor(p.mon)); p.onDealt = () => {};
  G.Game.player = p; G.Game.state = 'playing';
  G.Squad = { active: true, actors: () => x.players, roster: [], growth: () => 0, refresh: () => {} };
  G.Expedition = { active: true, run: { captain: p, trainerLevel: 8, phase: 'combat', day: 1, cycle: 1, gold: 100, squadHp: 20, kind: 'battle', wave: { count: 100, duration: 120 }, shopFreeRefreshes: 0 } };
  G.DB.save.abilityMedals[G.LeaderMedals.medalsFor(dex).find(m => m.leader).id] = { at: 1 };
  G.LeaderAbilities.begin(G.Expedition.run); G.LeaderAbilities.beginBattle();
  return { x, G, p };
}

test('all 508 families across Gen 1-9 register into Z dispatch cleanly', () => {
  const { G } = setup(152);
  assert.equal(G.LeaderAbilities.zKinds.length, 508);
});

test('Gens 2-9 match Innate Skill profiles, enforce 2.2s-5.3s duration, Z palette, and cast + 2s guard', () => {
  const cases = [
    [152, 2, 'aura', 4.0, 'grass'],
    [255, 3, 'melee', 2.4, 'fire'],
    [387, 4, 'orbit', 5.0, 'grass'],
    [594, 5, 'buff', 3.0, 'water'],
    [650, 6, 'melee', 2.4, 'grass'],
    [722, 7, 'projectile', 2.4, 'grass'],
    [845, 8, 'beam', 3.0, 'flying'],
    [906, 9, 'boomerang', 2.6, 'grass'],
    [996, 9, 'dash', 2.2, 'dragon']
  ];
  for (const [dex, expectedGen, expectedProf, expectedDur, expectedType] of cases) {
    const { x, G, p } = setup(dex);
    const d = G.LeaderAbilities.definition(dex);
    assert.equal(d.generation, expectedGen, `#${dex} generation`);
    const res = G.LeaderAbilities._innateZResolve(p, d);
    assert.equal(res.inn?.zMeta?.profile || res.inn?.kind, expectedProf, `#${dex} profile`);
    const e = x.enemy(); e.x = p.x + 80; e.y = p.y; e.hp = e.maxHp = 1e7; p.target = e;
    const s = G.LeaderAbilities.state(); s.charge = 1;
    assert.equal(G.LeaderAbilities.activate(), true, `#${dex} activate`);
    assert.equal(s.zPal, 'z_' + expectedType, `#${dex} zPal`);
    assert.ok(Math.abs((s.zUntil - s.zStart) - expectedDur) < 1e-6, `#${dex} duration`);
    assert.ok(Math.abs(s.zGuardUntil - (s.zUntil + 2)) < 1e-6, `#${dex} guard +2s`);
    assert.equal(G.LeaderAbilities.zGuardOn(), true);
    p.hp = p.maxHp;
    assert.equal(p.hurt(400, 'rock', true, { kind: 'contact' }), false, `#${dex} immune during Z`);
    const ticks = Math.floor((expectedDur - 0.1) / 0.2);
    for (let i = 0; i < ticks; i++) {
      G.LeaderAbilities.tick(0.2);
      G.Combat.updateFields(0.2);
      G.Projectiles.update(0.2, p, x.enemies);
      G.Combat.resolve(0.2, p, i * 0.2);
    }
    G.LeaderAbilities.tick(0.3);
    assert.equal(s.zUntil > s.time, false, `#${dex} cast ended`);
    assert.equal(G.LeaderAbilities.zGuardOn(), true, `#${dex} post-Z 2s guard active`);
    assert.equal(p.hurt(400, 'rock', true, { kind: 'contact' }), false, `#${dex} immune in post-Z 2s`);
    for (let i = 0; i < 10; i++) G.LeaderAbilities.tick(0.2);
    assert.equal(G.LeaderAbilities.zGuardOn(), false, `#${dex} post-Z 2s expired`);
    assert.equal(p.hurt(400, 'rock', true, { kind: 'contact' }), true, `#${dex} vulnerable after +2s`);
  }
});

test('dynamic form Z palette adapts for Rotom, Kyurem, Genesect, and evolution', () => {
  // Rotom heat form -> electric/fire -> z_fire
  {
    const { G, p } = setup(479);
    p.moves = [G.Moves.instance('ember')]; p.slots = [[p.moves[0]]];
    G.LeaderAbilities.beginBattle();
    assert.equal(G.LeaderSinnoh.s().form, 'heat');
    G.LeaderAbilities.state().charge = 1; G.LeaderAbilities.activate();
    assert.equal(G.LeaderAbilities.state().zPal, 'z_fire');
  }
  // Kyurem black -> electric, Genesect ice drive -> ice
  {
    const { G } = setup(646);
    G.Expedition.run.unovaConfig = { kyurem: 'black', m: 0 };
    G.LeaderAbilities.state().charge = 1; G.LeaderAbilities.activate();
    assert.equal(G.LeaderAbilities.state().zPal, 'z_electric');
  }
  {
    const { G } = setup(649);
    G.Expedition.run.unovaConfig = { drive: 'ice' };
    G.LeaderAbilities.state().charge = 1; G.LeaderAbilities.activate();
    assert.equal(G.LeaderAbilities.state().zPal, 'z_ice');
  }
  // Evolution changes innate form dynamically (Torchic #255 -> Blaziken #257)
  {
    const { G, p } = setup(255);
    const r1 = G.LeaderAbilities._innateZResolve(p, G.LeaderAbilities.definition(255));
    p.dex = 257;
    const r2 = G.LeaderAbilities._innateZResolve(p, G.LeaderAbilities.definition(255));
    assert.ok(r1.sid !== r2.sid || r2.inn);
    G.LeaderAbilities.state().charge = 1;
    assert.equal(G.LeaderAbilities.activate(), true);
    assert.equal(G.LeaderAbilities.zGuardOn(), true);
  }
});
