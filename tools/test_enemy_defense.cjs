"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadEnemyEnv() {
  const ROOT = path.resolve(__dirname, "..");
  const ctx = vm.createContext({
    G: {
      U: {
        clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
        rand: (a) => a,
        randInt: (a) => a,
        dist: () => 10,
        dist2: () => 100,
        norm: (x, y) => {
          const m = Math.hypot(x, y) || 1;
          return [x / m, y / m];
        },
        TYPE_COLOR: { electric: "#ffd84d", ice: "#8ceeff", fire: "#ff6b3d", normal: "#ddd" },
      },
      T: (s) => s,
      DEX_BY: {
        1: { dex: 1, name: "TankMon", types: ["normal"], defense: 5.0, spdef: 4.5 },
        2: { dex: 2, name: "GlassMon", types: ["normal"], defense: 0.25, spdef: 0.25 },
      },
      Sprites: {
        Animator: class { loop() {} play() {} busy() { return false; } draw() {} },
        bodyRadius: () => 14,
        bodyHeight: () => 24,
        hovers: () => false,
        drawShadow() {},
      },
      FX: { dmgText() {}, spark() {}, ring() {}, burst() {}, chainArc() {} },
      Audio: { sfx() {} },
      Coop: { isHost: false },
      Judgment: { noteDmg() {} },
      Abilities: { has: () => false, outgoingDamage: () => 1, onHit() {} },
      TypeBonds: null,
      LeaderAbilities: null,
      UniqueItems: null,
      BossCombat: null,
    },
    performance: { now: () => 10000 },
    Math,
    Date,
    Map,
    Set,
    Array,
    Object,
    Number,
    String,
    Boolean,
    JSON,
    Infinity,
  });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js/entities/enemy.js"), "utf8"), ctx, { filename: "js/entities/enemy.js" });
  return ctx.G;
}

test("Enemy default DR is 10%, default resistance is 0, and dual defense no longer affects damage", () => {
  const G = loadEnemyEnv();
  const tank = new G.Enemy({ dex: 1, name: "TankMon", hp: 10000, spd: 40, dmg: 10, xp: 1 }, 0, 0, { hp: 1, spd: 1, dmg: 1 });
  const glass = new G.Enemy({ dex: 2, name: "GlassMon", hp: 10000, spd: 40, dmg: 10, xp: 1 }, 0, 0, { hp: 1, spd: 1, dmg: 1 });

  assert.equal(tank.baseDamageReduction, 0.10);
  assert.equal(tank.baseResistance, 0);
  assert.ok(Math.abs(tank.damageReductionRate() - 0.10) < 1e-9);
  assert.equal(tank.resistanceValue(), 0);

  // Even though tank has defense=5.0/spdef=4.5 and glass has 0.25/0.25, both take identical 10% DR damage!
  const dTankPhys = tank.hurt(1000, "#fff", 1, 0, 0, null, null, { damageClass: "physical" });
  const dTankSpec = tank.hurt(1000, "#fff", 1, 0, 0, null, null, { damageClass: "special" });
  const dGlassPhys = glass.hurt(1000, "#fff", 1, 0, 0, null, null, { damageClass: "physical" });
  const dGlassSpec = glass.hurt(1000, "#fff", 1, 0, 0, null, null, { damageClass: "special" });
  assert.equal(dTankPhys, 900);
  assert.equal(dTankSpec, 900);
  assert.equal(dGlassPhys, 900);
  assert.equal(dGlassSpec, 900);
});

test("DR rates stack multiplicatively: 30% + 40% => 58% DR (damage * 0.42)", () => {
  const G = loadEnemyEnv();
  const e = new G.Enemy({ dex: 1, name: "TankMon", hp: 10000, spd: 40, dmg: 10, xp: 1 }, 0, 0, { hp: 1, spd: 1, dmg: 1 });

  // Test pure 30% + 40% (base=0)
  e.baseDamageReduction = 0;
  e.addDamageReduction(0.30);
  e.addDamageReduction(0.40);
  assert.ok(Math.abs(e.damageReductionRate() - 0.58) < 1e-9);
  assert.equal(e.hurt(1000, "#fff", 1, 0, 0, null, null, { damageClass: "physical" }), 420);

  // Test with normal initial 10% + 30% + 40% => 1 - 0.9 * 0.7 * 0.6 = 62.2%
  e.baseDamageReduction = 0.10;
  assert.ok(Math.abs(e.damageReductionRate() - 0.622) < 1e-9);
  assert.equal(e.hurt(1000, "#fff", 1, 0, 0, null, null, { damageClass: "physical" }), 378);
});

test("Ignore defense reduces DR rate proportionally: 50% DR with 40% ignore => 30% DR", () => {
  const G = loadEnemyEnv();
  const e = new G.Enemy({ dex: 1, name: "TankMon", hp: 10000, spd: 40, dmg: 10, xp: 1 }, 0, 0, { hp: 1, spd: 1, dmg: 1 });
  e.baseDamageReduction = 0.50;

  G.UniqueItems = { penetration: () => 0.40 };
  const dealt = e.hurt(1000, "#fff", 1, 0, 0, null, {}, { damageClass: "physical" });
  // 50% * (1 - 40%) = 30% DR => 1000 * 0.70 = 700
  assert.equal(dealt, 700);

  // Direct bond hit uses directPenetration (e.g. 40%) independently
  const dealtBond = e.hurt(1000, "#fff", 1, 0, 0, null, {}, { typeBondDirect: true, directPenetration: 0.40 });
  assert.equal(dealtBond, 700);
});

test("Flat resistance stacks additively after DR settlement: 1000 - 100 - 200 = 700", () => {
  const G = loadEnemyEnv();
  const e = new G.Enemy({ dex: 1, name: "TankMon", hp: 10000, spd: 40, dmg: 10, xp: 1 }, 0, 0, { hp: 1, spd: 1, dmg: 1 });
  e.baseDamageReduction = 0;
  e.addResistance(100);
  e.addResistance(200);
  assert.equal(e.resistanceValue(), 300);
  assert.equal(e.hurt(1000, "#fff", 1, 0, 0, null, null, { damageClass: "physical" }), 700);

  // Combined: 50% DR with 40% penetration (= 30% DR) + 300 resistance on 2000 raw => 2000*0.7 - 300 = 1100
  e.baseDamageReduction = 0.50;
  G.UniqueItems = { penetration: () => 0.40 };
  assert.equal(e.hurt(2000, "#fff", 1, 0, 0, null, {}, { damageClass: "special" }), 1100);

  // Resistance preserves at least 10% of post-DR damage (e.g. 100 * 0.7 = 70 => floor 7)
  assert.equal(e.hurt(100, "#fff", 1, 0, 0, null, {}, { damageClass: "special" }), 7);

  // User spec example: 100 raw, 60% DR => 40 post-DR, 50 resistance => floor 40 * 0.1 = 4
  const e2 = new G.Enemy({ dex: 1, name: "TankMon", hp: 10000, spd: 40, dmg: 10, xp: 1 }, 0, 0, { hp: 1, spd: 1, dmg: 1 });
  e2.baseDamageReduction = 0.60;
  e2.addResistance(50);
  G.UniqueItems = { penetration: () => 0 };
  assert.equal(e2.hurt(100, "#fff", 1, 0, 0, null, {}, { damageClass: "physical" }), 4);

  // Partial over-cap: 100 raw, 0% DR, 95 resistance => floor 10 (not 5)
  e2.baseDamageReduction = 0;
  e2.resMods = [];
  e2.addResistance(95);
  assert.equal(e2.hurt(100, "#fff", 1, 0, 0, null, {}, { damageClass: "physical" }), 10);

  // Tiny hits still floor at 1 when 10% of post-DR < 1
  assert.equal(e2.hurt(5, "#fff", 1, 0, 0, null, {}, { damageClass: "physical" }), 1);

  // True damage ignores both DR rate and resistance
  assert.equal(e.hurt(1000, "#fff", 1, 0, 0, null, {}, { damageClass: "physical", leaderTrue: true }), 1000);
});
