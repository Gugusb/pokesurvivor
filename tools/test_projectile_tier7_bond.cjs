const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { context } = require('./battle_fixture.cjs');

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

function setup(count = 6, moveId = 'ember') {
  const s = context('zh', false), g = s.G;
  for (const f of [
    'js/core/settings.js', 'js/data/egg-groups.js', 'js/data/starter-items.js', 'js/entities/projectile.js',
    'js/systems/expedition-rules.js', 'js/systems/squad.js', 'js/systems/squad-bonds.js',
    'js/systems/move-control.js', 'js/systems/move-pp.js', 'js/systems/expedition-damage.js',
    'js/systems/combat.js'
  ]) s.load(f);
  g.Sprites.preload = () => {};
  g.Sprites.Animator.prototype._start = () => {};
  g.FX = new Proxy({}, { get: (t, k) => t[k] || (() => {}) });
  g.World.propsInCircle = () => [];
  g.World.projectileBlock = () => null;
  g.World.isWall = () => false;
  g.World.isFree = () => true;
  g.VFX = { forMove: m => ({ pal: m.bondPalette || m.type }), forType: () => ({}) };
  g.EnemyMgr.get = id => s.enemies.find(e => e.id === id);
  g.Camera.sees = () => true;
  const run = g.Economy.create(); run.trainerLevel = 10; run.phase = 'combat';
  g.Expedition = { run };
  const cap = s.player(25);
  g.Squad.begin(cap); g.Squad.syncTrainer();
  const makeMove = () => g.Moves.instance(moveId, 2);
  cap.moves = [makeMove()]; cap.slots = [cap.moves];
  for (const dex of [1, 4, 7, 16, 19, 21, 23].slice(0, count)) {
    const p = g.Squad.recruit(dex);
    assert.ok(p);
    p.moves = [makeMove()]; p.slots = [p.moves]; p.active = 0; p.critChance = 0; p.invuln = 100;
  }
  g.Squad.refresh();
  const p = g.Squad.deployed()[0];
  g.Game.player = cap;
  return { s, g, p, cap, m: p.moves[0] };
}

function makeEnemy(s, x = 60, y = 0) {
  const e = s.enemy();
  e.x = x; e.y = y; e.touchCd = 100; e.hp = e.maxHp = 1e9;
  e.calls = [];
  e.hurt = (n, ...args) => { e.calls.push({ n, args }); return n; };
  return e;
}

test('tier-2 (6 species) projectile bond adds +3 pierce, 1.5x crit damage, and updates description', () => {
  const ctx5 = setup(4);
  assert.equal(ctx5.g.SquadBonds.state('projectile').count, 5);
  assert.equal(ctx5.g.SquadBonds.state('projectile').tier, 3);
  assert.match(ctx5.g.SquadBonds.description('projectile'), /6名不同宝可梦解锁二级效果/);
  const v5 = ctx5.g.SquadBonds.move(ctx5.p, ctx5.m);
  assert.equal(v5.pierce, ctx5.m.pierce);
  assert.equal(v5.bondCritFactor, undefined);
  assert.equal(v5.bondRecall, undefined);

  const ctx6 = setup(5);
  const { s, g, p, cap, m } = ctx6;
  assert.equal(g.SquadBonds.state('projectile').count, 6);
  assert.equal(g.SquadBonds.state('projectile').tier, 6);
  assert.match(g.SquadBonds.description('projectile'), /穿透\+3.*1\.5倍的暴击伤害.*极限距离或极限寿命/);

  m.count = 1; m.pierce = 0; m.t = 0;
  const v7 = g.SquadBonds.move(p, m);
  assert.equal(v7.pierce, 3);
  assert.equal(v7.bondCritFactor, 1.5);
  assert.equal(v7.bondRecall, true);
  // Captain & Z moves remain unaffected
  assert.equal(g.SquadBonds.move(cap, cap.moves[0]).bondCritFactor, undefined);
  assert.equal(g.SquadBonds.move(p, { ...m, zMove: true }).bondCritFactor, undefined);

  // Non-crit vs crit vs Zoom Lens crit stacking
  const baseDmg = m.dmg * p.attackFor(m);
  const e1 = makeEnemy(s, 60), e2 = makeEnemy(s, 100), e3 = makeEnemy(s, 140), e4 = makeEnemy(s, 180);
  p.target = e1; p.aim = 0; p.critChance = 0;
  g.Combat.tick(0.001, p, 0);
  const shot = g.Projectiles.all()[0];
  assert.equal(shot.pierce, 3);

  shot.x = shot.px = e1.x; shot.y = shot.py = e1.y;
  g.Combat.resolve(0, cap, 1);
  close(e1.calls[0].n, baseDmg);
  assert.equal(shot.pierce, 2);

  // Guaranteed crit deals 1.5 * 1.5 = 2.25x damage
  p.critChance = 1;
  shot.x = shot.px = e2.x; shot.y = shot.py = e2.y;
  g.Combat.resolve(0, cap, 2);
  close(e2.calls[0].n, baseDmg * 1.5 * 1.5);
  assert.equal(shot.pierce, 1);

  // Stacks cleanly with item crit damage (+0.1 -> 1.6 * 1.5 = 2.4x)
  p.specialItems.zoomlens = 1;
  shot.x = shot.px = e3.x; shot.y = shot.py = e3.y;
  g.Combat.resolve(0, cap, 3);
  close(e3.calls[0].n, baseDmg * 1.6 * 1.5);
  assert.equal(shot.pierce, 0);

  // 4th hit consumes remaining 0-pierce shot
  shot.x = shot.px = e4.x; shot.y = shot.py = e4.y;
  g.Combat.resolve(0, cap, 4);
  assert.equal(g.Projectiles.all().length, 0);
});

test('tier-2 projectile bond applies +3 pierce to cone moves and 1.5x crit damage to cone & boomerang', () => {
  const coneCtx = setup(5, 'flamethrower');
  const coneMoved = coneCtx.g.SquadBonds.move(coneCtx.p, coneCtx.m);
  assert.equal(coneMoved.pierce, (coneCtx.m.pierce || 0) + 3);
  assert.equal(coneMoved.bondCritFactor, 1.5);

  const boomCtx = setup(5, 'bonemerang');
  const boomMoved = boomCtx.g.SquadBonds.move(boomCtx.p, boomCtx.m);
  assert.equal(boomMoved.bondCritFactor, 1.5);
  boomCtx.p.critChance = 1;
  const e = makeEnemy(boomCtx.s, 80);
  boomCtx.p.target = e; boomCtx.p.aim = 0; boomCtx.m.t = 0;
  boomCtx.g.Combat.tick(0.001, boomCtx.p, 0);
  const shot = boomCtx.g.Projectiles.all()[0];
  shot.x = shot.px = e.x; shot.y = shot.py = e.y;
  boomCtx.g.Combat.resolve(0, boomCtx.cap, 1);
  close(e.calls[0].n, boomCtx.m.dmg * boomCtx.p.attackFor(boomCtx.m) * 1.5 * 1.5);
});

test('tier-2 projectile bond only recalls at max distance or max lifetime (not early)', () => {
  const { g, p } = setup(5, 'ember');
  p.x = 0; p.y = 0;
  g.Projectiles.clear();

  // 1. Standard long-range projectile (vx=300, life=2.0 -> maxDist=600): must NOT recall at 360px or 540px
  const proj = g.Projectiles.spawn({
    x: 0, y: 0, vx: 300, vy: 0, dmg: 10, r: 5, life: 2.0, pierce: 2, friendly: true, owner: p, bondRecall: true, hits: new Set([99])
  });
  assert.equal(proj.recallDist, 600);
  g.Projectiles.update(0.6, p, []);
  assert.equal(!!proj.recalling, false);
  g.Projectiles.update(0.6, p, []); // t=1.2s, x=360 (> old 320px cap)
  assert.equal(!!proj.recalling, false);
  assert.equal(proj.vx, 300);
  g.Projectiles.update(0.6, p, []); // t=1.8s, x=540
  assert.equal(!!proj.recalling, false);
  assert.equal(proj.vx, 300);

  // Reaching max lifetime (t=2.0s) triggers recall, clears hits, and extends return life
  g.Projectiles.update(0.25, p, []);
  assert.equal(proj.recalling, true);
  assert.equal(proj.hits.size, 0);
  assert.ok(proj.life > 4.0, 'return lifetime should be extended for long-range recall');
  assert.ok(proj.vx < 300, 'returning projectile should steer back toward owner');

  // Keep updating until projectile returns to owner and disappears
  for (let step = 0; step < 300 && g.Projectiles.all().includes(proj); step++) {
    g.Projectiles.update(0.05, p, []);
  }
  assert.equal(g.Projectiles.all().includes(proj), false, 'recalled projectile should vanish upon reaching caster');

  // 2. Zero-pierce projectile expires at max lifetime without recalling
  const noPierce = g.Projectiles.spawn({
    x: 0, y: 0, vx: 300, vy: 0, dmg: 10, r: 5, life: 1.0, pierce: 0, friendly: true, owner: p, bondRecall: true, hits: new Set()
  });
  g.Projectiles.update(0.5, p, []);
  g.Projectiles.update(0.55, p, []);
  assert.equal(!!noPierce.recalling, false);
  assert.equal(g.Projectiles.all().includes(noPierce), false);

  // 3. Short-range cone projectile (sp=300, life=0.4 -> 120px < old 150px floor) recalls cleanly at max life
  const coneShot = g.Projectiles.spawn({
    x: 0, y: 0, vx: 300, vy: 0, dmg: 10, r: 5, life: 0.4, pierce: 3, friendly: true, owner: p, bondRecall: true, hits: new Set()
  });
  g.Projectiles.update(0.2, p, []);
  assert.equal(!!coneShot.recalling, false);
  g.Projectiles.update(0.22, p, []);
  assert.equal(coneShot.recalling, true);
  assert.equal(g.Projectiles.all().includes(coneShot), true);
  g.Projectiles.clear();

  // 4. Explicit maxDist triggers recall at maxDist even when life is still remaining
  const capped = g.Projectiles.spawn({
    x: 0, y: 0, vx: 300, vy: 0, dmg: 10, r: 5, life: 3.0, maxDist: 450, pierce: 2, friendly: true, owner: p, bondRecall: true, hits: new Set()
  });
  g.Projectiles.update(1.0, p, []); // x=300
  assert.equal(!!capped.recalling, false);
  g.Projectiles.update(0.55, p, []); // x=465 > 450
  g.Projectiles.update(0.05, p, []); // checks dist >= 450
  assert.equal(capped.recalling, true);
  assert.ok(capped.t < 2.0);
  g.Projectiles.clear();

  // 5. Offscreen camera boundary triggers recall instead of silently deleting when pierce > 0
  const oldSees = g.Camera.sees;
  g.Camera.sees = x => Math.abs(x) <= 500;
  const offscreen = g.Projectiles.spawn({
    x: 0, y: 0, vx: 300, vy: 0, dmg: 10, r: 5, life: 3.0, pierce: 2, friendly: true, owner: p, bondRecall: true, hits: new Set()
  });
  g.Projectiles.update(1.0, p, []); // x=300, inside view
  assert.equal(!!offscreen.recalling, false);
  g.Projectiles.update(0.8, p, []); // x=540, outside view -> should recall, not vanish
  assert.equal(offscreen.recalling, true);
  assert.equal(g.Projectiles.all().includes(offscreen), true);
  g.Camera.sees = oldSees;
});
