const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

test('contact, shots and elite damage scale once including host snapshots', () => {
  const s = context(), { G } = s;
  s.load('js/entities/enemy.js');
  const enemy = new G.Enemy({ dex: 1, hp: 100, spd: 20, dmg: 12, shotDmg: 8, xp: 1, behavior: 'ranged' }, 0, 0, { hp: 1, spd: 1, dmg: 2 });
  assert.equal(enemy.dmg, 60);
  assert.equal(enemy.shotDmg(), 40);
  enemy.makeElite();
  assert.equal(enemy.dmg, 120);
  assert.equal(enemy.shotDmg(), 80);
  const copy = G.EnemyMgr.addRemote({ id: 999, dex: 1, x: 0, y: 0, hp: enemy.hp, dmg: enemy.dmg, elite: true });
  assert.equal(copy.dmg, enemy.dmg);
});

test('damaging hits shake and push away, blocked hits have no impulse and walls stop it', () => {
  const s = context(), { G } = s;
  const p = s.player(25);
  G.Game.player = p;
  G.World.isFree = x => x <= 15;
  const shakes = [];
  G.Camera.kick = n => shakes.push(n);
  const enemy = { x: -8, y: 0 };
  p.hp = p.maxHp;
  assert.equal(p.hurt(10, null, false, { kind: 'contact', enemy }), true);
  assert.ok(shakes[0] >= 0.8);
  assert.equal(p.hurt(10, null, false, { kind: 'contact', enemy }), false);
  assert.equal(shakes.length, 1);
  p.moveHitKnockback(.16);
  assert.ok(p.x > 0 && p.x <= 15);
  assert.equal(p.y, 0);
  assert.equal(p.hitKnockback, null);

  p.invuln = 0;
  p.hurt(1, null, true, { kind: 'environment' });
  assert.equal(p.hitKnockback, null);
  p.invuln = 0;
  p.kbImmune = 0;
  p.hurt(1, null, true, { kind: 'ranged', enemy, impactVx: -20, impactVy: 0 });
  const start = p.x;
  p.moveHitKnockback(.16);
  assert.ok(p.x < start);
});
