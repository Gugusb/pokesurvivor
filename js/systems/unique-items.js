/* Runtime mechanics engine for unique run items.
 * All percentage boosts merge into their corresponding base additive stat/skill buckets.
 */
G.UniqueItems = (() => {
  const states = new WeakMap();
  let battleSeq = 0;

  function owner(p) {
    if (!p) return null;
    if (G.Expedition?.active && G.Expedition.run?.captain) {
      const cap = G.Expedition.run.captain;
      if (p === cap || p.isSquadMember) return cap;
    }
    return p;
  }

  function has(p, id) {
    const o = owner(p);
    return !!(o && G.Items?.count(o, id) > 0);
  }

  const closeSkill=m=>m?.kind==='melee'||m?.kind==='dash';
  const closeActive=p=>p.activeGroup?.().some(closeSkill);
  const isCaptain = p => !!(p && !p.isSquadMember);
  const isSquad = p => !!(p && p.isSquadMember);

  function deployedPos(p) {
    if (!isSquad(p) || !G.Squad?.deployed) return { idx: -1, len: 0 };
    const list = G.Squad.deployed();
    return { idx: list.indexOf(p), len: list.length };
  }

  function state(p) {
    let s = states.get(p);
    if (!s || s.seq !== battleSeq) {
      s = {
        seq: battleSeq,
        meleeGuard: 0, meleeHealCd: 0, rescueUsed: false,
        guardianUsed: false,
        shield: 0,
        shieldT: 0,
        healDefT: 0,
        fullPpAgiT: 0,
        commandDmgT: 0,
        anchorDrT: 0,
        auraHealCd: 0,
        batonPpCd: 0
      };
      states.set(p, s);
    }
    return s;
  }

  function teamOf(p) {
    if (G.Squad?.active) {
      const actors = G.Squad.actors();
      if (actors.includes(p)) return actors;
    }
    return p ? [p] : [];
  }

  function grantShield(p, amount, dur) {
    if (!p || p.dead || !(amount > 0) || !(dur > 0)) return;
    const s = state(p);
    s.shield = Math.max(s.shield, amount);
    s.shieldT = Math.max(s.shieldT, dur);
  }

  function absorb(p, amount) {
    if (!p || !(amount > 0)) return amount;
    const s = state(p);
    if (!(s.shield > 0) || !(s.shieldT > 0)) return amount;
    const used = Math.min(s.shield, amount);
    s.shield -= used;
    if (s.shield <= 1e-6) { s.shield = 0; s.shieldT = 0; }
    return amount - used;
  }

  function beginBattle(actors = null) {
    battleSeq++;
    const list = Array.isArray(actors) && actors.length
      ? actors
      : (G.Squad?.active ? G.Squad.actors() : (G.Game?.player ? [G.Game.player] : []));
    for (const p of list) {
      if (!p) continue;
      state(p);
      if(has(p,'u_breach_plate')&&closeActive(p))grantShield(p,p.maxHp*.45,12);
      // A19: At battle start, all team Pokémon gain a 25% max HP shield for 15s.
      if (!p.dead && has(p, 'u_barrier_gen')) {
        grantShield(p, p.maxHp * 0.25, 15);
      }
    }
  }

  function tick(p, dt) {
    if (!p || !(dt > 0)) return;
    const s = state(p);
    if(s.meleeGuard>0)s.meleeGuard=Math.max(0,s.meleeGuard-dt);
    if(s.meleeHealCd>0)s.meleeHealCd=Math.max(0,s.meleeHealCd-dt);
    if (s.shieldT > 0) {
      s.shieldT = Math.max(0, s.shieldT - dt);
      if (s.shieldT <= 0) s.shield = 0;
    }
    if (s.healDefT > 0) s.healDefT = Math.max(0, s.healDefT - dt);
    if (s.fullPpAgiT > 0) s.fullPpAgiT = Math.max(0, s.fullPpAgiT - dt);
    if (s.commandDmgT > 0) s.commandDmgT = Math.max(0, s.commandDmgT - dt);
    if (s.anchorDrT > 0) s.anchorDrT = Math.max(0, s.anchorDrT - dt);
    if (s.auraHealCd > 0) s.auraHealCd = Math.max(0, s.auraHealCd - dt);
    if (s.batonPpCd > 0) s.batonPpCd = Math.max(0, s.batonPpCd - dt);
  }

  // ---------------- Part 1: Stat Buckets (A01–A24) ----------------
  function maxHpBonus(p) {
    let add = 0;
    if (isCaptain(p) && has(p, 'u_king_mirror')) add += 0.30; // A01
    if (isSquad(p) && has(p, 'u_behemoth_fruit')) add += 0.35; // A11
    return add;
  }

  let readingCaptainAtk = false;
  function attackFlat(p, key) {
    if (!isSquad(p) || readingCaptainAtk) return 0;
    const cap = owner(p);
    if (!cap || cap === p) return 0;
    if (key === 'atk' && has(p, 'u_marshal_banner')) {
      readingCaptainAtk = true;
      try { return cap.atk * 0.30; } finally { readingCaptainAtk = false; } // A02
    }
    if (key === 'spa' && has(p, 'u_psy_resonance_wand')) {
      readingCaptainAtk = true;
      try { return cap.spa * 0.30; } finally { readingCaptainAtk = false; } // A10
    }
    return 0;
  }

  function attackBonus(p) {
    let add = 0;
    if (p?.walking && has(p, 'u_tailwind_boots')) add += 0.20; // A13
    return add;
  }

  function defenseBonus(p) {
    let add = 0;
    if (isSquad(p) && has(p, 'u_rearguard_badge')) {
      const { idx, len } = deployedPos(p);
      if (idx >= 0 && idx >= Math.max(0, len - 3)) add += 0.50; // A03
    }
    if (state(p).healDefT > 0 && has(p, 'u_revival_dew')) add += 0.25; // A20
    return add;
  }

  function agilityBonus(p) {
    let add = 0;
    if (isSquad(p) && has(p, 'u_gale_whistle')) add += 0.30; // A04
    if (isCaptain(p) && has(p, 'u_captain_charm')) add += 0.40; // A14
    if (state(p).fullPpAgiT > 0 && has(p, 'u_quick_mag')) add += 0.35; // A22
    return add;
  }

  function staminaBonus(p) {
    return has(p, 'u_stamina_core') ? 0.45 : 0; // A15
  }

  function speedBonus(p) {
    return has(p, 'u_tailwind_boots') ? 0.35 : 0; // A13
  }

  function terrainSlowImmune(p) {
    return isCaptain(p) && has(p, 'u_iron_anchor_stone'); // A24
  }

  function drBonus(p) {
    let add = 0;
    if(state(p).meleeGuard>0)add+=.45;
    if(p.hp<p.maxHp*.5&&has(p,'u_last_stand')&&closeActive(p))add+=.60;
    if (has(p, 'u_vanguard_armor')) {
      if (isCaptain(p)) add += 0.40;
      else if (isSquad(p)) {
        const { idx } = deployedPos(p);
        if (idx >= 0 && idx < 2) add += 0.40; // A12
      }
    }
    if (isCaptain(p) && state(p).anchorDrT > 0 && has(p, 'u_iron_anchor_stone')) add += 0.60; // A24
    return add;
  }

  function flatRegenBonus(p) {
    return p && has(p, 'u_revival_dew') ? p.maxHp * 0.015 : 0; // A20
  }

  function maxPpMul(p) {
    return has(p, 'u_pp_tank') ? 1.5 : 1; // A05
  }

  function maxPpFlat(p, m) {
    let flat = 0;
    if (m?.kind === 'trail' && has(p, 'u_spill_bucket')) flat += 1; // S47
    if (m?.kind === 'nova' && has(p, 'u_nebula_sphere')) flat += 2; // S52
    return flat;
  }

  function reloadDelayFactor(p) {
    return has(p, 'u_quick_mag') ? 0.5 : 1; // A22
  }

  function onPpFull(p) {
    if (!p || p.dead || !has(p, 'u_quick_mag')) return;
    state(p).fullPpAgiT = Math.max(state(p).fullPpAgiT, 3); // A22
  }

  function critBonus(p, m) {
    let add = 0;
    if (has(p, 'u_precision_scope')) add += 0.20; // A16
    if (m && has(p, 'u_last_stand_crest') && G.MovePP) {
      const learned = p.moves?.find(x => x === m || x.id === m.id) || m;
      const pp = G.MovePP.state(p, learned);
      if (pp && (pp.current <= Math.max(1, pp.max * 0.2) + 1e-8)) add += 0.30; // A06
    }
    if (m?.kind === 'dash' && has(p, 'u_shock_spur')) add += 0.20; // S28
    return add;
  }

  function critDamage(p) {
    return has(p, 'u_rift_prism') ? 0.75 : 0; // A07
  }

  function penetration(p, e, attack) {
    let pen = 0;
    if (has(p, 'u_weather_compass') && G.Weather?.current?.kind) pen += 0.15; // A08
    if (attack?.kind === 'beam' && has(p, 'u_melt_core')) pen += 0.25; // S33
    return pen;
  }

  function outgoingBonus(p, e, attack) {
    const o = owner(p);
    const si = o?.specialItems;
    if (!si) return 0;
    let add = 0;
    if(si.u_swarm_scope&&e&&(attack?.kind==='mine'||attack?.kind==='turret')){
      let nearby=0;
      for(const other of G.EnemyMgr.queryCircle(e.x,e.y,100)){
        if(other!==e&&!other.dead&&++nearby>=2){add+=.50;break;}
      }
    }
    // A17: +35% final damage to enemies with any status condition.
    if (si.u_weakness_lens && e && (e.burn > 0 || e.poison > 0 || e.slowT > 0 || e.freezeT > 0 || e.classStunT > 0) && has(p, 'u_weakness_lens')) {
      add += 0.35;
    }
    // A23: Captain cast grants whole team +25% final damage for 3s.
    if (si.u_command_seal && state(o).commandDmgT > 0 && has(p, 'u_command_seal')) {
      add += 0.25;
    }
    // S15: Boomerang return hit deals extra +25% damage.
    if (si.u_serrated_edge && attack?.kind === 'boomerang' && attack?.leaderReturning && has(p, 'u_serrated_edge')) {
      add += 0.25;
    }
    // S57: Orbit tier-2 bond launch shots deal extra +50% damage.
    if (si.u_orbit_catapult && attack?.bondOrbitShot && has(p, 'u_orbit_catapult')) {
      add += 0.50;
    }
    return add;
  }

  function shieldShredFactor(p) {
    return has(p, 'u_shield_breaker') ? 1.6 : 1; // A18
  }

  // ---------------- Cooldown Speed (Base Additive Bucket) ----------------
  const KIND_CD_ITEMS = {
    projectile: ['u_rapid_trigger', 0.35], // S03
    cone:       ['u_turbo_blower', 0.35],  // S10
    boomerang:  ['u_dual_quiver', 0.25],   // S16
    melee:      ['u_combo_wrap', 0.35],    // S22
    dash:       ['u_nitro_boots', 0.40],   // S26
    beam:       ['u_super_cap', 0.35],     // S32
    chain:      ['u_hf_relay', 0.35],      // S37
    meteor:     ['u_astral_hourglass', 0.35], // S43
    trail:      ['u_slow_gel', 0.30],      // S46
    nova:       ['u_pulse_pacer', 0.35],   // S51
    aura:       ['u_hf_chime', 0.40],      // S55
    orbit:      ['u_turbo_gyro', 0.25],    // S61
    mine:       ['u_instant_trigger', 0.35], // S66
    buff:       ['u_resonance_baton', 0.35]  // S74
  };

  function cooldownSpeedBonus(p, m) {
    let add = 0;
    if (isCaptain(p) && has(p, 'u_captain_charm')) add += 0.20; // A14
    if (has(p, 'u_tactical_windup')) add += 0.25; // A21
    const pair = m?.kind ? KIND_CD_ITEMS[m.kind] : null;
    if (pair && has(p, pair[0])) add += pair[1];
    return add;
  }

  // ---------------- Part 2: Move Modifiers (B1 Damage & Range Pools) ----------------
  function move(p, m) {
    if (!p || !m) return m;
    let out = null;
    const patch = obj => { out = Object.assign(out || { ...m }, obj); };
    const k = m.kind;

    if (k === 'projectile') {
      if (has(p, 'u_pierce_arrow')) patch({ pierce: (out?.pierce ?? m.pierce | 0) + 2 }); // S01
      if (has(p, 'u_heavy_powder') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S02
      if (has(p, 'u_split_barrel')) patch({ count: Math.max(1, (out?.count ?? m.count) | 0) + 2 }); // S04
      if (has(p, 'u_long_tailfin') && (out?.life ?? m.life) > 0) patch({ life: (out?.life ?? m.life) * 1.6 }); // S05
      if (has(p, 'u_rail_accel') && (out?.speed ?? m.speed) > 0) patch({ speed: (out?.speed ?? m.speed) * 1.6 }); // S06
      if (has(p, 'u_giant_mold') && (out?.size ?? m.size) > 0) patch({ size: (out?.size ?? m.size) * 1.5 }); // S07
    } else if (k === 'cone') {
      if (has(p, 'u_wide_nozzle')) patch({ arc: Math.min(Math.PI * 2, (out?.arc ?? m.arc ?? 0.9) + Math.PI / 3) }); // S08
      if (has(p, 'u_blaze_canister') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S09
      if (has(p, 'u_multi_shower')) patch({ count: Math.max(2, (out?.count ?? m.count) | 0) + 4 }); // S11
      if (has(p, 'u_long_shroud') && (out?.life ?? m.life) > 0) patch({ life: (out?.life ?? m.life) * 1.5 }); // S12
      if (has(p, 'u_wind_buckshot')) {
        patch({ pierce: (out?.pierce ?? m.pierce | 0) + 2 });
        if ((out?.size ?? m.size) > 0) patch({ size: (out?.size ?? m.size) * 1.35 }); // S13
      }
    } else if (k === 'boomerang') {
      if (has(p, 'u_aero_wing') && (out?.speed ?? m.speed) > 0) patch({ speed: (out?.speed ?? m.speed) * 1.5 }); // S14
      if (has(p, 'u_serrated_edge') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S15
      if (has(p, 'u_dual_quiver')) patch({ count: Math.max(1, (out?.count ?? m.count) | 0) + 1 }); // S16
      if (has(p, 'u_long_tether') && (out?.radius ?? m.radius) > 0) patch({ radius: (out?.radius ?? m.radius) * 1.5 }); // S17
      if (has(p, 'u_heavy_flywheel') && (out?.size ?? m.size) > 0) patch({ size: (out?.size ?? m.size) * 1.5 }); // S18
    } else if (k === 'melee') {
      if (has(p, 'u_iron_gauntlet') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S20
      if (has(p, 'u_polearm_blade')) {
        if ((out?.radius ?? m.radius) > 0) patch({ radius: (out?.radius ?? m.radius) * 1.45 });
        patch({ arc: Math.min(Math.PI * 2, (out?.arc ?? m.arc ?? 1.4) + Math.PI / 4) }); // S21
      }
      if (has(p, 'u_vamp_fang')) patch({ knock: Math.max(12, (out?.knock ?? m.knock) || 0) * 1.5 }); // S23
    } else if (k === 'dash') {
      if (has(p, 'u_siege_horn') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S24
      if (has(p, 'u_dozer_blade')) {
        patch({ width: (out?.width ?? m.width ?? 34) * 1.6 });
        if ((out?.radius ?? m.radius) > 0) patch({ radius: (out?.radius ?? m.radius) * 1.3 }); // S25
      }
    } else if (k === 'beam') {
      if (has(p, 'u_beam_expander') && (out?.width ?? m.width) > 0) patch({ width: (out?.width ?? m.width) * 1.5 }); // S29
      if (has(p, 'u_focus_prism') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S30
      if (has(p, 'u_tele_mirror') && (out?.radius ?? m.radius) > 0) patch({ radius: (out?.radius ?? m.radius) * 1.5 }); // S31
      if (has(p, 'u_melt_core')) patch({ phaseWalls: true }); // S33
    } else if (k === 'chain') {
      if (has(p, 'u_multi_coil')) patch({ count: Math.max(1, (out?.count ?? m.count) | 0) + 3 }); // S34
      if (has(p, 'u_arc_rod') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S35
      if (has(p, 'u_lightning_rod') && (out?.radius ?? m.radius) > 0) patch({ radius: (out?.radius ?? m.radius) * 1.6 }); // S36
      if (has(p, 'u_numb_electrode')) patch({ noChainDecay: true }); // S38
    } else if (k === 'meteor') {
      if (has(p, 'u_star_shard') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S39
      if (has(p, 'u_shock_amp') && (out?.radius ?? m.radius) > 0) patch({ radius: (out?.radius ?? m.radius) * 1.5 }); // S40
      if (has(p, 'u_starfall_dial')) patch({ count: Math.max(1, (out?.count ?? m.count) | 0) + 2 }); // S41
      if (has(p, 'u_gravity_anchor')) patch({ delay: (out?.delay ?? m.delay ?? 1) * 0.65 }); // S42
    } else if (k === 'trail') {
      if (has(p, 'u_acid_solvent') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S45
      if (has(p, 'u_slow_gel')) patch({ dur: (out?.dur ?? m.dur ?? 3) * 1.75 }); // S46
      if (has(p, 'u_spill_bucket') && (out?.radius ?? m.radius) > 0) patch({ radius: (out?.radius ?? m.radius) * 1.5 }); // S47
    } else if (k === 'nova') {
      if (has(p, 'u_supernova_core') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S49
      if (has(p, 'u_starburst_core')) patch({ count: Math.max(1, (out?.count ?? m.count) | 0) + 2 }); // S50
      if (has(p, 'u_nebula_sphere') && (out?.radius ?? m.radius) > 0) patch({ radius: (out?.radius ?? m.radius) * 1.5 }); // S52
    } else if (k === 'aura') {
      if (has(p, 'u_echo_ring')) {
        if ((out?.radius ?? m.radius) > 0) patch({ radius: (out?.radius ?? m.radius) * 1.45 });
        patch({ extraAuraMarks: (out?.extraAuraMarks ?? m.extraAuraMarks ?? 0) + 2 }); // S53
      }
      if (has(p, 'u_flame_domain') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S54
    } else if (k === 'orbit') {
      if (has(p, 'u_satellite_core') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S58
      if (has(p, 'u_orbit_ring_plus')) patch({ count: Math.max(1, (out?.count ?? m.count) | 0) + 2 }); // S59
      if (has(p, 'u_wide_orrery')) {
        if ((out?.radius ?? m.radius) > 0) patch({ radius: (out?.radius ?? m.radius) * 1.45 });
        if ((out?.size ?? m.size) > 0) patch({ size: (out?.size ?? m.size) * 1.35 }); // S60
      }
      if (has(p, 'u_turbo_gyro') && (out?.speed ?? m.speed) > 0) patch({ speed: (out?.speed ?? m.speed) * 1.6 }); // S61
    } else if (k === 'mine') {
      if(has(p,'u_tripwire'))patch({wideTrigger:true});
      if(has(p,'u_shard_belt'))patch({shardRing:true});
      if (has(p, 'u_he_mine_core') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S63
      if (has(p, 'u_cluster_pouch')) patch({ count: Math.max(1, (out?.count ?? m.count) | 0) + 2 }); // S64
      if (has(p, 'u_frag_casing')) {
        if ((out?.radius ?? m.radius) > 0) patch({ radius: (out?.radius ?? m.radius) * 1.5 });
        patch({ dur: (out?.dur ?? m.dur ?? 4) + 2, durFlat: (out?.durFlat || 0) + 2 }); // S65
      }
    } else if (k === 'turret') {
      if(has(p,'u_bore_tip'))patch({pierce:(m.pierce||0)+2});
      if(has(p,'u_shell_cap'))patch({shellSplash:true});
      if (has(p, 'u_heavy_barrel') && (out?.dmg ?? m.dmg) > 0) patch({ dmg: (out?.dmg ?? m.dmg) * 1.5 }); // S68
      if (has(p, 'u_rapid_belt')) patch({ rate: Math.max(0.08, (out?.rate ?? m.rate ?? 0.6) / 1.5) }); // S69
      if (has(p, 'u_sapper_kit')) {
        patch({ count: Math.max(1, (out?.count ?? m.count) | 0) + 1, dur: (out?.dur ?? m.dur ?? 6) * 1.5 }); // S70
      }
      if (has(p, 'u_twin_radar')) {
        patch({ range: (out?.range ?? m.range ?? 300) * 1.4, bondTargets: (out?.bondTargets ?? m.bondTargets ?? 1) + 1 }); // S71
      }
    } else if (k === 'buff') {
      if (has(p, 'u_potent_horn') && (out?.amount ?? m.amount) > 0) patch({ amount: (out?.amount ?? m.amount) * 1.5 }); // S72
      if (has(p, 'u_lasting_sachet')) {
        patch({ dur: (out?.dur ?? m.dur ?? 6) * 1.6, stacks: Math.max(1, (out?.stacks ?? m.stacks) | 0) + 2 }); // S73
      }
    }

    return out || m;
  }

  function dashGuardBonus(p) {
    return has(p, 'u_raid_aegis') ? 0.25 : 0; // S27
  }

  function onDashEnd(p) {
    if (!p || p.dead || !has(p, 'u_raid_aegis')) return;
    grantShield(p, p.maxHp * 0.10, 3); // S27
  }

  function mineArmFactor(p) {
    return has(p, 'u_instant_trigger') ? 0.5 : 1; // S66
  }

  function onCast(p, m) {
    if (!p || p.dead) return;
    if(closeSkill(m)&&has(p,'u_parry_wrap'))state(p).meleeGuard=2;
    // A23: Captain casts a skill -> whole team gains +25% final damage for 3s (refreshable).
    if (isCaptain(p) && has(p, 'u_command_seal')) {
      state(p).commandDmgT = 3;
    }
  }

  function onBuffApplied(caster, targets) {
    if (!caster || !has(caster, 'u_resonance_baton') || !G.MovePP) return; // S74
    for (const target of targets || []) {
      if (!target || target.dead || !target.moves?.length) continue;
      const s = state(target);
      if (s.batonPpCd > 0) continue;
      const needy = target.moves.filter(m => {
        const pp = G.MovePP.state(target, m);
        return pp && pp.current < pp.limit - 1e-8;
      });
      const pool = needy.length ? needy : target.moves;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      if (picked) {
        G.MovePP.add(target, [picked], 1);
        s.batonPpCd = 4;
      }
    }
  }

  function onHit(p, e, attack, dealt, crit) {
    if (!p || !e || !attack) return;
    const si = owner(p)?.specialItems;
    if (!si) return;
    const k = attack.kind;
    if (k === 'nova' || k === 'projectile' || k === 'cone' || k === 'beam' || k === 'meteor' || k === 'orbit' || k === 'turret' || k === 'buff') return;
    const suppress = G.Abilities?.suppressEffects?.(p);

    // S18: Boomerang heavy flywheel applies 25% slow (2s).
    if (k === 'boomerang' && !suppress && has(p, 'u_heavy_flywheel')) {
      e.applySlow?.(0.25, 2);
    }
    // S19: Melee crit has 10% chance to restore 1 PP to that move.
    if (k === 'melee' && crit && !p.remote && has(p, 'u_spirit_wristband') && Math.random() < 0.10) {
      const m = p.moves?.find(x => x.id === attack.id);
      if (m && G.MovePP) G.MovePP.add(p, [m], 1);
    }
    if(closeSkill(attack)&&dealt>0&&!p.dead&&!p.remote&&si.u_field_gauze&&state(p).meleeHealCd<=0){
      state(p).meleeHealCd=1;
      p.heal(8);
    }
    // S23: Melee 8% lifesteal.
    if (k === 'melee' && dealt > 0 && !p.dead && !p.remote && has(p, 'u_vamp_fang')) {
      if (!(G.LeaderHoenn?.has?.(p) && G.LeaderHoenn.f().noLeech)) {
        const amt = dealt * 0.08;
        p.heal(G.LeaderSinnoh?.leech?.(p, amt) ?? amt);
      }
    }
    // S28: Dash hit stuns for 0.6s (half on Boss).
    if (k === 'dash' && !suppress && has(p, 'u_shock_spur')) {
      const dur = e.boss ? 0.3 : 0.6;
      G.Enemy.control(e,'stun',dur);
    }
    // S38: Chain hit applies 20% slow (2s).
    if (k === 'chain' && !suppress && has(p, 'u_numb_electrode')) {
      e.applySlow?.(0.20, 2);
    }
    // S44: Trail hit applies 30% slow (2s).
    if (k === 'trail' && !suppress && has(p, 'u_slime_jar')) {
      e.applySlow?.(0.30, 2);
    }
    // S56: Aura hit applies 25% slow (1.5s) and heals 2% max HP (1s CD).
    if (k === 'aura' && has(p, 'u_siphon_censer')) {
      if (!suppress) e.applySlow?.(0.25, 1.5);
      const s = state(p);
      if (!p.dead && !p.remote && s.auraHealCd <= 0) {
        s.auraHealCd = 1;
        p.heal(p.maxHp * 0.02);
      }
    }
    // S62: Mine hit stuns 1s (half on Boss).
    if (k === 'mine' && !suppress && has(p, 'u_concussion_fuse')) {
      const dur = e.boss ? 0.5 : 1.0;
      G.Enemy.control(e,'stun',dur);
    }
  }

  function displayedDefSum(cap) {
    if (!cap) return 0;
    const b = cap.mon?.baseStats || {};
    const defMult = cap.defenseParts('defense').total;
    const spdefMult = cap.defenseParts('spdef').total;
    const defVal = b.def && cap.mon?.defense ? (b.def / cap.mon.defense) * defMult : defMult * 60;
    const spdefVal = b.spd && cap.mon?.spdef ? (b.spd / cap.mon.spdef) * spdefMult : spdefMult * 60;
    return defVal + spdefVal;
  }

  function afterHurt(p, hpLost) {
    if (!p || p.dead || !(hpLost > 0)) return;
    if(p.hp>0&&p.hp<p.maxHp*.35&&has(p,'u_second_wind')&&closeActive(p)&&!state(p).rescueUsed){
      state(p).rescueUsed=true;
      p.heal(p.maxHp*.20);
    }
    // A24: Captain gains +60% DR multiplier for 3s after taking damage.
    if (isCaptain(p) && has(p, 'u_iron_anchor_stone')) {
      state(p).anchorDrT = 3;
    }
    // A09: When a squad member drops below 50% HP, immediately heal 30% of captain's (Def + SpDef) (once per battle per Pokémon).
    if (isSquad(p) && p.hp > 0 && p.hp < p.maxHp * 0.5 && has(p, 'u_guardian_bell')) {
      const s = state(p);
      if (!s.guardianUsed) {
        s.guardianUsed = true;
        const cap = owner(p);
        const healAmt = displayedDefSum(cap) * 0.30;
        if (healAmt > 0) {
          p.heal(healAmt);
          G.FX?.ring?.(p.x, p.y, 6, p.r * 3, '#ffe08a', 0.4, 3);
        }
      }
    }
  }

  function onHealed(p, amount) {
    if (!p || p.dead || !(amount > 0)) return;
    // A20: When healed, gain +25% Def & SpDef for 5s.
    if (has(p, 'u_revival_dew')) {
      state(p).healDefT = Math.max(state(p).healDefT, 5);
    }
  }

  function onItemGained(p, id) {
    if (!p || !id) return;
    if (id === 'u_king_mirror' || id === 'u_behemoth_fruit') {
      for (const a of teamOf(p)) a?.syncMaxHp?.(true);
    }
    if (id === 'u_pp_tank' || id === 'u_spill_bucket' || id === 'u_nebula_sphere') {
      if (G.MovePP) for (const a of teamOf(p)) for (const m of a?.moves || []) G.MovePP.state(a, m);
    }
  }

  function bloomMarkBonus(p, m) {
    let add = 0;
    if (m?.kind === 'nova' && has(p, 'u_nova_accel_ring')) add += 0.40; // S48
    if (m?.kind === 'aura' && has(p, 'u_flame_domain')) add += 0.30; // S54
    return add;
  }

  function bloomSplashMul(p, m) {
    return m?.kind === 'nova' && has(p, 'u_nova_accel_ring') ? 1.5 : 1; // S48
  }

  function turretScatter(p) {
    return has(p, 'u_scatter_muzzle') && Math.random() < 0.20; // S67
  }

  return {
    owner, has, state, beginBattle, tick,
    grantShield, absorb,
    maxHpBonus, attackFlat, attackBonus, defenseBonus, agilityBonus, staminaBonus,
    speedBonus, terrainSlowImmune, drBonus, flatRegenBonus,
    maxPpMul, maxPpFlat, reloadDelayFactor, onPpFull,
    critBonus, critDamage, penetration, outgoingBonus, shieldShredFactor,
    cooldownSpeedBonus, move, dashGuardBonus, onDashEnd, mineArmFactor,
    bloomMarkBonus, bloomSplashMul,
    onCast, onBuffApplied, onHit, afterHurt, onHealed, onItemGained, turretScatter,
    displayedDefSum
  };
})();
