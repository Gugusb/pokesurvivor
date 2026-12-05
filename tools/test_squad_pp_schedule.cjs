const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { context } = require('./battle_fixture.cjs');

const ROOT = path.join(__dirname, '..');
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const noop = () => {};

function setupSquadCombat() {
  const s = context('zh', false);
  const { G } = s;
  G.EconomyConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/economy_config.json'), 'utf8'));
  G.VFX = { forMove: () => ({ pal: [] }), forType: () => ({}) };
  G.Sprites.preload = noop;
  G.Sprites.drawShadow = noop;
  G.Sprites.Animator.prototype._start = noop;
  G.Sprites.Animator.prototype.draw = noop;
  G.Camera.sees = () => true;
  Object.assign(G.World, { propsInCircle: () => [], projectileBlock: () => null, damageProp: noop, isFree: () => true });
  for (const f of [
    'js/core/settings.js',
    'js/data/egg-groups.js',
    'js/data/expedition-quality.js',
    'js/systems/economy.js',
    'js/systems/expedition-rules.js',
    'js/systems/expedition-quality.js',
    'js/systems/move-control.js',
    'js/entities/projectile.js',
    'js/systems/move-pp.js',
    'js/systems/player-stats.js',
    'js/systems/squad-assault.js',
    'js/systems/squad-bonds.js',
    'js/systems/squad.js',
    'js/systems/combat.js'
  ]) s.load(f);
  G.Game.state = 'playing';
  G.Game.st = { time: 10 };
  const cap = s.player(6);
  G.Squad.begin(cap);
  return { s, G, cap };
}

test('all 15 skill kinds use the updated per-kind base max PP table', () => {
  const { G } = setupSquadCombat();
  assert.equal(G.MovePP.RELOAD_DELAY, 1);
  const expected = {
    melee: 15, dash: 10, buff: 10,
    projectile: 24, cone: 5, boomerang: 12,
    beam: 5, chain: 12, aura: 12,
    nova: 3, meteor: 3, trail: 2,
    orbit: 16, mine: 5, turret: 3
  };
  for (const [kind, cap] of Object.entries(expected)) {
    assert.equal(G.MovePP.baseMax({ kind }), cap, `kind ${kind} baseMax`);
  }
});

test('squadmate has zero natural regen while casting, 1s reload windup on exhaustion, and stays locked until 100% PP; captain also waits 1s on exhaustion without timer reset', () => {
  const { s, G, cap } = setupSquadCombat();
  const member = new G.Squad.Member(4, 1, 'ember');
  member.baseStamina = 0; // ppInterval = 1.0 -> refill speed = 1.5 PP/s
  const m = member.moves[0];
  m.cd = 0.2;
  const foe = s.enemy();
  foe.x = 60; foe.y = 0;
  member.target = foe; member.aim = 0;
  const pp = G.MovePP.state(member, m);
  assert.equal(pp.max, 24);
  assert.equal(pp.current, 24);
  assert.equal(G.MovePP.isRefilling(member, m), false);

  // Cast once -> 23/24; ticking 5 seconds must NOT naturally regenerate PP
  G.Combat.tick(0, member, 0);
  assert.equal(pp.current, 23);
  assert.equal(G.MovePP.isRefilling(member, m), false);
  G.MovePP.tick(member, 5);
  assert.equal(pp.current, 23, 'squadmate must not naturally regenerate PP while active');

  // Exhaust remaining 23 PP -> reaches 0, enters refilling lock with 1.0s reload windup
  for (let i = 0; i < 23; i++) {
    m.t = 0;
    G.Projectiles.clear();
    G.Combat.tick(0, member, i + 1);
  }
  assert.equal(pp.current, 0);
  assert.equal(G.MovePP.isRefilling(member, m), true);
  close(pp.reloadDelay, 1);

  // First 0.6s of windup: 0 PP recovered, reloadDelay = 0.4s, still blocked
  G.Projectiles.clear();
  m.t = 0;
  G.Combat.tick(0.6, member, 30);
  close(pp.current, 0);
  close(pp.reloadDelay, 0.4);
  assert.equal(G.Projectiles.all().length, 0);

  // Next 0.4s finishes the 1.0s windup: still 0 PP recovered right at t=1.0s
  m.t = 0;
  G.Combat.tick(0.4, member, 31);
  close(pp.current, 0);
  close(pp.reloadDelay, 0);
  assert.equal(G.Projectiles.all().length, 0);

  // Partial recovery (4s * 1.5 = 6 PP): still blocked from casting!
  m.t = 0;
  G.Combat.tick(4, member, 35);
  close(pp.current, 6);
  assert.equal(G.MovePP.isRefilling(member, m), true);
  assert.equal(G.Projectiles.all().length, 0, 'must stay silent while partially refilled');

  // Almost full (23.25/24): still blocked!
  m.t = 0;
  G.Combat.tick(11.5, member, 47);
  close(pp.current, 23.25);
  assert.equal(G.MovePP.isRefilling(member, m), true);
  assert.equal(G.Projectiles.all().length, 0, 'must stay silent until 100% full');

  // Reach full 24/24 -> unlocks refilling and immediately resumes casting (24 -> 23)
  m.t = 0;
  G.Combat.tick(0.5, member, 48);
  assert.equal(G.MovePP.isRefilling(member, m), false);
  assert.equal(G.Projectiles.all().length, 1, 'resumes casting once PP reaches full');
  assert.equal(pp.current, 23);

  // Captain exhaustion also waits 1.0s before recovery starts, and failed casts during windup/partial recovery do not reset reloadDelay
  const cm = G.Moves.instance('ember');
  cap.moves = [cm]; cap.slots = [[cm]]; cap.baseStamina = 0;
  const cpp = G.MovePP.state(cap, cm);
  cpp.current = 1;
  assert.equal(G.MovePP.consume(cap, cm), true);
  assert.equal(cpp.current, 0);
  close(cpp.reloadDelay, 1);

  // 0.5s into windup + repeated failed consume -> reloadDelay stays at 0.5s, 0 PP recovered
  G.MovePP.tick(cap, 0.5);
  close(cpp.reloadDelay, 0.5);
  close(cpp.current, 0);
  assert.equal(G.MovePP.consume(cap, cm), false);
  close(cpp.reloadDelay, 0.5);

  // 1.0s more (0.5s remaining windup + 0.5s recovery at 0.7 PP/s = 0.35 PP)
  G.MovePP.tick(cap, 1.0);
  close(cpp.reloadDelay, 0);
  close(cpp.current, 0.35);
  // Failed consume while partially recovered (< 1 PP) must not re-arm reloadDelay
  assert.equal(G.MovePP.consume(cap, cm), false);
  close(cpp.reloadDelay, 0);
  G.MovePP.tick(cap, 1.0);
  close(cpp.current, 1.05);
  assert.equal(G.MovePP.consume(cap, cm), true);
});

test('orbit squadmate keeps paid cycle without natural regen, then removes orbs, waits 1s reload windup, and waits until 100% PP before resuming', () => {
  const { G } = setupSquadCombat();
  const member = new G.Squad.Member(4, 1, 'fire-spin');
  member.baseStamina = 0;
  member.baseAgility = 160; // squadmate is secondary (half agility = 80 -> cooldownFactor = 1.0)
  const m = member.moves[0];
  m.cd = 0.5;
  const pp = G.MovePP.state(member, m);
  assert.equal(pp.max, 16);
  pp.current = 1;

  // Paid cycle starts: 1 -> 0, orbs spawn, no refilling yet
  G.Combat.tick(0, member, 0);
  assert.equal(pp.current, 0);
  assert.equal(G.MovePP.isRefilling(member, m), false);
  assert.ok(G.Projectiles.all().some(o => o.orb && o.owner === member));

  // Mid-cycle: zero natural recovery
  G.Combat.tick(0.25, member, 0.25);
  assert.equal(pp.current, 0);
  assert.ok(G.Projectiles.all().some(o => o.orb && o.owner === member));

  // Cycle ends -> consume fails -> enters refilling (1s windup) & clears orbs
  G.Combat.tick(0.25, member, 0.5);
  assert.equal(G.MovePP.isRefilling(member, m), true);
  close(pp.reloadDelay, 1);
  assert.equal(G.Projectiles.all().filter(o => o.orb && o.owner === member).length, 0);

  // 1s windup finishes -> still 0 PP
  G.Combat.tick(1, member, 1.5);
  close(pp.current, 0);
  close(pp.reloadDelay, 0);
  assert.equal(G.Projectiles.all().filter(o => o.orb && o.owner === member).length, 0);

  // Partial refill (5s * 1.5 = 7.5/16) -> orbs stay off
  G.Combat.tick(5, member, 6.5);
  close(pp.current, 7.5);
  assert.equal(G.MovePP.isRefilling(member, m), true);
  assert.equal(G.Projectiles.all().filter(o => o.orb && o.owner === member).length, 0);

  // Full refill (6s more -> 16.5 clamped to 16) -> orbs resume and spend 1 PP (16 -> 15)
  G.Combat.tick(6, member, 12.5);
  assert.equal(G.MovePP.isRefilling(member, m), false);
  assert.ok(G.Projectiles.all().some(o => o.orb && o.owner === member));
  assert.equal(pp.current, 15);
});

test('melee squadmate in SquadAssault refill mode recovers cleanly to full even if recalled with partial PP', () => {
  const { G } = setupSquadCombat();
  const member = new G.Squad.Member(19, 1, 'tackle');
  member.baseStamina = 0;
  const m = member.moves[0];
  assert.equal(G.SquadAssault.controls(member), true);
  assert.equal(G.MovePP.state(member, m).max, 15);
  G.MovePP.state(member, m).current = 10;
  G.SquadAssault.recalled(member);
  assert.equal(G.SquadAssault.mode(member), 'refill');
  assert.equal(G.MovePP.isRefilling(member, m), true);
  G.MovePP.tick(member, 10);
  assert.equal(G.MovePP.state(member, m).current, 15);
  assert.equal(G.MovePP.isRefilling(member, m), false);
});

test('squadmate Member.draw renders a PP progress bar above the HP bar with distinct refilling color and stars above PP bar', () => {
  const { G } = setupSquadCombat();
  const member = new G.Squad.Member(4, 2, 'ember');
  member.x = 100; member.y = 120; member.bodyH = 20;
  const m = member.moves[0];
  const pp = G.MovePP.state(member, m);
  pp.current = 12; // 50% of 24

  const recordDraw = () => {
    const fills = [], texts = [];
    const base = {
      fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', globalAlpha: 1,
      fillRect(x, y, w, h) { fills.push({ x, y, w, h, fill: this.fillStyle }); },
      fillText(t, x, y) { texts.push({ t, x, y, fill: this.fillStyle }); }
    };
    const ctx = new Proxy(base, { get: (o, k) => (k in o ? o[k] : noop), set: (o, k, v) => (o[k] = v, true) });
    member.draw(ctx);
    return { fills, texts };
  };

  // Active state: golden PP bar above cyan HP bar at 50% width
  const active = recordDraw();
  const hpFill = active.fills.find(r => r.fill === '#7addff');
  const ppFill = active.fills.find(r => r.fill === '#ffd23f');
  const starTxt = active.texts.find(t => t.t === '★★');
  assert.ok(hpFill, 'HP bar should be drawn');
  assert.ok(ppFill, 'Active PP bar should be drawn in gold');
  assert.ok(ppFill.y < hpFill.y, `PP bar y (${ppFill.y}) must be above HP bar y (${hpFill.y})`);
  close(ppFill.w, 14); // 28 * 0.5
  assert.ok(starTxt && starTxt.y < ppFill.y, 'Star rank should sit above PP bar');

  // Refilling state: coral-orange PP bar above HP bar
  pp.refilling = true;
  pp.current = 4.8; // 20% of 24
  const refilling = recordDraw();
  const refillFill = refilling.fills.find(r => r.fill === '#ff8a7b');
  assert.ok(refillFill, 'Refilling PP bar should be drawn in coral-orange');
  assert.ok(refillFill.y < hpFill.y);
  close(refillFill.w, 28 * 0.2);
});

test('rest event weight is lowered to 75% of original (2.5 -> 1.875) and fallback matches 75% (5 -> 3.75)', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/economy_config.json'), 'utf8'));
  close(cfg.eventWeights.rest, 1.875);
  const { G } = setupSquadCombat();
  const total = Object.values(G.EconomyConfig.eventWeights).reduce((a, b) => a + b, 0);
  let restCount = 0;
  const N = 10000;
  for (let i = 0; i < N; i++) {
    const map = G.ExpeditionRules.matrix(1, () => (i + 0.5) / N, 4, {});
    if (map[1][0].kind === 'rest') restCount++;
  }
  const expected = N * (1.875 / total);
  assert.ok(Math.abs(restCount - expected) <= 15, `restCount ${restCount} vs expected ${expected}`);

  // Fallback without EconomyConfig: 10 + 2 + 5 + 3.75 + 3 = 23.75
  const savedCfg = G.EconomyConfig;
  G.EconomyConfig = null;
  let fbRest = 0;
  for (let i = 0; i < N; i++) {
    const map = G.ExpeditionRules.matrix(1, () => (i + 0.5) / N, 4, {});
    if (map[1][0].kind === 'rest') fbRest++;
  }
  G.EconomyConfig = savedCfg;
  const fbExpected = N * (3.75 / 23.75);
  assert.ok(Math.abs(fbRest - fbExpected) <= 15, `fallback rest ${fbRest} vs expected ${fbExpected}`);
});
