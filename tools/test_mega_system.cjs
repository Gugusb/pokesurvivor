const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { context } = require('./battle_fixture.cjs');

const close = (a, b, eps = 1e-5) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

function setupMegaContext() {
  const s = context('zh', false);
  const G = s.G;
  G.TrainerTalentsConfig = JSON.parse(fs.readFileSync('config/trainer_talents.json', 'utf8'));
  G.LeaderAbilitiesConfig = JSON.parse(fs.readFileSync('config/leader_abilities_gen1.json', 'utf8'));
  for (const f of [
    'js/data/mega-forms.js',
    'js/data/mega-types.js',
    'js/data/egg-groups.js',
    'js/data/expedition-quality.js',
    'js/data/leader-medals.js',
    'js/data/fixed-skills.js',
    'js/data/squad-traits.js',
    'js/systems/expedition-quality.js',
    'js/systems/expedition-rules.js',
    'js/systems/z-access.js',
    'js/systems/mega-preview.js',
    'js/systems/mega.js',
    'js/systems/equipment.js',
    'js/systems/move-control.js',
    'js/systems/move-pp.js',
    'js/systems/squad-bonds.js',
    'js/systems/squad-traits.js',
    'js/systems/squad.js',
    'js/systems/trainer-talents.js',
    'js/systems/boss-combat.js',
    'js/systems/leader-abilities.js',
    'js/systems/leader-z-moves.js',
    'js/entities/vfx.js',
    'js/entities/projectile.js'
  ]) {
    s.load(f);
  }
  G.LeaderMedals.install();
  G.Sprites.preload = () => {};
  G.Game = { state: 'playing', player: null, debugMark: () => {} };
  G.Difficulty = { current: 5, factors: () => ({ hp: 1, spd: 1, dmg: 1 }), eliteChance: () => 0 };
  G.Audio = { sfx: () => {} };
  G.Camera = { kick: () => {}, outerRadius: () => 700 };
  G.FX = { ring: () => {}, burst: () => {}, px: () => {}, slash: () => {}, beam: () => {}, sp: () => {}, dmgText: () => {} };
  G.Coop = { active: false };
  return { s, G };
}

test('Captain-only Mega Stone access, family equip, and 6-pt energy rules (Normal +1, Elite +2, Boss full, Stone +1/day)', () => {
  const { s, G } = setupMegaContext();
  const save = G.DB.save;
  save.owned[4] = { at: 1, iv: Array(8).fill(20) };
  save.owned[6] = { at: 1, iv: Array(8).fill(20) };
  G.Mega.grant(save, '6-mega-x');
  assert.equal(G.Mega.equip(save, 6, '6-mega-x'), true);

  const cap = s.player(6);
  assert.equal(G.Mega.hasAccess(cap), true);
  assert.equal(G.Mega.hasStone(cap), true);
  assert.equal(cap.activeItem, null);
  assert.equal(G.Mega.CAP, 6);
  assert.equal(G.Mega.DURATION, 30);

  // Teammates never get Mega state
  const r = G.Economy.create();
  r.captain = cap;
  r.pool = G.DEX;
  r.phase = 'combat';
  r.day = 1;
  G.Expedition = { run: r, active: true };
  G.Squad.begin(cap);
  const member = G.Squad.recruit(6);
  assert.ok(member && member.isSquadMember);
  assert.equal(member.megaState, null);
  assert.equal(G.Mega.hasAccess(member), false);

  // Passive time tick & normal kills do NOT charge energy
  G.Mega.tick(cap, 10);
  G.Mega.onKill(cap, 'e1', { boss: false });
  assert.equal(cap.megaState.energy, 0);

  // Stone daily energy (+1/day, idempotent per day)
  assert.equal(G.Mega.onNewDay(cap, 1), 1);
  assert.equal(G.Mega.onNewDay(cap, 1), 0);
  assert.equal(cap.megaState.energy, 1);

  // Normal clear +1, Elite clear +2
  assert.equal(G.Mega.onBattleClear(cap, 'battle'), 1);
  assert.equal(cap.megaState.energy, 2);
  assert.equal(G.Mega.onBattleClear(cap, 'elite'), 2);
  assert.equal(cap.megaState.energy, 4);

  // Any Boss defeated refills to full 6
  assert.equal(G.Mega.onBossDefeated(cap), 2);
  assert.equal(cap.megaState.energy, 6);

  // Checkpoint snapshot/restore retains energy & stone flag
  const snap = G.Mega.snapshot(cap);
  const cap2 = s.player(6);
  G.Mega.restore(cap2, snap);
  assert.equal(cap2.megaState.energy, 6);
  assert.equal(cap2.megaState.fromStone, true);
  assert.equal(cap2.megaState.id, '6-mega-x');
});

test('Captain 3-star first talent deal guarantees Obtain Mega Permission once, overrides held item, and grants no daily energy', () => {
  const { s, G } = setupMegaContext();
  const r = G.Economy.create();
  const cap = s.player(4); // Charmander -> Charmeleon -> Charizard (has 6-mega-x), NO Mega Stone equipped
  r.captain = cap;
  r.pool = G.DEX;
  r.phase = 'route';
  r.day = 1;
  G.Expedition = { run: r, active: true };
  G.Squad.begin(cap);
  G.TrainerTalents.begin(r);

  assert.equal(cap.activeItem, 'superpotion');
  assert.equal(G.Mega.hasAccess(cap), false);
  assert.equal(G.TrainerTalents.catalogue().length, 57, 'Normal talent catalogue count stays 57');

  // Level 2..4 picks should NOT offer mega_access
  G.TrainerTalents.onLevelUp(r, 2);
  const p2 = G.TrainerTalents.current(r);
  assert.ok(!p2.offers.includes('mega_access'));
  r.pendingTalentPicks = [];

  // Level 5 (Captain 3★) first deal MUST include mega_access
  r.trainerLevel = 5;
  G.Squad.syncTrainer();
  assert.equal(cap.dex, 6);
  assert.equal(cap.trainerRank, 3);
  G.TrainerTalents.onLevelUp(r, 5);
  const p5 = G.TrainerTalents.current(r);
  assert.ok(p5.offers.includes('mega_access'), 'Lv.5 3-star first deal guarantees mega_access: ' + p5.offers);
  assert.equal(p5.offers.length, 3);

  // Choosing mega_access grants Mega permission and overrides activeItem
  assert.equal(G.TrainerTalents.choose(r, p5.serial, 'mega_access'), true);
  assert.equal(G.Mega.hasAccess(cap), true);
  assert.equal(G.Mega.hasStone(cap), false);
  assert.equal(cap.megaState.id, '6-mega-x');
  assert.equal(cap.activeItem, null, 'Mega permission overrides original held item slot');

  // Talent-only Mega permission does NOT gain +1 daily energy
  assert.equal(G.Mega.onNewDay(cap, 2), 0);
  assert.equal(cap.megaState.energy, 0);

  // But battle clears & boss kills still charge it
  assert.equal(G.Mega.onBattleClear(cap, 'elite'), 2);
  assert.equal(cap.megaState.energy, 2);

  // Rerolling slot 0 of a fresh Lv.5 pick replaces mega_access with a normal card (only fixed on first deal)
  const r2 = G.Economy.create();
  const cap2 = s.player(6);
  r2.captain = cap2;
  r2.pool = G.DEX;
  r2.phase = 'route';
  r2.trainerLevel = 5;
  G.Expedition = { run: r2, active: true };
  G.Squad.begin(cap2);
  G.TrainerTalents.begin(r2);
  G.TrainerTalents.onLevelUp(r2, 5);
  const pickReroll = G.TrainerTalents.current(r2);
  const idx = pickReroll.offers.indexOf('mega_access');
  assert.ok(idx >= 0);
  assert.equal(G.TrainerTalents.reroll(r2, pickReroll.serial, idx), true);
  assert.ok(!pickReroll.offers.includes('mega_access'), 'Rerolling Mega talent slot produces a normal talent');

  // Non-Mega species (Pikachu dex=25) is NOT offered mega_access
  const r3 = G.Economy.create();
  const pika = s.player(25);
  r3.captain = pika;
  r3.pool = G.DEX;
  r3.phase = 'route';
  r3.trainerLevel = 5;
  G.Expedition = { run: r3, active: true };
  G.Squad.begin(pika);
  G.TrainerTalents.begin(r3);
  G.TrainerTalents.onLevelUp(r3, 5);
  assert.ok(!G.TrainerTalents.current(r3).offers.includes('mega_access'));
});

test('30s Mega state applies exact 150%/120%/130% stats, 10%/s regen, start & end knockback+stun, blue-purple VFX, 2x leader trait, +50% Z range, and +100% shield shred', () => {
  const { s, G } = setupMegaContext();
  const save = G.DB.save;
  save.owned[6] = { at: 1, iv: Array(8).fill(20) };
  G.Mega.grant(save, '6-mega-x');
  G.Mega.equip(save, 6, '6-mega-x');

  const cap = s.player(6);
  cap.x = 0; cap.y = 0;
  const r = G.Economy.create();
  r.captain = cap;
  r.pool = G.DEX;
  r.phase = 'combat';
  r.day = 1;
  r.trainerLevel = 5;
  r.cycle = 1;
  G.Expedition = { run: r, active: true };
  G.Squad.begin(cap);
  G.LeaderAbilities.begin(r);
  G.LeaderAbilities.beginBattle();
  G.Game.player = cap;

  // Baseline stats & Charizard cone move & Z-Move range & boss innate shield BEFORE Mega
  const baseMaxHp = cap.maxHp;
  const baseAtk = cap.atk;
  const baseSpa = cap.spa;
  const baseDef = cap.defenseFor({ kind: 'contact' });
  const baseSpDef = cap.defenseFor({ kind: 'ranged' });
  const baseSpd = cap.spd;
  const baseAgi = cap.agility;
  const baseSta = cap.stamina;

  const coneBase = { id: 'flamethrower', kind: 'cone', type: 'fire', dmg: 10, life: 1.0, knock: 40, arc: 0.9, speed: 300, count: 5, size: 6 };
  const coneLeaderNormal = G.LeaderAbilities.move(cap, coneBase);
  close(coneLeaderNormal.life, 1.7); // Charizard +70% cone range
  close(coneLeaderNormal.knock, 60); // Charizard +50% cone knockback
  close(G.LeaderAbilities.agility(cap, coneBase), 1.3); // Charizard +30% cone agility

  const zBefore = G.LeaderAbilities._innateZ(cap, G.LeaderAbilities.definition(6), G.LeaderAbilities.profile());
  assert.equal(zBefore.zRangeMul, 1);

  const boss = s.enemy();
  boss.boss = true; boss.x = 120; boss.y = 0; boss.types = ['normal']; boss.hp = boss.maxHp = 5000;
  const shieldObj = G.BossCombat.innate(boss);
  assert.ok(shieldObj && shieldObj.state === 'active');
  const shBefore = shieldObj.hp;
  G.BossCombat.damage(boss, 100, { type: 'fire', kind: 'cone' }, cap);
  const normalShred = shBefore - shieldObj.hp;
  assert.ok(normalShred > 0);

  // Spawn nearby enemy for start/end shockwave test
  const foe = s.enemy();
  foe.x = 180; foe.y = 0; foe.kx = 0; foe.ky = 0; foe.classStunT = 0;

  // Fill energy to 6 and activate Mega!
  G.Mega.onBossDefeated(cap);
  assert.equal(cap.megaState.energy, 6);
  assert.equal(G.Mega.activate(cap), true);
  assert.equal(G.Mega.active(cap), true);
  assert.equal(cap.megaForm, '6-mega-x');
  assert.equal(cap.spriteDex, '6-mega-x');
  assert.equal(cap.megaState.left, 30);
  assert.equal(cap.megaState.energy, 0);

  // Start shockwave knocked back and stunned nearby foe & boss
  assert.ok(foe.kx > 400, 'Start shockwave pushes nearby enemy');
  assert.ok(foe.classStunT >= 1.4, 'Start shockwave stuns nearby enemy');
  assert.ok(boss.kx > 400 && boss.classStunT >= 0.8, 'Start shockwave pushes and briefly stuns boss');

  // Exact stat multipliers during Mega
  close(cap.maxHp / baseMaxHp, 1.5);
  close(cap.atk / baseAtk, 1.5);
  close(cap.spa / baseSpa, 1.5);
  close(cap.defenseFor({ kind: 'contact' }) / baseDef, 1.5);
  close(cap.defenseFor({ kind: 'ranged' }) / baseSpDef, 1.5);
  close(cap.spd / baseSpd, 1.2);
  close(cap.agility / baseAgi, 1.3);
  close(cap.stamina / baseSta, 1.3);

  // 10% Max HP/s regen during Mega
  cap.hp = cap.maxHp * 0.5;
  G.Mega.tick(cap, 1.0);
  close(cap.hp, cap.maxHp * 0.6);

  // Blue-purple VFX palette for captain skills during Mega
  const megaMove = G.Mega.move(cap, coneBase);
  assert.equal(megaMove.megaFx, true);
  const vis = G.VFX.forMove({ ...megaMove, bondPalette: 'fire' });
  assert.equal(vis.pal, 'mega');
  assert.deepEqual([...G.VFX.PAL.mega], ['#171042', '#3b248f', '#6366f1', '#7dd3fc', '#eef6ff']);

  // Captain trait skill-effect bonuses are DOUBLED during Mega (Charizard cone +70% -> +140% range, +50% -> +100% knock, +30% -> +60% agility)
  const coneLeaderMega = G.LeaderAbilities.move(cap, coneBase);
  close(coneLeaderMega.life, 2.4);
  close(coneLeaderMega.knock, 80);
  close(G.LeaderAbilities.agility(cap, coneBase), 1.6);

  // Z-Move range +50% and blue-purple during Mega
  const zMega = G.LeaderAbilities._innateZ(cap, G.LeaderAbilities.definition(6), G.LeaderAbilities.profile());
  assert.equal(zMega.zRangeMul, 1.5);
  close(zMega.zRange / zBefore.zRange, 1.5);
  assert.equal(zMega.st.pal, 'mega');

  // Boss Innate Shield shred +100% (2x) during Mega
  const shBeforeMega = shieldObj.hp;
  G.BossCombat.damage(boss, 100, { type: 'fire', kind: 'cone' }, cap);
  const megaShred = shBeforeMega - shieldObj.hp;
  close(megaShred / normalShred, 2.0);

  // End shockwave & clean reversion when 30s expires
  foe.kx = 0; foe.ky = 0; foe.classStunT = 0;
  G.Mega.tick(cap, 30);
  assert.equal(G.Mega.active(cap), false);
  assert.equal(cap.megaForm, null);
  assert.equal(cap.spriteDex, 6);
  close(cap.maxHp, baseMaxHp);
  close(cap.atk, baseAtk);
  close(cap.spd, baseSpd);
  close(cap.agility, baseAgi);
  close(cap.stamina, baseSta);
  assert.ok(foe.kx > 400 && foe.classStunT >= 1.4, 'End shockwave knocks back and briefly stuns nearby enemies');
});
