const test = require('node:test'), assert = require('node:assert/strict'), { context } = require('./battle_fixture.cjs'), noop = () => {};

function setup() {
  const s = context('zh', false), g = s.G;
  for (const f of ['js/core/settings.js', 'js/data/egg-groups.js', 'js/entities/projectile.js', 'js/systems/expedition-rules.js', 'js/systems/squad.js', 'js/systems/squad-bonds.js', 'js/systems/move-control.js', 'js/systems/move-pp.js']) s.load(f);
  g.Sprites.preload = noop;
  g.Sprites.Animator.prototype._start = noop;
  g.Combat = { clearFields: noop };
  g.Squad.begin(s.player(25));
  return s;
}

test('innate skills table covers all 966 species with primary-type innate moves outside public pools', () => {
  const { G: g } = setup();
  assert.equal(Object.keys(g.FIXED_SKILLS).length, g.DEX.length);
  assert.equal(g.DEX.length, 966);
  for (const mon of g.DEX) {
    const id = g.FIXED_SKILLS[mon.dex], m = g.Moves.BY_ID[id];
    assert.ok(m, `${mon.dex}: ${id}`);
    assert.equal(m.innate, true, `${mon.dex}: ${id} should be innate`);
    assert.equal(m.type, mon.types[0], `${mon.name}: ${id} type mismatch`);
    assert.equal(g.Moves.poolFor(mon).includes(id), false, `${mon.dex}: innate skill ${id} must stay out of public pool`);
  }
  assert.ok(Object.isFrozen(g.FIXED_SKILLS));
});

test('evolution families share familyId and multi-type branch forms switch innate variant on primary type', () => {
  const { G: g } = setup();
  for (const family of [[1, 2, 3], [4, 5, 6], [7, 8, 9], [280, 281, 282, 475], [840, 841, 842, 1011, 1019]]) {
    assert.equal(new Set(family.map(d => g.FIXED_SKILLS[d])).size, 1);
  }
  assert.equal(g.Moves.BY_ID[g.FIXED_SKILLS[133]].familyId, g.Moves.BY_ID[g.FIXED_SKILLS[134]].familyId);
  assert.notEqual(g.FIXED_SKILLS[133], g.FIXED_SKILLS[134]);
  assert.equal(g.Moves.BY_ID[g.FIXED_SKILLS[134]].type, 'water');
  assert.equal(g.Moves.BY_ID[g.FIXED_SKILLS[52]].familyId, g.Moves.BY_ID[g.FIXED_SKILLS[863]].familyId);
  assert.equal(g.Moves.BY_ID[g.FIXED_SKILLS[863]].type, 'steel');
});

test('starters and companions use innate skills at every recruitment rank', () => {
  const s = setup(), g = s.G;
  s.load('js/data/starters.js');
  assert.equal(g.startMoveOf(1), g.FIXED_SKILLS[1]);
  assert.equal(g.Moves.startFor(g.DEX_BY[1]), g.FIXED_SKILLS[1]);
  for (const rank of [1, 2, 3]) {
    const p = new g.Squad.Member(1, rank);
    assert.equal(p.moves[0].id, g.FIXED_SKILLS[1]);
    assert.equal(p.moves[0].lvl, Math.min(rank === 1 ? 1 : rank === 2 ? 3 : 5, p.moves[0].def.maxLvl));
  }
});

test('explicit trained public moves survive same-species merging and evolution instead of resetting to innate', () => {
  const s = setup(), g = s.G;
  const p = g.Squad.recruit(1, 'vine-whip');
  assert.equal(p.moves[0].id, 'vine-whip');
  g.Squad.recruit(1);
  assert.equal(g.Squad.roster.length, 2);
  assert.equal(p.rank, 1);
  g.Squad.recruit(1);
  assert.equal(g.Squad.roster.length, 1);
  assert.equal(p.dex, 2);
  assert.equal(p.rank, 2);
  assert.equal(p.moves[0].id, 'vine-whip');
  assert.equal(p.moves[0].lvl, 3);
});
