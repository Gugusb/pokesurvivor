const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { context } = require('./battle_fixture.cjs');

const ROOT = path.join(__dirname, '..');
const close = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const noop = () => {};

function setupBloom() {
  const s = context('zh', false);
  const { G } = s;
  G.EconomyConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/economy_config.json'), 'utf8'));
  const fxCalls = { blooms: [], arcs: [] };
  G.VFX = { forMove: () => ({ pal: 'fairy' }), forType: () => ({}), PAL: { fairy: ['#492262', '#68fff5', '#ff8bc7', '#fff8c9', '#ffffff'] } };
  G.FX = {
    ring: noop, burst: noop, sp: noop, spark: noop, dmgText: noop,
    drawMeteorShadow: noop, drawMeteor: noop,
    bloomBurst: (...args) => fxCalls.blooms.push(args),
    bloomArc: (...args) => fxCalls.arcs.push(args)
  };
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
    'js/data/fixed-skills.js',
    'js/data/unique-items.js',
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
    'js/systems/unique-items.js',
    'js/systems/combat.js'
  ]) s.load(f);
  G.Game.state = 'playing';
  G.Game.st = { time: 10 };
  const cap = s.player(6);
  G.Squad.begin(cap);
  G.Game.st.pl = cap;
  return { s, G, cap, fxCalls };
}

test('1. Public Nova & Aura base stats, PP=5, and growth ladders strictly match design spec', () => {
  const { G } = setupBloom();
  assert.equal(G.MovePP.baseMax({ kind: 'nova' }), 5);
  assert.equal(G.MovePP.baseMax({ kind: 'aura' }), 5);

  const pubNovas = G.Moves.PUBLIC.filter(m => m.kind === 'nova');
  const pubAuras = G.Moves.PUBLIC.filter(m => m.kind === 'aura');
  assert.equal(pubNovas.length, 18);
  assert.equal(pubAuras.length, 18);

  for (const m of pubNovas) {
    close(m.dmg, 18);
    close(m.cd, 1.2);
    close(m.radius, 80);
    assert.equal(m.count, 2);
    assert.equal(m.speed, undefined);
    assert.equal(m.pierce, undefined);
    assert.equal(m.life, undefined);
    assert.equal(m.size, undefined);
  }
  for (const m of pubAuras) {
    close(m.dmg, 21);
    close(m.cd, 2.0);
    close(m.radius, 240);
  }

  // Verify Nova & Aura Lv5 + Evo growth uses only dmg/cd/radius/count (nova) and dmg/cd/radius (aura)
  const n5 = G.Moves.instance('fairy-wind', 5);
  assert.equal(G.Moves.evolve(n5), true);
  assert.equal(n5.count, 6); // 2 + 1 + 1 + 2
  assert.ok(n5.radius > 80);
  assert.ok(n5.dmg > 18);
  assert.ok(n5.cdSpeedBonus > 0);

  const a5 = G.Moves.instance('dazzling-gleam', 5);
  assert.equal(G.Moves.evolve(a5), true);
  assert.ok(a5.radius > 240);
  assert.ok(a5.dmg > 21);
  assert.ok(a5.cdSpeedBonus > 0);
});

test('2. Nova blooms medium waves at nearby targets feet, detonates existing Bloom Marks (+50% splash), then marks primary targets', () => {
  const { s, G, cap, fxCalls } = setupBloom();
  const m = G.Moves.instance('fairy-wind', 1); // dmg=18, cd=1.2, radius=80, count=2
  cap.moves = [m]; cap.slots = [[m]]; cap.active = 0;
  cap.x = 0; cap.y = 0;
  cap.baseAtk = 1; cap.baseSpa = 1;

  G.Combat.clearFields();
  s.enemies.length = 0;
  const e1 = s.enemy(); e1.x = 100; e1.y = 0; e1.maxHp = e1.hp = 10000; e1.defense = 1; e1.spdef = 1; e1.types = ['normal'];
  const e2 = s.enemy(); e2.x = 220; e2.y = 0; e2.maxHp = e2.hp = 10000; e2.defense = 1; e2.spdef = 1; e2.types = ['normal'];
  const e3 = s.enemy(); e3.x = 340; e3.y = 0; e3.maxHp = e3.hp = 10000; e3.defense = 1; e3.spdef = 1; e3.types = ['normal'];
  cap.target = e1;
  m.t = 0;

  // Cast 1: neither e1 nor e2 has a mark -> spawns 2 waves at e1 & e2, deals direct wave damage, marks e1 & e2 AFTER wave completes (no self-detonation)
  G.Combat.tick(0.01, cap, 1);
  assert.equal(G.Combat.fieldCount, 2, 'Nova selects count=2 nearest targets');
  G.Combat.updateFields(0.36);
  assert.equal(G.Combat.fieldCount, 0);
  assert.equal(fxCalls.blooms.length, 0, 'No Bloom Mark detonation on first cast');
  assert.equal(e1.bloomMarks, 1, 'Primary target e1 receives Bloom Mark after wave');
  assert.equal(e2.bloomMarks, 1, 'Primary target e2 receives Bloom Mark after wave');
  assert.equal(e3.bloomMarks, 0, 'Non-primary e3 does not receive Bloom Mark');
  const firstHitDmg = 10000 - e1.hp;
  assert.ok(firstHitDmg > 0);

  // Cast 2: e1 already has a mark; move e2 far away so e1 only takes its own wave + its own 50% Bloom Mark splash
  e2.x = 500; e3.x = 520;
  const hpBefore2 = e1.hp;
  m.t = 0;
  G.Combat.tick(0.01, cap, 3);
  G.Combat.updateFields(0.36);
  assert.equal(fxCalls.blooms.length, 1, 'Detonated e1 Bloom Mark with flower burst VFX');
  const secondCastDmg = hpBefore2 - e1.hp;
  // Direct wave (1x) + Bloom Mark splash (0.5x) = 1.5x firstHitDmg
  assert.ok(Math.abs(secondCastDmg - Math.round(firstHitDmg * 1.5)) <= 2, `expected ~${Math.round(firstHitDmg * 1.5)}, got ${secondCastDmg}`);
  assert.equal(e1.bloomMarks, 1, 'Old mark consumed, then primary target e1 receives fresh Bloom Mark');
});

test('3. Aura expands outward to r=240, detonates Bloom Marks, and marks at most 3 foes in 80%–100% outer ring', () => {
  const { s, G, cap, fxCalls } = setupBloom();
  const m = G.Moves.instance('dazzling-gleam', 1); // dmg=21, cd=2.0, radius=240
  cap.moves = [m]; cap.slots = [[m]]; cap.active = 0;
  cap.x = 0; cap.y = 0;

  G.Combat.clearFields();
  s.enemies.length = 0;
  // Inner enemy at d=80 (< 80% of 240 = 192) -> should NOT be marked by Aura!
  const inner = s.enemy(); inner.x = 80; inner.y = 0; inner.maxHp = inner.hp = 10000; inner.defense = 1; inner.spdef = 1; inner.types = ['normal'];
  // Pre-marked inner enemy at d=100 -> should detonate its mark and end with 0 marks!
  const markedInner = s.enemy(); markedInner.x = 100; markedInner.y = 0; markedInner.maxHp = markedInner.hp = 10000; markedInner.defense = 1; markedInner.spdef = 1; markedInner.types = ['normal'];
  markedInner.applyBloomMark('#ff8bc7', 1, 10);

  // 5 enemies in the 80%–100% outer ring (d = 200..235) -> at most 3 get marked!
  const outers = [];
  for (let i = 0; i < 5; i++) {
    const o = s.enemy();
    const ang = (i / 5) * Math.PI * 2;
    o.x = Math.cos(ang) * 215; o.y = Math.sin(ang) * 215;
    o.maxHp = o.hp = 10000; o.defense = 1; o.spdef = 1; o.types = ['normal'];
    outers.push(o);
  }

  m.t = 0;
  G.Combat.tick(0.01, cap, 1);
  assert.equal(G.Combat.fieldCount, 1);
  G.Combat.updateFields(0.26);
  G.Combat.updateFields(0.30);
  assert.equal(G.Combat.fieldCount, 0);

  assert.equal(fxCalls.blooms.length, 1, 'Detonated pre-marked inner enemy');
  assert.equal(inner.bloomMarks, 0, 'Inner enemy (<80% radius) is NOT marked');
  assert.equal(markedInner.bloomMarks, 0, 'Marked inner enemy consumed its mark and was not re-marked');
  const markedOuterCount = outers.filter(o => o.bloomMarks === 1).length;
  assert.equal(markedOuterCount, 3, 'Aura marks at most 3 enemies in 80%-100% outer ring');
});

test('4. Bloom Class Bond Tier 1 scales mark splash to 80%/150%/250% and Tier 2 spreads on consume + allows 5 stacks on Boss', () => {
  const { s, G, cap, fxCalls } = setupBloom();
  // Recruit 5 distinct bloom-skill species (innate aura/nova: 1=Bulbasaur, 10=Caterpie, 39=Jigglypuff, 50=Diglett, 54=Psyduck)
  G.Expedition = { run: { day: 1, phase: 'combat', trainerLevel: 6, emblems: {} } };
  G.Squad.syncTrainer(6);
  const bloomDex = [1, 10, 39, 50, 54];
  for (let i = 0; i < 3; i++) G.Squad.recruit(bloomDex[i], null, 1);
  G.SquadBonds.refresh();

  assert.equal(G.SquadBonds.state('bloom').tier, 3, '3 distinct bloom species activate Tier 1');
  assert.equal(G.SquadBonds.bloomTier2(), false);
  G.SquadBonds.setLayer('skill', 'bloom', 0);
  close(G.SquadBonds.bloomMarkRatio(), 0.8);
  G.SquadBonds.setLayer('skill', 'bloom', 200);
  close(G.SquadBonds.bloomMarkRatio(), 1.5);
  G.SquadBonds.setLayer('skill', 'bloom', 500);
  close(G.SquadBonds.bloomMarkRatio(), 2.5);

  // Activate Tier 2 (5 distinct bloom species)
  G.Squad.recruit(bloomDex[3], null, 1);
  G.Squad.recruit(bloomDex[4], null, 1);
  G.SquadBonds.refresh();
  assert.equal(G.SquadBonds.state('bloom').tier, 5, '5 distinct bloom species activate Tier 2');
  assert.equal(G.SquadBonds.bloomTier2(), true);

  // Boss can stack up to 5 Bloom Marks; normal mob stays capped at 1
  const boss = s.enemy(); boss.boss = true; boss.x = 120; boss.y = 0; boss.maxHp = boss.hp = 50000; boss.defense = 1; boss.spdef = 1; boss.types = ['normal'];
  const mob = s.enemy(); mob.boss = false; mob.x = 190; mob.y = 0; mob.maxHp = mob.hp = 50000; mob.defense = 1; mob.spdef = 1; mob.types = ['normal'];
  for (let i = 0; i < 8; i++) {
    boss.applyBloomMark('#ff8bc7', G.SquadBonds.bloomMaxMarks(boss), 10);
    mob.applyBloomMark('#ff8bc7', G.SquadBonds.bloomMaxMarks(mob), 10);
  }
  assert.equal(boss.bloomMarks, 5, 'Boss caps at 5 Bloom Marks under Tier 2 Bloom Bond');
  assert.equal(mob.bloomMarks, 1, 'Normal enemy still caps at 1 Bloom Mark');

  // Trigger Aura on Boss with 5 marks -> consumes 1 (down to 4), splashes at 250% (layer 500), and spreads 1 mark to nearby other enemy
  mob.bloomMarks = 0;
  G.Combat.clearFields();
  const auraM = G.Moves.instance('dazzling-gleam', 1);
  cap.moves = [auraM]; cap.slots = [[auraM]]; cap.active = 0;
  cap.x = 0; cap.y = 0;
  auraM.t = 0;
  G.Combat.tick(0.01, cap, 2);
  G.Combat.updateFields(0.6);

  assert.equal(boss.bloomMarks, 4, 'Consumed exactly 1 mark from 5-stack Boss (inner d=120 not re-marked by Aura)');
  assert.equal(fxCalls.arcs.length, 1, 'Tier 2 Bloom Bond drew flying petal arc to spread mark');
  assert.equal(mob.bloomMarks, 1, 'Nearby enemy received spread Bloom Mark on consumption');
});

test('5. All 43 innate Nova & 36 innate Aura skills are redesigned with valid growth axes and clean Lv1..Evo progression', () => {
  const { G } = setupBloom();
  const innNova = G.Moves.INNATE.filter(m => m.kind === 'nova');
  const innAura = G.Moves.INNATE.filter(m => m.kind === 'aura');
  assert.equal(innNova.length, 43);
  assert.equal(innAura.length, 36);

  const validNovaPrefs = new Set(['damage', 'count', 'radius', 'cd']);
  const validAuraPrefs = new Set(['damage', 'radius', 'tick', 'cd']);

  for (const m of innNova) {
    assert.equal(m.prefs.length, 3);
    for (const p of m.prefs) assert.ok(validNovaPrefs.has(p), `${m.id} invalid nova pref ${p}`);
    assert.ok(m.dmg >= 15 && m.dmg <= 22, `${m.id} dmg=${m.dmg}`);
    assert.ok(m.cd >= 0.9 && m.cd <= 1.35, `${m.id} cd=${m.cd}`);
    assert.ok(m.radius >= 70 && m.radius <= 110, `${m.id} radius=${m.radius}`);
    assert.ok(m.count >= 2 && m.count <= 3, `${m.id} count=${m.count}`);
    assert.equal(m.speed, undefined, `${m.id} should not keep obsolete speed`);
    assert.equal(m.pierce, undefined, `${m.id} should not keep obsolete pierce`);
    const stages = G.Moves.levelsFor(m.id);
    assert.equal(stages.length, 6);
    assert.ok(Number.isFinite(stages[5].params.dmg) && Number.isFinite(stages[5].params.radius));
  }
  for (const m of innAura) {
    assert.equal(m.prefs.length, 3);
    for (const p of m.prefs) assert.ok(validAuraPrefs.has(p), `${m.id} invalid aura pref ${p}`);
    assert.ok(m.dmg >= 18 && m.dmg <= 26, `${m.id} dmg=${m.dmg}`);
    assert.ok(m.cd >= 1.6 && m.cd <= 2.3, `${m.id} cd=${m.cd}`);
    assert.ok(m.radius >= 220 && m.radius <= 290, `${m.id} radius=${m.radius}`);
    const stages = G.Moves.levelsFor(m.id);
    assert.equal(stages.length, 6);
    assert.ok(Number.isFinite(stages[5].params.dmg) && Number.isFinite(stages[5].params.radius));
  }
});
