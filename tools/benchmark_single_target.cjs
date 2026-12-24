/* Repeatable 30-second expedition squad benchmark. Writes per-form results as JSON. */
const { context } = require('./battle_fixture.cjs');

const fixture = context('zh', false);
const { G } = fixture;
const files = [
  'js/core/settings.js', 'js/data/egg-groups.js', 'js/data/support-skills.js',
  'js/entities/projectile.js', 'js/systems/expedition-rules.js',
  'js/data/expedition-quality.js', 'js/systems/expedition-quality.js',
  'js/systems/squad.js', 'js/systems/squad-bonds.js', 'js/systems/move-pp.js',
  'js/systems/combat.js',
];
for (const file of files) fixture.load(file);

const noop = () => {};
G.Sprites.preload = G.Sprites.Animator.prototype._start = noop;
Object.assign(G.World, {
  propsInCircle: () => [],
  projectileBlock: () => null,
  isFree: () => true,
  isWall: () => false,
  walkable: () => true,
  arenaContains: () => true,
  limitArenaDash: (startX, startY, endX, endY) => [endX, endY],
});
G.VFX = { forMove: () => ({}), forType: () => ({}) };
G.Camera.sees = () => true;
G.LIFT = 16;
G.U.pick = list => list[0];
fixture.Math.random = () => 0.5;

const captain = fixture.player(25);
G.Game.player = captain;
G.Squad.begin(captain);
G.Expedition = { run: { phase: 'combat', day: 1, emblems: {}, captain } };
G.Abilities.has = () => false;

const target = new G.Enemy(
  { dex: 1, hp: 1e9, spd: 0, dmg: 0, xp: 0, behavior: 'ranged' },
  100, 0, { hp: 1, spd: 1, dmg: 1 },
);
target.defense = target.spdef = 1;
target.r = 16;
let damageDealt = 0;
const hurt = target.hurt.bind(target);
target.hurt = (...args) => {
  const damage = hurt(...args);
  damageDealt += damage;
  return damage;
};
G.EnemyMgr.queryCircle = (x, y, radius) =>
  G.U.dist2(x, y, target.x, target.y) <= (radius + target.r) ** 2 ? [target] : [];
G.EnemyMgr.all = () => [target];

if (process.argv.includes('--free-pp')) {
  G.MovePP.consume = () => true;
  G.MovePP.spend = () => true;
}

function measure(member, move) {
  G.Projectiles.clear();
  G.Combat.clearFields();
  target.consumeAllBloomMarks();
  target.hp = target.maxHp;
  target.burn = target.poison = 0;
  target.x = move.kind === 'orbit' ? move.radius : 36;
  target.y = 0;
  member.target = target;
  member.aim = 0;
  damageDealt = 0;

  const duration = 30;
  const frequency = 30;
  const dt = 1 / frequency;
  for (let frame = 0; frame < duration * frequency; frame++) {
    const now = frame * dt;
    member.x = member.y = 0;
    if (target.bloomMarkT > 0) {
      target.bloomMarkT -= dt;
      if (target.bloomMarkT <= 0) target.consumeAllBloomMarks();
    }
    G.Combat.tick(dt, member, now);
    G.Projectiles.update(dt, member, [target]);
    G.Combat.updateFields(dt);
    G.Combat.resolve(dt, member, now);
  }
  return damageDealt / duration;
}

const results = [];
for (let rank = 1; rank <= 3; rank++) {
  const forms = new Set();
  for (const species of G.DEX) {
    if (G.SPRITE_META[species.dex]) forms.add(G.ExpeditionRules.formForRank(species.dex, rank, () => 0));
  }
  for (const dex of forms) {
    const member = new G.Squad.Member(dex, rank);
    const move = member.moves[0];
    const group = G.SquadBonds.group(move.kind);
    results.push({
      dex, rank, q: G.ExpeditionQuality.quality(member), group, kind: move.kind,
      dps: move.dmg && group !== 'buff' ? measure(member, move) : 0,
    });
  }
}
process.stdout.write(JSON.stringify(results) + '\n');
