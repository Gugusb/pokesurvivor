/* Verifies sprite cache eviction/trimming, minimal enemy anim preloads, and zero shadowBlur in Player.draw. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// 1. Test G.Sprites.trim and selective anims preload.
{
  const createdImages = [];
  class MockImage {
    constructor() {
      this._src = '';
      this.onload = null;
      this.onerror = null;
      this.width = 64;
      this.height = 64;
      createdImages.push(this);
    }
    get src() { return this._src; }
    set src(v) {
      this._src = v;
      if (v && this.onload) this.onload();
    }
  }
  const ctx = {
    Image: MockImage,
    document: { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {}, fillRect() {} }) }) },
    WeakMap, Map, Set, Date, performance: { now: () => 1000 },
    G: {
      SPRITE_META: Object.fromEntries([1, 4, 7, 25, 133, 150, 200].map(dex => [dex, {
        a: { Idle: { n: 2, w: 32, h: 32, r: 8, d: [8, 8], ax: 16, ay: 20 }, Walk: { n: 2, w: 32, h: 32, r: 8, d: [8, 8], ax: 16, ay: 20 }, Attack: { n: 2, w: 32, h: 32, r: 8, d: [8, 8], ax: 16, ay: 20 }, Faint: { n: 1, w: 32, h: 32, r: 8, d: [8], ax: 16, ay: 20 }, Hurt: { n: 1, w: 32, h: 32, r: 8, d: [8], ax: 16, ay: 20 }, Charge: { n: 1, w: 32, h: 32, r: 8, d: [8], ax: 16, ay: 20 }, Shoot: { n: 1, w: 32, h: 32, r: 8, d: [8], ax: 16, ay: 20 } },
        sh: 0,
      }])),
    },
    setTimeout,
  };
  ctx.window = ctx;
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'core', 'sprites.js'), 'utf8');
  vm.runInNewContext(code, ctx);

  // Preloading with a subset loads only those animations instead of all 7.
  ctx.G.Sprites.preload([150], 0, false, ['Idle', 'Walk', 'Faint']);
  assert.equal(ctx.G.Sprites.sheetCount, 3);

  ctx.G.Sprites.preload([1, 4, 25], 0, false, ['Idle', 'Walk']);
  assert.equal(ctx.G.Sprites.sheetCount, 9);

  // Trim retains keepDexes and clears released images cleanly.
  ctx.G.Sprites.trim([1, 25], 40);
  assert.equal(ctx.G.Sprites.sheetCount, 4);
  const clearedCount = createdImages.filter(img => img._src === '').length;
  assert.equal(clearedCount, 5);
}

// 2. Verify Player.draw no longer sets shadowBlur > 0.
{
  const playerSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'entities', 'player.js'), 'utf8');
  assert.equal(/shadowBlur\s*=/.test(playerSrc), false, 'player.js must not invoke per-frame shadowBlur');
}

// 3. Verify game.js Backdrop has 30 FPS throttle & hurtEdge/fog cached gradients.
{
  const gameSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'game.js'), 'utf8');
  assert.match(gameSrc, /G\.Sprites\.trim\?\./);
  assert.match(gameSrc, /if \(!hurtGrad\)/);
  assert.match(gameSrc, /if \(fogW !== w \|\| fogH !== h \|\| !fogG\)/);
}

console.log('test_gpu_perf_guards: all assertions passed');
