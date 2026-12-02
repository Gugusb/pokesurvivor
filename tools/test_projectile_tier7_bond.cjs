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
  assert.match(g.SquadBonds.description('projectile'), /穿透\+3.*1\.5倍的暴击伤害/);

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
