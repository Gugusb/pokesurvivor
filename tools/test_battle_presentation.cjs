const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

const noop = () => {};

function setupEnv() {
  const s = context('zh', false);
  const g = s.G;
  for (const f of [
    'js/data/unique-items.js',
    'js/data/expedition-quality.js',
    'js/systems/expedition-quality.js',
    'js/core/settings.js',
    'js/data/egg-groups.js',
    'js/entities/projectile.js',
    'js/entities/pickup.js',
    'js/systems/expedition-rules.js',
    'js/systems/squad.js',
    'js/systems/squad-bonds.js',
    'js/data/expedition-lang.js',
    'js/ui/expedition-event-ui.js',
    'js/systems/expedition.js'
  ]) s.load(f);

  const nodes = new Map();
  const el = () => ({
    children: [],
    style: { setProperty: noop, removeProperty: noop },
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    dataset: {},
    append(...a) {
      this.children.push(...a);
      for (const n of a) if (n && n.id) nodes.set(n.id, n);
    },
    replaceChildren() { this.children = []; },
    setAttribute: noop,
    scrollIntoView: noop,
    querySelector: () => null,
    remove() { nodes.delete(this.id); }
  });

  s.document.getElementById = id => (
    id === 'expedition-battle-result'
      ? (nodes.get(id) || null)
      : (nodes.has(id) ? nodes.get(id) : (nodes.set(id, el()), nodes.get(id)))
  );
  s.document.createElement = el;
  s.document.body = el();
  s.requestAnimationFrame = noop;

  g.Sprites.preload = noop;
  g.UI.spriteCanvas = el;
  g.UI.show = noop;
  g.UI.hideAll = noop;
  g.Icons = { html: () => '' };
  g.Game.expeditionPause = () => { g.Game.state = 'journey'; };
  g.Game.expeditionResume = () => { g.Game.state = 'playing'; };
  g.Game.loot = {};
  g.Game.scoreEvent = noop;
  g.World.setBiome = noop;
  g.World.isFree = () => true;
  g.EnemyMgr.clear = () => { s.enemies.length = 0; };
  g.EnemyMgr.update = noop;
  Object.defineProperty(g.EnemyMgr, 'count', { get: () => s.enemies.length });
  g.Combat = { clearFields: noop };
  g.Hazards = { clear: noop };
  g.Path.clear = noop;
  g.Touch = { reset: noop };
  g.Difficulty = { eliteChance: () => 0, treasureChance: () => 1, current: 1, factors: () => ({ hp: 1, dmg: 1, spd: 1 }) };
  g.Spawner = { SHINY_RATE: 0 };

  const E = g.Expedition;
  E.begin(s.player(25));
  E.run.map[1][3].kind = 'battle';
  E.choose(1, 3);
  return { ...s, g, E, nodes };
}

test('battle outro runs 1.5s slowmo at 0.5x then 1.0s departure before battle-result banner', () => {
  const s = setupEnv();
  const { g, E, nodes, enemies } = s;
  const r = E.run;
  r.spawned = r.wave.count;
  r.pendingSpawns = [];
  const survivor = s.enemy(19, 100, 0);
  survivor.expedition = true;

  // Trigger timeout battle end
  E.tick(r.wave.duration);
  assert.equal(E.phase, 'battle-outro');
  assert.equal(E.inOutro, true);
  assert.equal(E.outroStage, 'slowmo');
  assert.equal(E.OUTRO_SLOWMO_S, 1.5);
  assert.equal(E.OUTRO_DEPART_S, 1.0);
  assert.equal(E.OUTRO_SPEED, 0.5);
  assert.equal(nodes.has('expedition-battle-result'), false);
  assert.equal(E.enemyDepartProgress(), 0);
  assert.equal(E.allyTeleportProgress(), 0);

  // During 1.5s slowmo: player cannot take damage
  const hpBefore = r.captain.hp;
  assert.equal(r.captain.hurt(50, 'fire', true), false);
  assert.equal(r.captain.hp, hpBefore);

  // During 1.5s slowmo: killing an enemy gives 0 kills, 0 XP/coin/treasure drops, and does NOT change squadDamage
  const killsBefore = r.kills;
  const pickupsBefore = g.Pickups.all().length;
  survivor.die();
  assert.equal(survivor.dead, true);
  assert.equal(r.kills, killsBefore);
  assert.equal(g.Pickups.all().length, pickupsBefore);

  // Advance 1.4s real time -> still slowmo
  for (let i = 0; i < 14; i++) assert.equal(E.tickOutro(0.1), 'slowmo');
  assert.equal(E.outroStage, 'slowmo');

  // Cross 1.5s -> enters depart stage
  E.tickOutro(0.1);
  assert.equal(E.outroStage, 'depart');
  assert.equal(E.enemyDepartProgress(), 0);
  assert.equal(E.allyTeleportProgress(), 0);

  // Advance 0.5s into depart -> halfway animation
  for (let i = 0; i < 5; i++) assert.equal(E.tickOutro(0.1), 'depart');
  assert.ok(Math.abs(E.enemyDepartProgress() - 0.5) < 1e-6);
  assert.ok(Math.abs(E.allyTeleportProgress() - 0.5) < 1e-6);
  assert.equal(nodes.has('expedition-battle-result'), false);

  // Finish remaining 0.5s of depart -> transitions to battle-result with snapshotted damage from before slowmo kill
  for (let i = 0; i < 4; i++) assert.equal(E.tickOutro(0.1), 'depart');
  assert.equal(E.tickOutro(0.1), 'done');
  assert.equal(E.phase, 'battle-result');
  assert.equal(E.inOutro, false);
  assert.equal(nodes.has('expedition-battle-result'), true);
  assert.equal(r.squadDamage.normal, 1, 'snapshotted survivor damage must not be erased by slow-mo kill');
});

test('non-boss item pickups queue for chest unboxing; Accept grants and records, Discard skips, Boss chest untouched', () => {
  const s = setupEnv();
  const { g, E } = s;
  const r = E.run;
  const cap = r.captain;

  // recordPickup ignores item kind in expedition (deferred until Accept), keeps bossChest
  E.recordPickup({ kind: 'item', value: 'u_king_mirror' });
  E.recordPickup({ kind: 'bossChest', value: 1 });
  assert.equal(r.loot['item:u_king_mirror'], undefined);
  assert.equal(r.loot.bossChest, 1);

  // Queue unique item + duplicate unique item (must deduplicate) + stackable item
  const q1 = E.queueChestItem('u_king_mirror');
  const q2 = E.queueChestItem('u_king_mirror');
  const q3 = E.queueChestItem('leftovers');
  assert.equal(q1, 'u_king_mirror');
  assert.notEqual(q2, 'u_king_mirror', 'duplicate unique item should reroll to another item');
  assert.equal(q3, 'leftovers');
  assert.equal(r.pendingChestItems.length, 3);
  assert.equal(g.Items.count(cap, 'u_king_mirror'), 0, 'queued item must not be auto-granted before Accept');

  // Accept q1, Discard q2, Accept q3
  assert.equal(E.resolveChestItem(q1, true), true);
  assert.equal(E.resolveChestItem(q2, false), false);
  assert.equal(E.resolveChestItem(q3, true), true);

  assert.equal(g.Items.count(cap, q1), 1);
  assert.equal(g.Items.count(cap, q2), 0);
  assert.equal(g.Items.count(cap, q3), 1);
  assert.equal(r.loot['item:' + q1], 1);
  assert.equal(r.loot['item:' + q2], undefined);
  assert.equal(r.loot['item:' + q3], 1);
  assert.deepEqual([...r.unboxedItems], [q1, q3]);
});
