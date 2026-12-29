/* ============ combat.js — ejecución de movimientos y colisiones ============
 * All learned slots run in parallel; the selected slot uses full derived stats. Cada `kind` tiene aquí su
 * implementación. Todos los ataques dañan también los objetos destructibles
 * del escenario (rocas, cofres, hierba alta).
 *
 * Todo ocurre en el plano del suelo: (x, y) son pies / sombra.
 *
 * Cooperativo: cada ordenador ejecuta los ataques de SU jugador. Los de los
 * compañeros llegan por la red y se repiten como "fantasma" (ghostCast): se
 * ven igual, pero no hacen daño aquí (ya lo hizo su dueño).
 *
 * Lo que se queda en el mapa un rato (minas, meteoros que caen, torretas,
 * charcos del rastro) vive en `fields` y se actualiza/dibuja aquí.
 */
G.Combat = (() => {
  let ghost = false;
  let fields = [];
  let copyId=0;
  const moveColor = m => (m?.megaFx ? (G.Mega?.MEGA_COLOR || '#7c6cff') : (m?.bondColor || G.U.TYPE_COLOR[m?.type]));
  const METEOR_BASE_FALL = 0.75; // Base meteor windup (+50% over original 0.5s).
  const MINE_ARM_TIME = 2; // Deployed mines arm for 2s before they can detonate.
  const MINE_CARRIER_SPEED = 260;
  const MINE_CARRIER_LIFE = 1.0;

  // Unified move modifier pipeline:
  // - Area Strike (meteor/trail): all non-8-area-bond radius gains stack additively in one bucket.
  // - Non-area range (radius/width/size/life): G0(upgrade) + G1(evo) + G2(spec) + G5(talent) + G6(leader) stack additively; G3(squad bond) & G4(dragon type bond) multiply independently.
  // - Skill damage B1: base upgrades + super evo + A7 overclock + B4 leader move gains stack additively; B2 spec & B3 squad bonds multiply separately; <1 penalties multiply independently.
  const RANGE_KEYS = ['radius', 'width', 'size', 'life'];
  function resolveMove(pl, m, opts = null) {
    const isArea = m?.kind === 'meteor' || m?.kind === 'trail';
    const hasTracked = isArea && Number.isFinite(m.areaRadiusBase) && m.areaRadiusBase > 0 && Number.isFinite(m.areaRadiusBonus)
      && Math.abs((m.radius || 0) - Math.max(1, m.areaRadiusBase * Math.max(0.2, 1 + m.areaRadiusBonus))) < 1e-4;
    const baseR = isArea ? (hasTracked ? m.areaRadiusBase : m.radius) : null;
    let bonus = hasTracked ? m.areaRadiusBonus : 0;

    // Non-area range tracking per field (radius/width/size/life): G0+G1+G2+G5+G6 additive; G3 & G4 independent.
    const rangeState = {};
    for (const rk of RANGE_KEYS) {
      if (isArea && rk === 'radius') continue;
      if (!Number.isFinite(m?.[rk]) || !(m[rk] > 0)) continue;
      const minV = rk === 'life' ? 0.05 : 1;
      const tb = m.rangeBase?.[rk], ta = m.rangeBonus?.[rk], tp = m.rangePenalty?.[rk] ?? 1;
      const tracked = Number.isFinite(tb) && tb > 0 && Number.isFinite(ta)
        && Math.abs(m[rk] - Math.max(minV, tb * Math.max(0.2, 1 + ta) * tp)) < 1e-4;
      rangeState[rk] = {
        base: tracked ? tb : m[rk],
        bonus: tracked ? ta : 0,
        penalty: tracked ? tp : 1,
        extMul: 1,
        minV
      };
    }

    const hasDmg = Number.isFinite(m?.dmg) && m.dmg > 0;
    const hasDmgTracked = hasDmg && Number.isFinite(m.baseDmgBase) && m.baseDmgBase > 0 && Number.isFinite(m.baseDmgBonus)
      && Math.abs(m.dmg - (m.integerDamage
        ? Math.ceil(m.baseDmgBase * Math.max(0, 1 + m.baseDmgBonus) * (m.baseDmgPenalty ?? 1) - 1e-9)
        : m.baseDmgBase * Math.max(0, 1 + m.baseDmgBonus) * (m.baseDmgPenalty ?? 1))) < 1e-4;
    const baseDmg = hasDmg ? (hasDmgTracked ? m.baseDmgBase : m.dmg) : 0;
    let b1Bonus = hasDmgTracked ? m.baseDmgBonus : 0;
    let b1Penalty = hasDmgTracked ? (m.baseDmgPenalty ?? 1) : 1;
    let b23Mul = 1;

    const hasDur = Number.isFinite(m?.dur) && m.dur > 0;
    const hasDurTracked = hasDur && Number.isFinite(m.baseDurBase) && m.baseDurBase > 0 && Number.isFinite(m.baseDurBonus)
      && Math.abs(m.dur - Math.max(0.1, m.baseDurBase * Math.max(0.2, 1 + m.baseDurBonus) * (m.baseDurPenalty ?? 1))) < 1e-4;
    const baseDur = hasDur ? (hasDurTracked ? m.baseDurBase : m.dur) : 0;
    let durBonus = hasDurTracked ? m.baseDurBonus : 0;
    let durPenalty = hasDurTracked ? (m.baseDurPenalty ?? 1) : 1;
    let durExtMul = 1;
    let durFlat = 0;

    let cur = m;
    const ocBonus = hasDmg ? (m?.overclock || 0) * (G.EconomyConfig?.endless?.overclockDamagePerPurchase || 0) : 0;
    if (ocBonus > 0) {
      b1Bonus += ocBonus;
      cur = { ...cur, baseDmgBase: baseDmg, baseDmgBonus: b1Bonus, baseDmgPenalty: b1Penalty, dmg: baseDmg * Math.max(0, 1 + b1Bonus) * b1Penalty };
    }

    const step = (c, obj, dmgMode = 'keep', rangeMode = 'keep', durMode = rangeMode) => {
      if (!obj || typeof obj.move !== 'function') return c;
      const prevR = c.radius, prevDmg = c.dmg, prevDur = c.dur, prevDurFlat = c.durFlat || 0;
      const prevRange = {};
      for (const rk in rangeState) prevRange[rk] = c[rk];
      const next = obj.move(pl, c) || c;
      if (next === c) return c;
      let patched = null;
      if (isArea && baseR > 0 && prevR > 0 && Number.isFinite(next.radius) && Math.abs(next.radius - prevR) > 1e-9) {
        bonus += next.radius / prevR - 1;
        patched = Object.assign(patched || { ...next }, { areaRadiusBase: baseR, areaRadiusBonus: bonus, radius: Math.max(1, baseR * Math.max(0.2, 1 + bonus)) });
      }
      if (rangeMode === 'add' || rangeMode === 'ext') {
        for (const rk in rangeState) {
          const pv = prevRange[rk], nv = next[rk];
          if (!(pv > 0) || !Number.isFinite(nv) || Math.abs(nv - pv) <= 1e-9) continue;
          const rs = rangeState[rk];
          const ratio = nv / pv;
          if (rangeMode === 'ext') {
            rs.extMul *= ratio;
          } else {
            const zFullscreen = obj === G.LeaderAbilities && rk === 'radius' && (next.leaderZKind === 'petalDance' || next.leaderZKind === 'butterflyBeam') && nv >= 500;
            if (zFullscreen) {
              const curVal = Math.max(rs.minV, rs.base * Math.max(0.2, 1 + rs.bonus) * rs.penalty * rs.extMul);
              if (nv > curVal) {
                patched = Object.assign(patched || { ...next }, { [rk]: nv });
                continue;
              }
            }
            if (ratio <= 0) rs.penalty = 0;
            else if (ratio >= 1) rs.bonus += (ratio - 1);
            else rs.penalty *= ratio;
          }
          const val = Math.max(rs.minV, rs.base * Math.max(0.2, 1 + rs.bonus) * rs.penalty * rs.extMul);
          patched = Object.assign(patched || { ...next }, { [rk]: val });
        }
      }
      if (hasDur && (durMode === 'add' || durMode === 'ext') && prevDur > 0 && Number.isFinite(next.dur)) {
        const nextFlat = next.durFlat || 0;
        const deltaFlat = nextFlat - prevDurFlat;
        const nextScaled = next.dur - deltaFlat;
        if (Math.abs(deltaFlat) > 1e-9 || Math.abs(nextScaled - prevDur) > 1e-9) {
          if (Math.abs(deltaFlat) > 1e-9) durFlat += deltaFlat;
          if (Math.abs(nextScaled - prevDur) > 1e-9) {
            const ratio = nextScaled / prevDur;
            if (durMode === 'ext') {
              durExtMul *= ratio;
            } else {
              if (ratio <= 0) durPenalty = 0;
              else if (ratio >= 1) durBonus += (ratio - 1);
              else durPenalty *= ratio;
            }
          }
          const val = Math.max(0.1, baseDur * Math.max(0.2, 1 + durBonus) * durPenalty * durExtMul + durFlat);
          patched = Object.assign(patched || { ...next }, {
            baseDurBase: baseDur, baseDurBonus: durBonus, baseDurPenalty: durPenalty, dur: val
          });
        }
      }
      if (hasDmg && prevDmg > 0 && Number.isFinite(next.dmg) && Math.abs(next.dmg - prevDmg) > 1e-9) {
        const ratio = next.dmg / prevDmg;
        if (dmgMode === 'b23') {
          b23Mul *= ratio;
        } else if (dmgMode === 'b1') {
          if (ratio <= 0) b1Penalty = 0;
          else if (ratio >= 1) b1Bonus += (ratio - 1);
          else b1Penalty *= ratio;
          patched = Object.assign(patched || { ...next }, {
            baseDmgBase: baseDmg, baseDmgBonus: b1Bonus, baseDmgPenalty: b1Penalty,
            dmg: baseDmg * Math.max(0, 1 + b1Bonus) * b1Penalty * b23Mul
          });
        }
      }
      return patched || next;
    };
    cur = step(cur, G.Specialization, 'b23', 'add');
    if (opts?.particles && G.Mega) G.Mega.particles(pl);
    cur = step(cur, G.Mega, 'keep', 'keep');
    cur = step(cur, G.SquadBonds, 'b23', 'ext');
    cur = step(cur, G.TypeBonds, 'keep', 'ext');
    cur = step(cur, G.SquadTraits, 'keep', 'keep');
    cur = step(cur, G.Abilities, 'keep', 'keep');
    cur = step(cur, G.TrainerTalents, 'keep', 'add');
    cur = step(cur, G.LeaderAbilities, 'b1', 'add');
    cur = step(cur, G.UniqueItems, 'b1', 'add');
    cur = step(cur, G.SpecialBonds, 'b1', 'add');
    // Flat body allowance after range modifiers, shared by previews, AI and hits.
    if (cur.kind === 'melee' && cur.radius > 0 && pl?.r > 14) {
      cur = { ...cur, radius: cur.radius + Math.min(12, (pl.r - 14) * 0.5) };
    }
    if (cur.integerDamage && cur.dmg > 0) cur = { ...cur, dmg: Math.ceil(cur.dmg - 1e-9) };
    return cur;
  }

  // ---------------- ejecutar el movimiento activo ----------------

  function tick(dt, pl, now) {
    // Deployment is independent of the cast cooldown, controls and PP.
    if(!pl.dead)for(const m of pl.moves){
      if(m.kind==='turret'&&!fields.some(f=>f.kind==='turret'&&f.owner===pl&&f.m.id===m.id&&!f.gone)){
        turret(pl,resolveMove(pl,m),false);
      }
    }
    if(G.MovePP)G.MovePP.tick(pl,dt);
    if (G.ZMoves) { const locked = G.ZMoves.busy(pl); G.ZMoves.tick(pl, dt); if (locked || G.ZMoves.busy(pl)) return; }
    if (pl.dead) return;
    if(G.SquadAssault&&!G.SquadAssault.canAttack(pl)){for(const m of pl.moves)m.t=Math.max(0,m.t-dt*rateFor(pl,m));return;}
    if (!G.Abilities.canCast(pl)) {
      for (const m of pl.moves) m.t = Math.max(0, m.t - dt * rateFor(pl,m));
      G.Projectiles.clearOrbs(pl); return;
    }
    const primary=pl.activeGroup();
    // Resolve the primary group first when sharing reserve PP or single-use effects.
    for(const m of [...primary,...pl.moves.filter(m=>!primary.includes(m))])tickMove(dt,pl,m,now);
  }

  // Cooldown Speed system:
  // Final CD = baseCd / cooldownSpeed
  // cooldownSpeed = agilityMul * baseMul(1 + additive base gains) * penaltyMul(independent debuffs) * otherMul(metronome etc.)
  function cooldownSpeedParts(pl, m) {
    const agilityMul = 1 / Math.max(0.05, pl.agilityCooldownFor?.(m) || pl.agilityCooldown || 1);
    let baseAdd = m?.cdSpeedBonus || 0;
    let penaltyMul = m?.cdSpeedPenalty ?? 1;

    const cdMul = pl.cdMul ?? 1;
    if (cdMul > 0 && cdMul < 1) baseAdd += (1 - cdMul);
    else if (cdMul > 1) penaltyMul *= (1 / cdMul);

    const spec = G.Specialization?.stats(m);
    if (spec) {
      if (spec.cdSpeedBonus != null) {
        baseAdd += spec.cdSpeedBonus;
        penaltyMul *= (spec.cdSpeedPenalty ?? 1);
      } else if (spec.cooldown != null && spec.cooldown !== 1) {
        if (spec.cooldown < 1) baseAdd += (1 - spec.cooldown);
        else penaltyMul *= (1 / spec.cooldown);
      }
    }

    const traitCd = G.SquadTraits?.cooldown?.(pl) || 1;
    if (traitCd > 0 && traitCd < 1) baseAdd += (1 - traitCd);
    else if (traitCd > 1) penaltyMul *= (1 / traitCd);

    if (G.TrainerTalents?.cooldownSpeedBonus) {
      baseAdd += G.TrainerTalents.cooldownSpeedBonus(pl);
    } else if (G.TrainerTalents) {
      const tf = G.TrainerTalents.cooldownFactor?.(pl) ?? (1 / (G.TrainerTalents.rate?.(pl) || 1));
      if (tf > 0 && tf < 1) baseAdd += (1 - tf);
      else if (tf > 1) penaltyMul *= (1 / tf);
    }

    const leaderRate = G.LeaderAbilities?.rate?.(pl, m) || 1;
    if (leaderRate > 1) baseAdd += (leaderRate - 1);
    else if (leaderRate > 0 && leaderRate < 1) penaltyMul *= leaderRate;

    const abRate = G.Abilities?.cooldownRate?.(pl, m) || 1;
    if (abRate > 1) baseAdd += (abRate - 1);
    else if (abRate > 0 && abRate < 1) penaltyMul *= abRate;

    const megaRate = G.Mega?.cooldownRate?.(pl, m) || 1;
    if (megaRate > 1) baseAdd += (megaRate - 1);
    else if (megaRate > 0 && megaRate < 1) penaltyMul *= megaRate;

    const otherMul = G.Items?.cooldownSpeedFactor
      ? G.Items.cooldownSpeedFactor(pl)
      : (G.Items?.cooldownFactor ? 1 / Math.max(0.05, G.Items.cooldownFactor(pl) || 1) : 1);

    const baseMul = Math.max(0.05, 1 + baseAdd + (G.UniqueItems?.cooldownSpeedBonus?.(pl, m) || 0) + (G.SpecialBonds?.cooldownSpeedBonus?.(pl, m) || 0));
    const speed = Math.max(0.05, agilityMul * baseMul * Math.max(0.05, penaltyMul) * Math.max(0.05, otherMul));
    return { agilityMul, baseAdd, baseMul, penaltyMul, otherMul, speed };
  }
  const cooldownSpeed = (pl, m) => cooldownSpeedParts(pl, m).speed;
  const cooldownFactor = (pl, m) => 1 / cooldownSpeed(pl, m);
  const effectiveCooldown = (pl, m) => Math.max(0.05, (m?.baseCd ?? m?.cd ?? 0.5) / cooldownSpeed(pl, m));
  const rateFor = (pl, m) => cooldownSpeed(pl, m);
  function tickMove(dt, pl, m, now) {
    const cooldownRate = rateFor(pl,m);
    m.t -= dt * cooldownRate;
    if(m.kind==='beam'&&fields.some(f=>f.kind==='bondbeam'&&f.owner===pl&&f.source===m&&!f.gone))return;
    const wanted=!G.MoveControl||G.MoveControl.wants(pl,m);
    if(m.kind==='orbit'){
      let refill=false;
      if(!wanted&&!G.MoveControl.sustaining(pl,m)){for(const shot of G.Projectiles.all().filter(s=>s.orb&&s.owner===pl&&s.mid===m.id))G.Projectiles.remove(shot);m.t=Math.max(0,m.t);return;}
      // One PP sustains one cooldown cycle; no charge per frame or per orb hit.
      if(m.t<=0){
        if(G.MovePP&&!G.MovePP.consume(pl,m)){
          for(const shot of G.Projectiles.all().filter(s=>s.orb&&s.owner===pl&&s.mid===m.id))G.Projectiles.remove(shot);
          m.t=0;return;
        }
        m.t=Math.max(.05,(m.baseCd??m.cd))*G.Abilities.onCast(pl,m)*(G.SquadBonds?.sustain(pl,m)||1);
        m.typeCastId=G.TypeBonds?.cast(pl,m)||0;if(pl.dead)return;
        pl.cast(m);G.MoveControl?.cast(pl,m);G.Items?.onCast(pl,m);
        refill=true;extras(pl,m,Math.max(.05,m.t/cooldownRate));
      }
      orbit(pl,m,dt,now,false,refill);return;
    }
    if (m.t > 0||!wanted) return;
    // Los ataques que necesitan blanco esperan a tenerlo (no gastes animación al aire).
    const manual=G.Targeting?.manual(pl),leaderPreview=resolveMove(pl,m),castReach=G.SquadAssault?.controls(pl)?leaderPreview.radius||reach(leaderPreview):reach(leaderPreview),target=manual&&m.kind==='chain'?G.Targeting.forward(pl,castReach):pl.target;
    if (needsTarget(m) && !(manual&&m.kind!=='chain') && !(target && G.U.dist(pl.x, pl.y, target.x, target.y) <= castReach+(G.SquadAssault?.controls(pl)&&m.kind==='melee'?target.r||0:0))) {
      m.t = 0.05;
      return;
    }
    if(G.MovePP&&!G.MovePP.consume(pl,m)){m.t=0;return;}
    m.t = Math.max(0.05, (m.baseCd ?? m.cd)) * G.Abilities.onCast(pl, m);
    m.typeCastId=G.TypeBonds?.cast(pl,m)||0;if(pl.dead)return;
    G.MoveControl?.cast(pl,m);G.Items?.onCast(pl,m);
    // Snapshot this cast's real interval, including its one-time cooldown penalty.
    const castCooldown = Math.max(0.05, m.t / cooldownRate);
    perform(pl,m,castCooldown);
    extras(pl,m,castCooldown);
    m.castAt = performance.now();
  }
  function perform(pl,m,cd,secondary=false){
    const castMove=secondary?{...m,extraCast:true}:m;
    pl.cast(castMove);
    if(G.Coop.active)G.Coop.cast(pl,m,secondary?cd:0);
    run(pl,castMove,cd);
  }
  function extras(pl,m,cd){
    const q=G.Specialization?.stats(m);if(!q)return;
    if(q.double){const aim=pl.aim;pl.aim=aim+.12;perform(pl,m,cd,true);pl.aim=aim;}
    if(q.echo&&Math.random()<q.echo)fields.push({kind:'repeat',owner:pl,m:{...m},aim:pl.aim,t:0,wait:cd/2,cd});
  }

  function run(pl, m, castCooldown) {
    if(m.kind==='orbit'){fields.push({kind:'orbitcopy',owner:pl,m:{...m,orbitKey:m.id+':'+(++copyId)},ghost,t:0,life:Math.max(.05,castCooldown||m.cd)});return;}
    m = resolveMove(pl, m, { particles: true });
    switch (m.kind) {
      case 'projectile': fireProjectiles(pl, m); break;
      case 'melee':      melee(pl, m); break;
      case 'beam':       beam(pl, m); break;
      case 'nova':       nova(pl, m); break;
      case 'aura':       aura(pl, m); break;
      case 'buff':       buff(pl, m); break;
      case 'boomerang':  boomerang(pl, m); break;
      case 'chain':      chain(pl, m); break;
      case 'mine':       mines(pl, m); break;
      case 'meteor':     meteors(pl, m); break;
      case 'turret':     turret(pl, m); break;
      case 'dash':       dash(pl, m, castCooldown); if(G.Specialization?.stats(m).shock){const r=120,col=moveColor(m);G.FX.ring(pl.x,pl.y,8,r,col,.35,3);if(!ghost)blast({owner:pl,m,ghost:false,x:pl.x,y:pl.y,dmg:m.dmg*(pl.attackFor?pl.attackFor(m):pl.atk),col},r,.2);} break;
      case 'trail':      trailPatch(pl, m); break;
      case 'cone':       cone(pl, m); break;
    }
  }

  const TARGETED = ['melee', 'beam', 'projectile', 'boomerang', 'chain', 'meteor', 'dash', 'cone', 'nova'];
  function needsTarget(m) { return TARGETED.includes(m.kind); }
  function reach(m) {
    if (m.kind === 'melee') return m.radius + 30;
    if (m.kind === 'beam') return m.radius + 20;
    if (m.kind === 'boomerang') return m.radius + 40;
    if (m.kind === 'chain') return 280*(m.typeReachFactor||1);
    if (m.kind === 'meteor') return 340*(m.typeReachFactor||1)*(m.bondPlacement||1);
    if (m.kind === 'dash') return m.radius + 60;
    if (m.kind === 'cone') return m.speed * m.life + 30;
    if (m.kind === 'nova') return Math.max(320, (m.radius || 32) * 8) * (m.typeReachFactor || 1);
    if (m.kind === 'aura') return (m.radius || 360) + 20;
    return 520;
  }

  const ZERO_KNOCK_KINDS = new Set(['nova', 'chain', 'trail', 'buff']);
  const DEFAULT_KNOCK = { melee: 100, dash: 95, orbit: 72, meteor: 60, mine: 58, aura: 52, beam: 50, turret: 48, boomerang: 34, cone: 32, projectile: 30 };
  function moveKnock(m) {
    if (!m || ZERO_KNOCK_KINDS.has(m.kind)) return 0;
    const base = DEFAULT_KNOCK[m.kind] || 0;
    return (m.kind === 'melee' || m.kind === 'dash') ? Math.max(m.knock || 0, base) : base;
  }
  function payload(m) {
    return { burn: m.burn || 0, poison: m.poison || 0, slow: m.slow || 0, knock: moveKnock(m), mtype: m.type, moveKind: m.kind, moveId: m.id, damageClass:m.damageClass, evolved:!!m.evolved, phaseWalls:!!m.phaseWalls,leaderBounce:m.leaderBounce||0, specMove:m,homingTarget:m.homingTarget,sinnohSoul:!!m.sinnohSoul,bondPierceGrowth:m.bondPierceGrowth||0,bondRecall:!!m.bondRecall,bondDamageContributions:m.bondDamageContributions,visualScale:m.visualScale||m.bondVisualScale,zFx:!!m.zFx,bondScale:m.bondScale||1,typeCastId:m.typeCastId||0 };
  }

  /** Tabla de tipos × clima para un ataque de tipo `type` contra `e`. */
  function typeK(type, e, pl, m, leaderActive = null) {
    if (m?.sinnohZ && m.neutral) return 1;
    let k = G.Abilities.outgoingType(pl, type, e.types);
    const la = leaderActive == null ? !!(G.LeaderAbilities && G.LeaderAbilities.active()) : leaderActive;
    if (la) {
      const j = G.LeaderJohto?.typeFactor(pl, type, e, k) ?? k;
      const h = G.LeaderHoenn?.typeFactor(pl, type, e, j, m) ?? j;
      const s = G.LeaderSinnoh?.typeFactor(pl, type, e, h, m) ?? h;
      const last = G.LeaderUnova?.typeFactor(pl, type, e, s, m) ?? s;
      k = G.LeaderKalos?.clampType(pl, type, e, last) ?? last;
    }
    if (k > 0 && k < 1 && G.SquadBonds?.resistIgnore) {
      const ig = G.SquadBonds.resistIgnore(pl, m);
      if (ig > 0) k = 1 - (1 - k) * (1 - ig);
    }
    return k * G.Weather.mult(type);
  }

  function counterTackle(pl, attacker) {
    if (G.ZMoves && G.ZMoves.busy(pl)) return;
    const m = Object.assign(G.Moves.instance('tackle', 1), { extraCast: true }), aim = pl.aim;
    if (attacker) pl.aim = Math.atan2(attacker.y - pl.y, attacker.x - pl.x);
    try { pl.cast(m); if (G.Coop.active) G.Coop.cast(pl, m); run(pl, m); }
    finally { pl.aim = aim; }
  }

  function fireProjectiles(pl, m) {
    const col = moveColor(m);
    const vis = G.VFX.forMove(m);
    const n = Math.max(1, m.count | 0);
    const spread = m.spread || 0;
    for (let i = 0; i < n; i++) {
      const off = n === 1 ? 0 : (i / (n - 1) - 0.5) * spread * n;
      const a = pl.aim + off + G.U.rand(-0.03, 0.03);
      G.Projectiles.spawn(Object.assign({
        x: pl.x + Math.cos(a) * 3, y: pl.y + Math.sin(a) * 3,
        vx: Math.cos(a) * m.speed, vy: Math.sin(a) * m.speed,
        dmg: m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk), r: m.size, life: m.life,
        pierce: m.pierce | 0, color: col, homing: m.homing || 0,
        hits: new Set(), vis, ghost, owner: pl
      }, payload(m)));
    }
    G.FX.spark(pl.x + Math.cos(pl.aim) * pl.r, pl.y - G.LIFT + Math.sin(pl.aim) * pl.r,
               col, Math.cos(pl.aim), Math.sin(pl.aim), 3);
  }

  function bloomCaptain(fallback) {
    return G.Game?.st?.pl || (fallback && !fallback.isSquadMember ? fallback : null) || G.Squad?.actors?.()[0] || fallback;
  }

  function addBloomStacks(pl, target, count, col, vis, m, depth = 0) {
    if (!target || target.dead || !(count > 0)) return 0;
    const maxStacks = G.SquadBonds?.bloomMaxMarks ? G.SquadBonds.bloomMaxMarks(target) : (G.EconomyConfig?.classBonds?.bloom?.maxStacks || 10);
    let detonations = 0;
    for (let s = 0; s < count; s++) {
      if (target.dead) break;
      target.applyBloomMark?.(col, maxStacks, 12);
      if ((target.bloomMarks || 0) >= maxStacks) {
        target.consumeAllBloomMarks?.();
        detonations++;
        triggerBloomMark(pl, target, col, vis, m, depth);
      }
    }
    return detonations;
  }

  let bloomRecursionDepth = 0;
  function triggerBloomMark(pl, e, col, vis, m, depth = 0) {
    if (!e || bloomRecursionDepth >= 4) return 0;
    const cap = bloomCaptain(pl);
    if (!cap) return 0;
    bloomRecursionDepth++;
    try {
    const bc = G.EconomyConfig?.classBonds?.bloom || {};
    const baseRatio = G.SquadBonds?.bloomMarkRatio ? G.SquadBonds.bloomMarkRatio(cap, m) : (bc.baseMarkDamage ?? 3.0);
    const itemRatio = G.UniqueItems?.bloomMarkBonus ? G.UniqueItems.bloomMarkBonus(cap, m) : 0;
    const ratio = Math.max(0.1, baseRatio + itemRatio);
    const splashMul = G.UniqueItems?.bloomSplashMul ? G.UniqueItems.bloomSplashMul(cap, m) : 1;
    const splashR = (bc.splashRadius || 72) * splashMul;
    const atkSum = G.Enemy?.captainAttackSum
      ? G.Enemy.captainAttackSum(cap)
      : ((cap.atk || 0) + (cap.spa ?? cap.atk ?? 0)) * 60;
    const detDmg = atkSum * ratio;
    const detMove = { ...(m || { id: 'bloom-burst', kind: 'nova', type: 'fairy' }), bloomDetonate: true, statusKind: 'bloom' };
    const tier2 = !!(G.SquadBonds?.bloomTier2?.());
    let total = 0;
    if (detDmg > 0) {
      const onSplash = t => {
        if (t.dead) return;
        total += hit(cap, t, detDmg, col, t.x - e.x, t.y - e.y, 0, detMove);
      };
      if (G.EnemyMgr.forEachInCircle) G.EnemyMgr.forEachInCircle(e.x, e.y, splashR, onSplash);
      else for (const t of G.EnemyMgr.queryCircle(e.x, e.y, splashR)) onSplash(t);
    }
    G.FX.bloomBurst?.(e.x, e.y - (e.bodyH || 24) * 0.35, splashR, col, vis, tier2);
    if (tier2) {
      if (!e.dead) {
        const stunBase = bc.tier2StunSeconds ?? 2;
        const stunDur = stunBase * (e.boss ? (G.EconomyConfig?.classBonds?.bossStunFactor ?? 0.5) : 1);
        G.Enemy.control(e,'stun',stunDur);
      }
      if (depth < 3 && bloomRecursionDepth < 4) {
        const spreadR = bc.spreadRadius || 200;
        const spreadTotal = bc.tier2SpreadStacks || 6;
        const nearby = G.EnemyMgr.queryCircle(e.x, e.y, spreadR).filter(o => o !== e && !o.dead);
        if (nearby.length) {
          const arced = new Set();
          for (let k = 0; k < spreadTotal; k++) {
            const live = nearby.filter(o => !o.dead);
            if (!live.length) break;
            const chosen = live[Math.floor(Math.random() * live.length)];
            if (!arced.has(chosen.id)) {
              arced.add(chosen.id);
              G.FX.bloomArc?.(e.x, e.y - (e.bodyH || 24) * 0.35, chosen.x, chosen.y - (chosen.bodyH || 24) * 0.35, col);
            }
            addBloomStacks(cap, chosen, 1, col, vis, m, depth + 1);
          }
        }
      }
    }
    return total;
    } finally {
      bloomRecursionDepth = Math.max(0, bloomRecursionDepth - 1);
    }
  }

  function onEnemyBloomDeath(e, marks, col = '#ff8bc7') {
    if (!e || !(marks > 0) || bloomRecursionDepth >= 4) return 0;
    const cap = bloomCaptain(e.lastAttacker);
    if (!cap || !G.UniqueItems?.has?.(cap, 'u_bloom_seedpod')) return 0;
    const transfer = Math.ceil(marks / 2);
    if (!(transfer > 0)) return 0;
    const spreadR = G.EconomyConfig?.classBonds?.bloom?.spreadRadius || 200;
    const nearby = G.EnemyMgr.queryCircle(e.x, e.y, spreadR).filter(o => o !== e && !o.dead);
    if (!nearby.length) return 0;
    const arced = new Set();
    let applied = 0;
    const seedMove = { id: 'u_bloom_seedpod', kind: 'nova', type: 'fairy' };
    bloomRecursionDepth++;
    try {
      for (let k = 0; k < transfer; k++) {
        const live = nearby.filter(o => !o.dead);
        if (!live.length) break;
        const chosen = live[Math.floor(Math.random() * live.length)];
        if (!arced.has(chosen.id)) {
          arced.add(chosen.id);
          G.FX.bloomArc?.(e.x, e.y - (e.bodyH || 24) * 0.35, chosen.x, chosen.y - (chosen.bodyH || 24) * 0.35, col);
        }
        addBloomStacks(cap, chosen, 1, col, null, seedMove, bloomRecursionDepth);
        applied++;
      }
    } finally {
      bloomRecursionDepth = Math.max(0, bloomRecursionDepth - 1);
    }
    return applied;
  }

  function nova(pl, m) {
    const col = moveColor(m);
    const vis = G.VFX.forMove(m);
    if (m.zMove && m.speed > 0 && m.life > 0) {
      const n = Math.max(3, m.count | 0);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832 + G.U.rand(-0.06, 0.06);
        G.Projectiles.spawn(Object.assign({
          x: pl.x + Math.cos(a) * 3, y: pl.y + Math.sin(a) * 3,
          vx: Math.cos(a) * m.speed, vy: Math.sin(a) * m.speed,
          dmg: m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk), r: m.size, life: m.life,
          pierce: m.pierce | 0, color: col, homing: m.homing || 0,
          hits: new Set(), vis, ghost, owner: pl
        }, payload(m)));
      }
      G.FX.ring(pl.x, pl.y, pl.r, pl.r * 4, col, 0.3, 3);
      return;
    }
    const n = Math.max(1, m.count | 0);
    const maxR = Math.max(16, m.radius || 32);
    const searchR = reach(m);
    const manual = G.Targeting?.manual(pl);
    const front = e => Math.cos(Math.atan2(e.y - pl.y, e.x - pl.x) - pl.aim) >= 0.4;
    let pool = G.EnemyMgr.queryCircle(pl.x, pl.y, searchR).filter(e => !e.dead && (!manual || front(e)));
    if (!pool.length && manual) pool = G.EnemyMgr.queryCircle(pl.x, pl.y, searchR).filter(e => !e.dead);
    pool.sort((a, b) => G.U.dist2(pl.x, pl.y, a.x, a.y) - G.U.dist2(pl.x, pl.y, b.x, b.y));
    const chosen = pool.slice(0, n);
    const dmg = m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk);
    if (!chosen.length) {
      const tx = pl.x + Math.cos(pl.aim) * Math.min(120, maxR * 1.2);
      const ty = pl.y + Math.sin(pl.aim) * Math.min(120, maxR * 1.2);
      fields.push({
        kind: 'bloomwave', sub: 'nova', owner: pl, ghost, m, col, vis,
        x: tx, y: ty, primary: null, t: 0, dur: 0.34, maxR, curR: 10,
        hitSet: new Set(), hitList: [], markCap: 4, dmg, propDone: false
      });
      return;
    }
    for (const tg of chosen) {
      fields.push({
        kind: 'bloomwave', sub: 'nova', owner: pl, ghost, m, col, vis,
        x: tg.x, y: tg.y, primary: tg, t: 0, dur: 0.34, maxR, curR: 10,
        hitSet: new Set(), hitList: [], markCap: 4, dmg, propDone: false
      });
    }
  }

  function inArc(px, py, x, y, aim, half) {
    const a = Math.atan2(y - py, x - px);
    return Math.abs(((a - aim + Math.PI * 3) % 6.2832) - Math.PI) <= half;
  }

  function melee(pl, m) {
    const col = moveColor(m);
    const half = Math.min(m.arc, 6.2832) / 2;
    G.FX.slash(pl.x, pl.y - G.LIFT * 0.5, pl.aim, m.radius, m.arc, col, G.VFX.forMove(m));
    if (ghost) return;

    const near=G.EnemyMgr.queryCircle(pl.x,pl.y,m.radius).filter(e=>!e.dead);
    for (const e of near) {
      if (!inArc(pl.x, pl.y, e.x, e.y, pl.aim, half)) continue;
      hit(pl, e, m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk), col, e.x - pl.x, e.y - pl.y, moveKnock(m), m);
    }
    for (const p of G.World.propsInCircle(pl.x, pl.y, m.radius)) {
      if (inArc(pl.x, pl.y, p.x, p.y, pl.aim, half)) G.World.damageProp(p, m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk), col);
    }
  }

  function beam(pl, m,visualOnly=false) {
    if(m.bondSustain&&!m.bondPulse&&!ghost&&!visualOnly){
      const source=pl.moves.find(s=>s.id===m.id),target=pl.target;
      if(!source||!target||target.dead)return;
      fields.push({kind:'bondbeam',owner:pl,source,target,m:{...m},wait:.5});
      beam(pl,{...m,bondPulse:true,bondDamageKind:'beam',dmg:m.dmg*.5*m.bondScale});return;
    }
    const col = moveColor(m);
    const w = m.width;
    const ca = Math.cos(pl.aim), sa = Math.sin(pl.aim);

    // El rayo se corta en la primera pared.
    let len = m.radius;
    for (let d = 8; d < m.radius; d += 8) {
      if ((G.World.arenaContains&&!G.World.arenaContains(pl.x+ca*d,pl.y+sa*d,0))||(!m.phaseWalls&&G.World.isWall(pl.x + ca * d, pl.y + sa * d))) { len = d; break; }
    }
    G.FX.beam(pl.x, pl.y - G.LIFT, pl.aim, len, w, col, G.VFX.forMove(m));
    if (ghost||visualOnly) return;
    G.Camera.kick(0.08);

    const mx = pl.x + ca * len / 2, my = pl.y + sa * len / 2;
    const onBeam = (x, y, r) => {
      const px = x - pl.x, py = y - pl.y;
      const along = px * ca + py * sa;
      if (along < -r || along > len + r) return false;
      return Math.abs(-px * sa + py * ca) <= w / 2 + r;
    };
    let beamTargets=0;for (const e of G.EnemyMgr.queryCircle(mx, my, len / 2 + w).sort((a,b)=>G.U.dist2(pl.x,pl.y,a.x,a.y)-G.U.dist2(pl.x,pl.y,b.x,b.y))) {
      if (onBeam(e.x, e.y, e.r)) hit(pl, e, (1+Math.min(.4,beamTargets++*(m.leaderBeamRamp||0)))*m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk), col, ca, sa, moveKnock(m), m);
    }
    for (const p of G.World.propsInCircle(mx, my, len / 2 + w)) {
      if (onBeam(p.x, p.y, p.r)) G.World.damageProp(p, m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk), col);
    }
  }

  function aura(pl, m) {
    const col = moveColor(m);
    const vis = G.VFX.forMove(m);
    const maxR = Math.max(40, m.radius || 360);
    const markCap = Math.max(1, 6 + (m.extraAuraMarks || 0));
    fields.push({
      kind: 'bloomwave', sub: 'aura', owner: pl, ghost, m, col, vis,
      x: pl.x, y: pl.y, t: 0, dur: 0.56, maxR, curR: 16,
      hitSet: new Set(), hitList: [], markCap,
      dmg: m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk), healed: 0, propDone: false
    });
  }

  function buff(pl, m) {
    const squad=G.Squad?.active&&G.Squad.actors().includes(pl),targets=squad?G.Squad.buffTargets(pl):[pl];
    const col = moveColor(m);
    const vis = G.VFX.forMove(m);
    for(const target of targets){
      target.addBuff(m.stat,m.amount*(squad?.3:1)*(G.ExpeditionGrowth?.buffFactor(pl,m)||1),m.dur,m.stacks|0);
      G.FX.ring(target.x,target.y,target.r*2.4,target.r*1.1,col,.35,2.5);
      for (let i = 0; i < 3; i++) {
        G.FX.sp(vis.buff || 'arrow',vis.pal,target.x+G.U.rand(-target.r*1.4,target.r*1.4),target.y-G.U.rand(0,target.bodyH*.8),{vy:-70,life:.6});
      }
    }
    if(targets.length){G.UniqueItems?.onBuffApplied?.(pl,targets);G.Audio.sfx('hit',{kind:'buff',type:m.type});}
  }

  // ---------------- familias nuevas (2026-10-10) ----------------

  /** Bumerán: sale hacia el enemigo, se para y vuelve a ti golpeando a la ida y a la vuelta. */
  function boomerang(pl, m) {
    const col = moveColor(m), vis = G.VFX.forMove(m);
    const n = Math.max(1, m.count | 0), spread = m.spread || 0.5;
    const out = m.radius / m.speed;                       // segundos de ida
    for (let i = 0; i < n; i++) {
      const a = pl.aim + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread * Math.min(n, 3));
      G.Projectiles.spawn(Object.assign({
        x: pl.x, y: pl.y, vx: Math.cos(a) * m.speed, vy: Math.sin(a) * m.speed,
        dmg: m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk), r: m.size, life: out * 4 + 1.5, pierce: 999, color: col,
        hits: new Set(), vis, ghost, owner: pl, boom: out, bsp: m.speed * 1.1
      }, payload(m)));
    }
  }

  /** Cadena: golpea a un enemigo y salta a los siguientes más cercanos (cada salto, algo menos). */
  function chain(pl, m) {
    const col = moveColor(m), vis = G.VFX.forMove(m);
    let cur = G.Targeting&&(ghost||G.Targeting.manual(pl))?G.Targeting.forward(pl,reach(m)):pl.target && !pl.target.dead && pl.target.hurt ? pl.target : G.Projectiles.nearest(G.EnemyMgr.all(), pl.x, pl.y, reach(m));
    if (!cur) return;
    if(m.bondChain&&!ghost){
      const f={kind:'bondchain',owner:pl,m:{...m},target:cur,x:pl.x,y:pl.y-G.LIFT,k:1,done:new Set(),left:Math.max(1,m.count|0),wait:0,stepIdx:0,stepDur:.12};
      chainStep(f);if(f.left>0&&f.target){f.wait=.12;fields.push(f);}return;
    }
    let fx = pl.x, fy = pl.y - G.LIFT, k = 1;
    const done = new Set();
    const n = Math.max(1, m.count | 0);
    for (let i = 0; i < n && cur; i++) {
      done.add(cur.id);
      const tx = cur.x, ty = cur.y - cur.bodyH * 0.5;
      G.FX.chainArc(fx, fy, tx, ty, 'classic', { pal: vis.pal, color: col, jump: i });
      if (!ghost) {
        // Infortunio: más daño a quien ya sufre un estado.
        const hex = m.hex && (cur.burn > 0 || cur.poison > 0 || cur.slow > 0) ? m.hex : 1;
        hit(pl, cur, m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk) * k * hex, col, tx - fx, ty - fy, 0, m);
      }
      k *= m.leaderChainRamp?1+m.leaderChainRamp:(m.noChainDecay?1:.85);k=Math.min(k,1.4);
      fx = tx; fy = ty;
      let best = null, bd = m.radius * m.radius;
      for (const e of G.EnemyMgr.queryCircle(cur.x, cur.y, m.radius)) {
        if (done.has(e.id)) continue;
        const d = G.U.dist2(cur.x, cur.y, e.x, e.y);
        if (d < bd) { bd = d; best = e; }
      }
      cur = best;
    }
    if (!ghost) G.Camera.kick(0.05);
  }
  function chainStep(f){
    const {owner:pl,m}=f;let cur=f.target;
    if(cur&&(cur.dead||f.done.has(cur.id)))cur=G.EnemyMgr.queryCircle(cur.x,cur.y,m.radius).filter(e=>!e.dead&&!f.done.has(e.id)).sort((a,b)=>G.U.dist2(cur.x,cur.y,a.x,a.y)-G.U.dist2(cur.x,cur.y,b.x,b.y))[0];
    if(!cur){f.left=0;return;}
    const x=cur.x,y=cur.y-cur.bodyH*.5,col=moveColor(m);f.done.add(cur.id);
    f.stepIdx=(f.stepIdx||0)+1;G.FX.chainArc(f.x,f.y,x,y,'relay',{pal:G.VFX.forMove(m).pal,color:col,jump:f.stepIdx});
    const hex=m.hex&&(cur.burn>0||cur.poison>0||cur.slow>0)?m.hex:1;
    hit(pl,cur,m.dmg*(pl.attackFor?pl.attackFor(m):pl.atk)*f.k*hex,col,x-f.x,y-f.y,0,m);
    if(!G.Abilities.suppressEffects(pl)){if(cur.boss)cur.applySlow(.5,Math.min(.25,.1*m.bondScale));else cur.freezeT=Math.max(cur.freezeT||0,Math.min(.25,.1*m.bondScale));}
    f.x=x;f.y=y;f.k*=m.leaderChainRamp?1+m.leaderChainRamp:(m.noChainDecay?1:.85);f.k=Math.min(f.k,1.4);f.left--;f.target=G.EnemyMgr.queryCircle(cur.x,cur.y,m.radius).filter(e=>!e.dead&&!f.done.has(e.id)).sort((a,b)=>G.U.dist2(cur.x,cur.y,a.x,a.y)-G.U.dist2(cur.x,cur.y,b.x,b.y))[0]||null;
  }

  /** Minas: lanza un proyectil sin daño que al impactar o alcanzar su alcance máximo despliega las minas alrededor (2 s de activación). */
  function deployMines(pl, m, x, y, isGhost = false) {
    if (!pl || !m) return;
    const col = moveColor(m), vis = G.VFX.forMove(m);
    const n = Math.max(1, m.count | 0);
    const dmg = m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, d = n === 1 ? 0 : G.U.rand(14, 42);
      let mx = x + Math.cos(a) * d, my = y + Math.sin(a) * d * 0.8;
      if ((G.World.arenaContains && !G.World.arenaContains(mx, my, 8)) || (G.World.isFree && !G.World.isFree(mx, my, 8, true))) {
        mx = x; my = y;
      }
      fields.push({
        kind: 'mine', owner: pl, ghost: isGhost, m, col, vis, x: mx, y: my,
        t: 0, arm: MINE_ARM_TIME * (G.UniqueItems?.mineArmFactor?.(pl) ?? 1), life: m.dur || 4, leaderUses: m.leaderMineUses || 1,
        r: m.radius, dmg
      });
    }
    G.FX.ring(x, y, 6, 36, col, 0.25, 2);
    // Como mucho unas pocas por jugador: las más viejas se van.
    const mine = fields.filter(f => f.kind === 'mine' && f.owner === pl && f.m.id===m.id && !!f.m.extraCast===!!m.extraCast && !f.gone);
    for (const f of mine.slice(0, Math.max(0, mine.length - Math.min(G.EconomyConfig.classBonds.summon.maxPerMove,Math.floor((4+n*2)*(m.bondQuantity||1)))))) f.gone = true;
  }

  function mines(pl, m) {
    const col = moveColor(m), vis = G.VFX.forMove(m);
    const tg = (pl.target && !pl.target.dead) ? pl.target : G.Projectiles.nearest(G.EnemyMgr.all(), pl.x, pl.y, 420*(m.bondTargetRange||1));
    const a = tg ? Math.atan2(tg.cy() - pl.y, tg.x - pl.x) : pl.aim;
    const sp = MINE_CARRIER_SPEED;
    G.Projectiles.spawn(Object.assign({
      x: pl.x + Math.cos(a) * 6, y: pl.y + Math.sin(a) * 6,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      dmg: 0, r: 7, life: MINE_CARRIER_LIFE, pierce: 0, color: col,
      hits: new Set(), vis, ghost, owner: pl,
      mineCarrier: true, mineMove: m, mineGhost: ghost
    }, payload(m)));
  }

  /** Meteoros: caen del cielo sobre enemigos cercanos (la sombra avisa dónde). */
  function meteors(pl, m) {
    const col = moveColor(m), vis = G.VFX.forMove(m);
    const n = Math.max(1, m.count | 0);
    const manual=G.Targeting?.manual(pl),front=e=>Math.cos(Math.atan2(e.y-pl.y,e.x-pl.x)-pl.aim)>=.5;
    const near = G.EnemyMgr.queryCircle(pl.x, pl.y, reach(m)).filter(e => !e.dead&&(!manual||front(e)));
    G.U.shuffle ? G.U.shuffle(near) : near.sort(() => Math.random() - 0.5);
    for (let i = 0; i < n; i++) {
      const e = near[i];
      const x = e ? e.x + G.U.rand(-8, 8)*(m.bondPlacement||1) : pl.x + (manual?Math.cos(pl.aim)*180:0)+G.U.rand(manual?-45:-140,manual?45:140)*(m.bondPlacement||1);
      const y = e ? e.y + G.U.rand(-6, 6)*(m.bondPlacement||1) : pl.y + (manual?Math.sin(pl.aim)*180:0)+G.U.rand(manual?-45:-110,manual?45:110)*(m.bondPlacement||1);
      fields.push({ kind: 'meteor', owner: pl, ghost, m, col, vis, x, y, t: -i * 0.09, fall: METEOR_BASE_FALL*(m.delay||1)*(m.bondArea?G.EconomyConfig.classBonds.area.windupMultiplier:1), baseR:m.radius, r: m.radius, dmg: m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk) });
    }
  }

  /** Torreta: deja algo en el suelo que dispara solo un rato. */
  // Cache one pixel palette per sprite/type. Preserve ink, transparent edges and highlights.
  const mineSkins=[
    [696000,'ice','fairy','flying'],
    [696001,'fire','fighting','psychic'],
    [696006,'ground','rock','normal'],
    [696007,'grass','bug','electric'],
    [696009,'steel','water','poison'],
    [696012,'dark','dragon','ghost']
  ];
  const mineIds=new Map(mineSkins.flatMap(([id,...types])=>types.map(type=>[type,id])));
  const summonImages=new Map(),summonPalettes=new Map();
  if(typeof Image!=='undefined'){
    for(const id of [739688,739690,...mineSkins.map(row=>row[0])]){
      const img=new Image();
      img.src='assets/'+(id>=739688?'turrets':'mines')+'/'+id+'.png';
      summonImages.set(id,img);
    }
  }
  function summonSprite(id,type){
    const img=summonImages.get(id);
    if(!img?.naturalWidth)return null;
    const key=id+':'+type;
    if(summonPalettes.has(key))return summonPalettes.get(key);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=16;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(img,0,0);
    const frame=ctx.getImageData(0,0,16,16),data=frame.data;
    const rgb=(G.U.TYPE_COLOR[type]||'#b0a99f').slice(1).match(/../g).map(v=>parseInt(v,16));
    for(let i=0;i<data.length;i+=4){
      if(!data[i+3])continue;
      const light=(data[i]*.3+data[i+1]*.55+data[i+2]*.15);
      if(light<25)continue;
      const shade=Math.min(1,(light-20)/94),shine=Math.max(0,(light-114)/141);
      for(let c=0;c<3;c++){
        const tone=rgb[c]*shade+(255-rgb[c])*shine;
        data[i+c]=tone*.9+data[i+c]*.1;
      }
    }
    ctx.putImageData(frame,0,0);
    summonPalettes.set(key,canvas);
    return canvas;
  }

  function placeTurret(f){
    const cam=G.Camera,pl=f.owner;
    const cx=cam.x??pl.x,cy=cam.y??pl.y;
    const w=Math.max(0,(cam.w||320)-72),h=Math.max(0,(cam.h||240)-96);
    const nearby=fields.filter(o=>o!==f&&o.kind==='turret'&&!o.gone);
    // Prefer clear space across the whole visible playfield, including other owners' turrets.
    let best=-1;
    f.x=cx;f.y=cy;
    for(let i=0;i<40;i++){
      const x=cx+G.U.rand(-w/2,w/2),y=cy+G.U.rand(-h/2,h/2);
      if(G.World.isFree&&!G.World.isFree(x,y,16))continue;
      if(G.World.arenaContains&&!G.World.arenaContains(x,y,16))continue;
      let gap=G.U.dist2(x,y,pl.x,pl.y);
      for(const o of nearby)gap=Math.min(gap,G.U.dist2(x,y,o.x,o.y));
      if(gap>best){best=gap;f.x=x;f.y=y;}
      if(gap>=Math.min(190,Math.sqrt(w*h/(nearby.length+2))*.65)**2)break;
    }
    G.FX.ring(f.x,f.y,4,30,f.col,.3,2);
  }

  function turret(pl,m,cast=true) {
    const count=Math.min(G.EconomyConfig.classBonds.summon.maxPerMove,Math.floor(Math.max(1,m.count|0)*(m.bondQuantity||1)));
    const existing=fields.filter(f=>f.kind==='turret'&&f.owner===pl&&f.m.id===m.id&&!f.gone);
    const arena=G.World.arena;
    const half=arena?.shape==='rect'?Math.max(arena.halfW,arena.halfH)*G.World.TS:
      arena?.r?arena.r*G.World.TS:Math.max(G.Camera.w,G.Camera.h)/2;
    const dmg=m.dmg*(pl.attackFor?pl.attackFor(m):pl.atk);
    for(const f of existing.slice(count))f.gone=true;
    for(let i=0;i<count;i++){
      let f=existing[i];
      if(!f){
        f={kind:'turret',owner:pl,ghost,col:moveColor(m),vis:G.VFX.forMove(m),t:0,life:Infinity,shotT:.3,charges:0};
        fields.push(f);
        placeTurret(f);
      }else if(cast&&G.U.dist2(pl.x,pl.y,f.x,f.y)>half*half){
        G.FX.ring(f.x,f.y,30,4,f.col,.25,2);
        placeTurret(f);
      }
      f.m=m;f.dmg=dmg;
      if(cast)f.charges++;
    }
  }

  function fireTurret(f,angle,charged){
    const m=f.m,speed=m.speed||300;
    G.Projectiles.spawn({...payload(m),x:f.x,y:f.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
      dmg:f.dmg,r:m.size||6,life:m.bondTargetRange?Math.max(1.4,m.range/speed):1.4,pierce:charged?0:m.pierce|0,color:f.col,hits:new Set(),
      vis:f.vis,ghost:f.ghost,owner:f.owner,turretBlast:charged?80+(m.blastBonus||0):0});
  }

  function detonateTurret(p){
    G.Projectiles.remove(p);
    G.FX.ring(p.x,p.y,5,p.turretBlast,'#ffad35',.32,5);
    G.FX.ring(p.x,p.y,3,p.turretBlast*.82,'#fff4bb',.23,3);
    G.FX.burst(p.x,p.y-G.LIFT,p.color,14,160);
    blast({x:p.x,y:p.y,owner:p.owner,m:p.specMove,dmg:p.dmg,col:p.color,ghost:p.ghost},p.turretBlast,5);
  }

  /** Embestida: cruzas como un rayo hacia el enemigo y golpeas a todo lo del camino. */
  function dash(pl, m, castCooldown) {
    const col = moveColor(m), vis = G.VFX.forMove(m);
    const ca = Math.cos(pl.aim), sa = Math.sin(pl.aim);
    const sx = m.sinnohTeleport?(pl.sinnohState?.dashStartX??pl.x):pl.x, sy = m.sinnohTeleport?(pl.sinnohState?.dashStartY??pl.y):pl.y;
    let len = m.sinnohTeleport?Math.hypot(pl.x-sx,pl.y-sy):0;
    for (let d = 8; !m.sinnohTeleport&&d <= m.radius; d += 8) {
      const x=sx+ca*d,y=sy+sa*d;
      if(G.World.arenaContains&&!G.World.arenaContains(x,y,pl.r))break;
      const free=G.World.isFree(x,y,pl.r*.8,true);
      if(!free&&!m.phaseWalls)break;
      if(free||m.phaseWalls&&G.LeaderSinnoh?.has(pl))len=d;
    }
    // Estela: varias copias del golpe a lo largo del recorrido.
    for (let d = 0; d <= len; d += 22) G.FX.sp(vis.proj || 'streak', vis.pal, sx + ca * d, sy + sa * d - G.LIFT * 0.6, { life: 0.22, angle: pl.aim });
    G.FX.slash(sx + ca * len, sy + sa * len - G.LIFT * 0.5, pl.aim, m.width||34, 2.2, col, vis);
    if (ghost) return;
    pl.x = sx + ca * len; pl.y = sy + sa * len;
    if(!m.phaseWalls||!G.LeaderSinnoh?.has(pl))G.World.collide(pl);
    if (!G.Abilities.suppressEffects(pl)) {
      if (len > 0) { pl.grantDashGuard(castCooldown); G.UniqueItems?.onDashEnd?.(pl); }
      if (G.Mega && G.Mega.active(pl)) pl.megaDashGuard = 0.6;
    }
    G.LeaderJohto?.dashed(pl,m,sx,sy,castCooldown||m.cd);
    const w = m.width || 34;
    const mx = sx + ca * len / 2, my = sy + sa * len / 2;
    for (const e of G.EnemyMgr.queryCircle(mx, my, len / 2 + w)) {
      if (segDist2(sx, sy, pl.x, pl.y, e.x, e.y) <= (w / 2 + e.r) ** 2) hit(pl, e, m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk), col, ca, sa, moveKnock(m), m);
    }
    for (const p of G.World.propsInCircle(mx, my, len / 2 + w)) {
      if (segDist2(sx, sy, pl.x, pl.y, p.x, p.y) <= (w / 2 + p.r) ** 2) G.World.damageProp(p, m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk), col);
    }
    G.Camera.kick(0.12);
  }

  /** Rastro: vas dejando charcos que dañan a lo que pasa por encima. */
  function spawnTrailField(pl, m, x, y, isGhost = false) {
    const col = moveColor(m), vis = G.VFX.forMove(m);
    const windup=m.bondArea?G.EconomyConfig.classBonds.area.windupSeconds:0;
    const f = { kind: 'patch', owner: pl, ghost: isGhost, m, col, vis, x, y, t: 0, windup, life: (m.dur || 6)+windup, baseR:m.radius, r: m.radius,
                tick: windup > 0 ? 0 : 0.5, dmg: m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk) };
    fields.push(f);
    G.FX.ring(x, y, 8, m.radius, col, 0.25, 2.5);
    const mine = fields.filter(o => o.kind === 'patch' && o.owner === pl && o.m.id===m.id && !!o.m.extraCast===!!m.extraCast && !o.gone);
    for (const o of mine.slice(0, Math.max(0, mine.length - 18))) o.gone = true;
  }

  function trailPatch(pl, m) {
    const col = moveColor(m), vis = G.VFX.forMove(m);
    const tg = (pl.target && !pl.target.dead) ? pl.target : G.Projectiles.nearest(G.EnemyMgr.all(), pl.x, pl.y, 420);
    const a = tg ? Math.atan2(tg.cy() - pl.y, tg.x - pl.x) : pl.aim;
    const sp = 165;
    G.Projectiles.spawn(Object.assign({
      x: pl.x + Math.cos(a) * 6, y: pl.y + Math.sin(a) * 6,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      dmg: m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk),
      r: 7, life: 2.4, pierce: 0, color: col,
      hits: new Set(), vis, ghost, owner: pl,
      trailBurst: true, trailMove: m, trailGhost: ghost
    }, payload(m)));
  }

  /** Abanico corto: muchos disparos rápidos que no llegan lejos (aliento, chorro...). */
  function cone(pl, m) {
    const col = moveColor(m), vis = G.VFX.forMove(m);
    const n = Math.max(2, m.count | 0), arc = m.arc || 0.9;
    for (let i = 0; i < n; i++) {
      const a = pl.aim + (i / (n - 1) - 0.5) * arc + G.U.rand(-0.05, 0.05);
      const sp = m.speed * G.U.rand(0.85, 1.1);
      G.Projectiles.spawn(Object.assign({
        x: pl.x + Math.cos(a) * 4, y: pl.y + Math.sin(a) * 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        dmg: m.dmg * (pl.attackFor ? pl.attackFor(m) : pl.atk), r: m.size, life: m.life * G.U.rand(0.85, 1.05), pierce: m.pierce | 0, color: col,
        hits: new Set(), vis, ghost, owner: pl
      }, payload(m)));
    }
    G.FX.spark(pl.x + Math.cos(pl.aim) * pl.r, pl.y - G.LIFT + Math.sin(pl.aim) * pl.r, col, Math.cos(pl.aim), Math.sin(pl.aim), 5);
  }

  /** Daño de un campo (mina, meteoro, charco) a todo lo que hay en su círculo. */
  function blast(f, r, k = 1) {
    if (f.ghost) return;
    const pl = f.owner, m = f.m;
    const outer = m.shardRing && f.kind === 'mine' ? r + 55 : r;
    if (outer > r) G.FX.ring(f.x, f.y, r, outer, '#ffbc68', .32, 2);
    for (const e of G.EnemyMgr.queryCircle(f.x, f.y, outer)) {
      const dx=e.x-f.x, dy=e.y-f.y;
      const fringe=outer>r && dx*dx+dy*dy>(r+e.r)**2;
      hit(pl,e,f.dmg*k*(fringe ? .6 : 1),f.col,dx,dy,moveKnock(m),m);
    }
    for (const p of G.World.propsInCircle(f.x, f.y, r)) G.World.damageProp(p, f.dmg * k, f.col);
  }

  function updateFields(dt) {
    const pendingBloomMarks = [];
    for (let i = fields.length - 1; i >= 0; i--) {
      if (i >= fields.length) continue;
      const f = fields[i];
      if (!f) continue;
      if(f.kind==='bondbeam'){
        const {owner:pl,source,target,m}=f;
        if(f.gone||pl.dead||!G.Squad?.deployed().includes(pl)||!pl.moves.includes(source)||G.SquadBonds?.stats(pl,source).tier!==7||!G.Abilities.canCast(pl)||G.ZMoves?.busy(pl)||target.dead||G.U.dist2(pl.x,pl.y,target.x,target.y)>(m.radius+target.r)**2){fields.splice(i,1);continue;}
        const aim=pl.aim;pl.aim=Math.atan2(target.y-pl.y,target.x-pl.x);
        let blocked=false;for(let d=8;d<Math.hypot(target.x-pl.x,target.y-pl.y);d+=8)if((G.World.arenaContains&&!G.World.arenaContains(pl.x+Math.cos(pl.aim)*d,pl.y+Math.sin(pl.aim)*d,0))||(!m.phaseWalls&&G.World.isWall(pl.x+Math.cos(pl.aim)*d,pl.y+Math.sin(pl.aim)*d))){blocked=true;break;}
        if(blocked){pl.aim=aim;fields.splice(i,1);continue;}
        f.visual=(f.visual||0)-dt;if(f.visual<=0){beam(pl,{...m,bondPulse:true},true);f.visual=.1;}
        f.wait-=dt;
        while(f.wait<=0){
          if(!G.MovePP.spend(pl,source,2)){f.gone=true;break;}
          f.wait+=.5;beam(pl,{...m,bondPulse:true,dmg:m.dmg*.5*m.bondScale});
          if(target.dead){f.gone=true;break;}
        }
        pl.aim=aim;if(f.gone)fields.splice(i,1);continue;
      }
      if(f.kind==='bondchain'){
        if(f.owner.dead||!G.Squad?.deployed().includes(f.owner)){fields.splice(i,1);continue;}
        f.wait-=dt;while(f.wait<=0&&f.left>0&&f.target){chainStep(f);f.wait+=.12;}
        if(f.left<=0||!f.target)fields.splice(i,1);continue;
      }
      if(f.kind==='repeat'){
        if(f.owner.dead){fields.splice(i,1);continue;}
        if(G.ZMoves?.busy(f.owner))continue;
        f.t+=dt;if(f.t>=f.wait){fields.splice(i,1);const aim=f.owner.aim;f.owner.aim=f.aim;perform(f.owner,f.m,f.cd,true);f.owner.aim=aim;}continue;
      }
      f.t += dt;
      if(f.kind==='orbitcopy'){
        if(f.owner.dead||f.t>=f.life||G.ZMoves?.busy(f.owner)){for(const shot of G.Projectiles.all().filter(p=>p.orb&&p.owner===f.owner&&p.mid===f.m.orbitKey))G.Projectiles.remove(shot);fields.splice(i,1);continue;}
        orbit(f.owner,f.m,dt,f.t,f.ghost,!f.started);f.started=true;continue;
      }
      if (f.gone || !f.owner || (f.life && f.t >= f.life && f.kind !== 'mine')) { fields.splice(i, 1); continue; }
      if(f.m.bondArea){const t=f.kind==='meteor'?f.t/f.fall:(f.t-(f.windup||0))/(f.life-(f.windup||0));f.r=f.baseR*(1+(G.EconomyConfig.classBonds.area.maxRadiusMultiplier-1)*G.U.clamp(t,0,1));if(f.kind==='meteor')f.visualScale=f.r/f.baseR;}
      if (f.kind === 'mine') {
        const armed = f.t >= f.arm;
        const trig = armed && G.EnemyMgr.queryCircle(f.x, f.y, (f.m.wideTrigger ? 38 : 14)*(f.m.bondTargetRange||1)).length > 0;
        if (trig || f.t >= f.life) {
          G.FX.ring(f.x, f.y, 4, f.r, f.col, 0.3, 4);
          G.FX.burst(f.x, f.y - 6, f.col, 10, 150);
          if (G.Camera.sees(f.x, f.y, 40)) G.Audio.sfx('hit',{kind:f.m.kind,type:f.m.type});
          if(f.m.leaderParasite&&trig){for(const e of G.EnemyMgr.queryCircle(f.x,f.y,f.r))G.LeaderAbilities?.hit(f.owner,e,{...f.m,kind:'mine'},1,false,false);}else blast(f, f.r, trig || f.m.wideTrigger ? 1 : 0.5);
          if(trig&&f.leaderUses>1){f.leaderUses--;f.arm=f.t+1;}else fields.splice(i, 1);
        }
      } else if (f.kind === 'meteor') {
        if (f.t >= f.fall) {
          G.FX.ring(f.x, f.y, 4, f.r, f.col, 0.35, 4);
          G.FX.burst(f.x, f.y - 6, f.col, 12, 170);
          if (G.Camera.sees(f.x, f.y, 40)) { G.Audio.sfx('hit',{kind:f.m.kind,type:f.m.type}); G.Camera.kick(0.12); }
          blast(f, f.r);
          fields.splice(i, 1);
        }
      } else if (f.kind === 'turret') {
        if(f.owner.dead||(!f.ghost&&G.Squad?.active&&!G.Squad.actors().includes(f.owner))){
          fields.splice(i,1);continue;
        }
        f.shotT -= dt;
        if (f.shotT <= 0) {
          const m = f.m;
          const targets=G.EnemyMgr.queryCircle(f.x,f.y,m.range||300).filter(e=>!e.dead).sort((a,b)=>G.U.dist2(f.x,f.y,a.x,a.y)-G.U.dist2(f.x,f.y,b.x,b.y)).slice(0,m.bondTargets||1);
          f.shotT=targets.length?Math.max(G.Moves.MIN_TURRET_INTERVAL,m.rate||.6):.15;
          const charged=f.charges>0;
          if(targets.length){
            f.faceRight=targets[0].x>f.x;
            f.lastCharged=charged;
            if(charged)f.charges--;
          }
          for(const tg of targets){
            const a=Math.atan2(tg.y-f.y,tg.x-f.x);
            fireTurret(f,a,charged);
            if(G.UniqueItems?.turretScatter?.(f.owner)){
              for(const off of [-.36,-.18,0,.18,.36])fireTurret(f,a+off,charged);
            }
            f.kick=.12;
          }
        }
        if (f.kick > 0) f.kick -= dt;
      } else if (f.kind === 'patch') {
        if(f.t<(f.windup||0))continue;
        f.tick -= dt;
        if (f.tick <= 0) { f.tick = 0.5; blast(f, f.r); }
        if (f.vis.aura && Math.random() < dt * 3 && G.Camera.sees(f.x, f.y, 20)) {
          G.FX.sp(f.vis.aura, f.vis.pal, f.x + G.U.rand(-f.r, f.r) * 0.6, f.y - 4, { vy: -40, life: 0.4 });
        }
      } else if (f.kind === 'bloomwave') {
        const k = G.U.clamp(f.t / (f.dur || 0.4), 0, 1);
        f.curR = f.sub === 'aura'
          ? Math.max(16, f.maxR * (1 - Math.pow(1 - k, 2.2)))
          : Math.max(10, f.maxR * (1 - Math.pow(1 - k, 2.6)));
        const ending = f.t >= f.dur;
        if (!f.ghost) {
          const needScan = ending || !f.lastScanR || (f.curR - f.lastScanR >= 14) || (f.t - (f.scanT || 0) >= 0.05);
          if (needScan) {
            f.lastScanR = f.curR;
            f.scanT = f.t;
            const knock = moveKnock(f.m);
            const scanR = ending ? f.maxR : f.curR;
            const onHitEnemy = e => {
              if (e.dead || f.hitSet.has(e.id)) return;
              f.hitSet.add(e.id);
              hit(f.owner, e, f.dmg, f.col, e.x - f.x, e.y - f.y, knock, f.m);
              if (f.m.drain) f.healed += f.m.drain;
              if (!e.dead) f.hitList.push(e);
            };
            if (G.EnemyMgr.forEachInCircle) G.EnemyMgr.forEachInCircle(f.x, f.y, scanR, onHitEnemy);
            else for (const e of G.EnemyMgr.queryCircle(f.x, f.y, scanR)) onHitEnemy(e);
          }
          if (!f.propDone && k >= 0.7) {
            f.propDone = true;
            for (const p of G.World.propsInCircle(f.x, f.y, f.maxR)) G.World.damageProp(p, f.dmg, f.col);
          }
        }
        if (ending) {
          if (!f.ghost) {
            if (f.healed > 0) f.owner.heal(G.LeaderSinnoh?.leech(f.owner, Math.min(f.healed, 6)) ?? Math.min(f.healed, 6));
            const alive = (f.hitList || []).filter(e => !e.dead);
            if (f.sub === 'nova' && f.primary && !f.primary.dead) {
              const idx = alive.indexOf(f.primary);
              if (idx > 0) { alive.splice(idx, 1); alive.unshift(f.primary); }
              else if (idx < 0) alive.unshift(f.primary);
            }
            const capN = f.markCap || (f.sub === 'aura' ? 6 : 4);
            for (const e of alive.slice(0, capN)) {
              pendingBloomMarks.push([f.owner, e, 1, f.col, f.vis, f.m]);
            }
          }
          fields.splice(i, 1);
        }
      }
    }
    for (const [owner, target, stacks, col, vis, move] of pendingBloomMarks) {
      addBloomStacks(owner, target, stacks, col, vis, move, 0);
    }
  }

  /** Lo de los campos que va en el suelo (debajo de los Pokémon). */
  function drawGroundFields(ctx) {
    const now = performance.now() / 1000, dim = G.Settings?.get?.('dimSkillFx') ? 0.36 : 1; let bloomDrawn = 0;
    for (const f of fields) {
      if(['repeat','orbitcopy','bondbeam','bondchain'].includes(f.kind))continue;
      if (!G.Camera.sees(f.x, f.y, f.kind === 'bloomwave' ? (f.maxR || 480) + 24 : 60)) continue;
      ctx.save();
      if (f.kind === 'patch') {
        const a = Math.min(1, (f.life - f.t) * 2, f.t * 6);
        ctx.globalAlpha = 0.32 * a * dim;
        ctx.fillStyle = f.col;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r, f.r * 0.62, 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 0.5 * a * dim;
        ctx.strokeStyle = f.col; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * 0.8, f.r * 0.5, 0, 0, 6.2832); ctx.stroke();
      } else if (f.kind === 'mine') {
        const armed = f.t >= f.arm, blink = armed && Math.sin(now * 8 + f.x) > 0.3;
        const armFrac = f.arm > 0 ? Math.min(1, Math.max(0, f.t / f.arm)) : 1;
        ctx.globalAlpha = (armed ? 0.22 : 0.12) * dim;
        ctx.fillStyle = f.col;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * 0.45, f.r * 0.28, 0, 0, 6.2832); ctx.fill();
        if (!armed) {
          ctx.globalAlpha = 0.65 * dim;
          ctx.strokeStyle = f.col; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(f.x, f.y, 13, -Math.PI / 2, -Math.PI / 2 + 6.2832 * armFrac); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        const sprite=summonSprite(mineIds.get(f.m.type)||696006,f.m.type);
        const alpha=(armed?(blink?1:.78):.45)*dim;
        if(sprite){
          ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalAlpha=alpha;
          ctx.drawImage(sprite,Math.round(f.x)-12,Math.round(f.y)-16,24,24);
          ctx.restore();
        }else G.VFX.draw(ctx,f.vis.proj,f.vis.pal,f.x,f.y-4,{scale:1,alpha,frame:0});
      } else if (f.kind === 'meteor') {
        G.FX.drawMeteorShadow(ctx,f);
      } else if (f.kind === 'turret') {
        ctx.globalAlpha = 0.3 * dim;
        ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.ellipse(f.x, f.y, 11, 4.5, 0, 0, 6.2832); ctx.fill();
      } else if (f.kind === 'bloomwave') {
        if (++bloomDrawn > 12) { ctx.restore(); continue; }
        const k = G.U.clamp(f.t / (f.dur || 0.4), 0, 1);
        const fade = k < 0.15 ? (k / 0.15) : (1 - (k - 0.15) / 0.85);
        const rx = f.curR || 16, ry = rx * 0.66;
        const mainCol = f.col || '#ff8bc7';
        if (f.sub === 'nova') {
          ctx.globalAlpha = 0.16 * fade * dim;
          ctx.fillStyle = mainCol;
          ctx.beginPath(); ctx.ellipse(f.x, f.y, rx, ry, 0, 0, 6.2832); ctx.fill();
          ctx.globalAlpha = 0.85 * fade * dim;
          ctx.strokeStyle = mainCol;
          ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.ellipse(f.x, f.y, rx, ry, 0, 0, 6.2832); ctx.stroke();
        } else {
          ctx.globalAlpha = 0.78 * fade * dim;
          ctx.strokeStyle = mainCol;
          ctx.lineWidth = 2.8;
          ctx.beginPath(); ctx.ellipse(f.x, f.y, rx, ry, 0, 0, 6.2832); ctx.stroke();
          if (bloomDrawn <= 6) {
            ctx.globalAlpha = 0.42 * fade * dim;
            ctx.strokeStyle = '#fff7e8';
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.ellipse(f.x, f.y, rx * 0.94, ry * 0.94, 0, 0, 6.2832); ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }

  /** Lo de los campos que va por encima (meteoros cayendo, torretas). */
  function drawAirFields(ctx) {
    const now = performance.now() / 1000, dim = G.Settings?.get?.('dimSkillFx') ? 0.36 : 1;
    for (const f of fields) {
      if (f.kind === 'bondchain') {
        if (!f.target || f.target.dead) continue;
        const tx = f.target.x, ty = f.target.y - (f.target.bodyH || 16) * 0.5;
        if (!G.Camera.sees(tx, ty, 200) && !G.Camera.sees(f.x, f.y, 200)) continue;
        const dur = f.stepDur || 0.12;
        const u = G.U.clamp(1 - f.wait / dur, 0, 1);
        const iu = 1 - u;
        const len = Math.hypot(tx - f.x, ty - f.y);
        const lift = Math.min(44, Math.max(20, len * 0.26));
        const mx = (f.x + tx) * 0.5, my = (f.y + ty) * 0.5 - lift;
        const ox = iu * iu * f.x + 2 * iu * u * mx + u * u * tx;
        const oy = iu * iu * f.y + 2 * iu * u * my + u * u * ty;
        ctx.save();
        ctx.globalAlpha = 0.42 * dim;
        ctx.strokeStyle = '#ff77e9';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.quadraticCurveTo(mx, my, tx, ty);
        ctx.stroke();
        ctx.globalAlpha = 0.95 * dim;
        ctx.fillStyle = '#ff6ae6';
        ctx.beginPath(); ctx.arc(ox, oy, 6.2, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#fff3a8';
        ctx.beginPath(); ctx.arc(ox, oy, 3.4, 0, 6.2832); ctx.fill();
        const r = Math.max(10, (f.target.r || 12) * 0.95);
        ctx.translate(tx, ty);
        ctx.rotate(now * 6);
        ctx.globalAlpha = 0.82 * dim;
        ctx.strokeStyle = '#ffe570';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if(['repeat','orbitcopy','bondbeam'].includes(f.kind))continue;
      if (!G.Camera.sees(f.x, f.y, 200)) continue;
      if (f.kind === 'meteor' && f.t > 0) {
        G.FX.drawMeteor(ctx,f);
      } else if (f.kind === 'turret') {
        const fade = Math.min(1, (f.life - f.t) * 2, f.t * 5);
        const bob = Math.sin(now * 4 + f.x) * 2 - (f.kick > 0 ? 2 : 0);
        const powered=f.charges>0||(f.kick>0&&f.lastCharged);
        const img=summonSprite(powered?739690:739688,f.m.type);
        if(img){
          ctx.save();
          ctx.globalAlpha=fade*dim;
          ctx.imageSmoothingEnabled=false;
          ctx.translate(Math.round(f.x),Math.round(f.y));
          if(f.faceRight)ctx.scale(-1,1);
          if(powered){
            ctx.strokeStyle='#ffca46';ctx.lineWidth=2;
            ctx.beginPath();ctx.ellipse(0,-1,17,6,0,0,Math.PI*2);ctx.stroke();
          }
          ctx.drawImage(img,-16+Math.round((f.kick||0)*24),-30,32,32);
          ctx.restore();
        }else{
          G.VFX.draw(ctx,f.vis.proj,f.vis.pal,f.x,f.y-16+bob,{scale:1.5,alpha:fade*dim,frame:Math.floor(now*8)});
        }
      }
    }
  }

  function clearFields(owner) {
    fields = owner ? fields.filter(f => f.owner !== owner) : [];
    if (owner) { if ('lastPatch' in owner) owner.lastPatch = null; }
    else {
      const cap = G.Expedition?.run?.captain || G.Game?.player;
      if (cap && 'lastPatch' in cap) cap.lastPatch = null;
      for (const p of G.Squad?.roster || []) if (p && 'lastPatch' in p) p.lastPatch = null;
    }
  }

  function orbit(pl, m, dt, now, isGhost = false, refill = false) {
    const rehit=m.remoteRehit||Math.max(.12,(m.baseCd??m.cd)/rateFor(pl,m));
    m = resolveMove(pl, m);
    const col = moveColor(m);
    const want=Math.max(1,m.count|0),mid=m.orbitKey||m.id,conf=G.EconomyConfig.classBonds.orbit;
    const mine=p=>p.orb&&p.owner===pl&&p.mid===mid;
    let orbs=G.Projectiles.all().filter(mine);
    // Tier six replenishes a complete ring only on a successful cooldown/PP cast.
    // Detached shots belong to prior casts and never occupy replenishment slots.
    if(m.bondLaunch&&refill){for(const p of orbs)G.Projectiles.remove(p);orbs=[];}
    if(!m.bondLaunch||refill){
      const relayout=orbs.length!==want,anchor=m.orbitKey&&G.Projectiles.all().find(p=>p.orb&&p.owner===pl&&p.mid===m.id);
      const base=orbs[0]?.oa??(anchor?anchor.oa+.12:now*m.speed);
      for(const p of orbs.slice(want))G.Projectiles.remove(p);
      for(let i=orbs.length;i<want;i++)G.Projectiles.spawnOrb({owner:pl,ghost:isGhost,mid,orbitSlot:i,x:pl.x,y:pl.y,r:m.size,color:col,vis:G.VFX.forMove(m),dmg:m.dmg*(pl.attackFor?pl.attackFor(m):pl.atk),oa:base+i/want*Math.PI*2,orad:m.radius,ospeed:m.speed,rehit,...payload(m)});
      if(relayout)G.Projectiles.all().filter(mine).forEach((p,i)=>{p.oa=base+i/want*Math.PI*2;p.x=pl.x+Math.cos(p.oa)*m.radius;p.y=pl.y+Math.sin(p.oa)*m.radius*.7;});
    }
    const search=m.radius*conf.launchRangeMultiplier;
    const launchTargets=m.bondLaunch&&!isGhost?G.EnemyMgr.all().filter(e=>!e.dead&&G.U.dist2(pl.x,pl.y,e.x,e.y)<=search*search):[];
    for(const p of G.Projectiles.all().filter(mine)){
      Object.assign(p,payload(m));p.dmg=m.dmg*(pl.attackFor?pl.attackFor(m):pl.atk);p.orad=m.radius;p.ospeed=m.speed;p.rehit=rehit;p.r=m.size;p.color=col;p.vis=G.VFX.forMove(m);
      if(m.bondLaunch&&!isGhost){
        const target=G.Projectiles.nearest(launchTargets,p.x,p.y,Infinity);
        if(target){const a=Math.atan2(target.y-p.y,target.x-p.x),tangent=p.oa+Math.sign(p.ospeed||1)*Math.PI/2,offset=Math.atan2(Math.sin(tangent-a),Math.cos(tangent-a));Object.assign(p,{orb:false,bondOrbitShot:true,curveAim:a,curveOffset:offset,curveSeconds:conf.curveSeconds,curveSpeed:conf.launchSpeed,ignoreTerrain:true,homing:0,vx:Math.cos(a)*conf.launchSpeed,vy:Math.sin(a)*conf.launchSpeed,t:0,life:conf.flightSeconds,pierce:conf.launchPierce,hits:new Set(),phits:new Set(),dmg:p.dmg*conf.launchDamage,bondDamageContributions:[...(p.bondDamageContributions||[]),['orbit',conf.launchDamage]]});}
      }
    }

    // Animación de concentración de vez en cuando, para que se note vivo.
    if(isGhost){
      pl.orbCastT = (pl.orbCastT || 0) - dt;
      if (pl.orbCastT <= 0) { pl.orbCastT = 1.6; pl.cast({ ...m, cd: 1.6 }); }
    }
  }

  /** Repite el ataque de un compañero sólo para verlo (sin daño). */
  function ghostCast(pl, id, lvl, aim, evolved, orbitLife=0) {
    const def = G.Moves.BY_ID[id];
    if (!def || def.kind === 'orbit'&&!orbitLife) return;
    const m = G.Moves.instance(id, lvl);
    if (evolved) G.Moves.evolve(m);
    m.specializations=G.Specialization?.ids(G.Specialization.find(pl,id)).slice()||[];
    m.extraCast=orbitLife>0;
    pl.aim = aim;
    ghost = true;
    try {
      pl.cast(m);
      run(pl, m,orbitLife);
    } finally { ghost = false; }
  }

  /** Orbes de un compañero que tiene activo un movimiento de órbita (sólo visual). */
  function ghostOrbit(pl, dt, now) {
    if (G.ZMoves && G.ZMoves.busy(pl)) { G.Projectiles.clearOrbs(pl); return; }
    const list=pl.remoteOrbits??(pl.activeMove()?.kind==='orbit'?[pl.activeMove()]:[]),alive=pl.dead?[]:list;
    const ids=new Set(alive.map(m=>m.id));
    for(const shot of G.Projectiles.all().filter(p=>p.orb&&p.owner===pl&&!String(p.mid).includes(':')&&!ids.has(p.mid)))G.Projectiles.remove(shot);
    for(const m of alive)orbit(pl,{...m,specializations:G.Specialization?.ids(G.Specialization.find(pl,m.id))||[]},dt,now,true);
  }

  // Golpe crítico (Mejoras → Golpe Crítico): x1,5 de daño, número naranja y grande.
  const isCrit = (pl, m, e, leaderActive = null) => {
    if (ghost) return false;
    const la = leaderActive == null ? !!(G.LeaderAbilities && G.LeaderAbilities.active()) : leaderActive;
    const chance = Math.min(1,
      (G.TypeBonds?.moveCrit?.(e) || 0)
      + (pl.critChance || 0)
      + (la ? (G.LeaderAbilities.crit(pl, m, e) || 0) : 0)
      + (G.ExpeditionGrowth?.crit(pl) || 0)
      + (G.SquadTraits?.crit(pl) || 0)
      + (G.Items?.critBonus(pl) || 0)
      + (G.UniqueItems?.critBonus?.(pl, m, e) || 0)
      + (G.Specialization?.stats(m).crit || 0)
      + (G.FateEvents?.critBonus?.(pl) || 0)
    );
    return chance > 0 && Math.random() < chance;
  };
  const critMul = (pl, m, e, leaderActive = null) => {
    const la = leaderActive == null ? !!(G.LeaderAbilities && G.LeaderAbilities.active()) : leaderActive;
    const n = (
      G.Abilities.critMultiplier(pl)
      + (la ? (G.LeaderAbilities.critMultiplier(pl, m, e) || 0) : 0)
      + (G.ExpeditionGrowth?.critDamage(pl) || 0)
      + (G.Items?.critDamage(pl) || 0)
      + (G.UniqueItems?.critDamage?.(pl, m, e) || 0)
      + (G.SpecialBonds?.critDamageBonus?.(pl, m, e) || 0)
      + (G.Specialization?.stats(m).critDamage || 0)
      + (e ? G.TypeBonds?.critBonus(pl, e) || 0 : 0)
    ) * (m?.bondCritFactor || 1);
    return la ? (G.LeaderAlola?.finalCrit(pl, n) ?? n) : n;
  };
  function hit(pl, e, dmg, col, dx, dy, knock, m) {
    const la = !!(G.LeaderAbilities && G.LeaderAbilities.active());
    const k = typeK(m.type, e, pl, m, la);
    const crit = m.zCrit || G.TypeBonds?.forceCrit(pl, e) || isCrit(pl, m, e, la);
    dmg *= k * (crit ? critMul(pl, m, e, la) : 1);
    const atkInfo = { ...m, leaderCrit: crit, typeBondCritApplied: true };
    const dealt = e.hurt(dmg, col, dx, dy, knock, crit ? 'crit' : G.Types.label(G.Abilities.outgoingType(pl, m.type, e.types)), ghost ? null : pl, atkInfo) || 0;
    if (!ghost) pl.onDealt(dealt);
    pl.dmgDealt += dealt;
    if (m.burn) e.applyBurn(m.burn, pl, !!m.leaderGenerated);
    if (m.poison && Math.random() < 0.25) e.applyPoison(m.poison, pl, !!m.leaderGenerated);
    if (m.slow) e.applySlow(m.slow, m.zMove ? 2 : 1.2);
    if (m.leaderStun) { G.LeaderAbilities?._z.stun(e, m.leaderStun); }
    if (la && m.johtoExtendStun) G.LeaderJohto?.extendStun(e, m.johtoExtendStun);
    if (m.johtoSmash) e.shield = 0;
    if (!ghost) G.SquadBonds?.afterHit(pl, e, m, dealt);
  }

  // ---------------- colisiones ----------------

  /** Distancia² del punto (cx, cy) al segmento (ax, ay)-(bx, by). */
  function segDist2(ax, ay, bx, by, cx, cy) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((cx - ax) * dx + (cy - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + dx * t - cx, qy = ay + dy * t - cy;
    return qx * qx + qy * qy;
  }

  // Earliest swept-circle contact, so zero-pierce orbit shots hit the first body on their path.
  function contactTime(sx,sy,x,y,e,r){
    const dx=x-sx,dy=y-sy,fx=sx-e.x,fy=sy-e.y,rr=r+e.r,c=fx*fx+fy*fy-rr*rr;
    if(c<=0)return 0;const a=dx*dx+dy*dy;if(!a)return Infinity;
    const b=fx*dx+fy*dy,d=b*b-a*c;if(d<0)return Infinity;
    const t=(-b-Math.sqrt(d))/a;return t>=0&&t<=1?t:Infinity;
  }

  function resolve(dt, pl, now) {
    const projectiles = G.Projectiles.all();

    for (let i = projectiles.length - 1; i >= 0; i--) {
      if (i >= projectiles.length) continue;
      const p = projectiles[i];
      if (!p) continue;
      if(![p.x,p.y,p.r,p.dmg].every(Number.isFinite)||p.r<=0){G.Projectiles.remove(p);continue;}


      // --- disparos enemigos: paredes y objetos sólidos dan cobertura ---
      if (!p.friendly) {
        if(p.sinnohHarmless||G.LeaderSinnoh?.frozenSource(p))continue;
        if (G.World.projectileBlock(p.x, p.y, p.r)) {
          G.FX.burst(p.x, p.y - G.LIFT, p.color, 5, 70);
          G.Projectiles.remove(p);
          continue;
        }
        const victim=(G.Squad?.active?G.Squad.actors():[pl]).find(o=>!o.dead&&G.U.dist2(p.x,p.y,o.x,o.y)<(p.r+o.r)**2);
        if (victim) {
          victim.hurt(p.dmg, p.mtype, false, {
            kind: 'ranged', enemy: p.sourceId && G.EnemyMgr.get(p.sourceId), impactVx: p.vx, impactVy: p.vy
          });
          G.FX.burst(p.x, p.y - G.LIFT, p.color, 7, 110);
          G.Projectiles.remove(p);
        }
        continue;
      }

      // --- disparos de jugadores ---
      // Orbes de un compañero: sólo se ven.
      if(p.turretBlast){
        // Resolve the final swept segment before detonating at max range.
        const sx=p.px??p.x,sy=p.py??p.y,dx=p.x-sx,dy=p.y-sy;
        const candidates=G.EnemyMgr.queryCircle(sx+dx/2,sy+dy/2,Math.hypot(dx,dy)/2+p.r);
        let first=Infinity;
        for(const e of candidates)if(!e.dead)first=Math.min(first,contactTime(sx,sy,p.x,p.y,e,p.r));
        const obstacle=!p.phaseWalls&&G.World.projectileBlock(p.x,p.y,p.r);
        if(obstacle){
          if(obstacle.destructible&&!p.ghost)G.World.damageProp(obstacle,p.dmg,p.color);
          G.Projectiles.remove(p);
          G.FX.burst(p.x,p.y-G.LIFT,p.color,5,80);
        }else if(first<=1||p.t>=p.life){
          if(first<=1){p.x=sx+dx*first;p.y=sy+dy*first;}
          detonateTurret(p);
        }
        continue;
      }
      if (p.ghost) continue;
      if(G.LeaderGalar?.obstacle(p))continue;
      if(p.phaseWalls&&!p.ignoreTerrain&&G.World.arenaContains&&!G.World.arenaContains(p.x,p.y,p.r)){if(p.mineCarrier&&!p._minesDeployed){p._minesDeployed=true;deployMines(p.owner||pl,p.mineMove||p.specMove,p.px??p.x,p.py??p.y,!!p.mineGhost);}G.Projectiles.remove(p);continue;}
      if (!p.orb && !p.zMove && !p.phaseWalls && !p.ignoreTerrain) {
        const block = G.World.projectileBlock(p.x, p.y, p.r);
        if (block === 'wall' || (block && !block.destructible)) {
          if(p.mineCarrier&&!p._minesDeployed){p._minesDeployed=true;deployMines(p.owner||pl,p.mineMove||p.specMove,p.px??p.x,p.py??p.y,!!p.mineGhost);G.Projectiles.remove(p);continue;}
          if(p.leaderBounce>0){p.leaderBounce--;p.leaderBounced=true;const bx=G.World.projectileBlock(p.px??p.x,p.y,p.r);if(bx)p.vy*=-1;else p.vx*=-1;p.x=p.px??p.x;p.y=p.py??p.y;const k=p.leaderBouncedOnce?1:1.5;p.vx*=k;p.vy*=k;p.leaderBouncedOnce=true;continue;}
          G.FX.burst(p.x, p.y - G.LIFT, p.color, 5, 80);
          G.Projectiles.remove(p);
          continue;
        }
      }

      // Objetos del escenario (rocas, cofres, hierba).
      let consumed = false;
      for (const prop of (p.ignoreTerrain || p.mineCarrier)?[]:G.World.propsInCircle(p.x, p.y, p.r)) {
        if (p.orb) {
          const k = 'p' + prop.id, last = p.hitLog.get(k) || -99;
          if (now - last < p.rehit) continue;
          p.hitLog.set(k, now);
          G.World.damageProp(prop, p.dmg, p.color);
          continue;
        }
        if (p.phits.has(prop.id)) continue;
        p.phits.add(prop.id);
        if (!p.ghost) G.World.damageProp(prop, p.dmg, p.color);
        // La hierba no frena; lo sólido sí gasta perforación.
        if (prop.solid && !p.zMove && !p.phaseWalls) {
          if (p.pierce > 0) {G.SquadBonds?.onPierce(p);p.pierce--;}
          else { consumed = true; break; }
        }
      }
      if (consumed) {
        G.FX.burst(p.x, p.y - G.LIFT, p.color, 5, 80);
        G.Projectiles.remove(p);
        continue;
      }

      // Enemigos. Colisión BARRIDA: se comprueba todo el tramo recorrido en este
      // fotograma, no sólo el punto final. Un Impactrueno avanza 8 unidades por
      // fotograma: sin esto atravesaba a los enemigos pegados al jugador, que
      // eran inmunes a todos los movimientos de proyectil.
      const sx = p.orb || p.px == null ? p.x : p.px, sy = p.orb || p.py == null ? p.y : p.py;
      const half = Math.hypot(p.x - sx, p.y - sy) / 2;
      const candidates=G.EnemyMgr.queryCircle((sx+p.x)/2,(sy+p.y)/2,half+p.r);
      if(p.bondOrbitShot)candidates.sort((a,b)=>contactTime(sx,sy,p.x,p.y,a,p.r)-contactTime(sx,sy,p.x,p.y,b,p.r));
      for (const e of candidates) {
        if (segDist2(sx, sy, p.x, p.y, e.x, e.y) > (p.r + e.r) * (p.r + e.r)) continue;
        if (p.orb) {
          const last = p.hitLog.get(e.id) || -99;
          if (now - last < p.rehit) continue;
          p.hitLog.set(e.id, now);
          // Las órbitas duran toda la partida: se olvidan los golpes viejos.
          if (p.hitLog.size > 300) for (const [k, t] of p.hitLog) if (now - t > p.rehit) p.hitLog.delete(k);
        } else {
          if (p.hits.has(e.id)) continue;
          p.hits.add(e.id);
        }

        // Disparo fantasma de un compañero: choca y se ve, pero no daña.
        if (p.ghost) {
          G.FX.sp('impact', p.vis ? p.vis.pal : 'normal', e.x, e.y - e.bodyH * 0.5, { life: 0.12, scale: 1 });
          if (p.pierce > 0) { p.pierce--; continue; }
          G.FX.burst(p.x, p.y - G.LIFT, p.color, 5, 80);
          G.Projectiles.remove(p);
          break;
        }

        const owner=p.owner||pl;
        if (p.mineCarrier) {
          if (!p._minesDeployed) { p._minesDeployed = true; deployMines(owner, p.mineMove || p.specMove, e.x, e.y, !!p.mineGhost); }
          G.FX.burst(e.x, e.y - G.LIFT, p.color, 6, 90);
          G.Projectiles.remove(p);
          break;
        }
        const raw = G.ZMoves ? G.ZMoves.projectileDamage(p,e) : p.dmg;
        if(p.bondOrbitShot)p.pierce=Math.max(0,G.EconomyConfig.classBonds.orbit.launchPierce-(p.hits.size-1));
        if(raw<=0){if(p.bondOrbitShot&&p.pierce===0){G.Projectiles.remove(p);break;}continue;}
        const crit=p.specMove?.zCrit||p.specMove?.hoennBurnCrit&&e.burn>0||p.specMove?.hoennPoisonCrit&&e.poison>0||p.specMove?.johtoCritOnStun&&e.classStunT>0||p.back&&p.specMove?.leaderReturnCrit||G.TypeBonds?.forceCrit(owner,e)||isCrit(owner,p.specMove,e);
        const k = (p.back?(p.specMove?.leaderReturn||1):1) * (p.mtype ? typeK(p.mtype, e, owner, p.specMove || { kind: p.moveKind || (p.orb ? 'orbit' : 'projectile') }) : 1) * (crit ? critMul(owner,p.specMove,e) : 1);
        const dealt = e.hurt(raw * k, p.color, p.vx || (e.x - owner.x), p.vy || (e.y - owner.y), p.knock,
               crit ? 'crit' : p.mtype ? G.Types.label(G.Abilities.outgoingType(owner, p.mtype, e.types)) : null, owner, {leaderGenerated:!!p.specMove?.leaderGenerated,zMove:!!p.specMove?.zMove,leaderCrit:crit,leaderReturning:!!p.back,leaderBounced:!!p.leaderBounced,bondOrbitShot:!!p.bondOrbitShot, id: p.moveId, type: p.mtype, kind: p.moveKind || (p.orb ? 'orbit' : 'projectile'), damageClass:p.damageClass, evolved:!!p.evolved,typeCastId:p.typeCastId||0,johtoBaton:!!p.specMove?.johtoBaton,leaderTrue:!!p.specMove?.leaderTrue,hoennZ:!!p.specMove?.hoennZ,sinnohZ:!!p.specMove?.sinnohZ,kalosZ:!!p.specMove?.kalosZ,kalosCast:p.specMove?.kalosCast,kalosReturnStun:p.specMove?.kalosReturnStun,kalosBurnBlast:!!p.specMove?.kalosBurnBlast,kalosSecondary:!!p.specMove?.kalosSecondary,unovaSerial:p.specMove?.unovaSerial,unovaSmelt:!!p.specMove?.unovaSmelt,unovaDarkBoost:!!p.specMove?.unovaDarkBoost,unovaSecondary:!!p.specMove?.unovaSecondary,sinnohVulnerable:p.specMove?.sinnohVulnerable,sinnohSoul:!!p.specMove?.sinnohSoul,sinnohSecondary:!!p.specMove?.sinnohSecondary,sinnohCut:p.specMove?.sinnohCut,sinnohBreak:!!p.specMove?.sinnohBreak,sinnohExecute:p.specMove?.sinnohExecute,hoennExecute:p.specMove?.hoennExecute,hoennShieldCut:p.specMove?.hoennShieldCut,hoennSoften:p.specMove?.hoennSoften,hoennSpdefZero:p.specMove?.hoennSpdefZero,hoennTeamAttack:p.specMove?.hoennTeamAttack,hoennPen:p.specMove?.hoennPen,typeBondSecondary:!!p.typeBondSecondary,noDragonCount:!!p.noDragonCount,typeBondCritApplied:true,bondDamageContributions:p.bondDamageContributions,bondDamageKind:p.bondDamageKind }) || 0;
        if (Math.random() < 0.5) G.FX.sp('impact', p.vis ? p.vis.pal : 'normal', e.x, e.y - e.bodyH * 0.5, { life: 0.12, scale: 1 });
        if (dealt>0 && p.specMove?.shellSplash && !p.splashed) {
          p.splashed=true;
          let left=4;
          for(const other of G.EnemyMgr.queryCircle(e.x,e.y,65)){
            if(other===e||other.dead)continue;
            if(left===4)G.FX.ring(e.x,e.y,5,65,p.color,.22,2);
            hit(owner,other,raw*.4,p.color,other.x-e.x,other.y-e.y,0,p.specMove);
            if(--left===0)break;
          }
        }
        owner.dmgDealt += dealt;
        owner.onDealt(dealt);G.LeaderGalarZ?.projectileHit(owner,e,p.specMove);G.LeaderPaldeaZ?.projectileHit(owner,e,p.specMove);
        if (p.burn) e.applyBurn(p.burn, owner,!!p.specMove?.leaderGenerated);
        if (p.poison && Math.random() < 0.25) e.applyPoison(p.poison, owner,!!p.specMove?.leaderGenerated);
        if (p.slow) e.applySlow(p.slow);if(p.specMove?.leaderStun)G.LeaderAbilities?._z.stun(e,p.specMove.leaderStun);if(p.specMove?.johtoExtendStun)G.LeaderJohto?.extendStun(e,p.specMove.johtoExtendStun);if(p.specMove?.johtoSmash)e.shield=0;
        G.SquadBonds?.afterHit(owner,e,p.specMove||{kind:p.moveKind},dealt);if(p.back&&p.specMove?.leaderReturnPull&&!e.boss){const dx=owner.x-e.x,dy=owner.y-e.y,d=Math.hypot(dx,dy)||1;e.kx+=dx/d*100;e.ky+=dy/d*100;}

        if (!p.orb) {
          if (p.trailBurst) {
            spawnTrailField(owner, p.trailMove || p.specMove, e.x, e.y, !!p.trailGhost);
            G.FX.burst(e.x, e.y - G.LIFT, p.color, 8, 110);
            G.Projectiles.remove(p);
            break;
          }
          if (p.pierce > 0) { G.SquadBonds?.onPierce(p);p.pierce--; }
          else {
            G.FX.burst(p.x, p.y - G.LIFT, p.color, 5, 80);
            G.Projectiles.remove(p);
            break;
          }
        }
      }
    }

    // --- contacto enemigo <-> jugador ---
    const bodies=G.Squad?.active?G.Squad.actors():[pl];
    for(const body of bodies){
    const pl=body;
    if (pl.dead) continue;
    for (const e of G.EnemyMgr.queryCircle(pl.x, pl.y, pl.r + 40)) {
      if (G.U.dist2(e.x, e.y, pl.x, pl.y) > (e.r + pl.r) * (e.r + pl.r)) continue;
      if (e.touchCd > 0 || e.freezeT>0 || e.classStunT>0 || e.behavior === 'thief') continue;
      e.touchCd = 0.55;
      G.TypeBonds?.contact(pl,e);if(e.dead)continue;
      e.strike(pl);
      const landed = pl.hurt(G.Abilities.enemyDamage(e, e.dmg), e.atkType, false, { kind: 'contact', enemy: e });
      if (landed && pl.hasItem('rockyhelmet')) e.hurt((15 + pl.level * 4)*.2*G.Items.count(pl,'rockyhelmet'), '#9aa6b5', e.x - pl.x, e.y - pl.y, 16*G.Items.count(pl,'rockyhelmet'), null, pl);
      const [nx, ny] = G.U.norm(e.x - pl.x, e.y - pl.y);
      e.kx += nx * 150; e.ky += ny * 150;
    }
    }
  }

  return { METEOR_BASE_FALL, MINE_ARM_TIME, moveKnock, typeK, deployMines, onEnemyBloomDeath, resolveMove, reach, tick, cooldownSpeedParts, cooldownSpeed, effectiveCooldown, cooldownFactor, resolve, ghostCast, ghostOrbit, counterTackle, updateFields, drawGroundFields, drawAirFields, clearFields,
           leaderCast(pl,m){run(pl,m,Math.max(.15,m.cd||1));},
           zHit(pl, e, dmg, m) { hit(pl,e,dmg,moveColor(m),e.x-pl.x,e.y-pl.y,moveKnock(m),{...m,zMove:true}); },
           get fieldCount() { return fields.length; } };
})();
