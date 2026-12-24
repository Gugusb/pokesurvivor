"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { G } = require("../server/domain.cjs");

function loadFateEnv() {
  const ctx = vm.createContext({
    console, Math, Date, Number, String, Array, Object, Set, Map, JSON,
    performance: { now: () => 1000 },
    G: {
      I18n: { lang: "zh" },
      T: s => s,
      DEX: G.DEX,
      DEX_BY: G.DEX_BY,
      SPRITE_META: Object.fromEntries(G.DEX.map(m => [m.dex, true])),
      MonProgression: G.MonProgression,
      EconomyConfig: JSON.parse(fs.readFileSync(path.join(__dirname, "../config/economy_config.json"), "utf8")),
      Items: {
        LIST: [
          { id: "leftovers", name: "Leftovers", desc: "Heal", infinite: true },
          { id: "u_king_mirror", name: "Mirror", desc: "HP", infinite: false },
          { id: "u_gale_whistle", name: "Whistle", desc: "AGI", infinite: false }
        ],
        BY: {
          leftovers: { id: "leftovers", name: "Leftovers", desc: "Heal", infinite: true },
          u_king_mirror: { id: "u_king_mirror", name: "Mirror", desc: "HP", infinite: false },
          u_gale_whistle: { id: "u_gale_whistle", name: "Whistle", desc: "AGI", infinite: false }
        },
        count: (p, id) => p?.specialItems?.[id] || 0,
        permitted: () => true
      },
      Squad: { actors: () => [], roster: [], reserves: () => [] },
      Expedition: { run: null }
    }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/systems/expedition-rules.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/systems/fate-events.js"), "utf8"), ctx);
  return ctx.G;
}

test("Fate initial weights are 128 for existing + treasure/barter and 64 for manor/plant/egg/contest, with half decay", () => {
  const g = loadFateEnv();
  const w = g.ExpeditionRules.initFateWeights();
  for (const id of ["item-shop", "peddler", "wild", "fate-captain-skill", "fate-member-replace", "fate-specialize", "fate-link", "pokemon-training", "fate-treasure", "fate-barter"]) {
    assert.equal(w[id], 128, `${id} should start at weight 128`);
  }
  for (const id of ["fate-berry-manor", "fate-berry-plant", "fate-mystery-egg", "fate-contest"]) {
    assert.equal(w[id], 64, `${id} should start at weight 64`);
  }
  const picked = g.ExpeditionRules.rollFate(w, () => 0.001, { captain: { moves: [{}, {}], specialItems: { u_king_mirror: 1 } } });
  assert.equal(w[picked], 64, "Triggered weight should halve from 128 to 64");
});

test("fate-link requires >=2 captain moves and fate-barter requires >=1 non-infinite special item", () => {
  const g = loadFateEnv();
  const run1MoveNoUnique = { captain: { moves: [{ id: "ember" }], specialItems: { leftovers: 2 } } };
  assert.equal(g.ExpeditionRules.isFateEligible("fate-link", run1MoveNoUnique), false);
  assert.equal(g.ExpeditionRules.isFateEligible("fate-barter", run1MoveNoUnique), false);

  const run2MovesWithUnique = { captain: { moves: [{ id: "ember" }, { id: "tackle" }], specialItems: { u_king_mirror: 1 } } };
  assert.equal(g.ExpeditionRules.isFateEligible("fate-link", run2MovesWithUnique), true);
  assert.equal(g.ExpeditionRules.isFateEligible("fate-barter", run2MovesWithUnique), true);
});

test("Mystery egg countdown (10-30d) and outcome probabilities (25/35/25/10/5%) match spec", () => {
  const g = loadFateEnv();
  for (let i = 0; i < 200; i++) {
    const egg = g.FateEvents.createMysteryEgg();
    assert.ok(egg.daysLeft >= 10 && egg.daysLeft <= 30, `daysLeft out of range: ${egg.daysLeft}`);
  }
  const run = { captain: { dex: 25, mon: g.DEX_BY[25] }, pool: g.DEX.slice(0, 60) };
  const counts = { random1: 0, squad1: 0, random2: 0, random3: 0, transcendent1: 0 };
  const N = 20000;
  for (let i = 0; i < N; i++) {
    const out = g.FateEvents.rollMysteryEggOutcome(run, () => (i + 0.5) / N);
    counts[out.kind]++;
  }
  assert.equal(counts.random1, 5000);
  assert.equal(counts.squad1, 7000);
  assert.equal(counts.random2, 5000);
  assert.equal(counts.random3, 2000);
  assert.equal(counts.transcendent1, 1000);
});

test("Contest win logic matches 30% direct win + 50% advantaged / 10% non-advantaged fallback", () => {
  const g = loadFateEnv();
  const advMon = { dex: 68, mon: g.DEX_BY[68], baseAgility: 50 }; // Machamp (fighting) -> adv in fight
  const nonAdvMon = { dex: 129, mon: g.DEX_BY[129], baseAgility: 50 }; // Magikarp (water, low atk) -> non-adv in fight
  assert.equal(g.FateEvents.hasContestAdvantage("fight", advMon), true);
  assert.equal(g.FateEvents.hasContestAdvantage("fight", nonAdvMon), false);

  let advWins = 0, nonAdvWins = 0;
  const N = 20000;
  for (let i = 0; i < N; i++) {
    if (g.FateEvents.resolveContest("fight", advMon).won) advWins++;
    if (g.FateEvents.resolveContest("fight", nonAdvMon).won) nonAdvWins++;
  }
  // Advantaged expected = 0.30 + 0.70 * 0.50 = 65%; Non-advantaged = 0.30 + 0.70 * 0.10 = 37%
  assert.ok(Math.abs(advWins / N - 0.65) < 0.025, `Adv win rate: ${(advWins / N * 100).toFixed(1)}%`);
  assert.ok(Math.abs(nonAdvWins / N - 0.37) < 0.025, `Non-adv win rate: ${(nonAdvWins / N * 100).toFixed(1)}%`);
});

test("All 7 planted Berry Trees trigger once per battle and apply exact buff values", () => {
  const g = loadFateEnv();
  const cap = { x: 0, y: 0, hp: 50, maxHp: 200, dead: false, invuln: 0, bodyH: 20, heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); } };
  g.Squad.actors = () => [cap];
  const run = { phase: "combat", captain: cap, plantedTrees: g.FateEvents.BERRY_TREES.map(t => ({ id: t.id, x: 10, y: 0, triggered: false })), treeBuffs: {} };
  g.Expedition.run = run;
  g.FateEvents.beginBattle(run);
  g.FateEvents.tickBattle(run, 0.5);

  assert.equal(g.FateEvents.dmgBonus(cap), 0.5);
  assert.equal(g.FateEvents.drBonus(cap), 0.5);
  assert.equal(g.FateEvents.critBonus(cap), 0.5);
  assert.equal(g.FateEvents.agilityBonus(cap), 0.5);
  assert.ok(cap.hp >= 150, "Lum berry should immediately heal 50% max HP (50 -> 150)");
  assert.ok(cap.invuln >= 4.5, "Aspear berry should grant 5s invulnerability");

  // Pecha berry heals +40/s over 1s
  const hpBefore = cap.hp;
  g.FateEvents.tickBattle(run, 1.0);
  assert.ok(cap.hp - hpBefore >= 39.9, `Pecha regen expected +40, got +${cap.hp - hpBefore}`);
});
