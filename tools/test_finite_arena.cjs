const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

const TYPES_18 = [
  'normal', 'fire', 'water', 'grass', 'electric', 'ice',
  'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
  'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'
];

function setupWorld() {
  const s = context('zh', false);
  const g = s.G;
  s.load('js/world/tiles.js');
  s.load('js/world/world.js');
  s.load('js/core/camera.js');
  g.Settings = { get: (k) => k === 'zoom' ? 1 : false };
  g.Pickups = { drop() {}, dropXp() {} };
  g.Camera.resize(1280, 720, 1);
  return { s, g };
}

test('All 18 elemental themes x 10 seeds generate 60x40 forest-bordered arenas with 100% wide-body (5x5 tile) BFS connectivity', () => {
  const { g } = setupWorld();
  const solidPropTypes = new Set(['rock', 'chest', 'altar', 'bigchest']);

  for (const type of TYPES_18) {
    for (let k = 1; k <= 10; k++) {
      const seed = k * 7919 + type.charCodeAt(0) * 131;
      const a = g.World.setRectArena({ halfW: 30, halfH: 20, type, seed });

      assert.equal(a.shape, 'rect');
      assert.equal(a.width, 60);
      assert.equal(a.height, 40);
      assert.equal(g.World.biome, g.Tiles.arenaBiome(type), `${type} biome index`);
      assert.equal(a.wideConnected, true, `${type} seed=${seed} wideConnected flag`);

      // Verify outer boundary is seamless floor under dense forest + impenetrable air wall
      assert.equal(g.World.kindAt(-31 * 32, 0), 'floor');
      assert.equal(g.World.arenaContains(0, 0, 14), true);
      assert.equal(g.World.arenaContains(952, 0, 14), false);
      assert.equal(g.World.arenaContains(0, -635, 14), false);
      assert.equal(g.World.isFree(952, 0, 14, true), false);
      assert.equal(g.World.isFree(-952, 0, 14, true), false);

      // Verify dense border forest trees exist just outside perimeter
      let borderTrees = 0;
      for (let ty = -21; ty <= 20; ty++) {
        for (const tx of [-31, 30]) {
          const near = g.World.propsInCircle(tx * 32 + 16, ty * 32 + 16, 28);
          if (near.length === 0) {
            // Trees are indestructible (not in propsInCircle), verify via isFree/chunk solidAt
            if (g.World.isFree(tx * 32 + 16, ty * 32 + 16, 10, true) === false) borderTrees++;
          }
        }
      }
      assert.ok(borderTrees > 60, `${type} seed=${seed} should have dense air-wall & border forest`);

      // Count obstacles & verify sparsity + slightly increased interior props
      let wallCount = 0, liqCount = 0, rockCount = 0, treeCount = 0, grassCount = 0;
      for (let ty = -20; ty < 20; ty++) {
        for (let tx = -30; tx < 30; tx++) {
          const kind = g.World.kindAt(tx * 32 + 16, ty * 32 + 16);
          if (kind === 'wall') wallCount++;
          else if (kind === 'liquid') liqCount++;
          if (Math.hypot(tx + 0.5, ty + 0.5) < 5) {
            assert.equal(kind, 'floor', `${type} seed=${seed} center spawn (${tx},${ty}) must be floor`);
          }
        }
      }
      for (const spec of a.propPlan.values()) {
        if (spec.type === 'rock') rockCount++;
        else if (spec.type === 'tree') treeCount++;
        else if (spec.type === 'grass') grassCount++;
      }
      assert.ok(wallCount <= 28, `${type} seed=${seed} internal walls=${wallCount} too dense`);
      assert.ok(liqCount <= 165, `${type} seed=${seed} liquids=${liqCount} too dense`);
      assert.ok(rockCount >= 7 && rockCount <= 12, `${type} seed=${seed} rocks=${rockCount} out of range`);
      assert.ok(treeCount >= 9, `${type} seed=${seed} trees=${treeCount} too low`);
      assert.ok(grassCount >= 55, `${type} seed=${seed} grass=${grassCount} too low`);

      // Independent wide-body (5x5 tile = 160x160px) BFS verification
      const blocksWide = (tx, ty) => {
        if (tx < -30 || tx >= 30 || ty < -20 || ty >= 20) return true;
        if (g.World.kindAt(tx * 32 + 16, ty * 32 + 16) === 'wall') return true;
        const sp = a.propPlan.get(tx + ',' + ty);
        return !!(sp && solidPropTypes.has(sp.type));
      };
      const isWide = (tx, ty) => {
        if (tx < -28 || tx > 27 || ty < -18 || ty > 17) return false;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          if (blocksWide(tx + dx, ty + dy)) return false;
        }
        return true;
      };
      assert.equal(isWide(0, 0), true, `${type} seed=${seed} origin must be wide-body passable`);
      const vis = new Set(['0,0']);
      const q = [[0, 0]];
      for (let i = 0; i < q.length; i++) {
        const [cx, cy] = q[i];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy, key = nx + ',' + ny;
          if (!vis.has(key) && isWide(nx, ny)) { vis.add(key); q.push([nx, ny]); }
        }
      }
      let wideTotal = 0;
      for (let ty = -18; ty <= 17; ty++) for (let tx = -28; tx <= 27; tx++) {
        if (isWide(tx, ty)) wideTotal++;
      }
      assert.equal(vis.size, wideTotal, `${type} seed=${seed} disconnected wide-body tiles: ${vis.size}/${wideTotal}`);
    }
  }
});

test('Hard air-wall clamping holds for Levitate, Leader phase & flying enemies; zoomed-in Camera stays within 25%-35% max map area', () => {
  const { g } = setupWorld();
  g.World.setRectArena({ halfW: 30, halfH: 20, type: 'fire', seed: 42 });

  // Normal entity pushed outside right air wall (960)
  const e1 = { x: 1100, y: 0, r: 14 };
  assert.equal(g.World.collide(e1), true);
  assert.equal(e1.x, 960 - 14);

  // Levitate player still clamped inside air wall
  g.Abilities = { has: (p, id) => id === 'levitate', updatePhase() {} };
  const e2 = { x: -1200, y: 800, r: 20 };
  assert.equal(g.World.collide(e2), true);
  assert.equal(e2.x, -960 + 20);
  assert.equal(e2.y, 640 - 20);

  // Leader phase player still clamped inside air wall
  g.LeaderAbilities = { phase: () => true };
  const e3 = { x: 0, y: -900, r: 16 };
  assert.equal(g.World.collide(e3), true);
  assert.equal(e3.y, -640 + 16);

  // Flying enemy clamped via clampToArena
  const fly = { x: 1400, y: -900, r: 24, flying: true };
  assert.equal(g.World.clampToArena(fly), true);
  assert.equal(fly.x, 960 - 24);
  assert.equal(fly.y, -640 + 24);

  // Camera zoom check: at widest allowed zoom (0.5 -> viewMultiplier=2), visible area <= 35% of 60x40 (1920x1280)
  const mapArea = (60 * 32) * (40 * 32);
  g.Camera.setViewMultiplier(2);
  g.Camera.resize(1280, 720, 1);
  const maxVisibleRatio = (g.Camera.w * g.Camera.h) / mapArea;
  assert.ok(maxVisibleRatio >= 0.25 && maxVisibleRatio <= 0.35, `Max visible ratio ${maxVisibleRatio.toFixed(3)} should be in [0.25, 0.35]`);

  // Camera clamp check at default zoom (1.0)
  g.Camera.setViewMultiplier(1);
  g.Camera.resize(1280, 720, 1);
  g.Camera.x = 2000; g.Camera.y = -2000;
  g.Camera.follow(2000, -2000, 1);
  const maxX = 960 + 2.5 * 32 - g.Camera.w / 2;
  const maxY = 640 + 2.5 * 32 - g.Camera.h / 2;
  assert.ok(g.Camera.x <= maxX + 1e-6);
  assert.ok(g.Camera.y >= -maxY - 1e-6);
});

test('Same cycle refreshes destructible props on battle start while snapshot/restore and cycle change work cleanly', () => {
  const { g } = setupWorld();
  const a1 = g.World.setRectArena({ halfW: 30, halfH: 20, type: 'ice', seed: 12345 });

  let rockEntry = null;
  for (const [k, sp] of a1.propPlan.entries()) {
    if (sp.type === 'rock') { rockEntry = k.split(',').map(Number); break; }
  }
  assert.ok(rockEntry, 'should have at least one rock');
  const [rx, ry] = rockEntry;
  const px = rx * 32 + 16, py = ry * 32 + 28;
  assert.ok(g.World.propsInCircle(px, py, 20).some(p => p.type === 'rock' && p.tx === rx && p.ty === ry));

  g.World.breakAt(rx, ry);
  assert.equal(g.World.propsInCircle(px, py, 20).some(p => p.type === 'rock' && p.tx === rx && p.ty === ry), false);

  g.World.refreshRectProps();
  assert.ok(g.World.propsInCircle(px, py, 20).some(p => p.type === 'rock' && p.tx === rx && p.ty === ry));
  assert.equal(g.World.arena.seed, 12345);
  assert.equal(g.World.arena.type, 'ice');

  const snap = g.World.snapshot();
  assert.deepEqual({ ...snap.rectArena }, { halfW: 30, halfH: 20, type: 'ice', seed: 12345 });
  g.World.setRectArena({ halfW: 30, halfH: 20, type: 'dragon', seed: 99999 });
  assert.equal(g.World.arena.type, 'dragon');
  g.World.restore(snap);
  assert.equal(g.World.arena.type, 'ice');
  assert.equal(g.World.arena.seed, 12345);
  assert.equal(g.World.biome, g.Tiles.arenaBiome('ice'));
});

test('Original poison uses 1s tick, 30% captain Atk+Sp.Atk cap, and ignores Poison 6 speedup until >100 stacks; Toxic uses 3/6/10% and 4s', () => {
  const s = context();
  const g = s.G;
  s.load('js/data/type-bonds.js');

  // Verify Poison TypeBond definition
  const pDef = g.TypeBondDefs.LIST.find(x => x.id === 'poison');
  assert.ok(pDef, 'poison bond def must exist');
  assert.deepEqual([...pDef.values.dot], [0.03, 0.06, 0.10]);

  const pl = s.player(25);
  const e = s.enemy();
  e.maxHp = e.hp = 50000;
  e.applyPoison(8, pl);
  assert.equal(e.poison, 5, 'original poison must cap at 5 stacks');

  // Mock Poison 6 at level <= 100: dotRate('legacy_poison') returns 1, dotRate('poison') returns 2
  g.TypeBonds = {
    ...(g.TypeBonds || {}),
    immobile: () => false,
    beforeHit: () => null,
    afterHit: () => {},
    enemySpeed: () => 1,
    enemyRate: () => 1,
    enemyTick: () => {},
    baseBonus: () => 0,
    dotRate(kind) { return kind === 'poison' ? 2.0 : 1.0; },
    knock: () => 1,
  };
  e.poisonTick = 1.0;
  e.update(0.6, pl); // at 0.6s, should NOT tick yet because interval is 1.0s and legacy_poison gets no speedup <=100
  assert.equal(e.hp, 50000);
  e.update(0.45, pl); // total 1.05s -> ticks once, capped at 30% of captain Atk+Sp.Atk
  const dealt = 50000 - e.hp;
  assert.ok(dealt > 0 && dealt <= 60, `poison tick should be capped at 30% of captain Atk+Sp.Atk, got ${dealt}`);
});

test('Player knockback immunity lasts 2x invuln and player skill knockback on enemies is 250%', () => {
  const s = context();
  s.G.Input = { axis: () => [0, 0] };
  s.G.Projectiles = { nearest: () => null, clearOrbs() {} };
  s.G.World.nearestBreakable = () => null;
  s.G.World.collide = () => false;
  s.G.World.liquidAt = () => null;
  s.G.World.isLiquid = () => false;
  const pl = s.player(25);
  pl.hp = pl.maxHp = 1000;
  const attackerEnemy = { x: 100, y: 0, dmg: 50, atkType: 'normal' };

  // Hit #1: deals damage, triggers knockback, sets invuln=0.45 and kbImmune=0.90
  assert.equal(pl.hurt(50, 'normal', false, { kind: 'contact', enemy: attackerEnemy }), true);
  assert.ok(pl.hitKnockback !== null, 'first hit should trigger knockback');
  assert.ok(Math.abs(pl.invuln - 0.45) < 1e-6);
  assert.ok(Math.abs(pl.kbImmune - 0.90) < 1e-6);

  // Advance 0.50s -> invuln expired, kbImmune still 0.40s
  pl.hitKnockback = null;
  pl.update(0.50);
  assert.ok(pl.invuln <= 0);
  assert.ok(pl.kbImmune > 0.35);

  // Hit #2: takes damage, but NO knockback because kbImmune is still active
  assert.equal(pl.hurt(50, 'normal', false, { kind: 'contact', enemy: attackerEnemy }), true);
  assert.equal(pl.hitKnockback, null, 'second hit during kbImmune must not knock player back');
  assert.ok(Math.abs(pl.kbImmune - 0.90) < 1e-6);

  // Advance 0.95s -> both invuln and kbImmune expired -> Hit #3 knocks back again
  pl.update(0.95);
  assert.equal(pl.kbImmune, 0);
  assert.equal(pl.hurt(50, 'normal', false, { kind: 'contact', enemy: attackerEnemy }), true);
  assert.ok(pl.hitKnockback !== null, 'hit after 2x invuln kbImmune expires should knock back again');

  // Enemy skill knockback = 250%
  const foe = s.enemy();
  foe.hp = foe.maxHp = 500;
  foe.hurt(20, '#fff', 1, 0, 100, null, pl, { kind: 'projectile', id: 'ember' });
  assert.ok(Math.abs(foe.kx - 250) < 1e-6, `skill knockback should be 250 (2.5x 100), got ${foe.kx}`);

  // Tiered knockback by skill kind: nova/chain/trail/buff = 0; melee/dash > orbit > meteor/mine/aura/beam/turret > boomerang/cone/projectile > 0
  s.load('js/systems/combat.js');
  const mk = s.G.Combat.moveKnock;
  for (const k of ['nova', 'chain', 'trail', 'buff']) {
    assert.equal(mk({ kind: k, knock: 50 }), 0, `${k} must have 0 knockback`);
  }
  const kMelee = mk({ kind: 'melee', knock: 0 });
  const kDash = mk({ kind: 'dash', knock: 0 });
  const kOrbit = mk({ kind: 'orbit', knock: 0 });
  const kMeteor = mk({ kind: 'meteor', knock: 0 });
  const kMine = mk({ kind: 'mine', knock: 0 });
  const kAura = mk({ kind: 'aura', knock: 0 });
  const kBeam = mk({ kind: 'beam', knock: 0 });
  const kTurret = mk({ kind: 'turret', knock: 0 });
  const kBoom = mk({ kind: 'boomerang', knock: 0 });
  const kCone = mk({ kind: 'cone', knock: 0 });
  const kProj = mk({ kind: 'projectile', knock: 0 });
  assert.ok(kMelee > kOrbit && kDash > kOrbit, 'melee/dash > orbit');
  for (const mid of [kMeteor, kMine, kAura, kBeam, kTurret]) {
    assert.ok(mid < kOrbit && mid > kBoom && mid > kCone && mid > kProj, 'middle kinds strictly between orbit and projectile');
  }
  assert.ok(kProj > 0 && kCone > 0 && kBoom > 0, 'projectile kinds have positive light knockback');
});
