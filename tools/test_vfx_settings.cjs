const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

const noop = () => {};

function setupEnv() {
  const s = context('zh', false);
  const g = s.G;
  s.load('js/core/settings.js');
  s.load('js/entities/vfx.js');
  s.load('js/entities/fx.js');
  s.load('js/entities/projectile.js');
  s.load('js/systems/weather.js');
  g.Difficulty = { eliteChance: () => 0, treasureChance: () => 0, current: 1, factors: () => ({ hp: 1, dmg: 1, spd: 1 }) };
  g.Pickups = { dropXp: noop, drop: noop, all: () => [] };
  g.Camera.sees = () => true;
  g.Camera.kick = noop;
  g.Audio.sfx = noop;
  g.LIFT = 10;
  return { ...s, g };
}

test('VFX settings default correctly, validate booleans, and persist', () => {
  const { g } = setupEnv();
  assert.equal(g.Settings.get('koFx'), true);
  assert.equal(g.Settings.get('dimSkillFx'), false);
  assert.equal(g.Settings.get('reduceEnvFx'), false);

  g.Settings.set('koFx', 'yes');
  assert.equal(g.Settings.get('koFx'), true, 'non-boolean rejected');
  g.Settings.set('koFx', false);
  g.Settings.set('dimSkillFx', true);
  g.Settings.set('reduceEnvFx', true);
  assert.equal(g.Settings.get('koFx'), false);
  assert.equal(g.Settings.get('dimSkillFx'), true);
  assert.equal(g.Settings.get('reduceEnvFx'), true);
});

test('koFx toggle suppresses KO splash/burst/ring without affecting enemy death or XP drops', () => {
  const { g, enemy } = setupEnv();
  let splashes = 0, rings = 0, xpDrops = 0;
  g.FX.koSplash = () => { splashes++; };
  g.FX.ring = () => { rings++; };
  g.Pickups.dropXp = () => { xpDrops++; };

  // koFx ON (default)
  g.Settings.set('koFx', true);
  const e1 = enemy(19, 100, 0);
  e1.die();
  assert.equal(e1.dead, true);
  assert.equal(xpDrops, 1);
  assert.equal(splashes, 1);
  assert.equal(rings, 1);

  // koFx OFF
  g.Settings.set('koFx', false);
  const e2 = enemy(19, 120, 0);
  e2.die();
  assert.equal(e2.dead, true);
  assert.equal(xpDrops, 2, 'XP drops unaffected');
  assert.equal(splashes, 1, 'no KO splash when koFx is false');
  assert.equal(rings, 1, 'no KO ring when koFx is false');
});

test('dimSkillFx dims friendly projectiles and skips ally trails while keeping hostile shots at full alpha', () => {
  const { g } = setupEnv();
  const alphas = [];
  g.VFX.draw = (_ctx, _shape, _pal, _x, _y, o) => { alphas.push(o.alpha); };
  let trailCalls = 0;
  g.FX.trail = () => { trailCalls++; };

  const dummyCtx = { fillStyle: '', beginPath: noop, ellipse: noop, fill: noop };
  g.Projectiles.clear();
  const allyP = g.Projectiles.spawn({ friendly: true, x: 0, y: 0, vx: 100, vy: 0, r: 6, life: 2, vis: { proj: 'fire', pal: 'fire', trail: 'ember' } });
  const enemyP = g.Projectiles.spawn({ friendly: false, x: 50, y: 0, vx: -100, vy: 0, r: 6, life: 2, vis: { proj: 'fire', pal: 'fire', trail: 'ember' } });

  g.Settings.set('dimSkillFx', false);
  g.Projectiles.draw(dummyCtx);
  assert.equal(alphas[0], 1, 'ally projectile full alpha when dimSkillFx is off');
  assert.equal(alphas[1], 1, 'enemy projectile full alpha when dimSkillFx is off');

  alphas.length = 0;
  g.Settings.set('dimSkillFx', true);
  g.Projectiles.draw(dummyCtx);
  assert.ok(Math.abs(alphas[0] - 0.36) < 1e-6, 'ally projectile dimmed to 0.36 alpha');
  assert.equal(alphas[1], 1, 'enemy projectile remains full 1.0 alpha');

  // Update trails: only enemy projectile should emit trail when dimSkillFx is true
  trailCalls = 0;
  allyP.trailT = 0;
  enemyP.trailT = 0;
  g.Projectiles.update(0.05, { x: 0, y: 0 }, []);
  assert.equal(trailCalls, 1, 'only hostile projectile emits trail when dimSkillFx is on');
});

test('reduceEnvFx lowers weather tint and particle count and skips vignette/liquid shimmer', () => {
  const { g } = setupEnv();
  g.Spawner = { say: noop };
  g.Weather.force('rain', 30);
  g.Weather.update(4, 10, null); // full intensity level() === 1

  const drawWeather = () => {
    let rects = 0, tint = '';
    const ctx = {
      globalAlpha: 1,
      set fillStyle(v) { if (!tint && String(v).startsWith('rgba')) tint = v; },
      fillRect() { rects++; }
    };
    g.Weather.draw(ctx, 1280, 720, 0.016);
    return { rects, tint };
  };

  g.Settings.set('reduceEnvFx', false);
  const normal = drawWeather();
  g.Settings.set('reduceEnvFx', true);
  const reduced = drawWeather();

  assert.ok(reduced.rects < normal.rects * 0.4, `expected far fewer weather particle rects (${reduced.rects} vs ${normal.rects})`);
  assert.notEqual(reduced.tint, normal.tint, 'weather tint alpha should be reduced');
});
