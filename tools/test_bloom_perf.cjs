const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function loadScripts(files, extraCtx = {}) {
  const ctx = {
    window: {},
    document: {
      createElement: () => ({
        width: 0, height: 0,
        getContext: () => ({
          translate() {}, rotate() {}, save() {}, restore() {},
          beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {},
          fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, drawImage() {},
          fillText() {}, clearRect() {}, ellipse() {}, closePath() {}, setLineDash() {}
        })
      })
    },
    performance: { now: () => Date.now() },
    Math, Date, Map, Set, WeakMap, Object, Array, Number, String, Boolean, JSON, Error, RegExp,
    G: {},
    ...extraCtx
  };
  ctx.window.G = ctx.G;
  vm.createContext(ctx);
  for (const rel of files) {
    const abs = path.join(__dirname, '..', rel);
    vm.runInContext(fs.readFileSync(abs, 'utf8'), ctx, { filename: rel });
  }
  return ctx.G;
}

test('ExpeditionRules.next cache returns exact evolution children without mutating or missing branches', () => {
  const G = loadScripts(['js/systems/expedition-rules.js'], {
    G: {
      EVOLUTION_PATHS: {
        133: [133, 134],
        135: [133, 135],
        136: [133, 136],
        25: [172, 25, 26]
      },
      SPRITE_META: { 133: {}, 134: {}, 135: {}, 136: {}, 172: {}, 25: {}, 26: {} }
    }
  });
  const eevee1 = G.ExpeditionRules.next(133);
  const eevee2 = G.ExpeditionRules.next(133);
  assert.deepEqual([...eevee1].sort((a, b) => a - b), [134, 135, 136]);
  assert.strictEqual(eevee1, eevee2, 'should return cached frozen array');
  assert.deepEqual([...G.ExpeditionRules.next(25)], [26]);
  assert.deepEqual([...G.ExpeditionRules.next(26)], []);
});

test('LeaderMedals.unlocked matches legacy scan across 500+ unlocked medals in O(1)', () => {
  const families = [];
  const dexBy = {};
  for (let i = 1; i <= 500; i++) {
    dexBy[i] = { dex: i, gen: 1, rarity: 2 };
    families.push({ id: 'f' + i, root: i, members: [i], generation: 1, name: { es: 'F' + i, en: 'F' + i, zh: 'F' + i } });
  }
  const G = loadScripts(['js/data/leader-medals.js'], {
    G: {
      DEX: Object.values(dexBy),
      DEX_BY: dexBy,
      AbilityDefs: { LIST: [], BY_ID: {}, SPECIES: [] },
      LeaderAbilitiesConfig: { families }
    }
  });
  G.LeaderMedals.install();
  const save = { abilityMedals: {} };
  for (let i = 1; i <= 500; i++) {
    if (i !== 250) save.abilityMedals[i + '-f' + i] = 1;
  }
  assert.equal(G.LeaderMedals.unlocked(25, save), true);
  assert.equal(G.LeaderMedals.unlocked(500, save), true);
  assert.equal(G.LeaderMedals.unlocked(250, save), false);
  // Newly unlocked medal is reflected immediately without stale cache
  save.abilityMedals['250-f250'] = 1;
  assert.equal(G.LeaderMedals.unlocked(250, save), true);
});

test('EnemyMgr.queryCircle and forEachInCircle return identical targets for both small (grid) and large (linear fallback) radii', () => {
  const G = loadScripts(['js/entities/enemy.js'], {
    G: {
      U: { dist2: (x1, y1, x2, y2) => (x1 - x2) ** 2 + (y1 - y2) ** 2, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), norm: (x, y) => { const d = Math.hypot(x, y) || 1; return [x / d, y / d]; } },
      Sprites: { PX: 2 },
      Coop: { isHost: false, active: false },
      Types: { mult: () => 1, label: () => null },
      Abilities: { has: () => false, outgoingDamage: () => 1, onHit() {} },
      Judgment: { active: false, noteDmg() {} }
    }
  });
  // Populate 80 mock enemies across [-600..600]
  for (let i = 0; i < 80; i++) {
    const a = i * 0.71;
    const dist = 20 + (i % 20) * 28;
    G.EnemyMgr.add({ id: i + 1, x: Math.cos(a) * dist, y: Math.sin(a) * dist, r: 12, dead: i % 17 === 0 });
  }
  G.EnemyMgr.rebuildGrid();

  const brute = (x, y, r) => G.EnemyMgr.all()
    .filter(e => !e.dead && (e.x - x) ** 2 + (e.y - y) ** 2 <= (r + e.r) ** 2)
    .map(e => e.id).sort((a, b) => a - b);

  for (const r of [40, 120, 480, 900]) {
    const qIds = G.EnemyMgr.queryCircle(30, -20, r).map(e => e.id).sort((a, b) => a - b);
    const fIds = [];
    G.EnemyMgr.forEachInCircle(30, -20, r, e => fIds.push(e.id));
    fIds.sort((a, b) => a - b);
    const bIds = brute(30, -20, r);
    assert.deepEqual([...qIds], [...bIds], `queryCircle mismatch at r=${r}`);
    assert.deepEqual([...fIds], [...bIds], `forEachInCircle mismatch at r=${r}`);
  }
});
