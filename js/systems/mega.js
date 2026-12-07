/* Mega Evolution (Captain-only): Mega Stone / 3★ Mega Permission talent, 6-pt battle energy, 30s Mega state. */
G.Mega = (() => {
  const LIST = (G.MEGA_FORMS || []).filter(f => f.available && f.basicComplete && G.MEGA_TYPES[f.id]);
  const BY = Object.fromEntries(LIST.map(f => [f.id, f]));
  const CAP = 6;
  const DURATION = 30;
  const HP = 1.5;
  const STAT_MUL = Object.freeze({
    hp: 1.5,
    atk: 1.5,
    spa: 1.5,
    defense: 1.5,
    spdef: 1.5,
    spd: 1.2,
    agility: 1.3,
    stamina: 1.3
  });
  const REGEN_PCT = 0.10;
  const SHOCKWAVE_RADIUS = 320;
  const SHOCKWAVE_KNOCK = 560;
  const SHOCKWAVE_STUN = 1.5;
  const SHOCKWAVE_BOSS_STUN = 0.9;
  const Z_RANGE_MULT = 1.5;
  const SHIELD_SHRED_MULT = 2.0;
  const MEGA_COLOR = '#7c6cff';

  const rootOf = dex => (G.MonProgression?.rootFor ? G.MonProgression.rootFor(+dex) : +dex);
  const matchesDex = (formDex, dex) => +formDex === +dex || (!!G.MonProgression?.rootFor && rootOf(formDex) === rootOf(dex));
  const isCaptain = p => !!(p && !p.isSquadMember);
  const active = p => !!(isCaptain(p) && p.megaState && p.megaState.left > 0);
  const hasAccess = p => !!(isCaptain(p) && p.megaState && BY[p.megaState.id]);
  const hasStone = p => !!(hasAccess(p) && p.megaState.fromStone);
  const currentDex = p => p.monStage || p.dex;
  const eligible = p => hasAccess(p);
  const itemXp = p => Math.max(1, Math.floor(p.xpNext * 0.25));
  const formsFor = dex => LIST.filter(f => f.dex === +dex);
  function familyFormsFor(dex) {
    const exact = formsFor(dex);
    return exact.length ? exact : LIST.filter(f => matchesDex(f.dex, dex));
  }
  const canGrantTalent = p => !!(isCaptain(p) && !hasAccess(p) && familyFormsFor(currentDex(p)).length > 0);
  const owns = (s, id) => !!(s && s.megaStones && s.megaStones[id] && BY[id]);
  const label = id => (G.MegaPreview?.label ? G.MegaPreview.label(BY[id]) : (BY[id] ? 'Mega ' + BY[id].name : 'Mega'));
  const statFactor = (p, key) => (active(p) ? (STAT_MUL[key] || 1) : 1);
  const zRangeFactor = p => (active(p) ? Z_RANGE_MULT : 1);
  const shieldShredFactor = p => (active(p) ? SHIELD_SHRED_MULT : 1);

  function equip(s, dex, id) {
    if (id && (!owns(s, id) || !matchesDex(BY[id].dex, dex))) return false;
    s.megaEquipped ||= {};
    s.megaEquipped[dex] = id || null;
    if (id) {
      s.zEquipped ||= {};
      s.zEquipped[dex] = null;
      s.activeEquipped ||= {};
      s.activeEquipped[dex] = null;
    }
    return true;
  }

  function grant(s, id) {
    if (!s || !BY[id]) return false;
    s.megaStones ||= {};
    if (s.megaStones[id]) return false;
    s.megaStones[id] = { at: Date.now() };
    return true;
  }

  function init(p, save) {
    if (!p || p.isSquadMember) {
      if (p) p.megaState = null;
      return;
    }
    const finalDex = p.ivDex || p.dex;
    // Preserve run-acquired Mega permission & energy across mid-run captain evolutions.
    if (p.megaState && BY[p.megaState.id] && matchesDex(BY[p.megaState.id].dex, finalDex)) {
      p.activeItem = null;
      return;
    }
    const id = save?.megaEquipped?.[finalDex];
    const valid = !!(id && owns(save, id) && matchesDex(BY[id].dex, finalDex));
    p.megaState = {
      id: valid ? id : null,
      fromStone: valid,
      fromTalent: false,
      energy: 0,
      left: 0,
      lastDailyDay: 0
    };
    if (p.megaState.id) p.activeItem = null;
  }

  function grantRunAccess(p, formId = null) {
    if (!isCaptain(p)) return false;
    const f = (formId && BY[formId]) || familyFormsFor(currentDex(p))[0];
    if (!f) return false;
    const keepEnergy = Math.max(0, Math.min(CAP, Math.floor(p.megaState?.energy || 0)));
    p.megaState = {
      id: f.id,
      fromStone: false,
      fromTalent: true,
      energy: keepEnergy,
      left: 0,
      lastDailyDay: 0
    };
    // Mega permission overrides the captain's carried item slot.
    p.activeItem = null;
    p.activeItemCd = 0;
    p.ppPotionReady = 0;
    return true;
  }

  function addEnergy(p, amount) {
    if (!hasAccess(p) || !(amount > 0)) return 0;
    const s = p.megaState;
    const before = s.energy;
    s.energy = Math.min(CAP, before + amount);
    return s.energy - before;
  }

  function onBattleClear(p, kind) {
    if (!hasAccess(p)) return 0;
    if (kind === 'battle') return addEnergy(p, 1);
    if (kind === 'elite') return addEnergy(p, 2);
    if (kind === 'boss' || kind === 'rift') return onBossDefeated(p);
    return 0;
  }

  function onBossDefeated(p) {
    if (!hasAccess(p)) return 0;
    const s = p.megaState;
    const gained = Math.max(0, CAP - s.energy);
    s.energy = CAP;
    return gained;
  }

  function onNewDay(p, day) {
    // Only equipping a Mega Stone grants +1 daily energy; Mega Permission talent alone does not.
    if (!hasStone(p) || !(day > 0)) return 0;
    const s = p.megaState;
    if (s.lastDailyDay === day) return 0;
    s.lastDailyDay = day;
    return addEnergy(p, 1);
  }

  function setVisual(p, id) {
    const f = BY[id];
    const dir = p.anim ? p.anim.dir : 0;
    const dex = currentDex(p);
    p.megaForm = id || null;
    p.spriteDex = id || dex;
    p.mon = id ? Object.assign({}, G.DEX_BY[dex], { types: G.MEGA_TYPES[id].slice() }) : G.DEX_BY[dex];
    if (G.Sprites?.Animator) {
      p.anim = new G.Sprites.Animator(p.spriteDex, 1, p.shiny && (!f || !!f.meta?.sh));
      p.anim.dir = dir;
    }
    if (G.Sprites?.bodyHeight) p.bodyH = G.Sprites.bodyHeight(p.spriteDex);
    G.Sprites?.preload?.([p.spriteDex], 8000, p.anim?.shiny);
    G.Projectiles?.clearOrbs?.(p);
  }

  function repel(p, ending = false) {
    if (!p || !G.EnemyMgr?.all) return 0;
    const r2 = SHOCKWAVE_RADIUS * SHOCKWAVE_RADIUS;
    let affected = 0;
    for (const e of G.EnemyMgr.all()) {
      if (e.dead || e.remote || G.U.dist2(e.x, e.y, p.x, p.y) > r2) continue;
      const [nx, ny] = G.U.norm(e.x - p.x || 1, e.y - p.y);
      // Mega activation & expiration shockwaves push even bosses and briefly stun foes.
      e.kx = (e.kx || 0) + nx * SHOCKWAVE_KNOCK;
      e.ky = (e.ky || 0) + ny * SHOCKWAVE_KNOCK;
      const stunDur = e.boss ? SHOCKWAVE_BOSS_STUN : SHOCKWAVE_STUN;
      e.classStunT = Math.max(e.classStunT || 0, stunDur);
      affected++;
    }
    G.FX?.ring?.(p.x, p.y, 14, SHOCKWAVE_RADIUS, ending ? '#60a5fa' : '#7c6cff', 0.55, 6);
    G.FX?.ring?.(p.x, p.y, 8, SHOCKWAVE_RADIUS * 0.68, '#93c5fd', 0.42, 4);
    G.FX?.burst?.(p.x, p.y - 10, '#818cf8', 18, 220);
    G.Camera?.kick?.(0.16);
    return affected;
  }

  function finish(p, silent = false) {
    if (!active(p)) return;
    p.megaState.left = 0;
    if (typeof p.syncMaxHp === 'function' && (p._syncedMaxHp == null || Math.abs(p.maxHp - p._syncedMaxHp) <= 1e-4)) {
      p.syncMaxHp(true);
    } else {
      p.maxHp /= HP;
      p.hp = Math.min(p.maxHp, p.hp / HP);
    }
    setVisual(p, null);
    if (!silent && !p.dead && G.Game?.state === 'playing') {
      repel(p, true);
      G.Audio?.sfx?.('hit', { kind: 'nova', type: 'psychic' });
    }
    if (p.dead && p.anim?.play) p.anim.play('Faint', { hold: true });
  }

  function tick(p, dt) {
    const s = p && p.megaState;
    if (!s || p.remote || !isCaptain(p) || !(dt > 0)) return;
    if (!active(p)) return;
    if (p.dead || dt >= s.left) {
      finish(p, !!p.dead);
      return;
    }
    s.left -= dt;
    // Regenerate 10% max HP per second while Mega Evolved.
    if (p.hp < p.maxHp) {
      const healAmt = Math.min(p.maxHp - p.hp, p.maxHp * REGEN_PCT * dt);
      p.hp += healAmt;
      G.LeaderAbilities?.healEvent?.(p, healAmt);
    }
    particles(p);
  }

  function onKill(p, id, enemy) {
    if (!p || p.dead) return;
    if (G.Coop?.active && p !== G.Game?.player) {
      if (G.Coop.megaKill) G.Coop.megaKill(p, id);
      return;
    }
    if (enemy?.boss && isCaptain(p) && hasAccess(p)) {
      onBossDefeated(p);
    }
  }

  function activate(p) {
    const s = p && p.megaState;
    if (!s || !eligible(p) || p.dead || p.remote || active(p) || s.energy < CAP || !G.Game || G.Game.state !== 'playing') return false;
    if (G.MegaPreview && p.megaForm) G.MegaPreview.restore(p);
    s.energy = 0;
    s.left = DURATION;
    if (typeof p.syncMaxHp === 'function' && (p._syncedMaxHp == null || Math.abs(p.maxHp - p._syncedMaxHp) <= 1e-4)) {
      p.syncMaxHp(true);
    } else {
      p.maxHp *= HP;
      p.hp *= HP;
    }
    setVisual(p, s.id);
    repel(p, false);
    G.Audio?.sfx?.('evolve');
    if (G.Coop?.active && !G.Coop.isHost) G.Coop.toHost(['mx', s.id]);
    return true;
  }

  function sync(p, id, left, stone) {
    if (p.remote) {
      p.megaState ||= { id: null, fromStone: false, fromTalent: false, energy: 0, left: 0, lastDailyDay: 0 };
      p.megaState.id = BY[stone] && matchesDex(BY[stone].dex, p.dex) ? stone : null;
      p.megaState.fromStone = !!p.megaState.id;
      if (p.megaState.id) p.activeItem = null;
    }
    const valid = BY[id] && matchesDex(BY[id].dex, p.dex) && Number.isFinite(left) && left > 0 && left <= DURATION;
    if (valid) {
      p.megaState ||= { id: null, fromStone: false, fromTalent: false, energy: 0, left: 0, lastDailyDay: 0 };
      p.megaState.id = id;
      p.megaState.left = left;
      if (p.megaState.id) p.activeItem = null;
      if (p.spriteDex !== id) setVisual(p, id);
    } else if (active(p)) {
      p.megaState.left = 0;
      setVisual(p, null);
    }
  }

  function move(p, m) {
    if (!active(p)) return m;
    return Object.assign({}, m, { megaFx: true });
  }

  // Double all positive skill-effect improvements granted by Captain Leader Abilities during Mega.
  function amplifyLeaderMove(p, m0, m1) {
    if (!active(p) || !m0 || !m1 || m1 === m0) return m1;
    const out = Object.assign({}, m1);
    const TAU = Math.PI * 2;
    for (const k of ['dmg', 'life', 'radius', 'width', 'size', 'speed', 'knock', 'dur', 'amount', 'arc']) {
      const a = Number(m0[k]), b = Number(m1[k]);
      if (!Number.isFinite(b)) continue;
      if (Number.isFinite(a) && a > 0 && b > a) {
        const gain = b / a - 1;
        out[k] = a * (1 + gain * 2);
        if (k === 'arc') out[k] = Math.min(TAU, out[k]);
      } else if ((!Number.isFinite(a) || a === 0) && b > 0 && k === 'knock') {
        out[k] = b * 2;
      }
    }
    for (const k of ['count', 'pierce', 'burn', 'poison', 'leaderBounce', 'durFlat']) {
      const a = Number(m0[k] || 0), b = Number(m1[k] || 0);
      if (b > a) {
        const val = a + (b - a) * 2;
        out[k] = k === 'count' ? Math.min(48, Math.round(val)) : val;
      }
    }
    if ((m1.slow || 0) > (m0.slow || 0)) {
      out.slow = Math.min(0.9, (m0.slow || 0) + ((m1.slow || 0) - (m0.slow || 0)) * 2);
    }
    for (const k of ['cd', 'delay', 'rate']) {
      const a = Number(m0[k]), b = Number(m1[k]);
      if (Number.isFinite(a) && a > 0 && Number.isFinite(b) && b > 0 && b < a) {
        const red = 1 - b / a;
        out[k] = a * Math.max(0.25, 1 - red * 2);
      }
    }
    if (Number.isFinite(m1.leaderReturn) && m1.leaderReturn > 1) {
      out.leaderReturn = 1 + (m1.leaderReturn - 1) * 2;
    }
    return out;
  }

  let leaderHooksInstalled = false;
  function installLeaderHooks() {
    const L = G.LeaderAbilities;
    if (!L || leaderHooksInstalled) return;
    leaderHooksInstalled = true;
    const capActive = p => isCaptain(p) && active(p);

    const origMove = L.move;
    if (typeof origMove === 'function') {
      L.move = (p, m) => {
        const res = origMove(p, m);
        return capActive(p) ? amplifyLeaderMove(p, m, res) : res;
      };
    }
    const origAgility = L.agility;
    if (typeof origAgility === 'function') {
      L.agility = (p, m) => {
        const v = origAgility(p, m);
        return capActive(p) && v > 1 ? 1 + (v - 1) * 2 : v;
      };
    }
    const origRate = L.rate;
    if (typeof origRate === 'function') {
      L.rate = (p, m) => {
        const v = origRate(p, m);
        return capActive(p) && v > 1 ? 1 + (v - 1) * 2 : v;
      };
    }
    const origCrit = L.crit;
    if (typeof origCrit === 'function') {
      L.crit = (p, m, e) => {
        const v = origCrit(p, m, e);
        return capActive(p) && v > 0 ? v * 2 : v;
      };
    }
    const origCritMul = L.critMultiplier;
    if (typeof origCritMul === 'function') {
      L.critMultiplier = (p, m) => {
        const v = origCritMul(p, m);
        return capActive(p) && v > 0 ? v * 2 : v;
      };
    }
    const origOutgoing = L.outgoing;
    if (typeof origOutgoing === 'function') {
      L.outgoing = (p, e, m) => {
        const v = origOutgoing(p, e, m);
        return capActive(p) && v > 1 ? 1 + (v - 1) * 2 : v;
      };
    }
  }

  // Stats already carry exact 150% atk/spa/def/spdef/hp, 120% spd, 130% agility/stamina.
  const cooldownRate = () => 1;
  const damage = () => 1;
  const buffStacks = (p, n) => n;
  const defense = p => (p && p.megaDashGuard > 0 ? 0.3 : 1);

  function award(id) {
    if (!BY[id]) return;
    const fresh = grant(G.DB.save, id);
    G.Game?.recordLoot?.(fresh ? 'stones' : 'duplicateStones', id, 1);
    G.DB.commit(true);
    G.UI.toast(G.T(fresh ? 'Megapiedra obtenida' : 'Megapiedra ya obtenida') + ': ' + label(id));
    const p = G.Game.player;
    if (p) {
      G.FX.dmgText(p.x, p.y - p.bodyH - 12, G.T('Megapiedra'), '#818cf8', true);
      G.FX.ring(p.x, p.y, 8, 90, '#7c6cff', 0.8, 5);
    }
  }

  function particles(p) {
    if (!active(p) || performance.now() < (p.megaFxAt || 0)) return;
    p.megaFxAt = performance.now() + 140;
    for (let i = 0; i < 4; i++) {
      G.FX?.px?.(p.x + G.U.rand(-20, 20), p.y - G.U.rand(4, 36), i % 2 ? '#60a5fa' : '#a855f7', { vy: -48, life: 0.36 });
    }
  }

  function snapshot(p) {
    if (!isCaptain(p) || !p.megaState || !BY[p.megaState.id]) return null;
    const s = p.megaState;
    return {
      id: s.id,
      fromStone: !!s.fromStone,
      fromTalent: !!s.fromTalent,
      energy: Math.max(0, Math.min(CAP, Math.floor(s.energy || 0))),
      lastDailyDay: Math.max(0, Math.floor(s.lastDailyDay || 0))
    };
  }

  function restore(p, data) {
    if (!isCaptain(p)) return;
    if (!data || !BY[data.id]) return;
    p.megaState = {
      id: data.id,
      fromStone: !!data.fromStone,
      fromTalent: !!data.fromTalent,
      energy: Math.max(0, Math.min(CAP, Math.floor(data.energy || 0))),
      left: 0,
      lastDailyDay: Math.max(0, Math.floor(data.lastDailyDay || 0))
    };
    p.activeItem = null;
    p.activeItemCd = 0;
  }

  function debugCharge(p) {
    if (!G.Dev || !G.Dev.canUse() || !eligible(p) || active(p)) return false;
    G.Game.debugMark();
    p.megaState.energy = CAP;
    return true;
  }

  return {
    LIST, BY, CAP, DURATION, HP, STAT_MUL, REGEN_PCT,
    SHOCKWAVE_RADIUS, SHOCKWAVE_KNOCK, SHOCKWAVE_STUN, SHOCKWAVE_BOSS_STUN,
    Z_RANGE_MULT, SHIELD_SHRED_MULT, MEGA_COLOR,
    matchesDex, formsFor, familyFormsFor, owns, label, equip, grant, init,
    grantRunAccess, canGrantTalent, active, hasAccess, hasStone, eligible, itemXp,
    statFactor, zRangeFactor, shieldShredFactor,
    addEnergy, onBattleClear, onBossDefeated, onNewDay,
    activate, finish, tick, onKill, repel, sync, move, amplifyLeaderMove, installLeaderHooks,
    cooldownRate, damage, buffStacks, defense, award, particles, snapshot, restore, debugCharge
  };
})();
