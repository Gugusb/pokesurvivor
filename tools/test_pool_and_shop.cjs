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
        toggle(c, force) { const on = force === undefined ? !classes.has(c) : !!force; if (on) classes.add(c); else classes.delete(c); return on; },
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
  s.document.createTextNode = text => ({ nodeType: 3, textContent: String(text) });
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
  assert.ok(!charTags.children.some(c=>c.dataset.tagKind==='egg'));
  const detail=E.tags({mon:charmander,dex:4,rank:1,moves:[charMove]},{highlightSquad:true,detail:true});
  assert.ok(detail.children.some(c=>c.dataset.tagKind==='egg'));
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

test('shop visit starts with 1 free refresh, then charges 1G×2, 2G×3, 3G×4... up to 10G and resets on next visit', () => {
  const { g, E } = setupEnv();
  const run = E.run;
  run.gold = 1000;
  run.phase = 'route';
  run.map[1][run.col].kind = 'shop';
  assert.equal(E.choose(1, run.col), true, 'entering shop via route cell');
  assert.equal(run.phase, 'shop');
  assert.equal(run.shopFreeRefreshes, 1, '1st refresh is free on entering shop');
  assert.equal(run.shopPaidRefreshes, 0, 'paid refresh counter resets to 0 on entering shop');

  // 1st refresh: free (0G), then 1G×2, 2G×3, 3G×4, 4G×5
  const expectedCosts = [0, 1, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4];
  for (let i = 0; i < expectedCosts.length; i++) {
    const before = run.gold;
    assert.equal(E.refreshShop(), true, `refresh #${i + 1} succeeds`);
    const spent = before - run.gold;
    assert.equal(spent, expectedCosts[i], `refresh #${i + 1} should cost ${expectedCosts[i]}G`);
  }
  assert.equal(run.shopFreeRefreshes, 0);
  assert.equal(run.shopPaidRefreshes, expectedCosts.length - 1);

  // Jump near cap: 53 paid refreshes -> next is 9G, then 10G, then stays 10G
  run.shopPaidRefreshes = 53;
  let before = run.gold;
  assert.equal(E.refreshShop(), true);
  assert.equal(before - run.gold, 9);
  before = run.gold;
  assert.equal(E.refreshShop(), true);
  assert.equal(before - run.gold, 10);
  before = run.gold;
  assert.equal(E.refreshShop(), true);
  assert.equal(before - run.gold, 10);

  // Re-entering shop resets free refresh & paid tier back to initial state
  run.phase = 'route';
  run.map[2][run.col].kind = 'shop';
  assert.equal(E.choose(2, run.col), true, 'entering second shop visit');
  assert.equal(run.shopFreeRefreshes, 1);
  assert.equal(run.shopPaidRefreshes, 0);
  before = run.gold;
  assert.equal(E.refreshShop(), true);
  assert.equal(before - run.gold, 0, 'first refresh on new visit is free again');
  before = run.gold;
  assert.equal(E.refreshShop(), true);
  assert.equal(before - run.gold, 1, 'second refresh on new visit costs 1G again');
});

test('SquadUI.collectRunItems returns all held special items with counts, unique/boss flags, tags, and tokens', () => {
  const ctx = setupEnv();
  const { g, E } = ctx;
  ctx.load('js/data/unique-items.js');
  ctx.load('js/ui/squad-ui.js');
  const cap = E.run.captain;
  cap.specialItems = { leftovers: 3, quickclaw: 1, u_king_mirror: 1, candyjar: 2 };
  cap.specTokens = 1;
  cap.bonds = 2;
  const info = g.SquadUI.collectRunItems();
  assert.equal(info.distinctCount, 4);
  assert.equal(info.totalStacks, 7);
  assert.equal(info.specTokens, 1);
  assert.equal(info.bonds, 2);
  // Unique item sorted first, then Boss item, then stackable sorted by count desc
  assert.equal(info.items[0].id, 'u_king_mirror');
  assert.equal(info.items[0].unique, true);
  assert.equal(info.items[1].id, 'candyjar');
  assert.equal(info.items[1].boss, true);
  assert.equal(info.items[1].count, 2);
  assert.equal(info.items[2].id, 'leftovers');
  assert.equal(info.items[2].count, 3);
  assert.equal(info.items[3].id, 'quickclaw');
  assert.equal(info.items[3].count, 1);
  assert.ok(info.items.every(it => it.name && it.desc && Array.isArray(it.tagLabels) && it.tagLabels.length >= 1));
});

test('PlayerStats.dp computes rounded integer blended attack (65%/35%) * power / cd from panel stats and returns null for buff moves', () => {
  const ctx = setupEnv();
  const { g, E } = ctx;
  ctx.load('js/systems/move-pp.js');
  ctx.load('js/systems/combat.js');
  ctx.load('js/systems/player-stats.js');
  // Physical & special squad members (using moves in each family's restricted pool)
  const phys = g.Squad.previewMember(4, 1, 'fire-punch'); // physical (in Charmander's fire pool)
  const spec = g.Squad.previewMember(4, 1, 'ember');      // special (in Charmander's fire pool)
  const buffMon = g.DEX.find(m => g.Moves.poolFor(m).some(id => g.Moves.BY_ID[id]?.kind === 'buff'));
  const buffMoveId = g.Moves.poolFor(buffMon).find(id => g.Moves.BY_ID[id]?.kind === 'buff');
  const buff = g.Squad.previewMember(buffMon.dex, 1, buffMoveId); // buff

  const pInfo = g.PlayerStats.move(phys, phys.moves[0]);
  const wantPhys = Math.round((phys.atk * 0.65 + phys.spa * 0.35) * pInfo.power / pInfo.cd);
  assert.equal(g.PlayerStats.dp(phys), wantPhys);
  assert.equal(Number.isInteger(g.PlayerStats.dp(phys)), true);

  const sInfo = g.PlayerStats.move(spec, spec.moves[0]);
  const wantSpec = Math.round((spec.spa * 0.65 + spec.atk * 0.35) * sInfo.power / sInfo.cd);
  assert.equal(g.PlayerStats.dp(spec), wantSpec);
  assert.equal(g.PlayerStats.dpForCandidate(4, 1, 'ember'), wantSpec);

  // Buff move has no attack multiplier -> null (displays as DP —)
  assert.equal(g.PlayerStats.dp(buff), null);

  // Higher star rank raises panel attack/skill power -> higher DP
  const rank3 = g.PlayerStats.dpForCandidate(4, 3, 'ember');
  assert.ok(rank3 > wantSpec, `rank3 DP (${rank3}) should exceed rank1 DP (${wantSpec})`);

  // Combat-only final damage items on captain (e.g. Choice Specs / Charcoal) do NOT alter panel DP
  E.run.captain.specialItems = { charcoal: 5, muscleband: 5 };
  assert.equal(g.PlayerStats.dp(spec), wantSpec);
});

test('family skill pools grant 1 innate + 6 evenly distributed public moves and Research 3 unlocks same-type innate TMs', () => {
  const ctx = setupEnv();
  const { g } = ctx;
  ctx.load('js/systems/research.js');
  g.DB.save.research = {};

  for (const mon of g.DEX) {
    const pool = g.Moves.poolFor(mon, g.DB.save);
    const bd = g.Moves.basePoolBreakdown(mon, g.DB.save);
    assert.equal(pool.length, 7, `#${mon.dex} ${mon.name} base pool should be 7`);
    assert.equal(new Set(pool).size, 7, `#${mon.dex} ${mon.name} base pool must be deduplicated`);
    assert.equal(bd.primary.length, 3);
    assert.equal(bd.secondary.length, 3);
    if (mon.types.length >= 2 && !mon.types.includes('normal')) {
      assert.equal([...bd.primary, ...bd.secondary].some(id => g.Moves.BY_ID[id]?.type === 'normal'), false);
    }
  }

  // Unlock Research 3 (diff5) for Charmander (Fire innate)
  const innate4 = g.FIXED_SKILLS[4];
  assert.equal(g.Moves.poolFor(g.DEX_BY[37], g.DB.save).includes(innate4), false);
  assert.equal(g.Moves.poolFor(g.DEX_BY[7], g.DB.save).includes(innate4), false);
  g.DB.grantFamily(4, 'capture', g.DB.save);
  g.Research.recordDifficultyWin(4, 5, g.DB.save);
  assert.equal(g.Research.claim(4, g.Research.TM_TASK_ID, g.DB.save), true);
  assert.equal(g.Moves.poolFor(g.DEX_BY[37], g.DB.save).includes(innate4), true);
  assert.equal(g.Moves.poolFor(g.DEX_BY[37], g.DB.save).length, 8);
  assert.equal(g.Moves.poolFor(g.DEX_BY[7], g.DB.save).includes(innate4), false);
  assert.equal(g.Moves.poolFor(g.DEX_BY[7], g.DB.save).length, 7);
});

test('Expedition disables legacy time-driven bossGuard, respects restored difficulty for Innate Shield, and keeps <20m Arceus medals', () => {
  const ctx = setupEnv();
  const { g } = ctx;
  ctx.load('js/systems/difficulty.js');
  ctx.load('js/systems/boss-combat.js');

  // Default difficulty must be 1 (never 4)
  assert.equal(g.Difficulty.current, 1);

  // Restore to 2★ -> Expedition Boss must NOT have Innate Shield even at spawnTime >= 480
  g.Difficulty.restore(2);
  g.Expedition = { active: true, run: { cycle: 2, stars: 2 } };
  const lowBoss = new g.Enemy({ dex: 150, name: 'Mewtwo', hp: 5000, spd: 50, dmg: 20, xp: 100, behavior: 'chase' }, 0, 0, { hp: 1, spd: 1, dmg: 1 }, true);
  lowBoss.expedition = true;
  lowBoss.spawnTime = 900;
  assert.equal(g.BossCombat.innateEnabled(lowBoss), false);
  assert.equal(g.BossCombat.innate(lowBoss), null);
  assert.equal(g.BossCombat.enabled(lowBoss), false);
  // Half-HP fury hit must deal full un-capped damage in Expedition
  lowBoss.hp = 2000;
  assert.equal(g.BossCombat.damage(lowBoss, 1500, { type: 'normal' }), 1500);

  // 4★ Expedition Boss gets Innate Shield, and once broken deals full 1.2x with ZERO bossGuard cap even at spawnTime >= 480 & HP < 50%
  g.Difficulty.restore(4);
  g.Expedition.run.stars = 4;
  const hiBoss = new g.Enemy({ dex: 150, name: 'Mewtwo', hp: 5000, spd: 50, dmg: 20, xp: 100, behavior: 'chase' }, 0, 0, { hp: 1, spd: 1, dmg: 1 }, true);
  hiBoss.expedition = true;
  hiBoss.spawnTime = 900;
  const shield = g.BossCombat.innate(hiBoss);
  assert.ok(shield && shield.state === 'active');
  shield.hp = 1;
  g.BossCombat.damage(hiBoss, 100, { type: 'normal' });
  assert.equal(shield.state, 'stunned');
  hiBoss.hp = 2000;
  hiBoss.ai = { fury: true };
  assert.equal(g.BossCombat.damage(hiBoss, 2000, { type: 'normal' }), 2400);

  // Sub-20-minute Expedition clear medal survives Difficulty.normalize
  const save = { difficulty: { selected: 1, cleared: {}, cashouts: {} }, difficultyRecords: {} };
  g.Difficulty.normalize(save);
  const run = { stars: 1, dex: 4, eligible: true, victory: false, mode: 'q', expedition: { arceus: true } };
  assert.equal(g.Difficulty.record(save, run, 850, true, true), true);
  assert.equal(save.difficultyRecords[4][1].won, true);
  assert.equal(save.difficultyRecords[4][1].expedition, true);
  g.Difficulty.normalize(save);
  assert.equal(save.difficultyRecords[4][1].won, true, 'Speedy <20m Expedition clear medal must survive normalize');

  // Forged non-expedition sub-20m record without expedition/inherited flag is still rejected
  save.difficultyRecords[7] = { 1: { best: 500, won: true } };
  g.Difficulty.normalize(save);
  assert.equal(save.difficultyRecords[7][1].won, false);
});

test('LeagueRank removes all gameplay content restrictions from R1 onward', () => {
  const ctx = setupEnv();
  const { g } = ctx;
  ctx.load('js/systems/league-rank.js');
  ctx.load('js/systems/expedition-training.js');

  const r1 = g.LeagueRank.rules(1);
  for (const key of ['skill', 'types', 'traits', 'pokemon-training', 'training', 'fate', 'eggs', 'eggTags', 'talents', 'advancedFruits']) {
    assert.equal(r1[key], true, `R1 should allow ${key}`);
    assert.equal(g.LeagueRank.allows(key, 1), true, `allows(${key}, 1) should be true`);
  }
  const fakeRun = { leagueTier: 1 };
  for (const kind of Object.keys(g.ExpeditionTraining.names())) {
    assert.equal(g.ExpeditionTraining.permitted(kind, fakeRun), true, `R1 should permit training mode ${kind}`);
  }
});
