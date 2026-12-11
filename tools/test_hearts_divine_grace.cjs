const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { context } = require('./battle_fixture.cjs');

function setup() {
  const s = context('zh', false);
  const g = s.G;
  g.TrainerTalentsConfig = JSON.parse(fs.readFileSync('config/trainer_talents.json', 'utf8'));
  for (const f of [
    'js/data/egg-groups.js',
    'js/data/expedition-quality.js',
    'js/systems/expedition-quality.js',
    'js/data/starter-items.js',
    'js/data/breakthrough-items.js',
    'js/data/unique-items.js',
    'js/data/expedition-cards.js',
    'js/entities/projectile.js',
    'js/entities/pickup.js',
    'js/systems/card-packs.js',
    'js/systems/expedition-rules.js',
    'js/systems/squad.js',
    'js/systems/squad-bonds.js',
    'js/data/special-bonds.js',
    'js/systems/special-bonds.js',
    'js/systems/expedition-supplies.js',
    'js/systems/trainer-talents.js',
    'js/systems/divine-grace.js',
    'js/data/expedition-lang.js',
    'js/ui/expedition-event-ui.js',
    'js/systems/expedition.js'
  ]) s.load(f);

  const nodes = new Map();
  const noop = () => {};
  const el = (tag = 'div') => ({
    tagName: String(tag).toUpperCase(),
    children: [],
    style: { setProperty: noop, removeProperty: noop },
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    dataset: {},
    append(...a) { this.children.push(...a); for (const n of a) if (n && n.id) nodes.set(n.id, n); },
    replaceChildren() { this.children = []; },
    setAttribute: noop,
    removeAttribute: noop,
    scrollIntoView: noop,
    querySelector: () => null,
    focus: noop,
    remove() { nodes.delete(this.id); }
  });
  s.document.getElementById = id => nodes.has(id) ? nodes.get(id) : (id === 'expedition-battle-result' ? null : (nodes.set(id, el()), nodes.get(id)));
  s.document.createElement = tag => el(tag);
  s.document.body = el('body');
  s.requestAnimationFrame = noop;

  g.Sprites.preload = noop;
  g.UI.spriteCanvas = () => el('canvas');
  g.UI.show = noop;
  g.UI.hideAll = noop;
  g.Icons = { html: () => '' };
  g.Game.expeditionPause = () => { g.Game.state = 'journey'; };
  g.Game.expeditionResume = () => { g.Game.state = 'playing'; };
  g.Game.expeditionDefeat = () => { g.Game.defeated = true; g.Game.state = 'over'; };
  g.Game.expeditionGainXp = xp => { g.Game.gainedXp = (g.Game.gainedXp || 0) + xp; };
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

  const cap = s.player(4);
  g.Expedition.begin(cap);
  return { ...s, g, cap, E: g.Expedition, D: g.DivineGrace, nodes };
}

test('4-heart system starts with 4 HP, deducts 1 heart on failed clear while preserving settlement, and triggers Divine Grace once', () => {
  const s = setup();
  const { g, E } = s;
  const r = E.run;
  assert.equal(r.squadHp, 4);
  assert.equal(g.TrainerTalents.maxHp(r), 4);

  // Battle 1: fail to clear all enemies -> lose 1 heart (4 -> 3), gold & xp still settle normally
  r.map[1][3].kind = 'battle';
  E.choose(1, 3);
  r.spawned = r.wave.count;
  r.pendingSpawns = [];
  const surv = s.enemy(); surv.expedition = true;
  const goldBefore = r.gold;
  E.tick(r.wave.duration);
  while (E.inOutro) E.tickOutro(0.2);
  assert.equal(E.phase, 'battle-result');
  assert.equal(r.battleCleared, false);
  assert.equal(r.squadHp, 3);
  const rep1 = g.Economy.settleDay(r, { eventType: 'NORMAL_BATTLE', victory: true, cleared: false, remainingHpRatio: 1, lockedGoldAtBattleStart: goldBefore });
  assert.ok(rep1.totalGoldGained > 0, 'failed clear still settles battle wages');
  assert.ok(rep1.xpGained > 0, 'failed clear still settles trainer XP');

  // Reduce to 1 heart, then captain goes down -> 0 hearts triggers Divine Grace ONCE -> restores 1 heart
  r.squadHp = 1;
  E.choose(1, 3);
  r.phase = 'combat';
  r.captain.dead = true; r.captain.hp = 0;
  assert.equal(E.onCaptainDown(), true);
  assert.equal(r.divineGraceUsed, true);
  assert.equal(r.divineGracePending, true);
  assert.equal(r.squadHp, 1);
  assert.ok(!g.Game.defeated, 'first 0-heart wipe saves expedition with Divine Grace');

  // Second wipe to 0 hearts -> expedition ends in defeat (Divine Grace only once per expedition)
  r.phase = 'combat';
  r.divineGracePending = false;
  r.squadHp = 1;
  r.captain.dead = true; r.captain.hp = 0;
  assert.equal(E.onCaptainDown(), true);
  assert.equal(r.squadHp, 0);
  assert.equal(g.Game.defeated, true);
});

test('Divine Grace Potential 1 (改头换面) transforms all companions into +1 star capped by trainer quality odds', () => {
  const { g, E, D } = setup();
  const r = E.run;
  r.trainerLevel = 1; // at Lv.1, max quality cap is Q2
  g.Squad.recruit(1);
  g.Squad.recruit(7);
  const count = g.Squad.roster.length;
  assert.ok(count >= 2);
  for (const m of g.Squad.roster) assert.equal(m.rank, 1);
  r.divineGraceUsed = true;
  r.divineGracePending = true;

  const res = D.choose(r, 'transform');
  assert.equal(res.id, 'transform');
  assert.equal(res.detail.list.length, count);
  assert.equal(r.divineGracePending, false);
  for (const m of g.Squad.roster) {
    assert.equal(m.rank, 2, 'companion promoted to +1 star');
    assert.ok(g.ExpeditionQuality.quality(m) <= 2, 'transformed companion obeys quality cap at Lv.1');
  }
});

test('Divine Grace Potential 2 (重振旗鼓) grants 5 legal items, +30 gold and +10 trainer XP', () => {
  const { g, E, D } = setup();
  const r = E.run;
  for (const it of g.ExpeditionCards.ITEMS) g.DB.save.cardPack.taken['item:' + it.id] = 1;
  const gold0 = r.gold;
  const lv0 = r.trainerLevel;
  r.divineGracePending = true;

  const res = D.choose(r, 'rally');
  assert.equal(res.id, 'rally');
  assert.equal(res.detail.items.length, 5);
  assert.equal(res.detail.gold, 30);
  assert.equal(res.detail.xp, 10);
  assert.equal(r.gold, gold0 + 30);
  assert.ok(r.trainerLevel > lv0 || r.trainerXp > 0);
  assert.equal(r.divineGracePending, false);
});

test('Divine Grace Potential 3 (强劲增援) grants 3-star legendary immediately or queues pending reward when full', () => {
  const { g, E, D } = setup();
  const r = E.run;
  r.divineGracePending = true;
  const res1 = D.choose(r, 'reinforce');
  assert.equal(res1.id, 'reinforce');
  assert.equal(res1.detail.pending, false);
  assert.equal(res1.detail.rank, 3);
  assert.equal(g.DEX_BY[res1.detail.dex].leg, true);

  while (g.Squad.roster.length < (g.Squad.capacity - 1 + g.Squad.RESERVE_LIMIT)) {
    const pick = g.ExpeditionRules.shopFamilies(g.DEX).find(m => !g.Squad.roster.some(x => g.MonProgression.rootFor(x.dex) === m.dex));
    if (!pick || !g.Squad.recruit(pick.dex, null, 3)) break;
  }
  r.divineGracePending = true;
  const res2 = D.choose(r, 'reinforce');
  assert.equal(res2.id, 'reinforce');
  assert.equal(res2.detail.pending, true, 'queued cleanly when roster is full');
  assert.ok(r.pendingDivineReinforcement);
  assert.equal(D.claimReinforcement(r), false);
  const beforeLen = g.Squad.roster.length;
  assert.ok(g.Squad.release(g.Squad.roster[0]));
  assert.equal(D.claimReinforcement(r), true);
  assert.equal(r.pendingDivineReinforcement, null);
  assert.equal(g.Squad.roster.length, beforeLen);
  assert.equal(g.Squad.roster.at(-1).rank, 3);
  assert.equal(g.DEX_BY[g.Squad.roster.at(-1).dex].leg, true);
});

test('Sacred Ash triggers on captain death (full HP, clears non-Bosses, continues fight) and never restores trainer HP', () => {
  const s = setup();
  const { g, cap, E } = s;
  const r = E.run;
  const T = g.TrainerTalents;
  const serial = ++r.talentSequence;
  r.pendingTalentPicks = [{ targetLevel: 2, tier: 'master', serial, offers: ['master_sacred_ash'], seen: ['master_sacred_ash'] }];
  assert.ok(T.choose(r, serial, 'master_sacred_ash'));

  r.map[1][3].kind = 'battle';
  E.choose(1, 3);
  r.phase = 'combat';
  r.squadHp = 1;
  const minion = s.enemy(); minion.boss = false; minion.dead = false;
  const boss = s.enemy(); boss.boss = true; boss.dead = false;

  cap.hp = 0;
  assert.equal(T.rescueCaptain(cap), true);
  assert.equal(cap.hp, cap.maxHp);
  assert.equal(cap.dead, false);
  assert.equal(minion.dead, true);
  assert.equal(boss.dead, false);
  assert.equal(r.squadHp, 1, 'Sacred Ash never changes trainer HP');
  assert.equal(E.phase, 'combat', 'battle continues');

  // When trainer HP falls to 0 after battle, Sacred Ash does NOT prevent Divine Grace / defeat
  r.captain.dead = true; r.captain.hp = 0;
  assert.equal(E.onCaptainDown(), true);
  assert.equal(r.divineGraceUsed, true);
  assert.equal(r.squadHp, 1);
});
