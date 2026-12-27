"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

function createHarness() {
  const ecoCfg = JSON.parse(fs.readFileSync(path.join(ROOT, "config/economy_config.json"), "utf8"));
  const ctx = {
    Math, Number, Object, Array, Map, Set, String, Boolean, JSON, Error, TypeError,
    isFinite, parseInt, parseFloat,
    performance: { now: () => 1000 },
    console,
    G: {
      U: {
        clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
        norm: (x, y) => { const d = Math.hypot(x, y) || 1; return [x / d, y / d]; },
        rand: (a, b) => a,
        TYPE_NAME: { normal: "Normal", fire: "Fuego", water: "Agua", grass: "Planta", rock: "Roca", ghost: "Fantasma" },
        TYPE_COLOR: { normal: "#ccc", fire: "#f64", water: "#49f", grass: "#5c6", rock: "#ba7", ghost: "#97c" }
      },
      Sprites: { Animator: function() { return { play() {}, update() {}, busy: () => false }; }, bodyRadius: () => 14, bodyHeight: () => 24, hovers: () => false },
      Difficulty: { cur: () => ({ id: 1, hp: 1, dmg: 1, spd: 1 }), factors: () => ({ hp: 1, dmg: 1, spd: 1, enemyDr: 0, enemyResPerLvl: 0 }) },
      I18n: { lang: "zh", add() {}, addChinese() {} },
      T: x => (typeof x === "string" ? x : (x?.zh || x?.en || x?.es || "")),
      EconomyConfig: ecoCfg,
      DEX_BY: { 7: { dex: 7, name: "Squirtle", types: ["water"], hp: 44, atk: 48, def: 65, spa: 50, spd: 64, spe: 43 } },
      SPRITE_META: {},
      EGG_GROUPS: { 1: [1], 4: [1], 7: [1], 25: [1], 37: [1], 58: [1] },
      Weather: { mult: () => 1 },
      FX: { dmgText() {}, ring() {}, spark() {}, burst() {} },
      Audio: { sfx() {} },
      Coop: { active: false },
      Mega: { active: false, BY: {} },
      Rift: { active: false },
      Judgment: { active: false },
      LeaderAbilities: { active: () => false },
      Abilities: {
        outgoingType: (p, type, types) => (type ? ctx.G.Types.mult(type, types) : 1),
        outgoingDamage: () => 1,
        has: () => false,
        onHit() {}
      },
      EnemyMgr: { queryCircle: () => [] },
      DB: { save: {} },
      CardPacks: { normalize: () => ({ taken: {} }) },
      Squad: { active: true, capacity: 7, formation: [], actors: () => [], deployed: () => [], reserves: () => [] },
      Expedition: { run: { emblems: {}, fruitBonuses: null } }
    }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const rel of [
    "js/data/types.js",
    "js/data/expedition-cards.js",
    "js/systems/expedition-supplies.js",
    "js/systems/squad-bonds.js",
    "js/systems/expedition-growth.js",
    "js/entities/enemy.js",
    "js/systems/combat.js"
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), ctx, { filename: rel });
  }
  return ctx.G;
}

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b}`);

test("Skill fruits accumulate in an independent 2% multiplier and support scales its effect", () => {
  const G = createHarness();
  const cap = { dex: 4, mon: { name: "Charmander", types: ["fire"] }, moves: [{ kind: "projectile", type: "fire" }], isSquadMember: false, growStat() {}, hp: 100, maxHp: 100 };
  G.Squad.actors = () => [cap];
  G.Squad.deployed = () => [];
  G.Squad.reserves = () => [];

  // Card pack definitions must all say +2%
  const skillCards = G.ExpeditionCards.FRUITS.filter(f => f.id.startsWith("fruit:skill:"));
  assert.equal(skillCards.length, 9);
  for (const c of skillCards) {
    assert.match(c.desc.zh, /\+2%/, `${c.id} zh should show +2%`);
    assert.match(c.desc.en, /\+2%/, `${c.id} en should show +2%`);
    assert.match(c.desc.es, /\+2%/, `${c.id} es should show +2%`);
  }

  // Reward & damageFactor / buffFactor / summary math
  G.ExpeditionGrowth.fruitReward("skill", "projectile", 1);    // common: +2%
  G.ExpeditionGrowth.fruitReward("skill", "projectile", 1.2);  // uncommon: +2.4% -> total +4.4%
  G.ExpeditionGrowth.fruitReward("skill", "buff", 2);          // rare: +4%
  G.ExpeditionGrowth.fruitReward("type", "fire", 1);           // type stays +1%

  close(G.ExpeditionGrowth.damageFactor(cap, { kind: "projectile" }), 1.01);
  close(G.ExpeditionGrowth.skillDamageFactor(cap, { kind: "projectile" }), 1.044);
  close(G.ExpeditionGrowth.damageFactor(cap, { kind: "boomerang" }), 1.01);
  close(G.ExpeditionGrowth.skillDamageFactor(cap, { kind: "boomerang" }), 1.044); // boomerang maps to projectile
  close(G.ExpeditionGrowth.damageFactor(cap, { kind: "melee" }), 1.01);
  close(G.ExpeditionGrowth.skillDamageFactor(cap, { kind: "melee" }), 1);
  close(G.ExpeditionGrowth.buffFactor(cap, { kind: "buff" }), 1 + 0.04);

  const sum = G.ExpeditionGrowth.summary(cap);
  const projSum = sum.skills.find(s => s.kind === "projectile");
  const buffSum = sum.skills.find(s => s.kind === "buff");
  close(projSum.pct, 4.4);
  close(buffSum.pct, 4);

  // Level-up / Berry Manor card descriptions reflect 2% base * rarity mult
  const rolled = G.ExpeditionGrowth.rollAllFruits(cap, 40, (() => { let i = 0; return () => ((i++ * 0.173) % 1); })());
  const skCard = rolled.find(c => c.key.startsWith("fruit:skill:"));
  assert.ok(skCard, "Should roll a skill fruit card");
  const expectedPct = Number((2 * (skCard.fruitRarity?.mult || 1)).toFixed(2));
  assert.ok(skCard.desc.includes(`+${expectedPct}%`), `Expected +${expectedPct}% in "${skCard.desc}"`);
});

test("Class Bonds Tier 1 (all except buff) grant independent [30%/60%/100%] final damage bucket and 40% type resistance ignore", () => {
  const G = createHarness();
  const makeUnit = (dex, name, kind, isMember) => ({
    dex, mon: { name, types: ["fire"] }, moves: [{ kind, type: "fire" }], isSquadMember: isMember, hp: 100, maxHp: 100
  });

  const nonBuff = G.SquadBonds.KINDS.filter(k => k !== "buff");
  assert.equal(nonBuff.length, 8);

  for (const kind of nonBuff) {
    G.SquadBonds.reset();
    const u1 = makeUnit(1, "A", kind, false);
    const u2 = makeUnit(4, "B", kind, true);
    const u3 = makeUnit(7, "C", kind, true);

    // Only 2 units -> Tier 1 inactive
    G.Squad.actors = () => [u1, u2];
    G.Squad.deployed = () => [u2];
    G.SquadBonds.refresh();
    assert.equal(G.SquadBonds.finalDamageFactor(u1, { kind, type: "fire" }), 1);
    assert.equal(G.SquadBonds.resistIgnore(u1, { kind, type: "fire" }), 0);

    // 3 units -> Tier 1 active!
    G.Squad.actors = () => [u1, u2, u3];
    G.Squad.deployed = () => [u2, u3];
    G.SquadBonds.refresh();

    // 0 layers -> +30%, 400 layers -> +60%, 800 layers -> +100%, 1600 layers -> +117.5%
    close(G.SquadBonds.finalDamageFactor(u1, { kind, type: "fire" }), 1.3);
    close(G.SquadBonds.finalDamageFactor(u2, { kind, type: "fire" }), 1.3);
    close(G.SquadBonds.resistIgnore(u1, { kind, type: "fire" }), 0.4);
    close(G.SquadBonds.resistIgnore(u2, { kind, type: "fire" }), 0.4);

    G.SquadBonds.setLayer("skill", kind, 400);
    close(G.SquadBonds.finalDamageFactor(u2, { kind, type: "fire" }), 1.6);

    G.SquadBonds.setLayer("skill", kind, 800);
    close(G.SquadBonds.finalDamageFactor(u2, { kind, type: "fire" }), 2.0);

    G.SquadBonds.setLayer("skill", kind, 1600);
    close(G.SquadBonds.finalDamageFactor(u2, { kind, type: "fire" }), 2.175);

    // Z-moves & non-matching class do NOT get bonus
    assert.equal(G.SquadBonds.finalDamageFactor(u1, { kind, type: "fire", zMove: true }), 1);
    assert.equal(G.SquadBonds.resistIgnore(u1, { kind, type: "fire", zMove: true }), 0);
    const otherKind = kind === "melee" ? "orbit" : "melee";
    assert.equal(G.SquadBonds.finalDamageFactor(u1, { kind: otherKind, type: "fire" }), 1);
    assert.equal(G.SquadBonds.resistIgnore(u1, { kind: otherKind, type: "fire" }), 0);

    // UI descriptions include both new T1 lines
    const t1 = G.SquadBonds.tiersFor(kind, 400)[0];
    assert.ok(t1.text.includes("最终伤害") && t1.text.includes("60%") && t1.text.includes("无视 40% 属性抵抗"), `${kind} T1 text: ${t1.text}`);
  }

  // Bloom Mark detonation (bloomDetonate: true, statusKind: 'bloom') MUST still receive Bloom T1!
  G.SquadBonds.reset();
  const b1 = makeUnit(1, "B1", "nova", false), b2 = makeUnit(4, "B2", "aura", true), b3 = makeUnit(7, "B3", "nova", true);
  G.Squad.actors = () => [b1, b2, b3];
  G.Squad.deployed = () => [b2, b3];
  G.SquadBonds.refresh();
  close(G.SquadBonds.finalDamageFactor(b1, { kind: "nova", type: "fairy", bloomDetonate: true, statusKind: "bloom" }), 1.3);
  close(G.SquadBonds.resistIgnore(b1, { kind: "nova", type: "fairy", bloomDetonate: true, statusKind: "bloom" }), 0.4);

  // Support (buff) Tier 1 MUST NOT receive either effect
  G.SquadBonds.reset();
  const s1 = makeUnit(1, "S1", "buff", false), s2 = makeUnit(4, "S2", "buff", true), s3 = makeUnit(7, "S3", "buff", true);
  G.Squad.actors = () => [s1, s2, s3];
  G.Squad.deployed = () => [s2, s3];
  G.SquadBonds.refresh();
  assert.equal(G.SquadBonds.finalDamageFactor(s2, { kind: "buff", type: "normal" }), 1);
  assert.equal(G.SquadBonds.resistIgnore(s2, { kind: "buff", type: "normal" }), 0);
  const buffT1 = G.SquadBonds.tiersFor("buff", 0)[0];
  assert.ok(!buffT1.text.includes("无视 40% 属性抵抗"));
});

test("Combat.typeK ignores 40% of type resistance and Enemy.hurt multiplies Class Bond T1 independently", () => {
  const G = createHarness();
  const u1 = { dex: 1, mon: { name: "Char", types: ["fire"] }, moves: [{ kind: "projectile", type: "fire" }], isSquadMember: false, damageBonus: 1.0, hp: 100, maxHp: 100 };
  const u2 = { dex: 4, mon: { name: "Vulpix", types: ["fire"] }, moves: [{ kind: "boomerang", type: "fire" }], isSquadMember: true, hp: 100, maxHp: 100 };
  const u3 = { dex: 7, mon: { name: "Growlithe", types: ["fire"] }, moves: [{ kind: "cone", type: "fire" }], isSquadMember: true, hp: 100, maxHp: 100 };
  G.Squad.actors = () => [u1, u2, u3];
  G.Squad.deployed = () => [u2, u3];
  G.SquadBonds.refresh();

  const move = { id: "ember", kind: "projectile", type: "fire" };
  // Fire vs Water (base 0.5, 50% resisted -> 50% * 0.6 = 30% resisted -> 0.7)
  close(G.Combat.typeK("fire", { types: ["water"] }, u1, move, false), 0.7);
  // Fire vs Water/Rock (base 0.25, 75% resisted -> 75% * 0.6 = 45% resisted -> 0.55)
  close(G.Combat.typeK("fire", { types: ["water", "rock"] }, u1, move, false), 0.55);
  // Normal vs Ghost (softened immunity base 0.3, 70% resisted -> 70% * 0.6 = 42% resisted -> 0.58)
  close(G.Combat.typeK("normal", { types: ["ghost"] }, u1, { id: "tackle", kind: "projectile", type: "normal" }, false), 0.58);
  // Fire vs Grass (super effective 2.0 -> unchanged!)
  close(G.Combat.typeK("fire", { types: ["grass"] }, u1, move, false), 2.0);
  // Fire vs Normal (neutral 1.0 -> unchanged!)
  close(G.Combat.typeK("fire", { types: ["normal"] }, u1, move, false), 1.0);

  // Enemy.hurt: verify Class Bond T1 is an INDEPENDENT multiplier bucket!
  // Make abilities outgoingDamage return 2.0 (+100% additive outBonus)
  G.Abilities.outgoingDamage = () => 2.0;
  const foe = new G.Enemy({ dex: 7, hp: 10000, spd: 0, dmg: 0, xp: 0, types: ["water"], behavior: "chase" }, 0, 0, { hp: 1, spd: 1, dmg: 1 });
  foe.baseDamageReduction = 0; // disable base 10% DR to verify exact multiplication
  foe.baseResistance = 0;
  // Raw 100 * outBonus(2.0) * classBondT1(1.3 at 0 layers) = 260 (NOT 100 * (1 + 1.0 + 0.3) = 230!)
  const dealt = foe.hurt(100, "#fff", 0, 0, 0, null, u1, move);
  G.ExpeditionGrowth.fruitReward("type", "fire", 10);
  G.ExpeditionGrowth.fruitReward("skill", "projectile", 10);
  assert.equal(foe.hurt(1000, "#fff", 0, 0, 0, null, u1, move), 3276); // 1000 × 2.1 × 1.2 × 1.3
  assert.equal(dealt, 260, "Class Bond T1 must multiply independently of additive outBonus bucket");
});

test("Chest Selection adds distinct eligible choices from cycle two, capped at two extra", () => {
  const G = createHarness();
  const card = G.ExpeditionCards.PERKS.find(c => c.key === "chestChoices");
  assert.equal(card.max, 2);
  G.CardPacks = {normalize: () => ({taken: {[card.id]: 2}})};
  const s = {cycle: 1, permanentPerks: G.ExpeditionSupplies.snapshot({}), pendingChestItems: ["a", "reserved"]};
  G.Items = {LIST: [{id:"a"}, {id:"locked"}, {id:"boss",boss:true}, {id:"reserved",unique:true}, {id:"b"}, {id:"c"}, {id:"d"}],
    permitted: it => it.id !== "locked", count: () => 0};
  const choices = () => [...G.ExpeditionSupplies.chestChoices(s, "a", () => 0)];
  assert.deepEqual(choices(), ["a"]);
  s.cycle = 2;
  assert.deepEqual(choices(), ["a","b","c"]);
  for(const n of [0,1,2,3]){
    s.permanentPerks.chestChoices = n;
    assert.equal(choices().length, 1 + Math.min(n,2));
  }
  G.Items.LIST.length = 5;
  assert.deepEqual(choices(), ["a","b"]);
});
