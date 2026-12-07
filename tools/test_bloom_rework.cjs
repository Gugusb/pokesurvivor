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
    'js/systems/expedition-damage.js',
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
  G.Expedition = { run: { day: 1, phase: 'combat', trainerLevel: 6, emblems: {} } };
  const cap = s.player(6);
  G.Squad.begin(cap);
  G.Game.st.pl = cap;
  G.ExpeditionDamage.beginBattle(1);
  return { s, G, cap, fxCalls };
}

test('1. Public Nova & Aura base stats (Aura radius=480), PP=5, and growth ladders strictly match design spec', () => {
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
    close(m.radius, 480);
  }

  const n5 = G.Moves.instance('fairy-wind', 5);
  assert.equal(G.Moves.evolve(n5), true);
  assert.equal(n5.count, 6);
  assert.ok(n5.radius > 80 && n5.dmg > 18 && n5.cdSpeedBonus > 0);

  const a5 = G.Moves.instance('dazzling-gleam', 5);
  assert.equal(G.Moves.evolve(a5), true);
  assert.ok(a5.radius > 480 && a5.dmg > 21 && a5.cdSpeedBonus > 0);
});

test('2. Bloom Marks stack up to 10 (1 petal/stack), explode at 10 stacks for 200% splash, and track independently as status:bloom', () => {
  const { s, G, cap, fxCalls } = setupBloom();
  const m = G.Moves.instance('fairy-wind', 1); // dmg=18, cd=1.2, radius=80, count=2
  cap.moves = [m]; cap.slots = [[m]]; cap.active = 0;
  cap.x = 0; cap.y = 0;
  cap.baseAtk = 1; cap.baseSpa = 1;

  G.Combat.clearFields();
  s.enemies.length = 0;
  const e1 = s.enemy(); e1.x = 100; e1.y = 0; e1.maxHp = e1.hp = 50000; e1.defense = 1; e1.spdef = 1; e1.types = ['normal'];
  const bystander = s.enemy(); bystander.x = 140; bystander.y = 0; bystander.maxHp = bystander.hp = 50000; bystander.defense = 1; bystander.spdef = 1; bystander.types = ['normal'];
  cap.target = e1;

  // Casts 1..9: stack 1 -> 9 on e1, zero explosions yet
  let singleWaveDmg = 0;
  for (let c = 1; c <= 9; c++) {
    bystander.x = 500; // keep bystander away during first 9 casts so only e1 gets targeted
    G.MovePP.restore(cap, [m]);
    m.t = 0;
    const hpBefore = e1.hp;
    G.Combat.tick(0.01, cap, c * 2);
    G.Combat.updateFields(0.36);
    if (c === 1) singleWaveDmg = hpBefore - e1.hp;
    assert.equal(e1.bloomMarks, c, `After cast ${c}, e1 has ${c} stacks`);
    assert.equal(fxCalls.blooms.length, 0, 'No explosion before 10 stacks');
  }
  assert.ok(singleWaveDmg > 0);

  // Cast 10: bring bystander within 50px of e1 (< 72px splashRadius), push e1 to 10 stacks -> explodes!
  bystander.x = 150; bystander.hp = 50000;
  const e1HpBefore10 = e1.hp;
  G.MovePP.restore(cap, [m]);
  m.t = 0;
  G.Combat.tick(0.01, cap, 25);
  G.Combat.updateFields(0.36);

  assert.equal(e1.bloomMarks, 0, 'All 10 stacks consumed on explosion');
  assert.equal(fxCalls.blooms.length, 1, 'Flower burst VFX fired at 10 stacks');

  // e1 took 2 overlapping waves (from e1 & bystander) + 200% Bloom explosion splash!
  // Let's verify ExpeditionDamage separated status:bloom cleanly:
  const rows = G.ExpeditionDamage.snapshot('battle');
  const bloomRow = rows.find(r => r.id === 'status:bloom');
  const capRow = rows.find(r => r.kind === 'pokemon');
  assert.ok(bloomRow, 'Bloom explosion damage gets its own status:bloom row');
  // 2 targets in splash radius (e1 + bystander), each took 200% of singleWaveDmg
  const expectedBloomTotal = Math.round(singleWaveDmg * 2) * 2;
  assert.ok(Math.abs(bloomRow.damage - expectedBloomTotal) <= 4, `expected bloom damage ~${expectedBloomTotal}, got ${bloomRow.damage}`);
  // Pokemon row only counts direct wave hits (9 on e1 + 2 on e1 + 2 on bystander = 13 wave hits), NOT bloom explosion!
  assert.ok(Math.abs(capRow.damage - singleWaveDmg * 13) <= 10, `expected direct wave dmg ~${singleWaveDmg * 13}, got ${capRow.damage}`);
  assert.equal(e1HpBefore10 - e1.hp, singleWaveDmg * 2 + Math.round(singleWaveDmg * 2), 'e1 took 2 waves + 200% bloom splash');
});

test('3. Aura expands to base r=480 and adds 1 Bloom Mark stack to at most 6 foes in 80%–100% outer ring', () => {
  const { s, G, cap } = setupBloom();
  const m = G.Moves.instance('dazzling-gleam', 1); // dmg=21, cd=2.0, radius=480
  cap.moves = [m]; cap.slots = [[m]]; cap.active = 0;
  cap.x = 0; cap.y = 0;

  G.Combat.clearFields();
  s.enemies.length = 0;
  // Inner enemy at d=200 (< 80% of 480 = 384) -> NOT marked
  const inner = s.enemy(); inner.x = 200; inner.y = 0; inner.maxHp = inner.hp = 10000; inner.defense = 1; inner.spdef = 1; inner.types = ['normal'];

  // 8 enemies in 80%–100% outer ring (d=420) -> at most 6 get marked
  const outers = [];
  for (let i = 0; i < 8; i++) {
    const o = s.enemy();
    const ang = (i / 8) * Math.PI * 2;
    o.x = Math.cos(ang) * 420; o.y = Math.sin(ang) * 420;
    o.maxHp = o.hp = 10000; o.defense = 1; o.spdef = 1; o.types = ['normal'];
    outers.push(o);
  }

  m.t = 0;
  G.Combat.tick(0.01, cap, 1);
  assert.equal(G.Combat.fieldCount, 1);
  G.Combat.updateFields(0.35);
  G.Combat.updateFields(0.35);
  assert.equal(G.Combat.fieldCount, 0);

  assert.equal(inner.bloomMarks, 0, 'Inner enemy (<80% radius) is NOT marked');
  assert.equal(outers.filter(o => o.bloomMarks === 1).length, 6, 'Aura marks at most 6 enemies in 80%-100% outer ring');
});

test('4. Bloom Class Bond Tier 1 adds +80%/150%/250% to 200% base; Tier 2 stuns main target 2s (1s Boss) and distributes 6 stacks nearby', () => {
  const { s, G, cap, fxCalls } = setupBloom();
  G.Squad.syncTrainer(6);
  const bloomDex = [1, 10, 39, 50, 54];
  for (let i = 0; i < 3; i++) G.Squad.recruit(bloomDex[i], null, 1);
  G.SquadBonds.refresh();

  assert.equal(G.SquadBonds.state('bloom').tier, 3);
  assert.equal(G.SquadBonds.bloomTier2(), false);
  G.SquadBonds.setLayer('skill', 'bloom', 0);
  close(G.SquadBonds.bloomMarkRatio(), 2.8); // 200% + 80%
  G.SquadBonds.setLayer('skill', 'bloom', 200);
  close(G.SquadBonds.bloomMarkRatio(), 3.5); // 200% + 150%
  G.SquadBonds.setLayer('skill', 'bloom', 500);
  close(G.SquadBonds.bloomMarkRatio(), 4.5); // 200% + 250%

  // Activate Tier 2 (5 distinct bloom species)
  G.Squad.recruit(bloomDex[3], null, 1);
  G.Squad.recruit(bloomDex[4], null, 1);
  G.SquadBonds.refresh();
  assert.equal(G.SquadBonds.state('bloom').tier, 5);
  assert.equal(G.SquadBonds.bloomTier2(), true);

  // Set up main target (normal enemy at 9 stacks) + 3 nearby enemies at 0 stacks (within 150px)
  G.Combat.clearFields();
  s.enemies.length = 0;
  const main = s.enemy(); main.boss = false; main.x = 120; main.y = 0; main.maxHp = main.hp = 50000; main.defense = 1; main.spdef = 1; main.types = ['normal'];
  for (let i = 0; i < 9; i++) main.applyBloomMark('#ff8bc7', 10, 12);

  const n1 = s.enemy(); n1.x = 200; n1.y = 0; n1.maxHp = n1.hp = 50000; n1.defense = 1; n1.spdef = 1; n1.types = ['normal'];
  const n2 = s.enemy(); n2.x = 120; n2.y = 80; n2.maxHp = n2.hp = 50000; n2.defense = 1; n2.spdef = 1; n2.types = ['normal'];
  const n3 = s.enemy(); n3.x = 120; n3.y = -80; n3.maxHp = n3.hp = 50000; n3.defense = 1; n3.spdef = 1; n3.types = ['normal'];

  // Single-target Nova (count=1) hits main -> 10th stack explodes!
  const m = G.Moves.instance('fairy-wind', 1);
  m.count = 1;
  cap.moves = [m]; cap.slots = [[m]]; cap.active = 0;
  cap.x = 0; cap.y = 0; cap.target = main;
  m.t = 0;
  G.Combat.tick(0.01, cap, 2);
  G.Combat.updateFields(0.36);

  assert.equal(main.bloomMarks, 0, 'Main target marks consumed');
  close(main.classStunT, 2.0, 1e-4); // Normal target stunned 2s
  const totalDistributed = n1.bloomMarks + n2.bloomMarks + n3.bloomMarks;
  assert.equal(totalDistributed, 6, 'Tier 2 Bloom Bond distributed exactly 6 stacks randomly to nearby enemies');
  assert.ok(fxCalls.arcs.length >= 1 && fxCalls.arcs.length <= 3, 'Drew bloomArc(s) to spread recipients');

  // Verify Boss gets 1s stun (2s * bossStunFactor 0.5) on 10-stack explosion
  const boss = s.enemy(); boss.boss = true; boss.x = 50; boss.y = 0; boss.maxHp = boss.hp = 50000; boss.defense = 1; boss.spdef = 1; boss.types = ['normal'];
  for (let i = 0; i < 9; i++) boss.applyBloomMark('#ff8bc7', 10, 12);
  cap.target = boss;
  G.MovePP.restore(cap, [m]);
  m.t = 0;
  G.Combat.tick(0.01, cap, 5);
  G.Combat.updateFields(0.36);
  close(boss.classStunT, 1.0, 1e-4);
});

test('5. All 43 innate Nova & 36 innate Aura skills have valid redesigned stats (innate Aura base radius doubled)', () => {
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
    assert.ok(m.dmg >= 15 && m.dmg <= 22);
    assert.ok(m.cd >= 0.9 && m.cd <= 1.35);
    assert.ok(m.radius >= 70 && m.radius <= 110);
    assert.ok(m.count >= 2 && m.count <= 3);
    const stages = G.Moves.levelsFor(m.id);
    assert.equal(stages.length, 6);
  }
  for (const m of innAura) {
    assert.equal(m.prefs.length, 3);
    for (const p of m.prefs) assert.ok(validAuraPrefs.has(p), `${m.id} invalid aura pref ${p}`);
    assert.ok(m.dmg >= 18 && m.dmg <= 26);
    assert.ok(m.cd >= 1.6 && m.cd <= 2.3);
    assert.ok(m.radius >= 450 && m.radius <= 560, `${m.id} doubled radius=${m.radius}`);
    const stages = G.Moves.levelsFor(m.id);
    assert.equal(stages.length, 6);
  }
});
