const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function createHarness() {
  const ctx = {
    console, Math, Date, JSON, Object, Array, Number, String, Boolean, RegExp, Error, Map, Set, WeakMap, WeakSet, Promise,
    isFinite, isNaN, parseInt, parseFloat, setTimeout, clearTimeout,
    window: {},
    document: { createElement: () => ({ style: {}, setAttribute() {}, append() {}, appendChild() {}, getContext: () => null }) },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    G: {}
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.createContext(ctx);

  const load = rel => {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  };

  // Minimal runtime dependencies
  ctx.G.U = {
    TYPE_NAME: {
      normal: 'Normal', fire: 'Fuego', water: 'Agua', grass: 'Planta', electric: 'Eléctrico', ice: 'Hielo',
      fighting: 'Lucha', poison: 'Veneno', ground: 'Tierra', flying: 'Volador', psychic: 'Psíquico', bug: 'Bicho',
      rock: 'Roca', ghost: 'Fantasma', dragon: 'Dragón', dark: 'Siniestro', steel: 'Acero', fairy: 'Hada'
    },
    TYPE_COLOR: Object.fromEntries([
      'normal','fire','water','grass','electric','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'
    ].map(t => [t, '#88ccff'])),
    dist2: (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2,
    norm: (x, y) => { const d = Math.hypot(x, y) || 1; return [x / d, y / d]; },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    rand: (a, b) => a + (b - a) * 0.5,
    randInt: (a, b) => a
  };
  ctx.G.I18n = { lang: 'zh' };
  ctx.G.T = s => s;
  ctx.G.Settings = { get: () => false };
  ctx.G.EconomyConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/economy_config.json'), 'utf8'));
  ctx.G.EGG_GROUPS = {};
  ctx.G.LeagueRank = { allows: () => true, rules: () => ({ tier: 1 }) };
  ctx.G.FX = {
    dmgText() {}, burst() {}, ring() {}, lightning() {}, spark() {}, twinkle() {}, beam() {}
  };
  ctx.G.VFX = { forType: () => null };
  ctx.G.LIFT = 10;
  ctx.G.Audio = { sfx() {} };
  ctx.G.Camera = { kick() {} };
  ctx.G.Types = { mult: () => 1, label: () => null };
  ctx.G.Weather = { mult: () => 1, speedFor: () => 1 };
  ctx.G.Abilities = {
    has: () => false,
    beforeHurt: () => true,
    fieldDamage: () => 1,
    damageReductionBonus: () => 0,
    attackBonus: () => 0,
    speedBonus: () => 0,
    slowImmune: () => false,
    movementFactor: () => 1,
    state: () => ({}),
    onDamage() {}, afterHurt() {}, saveLethal() {},
    projectileSpeed: () => 1,
    pressure: () => 1,
    enemyTick() {},
    slowFactor: (e, m) => m,
    outgoingDamage: () => 1,
    outgoingType: () => 1,
    onHit() {}
  };
  ctx.G.Items = { count: () => 0, onHit() {} };
  ctx.G.Moves = {
    instance: (id, lvl = 1) => ({ id, kind: 'projectile', type: 'normal', damageClass: 'physical', lvl, dmg: 10, cd: 1, radius: 30, size: 6, speed: 300 })
  };
  ctx.G.MonProgression = {
    cooldownFactor: agi => 1 / (1 + agi * 0.01),
    ppInterval: sta => 1 / Math.max(0.1, sta * 0.05)
  };
  ctx.G.ExpeditionQuality = { factors: () => ({ hp: 1, ad: 1 }) };
  ctx.G.Combat = { clearFields() {} };
  ctx.G.World = {
    nearProps: () => [],
    breakProp(p) { p._broken = true; ctx.G.TypeBonds.onRockDestroyed(); },
    isLiquid: () => false,
    liquidEffect: () => ({})
  };
  load('js/entities/enemy.js');
  ctx.G.EnemyMgr = {
    _list: [],
    all() { return this._list; },
    queryCircle(x, y, r) { return this._list.filter(e => !e.dead && Math.hypot(e.x - x, e.y - y) <= r + (e.r || 12)); }
  };

  load('js/entities/projectile.js');
  load('js/systems/move-pp.js');
  load('js/data/type-bonds.js');
  load('js/systems/squad-bonds.js');
  load('js/systems/type-bonds.js');

  const team = [];
  ctx.G.Squad = {
    active: true,
    actors: () => team,
    deployed: () => team,
    growth: () => 0
  };
  ctx.G.Expedition = { active: true, phase: 'combat', run: { emblems: {} } };

  // Load real Player class for stat multiplier tests
  load('js/entities/player.js');

  function makeMember({ name, dex = 1, types = ['normal'], rank = 1, atk = 20, spa = 20, defense = 10, spdef = 10, hp = 100, agility = 50, stamina = 50, isSquadMember = true, x = 0, y = 0 }) {
    const p = Object.create(ctx.G.Player.prototype);
    Object.assign(p, {
      dex,
      mon: { name, types, stats: { atk, spa, def: defense, spd: spdef, hp, spe: 50 } },
      rank,
      isSquadMember,
      x, y, r: 14, bodyH: 20,
      baseAtk: atk, baseSpa: spa, baseDefense: defense, baseSpDef: spdef, baseHp: hp, baseAgility: agility, baseStamina: stamina, baseSpd: 100,
      atkMul: 1, spdMul: 1, dmgReduce: 0, attackDebuff: 0, attackDebuffT: 0, slowT: 0, actorStunT: 0, invuln: 0, flash: 0,
      regenFlat: 0, regenBase: 0, flatHpBonus: 0, hoennPaidHp: 0, maxPpBonus: 0,
      statGrowth: {},
      buffs: { atk: { n: 0, amount: 0 }, def: { n: 0, amount: 0 }, spd: { n: 0, amount: 0 }, regen: { n: 0, amount: 0 } },
      moves: [ctx.G.Moves.instance('tackle', 1)],
      slots: [],
      active: 0,
      hp, maxHp: hp, dead: false,
      anim: { play() {} },
      hasItem: () => false
    });
    p.slots = [[p.moves[0]]];
    return p;
  }

  let nextEnemyId = 1;
  function makeEnemy({ x = 50, y = 0, hp = 10000, maxHp = 10000, boss = false, r = 14 } = {}) {
    const e = {
      id: nextEnemyId++, x, y, hp, maxHp, boss, r, bodyH: 20, dead: false, shield: 0,
      defense: 1, spdef: 1, spd: 80, slow: 0, slowT: 0, freezeT: 0, classStunT: 0,
      kx: 0, ky: 0,
      hurtCalls: [],
      hurt(amount, color, dx, dy, knock, eff, attacker, attack = {}) {
        if (this.dead) return 0;
        if (attack.typeBondFraction) amount = ctx.G.Enemy.fractionDamage(this, amount);
        const dealt = Math.max(1, Math.round(amount));
        this.hurtCalls.push({ amount, dealt, attacker, attack });
        this.hp = Math.max(0, this.hp - dealt);
        if (this.hp <= 0) {
          this.dead = true;
          this.lastAttacker = attacker;
          ctx.G.TypeBonds.death(this);
        }
        return dealt;
      }
    };
    return e;
  }

  return { G: ctx.G, team, makeMember, makeEnemy };
}

test('Sheet2 definitions: all 18 types use 3/6 thresholds and tierParts highlight scaling values', () => {
  const { G } = createHarness();
  assert.equal(G.TypeBondDefs.LIST.length, 18);
  for (const def of G.TypeBondDefs.LIST) {
    assert.deepEqual([...def.thresholds], [3, 6], `${def.id} thresholds`);
    assert.equal(def.tiers.length, 2, `${def.id} tiers`);
    const p0 = G.TypeBondDefs.tierParts(def.id, 0, 100, 'zh');
    const p1 = G.TypeBondDefs.tierParts(def.id, 1, 100, 'zh');
    assert.ok(Array.isArray(p0) && p0.length > 0, `${def.id} tier 0 parts`);
    assert.ok(Array.isArray(p1) && p1.length > 0, `${def.id} tier 1 parts`);
    const anyScaled = [...p0, ...p1].some(tok => tok.scaled);
    assert.ok(anyScaled, `${def.id} should have at least one highlighted scaling token`);
    for (const [k, nodes] of Object.entries(def.values)) {
      const sNum = G.TypeBondDefs.formatKey(k, nodes[1]);
      const sArr = G.TypeBondDefs.formatKey(k, nodes, 400);
      assert.ok(!sNum.includes('NaN'), `${def.id}.${k} numeric formatKey must not be NaN: ${sNum}`);
      assert.equal(sNum, sArr, `${def.id}.${k} numeric vs array formatKey should match at 400 stacks`);
      // Verify 800 anchor and 25% of 0-800 avg slope past 800
      const v0 = G.TypeBondDefs.interpolate(nodes, 0);
      const v400 = G.TypeBondDefs.interpolate(nodes, 400);
      const v800 = G.TypeBondDefs.interpolate(nodes, 800);
      const v1600 = G.TypeBondDefs.interpolate(nodes, 1600);
      assert.ok(Math.abs(v0 - nodes[0]) < 1e-9);
      assert.ok(Math.abs(v400 - nodes[1]) < 1e-9);
      assert.ok(Math.abs(v800 - nodes[2]) < 1e-9);
      const expected1600 = nodes[2] + (nodes[2] - nodes[0]) * 0.25;
      assert.ok(Math.abs(v1600 - expected1600) < 1e-9, `${def.id}.${k} 1600-stack post-800 slope mismatch`);
    }
  }
  // Class bonds also emit highlighted scaling tokens
  for (const kind of G.SquadBonds.KINDS) {
    const tiers = G.SquadBonds.tiersFor(kind, 200);
    assert.equal(tiers.length, 2, `class ${kind} tiers`);
    assert.ok(tiers.some(t => t.parts.some(p => p.scaled)), `class ${kind} should highlight scaling values`);
  }
});

test('Star weight multiplier (1★=1, 2★=3, 3★=9) & strict participant filtering even at >100 stacks', () => {
  const { G, team, makeMember } = createHarness();
  // 1★ single Fire mon -> W=1 => 1.0x
  const f1 = makeMember({ name: 'Charmander', types: ['fire'], rank: 1, atk: 10, spa: 10, isSquadMember: false });
  team.push(f1);
  G.SquadBonds.refresh();
  assert.equal(G.TypeBonds.starWeightMult('fire'), 1);

  // Add 5 more 3★ Fire mons + upgrade f1 to 3★ => 6 * 9 = 54 => exact 5.0x
  f1.rank = 3;
  for (let i = 0; i < 5; i++) {
    team.push(makeMember({ name: 'Fire' + i, types: ['fire'], rank: 3, atk: 10, spa: 10 }));
  }
  G.SquadBonds.refresh();
  assert.equal(G.TypeBonds.starWeightMult('fire'), 5);

  // Add a 7th 3★ Fire mon => W=63 > 54 => diminishing growth (>5 and < linear extrapolation 5 + 4*9/53)
  team.push(makeMember({ name: 'Fire6', types: ['fire'], rank: 3, atk: 10, spa: 10 }));
  G.SquadBonds.refresh();
  const w63 = G.TypeBonds.starWeightMult('fire');
  const linear63 = 5 + 4 * (9 / 53);
  assert.ok(w63 > 5 && w63 < linear63, `expected diminishing growth >5 and <${linear63}, got ${w63}`);

  // Add a huge non-Fire 3★ teammate and raise Fire stacks > 100 -> must NOT count as Fire participant!
  const beforeAvg = G.TypeBonds.avgAttack('fire');
  const beforeW = G.TypeBonds.starWeightMult('fire');
  team.push(makeMember({ name: 'WaterGiant', types: ['water'], rank: 3, atk: 9999, spa: 9999 }));
  G.SquadBonds.refresh();
  G.SquadBonds.setLayer('types', 'fire', 150);
  assert.equal(G.TypeBonds.participants('fire').length, 7);
  assert.equal(G.TypeBonds.starWeightMult('fire'), beforeW);
  assert.equal(G.TypeBonds.avgAttack('fire'), beforeAvg);
});

test('Independent additive TypeBond stat multiplier pool & >100 global expansion', () => {
  const { G, team, makeMember } = createHarness();
  // 6 Normal+Dragon dual-type members + 1 pure Water member
  for (let i = 0; i < 6; i++) {
    team.push(makeMember({ name: 'ND' + i, types: ['normal', 'dragon'], rank: 1, hp: 100, atk: 20, spa: 20, defense: 10, spdef: 10, agility: 50, stamina: 40, isSquadMember: i > 0 }));
  }
  const waterAlly = makeMember({ name: 'Squirtle', types: ['water'], rank: 1, hp: 100, atk: 20, spa: 20, defense: 10, spdef: 10, agility: 50, stamina: 40 });
  team.push(waterAlly);
  G.SquadBonds.refresh();

  // At 0 stacks: Normal 6 gives +40% HP, Dragon 6 gives +15% allStats -> combined typeBond HP = 1 + 0.40 + 0.15 = 1.55
  // Give ND0 +50% statGrowth.hp -> independent multiplication: 100 * 1.5 * 1.55 = 232.5 (NOT 100 * 2.05 = 205!)
  const nd0 = team[0];
  nd0.statGrowth.hp = 0.5;
  const hpParts = nd0.maxHpParts();
  assert.ok(Math.abs(hpParts.typeBond - 1.55) < 1e-6, `expected typeBond 1.55, got ${hpParts.typeBond}`);
  assert.ok(Math.abs(hpParts.total - 232.5) < 1e-6, `expected independent HP 232.5, got ${hpParts.total}`);

  // At 240 stacks (not >240), Water ally gets NO Normal 6 / Dragon 6 stat bonus
  G.SquadBonds.setLayer('types', 'normal', 240);
  G.SquadBonds.setLayer('types', 'dragon', 240);
  assert.equal(waterAlly.maxHpParts().typeBond, 1);

  // At 241 stacks (>240), Water ally receives BOTH Normal 6 & Dragon 6 additively inside typeBond!
  G.SquadBonds.setLayer('types', 'normal', 241);
  G.SquadBonds.setLayer('types', 'dragon', 241);
  const expected = 1 + G.TypeBonds.value('normal', 'hp') + G.TypeBonds.value('dragon', 'allStats');
  assert.ok(Math.abs(waterAlly.maxHpParts().typeBond - expected) < 1e-6);
});

test('Core mechanics across all 18 Sheet2 Type Bonds', () => {
  const { G, team, makeMember, makeEnemy } = createHarness();

  // Helper to set up a 6-member team of a given type
  const setupType = (type, level = 0, extra = []) => {
    team.length = 0;
    for (let i = 0; i < 6; i++) {
      team.push(makeMember({ name: type + i, types: [type], rank: 1, atk: 20, spa: 20, defense: 15, spdef: 15, hp: 200, agility: 50, stamina: 50, isSquadMember: i > 0 }));
    }
    for (const ex of extra) team.push(ex);
    G.SquadBonds.reset();
    G.TypeBonds.reset();
    G.SquadBonds.refresh();
    G.SquadBonds.setLayer('types', type, level);
    G.TypeBonds.beginStage();
    G.EnemyMgr._list = [];
  };

  // 1. Normal: mark & consume (+80% vuln at lv0)
  setupType('normal', 0);
  const eNorm = makeEnemy();
  eNorm.typeBondState = { normal: true };
  const ctxNorm = G.TypeBonds.beforeHit(team[0], eNorm, { type: 'normal' });
  assert.ok(Math.abs(ctxNorm.bonuses[0] - 0.8) < 1e-6);
  G.TypeBonds.afterHit(team[0], eNorm, { type: 'normal' }, 100, ctxNorm);
  assert.equal(eNorm.typeBondState.normal, false);

  // 2. Fire: Ember Seed detonation + Fire 6 critBonus
  setupType('fire', 0);
  const eFire = makeEnemy();
  G.EnemyMgr._list.push(eFire);
  eFire.typeBondState = {};
  const origRand = Math.random;
  Math.random = () => 0.01;
  G.TypeBonds.afterHit(team[0], eFire, { type: 'fire' }, 50, {});
  assert.equal(eFire.typeBondState.seed,3);
  G.TypeBonds.afterHit(team[0], eFire, { type: 'fire' }, 50, {});
  Math.random = origRand;
  const radii=[],icons=[];
  G.Icons={draw:(_,id)=>icons.push(id)};
  const graphics=new Proxy({globalAlpha:1,arc:(x,y,r)=>radii.push(r),createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]??(()=>{})});
  G.TypeBonds.tick(.3);G.TypeBonds.drawAir(graphics);
  assert.ok(radii.some(r=>r>110),'fast re-application must show the full blast');
  assert.ok(icons.includes('type:fire'));
  G.TypeBonds.tick(.5);radii.length=0;G.TypeBonds.drawAir(graphics);assert.equal(radii.length,0);
  assert.equal(eFire.typeBondState.seed, 0);
  assert.equal(eFire.hurtCalls.length, 1);
  assert.equal(eFire.hurtCalls[0].attack.typeBondDirect, true);
  assert.ok(Math.abs(G.TypeBonds.critBonus(team[0], eFire) - 0.4) < 1e-6);

  // 3. Water: Wet slow + Water 6 missingHpRegen
  setupType('water', 0);
  const eWat = makeEnemy();
  eWat.typeBondState = { wet: 4 };
  assert.ok(Math.abs(G.TypeBonds.enemySpeed(eWat) - 0.9) < 1e-6);
  assert.ok(Math.abs(team[0].missingHpRegen - 0.02) < 1e-6);

  // 4. Grass: Parasite expiry burst + root + Grass 6 Def
  setupType('grass', 0);
  const eGra = makeEnemy();
  G.EnemyMgr._list.push(eGra);
  eGra.typeBondState = { parasite: { n: 2, left: 0.1, p: team[0] } };
  G.TypeBonds.enemyTick(eGra, 0.2);
  assert.equal(eGra.typeBondState.parasite, null);
  assert.ok(eGra.typeBondState.root > 0);
  assert.equal(eGra.hurtCalls.length, 1);
  assert.equal(eGra.hurtCalls[0].attack.typeBondDirect, true);
  assert.ok(Math.abs(team[0].defenseParts('defense').typeBond - 1.4) < 1e-6);

  // 5. Electric: Shock 5-jump lightning chain + Electric 6 Agility
  setupType('electric', 0);
  const eEl1 = makeEnemy({ x: 0, y: 0 }), eEl2 = makeEnemy({ x: 30, y: 0 });
  G.EnemyMgr._list.push(eEl1, eEl2);
  eEl1.typeBondState = { shock: 3, shockOwner: team[0] };
  const ctxEl = G.TypeBonds.beforeHit(team[0], eEl1, { type: 'normal' });
  G.TypeBonds.afterHit(team[0], eEl1, { type: 'normal' }, 10, ctxEl);
  assert.equal(eEl2.hurtCalls.length, 1);
  assert.equal(eEl2.hurtCalls[0].attack.typeBondDirect, true);
  assert.ok(Math.abs(team[0].agilityParts().typeBond - 1.2) < 1e-6);

  // 6. Ice: 3-stack freeze, forceCrit, critBonus + Ice 6 controlDuration (>100 expands to stun/slow)
  setupType('ice', 0);
  const eIce = makeEnemy();
  eIce.typeBondState = { frost: 2 };
  Math.random = () => 0.01;
  G.TypeBonds.afterHit(team[0], eIce, { type: 'ice' }, 10, {});
  Math.random = origRand;
  assert.ok(Math.abs(eIce.typeBondState.frozen - 1.5) < 1e-6, `freeze 1s * 1.5 = 1.5s, got ${eIce.typeBondState.frozen}`);
  assert.equal(G.TypeBonds.forceCrit(team[0], eIce), true);
  assert.ok(Math.abs(G.TypeBonds.critBonus(team[0], eIce) - 0.5) < 1e-6);
  assert.equal(G.TypeBonds.controlDuration('stun', 2), 2);
  G.SquadBonds.setLayer('types', 'ice', 240);
  assert.equal(G.TypeBonds.controlDuration('stun', 2), 2);
  G.SquadBonds.setLayer('types', 'ice', 241);
  assert.ok(G.TypeBonds.controlDuration('stun', 2) > 2);

  // 7. Fighting: 5-stack stun -> hitting stunned gives +100% Agility + Fighting 6 Stamina
  setupType('fighting', 0);
  const eFig = makeEnemy();
  eFig.typeBondState = { stunStack: 4 };
  Math.random = () => 0.01;
  G.TypeBonds.afterHit(team[0], eFig, { type: 'fighting' }, 10, {});
  Math.random = origRand;
  assert.ok(eFig.typeBondState.stun >= 2);
  const ctxFig = G.TypeBonds.beforeHit(team[0], eFig, { type: 'fighting' });
  G.TypeBonds.afterHit(team[0], eFig, { type: 'fighting' }, 10, ctxFig);
  assert.ok(Math.abs(team[0].agilityParts().typeBond - 2.0) < 1e-6);
  assert.ok(Math.abs(team[0].staminaParts().typeBond - 1.2) < 1e-6);

  // 8. Poison: 20-stack cap + Poison 6 dotRate (>100 applies to burn)
  setupType('poison', 0);
  const ePoi = makeEnemy();
  ePoi.typeBondState = { poison: { n: 20, tick: 0.5, p: team[0] } };
  Math.random = () => 0.01;
  G.TypeBonds.afterHit(team[0], ePoi, { type: 'poison' }, 10, {});
  Math.random = origRand;
  assert.equal(ePoi.typeBondState.poison.n, 20);
  G.TypeBonds.enemyTick(ePoi,0.5);
  assert.ok(ePoi.hurtCalls[0].attack.typeBondDot && !ePoi.hurtCalls[0].attack.typeBondDirect);
  // Verify full-stack +50% bonus: 20 stacks (full) deals 1.5x per-stack rate compared to 10 stacks (not full)
  const fullDmg = ePoi.hurtCalls[0].amount;
  const ePoiHalf = makeEnemy();
  ePoiHalf.typeBondState = { poison: { n: 10, tick: 0.5, p: team[0] } };
  G.TypeBonds.enemyTick(ePoiHalf, 0.5);
  assert.ok(Math.abs(fullDmg / ePoiHalf.hurtCalls[0].amount - 3.0) < 1e-6, 'full-stack 20 Toxic should deal 2x1.5=3x of 10-stack Toxic');
  // Verify Toxic is permanent (does not expire even after 30s)
  G.TypeBonds.enemyTick(ePoiHalf, 30);
  assert.equal(ePoiHalf.typeBondState.poison.n, 10, 'Toxic must persist permanently without expiring');
  assert.ok(Math.abs(G.TypeBonds.dotRate('poison') - 1.5) < 1e-6);
  assert.equal(G.TypeBonds.dotRate('burn'), 1);
  G.SquadBonds.setLayer('types', 'poison', 240);
  assert.equal(G.TypeBonds.dotRate('burn'), 1);
  G.SquadBonds.setLayer('types', 'poison', 241);
  assert.ok(G.TypeBonds.dotRate('burn') > 1.5);

  // 9. Ground: cast Debris -> team DR + decrement on hit + Ground 6 Def
  setupType('ground', 0);
  Math.random = () => 0.01;
  G.TypeBonds.cast(team[0], team[0].moves[0]);
  Math.random = origRand;
  assert.equal(G.TypeBonds.groundChips, 1);
  assert.ok(Math.abs(G.TypeBonds.defenseBonus(team[0]) - 0.2) < 1e-6);
  G.TypeBonds.onDamage(team[0], 10);
  assert.equal(G.TypeBonds.groundChips, 0);
  assert.ok(Math.abs(team[0].defenseParts('defense').typeBond - 1.4) < 1e-6);

  // 10. Flying: Weightless melee vuln + knockback 1.8x + Flying 6 projectile size
  setupType('flying', 0);
  const eFly = makeEnemy();
  eFly.typeBondState = { weightless: 4 };
  const ctxFly = G.TypeBonds.beforeHit(team[0], eFly, { kind: 'melee', type: 'flying' });
  assert.ok(Math.abs(ctxFly.bonuses[0] - 0.4) < 1e-6);
  assert.equal(G.TypeBonds.knock(team[0], { kind: 'melee' }, eFly), 1.8);
  const flyMove = G.TypeBonds.move(team[0], { id: 'gust', kind: 'projectile', size: 10 });
  assert.ok(Math.abs(flyMove.typeProjSizeFactor - 1.4) < 1e-6);
  const proj = G.Projectiles.spawn({ owner: team[0], friendly: true, r: 10, specMove: flyMove });
  assert.ok(Math.abs(proj.r - 14) < 1e-6);

  // 11. Psychic: +2 marks at 6, >240 amplifies all elemental moves
  setupType('psychic', 0);
  const ePsy = makeEnemy();
  G.TypeBonds.afterHit(team[0], ePsy, { type: 'psychic' }, 10, {});
  assert.equal(ePsy.typeBondState.psychic, 2);
  assert.equal(G.TypeBonds.beforeHit(team[0], ePsy, { type: 'fire' }).bonuses.length, 0);
  G.SquadBonds.setLayer('types', 'psychic', 240);
  assert.equal(G.TypeBonds.beforeHit(team[0], ePsy, { type: 'fire' }).bonuses.length, 0);
  G.SquadBonds.setLayer('types', 'psychic', 241);
  assert.ok(G.TypeBonds.beforeHit(team[0], ePsy, { type: 'fire' }).bonuses[0] > 0);

  // 12. Bug: Swarm inheritance + >90 sacrifice + 15% maxHP/s regen
  setupType('bug', 0);
  for (let i = 0; i < 91; i++) G.TypeBonds.cast(team[0], team[0].moves[0]);
  assert.equal(G.TypeBonds.ascended, true);
  assert.equal(team[1].dead, true);
  assert.equal(team[0].dead, false);
  assert.ok(Math.abs(G.TypeBonds.regen(team[0]) - team[0].maxHp * 0.15) < 1e-6);

  // 13. Rock: onRockDestroyed -> 3s +50% ATK buff
  setupType('rock', 0);
  assert.equal(team[0].attackParts('atk').typeBond, 1);
  G.TypeBonds.onRockDestroyed();
  assert.ok(Math.abs(team[0].attackParts('atk').typeBond - 1.5) < 1e-6);

  // 14. Ghost: 5-stack Fear immobile + Boss 15% drain + Ghost 6 phaseWalls
  setupType('ghost', 0);
  const eGho = makeEnemy({ hp: 1000, maxHp: 1000, boss: true });
  eGho.typeBondState = { nightmare: 4 };
  Math.random = () => 0.01;
  G.TypeBonds.afterHit(team[0], eGho, { type: 'ghost' }, 10, {});
  Math.random = origRand;
  assert.equal(G.TypeBonds.immobile(eGho), true);
  G.TypeBonds.enemyTick(eGho, 1.0);
  // Boss drain = 1000 * 0.02 * 0.15 = 3
  assert.equal(eGho.hurtCalls[0].dealt, 3);
  assert.ok(!eGho.hurtCalls[0].attack.typeBondDirect);
  assert.equal(G.TypeBonds.move(team[0], { id: 'shadowball', kind: 'projectile' }).phaseWalls, true);

  // 15. Dragon: KO Dragon Roar persists across beginStage() + 1% pen per 50 stacks
  setupType('dragon', 0);
  for (let i = 0; i < 100; i++) G.TypeBonds.death(makeEnemy());
  assert.equal(G.TypeBonds.dragonRoar, 100);
  assert.ok(Math.abs(G.TypeBonds.penetration(team[0]) - 0.02) < 1e-6);
  G.TypeBonds.beginStage();
  assert.equal(G.TypeBonds.dragonRoar, 100, 'Dragon Roar must persist across battles');

  // 16. Dark: 3-stack reset + pull + AoE burst + Dark 6 ATK
  setupType('dark', 0);
  const eDk1 = makeEnemy({ x: 0, y: 0 }), eDk2 = makeEnemy({ x: 100, y: 0 });
  G.EnemyMgr._list.push(eDk1, eDk2);
  eDk1.typeBondState = { dark: 2 };
  Math.random = () => 0.01;
  G.TypeBonds.afterHit(team[0], eDk1, { type: 'dark' }, 10, {});
  Math.random = origRand;
  assert.equal(eDk1.typeBondState.dark, 0);
  assert.ok(eDk2.x < 100, 'nearby enemy should be pulled in');
  assert.equal(eDk2.hurtCalls.length, 1);
  assert.equal(eDk2.hurtCalls[0].attack.typeBondDirect, true);
  assert.ok(Math.abs(team[0].attackParts('atk').typeBond - 1.6) < 1e-6);

  // 17. Steel: cast squad shield absorbs damage + Steel 6 max PP
  setupType('steel', 0);
  Math.random = () => 0.01;
  G.TypeBonds.cast(team[0], team[0].moves[0]);
  Math.random = origRand;
  const sh = G.TypeBonds.shieldOf(team[0]);
  assert.ok(sh > 0);
  const rem = G.TypeBonds.absorb(team[0], sh + 10);
  assert.ok(Math.abs(rem - 10) < 1e-6);
  assert.equal(G.TypeBonds.shieldOf(team[0]), 0);
  assert.equal(G.TypeBonds.ppFlat(team[0]), 2);
  assert.equal(G.MovePP.max(team[0], { kind: 'projectile' }), 26);

  // 18. Fairy: KO heals lowest HP-ratio ally + Fairy 6 revives at 50% HP up to cap
  setupType('fairy', 0);
  team[1].hp = 40; // 20% HP
  team[0].hp = 180; // 90% HP
  const eFairy = makeEnemy();
  eFairy.lastAttacker = team[0];
  G.TypeBonds.death(eFairy);
  assert.ok(team[1].hp > 40, 'lowest HP-ratio ally should be healed');
  team[0].hp = 0;
  assert.equal(G.TypeBonds.rescue(team[0]), true);
  assert.equal(team[0].hp, team[0].maxHp * 0.5);
  // Lv 0 cap is 1 revive -> second lethal should not revive
  team[0].hp = 0;
  assert.equal(G.TypeBonds.rescue(team[0]), false);
});

test('Elemental item catalogue, unique rewards, icons and effect hooks cover all types',()=>{
  const G={Icons:{UI:{}},Expedition:{active:true,run:{}}};
  for(const file of ['items','bond-items','bond-item-icons'])vm.runInNewContext(fs.readFileSync(path.join(ROOT,'js/data/'+file+'.js'),'utf8'),{G});
  const rows=G.BOND_ITEMS;
  assert.equal(rows.length,108);
  for(const k of ['id','name','zh','en','icon'])assert.equal(new Set(rows.map(r=>r[k])).size,rows.length,k);
  const groups=Object.groupBy(rows,r=>r.type);
  assert.equal(Object.keys(groups).length,18);
  for(const a of Object.values(groups))assert.ok(a.length>=5);
  const source=fs.readFileSync(path.join(ROOT,'js/systems/type-bonds.js'),'utf8');
  const cap=G.Expedition.run.captain={};
  for(const it of rows){
    assert.ok(source.includes("'"+it.id.slice(5)+"'"),it.id);
    assert.ok(it.tags.includes(it.type)&&it.desc&&it.descZh&&it.descEn);
    const sprite=G.Icons.UI[it.icon];
    assert.ok(sprite.rows.length===16&&sprite.rows.every(row=>row.length===16));
    assert.ok(G.Items.permitted(it)&&G.Items.gain(cap,it.id));
    assert.ok(!G.Items.permitted(it)&&!G.Items.gain(cap,it.id));
  }
});

function bondRun(type,...keys){
  const h=createHarness(),{G,team,makeMember}=h,B=G.TypeBonds;
  const p=makeMember({name:'Test',types:[type],isSquadMember:false});
  team.push(p);
  G.Expedition.run.captain=p;
  G.Expedition.run.emblems[type]=5;
  G.Items.count=(owner,id)=>owner.specialItems[id]||0;
  p.specialItems=Object.fromEntries(keys.map(k=>['bond_'+type+'_'+k,1]));
  p.heal=n=>{p.hp=Math.min(p.maxHp,p.hp+n)};
  G.SquadBonds.refresh();B.beginStage();
  return {...h,p,B};
}

test('Debris base cap, stacked containers, regeneration and snapshot bounds',()=>{
  for(const [keys,max] of [[[],5],[['bag'],10],[['bag','chest','pot','oasis','stone'],20]]){
    const {B,p}=bondRun('ground',...keys);
    assert.equal(B.groundChips,max===20?2:0);
    const old=Math.random;
    try{Math.random=()=>0;for(let i=0;i<40;i++)B.cast(p,{})}finally{Math.random=old}
    assert.equal(B.groundChips,max);
    B.restore({...B.snapshot(),groundChips:30});
    assert.equal(B.groundChips,max);
    if(max===20){assert.equal(B.regen(p),11);assert.equal(B.defenseBonus(p),.4)}
  }
});

test('Item-specific direct modifiers, stack caps, ice expiry and chained hits',()=>{
  const old=Math.random;
  try{
    Math.random=()=>0.2;
    const fire=bondRun('fire','powder','ruby','lance','flare');
    const {B,G,p,makeEnemy}=fire,enemy=makeEnemy(),edge=makeEnemy({x:210});
    G.EnemyMgr._list.push(enemy,edge);enemy.typeBondState={seed:2};
    let first=true;Math.random=()=>{if(first){first=false;return 0}return .2};
    B.afterHit(p,enemy,{type:'fire'},1,{});
    assert.ok(Math.abs(edge.hurtCalls[0].amount-B.avgAttack('fire')*3.5*1.8*1.5/.65)<1e-6);
    Math.random=()=>0;
    const poison=bondRun('poison','mushroom','barrel','brew','web'),target=poison.makeEnemy({hp:1e9});
    poison.G.EnemyMgr._list.push(target);
    for(let i=0;i<36;i++)poison.B.afterHit(poison.p,target,{},1,{});
    assert.equal(target.typeBondState.poison.n,30);assert.equal(target.hurtCalls.length,1);
    assert.equal(poison.B.enemySpeed(target),.5);
    const ice=bondRun('ice','bomb','icicle','flake'),foe=ice.makeEnemy({hp:1e9});
    ice.G.EnemyMgr._list.push(foe);
    for(let i=0;i<3;i++)ice.B.afterHit(ice.p,foe,{},1,{});
    assert.equal(foe.typeBondState.frozen,3);
    ice.B.enemyTick(foe,3);ice.B.enemyTick(foe,1);
    assert.equal(foe.hurtCalls.filter(h=>h.attack.typeBondDirect).length,1);
    assert.equal(foe.hurtCalls.filter(h=>h.attack.typeBondFraction).length,3);
    const electric=bondRun('electric','link','rune','coil');
    const foes=Array.from({length:6},(_,i)=>electric.makeEnemy({x:i*25}));
    electric.G.EnemyMgr._list.push(...foes);
    foes[0].typeBondState={shockOwner:electric.p,shock:3};
    Math.random=()=>0.9;
    electric.B.afterHit(electric.p,foes[0],{},1,{shock:true});
    assert.equal(foes.filter(e=>e.hurtCalls.length).length,3);
    assert.equal(foes[3].hurtCalls[0].amount,electric.B.avgAttack('electric')*3);
  }finally{Math.random=old}
});

test('Passive, status, resource, sacrifice and altar item effects',()=>{
  const n=bondRun('normal','pillow','ink','target','shell','crack'),e=n.makeEnemy();
  assert.equal(n.B.baseBonus(n.p,'hp'),100);
  e.typeBondState={normal:true};
  assert.equal(n.B.moveCrit(e),.2);assert.equal(n.B.beforeHit(n.p,e,{kind:'melee'}).defenseFactor,.75);
  assert.equal(n.B.enemySpeed(e),.7);
  const w=bondRun('water','melon','lotus','pearl');w.p.hp=1;
  assert.equal(w.B.regen(w.p),17);assert.equal(w.B.ppFlat(w.p),3);
  const r=bondRun('rock','helm','armor','bread','goldpick','fossil');
  let xp=0;r.G.Game={expeditionGainXp:n=>xp+=n};r.p.hp=1;r.B.onRockDestroyed();
  assert.equal(xp,20);assert.equal(r.p.hp,18);assert.equal(r.B.statFactor(r.p,'defense'),1.75);
  const f=bondRun('fairy','wings','halo','ribbon');f.G.U.pick=a=>a[0];f.G.Interact={POWERS:[{}]};
  let dur=0;f.p.addPower=(_,n)=>dur=n;f.B.death({lastAttacker:f.p,elite:true});assert.equal(dur,25);
  f.G.SquadBonds.setLayer('types','fairy',250);
  const limit=Math.floor(f.B.value('fairy','revives'))+3;
  for(let i=0;i<=limit;i++){f.p.hp=0;assert.equal(f.B.rescue(f.p),i<limit)}
  const bug=bondRun('bug','honey','silk');for(let i=0;i<32;i++)bug.B.cast(bug.p,{});
  assert.equal(bug.B.cluster,64);assert.equal(bug.B.ascended,false);bug.B.cast(bug.p,{});assert.equal(bug.B.ascended,true);
  const dragon=bondRun('dragon','horn','claw','heart','scales');
  for(let i=0;i<50;i++)dragon.B.death({lastAttacker:dragon.p});
  assert.equal(dragon.B.dragonRoar,100);assert.equal(dragon.B.statFactor(dragon.p,'atk'),1.31);
});
