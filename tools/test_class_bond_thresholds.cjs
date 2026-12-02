const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

const EXPECTED_TIER2 = {
  projectile: 6,
  melee: 6,
  beam: 7,
  chain: 7,
  area: 8,
  bloom: 5,
  orbit: 8,
  summon: 7,
  buff: 5
};

const SAMPLE_MOVES = {
  projectile: 'ember',
  melee: 'tackle',
  beam: 'watergun',
  chain: 'thundershock',
  area: 'meteor',
  bloom: 'petalblizzard',
  orbit: 'rockorbit',
  summon: 'seedbomb'
};

function setupClass(kind, speciesCount, lang = 'zh') {
  const s = context(lang, false), g = s.G;
  for (const f of [
    'js/core/settings.js', 'js/data/egg-groups.js', 'js/data/starter-items.js',
    'js/systems/expedition-rules.js', 'js/systems/squad.js', 'js/systems/squad-bonds.js'
  ]) s.load(f);
  g.Sprites.preload = () => {};
  g.Sprites.Animator.prototype._start = () => {};
  g.FX = new Proxy({}, { get: (t, k) => t[k] || (() => {}) });
  const enemy = { id: 1, x: 20, y: 0, r: 10, dead: false };
  g.EnemyMgr.queryCircle = () => [enemy];

  const run = g.Economy.create();
  run.trainerLevel = 10;
  run.phase = 'combat';
  g.Expedition = { run };
  const cap = s.player(25);
  g.Squad.begin(cap);
  g.Squad.syncTrainer();

  const moveKind = kind === 'summon' ? 'turret' : kind === 'bloom' ? 'nova' : kind;
  const makeUnit = dex => {
    const p = g.Squad.recruit(dex);
    assert.ok(p, `failed to recruit dex ${dex}`);
    const m = { ...g.Moves.instance(SAMPLE_MOVES[kind] || 'ember', 1), kind: moveKind, dmg: 100, radius: 40, speed: 120, size: 10, count: 1 };
    p.moves = [m]; p.slots = [p.moves]; p.active = 0; p.healed = 0;
    p.heal = n => { p.healed += n; };
    return p;
  };

  const capM = { ...g.Moves.instance(SAMPLE_MOVES[kind] || 'ember', 1), kind: moveKind, dmg: 100, radius: 40, speed: 120, size: 10, count: 1 };
  cap.moves = [capM]; cap.slots = [cap.moves];

  const companionDex = [1, 4, 7, 10, 13, 16, 19, 21, 23];
  const companionsToAdd = Math.max(0, speciesCount - 1);
  // Ensure slots allow up to 8 companions (captain + 7 companions = 8 total species)
  run.purchases = { POP_CAP: 1 };
  run.extraPopPurchases = 2;
  g.Squad.syncTrainer();
  for (let i = 0; i < companionsToAdd; i++) makeUnit(companionDex[i]);
  g.Squad.refresh();
  const unit = g.Squad.deployed()[0] || cap;
  return { s, g, unit, cap, move: unit.moves[0] };
}

test('per-class tier-2 thresholds match expected values and gate effects cleanly', () => {
  const ctx0 = setupClass('projectile', 1);
  for (const [kind, th2] of Object.entries(EXPECTED_TIER2)) {
    assert.deepEqual(Array.from(ctx0.g.SquadBonds.thresholds(kind)), [3, th2], `${kind} thresholds mismatch`);
  }

  for (const [kind, th2] of Object.entries(EXPECTED_TIER2)) {
    // At th2 - 1: still Tier 1 (tier === 3)
    const pre = setupClass(kind, th2 - 1);
    const stPre = pre.g.SquadBonds.state(kind);
    assert.equal(stPre.count, th2 - 1, `${kind} pre count`);
    assert.equal(stPre.tier, 3, `${kind} should remain at tier 3 at ${th2 - 1} species`);
    if (kind !== 'buff') {
      assert.match(pre.g.SquadBonds.description(kind), new RegExp(`${th2}名不同宝可梦解锁二级效果`));
    }

    // At th2: activates Tier 2
    const full = setupClass(kind, th2);
    const stFull = full.g.SquadBonds.state(kind);
    assert.equal(stFull.count, th2, `${kind} full count`);
    assert.equal(stFull.tier, th2, `${kind} should unlock tier ${th2} at ${th2} species`);

    if (kind === 'projectile') {
      assert.equal(full.g.SquadBonds.move(pre.unit, pre.move).bondRecall, undefined);
      const v = full.g.SquadBonds.move(full.unit, full.move);
      assert.equal(v.bondRecall, true);
      assert.equal(v.pierce, (full.move.pierce || 0) + 3);
      assert.equal(v.bondCritFactor, 1.5);
    } else if (kind === 'melee') {
      assert.equal(pre.g.SquadBonds.agilityPct(pre.unit, pre.move), 0);
      pre.g.SquadBonds.afterHit(pre.unit, { dead: false }, pre.move, 100);
      assert.equal(pre.unit.healed, 0);
      assert.ok(full.g.SquadBonds.agilityPct(full.unit, full.move) > 0);
      full.g.SquadBonds.afterHit(full.unit, { dead: false }, full.move, 100);
      assert.ok(full.unit.healed > 0);
    } else if (kind === 'beam') {
      assert.equal(pre.g.SquadBonds.move(pre.unit, pre.move).bondSustain, false);
      assert.equal(full.g.SquadBonds.move(full.unit, full.move).bondSustain, true);
    } else if (kind === 'chain') {
      assert.equal(pre.g.SquadBonds.agilityPct(pre.unit, pre.move), 0);
      assert.equal(pre.g.SquadBonds.move(pre.unit, pre.move).bondChain, false);
      assert.ok(full.g.SquadBonds.agilityPct(full.unit, full.move) > 0);
      assert.equal(full.g.SquadBonds.move(full.unit, full.move).bondChain, true);
    } else if (kind === 'area') {
      assert.equal(pre.g.SquadBonds.move(pre.unit, pre.move).bondArea, undefined);
      const v = full.g.SquadBonds.move(full.unit, full.move);
      assert.equal(v.bondArea, true);
      assert.equal(v.bondPlacement, 2);
    } else if (kind === 'bloom') {
      const vp = pre.g.SquadBonds.move(pre.unit, pre.move);
      assert.equal(vp.bondStun, undefined);
      assert.equal(vp.radius, 40);
      const vf = full.g.SquadBonds.move(full.unit, full.move);
      assert.equal(vf.bondStun, 1);
      assert.equal(vf.bondSlow, 0.5);
      assert.equal(vf.radius, 120);
    } else if (kind === 'orbit') {
      assert.equal(pre.g.SquadBonds.move(pre.unit, pre.move).bondLaunch, false);
      assert.equal(full.g.SquadBonds.move(full.unit, full.move).bondLaunch, true);
    } else if (kind === 'summon') {
      assert.equal(pre.g.SquadBonds.move(pre.unit, pre.move).bondTargets, undefined);
      assert.equal(full.g.SquadBonds.move(full.unit, full.move).bondTargets, 3);
    }
  }
});
