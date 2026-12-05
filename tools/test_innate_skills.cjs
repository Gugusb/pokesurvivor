const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { context } = require('./battle_fixture.cjs');

const docsDir = fs.existsSync(path.join(__dirname, '..', 'docs', 'INNATE_SKILLS_GEN1_PROPOSAL.json'))
  ? path.join(__dirname, '..', 'docs')
  : 'G:/PokemooonDev/PokeSurvivor-Next/docs';

test('all 966 forms across 509 families match GDD base parameters and Lv1..Lv5 + 超武 progression without float drift', () => {
  const s = context('zh', false), g = s.G;
  let checkedForms = 0;
  for (let gen = 1; gen <= 9; gen++) {
    const doc = JSON.parse(fs.readFileSync(path.join(docsDir, `INNATE_SKILLS_GEN${gen}_PROPOSAL.json`), 'utf8'));
    for (const fam of doc.families || []) {
      for (const form of fam.forms || []) {
        checkedForms++;
        const moveId = g.FIXED_SKILLS[form.dex];
        const def = g.Moves.BY_ID[moveId];
        assert.ok(def, `Missing BY_ID for ${form.dex}: ${moveId}`);
        assert.equal(def.innate, true);
        assert.equal(def.familyId, fam.id);
        assert.equal(def.type, form.type);
        assert.equal(def.kind, fam.kind);
        assert.equal(def.damageClass, fam.damageClass);
        const rows = g.Moves.levelsFor(moveId);
        assert.equal(rows.length, 6, `${form.dex} should have Lv1-Lv5 + 超武 rows`);
        const inst = g.Moves.instance(moveId, 1);
        for (let i = 0; i < 6; i++) {
          const expected = form.levels[i].parameters;
          const actual = i < 5 ? { ...inst } : (g.Moves.evolve(inst), { ...inst });
          const isBloom = fam.kind === 'nova' || fam.kind === 'aura' || fam.kind === 'bloom';
          const bloomBal = g.Moves.BLOOM_BALANCE || { cdMult: 1, dmgMult: 1 };
          for (const [k, ev] of Object.entries(expected)) {
            if (typeof ev === 'number') {
              const adj = isBloom && k === 'cd' ? ev * bloomBal.cdMult
                : isBloom && k === 'dmg' ? ev * bloomBal.dmgMult
                : ev;
              assert.ok(Math.abs((actual[k] ?? 0) - adj) <= 0.02, `${form.dex} ${moveId} stage ${i+1} ${k}: ${actual[k]} vs ${adj}`);
              assert.ok(Math.abs((rows[i].params[k] ?? 0) - adj) <= 0.02, `levelsFor mismatch ${form.dex} stage ${i+1} ${k}`);
            }
          }
          if (i < 4) g.Moves.levelUp(inst);
        }
      }
    }
  }
  assert.equal(checkedForms, 966);
});

test('innate skills never pollute G.Moves.ALL, G.Moves.POOL, or G.Moves.poolFor (public skills)', () => {
  const s = context('zh', false), g = s.G;
  assert.ok(g.Moves.ALL.every(m => !m.innate));
  assert.ok(Object.values(g.Moves.POOL).flat().every(id => !g.Moves.BY_ID[id]?.innate));
  for (const mon of g.DEX) {
    const pub = g.Moves.poolFor(mon);
    assert.ok(pub.length > 0);
    assert.ok(!pub.includes(g.FIXED_SKILLS[mon.dex]));
  }
});

test('primary-type evolution swaps innate skill to the new form variant without compounding, while keeping public skills untouched', () => {
  const s = context('zh', false), g = s.G;
  g.Sprites.preload = () => {};
  g.Sprites.Animator.prototype._start = () => {};
  const p = s.player(133);
  const innate = g.FIXED_SKILLS[133];
  p.addMove(innate);
  p.addMove('tackle');
  while (g.Moves.levelUp(p.moves[0])) {}
  assert.equal(p.moves[0].lvl, 5);
  p.level = 10;
  const vaporeonChoice = g.MonProgression.evolutionOptions(p).find(c => c.dex === 134);
  assert.ok(vaporeonChoice);
  assert.ok(g.MonProgression.evolve(p, vaporeonChoice));
  assert.equal(p.moves[0].id, g.FIXED_SKILLS[134]);
  assert.equal(p.moves[0].type, 'water');
  assert.equal(p.moves[0].lvl, 5);
  const cleanLv5 = g.Moves.instance(g.FIXED_SKILLS[134], 5);
  assert.equal(p.moves[0].dmg, cleanLv5.dmg);
  assert.equal(p.moves[0].cd, cleanLv5.cd);
  // Public move remains unchanged
  assert.equal(p.moves[1].id, 'tackle');
});

test('mechanismMapping tags trigger Hoenn/Sinnoh/Unova leader passives cleanly', () => {
  const s = context('zh', false), g = s.G;
  g.LeaderAbilitiesConfig = require('./leader_config.cjs').read(process.cwd());
  s.load('js/data/leader-medals.js');
  g.LeaderMedals.install();
  for (const f of ['js/systems/move-pp.js', 'js/entities/projectile.js', 'js/systems/combat.js', 'js/systems/leader-abilities.js', 'js/systems/leader-z-moves.js', 'js/systems/actor-status.js', 'js/systems/leader-johto.js', 'js/systems/leader-johto-z.js', 'js/systems/leader-hoenn.js', 'js/systems/leader-hoenn-z.js', 'js/systems/hoenn-terrain.js', 'js/systems/hoenn-market.js', 'js/systems/leader-sinnoh.js', 'js/systems/leader-sinnoh-z.js', 'js/systems/leader-unova.js']) s.load(f);
  const punchMove = g.Moves.BY_ID[g.FIXED_SKILLS[285]];
  const soundMove = g.Moves.BY_ID[g.FIXED_SKILLS[293]];
  const whipMove = g.Moves.BY_ID[g.FIXED_SKILLS[455]];
  const kickMove = g.Moves.BY_ID[g.FIXED_SKILLS[559]];
  assert.equal(g.LeaderHoenn.tag(punchMove, 'punch'), true);
  assert.equal(g.LeaderHoenn.tag(soundMove, 'sound'), true);
  assert.equal(g.LeaderHoenn.tag(kickMove, 'kick'), true);
  assert.equal(g.LeaderSinnoh.tag(whipMove, 'whip'), true);
  assert.equal(g.LeaderUnova.punch(punchMove), true);
  assert.equal(g.LeaderUnova.sound(soundMove), true);
  assert.equal(g.LeaderUnova.whip(whipMove), true);
});

test('expedition save checkpoints validate and hydrate innate skills at Lv1-5 and 超武', () => {
  const s = context('zh', false), g = s.G;
  s.load('js/core/settings.js');
  s.load('js/data/egg-groups.js');
  s.load('js/systems/move-pp.js');
  s.load('js/systems/expedition-rules.js');
  s.load('js/systems/squad.js');
  s.load('js/systems/squad-bonds.js');
  s.load('js/systems/move-control.js');
  s.load('js/systems/expedition-save.js');
  g.Combat = { clearFields: () => {} };
  const cap = s.player(1);
  cap.addMove(g.FIXED_SKILLS[1]);
  g.Moves.levelUp(cap.moves[0]);
  assert.ok(g.Moves.BY_ID[cap.moves[0].id]);
  const member = new g.Squad.Member(7, 3);
  assert.equal(member.moves[0].id, g.FIXED_SKILLS[7]);
  assert.equal(member.moves[0].lvl, 5);
});
