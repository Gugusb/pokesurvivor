const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

function setup() {
  const s = context('zh', false), g = s.G;
  s.load('js/entities/enemy.js');
  g.Rift = { inArena: false };
  g.Progress = { kill: () => {} };
  g.Spawner = { ahead: () => false };
  return { s, g };
}

test('enemy stuck on building for >5s is removed without kill credit, warns for 2s, and respawns near player at full state', () => {
  const { s, g } = setup();
  const pl = s.player(4); pl.x = 0; pl.y = 0;
  g.Camera.outerRadius = () => 220;
  g.Camera.sees = () => true;
  g.World.isFree = (x, y) => Math.hypot(x - 200, y) > 40;
  // Simulate a building blocking the enemy at x=200, y=0
  g.World.collide = e => {
    if (e.x > 160) { e.x = 200; e.y = 0; return true; }
    return false;
  };
  const e = new g.Enemy({ dex: 19, name: 'Rattata', hp: 5000, spd: 60, dmg: 5, xp: 10, behavior: 'chase' }, 200, 0, { hp: 1, spd: 1, dmg: 1 });
  e.flying = false;
  e.hp = 1500; e.burn = 2; e.burnT = 10; e.poison = 3; e.poisonT = 10; e.slow = 0.4; e.slowT = 10;
  const oldId = e.id;
  g.EnemyMgr.add(e);

  for (let i = 0; i < 48; i++) g.EnemyMgr.update(0.1, pl);
  assert.equal(g.EnemyMgr.count, 1);
  assert.equal(g.EnemyMgr.pendingCount, 0);
  assert.equal(pl.kills, 0);

  for (let i = 0; i < 3; i++) g.EnemyMgr.update(0.1, pl);
  assert.equal(g.EnemyMgr.count, 0, 'stuck enemy should be removed after >5s');
  assert.equal(g.EnemyMgr.pendingCount, 1, 'stuck enemy should enter 2s warning queue');
  assert.equal(pl.kills, 0, 'removal must not award a kill');
  assert.equal(e.hp, e.maxHp, 'respawned enemy must be restored to full HP');
  assert.equal(e.burn, 0);
  assert.equal(e.poison, 0);
  assert.equal(e.slow, 0);
  assert.equal(e.slowT, 0);
  assert.notEqual(e.id, oldId, 'respawned enemy gets a fresh id');
  assert.ok(Math.hypot(e.x - pl.x, e.y - pl.y) >= 95 && Math.hypot(e.x - pl.x, e.y - pl.y) <= 420);

  for (let i = 0; i < 21; i++) g.EnemyMgr.update(0.1, pl);
  assert.equal(g.EnemyMgr.pendingCount, 0);
  assert.equal(g.EnemyMgr.count, 1, 'enemy should spawn back after 2s warning');
  assert.equal(g.EnemyMgr.all()[0].hp, e.maxHp);
});

test('expedition mode requeues stuck enemy into run.pendingSpawns with 2s warning and full state', () => {
  const { s, g } = setup();
  const pl = s.player(4); pl.x = 0; pl.y = 0;
  g.Camera.outerRadius = () => 220;
  g.Camera.sees = () => true;
  g.World.isFree = () => true;
  g.World.collide = e => { e.x = 240; e.y = 0; return true; };

  const queued = [];
  g.Expedition = {
    active: true,
    inCombat: true,
    requeueEnemy(enemy, anchor) {
      const pt = g.EnemyMgr.findFreeNear(anchor, 20);
      enemy.resetFullState(pt[0], pt[1]);
      queued.push({ enemy, left: 2 });
      return true;
    }
  };
  const e = new g.Enemy({ dex: 19, name: 'Rattata', hp: 120, spd: 60, dmg: 5, xp: 10, behavior: 'chase' }, 240, 0, { hp: 1, spd: 1, dmg: 1 });
  e.flying = false; e.expedition = true; e.hp = 10; e.typeBondState = { wet: 3, shock: 2, frost: 1, frozen: 0, root: 0, amp: 2 };
  g.EnemyMgr.add(e);

  for (let i = 0; i < 52; i++) g.EnemyMgr.update(0.1, pl);
  assert.equal(g.EnemyMgr.count, 0);
  assert.equal(queued.length, 1);
  assert.equal(queued[0].left, 2);
  assert.equal(queued[0].enemy.hp, e.maxHp);
  assert.equal(queued[0].enemy.typeBondState, undefined);
});

test('frozen or freely moving enemies are never falsely flagged as building-stuck', () => {
  const { s, g } = setup();
  const pl = s.player(4); pl.x = 0; pl.y = 0;
  g.Camera.outerRadius = () => 220;
  g.Camera.sees = () => true;
  g.World.collide = e => { if (e.dex === 19) { e.x = 180; e.y = 0; return true; } return false; };

  const frozen = new g.Enemy({ dex: 19, name: 'Rattata', hp: 100, spd: 60, dmg: 5, xp: 10, behavior: 'chase' }, 180, 0, { hp: 1, spd: 1, dmg: 1 });
  frozen.flying = false; frozen.freezeT = 7;
  const free = new g.Enemy({ dex: 16, name: 'Pidgey', hp: 100, spd: 60, dmg: 5, xp: 10, behavior: 'chase' }, 300, 0, { hp: 1, spd: 1, dmg: 1 });
  free.flying = false;
  g.EnemyMgr.add(frozen); g.EnemyMgr.add(free);

  for (let i = 0; i < 60; i++) g.EnemyMgr.update(0.1, pl);
  assert.equal(g.EnemyMgr.count, 2);
  assert.equal(g.EnemyMgr.pendingCount, 0);
});
