const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

function setup() {
  const s = context('zh', false);
  const g = s.G;
  for (const f of ['js/core/settings.js', 'js/systems/move-control.js', 'js/systems/auto-mode.js']) s.load(f);
  g.Hazards = { all: [], inside: (h, x, y, r) => h.kind === 'zone' && Math.hypot(x - h.x, y - h.y) < h.r + r * 0.6 };
  const shots = [];
  g.Projectiles.all = () => shots;
  g.World.isWall = () => false;
  g.World.isLiquid = () => false;
  g.World.isFree = () => true;
  const cap = s.player(4);
  cap.x = 0; cap.y = 0; cap.spd = 140; cap.r = 14;
  return { ...s, g, cap, shots };
}

test('Auto movement preserves click, toggle and automatic casting', () => {
  const { g, cap } = setup();
  cap.addMove('ember');
  cap.addMove('tackle');
  cap.setActive(0);
  const m = cap.slots[0][0], control = g.MoveControl;
  g.Settings.set('castMode', 'click');
  g.AutoMode.set(true);
  assert.equal(control.releasing(cap, m), false);
  control.input(cap, 0);
  g.AutoMode.set(false);
  assert.equal(control.wants(cap, m), true);
  control.cast(cap, m);
  g.AutoMode.set(true);
  assert.equal(control.wants(cap, m), false);
  cap.setActive(1);
  assert.equal(control.wants(cap, cap.slots[1][0]), false);
  g.Settings.set('castMode', 'toggle');
  cap.setActive(0);
  control.input(cap, 0);
  for (const on of [true, false, true]) {
    g.AutoMode.set(on);
    assert.equal(control.wants(cap, m), false);
    assert.equal(control.wants(cap, cap.slots[1][0]), true);
  }
  g.Settings.set('castMode', 'auto');
  assert.equal(control.wants(cap, m), true);
});

test('AutoMode updates movement once per 1.0s with 75% optimal, 15% keep, 10% random distribution', () => {
  const { g, cap, enemies } = setup();
  g.AutoMode.set(true);
  // Deterministic 10,000 rolls across chooseDecision
  let seed = 42;
  const rng = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const counts = { optimal: 0, keep: 0, random: 0 };
  for (let i = 0; i < 4000; i++) {
    const res = g.AutoMode.chooseDecision(cap, 1, 0, rng);
    counts[res.kind]++;
  }
  assert.ok(Math.abs(counts.optimal / 4000 - 0.75) < 0.03, JSON.stringify(counts));
  assert.ok(Math.abs(counts.keep / 4000 - 0.15) < 0.025, JSON.stringify(counts));
  assert.ok(Math.abs(counts.random / 4000 - 0.10) < 0.025, JSON.stringify(counts));

  // Verify 1.0s cadence with fixed decision direction
  g.AutoMode.reset(cap);
  const enemy = enemies.push({ x: 35, y: 0, r: 16, dead: false });
  assert.ok(enemy >= 1);
  // First step initializes immediately (optimal moves away from enemy at +x -> dx < 0)
  const d0 = g.AutoMode.steer(cap, 0, 0, 0.25, () => 0.1);
  assert.ok(d0[0] < 0, `should evade enemy at +x, got ${d0}`);
  // Sub-1s steps keep direction even if rng changes
  const d1 = g.AutoMode.steer(cap, 0, 0, 0.5, () => 0.99);
  assert.deepEqual(d1, d0);
  const d2 = g.AutoMode.steer(cap, 0, 0, 0.4, () => 0.99);
  assert.deepEqual(d2, d0);
  // Crossing 1.0s triggers next decision (roll 0.8 -> keep; roll 0.99 -> random)
  const d3 = g.AutoMode.steer(cap, 0, 0, 0.2, () => 0.99);
  assert.equal(d3.length, 2);

  // Hostile projectile coming from top-left (-x, 0) moving right -> optimal avoids standing in line
  cap.x = 0; cap.y = 0;
  enemies.length = 0;
  g.Projectiles.all = () => [{ friendly: false, x: -20, y: 0, vx: 200, vy: 0, r: 10 }];
  g.AutoMode.reset(cap);
  const evadeShot = g.AutoMode.chooseDecision(cap, 0, 0, () => 0.2);
  assert.equal(evadeShot.kind, 'optimal');
  assert.ok(Math.abs(evadeShot.dy) > 0.5, `should sidestep projectile horizontally on y-axis, got ${evadeShot.dx},${evadeShot.dy}`);
});
