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
  g.Settings = { get: () => false };
  g.Pickups = { drop() {}, dropXp() {} };
  g.Camera.resize(768, 432, 1);
  return { s, g };
}

test('All 18 elemental themes x 10 seeds generate sparse 48x32 arenas with 100% wide-body (5x5 tile) BFS connectivity', () => {
  const { g } = setupWorld();
  const solidPropTypes = new Set(['rock', 'chest', 'altar', 'bigchest']);

  for (const type of TYPES_18) {
    for (let k = 1; k <= 10; k++) {
      const seed = k * 7919 + type.charCodeAt(0) * 131;
      const a = g.World.setRectArena({ halfW: 24, halfH: 16, type, seed });

      assert.equal(a.shape, 'rect');
      assert.equal(a.width, 48);
      assert.equal(a.height, 32);
      assert.equal(g.World.biome, g.Tiles.arenaBiome(type), `${type} biome index`);
      assert.equal(a.wideConnected, true, `${type} seed=${seed} wideConnected flag`);

      // Verify outer boundary is WALL and arenaContains rejects outside
      assert.equal(g.World.isWall(-25 * 32, 0), true);
      assert.equal(g.World.isWall(24 * 32, 0), true);
      assert.equal(g.World.isWall(0, -17 * 32), true);
      assert.equal(g.World.isWall(0, 16 * 32), true);
      assert.equal(g.World.arenaContains(0, 0, 14), true);
      assert.equal(g.World.arenaContains(760, 0, 14), false);
      assert.equal(g.World.arenaContains(0, -505, 14), false);

      // Count obstacles & verify sparsity
      let wallCount = 0, liqCount = 0, rockCount = 0;
      for (let ty = -16; ty < 16; ty++) {
        for (let tx = -24; tx < 24; tx++) {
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
      }
      assert.ok(wallCount <= 24, `${type} seed=${seed} internal walls=${wallCount} too dense`);
      assert.ok(liqCount <= 105, `${type} seed=${seed} liquids=${liqCount} too dense`);
      assert.ok(rockCount >= 4 && rockCount <= 10, `${type} seed=${seed} rocks=${rockCount} out of range`);

      // Independent wide-body (5x5 tile = 160x160px) BFS verification
      const blocksWide = (tx, ty) => {
        if (tx < -24 || tx >= 24 || ty < -16 || ty >= 16) return true;
        if (g.World.kindAt(tx * 32 + 16, ty * 32 + 16) === 'wall') return true;
        const sp = a.propPlan.get(tx + ',' + ty);
        return !!(sp && solidPropTypes.has(sp.type));
      };
      const isWide = (tx, ty) => {
        if (tx < -22 || tx > 21 || ty < -14 || ty > 13) return false;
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
      for (let ty = -14; ty <= 13; ty++) for (let tx = -22; tx <= 21; tx++) {
        if (isWide(tx, ty)) wideTotal++;
      }
      assert.equal(vis.size, wideTotal, `${type} seed=${seed} disconnected wide-body tiles: ${vis.size}/${wideTotal}`);
    }
  }
});

test('Hard boundary clamping holds even for Levitate, Leader phase and flying enemies; Camera clamps cleanly', () => {
  const { g } = setupWorld();
  g.World.setRectArena({ halfW: 24, halfH: 16, type: 'fire', seed: 42 });

  // Normal entity pushed outside right wall
  const e1 = { x: 900, y: 0, r: 14 };
  assert.equal(g.World.collide(e1), true);
  assert.equal(e1.x, 768 - 14);

  // Levitate player still clamped to outer rect boundary
  g.Abilities = { has: (p, id) => id === 'levitate', updatePhase() {} };
  const e2 = { x: -950, y: 650, r: 20 };
  assert.equal(g.World.collide(e2), true);
  assert.equal(e2.x, -768 + 20);
  assert.equal(e2.y, 512 - 20);

  // Leader phase player still clamped to outer rect boundary
  g.LeaderAbilities = { phase: () => true };
  const e3 = { x: 0, y: -700, r: 16 };
  assert.equal(g.World.collide(e3), true);
  assert.equal(e3.y, -512 + 16);

  // Flying enemy clamped via clampToArena
  const fly = { x: 1200, y: -900, r: 24, flying: true };
  assert.equal(g.World.clampToArena(fly), true);
  assert.equal(fly.x, 768 - 24);
  assert.equal(fly.y, -512 + 24);

  // Camera clamps near edge (VIEW_W=768, h=432, margin=64 -> maxX=768+64-384=448, maxY=512+64-216=360)
  g.Camera.x = 2000; g.Camera.y = -2000;
  g.Camera.follow(2000, -2000, 1);
  assert.ok(g.Camera.x <= 448 + 1e-6, `Camera.x ${g.Camera.x} should be <= 448`);
  assert.ok(g.Camera.y >= -360 - 1e-6, `Camera.y ${g.Camera.y} should be >= -360`);
});

test('Same cycle refreshes destructible props on battle start while snapshot/restore and cycle change work cleanly', () => {
  const { g } = setupWorld();
  const a1 = g.World.setRectArena({ halfW: 24, halfH: 16, type: 'ice', seed: 12345 });

  // Find a rock in propPlan and break it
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

  // Refresh props for next battle in same cycle -> rock returns, terrain & biome unchanged
  g.World.refreshRectProps();
  assert.ok(g.World.propsInCircle(px, py, 20).some(p => p.type === 'rock' && p.tx === rx && p.ty === ry));
  assert.equal(g.World.arena.seed, 12345);
  assert.equal(g.World.arena.type, 'ice');

  // Snapshot & restore round-trip
  const snap = g.World.snapshot();
  assert.deepEqual({ ...snap.rectArena }, { halfW: 24, halfH: 16, type: 'ice', seed: 12345 });
  g.World.setRectArena({ halfW: 24, halfH: 16, type: 'dragon', seed: 99999 });
  assert.equal(g.World.arena.type, 'dragon');
  assert.notEqual(g.World.biome, g.Tiles.arenaBiome('ice'));
  g.World.restore(snap);
  assert.equal(g.World.arena.type, 'ice');
  assert.equal(g.World.arena.seed, 12345);
  assert.equal(g.World.biome, g.Tiles.arenaBiome('ice'));
});
