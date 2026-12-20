/* Sheet2 Attribute Bonds engine (3 / 6 species thresholds).
 * - Average Attack / Average Defense use strictly matching-type participants weighted by star rank (1★=1, 2★=3, 3★=9).
 * - Stat bonuses form an independent additive Type-Bond multiplier pool (1 + sum).
 * - Visual cues use crisp elemental type icons.
 */
G.TypeBonds = (() => {
  const SKILL_SCALE = 12;
  let time = 0, nextCast = 1;
  let groundChips = 0, dragonRoar = 0, rockAtkUntil = 0, fairyRevivesUsed = 0;
  let records = new WeakMap(), shields = new WeakMap();
  let bug = { stacks: 0, ascended: false, bonus: {}, inherited: {} };
  let hpOwner = null, hpAdded = 0;
  let iconPops = [], lastPopAt = new Map();

  const active = () => !!G.Squad?.active && (G.LeagueRank?.allows('types') ?? true);
  const team = () => (active() ? G.Squad.actors() : []);
  const alive = () => team().filter(p => p && !p.dead);
  const captain = () => team()[0];
  const has = (p, type) => !!p?.mon?.types?.includes(type);
  const belongs = (p, type) => active() && team().includes(p) && has(p, type);

  function state(type) {
    if (!active()) return { count: 0, level: 0, tier: 0 };
    const count = G.SquadBonds?.count('types', type) || 0;
    const level = G.SquadBonds?.layer('types', type) || 0;
    return { count, level, tier: count >= 6 ? 6 : count >= 3 ? 3 : 0 };
  }

  function value(type, key) {
    const def = G.TypeBondDefs?.BY?.[type];
    const nodes = def?.values?.[key];
    if (!nodes) return 0;
    return G.TypeBondDefs.evalKey(key, nodes, state(type).level);
  }

  const ready = (p, type, minTier = 3) => belongs(p, type) && state(type).tier >= minTier;

  // Tier 2 (6-species) buffs apply to matching-type members, or all deployed members when bond stacks > 100.
  function tier2Eligible(p, type) {
    if (!active() || !p || !team().includes(p)) return false;
    const s = state(type);
    if (s.tier < 6) return false;
    const def = G.TypeBondDefs?.BY?.[type];
    return has(p, type) || (!!def?.over100 && s.level > 100);
  }

  // Star weight correction: 1★=1, 2★=3, 3★=9.
  // Total weight W: W<=1 -> 1x; 1..54 -> linear 1x..5x; W>54 -> smooth diminishing returns.
  function starWeight(p) {
    const r = Math.max(1, Math.min(3, (p?.rank || p?.trainerRank || 1)));
    return r === 3 ? 9 : r === 2 ? 3 : 1;
  }

  function starWeightMult(listOrType) {
    const list = typeof listOrType === 'string' ? participants(listOrType) : (listOrType || []);
    let w = 0;
    for (const p of list) w += starWeight(p);
    if (w <= 1) return 1;
    if (w <= 54) return 1 + (4 * (w - 1)) / 53;
    return 5 + 4 * Math.log1p((w - 54) / 53);
  }

  // Strictly matching-type participants only (never includes non-matching teammates even at >100 stacks).
  function participants(type) {
    const list = alive().filter(p => has(p, type));
    return list.length ? list : team().filter(p => has(p, type));
  }

  function avgAttack(type) {
    const list = participants(type);
    if (!list.length) return 0;
    let sum = 0;
    for (const p of list) sum += ((p.atk || 0) + (p.spa || 0)) * 0.5;
    return starWeightMult(list) * (sum / list.length) * SKILL_SCALE;
  }

  function dispDefense(p) {
    const b = p.mon?.baseStats || {};
    const curDef = p.defenseFor ? p.defenseFor({ kind: 'contact' }) : (p.baseDefense || 1);
    const curSpDef = p.defenseFor ? p.defenseFor({ kind: 'ranged' }) : (p.baseSpDef || 1);
    const defDen = p.mon?.defense || 1;
    const spDefDen = p.mon?.spdef || 1;
    const d1 = (b.def ?? 60) * (curDef / defDen);
    const d2 = (b.spd ?? 60) * (curSpDef / spDefDen);
    return (d1 + d2) * 0.5;
  }

  function avgDefense(type) {
    const list = participants(type);
    if (!list.length) return 0;
    let sum = 0;
    for (const p of list) sum += dispDefense(p);
    return starWeightMult(list) * (sum / list.length);
  }

  const base = type => avgAttack(type);

  const es = e => e.typeBondState || (e.typeBondState = {
    normal: false,
    seed: 0,
    wet: 0,
    parasite: null,     // { n, left, p }
    shock: 0,
    shockOwner: null,
    frost: 0,
    frozen: 0,
    stunStack: 0,
    stun: 0,
    poison: null,       // { n, left, tick, p }
    weightless: 0,
    psychic: 0,
    nightmare: 0,
    fear: null,         // { left, tick, p }
    dark: 0,
    root: 0
  });

  const ps = p => {
    let s = records.get(p);
    if (!s) records.set(p, s = { refunds: new Set(), fightAgiUntil: 0 });
    return s;
  };

  const near = (x, y, r) => G.EnemyMgr.queryCircle(x, y, r).filter(e => !e.dead);

  function iconPop(x, y, type, scale = 1, ringR = 0) {
    const key = (ringR ? 'burst:' : 'mark:') + type + ':' + Math.round(x / 32) + ':' + Math.round(y / 32);
    if (time - (lastPopAt.get(key) ?? -1) < 0.14) return;
    lastPopAt.set(key, time);
    if (lastPopAt.size > 96) lastPopAt.clear();
    iconPops.push({ x, y, type, t: 0, dur: ringR ? 0.68 : 0.52, scale, ringR });
    // A swarm of status marks must not evict a fresh area effect.
    if (iconPops.length > 40) {
      const i = iconPops.findIndex(pop => !pop.ringR);
      iconPops.splice(Math.max(0, i), 1);
    }
  }

  // Only explicit direct procs use this path. DoTs and Crown pulses have their own rules.
  const DIRECT_CRIT_CHANCE = 0.05, DIRECT_CRIT_MULT = 1.5, DIRECT_PENETRATION = 0;
  function directFactor(p, e, attack, crit) {
    const fruit = G.ExpeditionGrowth?.typeFruitBonus?.(p) || 0;
    const item = G.Items?.typeBonus?.(p, attack) || 0;
    const defense = ((e.defense || 1) + (e.spdef || 1)) * 0.5;
    return G.Types.mult(attack.type, e.types) * (1 + fruit + item)
      * (crit ? DIRECT_CRIT_MULT : 1) / (defense * (1 - DIRECT_PENETRATION));
  }

  function deal(e, amount, p, type, options = {}) {
    if (!e || e.dead || !p || !(amount > 0)) return 0;
    const attack = { id: 'typebond-' + type, type, kind: 'typebond', typeBondSecondary: true, ...options };
    const crit = attack.typeBondDirect && Math.random() < DIRECT_CRIT_CHANCE;
    const k = attack.typeBondDirect ? directFactor(p, e, attack, crit)
      : options.typeBondFraction ? 1 : (G.Abilities.outgoingType(p, type, e.types) * G.Weather.mult(type));
    const d = e.hurt(amount * k, G.U.TYPE_COLOR[type], e.x - p.x, e.y - p.y, options.knock || 0, crit ? 'crit' : null, p, attack) || 0;
    p.dmgDealt += d;
    p.onDealt(d);
    return d;
  }

  function area(x, y, r, p, type, amount, options = {}) {
    iconPop(x, y, type, 1.35, r);
    for (const e of near(x, y, r)) deal(e, amount, p, type, options);
  }

  // Ice 6: extend freeze duration (or all control effects when stacks > 100).
  function controlDuration(kind, dur) {
    if (!active() || !(dur > 0)) return dur;
    const s = state('ice');
    if (s.tier < 6) return dur;
    if (kind === 'freeze' || s.level > 100) {
      return dur * (1 + value('ice', 'controlExt'));
    }
    return dur;
  }

  // Poison 6: speed up poison tick frequency (or all DoTs when stacks > 100).
  function dotRate(kind) {
    if (!active()) return 1;
    const s = state('poison');
    if (s.tier < 6) return 1;
    if (kind === 'poison' || s.level > 100) {
      return 1 + value('poison', 'freq');
    }
    return 1;
  }

  function rawBugStats(excludeCaptain = false) {
    const sums = { hp: 0, atk: 0, spa: 0, defense: 0, spdef: 0, spd: 0, agility: 0, stamina: 0 };
    const keys = { hp: 'baseHp', atk: 'baseAtk', spa: 'baseSpa', defense: 'baseDefense', spdef: 'baseSpDef', agility: 'baseAgility', stamina: 'baseStamina' };
    for (const p of alive().filter(q => has(q, 'bug') && (!excludeCaptain || q !== captain()))) {
      for (const [k, raw] of Object.entries(keys)) sums[k] += p[raw] || 0;
    }
    return sums;
  }

  function syncStats() {
    const cap = captain();
    if (!cap) return;
    const bugSt = state('bug');
    if (bugSt.tier >= 3 || bug.ascended) {
      const sums = bug.ascended ? bug.inherited : rawBugStats();
      const factor = bug.ascended ? value('bug', 'inherit') : bug.stacks * value('bug', 'cluster');
      bug.bonus = Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, v * factor]));
    } else {
      bug.bonus = {};
    }
    if (hpOwner && hpOwner !== cap) hpOwner.syncMaxHp?.(true);
    hpOwner = cap;
    hpAdded = bug.bonus.hp || 0;
    // Sync maxHp for all team members so Normal 6 / Dragon 6 independent HP multiplier reflects immediately.
    for (const p of team()) p.syncMaxHp?.(true);
  }

  function reset() {
    const prev = hpOwner;
    time = 0; nextCast = 1;
    groundChips = 0; dragonRoar = 0; rockAtkUntil = 0; fairyRevivesUsed = 0;
    records = new WeakMap(); shields = new WeakMap();
    bug = { stacks: 0, ascended: false, bonus: {}, inherited: {} };
    hpOwner = null; hpAdded = 0;
    iconPops = []; lastPopAt = new Map();
    if (prev) prev.syncMaxHp?.(true);
  }

  function beginStage() {
    groundChips = 0; rockAtkUntil = 0; fairyRevivesUsed = 0;
    records = new WeakMap(); shields = new WeakMap();
    bug = { stacks: 0, ascended: false, bonus: {}, inherited: {} };
    iconPops = []; lastPopAt = new Map();
    // NOTE: dragonRoar intentionally persists across battles!
    syncStats();
    for (const e of G.EnemyMgr.all()) delete e.typeBondState;
  }

  // Bug 3 / 6 flat base stat inheritance for captain.
  const baseBonus = (p, key) => (p === captain() ? (bug.bonus[key] || 0) : 0);

  // Independent additive Type-Bond stat multiplier pool (Rule 4):
  // Returns additive sum `bonus` so callers multiply by `(1 + bonus)`.
  function statBonus(p, key) {
    if (!active() || !p || !team().includes(p)) return 0;
    let sum = 0;
    if (key === 'hp') {
      if (tier2Eligible(p, 'normal')) sum += value('normal', 'hp');
      if (tier2Eligible(p, 'dragon')) sum += value('dragon', 'allStats');
    } else if (key === 'atk' || key === 'spa') {
      if (tier2Eligible(p, 'dark')) sum += value('dark', 'atk');
      if (tier2Eligible(p, 'dragon')) sum += value('dragon', 'allStats');
      if (time < rockAtkUntil && has(p, 'rock') && state('rock').tier >= 6) sum += value('rock', 'rockAtk');
    } else if (key === 'defense' || key === 'spdef') {
      if (tier2Eligible(p, 'grass')) sum += value('grass', 'def');
      if (tier2Eligible(p, 'ground')) sum += value('ground', 'def');
      if (tier2Eligible(p, 'dragon')) sum += value('dragon', 'allStats');
    } else if (key === 'agility') {
      if (tier2Eligible(p, 'electric')) sum += value('electric', 'agility');
      const rec = records.get(p);
      if (rec && time < rec.fightAgiUntil) sum += 1;
    } else if (key === 'stamina') {
      if (tier2Eligible(p, 'fighting')) sum += value('fighting', 'stamina');
    }
    return sum;
  }

  const statFactor = (p, key) => Math.max(0.1, 1 + statBonus(p, key));

  // Kept for compatibility with any caller checking agility/speed/regen/defenseBonus/ppFlat
  const agilityPct = () => 0;
  const agility = () => 1;
  const agilityFlat = () => 0;
  const speed = () => 1;
  const regen = p => (p === captain() && bug.ascended ? p.maxHp * 0.15 : 0);
  const missingHpRegen = p => (tier2Eligible(p, 'water') ? value('water', 'regen') : 0);
  const ppFlat = p => (tier2Eligible(p, 'steel') ? Math.max(1, Math.floor(value('steel', 'pp'))) : 0);

  // Ground 3: while Debris stacks > 0, whole squad gains DR bonus.
  function defenseBonus(p) {
    if (!active() || !p || !team().includes(p)) return 0;
    return groundChips > 0 && state('ground').tier >= 3 ? value('ground', 'reduction') : 0;
  }
  const defense = p => 1 / (1 + defenseBonus(p));

  // Dragon 3: +1% Def/SpDef penetration per 50 Dragon Roar stacks (for all allies).
  function penetration(p) {
    if (!active() || !p || !team().includes(p) || state('dragon').tier < 3) return 0;
    return Math.floor(dragonRoar / 50) * 0.01;
  }

  const damageMultiplier = () => 1;

  // Flying 6 (projectile size) & Ghost 6 (ignore obstacle collision).
  function move(p, m) {
    if (!active() || !p || !m || !team().includes(p) || m.kind === 'buff') return m;
    let v = m;
    const ensureCopy = () => { if (v === m) v = { ...m }; };
    if (tier2Eligible(p, 'flying')) {
      const k = 1 + value('flying', 'projSize');
      ensureCopy();
      v.typeProjSizeFactor = (v.typeProjSizeFactor || 1) * k;
    }
    if (tier2Eligible(p, 'ghost')) {
      ensureCopy();
      v.phaseWalls = true;
    }
    return v;
  }

  // Cast hooks: Bug 3/6 Swarm, Ground 3 Debris, Steel 3 Squad Shield.
  function cast(p, m) {
    if (!active() || !p || !team().includes(p)) return 0;
    const id = nextCast++;
    if (ready(p, 'bug', 3) && !bug.ascended) {
      bug.stacks++;
      if (state('bug').tier >= 6 && bug.stacks > 90) {
        bug.inherited = rawBugStats(true);
        bug.ascended = true;
        for (const q of alive().filter(q => q !== captain() && has(q, 'bug'))) {
          q.dead = true;
          q.hp = 0;
          q.anim.play('Faint', { hold: true });
          for (const shot of [...G.Projectiles.all()]) if (shot.owner === q) G.Projectiles.remove(shot);
          G.Combat.clearFields(q);
        }
        if (captain()) iconPop(captain().x, captain().y, 'bug', 1.6, 120);
      }
      syncStats();
    }
    if (ready(p, 'ground', 3) && Math.random() < 0.2) {
      groundChips = Math.min(30, groundChips + 1);
      iconPop(p.x, p.y - (p.bodyH || 16), 'ground', 0.95);
    }
    if (ready(p, 'steel', 3) && Math.random() < 0.2) {
      const amt = avgDefense('steel') * value('steel', 'shield');
      if (amt > 0) {
        for (const ally of alive()) {
          const cur = shields.get(ally) || 0;
          shields.set(ally, Math.max(cur, amt));
        }
        iconPop(p.x, p.y - (p.bodyH || 16), 'steel', 1.15, 60);
      }
    }
    return id;
  }

  function beforeHit(p, e, a = {}) {
    const s = es(e);
    const direct = !a.typeBondSecondary;
    const ctx = {
      factor: 1, bonuses: [], critFactor: 1, dotAmp: 1, execute: false,
      normal: false, wet: s.wet > 0, shock: s.shock > 0, frozen: s.frozen > 0,
      stunned: s.stun > 0 || (e.classStunT || 0) > 0,
      weightless: s.weightless > 0,
      contributions: []
    };
    if (!active() || !p) return ctx;
    if (a.typeBondFraction || a.typeBondDirect) return ctx;

    // Normal 3: marked enemy takes bonus damage from next Normal-type hit (consumed in afterHit).
    if (direct && state('normal').tier >= 3 && s.normal && a.type === 'normal' && has(p, 'normal')) {
      const nm = value('normal', 'mark');
      ctx.bonuses.push(nm);
      ctx.contributions.push(['normal', 1 + nm]);
      ctx.normal = true;
    }

    // Flying 3: Weightless enemies take bonus melee damage.
    if (direct && state('flying').tier >= 3 && s.weightless > 0 && (a.kind === 'melee' || a.kind === 'dash')) {
      const fl = value('flying', 'meleeVuln');
      ctx.bonuses.push(fl);
      ctx.contributions.push(['flying', 1 + fl]);
    }

    // Psychic 3/6: Psychic marks boost Psychic damage (or all elemental damage when stacks > 100 and tier >= 6).
    if (s.psychic > 0 && state('psychic').tier >= 3) {
      const psySt = state('psychic');
      const allElem = psySt.tier >= 6 && psySt.level > 100;
      if (allElem || a.type === 'psychic') {
        const psVal = s.psychic * value('psychic', 'vuln');
        ctx.bonuses.push(psVal);
        ctx.contributions.push(['psychic', 1 + psVal]);
      }
    }

    // Ice 3: guaranteed crit vs Frozen with bonus crit damage (when not already applied in combat.js).
    if (direct && ready(p, 'ice', 3) && ctx.frozen && !a.typeBondCritApplied) {
      const n = G.Abilities.critMultiplier(p) + critBonus(p, e);
      ctx.critFactor = G.LeaderAlola?.finalCrit(p, n) ?? n;
    }

    let add = 0, pen = 1;
    for (const b of ctx.bonuses) {
      if (b >= 0) add += b;
      else pen *= Math.max(0, 1 + b);
    }
    ctx.factor = Math.max(0, 1 + add) * pen * ctx.critFactor;
    return ctx;
  }

  const forceCrit = (p, e) => !!(e && ready(p, 'ice', 3) && es(e).frozen > 0);

  function critBonus(p, e) {
    if (!active() || !p) return 0;
    let bonus = 0;
    if (tier2Eligible(p, 'fire')) bonus += value('fire', 'critDmg');
    if (e && forceCrit(p, e)) bonus += value('ice', 'critDmg');
    return bonus;
  }

  // Flying 3: Weightless enemies take much stronger knockback.
  function knock(p, a, e = null) {
    if (!active() || a?.typeBondSecondary) return 1;
    if (e && state('flying').tier >= 3 && e.typeBondState?.weightless > 0) return 1.8;
    return 1;
  }

  function triggerShockChain(e, a) {
    const s = es(e);
    const p = s.shockOwner;
    if (!p || a.noShock) return;
    const jumps = 5;
    const done = new Set([e.id]);
    let cur = e;
    const dmg = avgAttack('electric') * value('electric', 'chain');
    const paraDur = controlDuration('paralyze', 1.5);
    for (let i = 0; i < jumps; i++) {
      const next = near(cur.x, cur.y, 240)
        .filter(q => !done.has(q.id))
        .sort((x, y) => G.U.dist2(cur.x, cur.y, x.x, x.y) - G.U.dist2(cur.x, cur.y, y.x, y.y))[0];
      if (!next) break;
      done.add(next.id);
      G.FX.beam(cur.x, cur.y - G.LIFT, Math.atan2(next.y - cur.y, next.x - cur.x), Math.hypot(next.x - cur.x, next.y - cur.y), 7, G.U.TYPE_COLOR.electric, G.VFX.forType('electric'));
      iconPop(next.x, next.y - (next.bodyH || 16), 'electric', 0.85);
      deal(next, dmg, p, 'electric', { typeBondDirect: true, noShock: true });
      if (!next.dead && Math.random() < 0.3) {
        next.freezeT = Math.max(next.freezeT || 0, paraDur);
      }
      cur = next;
    }
  }

  function afterHit(p, e, a, damage, ctx) {
    if (!active() || !(damage > 0)) return;
    const s = es(e);

    // Electric 3: shocked enemy struck by ANY damage releases 5-jump lightning chain.
    if (ctx.shock && !a.noShock && state('electric').tier >= 3) {
      triggerShockChain(e, a);
    }

    if (a.typeBondSecondary) return;
    if (!p || !team().includes(p)) return;

    // Water 3: hitting Wet foe has 5% chance to refund 1 PP (max once per cast).
    if (ready(p, 'water', 3) && ctx.wet && a.typeCastId && !ps(p).refunds.has(a.typeCastId) && Math.random() < 0.05) {
      const m = p.moves.find(mv => mv.id === a.id);
      if (m) {
        G.MovePP.add(p, [m], 1);
        iconPop(p.x, p.y - (p.bodyH || 16), 'water', 0.95);
        const set = ps(p).refunds;
        set.add(a.typeCastId);
        if (set.size > 2048) set.delete(set.values().next().value);
      }
    }

    // Fighting 3: hitting a Stunned enemy boosts attacker's base Agility by +100% (2s window).
    if (ready(p, 'fighting', 3) && ctx.stunned) {
      ps(p).fightAgiUntil = time + 2;
    }

    if (e.hp <= 0 || e.dead) return;

    // Normal 3: consume mark on trigger, else 20% chance to mark (infinite duration).
    if (ready(p, 'normal', 3)) {
      if (ctx.normal) {
        s.normal = false;
        iconPop(e.x, e.y - (e.bodyH || 16), 'normal', 1.15, 45);
      } else if (Math.random() < 0.2) {
        if (!s.normal) iconPop(e.x, e.y - (e.bodyH || 16), 'normal', 0.85);
        s.normal = true;
      }
    }

    // Fire 3: 10% chance to apply Ember Seed (3s); re-applying detonates for massive AoE (does not re-seed).
    if (ready(p, 'fire', 3) && !a.noSeed && Math.random() < 0.1) {
      if (s.seed > 0) {
        s.seed = 0;
        area(e.x, e.y, 120, p, 'fire', avgAttack('fire') * value('fire', 'blast'), { typeBondDirect: true, noSeed: true });
      } else {
        s.seed = 3;
        iconPop(e.x, e.y - (e.bodyH || 16), 'fire', 0.9);
      }
    }

    // Water 3: 20% chance to soak for 5s.
    if (ready(p, 'water', 3) && Math.random() < 0.2) {
      if (!s.wet) iconPop(e.x, e.y - (e.bodyH || 16), 'water', 0.85);
      s.wet = 5;
    }

    // Grass 3: 20% chance to stack Parasite (5s, stacking does NOT refresh timer).
    if (ready(p, 'grass', 3) && !a.noParasite && Math.random() < 0.2) {
      if (s.parasite && s.parasite.left > 0) {
        s.parasite.n++;
        s.parasite.p = p;
      } else {
        if (!s.parasite) iconPop(e.x, e.y - (e.bodyH || 16), 'grass', 0.85);
        s.parasite = { n: 1, left: 5, p };
      }
    }

    // Electric 3: 20% chance to shock for 5s.
    if (ready(p, 'electric', 3) && Math.random() < 0.2) {
      if (!s.shock) iconPop(e.x, e.y - (e.bodyH || 16), 'electric', 0.85);
      s.shock = 5;
      s.shockOwner = p;
    }

    // Ice 3: 20% chance to apply Frost; at 3 stacks freeze for [1/2/3]s (extended by Ice 6).
    if (ready(p, 'ice', 3) && Math.random() < 0.2) {
      s.frost = (s.frost || 0) + 1;
      if (s.frost >= 3) {
        s.frost = 0;
        const dur = controlDuration('freeze', value('ice', 'freeze'));
        s.frozen = Math.max(s.frozen || 0, dur);
        e.freezeT = Math.max(e.freezeT || 0, dur);
        iconPop(e.x, e.y - (e.bodyH || 16), 'ice', 1.15, 40);
      }
    }

    // Fighting 3: 20% chance to stack Daze; at 5 stacks stun for [2/3/5]s.
    if (ready(p, 'fighting', 3) && Math.random() < 0.2) {
      s.stunStack = (s.stunStack || 0) + 1;
      if (s.stunStack >= 5) {
        s.stunStack = 0;
        const dur = controlDuration('stun', value('fighting', 'stun'));
        s.stun = Math.max(s.stun || 0, dur);
        e.classStunT = Math.max(e.classStunT || 0, dur);
        iconPop(e.x, e.y - (e.bodyH || 16), 'fighting', 1.15, 42);
      }
    }

    // Poison 3: 20% chance to stack Toxic (max 20 stacks, 5s).
    if (ready(p, 'poison', 3) && Math.random() < 0.2) {
      const old = s.poison;
      if (!s.poison) iconPop(e.x, e.y - (e.bodyH || 16), 'poison', 0.85);
      s.poison = {
        n: Math.min(20, (old && old.left > 0 ? old.n : 0) + 1),
        left: 5,
        tick: old && old.left > 0 ? old.tick : 1,
        p
      };
    }

    // Flying 3: 20% chance to apply Weightless (5s).
    if (ready(p, 'flying', 3) && Math.random() < 0.2) {
      if (!s.weightless) iconPop(e.x, e.y - (e.bodyH || 16), 'flying', 0.85);
      s.weightless = 5;
    }

    // Psychic 3/6: +1 mark (+2 at Psychic 6).
    if (ready(p, 'psychic', 3)) {
      if (!s.psychic) iconPop(e.x, e.y - (e.bodyH || 16), 'psychic', 0.85);
      s.psychic = (s.psychic || 0) + (state('psychic').tier >= 6 ? 2 : 1);
    }

    // Ghost 3: 20% chance to add Nightmare; at 5 stacks remove and Fear 5s.
    if (ready(p, 'ghost', 3) && Math.random() < 0.2) {
      s.nightmare = (s.nightmare || 0) + 1;
      if (s.nightmare >= 5) {
        s.nightmare = 0;
        const dur = controlDuration('fear', 5);
        s.fear = { left: dur, tick: 1, p };
        iconPop(e.x, e.y - (e.bodyH || 16), 'ghost', 1.2, 46);
      }
    }

    // Dark 3: 20% chance to stack Dark; at 3 stacks reset, pull large-area foes in, deal AoE damage.
    if (ready(p, 'dark', 3) && !a.noDark && Math.random() < 0.2) {
      s.dark = (s.dark || 0) + 1;
      if (s.dark >= 3) {
        s.dark = 0;
        const pullR = 240;
        const pulled = near(e.x, e.y, pullR);
        for (const foe of pulled) {
          if (foe === e || foe.dead) continue;
          const dx = e.x - foe.x, dy = e.y - foe.y;
          const d = Math.hypot(dx, dy);
          if (d > 24) {
            const pullFrac = (foe.boss || foe.legend) ? 0.25 : 0.72;
            const nx = foe.x + dx * pullFrac;
            const ny = foe.y + dy * pullFrac;
            if (!G.World?.overlapsSolid?.(nx, ny, foe.r || 12)) {
              foe.x = nx;
              foe.y = ny;
            }
          }
        }
        area(e.x, e.y, pullR, p, 'dark', avgAttack('dark') * value('dark', 'burst'), { typeBondDirect: true, noDark: true });
      }
    }
  }

  // Steel 3 Shield absorption (Stage 4 in player.hurt).
  function absorb(p, damage) {
    if (!active() || !p || !(damage > 0)) return damage;
    const cur = shields.get(p) || 0;
    if (!(cur > 0)) return damage;
    const absorbed = Math.min(cur, damage);
    const rem = cur - absorbed;
    if (rem > 0.5) shields.set(p, rem);
    else shields.delete(p);
    if (absorbed >= 1) {
      G.FX?.dmgText?.(p.x, p.y - (p.bodyH || 20) - 8, '-' + Math.round(absorbed), '#c6d8ec');
    }
    return Math.max(0, damage - absorbed);
  }

  // Ground 3: lose 1 Debris stack when an ally actually takes damage.
  function onDamage(p, n) {
    if (!active() || !(n > 0) || !team().includes(p)) return;
    if (groundChips > 0) {
      groundChips = Math.max(0, groundChips - 1);
      iconPop(p.x, p.y - (p.bodyH || 16), 'ground', 0.9);
    }
  }

  // Fairy 6: revive at 50% HP up to [1/2/3] times per battle.
  function rescue(p) {
    if (!active() || !p || p.hp > 0) return false;
    if (!tier2Eligible(p, 'fairy')) return false;
    const limit = Math.max(1, Math.floor(value('fairy', 'revives')));
    if (fairyRevivesUsed >= limit) return false;
    fairyRevivesUsed++;
    p.hp = Math.max(1, p.maxHp * 0.5);
    p.dead = false;
    p.invuln = Math.max(p.invuln || 0, 1.5);
    iconPop(p.x, p.y - (p.bodyH || 16), 'fairy', 1.45, 76);
    G.Audio?.sfx?.('heal');
    return true;
  }

  // Rock 6: destroying a map rock grants +[50%/100%/150%] Rock attack for 3s.
  function onRockDestroyed() {
    if (!active() || state('rock').tier < 6) return;
    rockAtkUntil = time + 3;
    const cap = captain();
    if (cap) iconPop(cap.x, cap.y - (cap.bodyH || 16), 'rock', 1.15, 50);
  }

  const block = () => false;
  const contact = () => {};

  function enemySpeed(e) {
    const s = e.typeBondState;
    if (!s) return 1;
    if (s.root > 0 || (s.fear && s.fear.left > 0) || s.stun > 0) return 0;
    const frostSlow = s.frost ? Math.max(0.25, 1 - 0.1 * s.frost) : 1;
    return s.wet > 0 ? frostSlow * Math.max(0.05, 1 - value('water', 'slow')) : frostSlow;
  }

  const enemyRate = e => {
    const s = e.typeBondState;
    return s && s.frost ? Math.max(0.25, 1 - 0.1 * s.frost) : 1;
  };

  function enemyTick(e, dt) {
    const s = e.typeBondState;
    if (!s || !active() || e.dead) return;
    if (s.seed > 0) s.seed = Math.max(0, s.seed - dt);
    if (s.wet > 0) s.wet = Math.max(0, s.wet - dt);
    if (s.shock > 0) s.shock = Math.max(0, s.shock - dt);
    if (s.frozen > 0) s.frozen = Math.max(0, s.frozen - dt);
    if (s.stun > 0) s.stun = Math.max(0, s.stun - dt);
    if (s.root > 0) s.root = Math.max(0, s.root - dt);
    if (s.weightless > 0) s.weightless = Math.max(0, s.weightless - dt);

    // Grass 3: Parasite countdown -> burst thorns & root on expiry (does not re-apply Parasite).
    if (s.parasite && s.parasite.left > 0) {
      s.parasite.left -= dt;
      if (s.parasite.left <= 0) {
        const par = s.parasite;
        s.parasite = null;
        const mult = value('grass', 'thorn') + 0.5 * par.n;
        const dmg = avgAttack('grass') * mult;
        const rootDur = controlDuration('root', 1.5);
        const burstR = 115;
        iconPop(e.x, e.y - (e.bodyH || 16), 'grass', 1.35, burstR);
        for (const foe of near(e.x, e.y, burstR)) {
          deal(foe, dmg, par.p, 'grass', { typeBondDirect: true, noParasite: true });
          if (!foe.dead) es(foe).root = Math.max(es(foe).root || 0, rootDur);
        }
      }
    }

    // Poison 3/6: Toxic DoT (frequency boosted by Poison 6).
    if (s.poison && s.poison.left > 0) {
      const d = s.poison;
      const step = Math.min(dt, d.left);
      const remaining = Math.max(0, d.left - dt);
      d.tick -= step * dotRate('poison');
      while (d.tick <= 1e-8 && !e.dead) {
        d.tick += 1;
        const amount = avgAttack('poison') * value('poison', 'dot') * d.n;
        deal(e, amount, d.p, 'poison', { typeBondDot: true, poisonDot: true, statusKind: 'poison' });
      }
      d.left = remaining;
      if (d.left <= 0) s.poison = null;
    }

    // Ghost 3: Fear drain (current HP %/s, -75% vs Boss; frequency boosted by Poison 6 >100).
    if (s.fear && s.fear.left > 0 && !e.dead) {
      const d = s.fear;
      const step = Math.min(dt, d.left);
      const remaining = Math.max(0, d.left - dt);
      d.tick -= step * dotRate('fear');
      while (d.tick <= 1e-8 && !e.dead) {
        d.tick += 1;
        const amount = e.hp * value('ghost', 'drain') * ((e.boss || e.legend) ? 0.25 : 1);
        deal(e, amount, d.p, 'ghost', { typeBondDot: true, typeBondFraction: true });
      }
      d.left = remaining;
      if (d.left <= 0) s.fear = null;
    }
  }

  function death(e) {
    if (!active() || e.typeBondDeathDone) return;
    e.typeBondDeathDone = true;
    const p = e.lastAttacker;

    // Dragon 3: accumulate permanent Dragon Roar stacks on KO.
    if (state('dragon').tier >= 3 && (!p || team().includes(p))) {
      dragonRoar++;
      if (dragonRoar % 50 === 0 && captain()) iconPop(captain().x, captain().y, 'dragon', 1.2, 66);
    }

    // Fairy 3: KO heals lowest-HP-ratio alive ally for [1%/2%/5%] max HP.
    if (p && belongs(p, 'fairy') && state('fairy').tier >= 3) {
      const target = alive().sort((a, b) => (a.hp / Math.max(1, a.maxHp)) - (b.hp / Math.max(1, b.maxHp)))[0];
      if (target) {
        target.heal(target.maxHp * value('fairy', 'heal'));
        iconPop(target.x, target.y - (target.bodyH || 16), 'fairy', 0.95);
      }
    }
  }

  function tick(dt) {
    if (!active() || !(dt > 0)) return;
    time += dt;
    for (let i = iconPops.length - 1; i >= 0; i--) {
      iconPops[i].t += dt;
      if (iconPops[i].t >= iconPops[i].dur) iconPops.splice(i, 1);
    }
    syncStats();

    // Rock 3: allies passing near map rocks automatically shatter them.
    if (state('rock').tier >= 3 && G.World?.propsInCircle && G.World?.breakProp) {
      for (const ally of alive()) {
        const props = G.World.propsInCircle(ally.x, ally.y, (ally.r || 14) + 22);
        for (const prop of props) {
          if (prop && prop.type === 'rock') G.World.breakProp(prop);
        }
      }
    }
  }

  function drawGround(ctx) {
    if (!active()) return;
    const cap = captain();
    const badges = [];
    if (groundChips > 0 && state('ground').tier >= 3) badges.push(['ground', groundChips]);
    if (cap && (shields.get(cap) || 0) > 0) badges.push(['steel', Math.round(shields.get(cap))]);
    if (time < rockAtkUntil && state('rock').tier >= 6) badges.push(['rock', Math.ceil(rockAtkUntil - time) + 's']);
    if (dragonRoar >= 50 && state('dragon').tier >= 3) badges.push(['dragon', Math.floor(dragonRoar / 50) + '%']);

    if (!badges.length) return;
    ctx.save();
    if (cap && badges.length) {
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff5d6';
      const startX = cap.x - badges.length * 16;
      const y = cap.y - (cap.bodyH || 24) - 42;
      badges.forEach(([type, lbl], i) => {
        const bx = startX + i * 34;
        G.Icons.draw(ctx, 'type:' + type, bx, y, 14);
        ctx.fillText(String(lbl), bx + 15, y + 11);
      });
    }
    ctx.restore();
  }

  // Render in world space above the actors. No random draws from the combat RNG.
  function burst(ctx, pop, k, calm) {
    const fire = pop.type === 'fire', pull = pop.type === 'dark';
    const color = fire ? '#ff561d' : pull ? '#955bf5' : G.U.TYPE_COLOR[pop.type] || '#fff';
    const light = fire ? '#ffdf65' : pull ? '#e7bcff' : '#f8ffff';
    const expand = 1 - Math.pow(1 - Math.min(1, k * 1.75), 3);
    const radius = pop.ringR * (pull ? 1 - 0.9 * k : 0.16 + 0.84 * expand);
    const tau = 2 * Math.PI;
    ctx.save();
    ctx.translate(pop.x, pop.y);
    const alpha = ctx.globalAlpha;
    const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    fill.addColorStop(0, fire ? '#fff3a0' : color);
    fill.addColorStop(0.7, color);
    fill.addColorStop(1, 'transparent');
    ctx.fillStyle = fill;
    ctx.globalAlpha = alpha * (fire ? 0.76 : 0.42) * (1 - k);
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    ctx.lineWidth = fire ? 8 : 5;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = light;
    ctx.stroke();
    if (!calm) {
      ctx.lineCap = 'round';
      const n = fire ? 16 : 9;
      for (let i = 0; i < n; i++) {
        ctx.rotate(tau / n + (fire ? 0.12 * Math.sin(i * 4) : 0));
        const d = radius * (0.62 + (i * 7 % 5) * 0.095);
        const size = Math.min(16, radius * 0.22) * (1 - k);
        if (fire) {
          const length = size * (2.4 + (i * 3 % 7) / 3);
          const base = d - length * 0.66;
          // A curling flame with a shorter incandescent core and a drifting ember.
          for (const core of [false, true]) {
            const w = size * (core ? 0.52 : 1.12), h = length * (core ? 0.67 : 1);
            ctx.fillStyle = core ? '#ffed83' : i % 2 ? '#ff8614' : '#ff4216';
            ctx.beginPath();
            ctx.moveTo(base, -w);
            ctx.quadraticCurveTo(base + h * 0.5, -w * 1.2, base + h, w * 0.45);
            ctx.quadraticCurveTo(base + h * 0.52, 0, base + h * 0.25, w * 1.1);
            ctx.bezierCurveTo(base - w, w, base - w, -w, base, -w);
            ctx.fill();
          }
          ctx.fillStyle = '#ffdf65';
          ctx.fillRect(base + length + k * 35, -size, 4, 4);
          continue;
        }
        ctx.strokeStyle = i % 2 ? light : '#fff';
        ctx.lineWidth = 2 + 2 * (1 - k);
        ctx.beginPath();
        ctx.moveTo(d - size * 1.6, 0);
        ctx.lineTo(d + size, pull ? size * 1.8 : 0);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawAir(ctx) {
    if (!active() || !iconPops.length) return;
    const calm = G.Settings?.get?.('calm');
    ctx.save();
    const alpha = ctx.globalAlpha * (calm ? 0.55 : 1);
    for (const pop of iconPops) {
      const k = pop.t / pop.dur;
      ctx.globalAlpha = alpha * Math.min(1, 2 * (1 - k));
      if (pop.ringR) burst(ctx, pop, k, calm);
      const sz = Math.round(19 * pop.scale * (1 + 0.16 * Math.sin(Math.PI * k)));
      const y = pop.y - (pop.ringR ? 24 : 8) - k * (calm ? 10 : 30);
      ctx.fillStyle = 'rgba(16,22,42,0.78)';
      ctx.beginPath();
      ctx.arc(pop.x, y, sz * 0.55, 0, 2 * Math.PI);
      ctx.fill();
      G.Icons.draw(ctx, 'type:' + pop.type, pop.x - sz / 2, y - sz / 2, sz);
    }
    ctx.restore();
  }

  function drawEnemy(ctx, e) {
    if (!active() || !e.typeBondState || e.dead) return;
    const s = e.typeBondState;
    const icons = [];
    if (s.normal) icons.push(['normal', '']);
    if (s.seed > 0) icons.push(['fire', '']);
    if (s.wet > 0) icons.push(['water', '']);
    if (s.parasite && s.parasite.left > 0) icons.push(['grass', s.parasite.n]);
    if (s.shock > 0) icons.push(['electric', '']);
    if (s.frost > 0 || s.frozen > 0) icons.push(['ice', s.frozen > 0 ? '' : s.frost]);
    if (s.stunStack > 0 || s.stun > 0) icons.push(['fighting', s.stun > 0 ? '' : s.stunStack]);
    if (s.poison && s.poison.left > 0) icons.push(['poison', s.poison.n]);
    if (s.weightless > 0) icons.push(['flying', '']);
    if (s.psychic > 0) icons.push(['psychic', s.psychic]);
    if (s.nightmare > 0 || (s.fear && s.fear.left > 0)) icons.push(['ghost', s.fear?.left > 0 ? '' : s.nightmare]);
    if (s.dark > 0) icons.push(['dark', s.dark]);
    if (s.root > 0 && !(s.parasite && s.parasite.left > 0)) icons.push(['grass', '']);
    if (!icons.length) return;
    ctx.save();
    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    icons.forEach(([type, n], i) => {
      const x = e.x - icons.length * 10 + i * 20;
      const y = e.y - e.bodyH - 43;
      G.Icons.draw(ctx, 'type:' + type, x, y, 12);
      if (n !== '' && n != null) ctx.fillText(String(n), x + 11, y + 11);
    });
    ctx.restore();
  }

  function snapshot() {
    return { time, nextCast, groundChips, dragonRoar, rockAtkUntil, fairyRevivesUsed, bug, hpAdded };
  }

  function restore(s) {
    if (!s) return;
    time = s.time || 0;
    nextCast = s.nextCast || 1;
    groundChips = s.groundChips || 0;
    dragonRoar = s.dragonRoar || 0;
    rockAtkUntil = s.rockAtkUntil || 0;
    fairyRevivesUsed = s.fairyRevivesUsed || 0;
    bug = s.bug || { stacks: 0, ascended: false, bonus: {}, inherited: {} };
    hpAdded = s.hpAdded || 0;
    hpOwner = G.Squad.actors()[0] || null;
    if (!active()) {
      if (hpOwner && hpAdded) {
        const ratio = hpOwner.hp / hpOwner.maxHp;
        hpOwner.maxHp = Math.max(1, hpOwner.maxHp - hpAdded);
        hpOwner.hp = hpOwner.dead ? 0 : hpOwner.maxHp * ratio;
      }
      hpAdded = 0;
      bug = { stacks: 0, ascended: false, bonus: {}, inherited: {} };
    }
    records = new WeakMap();
    shields = new WeakMap();
    iconPops = [];
    lastPopAt = new Map();
  }

  return {
    snapshot, restore, state, value, base, avgAttack, avgDefense, starWeightMult, participants,
    reset, beginStage, baseBonus, statBonus, statFactor,
    agility, agilityPct, agilityFlat, speed, regen, missingHpRegen, ppFlat,
    defense, defenseBonus, penetration, damageMultiplier, move, cast,
    beforeHit, afterHit, forceCrit, critBonus, knock, absorb, onDamage, rescue, onRockDestroyed,
    controlDuration, dotRate, block, contact, enemySpeed, enemyRate, enemyTick, death, tick,
    drawGround, drawAir, drawEnemy,
    immobile: e => {
      const s = e.typeBondState;
      return !!s && active() && (s.root > 0 || s.stun > 0 || (s.fear && s.fear.left > 0));
    },
    shieldOf: p => shields.get(p) || 0,
    get groundChips() { return groundChips; },
    get dragonRoar() { return dragonRoar; },
    get cluster() { return bug.stacks; },
    get ascended() { return bug.ascended; },
    get fairyRevivesUsed() { return fairyRevivesUsed; },
    get clock() { return time; }
  };
})();
