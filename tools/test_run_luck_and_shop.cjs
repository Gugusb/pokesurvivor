'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

function setup(lang = 'zh') {
  const s = context(lang, false);
  const { G } = s;
  for (const f of [
    'js/data/egg-groups.js',
    'js/data/expedition-quality.js',
    'js/systems/expedition-quality.js',
    'js/data/starter-items.js',
    'js/data/breakthrough-items.js',
    'js/data/expedition-cards.js',
    'js/data/unique-items.js',
    'js/systems/card-packs.js',
    'js/systems/league-rank.js',
    'js/systems/run-luck.js',
    'js/systems/expedition-rules.js',
    'js/systems/unit-pool.js',
    'js/systems/expedition-supplies.js',
    'js/systems/squad.js',
    'js/systems/squad-bonds.js'
  ]) s.load(f);
  G.Sprites.preload = () => {};
  G.Sprites.Animator.prototype._start = () => {};
  // Unlock all card-pack items so every item can be tested for legality
  G.DB.save.cardPack = G.CardPacks.normalize(G.DB.save);
  for (const it of G.Items.LIST) {
    if (it.unlock) G.DB.save.cardPack.taken['item:' + it.id] = 1;
  }
  return { s, G };
}

test('1. Hidden luck coefficient: 0-100 base, +10 per loss up to +30 (resets on clear), R1-R4 multipliers', () => {
  const { G } = setup();
  const L = G.RunLuck;

  // Base bounds [0..100]
  const rMin = { leagueTier: 5 };
  L.initRun(rMin, { expeditionLossStreak: 0 }, () => 0);
  assert.equal(rMin.luck, 0);

  const rMax = { leagueTier: 5 };
  L.initRun(rMax, { expeditionLossStreak: 0 }, () => 0.999999);
  assert.equal(rMax.luck, 100);

  // Loss streak +10 per defeat, capped at +30, resets to 0 on victory
  const save = { expeditionLossStreak: 0 };
  assert.equal(L.lossStreakBonus(save), 0);
  L.recordOutcome(save, false);
  assert.equal(save.expeditionLossStreak, 1);
  assert.equal(L.lossStreakBonus(save), 10);
  L.recordOutcome(save, false);
  assert.equal(L.lossStreakBonus(save), 20);
  L.recordOutcome(save, false);
  assert.equal(L.lossStreakBonus(save), 30);
  L.recordOutcome(save, false);
  assert.equal(save.expeditionLossStreak, 4);
  assert.equal(L.lossStreakBonus(save), 30, 'capped at +30');

  // R1-R4 multipliers (+60%, +40%, +20%, +10%), R5+ = +0%
  close(L.compute(50, save, 1), (50 + 30) * 1.6); // 128
  close(L.compute(50, save, 2), (50 + 30) * 1.4); // 112
  close(L.compute(50, save, 3), (50 + 30) * 1.2); // 96
  close(L.compute(50, save, 4), (50 + 30) * 1.1); // 88
  close(L.compute(50, save, 5), 80);
  close(L.compute(100, save, 1), 208);

  // Victory clears loss streak
  L.recordOutcome(save, true);
  assert.equal(save.expeditionLossStreak, 0);
  assert.equal(L.lossStreakBonus(save), 0);
});

test('2 & 5. Low-rank shop owned pity removed & initial Pokémon shop slot count is 3', () => {
  const { G } = setup();
  assert.equal(G.EconomyConfig.shop.unitSlotCount, 3);
  for (const tier of [1, 2, 3, 4]) {
    assert.equal(G.LeagueRank.rules(tier).pityEvery, 0);
    assert.equal(G.LeagueRank.pityShop({ leagueTier: tier, rankRefreshCount: 4 }), false);
  }
});

test('3. All 158 legacy and unique items have valid localized tags while preserving 28 core unique tags', () => {
  const { G } = setup('zh');
  assert.equal(Object.keys(G.UNIQUE_ITEM_TAGS).length, 28);
  assert.ok(G.Items.LIST.length >= 158);
  for (const it of G.Items.LIST) {
    const tags = G.Items.tagsOf(it.id);
    assert.ok(Array.isArray(tags) && tags.length >= 1, `missing tags on item ${it.id}`);
    for (const t of tags) {
      const lbl = G.Items.tagLabel(t);
      assert.ok(lbl && lbl !== t, `missing localized tagLabel for "${t}" on ${it.id}, got "${lbl}"`);
    }
  }
  // Check representative legacy items
  assert.deepEqual([...G.Items.tagsOf('leftovers')], ['survival']);
  assert.deepEqual([...G.Items.tagsOf('charcoal')], ['fire', 'attack']);
  assert.deepEqual([...G.Items.tagsOf('twistedspoon')], ['psychic', 'attack']);
  assert.deepEqual([...G.Items.tagsOf('couragemedal')], ['melee', 'pp']);
  assert.deepEqual([...G.Items.tagsOf('ejectbutton')], ['survival', 'pp']);
  assert.deepEqual([...G.Items.tagsOf('interestbond')], ['economy']);
  assert.equal(G.Items.tagLabel('fire'), '火');
  assert.equal(G.Items.tagLabel('economy'), '经济');
});

test('4. Explicit 15-kind skill labels distinguish sub-kinds like cone vs projectile bond group', () => {
  const { G } = setup('zh');
  const expectedZh = {
    projectile: '投射物', boomerang: '回旋镖', cone: '扇形',
    melee: '近战', dash: '冲刺', beam: '能量柱', chain: '连锁',
    meteor: '陨石', trail: '路径', nova: '新星', aura: '光环',
    orbit: '环绕', mine: '地雷', turret: '炮台', buff: '增益'
  };
  for (const [k, zh] of Object.entries(expectedZh)) {
    assert.equal(G.Moves.kindLabel(k), zh);
  }
  const flame = G.Moves.BY_ID['flamethrower'];
  assert.equal(flame.kind, 'cone');
  assert.equal(G.Moves.kindLabel(flame), '扇形');
  assert.equal(G.SquadBonds.label(flame.kind), '投射物');

  G.I18n.lang = 'en';
  assert.equal(G.Moves.kindLabel(flame), 'Cone');
  G.I18n.lang = 'es';
  assert.equal(G.Moves.kindLabel(flame), 'Abanico');
});

test('6. Luck synergy probability curve, exact linear squad weighting (excluding reserves), and legal fallback', () => {
  const { s, G } = setup('zh');
  const L = G.RunLuck;

  // Piecewise linear trigger probability: 0->10%, 75->20%, 150->30%, 225->32.5%, 300->35%
  close(L.triggerChance(-10), 0.10);
  close(L.triggerChance(0), 0.10);
  close(L.triggerChance(75), 0.20);
  close(L.triggerChance(150), 0.30);
  close(L.triggerChance(225), 0.325);
  close(L.triggerChance(300), 0.35);
  close(L.triggerChance(500), 0.35);

  // Build a deployed squad with exact known tag counts + a benched reserve Pokémon that MUST NOT count
  const cap = s.player(6); // Charizard (fire/flying)
  cap.moves = [G.Moves.instance('flamethrower', 1)]; // cone -> projectile group
  cap.slots = [cap.moves];
  G.Game.player = cap;
  const run = { ...G.Economy.create(), captain: cap, pool: G.DEX.filter(p => p.gen === 1), trainerLevel: 5, leagueTier: 5, luck: 300, emblems: {}, phase: 'shop' };
  G.Expedition = { active: true, run };
  G.Squad.begin(cap);
  G.Squad.syncTrainer();

  // Deploy Pikachu (electric, beam) and Abra (psychic, beam)
  const p1 = G.Squad.recruit(25, 'hyper-beam', 1); // electric, beam
  const p2 = G.Squad.recruit(63, 'psybeam', 1);    // psychic, beam
  assert.ok(G.Squad.deployed().includes(p1));
  assert.ok(G.Squad.deployed().includes(p2));

  // Bench Squirtle (water, nova) in reserve — must NOT contribute to squadTagWeights!
  const benched = G.Squad.recruit(7, 'water-pulse', 1);
  G.Squad.bench(benched);
  assert.equal(G.Squad.deployed().includes(benched), false);

  G.SquadBonds.refresh();
  const weights = L.squadTagWeights(run);
  assert.ok(!weights.some(w => w.category === 'types' && w.id === 'water'), 'benched water type must not be counted');
  assert.ok(weights.some(w => w.category === 'skill' && w.id === 'projectile' && w.weight === 1));
  assert.ok(weights.some(w => w.category === 'skill' && w.id === 'beam' && w.weight === 2));
  assert.ok(weights.some(w => w.category === 'types' && w.id === 'fire' && w.weight === 1));
  assert.ok(weights.some(w => w.category === 'types' && w.id === 'psychic' && w.weight === 1));

  // Verify exact user example math (projectile=5, beam=3, fire=4, psychic=2 -> total 14; 7 -> beam, 13 -> psychic)
  const origCount = G.SquadBonds.count;
  G.SquadBonds.count = (cat, id) => {
    if (cat === 'skill' && id === 'projectile') return 5;
    if (cat === 'skill' && id === 'beam') return 3;
    if (cat === 'types' && id === 'fire') return 4;
    if (cat === 'types' && id === 'psychic') return 2;
    return 0;
  };
  const exWeights = L.squadTagWeights(run);
  assert.equal(exWeights.reduce((n, e) => n + e.weight, 0), 14);
  // rng = 6/14 -> floor(6) + 1 = 7 -> beam
  const pick7 = L.pickSquadTag(run, () => 6 / 14);
  assert.deepEqual({ category: pick7.category, id: pick7.id }, { category: 'skill', id: 'beam' });
  // rng = 12/14 -> floor(12) + 1 = 13 -> psychic
  const pick13 = L.pickSquadTag(run, () => 12 / 14);
  assert.deepEqual({ category: pick13.category, id: pick13.id }, { category: 'types', id: 'psychic' });

  // Lucky item roll: force trigger (0.01 < 0.35), force roll 13 (psychic) -> returns Twisted Spoon!
  let step = 0;
  const seqRng = vals => () => vals[Math.min(vals.length - 1, step++)];
  const itemPool = G.Items.LIST.filter(i => !i.boss && G.Items.permitted(i));
  step = 0;
  const psychicItem = L.pickItem(itemPool, run, seqRng([0.01, 12 / 14, 0]));
  assert.equal(psychicItem.id, 'twistedspoon');

  // Lucky item roll: force roll 7 (beam) -> returns a beam-tagged item!
  step = 0;
  const beamItem = L.pickItem(itemPool, run, seqRng([0.01, 6 / 14, 0]));
  assert.ok(G.Items.tagsOf(beamItem.id).includes('beam'), `expected beam item, got ${beamItem.id}`);

  // If NO legal item matches the rolled tag (e.g. remove twistedspoon from pool), lucky refresh fails gracefully and returns legal item
  const noPsychicPool = itemPool.filter(i => !G.Items.tagsOf(i.id).includes('psychic'));
  step = 0;
  const fallbackItem = L.pickItem(noPsychicPool, run, seqRng([0.01, 12 / 14, 0]));
  assert.ok(fallbackItem && noPsychicPool.includes(fallbackItem), 'must fall back cleanly to legal pool item');

  // Lucky shop draw: force trigger + roll fire -> draws a legal Fire-type Pokémon from UnitPool
  const pool = new G.UnitPool([G.DEX_BY[4], G.DEX_BY[7], G.DEX_BY[63], G.DEX_BY[25]]);
  step = 0;
  const fireCard = L.drawShopMon(run, pool, 3, seqRng([0.01, 9 / 14, 0, 0]));
  assert.ok(fireCard && G.DEX_BY[fireCard.dex].types.includes('fire'), `expected fire mon, got ${fireCard?.dex}`);
  pool.putBack(fireCard);

  // Lucky shop draw when no legal matching mon exists (stock depleted for Charmander) -> falls back to legal draw
  pool.stock.set(4, 0);
  step = 0;
  const fallbackCard = L.drawShopMon(run, pool, 3, seqRng([0.01, 9 / 14, 0, 0]));
  assert.ok(fallbackCard && fallbackCard.dex !== 4, 'must fall back to legal non-empty pool mon');

  G.SquadBonds.count = origCount;
});
