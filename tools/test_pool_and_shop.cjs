const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

const noop = () => {};

function setupEnv() {
  const s = context('zh', false);
  const g = s.G;
  for (const f of [
    'js/data/expedition-quality.js',
    'js/systems/expedition-quality.js',
    'js/core/settings.js',
    'js/data/egg-groups.js',
    'js/entities/projectile.js',
    'js/systems/expedition-rules.js',
    'js/systems/squad.js',
    'js/systems/squad-bonds.js',
    'js/data/expedition-lang.js',
    'js/ui/expedition-event-ui.js',
    'js/systems/expedition.js'
  ]) s.load(f);

  const nodes = new Map();
  const makeEl = (tag = 'div') => {
    const classes = new Set();
    return {
      tagName: String(tag).toUpperCase(),
      children: [],
      style: { setProperty: noop, removeProperty: noop },
      classList: {
        add(...a) { for (const c of a) if (c) classes.add(c); },
        remove(...a) { for (const c of a) classes.delete(c); },
        contains(c) { return classes.has(c); }
      },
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
    };
  };

  s.document.getElementById = id => (nodes.has(id) ? nodes.get(id) : (nodes.set(id, makeEl()), nodes.get(id)));
  s.document.createElement = tag => makeEl(tag);
  s.document.body = makeEl('body');
  s.requestAnimationFrame = noop;

  g.Sprites.preload = noop;
  g.UI.spriteCanvas = () => makeEl('canvas');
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
  g.Combat = { clearFields: noop };
  g.Pickups = { clear: noop, drop: noop, all: () => [] };
  g.Hazards = { clear: noop };
  g.Path.clear = noop;
  g.Touch = { reset: noop };
  g.Difficulty = { eliteChance: () => 0, current: 1, factors: () => ({ hp: 1, dmg: 1, spd: 1 }) };
  g.Spawner = { SHINY_RATE: 0 };

  const E = g.Expedition;
  E.begin(s.player(25)); // Pikachu: electric, egg groups [5, 6] (Field / Fairy), move thunder-shock (projectile)
  return { ...s, g, E };
}

test('filterRunPool filters run Pokémon by type, class/egg tag, quality rarity and keyword', () => {
  const { E } = setupEnv();
  const gens = [1, 2, 3];
  const allRecruit = E.filterRunPool(gens, { mode: 'recruit' });
  assert.ok(allRecruit.length > 20, 'Kanto/Johto/Hoenn recruit pool should be populated');

  const fireOnly = E.filterRunPool(gens, { mode: 'recruit', type: 'fire' });
  assert.ok(fireOnly.length > 0);
  assert.ok(fireOnly.every(e => e.types.includes('fire')));

  const sample = fireOnly[0];
  const bySkill = E.filterRunPool(gens, { mode: 'recruit', tag: 'skill:' + sample.skillGroup });
  assert.ok(bySkill.length > 0);
  assert.ok(bySkill.every(e => e.skillGroup === sample.skillGroup));

  const byEgg = E.filterRunPool(gens, { mode: 'recruit', tag: 'egg:' + sample.eggs[0] });
  assert.ok(byEgg.length > 0);
  assert.ok(byEgg.every(e => e.eggs.includes(sample.eggs[0])));

  const byQuality = E.filterRunPool(gens, { mode: 'recruit', quality: String(sample.quality) });
  assert.ok(byQuality.length > 0);
  assert.ok(byQuality.every(e => e.quality === sample.quality));

  const combined = E.filterRunPool(gens, {
    mode: 'recruit',
    type: 'fire',
    tag: 'skill:' + sample.skillGroup,
    quality: String(sample.quality),
    query: sample.name
  });
  assert.ok(combined.some(e => e.dex === sample.dex));

  const enemies = E.filterRunPool(gens, { mode: 'enemy' });
  assert.ok(enemies.some(e => e.dex === 493), 'enemy pool includes Arceus');
});

test('shop highlightSquad tags mark only tags matching current squad actors with journey-tag-match', () => {
  const { g, E } = setupEnv();
  // Captain is Pikachu (electric). Check Charmander (fire) vs Magnemite (electric/steel)
  const charmander = g.DEX_BY[4];
  const charMove = g.Moves.instance(g.FIXED_SKILLS?.[4] || g.Moves.startFor(charmander), 1);
  const charTags = E.tags({ mon: charmander, dex: 4, rank: 1, moves: [charMove] }, { highlightSquad: true });
  const charTypeChip = charTags.children.find(c => c.dataset.tagKind === 'type' && c.dataset.tagId === 'fire');
  assert.ok(charTypeChip, 'fire chip exists');
  assert.equal(charTypeChip.classList.contains('journey-tag-match'), false, 'fire is not in Pikachu-only squad');

  const magnemite = g.DEX_BY[81];
  const magMove = g.Moves.instance(g.FIXED_SKILLS?.[81] || g.Moves.startFor(magnemite), 1);
  const magTags = E.tags({ mon: magnemite, dex: 81, rank: 1, moves: [magMove] }, { highlightSquad: true });
  const elecChip = magTags.children.find(c => c.dataset.tagKind === 'type' && c.dataset.tagId === 'electric');
  const steelChip = magTags.children.find(c => c.dataset.tagKind === 'type' && c.dataset.tagId === 'steel');
  assert.ok(elecChip && steelChip, 'both electric and steel chips exist separately');
  assert.equal(elecChip.classList.contains('journey-tag-match'), true, 'electric matches Pikachu captain and flashes');
  assert.equal(elecChip.dataset.squadMatch, 'true');
  assert.equal(steelChip.classList.contains('journey-tag-match'), false, 'steel does not match Pikachu captain');
});
