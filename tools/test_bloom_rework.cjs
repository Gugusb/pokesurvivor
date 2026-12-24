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
  G.Pickups = { dropXp: noop, drop: noop };
  G.Expedition = { run: { day: 1, phase: 'combat', trainerLevel: 6, emblems: {} }, killed: noop };
  const cap = s.player(6); // Charizard
  G.Squad.begin(cap);
  G.Game.st.pl = cap;
  G.ExpeditionDamage.beginBattle(1);
  return { s, G, cap, fxCalls };
}

test('1. Public Nova and Aura apply the base damage buff with the same radius, cooldown and PP', () => {
  const { G } = setupBloom();
  assert.equal(G.MovePP.baseMax({ kind: 'nova' }), 5);
  assert.equal(G.MovePP.baseMax({ kind: 'aura' }), 5);

  const pubNovas = G.Moves.PUBLIC.filter(m => m.kind === 'nova');
  const pubAuras = G.Moves.PUBLIC.filter(m => m.kind === 'aura');
  assert.equal(pubNovas.length, 18);
  assert.equal(pubAuras.length, 18);

  for (const m of pubNovas) {
    close(m.dmg, 8);
    close(m.cd, 1.2);
    close(m.radius, 32);
    assert.equal(m.count, 2);
  }
  for (const m of pubAuras) {
    close(m.dmg, 19);
    close(m.cd, 2.0);
    close(m.radius, 480);
  }
});

test('2. 10-stack Bloom explosion deals fixed 300% of Captain Atk+SpAtk sum (even if triggered by squadmate) and tracks as status:bloom', () => {
  const { s, G, cap, fxCalls } = setupBloom();
  G.Squad.syncTrainer(6);
  // Recruit a weak 1-star squadmate to trigger the 10th stack
  const ally = G.Squad.recruit(10, null, 1);
  const m = G.Moves.instance('fairy-wind', 1); // dmg=5.4, radius=32, count=2
  m.count = 1;
  ally.moves = [m]; ally.slots = [[m]]; ally.active = 0;
  ally.x = 0; ally.y = 0;

  G.Combat.clearFields();
  s.enemies.length = 0;
  const target = s.enemy(); target.x = 60; target.y = 0; target.maxHp = target.hp = 50000; target.defense = 1; target.spdef = 1; target.types = ['normal'];
  for (let i = 0; i < 9; i++) target.applyBloomMark('#ff8bc7', 10, 12);
  ally.target = target;
  m.t = 0;

  // Disable crit randomness for exact math
  const oldRand = Math.random;
  Math.random = () => 0.99;
  try {
    G.Combat.tick(0.01, ally, 1);
    G.Combat.updateFields(0.36);
  } finally {
    Math.random = oldRand;
  }

  assert.equal(target.bloomMarks, 0, 'All 10 marks consumed on explosion');
  assert.equal(fxCalls.blooms.length, 1, 'Flower burst VFX fired');

  const expectedBloom = Math.round(G.Enemy.captainAttackSum(cap) * 3.0);
  const rows = G.ExpeditionDamage.snapshot('battle');
  const bloomRow = rows.find(r => r.id === 'status:bloom');
  assert.ok(bloomRow, 'Bloom explosion recorded under independent status:bloom row');
  assert.ok(Math.abs(bloomRow.damage - expectedBloom) <= 2, `expected ~${expectedBloom}, got ${bloomRow.damage}`);
});

test('3. Nova marks all enemies in range (up to 4) and Aura marks all enemies in range including inner foes (up to 6)', () => {
  const { s, G, cap } = setupBloom();

  // Part A: Nova with 6 enemies packed within 20px of target (radius=32) -> marks at most 4 (including primary)
  const nm = G.Moves.instance('fairy-wind', 1);
  nm.count = 1;
  cap.moves = [nm]; cap.slots = [[nm]]; cap.active = 0;
  cap.x = 0; cap.y = 0;
  G.Combat.clearFields();
  s.enemies.length = 0;
  const cluster = [];
  for (let i = 0; i < 6; i++) {
    const e = s.enemy();
    e.x = 100 + (i % 3) * 8; e.y = Math.floor(i / 3) * 8;
    e.maxHp = e.hp = 10000; e.defense = 1; e.spdef = 1; e.types = ['normal'];
    cluster.push(e);
  }
  cap.target = cluster[0];
  nm.t = 0;
  G.Combat.tick(0.01, cap, 1);
  G.Combat.updateFields(0.36);
  assert.equal(cluster.filter(e => e.bloomMarks === 1).length, 4, 'Nova marks at most 4 enemies in its range');
  assert.equal(cluster[0].bloomMarks, 1, 'Nova always prioritizes marking primary target');

  // Part B: Aura with 9 enemies spread from d=60 (inner!) to d=440 (outer!) -> marks at most 6 regardless of inner/outer!
  const am = G.Moves.instance('dazzling-gleam', 1);
  cap.moves = [am]; cap.slots = [[am]]; cap.active = 0;
  G.Combat.clearFields();
  s.enemies.length = 0;
  const foes = [];
  for (let i = 0; i < 9; i++) {
    const e = s.enemy();
    e.x = 60 + i * 45; e.y = 0;
    e.maxHp = e.hp = 10000; e.defense = 1; e.spdef = 1; e.types = ['normal'];
    foes.push(e);
  }
  am.t = 0;
  G.Combat.tick(0.01, cap, 3);
  G.Combat.updateFields(0.30);
  G.Combat.updateFields(0.35);
  assert.equal(foes.filter(e => e.bloomMarks === 1).length, 6, 'Aura marks at most 6 enemies across its entire range');
  assert.equal(foes[0].bloomMarks, 1, 'Inner enemy at d=60 is also marked by Aura');
});

test('4. Bloom Bond Tier 1 sets fixed [400%/500%/600%]; Tier 2 stuns 2s (1s Boss) and spreads 6 stacks', () => {
  const { s, G, cap, fxCalls } = setupBloom();
  G.Squad.syncTrainer(6);
  const bloomDex = [1, 10, 39, 50, 54];
  for (let i = 0; i < 3; i++) G.Squad.recruit(bloomDex[i], null, 1);
  G.SquadBonds.refresh();

  assert.equal(G.SquadBonds.state('bloom').tier, 3);
  G.SquadBonds.setLayer('skill', 'bloom', 0);
  close(G.SquadBonds.bloomMarkRatio(), 4.0);
  G.SquadBonds.setLayer('skill', 'bloom', 200);
  close(G.SquadBonds.bloomMarkRatio(), 5.0);
  G.SquadBonds.setLayer('skill', 'bloom', 500);
  close(G.SquadBonds.bloomMarkRatio(), 6.0);

  G.Squad.recruit(bloomDex[3], null, 1);
  G.Squad.recruit(bloomDex[4], null, 1);
  G.SquadBonds.refresh();
  assert.equal(G.SquadBonds.bloomTier2(), true);

  G.Combat.clearFields();
  s.enemies.length = 0;
  const main = s.enemy(); main.boss = false; main.x = 120; main.y = 0; main.maxHp = main.hp = 50000; main.defense = 1; main.spdef = 1; main.types = ['normal'];
  for (let i = 0; i < 9; i++) main.applyBloomMark('#ff8bc7', 10, 12);
  const n1 = s.enemy(); n1.x = 200; n1.y = 0; n1.maxHp = n1.hp = 50000; n1.defense = 1; n1.spdef = 1; n1.types = ['normal'];
  const n2 = s.enemy(); n2.x = 120; n2.y = 80; n2.maxHp = n2.hp = 50000; n2.defense = 1; n2.spdef = 1; n2.types = ['normal'];

  const m = G.Moves.instance('fairy-wind', 1);
  m.count = 1;
  cap.moves = [m]; cap.slots = [[m]]; cap.active = 0;
  cap.x = 0; cap.y = 0; cap.target = main;
  m.t = 0;
  G.Combat.tick(0.01, cap, 2);
  G.Combat.updateFields(0.36);

  assert.equal(main.bloomMarks, 0);
  close(main.classStunT, 2.0);
  assert.equal(n1.bloomMarks + n2.bloomMarks, 6, 'Distributed 6 stacks randomly to nearby foes');
  assert.ok(fxCalls.arcs.length >= 1);
});

test('5. Unique item u_bloom_seedpod distributes half (rounded up) of defeated foe Bloom Marks to nearby enemies', () => {
  const { s, G, cap, fxCalls } = setupBloom();
  G.Combat.clearFields();
  s.enemies.length = 0;

  // Without u_bloom_seedpod: 0 marks transfer on death
  const eNo = s.enemy(); eNo.x = 100; eNo.y = 0; eNo.maxHp = eNo.hp = 100;
  const near1 = s.enemy(); near1.x = 150; near1.y = 0; near1.maxHp = near1.hp = 50000; near1.defense = 1; near1.spdef = 1; near1.types = ['normal'];
  const near2 = s.enemy(); near2.x = 100; near2.y = 60; near2.maxHp = near2.hp = 50000; near2.defense = 1; near2.spdef = 1; near2.types = ['normal'];
  for (let i = 0; i < 6; i++) eNo.applyBloomMark('#ff8bc7', 10, 12);
  eNo.lastAttacker = cap;
  eNo.die();
  assert.equal(near1.bloomMarks + near2.bloomMarks, 0, 'No transfer without u_bloom_seedpod');

  // With u_bloom_seedpod: 7 marks -> ceil(7/2) = 4 marks randomly distributed nearby!
  G.Items.gain(cap, 'u_bloom_seedpod');
  const eYes = s.enemy(); eYes.x = 100; eYes.y = 0; eYes.maxHp = eYes.hp = 100;
  for (let i = 0; i < 7; i++) eYes.applyBloomMark('#ff8bc7', 10, 12);
  eYes.lastAttacker = cap;
  eYes.die();
  assert.equal(near1.bloomMarks + near2.bloomMarks, 4, 'Transferred ceil(7/2) = 4 Bloom Marks to nearby foes');
  assert.ok(fxCalls.arcs.length >= 1);

  // Chain explosion test: near1 has 9 marks, dying foe has 2 marks -> transfers 1 -> near1 hits 10 and explodes!
  near1.bloomMarks = 9;
  near2.x = 900; // move near2 out of spread range so near1 is guaranteed to get the 1 mark
  const eChain = s.enemy(); eChain.x = 120; eChain.y = 0; eChain.maxHp = eChain.hp = 100;
  for (let i = 0; i < 2; i++) eChain.applyBloomMark('#ff8bc7', 10, 12);
  eChain.lastAttacker = cap;
  eChain.die();
  assert.equal(near1.bloomMarks, 0, 'Transferred mark triggered 10-stack Bloom explosion on near1');
  assert.equal(fxCalls.blooms.length, 1);
});

test('6. Innate Nova and Aura retain their ranges and levels with scaled base damage', () => {
  const { G } = setupBloom();
  const innNova = G.Moves.INNATE.filter(m => m.kind === 'nova');
  const innAura = G.Moves.INNATE.filter(m => m.kind === 'aura');
  assert.equal(innNova.length, 43);
  assert.equal(innAura.length, 36);

  for (const m of innNova) {
    assert.ok(m.dmg >= Math.ceil(4.5 * 1.35) && m.dmg <= Math.ceil(6.5 * 1.35), `${m.id} dmg=${m.dmg}`);
    assert.ok(m.radius >= 28 && m.radius <= 40, `${m.id} radius=${m.radius}`);
    assert.equal(G.Moves.levelsFor(m.id).length, 6);
  }
  for (const m of innAura) {
    assert.ok(m.dmg >= Math.ceil(13 * 1.25) && m.dmg <= Math.ceil(17.5 * 1.25), `${m.id} dmg=${m.dmg}`);
    assert.ok(m.radius >= 450 && m.radius <= 560, `${m.id} radius=${m.radius}`);
    assert.equal(G.Moves.levelsFor(m.id).length, 6);
  }
});
