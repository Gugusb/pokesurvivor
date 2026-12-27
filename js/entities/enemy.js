/* ============ enemy.js — Pokémon salvajes y su gestor ============
 * (x, y) son los PIES. Animaciones de Mundo Misterioso:
 *   Walk al moverse · Idle parado · Charge apuntando una embestida ·
 *   Attack al embestir o al golpearte · Shoot al disparar · Hurt al recibir ·
 *   Faint al caer (se queda en el suelo y se desvanece).
 *
 * Los voladores, los fantasma y los jefes ignoran el terreno. El resto choca
 * con paredes y objetos, va más lento en el agua y se quema en la lava.
 *
 * El gestor mantiene una rejilla espacial (reconstruida cada frame) para la
 * separación entre enemigos y las colisiones de proyectiles.
 */
(() => {
  let nextId = 1;
  /** Los jefes se agrandan hasta ~110 de alto, según lo grande que ya sea su sprite. */
  function bossScale(dex) {
    const m = G.Sprites.animMeta(dex, 'Idle');
    const h = (m ? m.ay : 30) * G.Sprites.PX;
    // En múltiplos de 0,5: con la cámara a ×2 cada píxel de arte ocupa un
    // número entero de píxeles de pantalla (escalas como 1,37 lo deforman).
    return G.U.clamp(Math.round(110 / h * 2) / 2, 1, 2);
  }

  function captainAttackSum(fallback) {
    const cap = G.Game?.st?.pl || (fallback && !fallback.isSquadMember ? fallback : null) || fallback;
    if (!cap) return 0;
    const mon = cap.mon || {};
    const b = mon.baseStats || {};
    const atkDen = mon.atk || 0;
    const spaDen = (mon.spa ?? mon.atk) || 0;
    const curAtk = Number.isFinite(cap.atk) ? cap.atk : (atkDen || 1);
    const curSpa = Number.isFinite(cap.spa) ? cap.spa : (Number.isFinite(cap.atk) ? cap.atk : (spaDen || 1));
    const atkVal = atkDen > 0 ? (b.atk ?? atkDen) * (curAtk / atkDen) : curAtk * 60;
    const spaVal = spaDen > 0 ? (b.spa ?? spaDen) * (curSpa / spaDen) : curSpa * 60;
    return Math.max(0, atkVal + spaVal);
  }

  const bloomBadgeCache = new Array(11);
  function bloomBadge(marks) {
    const n = Math.max(1, Math.min(10, marks | 0));
    if (bloomBadgeCache[n]) return bloomBadgeCache[n];
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 30; c.height = 16;
    const g = c.getContext && c.getContext('2d');
    if (!g) return null;
    g.save();
    g.translate(8, 8);
    const pr = 4.6;
    g.fillStyle = '#ff8bc7';
    g.strokeStyle = '#3a1026';
    g.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const a = i * (Math.PI * 2 / 5) - Math.PI / 2;
      g.beginPath();
      g.arc(Math.cos(a) * pr * 0.65, Math.sin(a) * pr * 0.65, pr * 0.56, 0, Math.PI * 2);
      g.fill(); g.stroke();
    }
    g.fillStyle = '#ffe985';
    g.beginPath(); g.arc(0, 0, 2.2, 0, Math.PI * 2); g.fill();
    g.restore();
    g.font = '700 10px system-ui,sans-serif';
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#240818';
    g.fillText(String(n), 17, 9);
    g.fillStyle = '#ffd9ee';
    g.fillText(String(n), 16, 8);
    return (bloomBadgeCache[n] = c);
  }
  let innateShieldTex = null;
  function getInnateShieldTex() {
    if (innateShieldTex) return innateShieldTex;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext && c.getContext('2d');
    if (!g) return null;
    const gr = g.createRadialGradient(32, 32, 8, 32, 32, 32);
    gr.addColorStop(0, 'rgba(99,224,255,0.04)');
    gr.addColorStop(0.7, 'rgba(99,224,255,0.22)');
    gr.addColorStop(1, 'rgba(180,245,255,0.45)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(32, 32, 32, 0, Math.PI * 2); g.fill();
    return (innateShieldTex = c);
  }

  let icePrisonTex = null;
  function getIcePrisonTex() {
    if (icePrisonTex) return icePrisonTex;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 96; c.height = 96;
    const g = c.getContext && c.getContext('2d');
    if (!g) return null;
    const poly = [[48, 6], [84, 24], [88, 64], [70, 90], [26, 90], [8, 64], [12, 24]];
    g.save();
    g.beginPath();
    g.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) g.lineTo(poly[i][0], poly[i][1]);
    g.closePath();
    const grad = g.createLinearGradient(14, 8, 82, 90);
    grad.addColorStop(0, 'rgba(225, 252, 255, 0.72)');
    grad.addColorStop(0.38, 'rgba(116, 224, 255, 0.48)');
    grad.addColorStop(0.75, 'rgba(66, 178, 245, 0.52)');
    grad.addColorStop(1, 'rgba(182, 244, 255, 0.66)');
    g.fillStyle = grad;
    g.fill();
    g.clip();
    g.fillStyle = 'rgba(255, 255, 255, 0.36)';
    g.beginPath();
    g.moveTo(16, 20); g.lineTo(48, 6); g.lineTo(54, 46); g.lineTo(22, 58);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.28)';
    g.beginPath();
    g.moveTo(56, 12); g.lineTo(74, 20); g.lineTo(34, 86); g.lineTo(18, 80);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(230, 253, 255, 0.62)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(48, 6); g.lineTo(52, 46); g.lineTo(88, 64);
    g.moveTo(52, 46); g.lineTo(26, 90);
    g.moveTo(12, 24); g.lineTo(52, 46);
    g.stroke();
    g.restore();
    g.beginPath();
    g.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) g.lineTo(poly[i][0], poly[i][1]);
    g.closePath();
    g.strokeStyle = '#dffbff';
    g.lineWidth = 3.2;
    g.lineJoin = 'round';
    g.stroke();
    g.strokeStyle = '#4cc8ff';
    g.lineWidth = 1.4;
    g.stroke();
    return (icePrisonTex = c);
  }

  class Enemy {
    static BASE_DAMAGE_MULTIPLIER = 2.5;
    static BASE_DAMAGE_REDUCTION = 0.10;
    static BASE_RESISTANCE = 0;

    // One window per boss and control kind. A rejected attempt never extends either timer.
    static acceptControl(e, kind, duration) {
      if (!(duration > 0)) return false;
      if (!e.boss) return true;
      const timers = e.controlResistance ||= new Map();
      if (timers.has(kind)) return false;
      timers.set(kind, duration * 2);
      return true;
    }
    static tickResistance(e, dt) {
      if (!e.controlResistance?.size) return;
      for (const [kind, left] of e.controlResistance) {
        if (left <= dt + 1e-8) e.controlResistance.delete(kind);
        else e.controlResistance.set(kind, left - dt);
      }
    }
    static control(e, kind, duration) {
      if (!Enemy.acceptControl(e, kind, duration)) return false;
      const key = kind === 'stun' ? 'classStunT' : 'freezeT';
      e[key] = Math.max(e[key] || 0, duration);
      return true;
    }
    static silence(e, now, duration) {
      if (Enemy.acceptControl(e, 'silence', duration)) e.leaderSilenceUntil = now + duration;
    }
    static fractionDamage(e, amount) {
      return e.boss ? amount * 0.15 : amount;
    }

    constructor(def, x, y, sc, boss = false) {
      this.id = nextId++;
      this.def = def;
      this.dex = def.dex;
      this.mega = G.Mega && G.Mega.BY[def.mega] && G.Mega.BY[def.mega].dex === def.dex ? def.mega : null;
      this.spriteDex = this.mega || this.dex;
      this.name = (G.DEX_BY[def.dex] && G.DEX_BY[def.dex].name) || def.name;
      if (this.mega) this.name = G.Mega.label(this.mega);
      this.x = x; this.y = y;
      this.boss = boss;
      this.spawnTime = G.Game?.st?.time || 0;
      this.scale = def.exactScale || ((boss ? bossScale(this.spriteDex) : 1) * (def.scaleMul || 1));
      this.immobile = !!def.immobile;
      this.eternatus = !!def.eternatus;
      this.hpFloorRatio = Number(def.hpFloorRatio) || 0;
      this.anim = new G.Sprites.Animator(this.spriteDex, this.scale);
      this.r = G.Sprites.bodyRadius(this.spriteDex, this.scale);
      this.bodyH = G.Sprites.bodyHeight(this.spriteDex, this.scale);

      const difficulty = G.Difficulty && !def.networkStats ? G.Difficulty.factors() : { hp: 1, dmg: 1 };
      this.maxHp = Math.max(1, Math.round(def.hp * sc.hp * difficulty.hp));
      this.hp = this.maxHp;
      this.spd = def.spd * sc.spd * (difficulty.spd || 1);
      // Remote enemies already carry the host's scaled damage.
      const baseDamageMultiplier = def.networkStats ? 1 : Enemy.BASE_DAMAGE_MULTIPLIER;
      this.dmg = def.dmg * baseDamageMultiplier * sc.dmg * difficulty.dmg;
      this.defense = G.DEX_BY[this.dex]?.defense || 1;
      this.spdef = G.DEX_BY[this.dex]?.spdef || 1;
      // 怪物防守机制：取消双防结算，改用「减伤率（累乘）」与「抗性（累加固定减伤）」。
      this.baseDamageReduction = Enemy.BASE_DAMAGE_REDUCTION;
      this.baseResistance = Enemy.BASE_RESISTANCE;
      this.drMods = [];
      this.resMods = [];
      const diffDr = sc?.dr != null ? Number(sc.dr) : (!def.networkStats && G.Difficulty?.damageReduction ? G.Difficulty.damageReduction() : 0);
      if (diffDr > 0) this.addDamageReduction(diffDr, 0, 'difficulty');
      const diffRes = Number(sc?.res) || 0;
      if (diffRes > 0) this.addResistance(diffRes, 0, 'difficulty_8star');
      this.xp = def.xp;
      this.behavior = def.behavior;

      const types = (G.DEX_BY[def.dex] && G.DEX_BY[def.dex].types) || [];
      this.types = this.mega ? G.MEGA_TYPES[this.mega].slice() : types.length ? types : ['normal'];
      this.atkType = this.types[0];         // tipo de sus golpes (tabla de tipos)
      // Vuelan por encima de rocas y agua sólo los que FLOTAN en su sprite (un
      // Rowlet camina aunque sea Volador). Los jefes, por su tamaño, también.
      this.flying = boss || G.Sprites.hovers(def.dex);

      this.flash = 0;
      this.slow = 0; this.slowT = 0;
      this.burn = 0; this.burnT = 0; this.burnTick = 0;
      this.poison = 0; this.poisonT = 0; this.poisonTick = 0;
      this.bloomMarks = 0; this.bloomMarkT = 0; this.bloomMarkCol = null;
      this.lavaTick = 0;
      this.kx = 0; this.ky = 0;
      this.touchCd = 0;
      this.staticT = 0; this.unnerveT = 0; this.abilityBurn = null;
      this.dead = false;
      this.fade = 0;             // tiempo de desvanecimiento tras caer

      // embestida
      this.phase = 'walk'; this.pt = 0; this.dx = 0; this.dy = 0;
      // distancia
      this.shotCd = def.shotCd ? G.U.rand(0.3, def.shotCd) : 0;
      // desatasco
      this.stuckT = 0; this.sideT = 0; this.side = 1;
      this.wallStuckT = 0; this.wallAnchorX = x; this.wallAnchorY = y;
      this.bob = Math.random() * 6.28;
      this.shiny = false;
      this.sparkT = 0;
      // personalidades
      this.sc = sc;                       // escala de la run (para sus invocaciones)
      this.shield = 0; this.shieldT = 0;  // escudo que absorbe daño
      this.skillCd = G.U.rand(1, 4);      // escudos / saltos
      this.supportUses = ['healer', 'shielder'].includes(this.behavior) ? 3 : 0;
      this.minions = [];
      this.jump = null;                   // { sx, sy, tx, ty, t, dur }
      // Rezagados: si se quedan atrás, fuera de la vista, mientras huyes,
      // vuelven a salir por delante (ver EnemyMgr.update).
      this.lagT = 0;
    }

    cy() { return this.y; }

    /** Restaura vida, estados y posición para reaparecer tras atascarse en edificios. */
    resetFullState(x, y) {
      this.id = nextId++;
      this.x = x; this.y = y;
      this.hp = this.maxHp;
      this.dead = false; this.fade = 0; this.flash = 0;
      this.slow = 0; this.slowT = 0;
      this.burn = 0; this.burnT = 0; this.burnTick = 0; this.burnOwner = null;
      this.poison = 0; this.poisonT = 0; this.poisonTick = 0;
      this.bloomMarks = 0; this.bloomMarkT = 0; this.bloomMarkCol = null; this.poisonOwner = null;
      this.lavaTick = 0; this.kx = 0; this.ky = 0; this.touchCd = 0;
      this.staticT = 0; this.unnerveT = 0; this.fearT = 0; this.repelT = 0;
      this.abilityBurn = null; this.nightmareTick = 1;
      this.freezeT = 0; this.classStunT = 0; this.controlResistance = null;
      delete this.typeBondState; delete this.typeBondDeathDone;
      this.leaderSilenceUntil = 0; this.leaderParasite = 0; this.leaderVenom = 0; this.leaderVenomLeft = 0;
      this.shield = 0; this.shieldT = 0;
      this.phase = 'walk'; this.pt = 0; this.dx = 0; this.dy = 0;
      this.jump = null; this.jumpLift = 0; this.contactHold = 0;
      this.stuckT = 0; this.sideT = 0; this.wallStuckT = 0;
      this.wallAnchorX = x; this.wallAnchorY = y; this.lagT = 0;
      this.lastAttacker = null;
      this.anim = new G.Sprites.Animator(this.spriteDex, this.scale, !!this.shiny);
    }

    /** Lo convierte en shiny: otro sprite, más aguante y mucha más XP. */
    makeShiny() {
      this.shiny = true;
      this.anim = new G.Sprites.Animator(this.spriteDex, this.scale, true);
      this.maxHp *= 2; this.hp = this.maxHp;
      this.xp *= 5;
      G.Sprites.preload([this.spriteDex], 4000, true);
    }
    makeElite(stats=true){
      if(this.elite||this.boss)return false;
      this.elite=true;this.scale*=1.5;
      this.name=G.T('Élite')+' '+this.name;
      if(stats){this.maxHp=this.hp=Math.round(this.maxHp*5);this.dmg*=2;this.xp*=5;}
      this.anim=new G.Sprites.Animator(this.spriteDex,this.scale,!!this.shiny);
      this.r=G.Sprites.bodyRadius(this.spriteDex,this.scale);this.bodyH=G.Sprites.bodyHeight(this.spriteDex,this.scale);
      return true;
    }

    /** Hora dorada (events.js): doble de experiencia y a veces monedas. */
    makeGolden() {
      if (this.golden || this.boss || this.behavior === 'thief') return;
      this.golden = true;
      this.xp *= 2;
    }

    /** 为怪物添加减伤率（同名/多项效果按 remain *= (1 - rate) 累乘）。 */
    addDamageReduction(rate, dur = 0, id = null) {
      if (!(rate > 0)) return;
      const r = G.U.clamp(rate, 0, 0.9999);
      const until = dur > 0 ? performance.now() / 1000 + dur : 0;
      this.drMods ||= [];
      if (id) {
        const cur = this.drMods.find(m => m.id === id);
        if (cur) { cur.rate = Math.max(cur.rate, r); cur.until = until > 0 ? Math.max(cur.until || 0, until) : 0; return; }
      }
      this.drMods.push({ id, rate: r, until });
    }
    removeDamageReduction(id) {
      if (!id || !this.drMods) return;
      this.drMods = this.drMods.filter(m => m.id !== id);
    }
    /** 计算怪物当前总减伤率（初始 10% 与所有附加减伤率累乘：1 - Π(1 - r_i)）。 */
    damageReductionRate(extraRates = null, now = performance.now() / 1000) {
      let remain = 1 - G.U.clamp(this.baseDamageReduction ?? Enemy.BASE_DAMAGE_REDUCTION, 0, 0.9999);
      if (this.drMods && this.drMods.length) {
        for (let i = this.drMods.length - 1; i >= 0; i--) {
          const m = this.drMods[i];
          if (m.until > 0 && now >= m.until) { this.drMods.splice(i, 1); continue; }
          if (m.rate > 0) remain *= (1 - G.U.clamp(m.rate, 0, 0.9999));
        }
      }
      if (extraRates && extraRates.length) {
        for (const r of extraRates) {
          if (r > 0) remain *= (1 - G.U.clamp(r, 0, 0.9999));
        }
      }
      return G.U.clamp(1 - remain, 0, 0.9999);
    }
    /** 为怪物添加固定抗性（同名/多项效果累加，在减伤率后固定抵消伤害）。 */
    addResistance(amount, dur = 0, id = null) {
      if (!(amount > 0)) return;
      const until = dur > 0 ? performance.now() / 1000 + dur : 0;
      this.resMods ||= [];
      if (id) {
        const cur = this.resMods.find(m => m.id === id);
        if (cur) { cur.amount = Math.max(cur.amount, amount); cur.until = until > 0 ? Math.max(cur.until || 0, until) : 0; return; }
      }
      this.resMods.push({ id, amount, until });
    }
    removeResistance(id) {
      if (!id || !this.resMods) return;
      this.resMods = this.resMods.filter(m => m.id !== id);
    }
    /** 计算怪物当前总固定抗性（初始 0 + 所有生效抗性累加）。 */
    resistanceValue(now = performance.now() / 1000) {
      let total = Math.max(0, this.baseResistance ?? Enemy.BASE_RESISTANCE);
      if (this.resMods && this.resMods.length) {
        for (let i = this.resMods.length - 1; i >= 0; i--) {
          const m = this.resMods[i];
          if (m.until > 0 && now >= m.until) { this.resMods.splice(i, 1); continue; }
          if (m.amount > 0) total += m.amount;
        }
      }
      return total;
    }
    /** 结算怪物受击减伤：先按减伤率（受无视防御比例削减）比例减伤，再减去固定抗性（经抗性减免后最低保留减伤后伤害的 10%，且不低于 1）。 */
    mitigateDamage(amount, penetration = 0, opts = {}) {
      if (!(amount > 0)) return 0;
      if (opts.trueDamage) return amount;
      const drRate = this.damageReductionRate(opts.extraDr);
      const pen = G.U.clamp(penetration || 0, 0, 1);
      const effectiveDr = drRate * (1 - pen);
      const afterDr = amount * (1 - effectiveDr);
      const res = this.resistanceValue();
      if (res > 0) return Math.max(1, afterDr * 0.1, afterDr - res);
      return afterDr;
    }

    /** @param eff  'super' | 'weak' | null (tabla de tipos, sólo para enseñarlo) */
    hurt(amount, color = '#fff', dirX = 0, dirY = 0, knock = 0, eff = null, attacker = null, attack = {}) {
      if (this.dead || !(amount > 0)) return 0;
      const leaderActive = !!(G.LeaderAbilities && G.LeaderAbilities.active());
      if(leaderActive&&G.LeaderSinnoh?.has(attacker)&&G.LeaderSinnoh.f().fireTrue&&attack.type==='fire'&&(this.sinnohArmor>0||this.sinnohPhysicalArmor>0&&(!this.sinnohPhysicalArmorUntil||this.sinnohPhysicalArmorUntil>G.LeaderSinnoh.now())||this.sinnohSoftUntil>G.LeaderSinnoh.now()))attack={...attack,leaderTrue:true};
      const shielded = this.shield > 0;
      const settledKalos=leaderActive&&!!(attack.kalosSettled&&G.LeaderKalos?.has(attacker));
      const directBond=!!attack.typeBondDirect;
      const leaderFactor=!leaderActive||directBond||settledKalos?1:G.LeaderAbilities.outgoing(attacker,this,attack)??1;
      const bypass = !directBond && ((leaderActive && (!!G.LeaderGalar?.shieldBypass(attacker,attack)||!!G.LeaderPaldea?.shieldBypass(attacker,attack)||!!(G.LeaderUnova?.has(attacker)&&G.LeaderUnova.f().moldBreaker)||!!(G.LeaderSinnoh?.has(attacker)&&(G.LeaderSinnoh.f().infiltrator||G.LeaderSinnoh.f().moldBreaker||attack.sinnohBreak))||!!(G.LeaderHoenn?.has(attacker)&&attack.hoennVenom&&G.LeaderHoenn.f().venomBypass)||!!(G.LeaderJohto?.has(attacker)&&G.LeaderJohto.f().infiltrator)))||!!attack.typeBondFraction||!this.remote && shielded && attacker && attack.kind === 'melee' &&
        G.Abilities.has(attacker, 'unseenfist') && Math.random() < 0.3);
      const bond=!this.remote&&!settledKalos?G.TypeBonds?.beforeHit(attacker,this,attack):null;
      const terminal=!directBond&&!settledKalos?G.SquadTraits?.beforeHit(attacker,this,attack):null;
      const hasBondC=!!(bond?.contributions?.length),hasTermC=!!(terminal?.contributions?.length),isExec=!!(bond?.execute||terminal?.execute);
      const damageContext=(hasBondC||hasTermC||isExec)?{contributions:(hasBondC&&hasTermC)?[...bond.contributions,...terminal.contributions]:hasBondC?bond.contributions:hasTermC?terminal.contributions:[],execute:isExec,executionSource:terminal?.execute?terminal.executionSource:'fairy'}:null;
      if (knock > 0 && (attack?.kind || attack?.moveId || attack?.id || attack?.zMove)) knock *= 2.5;
      if(G.TypeBonds&&this.typeBondState?.weightless>0)knock*=G.TypeBonds.knock(attacker,attack,this);
      // Merge C3 (leader outgoing) + C4 (unpacked type bonds) + C5 (abilities/items) + C6 (talents) + C7 (type fruits) into one additive bucket; <1 penalties multiply independently.
      let outBonus=0,outPenalty=1;
      const mergeOut=f=>{if(!Number.isFinite(f))return;if(f<=0){outPenalty=0;return;}if(f>=1)outBonus+=(f-1);else outPenalty*=f;};
      if(leaderFactor!==1)mergeOut(leaderFactor);
      if(bond){
        if(bond.bonuses&&bond.bonuses.length){
          for(const b of bond.bonuses){if(b>=0)outBonus+=b;else outPenalty*=Math.max(0,1+b);}
        }else if(bond.factor!==1)mergeOut(bond.factor);
        if(bond.critFactor&&bond.critFactor!==1)amount*=bond.critFactor;
        if(bond.dotAmp&&bond.dotAmp!==1)amount*=bond.dotAmp;
      }
      if(terminal&&terminal.factor!==1)mergeOut(terminal.factor);
      // Los golpes del invitado llegan sin este factor; sólo la autoridad lo aplica.
      if(!directBond&&!this.remote&&attacker&&!attack.typeBondFraction&&!attack.talentPulse&&!settledKalos){
        mergeOut(G.Abilities.outgoingDamage(attacker,attack,bypass));
        const talOut=G.TrainerTalents?.outgoing(attacker)??1;if(talOut!==1)mergeOut(talOut);
        const expOut=G.ExpeditionGrowth?.damageFactor(attacker,attack)??1;if(expOut!==1)mergeOut(expOut);
        outBonus+=(G.UniqueItems?.outgoingBonus?.(attacker,this,attack)||0)+(G.SpecialBonds?.outgoingBonus?.(attacker,this,attack)||0)+(G.FateEvents?.dmgBonus?.(attacker)||0);
      }
      amount*=Math.max(0,1+outBonus)*outPenalty;
      if(!directBond&&!this.remote&&attacker&&!attack.typeBondFraction&&!attack.talentPulse&&!settledKalos){
        amount*=G.ExpeditionGrowth?.skillDamageFactor?.(attacker,attack)??1;
        const classBondMul=G.SquadBonds?.finalDamageFactor?.(attacker,attack)??1;
        if(classBondMul!==1)amount*=classBondMul;
      }
      if (!this.remote && !attack.typeBondFraction) {
        const pen = directBond
          ? G.U.clamp(attack.directPenetration || 0, 0, 1)
          : G.U.clamp(
              (bond?.penetration || 0)
              + (leaderActive ? (G.LeaderAbilities.penetration?.(attacker, this, attack) || 0) : 0)
              + (G.UniqueItems?.penetration?.(attacker, this, attack) || 0)
              + (G.TypeBonds?.penetration?.(attacker) || 0),
              0,
              1
            );
        const extraDr = (this.mega && (directBond || !(leaderActive && G.LeaderUnova?.has(attacker) && G.LeaderUnova.f().moldBreaker)))
          ? [1 - 1 / 1.3]
          : null;
        amount = this.mitigateDamage(amount, pen, { trueDamage: !!attack.leaderTrue, extraDr });
      }
      if(isExec)amount=Math.max(amount,this.hp+(this.shield||0)+1);
      if(leaderActive){
        if(attack.hoennZ&&(this.boss||this.elite)&&G.LeaderHoenn?.has(attacker))amount=Math.min(amount,G.LeaderAbilities._z.budget(attacker)*.3);
        if((attack.sinnohZ||attack.sinnohSoul)&&(this.boss||this.elite)&&G.LeaderSinnoh?.has(attacker))amount=Math.min(amount,G.LeaderAbilities._z.budget(attacker)*.3);
        if(attack.unovaZ)amount=G.LeaderUnova?.zBudget(this,amount,attack)??amount;
        if(attack.kalosZ)amount=G.LeaderKalos?.zBudget(this,amount,attack)??amount;
      }
      if (attack.fractionBeforeCap) {
        if (attack.typeBondFraction) amount = Enemy.fractionDamage(this, amount);
        if (attack.statusCap > 0) amount = Math.min(amount, attack.statusCap);
      } else {
        if(attack.statusCap>0)amount=Math.min(amount,attack.statusCap);
        if (attack.typeBondFraction) amount = Enemy.fractionDamage(this, amount);
      }
      if(!(amount>0))return 0;const d = Math.max(1, Math.round(amount));
      // Copia de un enemigo del anfitrión: el golpe se le manda a él, que es
      // quien decide si cae. Aquí sólo se ve (número, destello y animación).
      if (this.remote) {
        G.Coop.hit(this, d, color, dirX, dirY, knock, attack);
        this.hp = Math.max(1, this.hp - d);
        this.showHurt(d, color, dirX, dirY, eff, attack);
        return d;
      }
      let hpDamage = d, shieldDamage = 0;
      if (shielded && !bypass) {
        const shieldFactor = !directBond && G.Abilities.has(attacker, 'turboblaze') && attack.kind ? 1.3 : 1;
        shieldDamage = Math.min(this.shield, d * shieldFactor);
        this.shield -= shieldDamage;
        hpDamage = Math.max(0, d - shieldDamage / shieldFactor);
        if (!directBond && G.Abilities.has(attacker, 'teravolt') && attack.kind) hpDamage += d * 0.5;
      }
      hpDamage = Math.round(hpDamage);
      if (!hpDamage) {
        if(leaderActive)G.LeaderAbilities.hit(attacker,this,attack,shieldDamage,eff==='crit',shielded);G.ExpeditionDamage?.record(attacker,attack,shieldDamage,damageContext);G.SquadTraits?.hit(attacker,attack,eff==='crit',shieldDamage);
        if(bond)G.TypeBonds.afterHit(attacker,this,attack,shieldDamage,bond);G.TrainerTalents?.pulse(attacker,this,attack,shieldDamage);
        G.FX.dmgText(this.x, this.y - this.bodyH - 4, Math.round(shieldDamage), '#9fd8ff'); this.flash = 0.05;
        if(shieldDamage>0)G.Audio.sfx('hit',attack);
        return shieldDamage;
      }
      if (G.BossCombat&&!attack.typeBondFraction) { const adj = G.BossCombat.damage(this,hpDamage,attack,attacker); hpDamage = adj > 0 ? Math.max(1, Math.round(adj)) : 0; }
      if (!(hpDamage > 0)) return shieldDamage;
      const actualDealt=Math.min(Math.max(0,this.hp),hpDamage)+shieldDamage;
      G.ExpeditionDamage?.record(attacker,attack,actualDealt,damageContext);G.SquadTraits?.hit(attacker,attack,eff==='crit',actualDealt);
      this.hp -= hpDamage;
      if (this.eternatus && this.hpFloorRatio > 0 && G.Expedition?.isArceusAlive?.()) {
        const floorHp = Math.max(1, Math.ceil(this.maxHp * this.hpFloorRatio));
        if (this.hp < floorHp) this.hp = floorHp;
      }
      if (attacker) this.lastAttacker = attacker;
      this.lastTypeBondAttack=attack;
      if(bond)G.TypeBonds.afterHit(attacker,this,attack,hpDamage+shieldDamage,bond);
      if (attacker) {if(attacker.ability)G.Abilities.onHit(attacker, this, attack);G.Items?.onHit(attacker,this,attack);G.UniqueItems?.onHit?.(attacker,this,attack,actualDealt,eff==='crit');G.SpecialBonds?.onHit?.(attacker,this,attack);G.Specialization?.onHit(attacker,this,attack,hpDamage);}
      G.TrainerTalents?.pulse(attacker,this,attack,actualDealt);if(G.Judgment.active)G.Judgment.noteDmg(hpDamage, this);
      this.showHurt(hpDamage, color, dirX, dirY, eff, attack);
      if (knock > 0 && Number.isFinite(knock) && !this.boss) {
        const [nx, ny] = G.U.norm(dirX, dirY);
        this.kx += nx * knock;
        this.ky += ny * knock;
        const km = Math.hypot(this.kx, this.ky);
        if (km > 1200) { const s = 1200 / km; this.kx *= s; this.ky *= s; }
        else if (!Number.isFinite(km)) { this.kx = 0; this.ky = 0; }
      }
      if (G.Coop.isHost) G.Coop.hurtShown(this, hpDamage, color);
      if(leaderActive)G.LeaderAbilities.hit(attacker,this,attack,actualDealt,eff==='crit',shielded);if (this.hp <= 0) this.die();
      return hpDamage + shieldDamage;
    }

    /** Lo que se VE al recibir un golpe. */
    showHurt(d, color, dirX = 0, dirY = 0, eff = null, attack = {}) {
      this.flash = 0.09;
      // Muy eficaz: número amarillo y grande. Poco eficaz: gris. Crítico: naranja y grande.
      G.FX.dmgText(this.x, this.y - this.bodyH - 4, d, eff === 'crit' ? '#ff9a3c' : eff === 'super' ? '#ffe14d' : eff === 'weak' ? '#a3abb8' : color,
                   this.boss || eff === 'super' || eff === 'crit');
      G.FX.spark(this.x, this.y - this.bodyH * 0.5, color, dirX, dirY, 3);
      if (!this.anim.busy() && this.phase !== 'dash') this.anim.play('Hurt');
      G.Audio.sfx('hit', attack);
    }

    applySlow(factor, dur = 1.2) {
      if (this.remote) { G.Coop.status(this, 's', factor, dur); return; }
      dur = G.TypeBonds?.controlDuration?.('slow', dur) ?? dur;
      if (!Enemy.acceptControl(this, 'slow', dur)) return false;
      this.slow = Math.max(this.slow, factor);
      this.slowT = Math.max(this.slowT, dur);
      return true;
    }
    applyBurn(stacks = 1, owner = null, generated = false) {
      if (this.remote) { G.Coop.status(this, 'b', stacks); return; }
      const before=this.burn;this.burn = Math.min(8, this.burn + stacks);G.LeaderAbilities?.statusApplied(this,'burn',owner,this.burn-before,generated); this.burnT = 3;
      if (owner) this.burnOwner = owner;
    }
    applyPoison(stacks = 1, owner = null, generated = false) {
      if (this.remote) { G.Coop.status(this, 'p', stacks); return; }
      const before=this.poison;this.poison = Math.min(5, this.poison + stacks);G.LeaderAbilities?.statusApplied(this,'poison',owner,this.poison-before,generated); this.poisonT = 4;
      if (owner) this.poisonOwner = owner;
    }

    applyBloomMark(col = '#ff8bc7', maxStacks = 10, dur = 12) {
      if (this.dead) return false;
      const cap = Math.max(1, maxStacks | 0);
      this.bloomMarks = Math.min(cap, (this.bloomMarks || 0) + 1);
      this.bloomMarkT = Math.max(this.bloomMarkT || 0, dur);
      if (col) this.bloomMarkCol = col;
      return true;
    }
    consumeBloomMark() {
      if (!(this.bloomMarks > 0)) return false;
      this.bloomMarks = Math.max(0, this.bloomMarks - 1);
      if (this.bloomMarks <= 0) this.bloomMarkT = 0;
      return true;
    }
    consumeAllBloomMarks() {
      const n = this.bloomMarks || 0;
      this.bloomMarks = 0;
      this.bloomMarkT = 0;
      return n;
    }

    die() {
      if (this.dead) return;
      this.dead = true;
      const prevBloomMarks = this.bloomMarks || 0;
      const prevBloomCol = this.bloomMarkCol || '#ff8bc7';
      this.bloomMarks = 0; this.bloomMarkT = 0;
      const inOutro = !!G.Expedition?.inOutro;
      if (!inOutro && prevBloomMarks > 0) G.Combat?.onEnemyBloomDeath?.(this, prevBloomMarks, prevBloomCol);
      if (!inOutro) {
        G.LeaderAbilities?.killed(this);
        G.TypeBonds?.death(this);G.SquadTraits?.kill(this.lastAttacker);
        if (G.Rift && G.Rift.noteDefeated) G.Rift.noteDefeated(this);
      }
      this.fade = 0.9;
      this.anim.play('Faint', { hold: true });
      const col = this.boss ? '#ffd95e' : '#ffffff';
      const cy = this.y - this.bodyH * 0.5;
      const showKoFx = G.Settings?.get?.('koFx') !== false;
      if (showKoFx) {
        const palette=G.Sprites.themeColors?.(this.spriteDex,this.shiny)||this.types.map(t=>G.U.TYPE_COLOR[t]).filter(Boolean);
        if(G.FX.koSplash)G.FX.koSplash(this.x,cy,palette,this.boss);else G.FX.burst(this.x,cy,palette[0]||col,this.boss?34:14,this.boss?200:125);
        G.FX.ring(this.x, this.y, this.r, this.r * (this.boss ? 6 : 2.6), col, this.boss ? 0.6 : 0.3, this.boss ? 6 : 3);
      }
      if (inOutro) {
        G.Audio.sfx(this.boss ? 'bossDown' : 'faint',{elite:!!this.elite});
        return;
      }
      // En una copia, el botín y los shinies los reparte el anfitrión.
      if (this.remote) {
        if (this.boss) G.Camera.kick(0.9);
        G.Audio.sfx(this.boss ? 'bossDown' : 'faint',{elite:!!this.elite});
        if (this.shiny && showKoFx) { G.FX.burst(this.x, cy, '#ffe9a0', 30, 220); G.FX.ring(this.x, this.y, this.r, this.r * 7, '#9ae6ff', 0.7, 5); }
        return;
      }
      G.Expedition?.killed(this);G.TrainerTalents?.onKill(this.lastAttacker);
      G.Abilities.onKill(this.lastAttacker, this.id);
      if (G.Mega) G.Mega.onKill(this.lastAttacker, this.id, this);
      if(G.ZMoves)G.ZMoves.onKill(this);
      // All Boss rewards wait inside a chest, including Judgment summons.
      if (this.boss) {
        G.Camera.kick(0.9);
        if(!this.legend||this.judge)G.BossRewards.drop(this);
      }
      if(!this.boss)G.Pickups.dropXp(this.x,this.y,this.xp,this.boss,!!this.legend,!!this.judge);
      if(this.elite)for(let i=0;i<4;i++)G.Pickups.dropXp(this.x+G.U.rand(-16,16),this.y+G.U.rand(-16,16),0);
      if(!this.boss&&!this.judge&&G.Difficulty)for(let i=0;i<(this.elite?5:1);i++)if(Math.random()<G.Difficulty.treasureChance())G.Pickups.drop('treasure',this.x,this.y,50);
      if(this.golden)for(let i=0;i<(this.elite?5:1);i++)if(Math.random()<.35)G.Pickups.drop('coin',this.x+6,this.y-4,3);
      // Duende del tesoro: Meowth suelta monedas; Gholdengo, un ticket ×10.
      if (this.behavior === 'thief') {
        const n = (this.def.loot === 'ticket10' ? 6 : 20)*(this.elite?5:1);
        for (let i = 0; i < n; i++) G.Pickups.drop('coin', this.x + G.U.rand(-36, 36), this.y + G.U.rand(-26, 26), 5);
        if (this.def.loot === 'ticket10') G.Pickups.drop('ticket10', this.x, this.y - 12, this.elite?5:1);
        if (showKoFx) G.FX.ring(this.x, this.y, this.r, this.r * 5, '#ffd23f', 0.6, 4);
      }
      G.Audio.sfx(this.boss ? 'bossDown' : 'faint',{elite:!!this.elite});
      if (this.shiny && showKoFx) {
        G.FX.burst(this.x, cy, '#ffe9a0', 30, 220);
        G.FX.ring(this.x, this.y, this.r, this.r * 7, '#9ae6ff', 0.7, 5);
        // Shinies are captured via G.Capture fainted flow, not auto-granted on KO.
      }
      G.Capture?.trySpawn(this);
    }

    /**
     * Copia de un enemigo del anfitrión: va hacia la última posición recibida
     * (más la velocidad estimada, para que no avance a saltos) y anima según
     * se mueva o según la animación que tenga en el anfitrión.
     */
    netUpdate(dt) {
      if(this.freezeT>0)this.freezeT=Math.max(0,this.freezeT-dt);
      this.anim.update(dt);
      if (this.flash > 0) this.flash -= dt;
      if (this.dead) { this.fade -= dt; return; }
      if(G.BossCombat)G.BossCombat.tick(this,dt);
      const attackRate = G.Abilities.pressure(this);
      if (this.touchCd > 0) this.touchCd -= dt * attackRate;
      this.staticT = Math.max(0, (this.staticT || 0) - dt);
      this.unnerveT = Math.max(0, (this.unnerveT || 0) - dt);
      this.fearT = Math.max(0, (this.fearT || 0) - dt);
      this.repelT = Math.max(0, (this.repelT || 0) - dt);
      this.bob += dt * 6;
      if (this.shiny) {
        this.sparkT -= dt;
        if (this.sparkT <= 0) { this.sparkT = 0.22; G.FX.twinkle(this.x + G.U.rand(-this.r, this.r) * 1.2, this.y - G.U.rand(4, this.bodyH * 1.1)); }
      }
      const n = this.net;
      if (!n) return;
      // Se adelanta hasta 0,3 s (por TURN llegan 4 posiciones por segundo).
      const lead = this.freezeT>0?0:Math.min(0.3, n.age);
      n.age += dt;
      const tx = n.x + n.vx * lead, ty = n.y + n.vy * lead;
      const ox = this.x, oy = this.y;
      if (G.U.dist2(this.x, this.y, tx, ty) > 160 * 160) { this.x = tx; this.y = ty; }
      else { this.x = G.U.damp(this.x, tx, 12, dt); this.y = G.U.damp(this.y, ty, 12, dt); }
      const vx = (this.x - ox) / (dt || 1), vy = (this.y - oy) / (dt || 1);
      const moving = Math.abs(vx) + Math.abs(vy) > 8;
      this.anim.dir = n.dir;
      // Animaciones de una vez (embestida, disparo...) que ha empezado el anfitrión.
      if (n.anim !== this.lastNetAnim) {
        this.lastNetAnim = n.anim;
        const a = G.Coop.ANIMS[n.anim];
        if (a && a !== 'Idle' && a !== 'Walk' && a !== 'Faint') this.anim.play(a, { speed: 1.4 });
      }
      this.anim.loop(moving ? 'Walk' : 'Idle');
    }

    update(dt, pl) {
      const locked=G.TypeBonds?.immobile(this),x=this.x,y=this.y;
      if(locked&&this.jump){this.jump=null;this.phase='walk';}
      try{this.updateAI(dt,pl);}finally{if(locked&&!this.dead){this.x=x;this.y=y;this.kx=this.ky=0;}}
    }
    updateAI(dt, pl) {
      Enemy.tickResistance(this, dt);
      // Fuera de pantalla no hace falta animar (sí moverse y pensar).
      const seen = G.Camera.sees(this.x, this.y, 120);
      if (seen || this.dead) this.anim.update(dt);
      if (this.flash > 0) this.flash -= dt;
      if (this.dead) { this.fade -= dt; return; }
      if(G.BossCombat)G.BossCombat.tick(this,dt);
      if (this.shiny && seen) {
        this.sparkT -= dt;
        if (this.sparkT <= 0) {
          this.sparkT = 0.22;
          G.FX.twinkle(this.x + G.U.rand(-this.r, this.r) * 1.2, this.y - G.U.rand(4, this.bodyH * 1.1));
        }
      }
      const attackRate = G.Abilities.pressure(this)*(G.TypeBonds?.enemyRate(this)||1);
      if (this.touchCd > 0) this.touchCd -= dt * attackRate;
      G.Abilities.enemyTick(this, dt);
      G.TypeBonds?.enemyTick(this,dt);G.LeaderAbilities?.enemyTick(this,dt);
      if (this.dead) return;
      this.bob += dt * 6;

      // --- estados ---
      if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
      if (this.bloomMarkT > 0) { this.bloomMarkT -= dt; if (this.bloomMarkT <= 0) { this.bloomMarks = 0; this.bloomMarkT = 0; } }
      if (this.burn > 0) {
        this.burnT -= dt; this.burnTick -= dt * (G.TypeBonds?.dotRate?.('burn') || 1);
        if (this.burnTick <= 0) { this.burnTick = 0.5; this.hurt(1.6 * this.burn * (1 + pl.level * 0.06), '#ff9a4d', 0, 0, 0, null, this.burnOwner,{typeBondSecondary:true,typeBondDot:true,burnDot:true,statusKind:'burn',...(G.LeaderUnova?.has(this.burnOwner)?{unovaBurnDot:true,type:'fire'}:{})}); }
        if (this.burnT <= 0) this.burn = 0;
      }
      if (this.poison > 0) {
        this.poisonT -= dt; this.poisonTick -= dt * (G.TypeBonds?.dotRate?.('legacy_poison') || 1);
        if (this.poisonTick <= 0) {
          this.poisonTick = 1.0;
          const capSum = captainAttackSum(this.poisonOwner || pl);
          const capLimit = capSum > 0 ? capSum * 0.3 : 0;
          const rawPoison = this.maxHp * 0.012 * this.poison + 1;
          this.hurt(rawPoison, '#d47cf0', 0, 0, 0, null, this.poisonOwner, {
            typeBondSecondary: true, typeBondDot: true, typeBondFraction: true, fractionBeforeCap: true, poisonDot: true, statusKind: 'poison',
            ...(capLimit > 0 ? { statusCap: capLimit } : {})
          });
        }
        if (this.poisonT <= 0) this.poison = 0;
      }
      if (this.dead) return;

      if(this.classStunT>0){if(this.boss && this.freezeT>0)this.freezeT=Math.max(0,this.freezeT-dt);this.classStunT=Math.max(0,this.classStunT-dt);this.kx=this.ky=0;this.anim.loop('Idle');return;}

      // --- terreno ---
      let terrainMul = 1;
      // (El legendario está en su casa: su arena no le afecta. Los de Arceus, tampoco.)
      if (!this.flying && !this.legend && !this.judge && G.World.isLiquid(this.x, this.y)) {
        const le = G.World.liquidEffect(this.types);
        if (le.dmg) {
          this.lavaTick -= dt;
          if (this.lavaTick <= 0) { this.lavaTick = le.every; this.hurt(6 + Enemy.fractionDamage(this, this.maxHp * 0.04), le.color); }
          if (this.dead) return;
        } else if (le.slow) terrainMul = le.slow < 0.5 ? 0.45 : 0.55;
      }

      const spd = this.spd * G.Abilities.slowFactor(this, terrainMul * G.Weather.speedFor(this.types))*(G.TypeBonds?G.TypeBonds.enemySpeed(this):1);
      const rx = pl.x - this.x, ry = pl.y - this.y;
      const dist = Math.hypot(rx, ry);
      let dx = dist > 1e-6 ? rx / dist : 0, dy = dist > 1e-6 ? ry / dist : 0;
      this.contactHold=Math.max(0,(this.contactHold||0)-dt);
      if(!this.boss&&!this.keepsDistance()&&this.behavior!=='bomber'&&this.behavior!=='thief'&&dist<=this.r+pl.r&&this.contactHold<=0)this.contactHold=.65;
      if(this.freezeT>0){this.freezeT=Math.max(0,this.freezeT-dt);this.kx=this.ky=0;this.anim.loop('Idle');return;}
      // Immobile colossal Eternatus boss: anchored at top-center, fires varied cosmic ranged barrages
      if (this.immobile) {
        this.kx = 0; this.ky = 0; this.wallStuckT = 0;
        const aim = Math.atan2(ry, rx);
        this.anim.dir = G.Sprites.dirFromAngle(aim);
        this.anim.loop('Idle', 1.1);
        if (this.eternatus && !this.dead) {
          this.shotCd = (this.shotCd || 1.6) - dt;
          if (this.shotCd <= 0) {
            this.etPattern = ((this.etPattern || 0) + 1) % 3;
            this.shotCd = this.etPattern === 1 ? 2.6 : 2.1;
            const dmgVal = G.Abilities.enemyDamage(this, this.shotDmg(), 'ranged');
            const mtype = this.etPattern === 0 ? 'dragon' : 'poison';
            const col = this.etPattern === 0 ? '#ff4fa3' : '#b76bff';
            if (this.etPattern === 0) {
              // 5-way aimed cosmic fan
              const n = 5, spread = 0.72, sp = 185;
              for (let i = 0; i < n; i++) {
                const a = aim + (i / (n - 1) - 0.5) * spread;
                G.Projectiles.spawn({ x: this.x, y: this.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: dmgVal, r: 9, life: 4.5, friendly: false, color: col, mtype, sourceId: this.id, vis: G.VFX.forType(mtype) });
              }
            } else if (this.etPattern === 1) {
              // 12-bolt radial dark-tide nova ring
              const n = 12, sp = 155, off = (this.etPhase = (this.etPhase || 0) + 0.26);
              for (let i = 0; i < n; i++) {
                const a = off + (i / n) * Math.PI * 2;
                G.Projectiles.spawn({ x: this.x, y: this.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: dmgVal * 0.85, r: 8, life: 5.0, friendly: false, color: col, mtype, sourceId: this.id, vis: G.VFX.forType(mtype) });
              }
            } else {
              // 3 high-speed aimed crimson-dragon lances
              const sp = 240;
              for (let i = -1; i <= 1; i++) {
                const a = aim + i * 0.14;
                G.Projectiles.spawn({ x: this.x, y: this.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: dmgVal * 1.15, r: 10, life: 4.2, friendly: false, color: '#ff3b78', mtype: 'dragon', sourceId: this.id, vis: G.VFX.forType('dragon') });
              }
            }
            G.FX?.ring?.(this.x, this.y - this.bodyH * 0.35, 16, this.r * 1.4, col, 0.35, 3);
            this.anim.play?.('Shoot', { hold: false });
          }
        }
        return;
      }
      // Duende del tesoro: huye de ti (en zigzag) en cuanto te acercas.
      if (this.behavior === 'thief') {
        this.zig = (this.zig || 0) + dt;
        const near = dist < 300, a = Math.atan2(-dy, -dx) + Math.sin(this.zig * 2.2) * 0.7;
        const k = near ? 1 : 0.35;
        const vx0 = Math.cos(a) * spd * k, vy0 = Math.sin(a) * spd * k;
        const ox = this.x, oy = this.y;
        this.x += (vx0 + this.kx) * dt; this.y += (vy0 + this.ky) * dt;
        this.kx *= Math.pow(0.0015, dt); this.ky *= Math.pow(0.0015, dt);
        if (G.World.collide(this) && Math.hypot(this.x - ox, this.y - oy) < spd * k * dt * 0.3) this.zig += 1.4;
        if (Math.random() < dt * 6 && G.Camera.sees(this.x, this.y, 0)) G.FX.twinkle(this.x + G.U.rand(-this.r, this.r), this.y - G.U.rand(4, this.bodyH));
        this.anim.dir = G.Sprites.dirFromAngle(a);
        this.anim.loop('Walk', 1.4);
        return;
      }
      // Corredor: va a donde VAS a estar (te corta el paso si sólo huyes).
      if (this.behavior === 'runner' && pl._vx != null) {
        const lead = G.U.clamp(dist / Math.max(60, spd), 0, 1.4);
        [dx, dy] = G.U.norm(pl.x + pl._vx * lead - this.x, pl.y + pl._vy * lead - this.y);
        if (G.Camera.sees(this.x, this.y, 0) && Math.random() < dt * 10) G.FX.px(this.x - dx * 8 + G.U.rand(-4, 4), this.y, '#e8dcc0', { vy: -12, life: 0.35 });
      }

      // --- personalidad (escudos, saltos, explosión) ---
      if (this.shieldT > 0 && (this.shieldT -= dt) <= 0) this.shield = 0;
      if (this.jump) { this.updateJump(dt); return; }
      if (this.behavior === 'bomber' && this.phase === 'fuse') {
        this.pt -= dt;
        this.flash = Math.floor(this.pt * 10) % 2 ? 0.05 : 0;
        if (this.pt <= 0) { this.hp = 0; this.die(); }
        this.anim.loop('Idle');
        return;
      }
      if (this.behavior === 'bomber' && dist < this.r + pl.r + 26) { this.startFuse(); return; }
      if (this.behavior === 'shielder' || this.behavior === 'jumper') {
        this.skillCd -= dt * attackRate;
        if (this.skillCd <= 0) {
          if (this.behavior === 'shielder') { this.skillCd = 6; this.castShields(); }
          else if (!this.contactHold&&dist < 250) { this.skillCd = G.U.rand(5, 7); this.startJump(pl); return; }
          else this.skillCd = 0.5;
        }
      }

      // Si lleva rato atascado contra algo, rodea por un lado.
      if (this.sideT > 0) {
        this.sideT -= dt;
        const a = Math.atan2(dy, dx) + this.side * 1.25;
        dx = Math.cos(a); dy = Math.sin(a);
      }

      // Camino alrededor de los obstáculos (los que no vuelan).
      if (!this.flying && this.phase !== 'dash' && this.sideT <= 0) {
        const pd = G.Path.dirFor(this, pl);
        if (pd && !(this.keepsDistance() && dist < (this.def.range || 200) * 0.82)) { dx = pd[0]; dy = pd[1]; }
      }

      let vx = dx * spd, vy = dy * spd;
      let animBase = 'Walk';

      if(this.contactHold>0){vx*=.02;vy*=.02;animBase='Idle';}
      else if (this.boss) {
        [vx, vy, animBase] = this.bossMove(dt, pl, dist, dx, dy, spd);
      } else if (this.behavior === 'charger') {
        this.pt -= dt * (this.phase === 'walk' ? attackRate : 1);
        if (this.phase === 'walk') {
          if (dist < 200 && this.pt <= 0&&!G.LeaderJohto?.anchored(this)) {
            this.phase = 'aim'; this.pt = 0.55;
            this.anim.play('Charge', { speed: 1.6 });
          }
        } else if (this.phase === 'aim') {
          vx = vy = 0; animBase = 'Idle';
          if (this.pt <= 0) {
            this.phase = 'dash'; this.pt = 0.42;
            this.dx = dx; this.dy = dy;
            this.anim.play('Attack', { speed: 1.4 });
            G.FX.ring(this.x, this.y, this.r, this.r * 2.4, '#ff6b6b', 0.25, 2);
          }
        } else if (this.phase === 'dash') {
          vx = this.dx * spd * 3.4; vy = this.dy * spd * 3.4;
          if (this.pt <= 0) { this.phase = 'walk'; this.pt = 1.1; }
        }
      } else if (this.keepsDistance()) {
        const range = this.def.range || 200;
        const keep = range * 0.82;
        // Recta hacia ti (no el camino) para alejarse.
        const [ddx, ddy] = G.U.norm(pl.x - this.x, pl.y - this.y);
        if (dist < keep * 0.75) { vx = -ddx * spd * 0.8; vy = -ddy * spd * 0.8; }
        else if (dist < keep) { vx *= 0.1; vy *= 0.1; animBase = 'Idle'; }
        this.shotCd -= dt * attackRate;
        if (this.shotCd <= 0 && dist < range) {
          this.shotCd = this.def.shotCd || 2;
          this.special(pl, ddx, ddy);
        }
      }

      // --- integración ---
      const ox = this.x, oy = this.y;
      this.x += this.kx * dt; this.y += this.ky * dt;
      this.kx *= Math.pow(0.0015, dt); this.ky *= Math.pow(0.0015, dt);
      this.x += vx * dt; this.y += vy * dt;

      const want = Math.hypot(vx, vy) * dt;
      const collided = this.flying ? !!G.World.clampToArena?.(this) : G.World.collide(this);
      const got = Math.hypot(this.x - ox, this.y - oy);
      if (collided) {
        // ¿Ha avanzado bastante menos de lo que quería?
        if (want > 0.5 && got < want * 0.35) {
          this.stuckT += dt;
          if (this.stuckT > 0.35 && this.sideT <= 0) {
            this.sideT = 0.7; this.stuckT = 0;
            this.side = Math.random() < 0.5 ? -1 : 1;
          }
        } else this.stuckT = 0;
        if (want > 0.25 && (got < want * 0.45 || G.U.dist2(this.x, this.y, this.wallAnchorX, this.wallAnchorY) < 28 * 28)) {
          if (this.wallStuckT <= 0) { this.wallAnchorX = ox; this.wallAnchorY = oy; }
          this.wallStuckT += dt;
        } else {
          this.wallStuckT = 0; this.wallAnchorX = this.x; this.wallAnchorY = this.y;
        }
      } else if (this.wallStuckT > 0) {
        if (G.U.dist2(this.x, this.y, this.wallAnchorX, this.wallAnchorY) > 28 * 28) {
          this.wallStuckT = 0; this.wallAnchorX = this.x; this.wallAnchorY = this.y;
        } else if (want > 0.25 && got >= want * 0.6) {
          this.wallStuckT = Math.max(0, this.wallStuckT - dt * 2);
        }
      }

      // --- animación ---
      const moving = Math.abs(vx) + Math.abs(vy) > 2;
      const faceA = this.phase === 'dash' ? Math.atan2(this.dy, this.dx)
                  : moving ? Math.atan2(vy, vx) : Math.atan2(pl.y - this.y, pl.x - this.x);
      this.anim.dir = G.Sprites.dirFromAngle(faceA);
      this.anim.loop(moving ? animBase : 'Idle', moving ? Math.max(0.6, spd / 70) : 1);
    }

    // ---------------- jefes ----------------
    // Cada jefe (y cada legendario de las grietas) tiene 4 ataques: 2 de
    // cerca (Pisotón siempre + Embestida o Salto) y 2 de lejos según su tipo.
    // Va alternando entre ir a por ti y pelear a distancia, así que el que
    // dispara también se te echa encima y el de cuerpo a cuerpo también
    // dispara. Todo avisa en el suelo. Por debajo de la mitad de vida se
    // enfurece: más rápido, menos espera y a veces encadena dos ataques.

    bossInit() {
      const T = this.types, has = (...xs) => xs.some(x => T.includes(x));
      const melee = ['slam', G.U.hash(this.dex, 3, 7) < 0.5 ? 'dash' : 'leap'];
      const pref = has('fire', 'ground', 'poison', 'rock', 'grass') ? 'rain'
                 : has('electric', 'psychic', 'dragon', 'ice', 'steel') ? 'beam'
                 : has('fairy', 'ghost', 'water', 'flying') ? 'nova' : 'volley';
      const others = ['rain', 'beam', 'nova', 'volley'].filter(x => x !== pref);
      const ranged = [pref, others[Math.floor(G.U.hash(this.dex, 5, 9) * 3) % 3]];
      const far = this.behavior === 'ranged';
      this.ai = { melee, ranged, farLike: far ? 0.65 : 0.35, mode: far ? 'far' : 'close', modeT: G.U.rand(6, 8),
                  cd: 1.6, cast: null, fury: false, side: Math.random() < 0.5 ? -1 : 1 };
    }

    bossMove(dt, pl, dist, dx, dy, spd) {
      if (!this.ai) this.bossInit();
      const ai = this.ai;
      if (!ai.fury && this.hp < this.maxHp * 0.5) this.enrage();
      const k = ai.fury ? 1.25 : 1;
      if (ai.cast) return this.bossCast(dt, pl);
      ai.modeT -= dt; ai.cd -= dt * k * G.Abilities.pressure(this)*(G.TypeBonds?.enemyRate(this)||1)*(G.BossCombat?.rateMul?.(this)||1);
      // Alterna siempre: en su distancia favorita está más rato (7-9 s) que en la otra (4-5 s).
      if (ai.modeT <= 0) {
        ai.mode = ai.mode === 'far' ? 'close' : 'far';
        ai.modeT = (ai.mode === 'far') === (ai.farLike > 0.5) ? G.U.rand(7, 9) : G.U.rand(4, 5);
        ai.side = -ai.side;
      }
      let vx = dx * spd * k * 1.1, vy = dy * spd * k * 1.1;
      const [ddx, ddy] = G.U.norm(pl.x - this.x, pl.y - this.y);
      if (ai.mode === 'far') {
        if (dist < 170) { vx = -ddx * spd; vy = -ddy * spd; }
        else if (dist < 300) { vx = -ddy * spd * 0.55 * ai.side; vy = ddx * spd * 0.55 * ai.side; }   // te rodea
      }
      if (ai.cd <= 0) {
        let id = null;
        if (ai.mode === 'close') {
          const ok = ai.melee.filter(m => m === 'slam' ? dist < 125 : dist < 320);
          // De vez en cuando, aunque esté cerca, también dispara.
          id = ok.length && Math.random() < 0.8 ? G.U.pick(ok) : dist < 480 ? G.U.pick(ai.ranged) : null;
        } else {
          id = dist < 115 ? 'slam' : dist < 430 ? G.U.pick(ai.ranged) : null;
        }
        if (id) this.bossStart(id, pl);
      }
      return [vx, vy, 'Walk'];
    }

    enrage() {
      this.ai.fury = true;
      this.spd *= 1.15;
      if (!this.judge) G.Spawner.say('¡' + this.name + ' se ha enfurecido!', 2.4);
      G.FX.ring(this.x, this.y, this.r, this.r * 5, '#ff4a4a', 0.6, 5);
      G.Camera.kick(0.5);
      G.Audio.sfx('boss');
    }

    hazard(h) {
      return G.Hazards.add(Object.assign({ sourceKind: 'ranged', sourceId: this.id }, h,
        { dmg: G.Abilities.enemyDamage(this, h.dmg, h.sourceKind || 'ranged') }));
    }

    bossStart(id, pl) {
      const ai = this.ai, windFactor=this.expedition?.5:1, f = (ai.fury ? 0.8 : 1)*windFactor, type = this.atkType;
      const col = G.U.TYPE_COLOR[type] || '#ff7a9e';
      const ang = Math.atan2(pl.y - this.y, pl.x - this.x);
      const c = ai.cast = { id, t: 0, wind: 0.6 * f, after: 0.35, ang };
      switch (id) {
        case 'slam':       // pisotón: onda alrededor
          c.wind = 0.85 * f;
          this.hazard({ kind: 'zone', sourceKind: 'contact', x: this.x, y: this.y, r: 96 + this.r, delay: c.wind, dmg: this.dmg * 1.3, type, color: col });
          this.anim.play('Charge', { speed: 1.2 });
          break;
        case 'dash':       // embestida en línea recta
          c.wind = 0.75 * f; c.len = 330; c.dur = 0.32;
          this.hazard({ kind: 'beam', sourceKind: 'contact', x: this.x, y: this.y, angle: ang, len: c.len + this.r, w: this.r * 2 + 16,
                          delay: c.wind + c.dur, dmg: this.dmg * 1.2, type, color: col });
          this.anim.play('Charge', { speed: 1.3 });
          break;
        case 'leap':       // salto y caída sobre ti
          this.jump = { sx: this.x, sy: this.y, tx: pl.x, ty: pl.y, t: -0.5 * f, dur: 0.65 };
          this.hazard({ kind: 'zone', sourceKind: 'contact', x: pl.x, y: pl.y, r: 82, delay: 0.5 * f + 0.65, dmg: this.dmg * 1.25, type, color: col });
          this.anim.play('Charge', { speed: 1.4 });
          ai.cast = null; ai.cd = G.U.rand(1.4, 2) + 0.6;
          break;
        case 'rain': {     // zonas que caen alrededor de ti
          const n = ai.fury ? 6 : 4;
          for (let i = 0; i < n; i++) {
            const a = i ? Math.random() * 6.2832 : 0, d = i ? G.U.rand(40, 120) : 0;
            this.hazard({ kind: 'zone', x: pl.x + Math.cos(a) * d, y: pl.y + Math.sin(a) * d * 0.8, r: 50,
                            delay: 1.05*windFactor + i * 0.12, dmg: this.shotDmg() * 1.15, type, color: col });
          }
          c.wind = 0.5*windFactor; this.anim.play('Shoot');
          break;
        }
        case 'beam': {     // rayos en abanico
          const n = ai.fury ? 5 : 3, sp = ai.fury ? 0.42 : 0.5;
          for (let i = 0; i < n; i++) {
            this.hazard({ kind: 'beam', x: this.x, y: this.y, angle: ang + (i - (n - 1) / 2) * sp, len: 400, w: 26,
                            delay: 1.0*windFactor, dmg: this.shotDmg() * 1.2, type, color: col });
          }
          c.wind = 1.0*windFactor; c.after = 0.25; this.anim.play('Charge', { speed: 1.1 });
          break;
        }
        case 'volley':     // abanico de disparos
        case 'nova':       // anillo de disparos
          c.wind = (id === 'nova' ? 0.7 : 0.5) * f;
          this.anim.play('Charge', { speed: 1.4 });
          G.FX.ring(this.x, this.y, this.r, this.r * 2.4, col, c.wind, 2);
          break;
      }
    }

    bossCast(dt, pl) {
      const ai = this.ai, c = ai.cast;
      c.t += dt;
      if (c.id === 'dash' && c.t >= c.wind) {
        if (!c.go) { c.go = true; this.anim.play('Attack', { speed: 1.6 }); }
        if (c.t >= c.wind + c.dur) return this.bossEnd();
        const sp = c.len / c.dur;
        return [Math.cos(c.ang) * sp, Math.sin(c.ang) * sp, 'Walk'];
      }
      if (c.t >= c.wind && !c.fired) {
        c.fired = true;
        const [ax, ay] = G.U.norm(pl.x - this.x, pl.y - this.y);
        if (c.id === 'volley') this.shoot(ax, ay, 1.1, ai.fury ? 9 : 7, 0.8);
        else if (c.id === 'nova') { const n = ai.fury ? 18 : 14; this.shoot(ax, ay, 6.2832 * (n - 1) / n, n, 0.7); }
        else if (c.id === 'slam') this.anim.play('Attack', { speed: 1.4 });
      }
      if (c.t >= c.wind + c.after) return this.bossEnd();
      return [0, 0, 'Idle'];
    }

    bossEnd() {
      const ai = this.ai;
      ai.cast = null;
      ai.cd = G.U.rand(1.3, 2.0);
      if (ai.fury && Math.random() < 0.35) ai.cd = 0.3;    // encadena otro
      return [0, 0, 'Idle'];
    }

    keepsDistance() { return ['ranged', 'fan', 'beamer', 'zoner', 'healer', 'summoner'].includes(this.behavior); }

    shotDmg() { return (this.def.shotDmg || 10) * (this.dmg / this.def.dmg); }

    /** Disparo normal de enemigo (uno, o varios en abanico). */
    shoot(ax, ay, spread = 0, n = 1, k = 1) {
      const sp = 190, type = this.atkType;
      const base = Math.atan2(ay, ax);
      for (let i = 0; i < n; i++) {
        const a = base + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread);
        const shot = G.Projectiles.spawn({
          x: this.x, y: this.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          dmg: G.Abilities.enemyDamage(this, this.shotDmg() * k, 'ranged'), r: 7, life: 2.4, friendly: false, color: '#ff7a9e', mtype: type, sourceId:this.id,
          vis: G.VFX.forType(type)
        });
        if (G.Coop.isHost) G.Coop.enemyShot(shot, type);
      }
      this.anim.play('Shoot');
      G.FX.ring(this.x, this.y - G.LIFT, 4, 14, '#ff7a9e', 0.2, 2);
    }

    /** Lo que hace cada personalidad cuando le toca (anfitrión / solitario). */
    special(pl, dx, dy) {
      const col = G.U.TYPE_COLOR[this.atkType] || '#ff7a9e';
      switch (this.behavior) {
        case 'fan': { const n = this.def.fanN || 5; this.shoot(dx, dy, n === 3 ? 0.6 : 0.9, n, 0.65); break; }
        case 'beamer':
          // Rayo con aviso: primero se ve la franja en el suelo.
          this.hazard({ kind: 'beam', x: this.x, y: this.y, angle: Math.atan2(dy, dx), len: 360, w: 22,
                          delay: 1.0, dmg: this.shotDmg() * 1.05, type: this.atkType, color: col });
          this.anim.play('Charge', { speed: 1.2 });
          break;
        case 'zoner': {
          const n = G.U.randInt(1, this.def.zones || 3);
          for (let i = 0; i < n; i++) {
            this.hazard({ kind: 'zone', x: pl.x + (i ? G.U.rand(-70, 70) : 0), y: pl.y + (i ? G.U.rand(-55, 55) : 0), r: 44,
                            delay: 1.2, dmg: this.shotDmg() * 0.95, type: this.atkType, color: col });
          }
          this.anim.play('Shoot');
          break;
        }
        case 'healer': this.healAround(); break;
        case 'summoner': this.summon(); break;
        default: this.shoot(dx, dy);
      }
    }

    healAround() {
      if (this.dead || this.remote || this.supportUses <= 0) return false;
      const near = G.EnemyMgr.queryCircle(this.x, this.y, 150).filter(e => !e.dead && e.hp < e.maxHp);
      if (!near.length) return false;
      this.supportUses--;
      // 7 % de la vida (era 15 %: con varios curanderos curaban más de lo que
      // pegabas), y más cuanto más fuerte pegas, pero cada vez menos: con el
      // doble de ataque cura un 27 % más, con 10 veces más un 124 %, y como
      // mucho ×2,5. (Como los enemigos que tienen más vida si haces más daño.)
      const pow = Math.max(1, ...G.Game.everyone().map(p => (p.atk > 0 && p.baseAtk > 0 ? p.atk / p.baseAtk : 1)));
      const k = 0.07 * Math.min(2.5, Math.pow(pow, 0.35));
      let n = 0;
      for (const e of near) {
        G.Abilities.healEnemy(e, e.maxHp * k);
        G.FX.burst(e.x, e.y - e.bodyH * 0.6, '#7dffb0', 5, 60);
        n++;
      }
      this.anim.play('Charge');
      G.FX.ring(this.x, this.y, 8, 150, '#5fe08a', 0.5, 3);
      if (G.Coop.isHost) G.Coop.broadcast(['fxr', Math.round(this.x), Math.round(this.y), 150, '#5fe08a']);
      if (n && G.Camera.sees(this.x, this.y, 0)) G.Audio.sfx('heal');
      return true;
    }

    castShields() {
      if (this.dead || this.remote || this.supportUses <= 0) return false;
      const near = G.EnemyMgr.queryCircle(this.x, this.y, 160).filter(e => !e.dead)
        .sort((a, b) => G.U.dist2(a.x, a.y, this.x, this.y) - G.U.dist2(b.x, b.y, this.x, this.y)).slice(0, 6);
      if (!near.length) return false;
      this.supportUses--;
      for (const e of near) { e.shield = Math.max(e.shield, e.maxHp * 0.35); e.shieldT = 8; }
      this.anim.play('Charge');
      G.FX.ring(this.x, this.y, 8, 160, '#7fc8ff', 0.5, 3);
      if (G.Coop.isHost) G.Coop.broadcast(['fxr', Math.round(this.x), Math.round(this.y), 160, '#7fc8ff']);
      return true;
    }

    summon() {
      this.minions = this.minions.filter(m => !m.dead && G.EnemyMgr.get(m.id));
      // Con el tope general de enemigos (menos Pokémon en pantalla), con un pequeño margen.
      if (this.minions.length >= 4 || G.EnemyMgr.count > G.Spawner.CAP + 15) return;
      const dex = this.def.minion || this.dex;
      const mon = G.DEX_BY[dex];
      const def = { dex, name: mon ? mon.name : '', hp: Math.round(this.def.hp * 0.35), spd: Math.round(this.def.spd * 1.1),
                    dmg: Math.round(this.def.dmg * 0.6), xp: Math.max(1, Math.round(this.def.xp * 0.25)), behavior: 'chase' };
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * 6.2832;
        const m = new Enemy(def, this.x + Math.cos(a) * 30, this.y + Math.sin(a) * 22, this.sc || { hp: 1, spd: 1, dmg: 1 });
        if(this.expedition){m.expedition=true;if(G.Expedition?.run?.kind==='elite')m.makeElite();}
        if(Math.random()<(G.Difficulty?G.Difficulty.eliteChance():.005))m.makeElite();
        G.EnemyMgr.add(m);
        this.minions.push(m);
        G.FX.burst(m.x, m.y - 8, '#c47bff', 8, 90);
      }
      this.anim.play('Charge');
      G.FX.ring(this.x, this.y, 8, 50, '#c47bff', 0.4, 3);
    }

    startFuse() {
      if(G.LeaderJohto?.damp())return;
      this.phase = 'fuse'; this.pt = 1.0;
      this.hazard({ kind: 'zone', x: this.x, y: this.y, r: 62, delay: 1.0, dmg: this.dmg * 1.4, type: this.atkType, color: '#ff7b3d' });
    }

    startJump(pl) {
      const tx = pl.x, ty = pl.y;
      if(G.LeaderJohto?.anchored(this))return;
      this.jump = { sx: this.x, sy: this.y, tx, ty, t: -0.45, dur: 0.6 };
      this.anim.play('Charge', { speed: 1.4 });
      this.hazard({ kind: 'zone', sourceKind: 'contact', x: tx, y: ty, r: 50, delay: 1.05, dmg: this.dmg * 1.2, type: this.atkType,
                      color: G.U.TYPE_COLOR[this.atkType] || '#ff7a9e' });
    }

    /** Salto: se agacha, vuela en arco y cae donde estabas. */
    updateJump(dt) {
      const j = this.jump;
      j.t += dt;
      if (j.t < 0) { this.anim.loop('Idle'); return; }
      const k = Math.min(1, j.t / j.dur);
      this.x = j.sx + (j.tx - j.sx) * k;
      this.y = j.sy + (j.ty - j.sy) * k;
      this.jumpLift = Math.sin(k * Math.PI) * 46;
      this.anim.dir = G.Sprites.dirFromAngle(Math.atan2(j.ty - j.sy, j.tx - j.sx));
      if (k >= 1) {
        this.jump = null; this.jumpLift = 0;
        if (!this.flying) G.World.collide(this); else G.World.clampToArena?.(this);
        this.anim.play('Attack', { speed: 1.4 });
      }
    }

    /** Lo llama combat.js cuando te toca: anima el golpe. */
    strike(pl) {
      if (!this.anim.busy()) {
        this.anim.dir = G.Sprites.dirFromAngle(Math.atan2(pl.y - this.y, pl.x - this.x));
        this.anim.play('Attack', { speed: 1.5 });
      }
    }

    draw(ctx) {
      const alpha = this.dead ? G.U.clamp(this.fade / 0.5, 0, 1) : 1;
      if (alpha <= 0) return;

      const dep = G.Expedition?.enemyDepartProgress?.() || 0;
      if (dep > 0) {
        const ease = 1 - Math.pow(1 - dep, 2.2);
        const vanishAlpha = alpha * Math.max(0, 1 - dep * 1.12);
        const ringAlpha = Math.sin(dep * Math.PI) * 0.72;
        const sc = Math.max(0.06, 1 - ease * 0.88);
        const lift = (this.flying && !this.boss ? 1 + Math.sin(this.bob) * 1.5 : 0) + (this.jumpLift || 0) + ease * 26;
        ctx.save();
        if (ringAlpha > 0.01) {
          ctx.strokeStyle = `rgba(216,180,255,${ringAlpha.toFixed(3)})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(this.x, this.y, this.r * (0.7 + ease * 1.45), this.r * (0.35 + ease * 0.65), 0, 0, 6.2832);
          ctx.stroke();
          for (let k = 0; k < 4; k++) {
            const ang = k * 1.5708 + dep * 3.2;
            const dist = this.r * (0.4 + ease * 1.6);
            const sx = this.x + Math.cos(ang) * dist;
            const sy = this.y - this.bodyH * 0.4 - ease * 30 + Math.sin(ang) * dist * 0.45;
            ctx.fillStyle = `rgba(240,215,255,${(ringAlpha * 0.95).toFixed(3)})`;
            ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.5, 3.2 * (1 - dep)), 0, 6.2832); ctx.fill();
          }
        }
        if (vanishAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = vanishAlpha * 0.65;
          G.Sprites.drawShadow(ctx, this.spriteDex, this.x, this.y, this.scale * sc);
          ctx.restore();
          ctx.translate(this.x, this.y - lift);
          ctx.scale(sc, sc * (1 + dep * 0.22));
          ctx.translate(-this.x, -this.y);
          this.anim.draw(ctx, this.x, this.y, { flash: dep < 0.35, alpha: vanishAlpha });
        }
        ctx.restore();
        return;
      }

      const gold = this.golden || this.behavior === 'thief' || (this.remote && !this.boss && G.Events.golden);
      if ((this.boss || this.shiny || gold) && !this.dead) {
        ctx.save();
        ctx.globalAlpha = (gold && !this.boss ? 0.32 : 0.22) + Math.sin(this.bob * 0.5) * 0.06;
        ctx.fillStyle = this.ai && this.ai.fury ? '#ff4a4a' : this.shiny ? '#9ae6ff' : gold ? '#ffd23f' : '#ffd95e';
        ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r * 1.6, this.r * 0.6, 0, 0, 6.2832); ctx.fill();
        ctx.restore();
      }

      const lift = (this.flying && !this.boss ? 1 + Math.sin(this.bob) * 1.5 : 0) + (this.jumpLift || 0);
      if (alpha < 1) {
        ctx.save();
        ctx.globalAlpha = alpha;
        G.Sprites.drawShadow(ctx, this.spriteDex, this.x, this.y, this.scale);
        this.anim.draw(ctx, this.x, this.y - lift, { flash: this.flash > 0, alpha });
        ctx.restore();
      } else {
        G.Sprites.drawShadow(ctx, this.spriteDex, this.x, this.y, this.scale);
        this.anim.draw(ctx, this.x, this.y - lift, { flash: this.flash > 0, alpha: 1 });
      }

      if (this.dead) return;
      if(this.elite){
        const t=performance.now()/1000;ctx.save();ctx.strokeStyle='#bc65ff';ctx.lineWidth=3;ctx.globalAlpha=.65;
        ctx.beginPath();ctx.ellipse(this.x,this.y,this.r*1.6,this.r*.65,0,0,6.2832);ctx.stroke();
        for(let i=0;i<5;i++){const a=t*2+i*6.2832/5;G.VFX.draw(ctx,'star','psychic',this.x+Math.cos(a)*this.r*1.6,this.y-this.bodyH*.35+Math.sin(a)*this.r*.65,{scale:.7,frame:(t*12)|0});}
        ctx.restore();
      }

      if(this.classStunT>0){const t=performance.now()/1000;for(let i=0;i<3;i++){const a=t*4+i*Math.PI*2/3;G.VFX.draw(ctx,'star','class:bloom',this.x+Math.cos(a)*this.r,this.y-this.bodyH-8+Math.sin(a)*3,{scale:.65,frame:(t*12)|0});}}
      // 冰系羁绊冰冻晶块特效：半透明棱柱冰棺 + 地面霜环 + 闪烁冰晶反光（清晰标识冻结目标）
      const iceLeft = Math.max(this.typeBondState?.frozen || 0, this.freezeT > 0.28 ? this.freezeT : 0);
      if (iceLeft > 0) {
        const t = performance.now() / 1000;
        const flicker = iceLeft < 0.35 ? (0.62 + 0.35 * Math.sin(t * 36)) : 0.94;
        const pw = Math.max(30, this.r * 2.65);
        const ph = Math.max(34, this.bodyH * 1.38);
        const cx = this.x, cy = this.y - lift - this.bodyH * 0.45;
        ctx.save();
        // Ground frost patch
        ctx.globalAlpha = 0.52 * flicker;
        ctx.fillStyle = '#8ef0ff';
        ctx.beginPath();
        ctx.ellipse(this.x, this.y + 1, pw * 0.56, Math.max(7, this.r * 0.46), 0, 0, 6.2832);
        ctx.fill();
        ctx.strokeStyle = '#e8ffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Pre-baked translucent faceted crystal ice prison encasing the enemy
        const tex = getIcePrisonTex();
        if (tex) {
          ctx.globalAlpha = flicker;
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(tex, cx - pw * 0.5, cy - ph * 0.52, pw, ph);
        }
        // Subtle crisp frost star glints on corners (skipped in calm mode)
        if (!G.Settings?.get?.('calm')) {
          const pulse = 0.65 + 0.35 * Math.sin(t * 9 + this.id);
          ctx.globalAlpha = pulse * flicker;
          ctx.fillStyle = '#ffffff';
          const gx = cx - pw * 0.28, gy = cy - ph * 0.30, gs = 4.5;
          ctx.fillRect(gx - gs, gy - 1, gs * 2, 2);
          ctx.fillRect(gx - 1, gy - gs, 2, gs * 2);
          const gx2 = cx + pw * 0.26, gy2 = cy + ph * 0.14, gs2 = 3.2;
          ctx.fillRect(gx2 - gs2, gy2 - 1, gs2 * 2, 2);
          ctx.fillRect(gx2 - 1, gy2 - gs2, 2, gs2 * 2);
        }
        ctx.restore();
      }
      if (this.bloomMarks > 0) {
        const badge = bloomBadge(this.bloomMarks);
        if (badge) {
          const sc = this.boss ? 1.2 : 1;
          const bw = badge.width * sc, bh = badge.height * sc;
          ctx.drawImage(badge, (this.x - bw * 0.5) | 0, (this.y - this.bodyH - (this.boss ? 20 : 12) - bh * 0.5) | 0, bw, bh);
        }
      }

      // Escudo: burbuja azul.
      if (this.shield > 0 || (this.net && this.net.st & 4)) {
        ctx.save();
        ctx.globalAlpha = 0.35 + Math.sin(this.bob) * 0.08;
        ctx.strokeStyle = '#9fd8ff'; ctx.lineWidth = 2;
        ctx.fillStyle = 'rgba(127,200,255,.14)';
        ctx.beginPath(); ctx.ellipse(this.x, this.y - this.bodyH * 0.45, this.r * 1.5, this.bodyH * 0.65, 0, 0, 6.2832);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      // 生得护盾外观展示（护盾激活 / 破盾眩晕 / 充能中）
      const is = this.boss ? G.BossCombat?.innate?.(this) : null;
      if (is) {
        const t = performance.now() / 1000;
        const cx = this.x, cy = this.y - this.bodyH * 0.48;
        const rx = Math.max(this.r * 1.55, 28), ry = Math.max(this.bodyH * 0.68, 30);
        if (!Number.isFinite(cx) || !Number.isFinite(cy) || !(rx > 0) || !(ry > 0)) { /* skip invalid geometry */ }
        else {
        ctx.save();
        if (is.state === 'active') {
          const pulse = 0.75 + Math.sin(t * 4) * 0.14;
          const tex = getInnateShieldTex();
          if (tex) { ctx.imageSmoothingEnabled = true; ctx.drawImage(tex, cx - rx, cy - ry, rx * 2, ry * 2); }
          ctx.strokeStyle = '#79ebff'; ctx.lineWidth = 2.6; ctx.globalAlpha = pulse;
          ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = '#ffe999'; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.85;
          const rot = -t * 0.9;
          for (let seg = 0; seg < 8; seg++) {
            const a0 = rot + seg * (Math.PI / 4);
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx + 5, ry + 5, 0, a0, a0 + 0.45);
            ctx.stroke();
          }
        } else if (is.state === 'stunned') {
          ctx.strokeStyle = '#ff9843'; ctx.lineWidth = 2.2; ctx.globalAlpha = 0.45 + Math.sin(t * 8) * 0.25;
          for (let seg = 0; seg < 8; seg++) {
            const a0 = seg * (Math.PI / 4);
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx, ry, 0, a0, a0 + 0.35);
            ctx.stroke();
          }
        } else if (is.state === 'charging') {
          const frac = Math.max(0, Math.min(1, is.charge / Math.max(1e-6, is.max)));
          ctx.strokeStyle = 'rgba(185,147,255,0.3)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = '#c59bff'; ctx.lineWidth = 3; ctx.globalAlpha = 0.9;
          ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
        }
        ctx.restore();
        }
      }

      if (this.burn > 0 || this.abilityBurn || this.poison > 0 || (this.net && this.net.st & 3)) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = this.burn > 0 || this.abilityBurn || (this.net && this.net.st & 1) ? '#ff8a3d' : '#c86bdc';
        ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r * 1.2, this.r * 0.5, 0, 0, 6.2832); ctx.fill();
        ctx.restore();
      }

      // Apoyos: icono encima, para saber a quién ir primero.
      G.TypeBonds?.drawEnemy(ctx,this);
      const SUP = { healer: 'heart', shielder: 'shield', summoner: 'friends' };
      if (SUP[this.behavior]) G.Icons.draw(ctx, SUP[this.behavior], Math.round(this.x - 6), Math.round(this.y - this.bodyH - (this.hp < this.maxHp ? 26 : 18)), 12);
      if (this.staticT > 0 || this.unnerveT > 0) G.Icons.draw(ctx, this.staticT > 0 ? 'type:electric' : 'type:psychic', Math.round(this.x + 8), Math.round(this.y - this.bodyH - 25), 12);
      if (this.fearT > 0) G.Icons.draw(ctx, 'type:dark', Math.round(this.x - 18), Math.round(this.y - this.bodyH - 25), 12);
      if (this.repelT > 0) G.Icons.draw(ctx, 'type:fighting', Math.round(this.x - 18), Math.round(this.y - this.bodyH - 25), 12);

      if (this.boss || this.hp < this.maxHp) {
        const w = this.boss ? 90 : Math.max(22, this.r * 2);
        const y = this.y - this.bodyH - 10;
        ctx.fillStyle = 'rgba(0,0,0,.6)';
        ctx.fillRect(this.x - w / 2, y, w, 3.4);
        ctx.fillStyle = this.boss ? '#ffcb3d' : '#ff5f6d';
        ctx.fillRect(this.x - w / 2, y, w * Math.max(0, this.hp / this.maxHp), 3.4);
        if (is) {
          const sy = y + 4.4;
          const frac = is.state === 'active' ? is.hp / is.max : is.state === 'stunned' ? is.stunT / 8 : is.charge / is.max;
          ctx.fillStyle = 'rgba(0,0,0,.65)';
          ctx.fillRect(this.x - w / 2, sy, w, 3.2);
          ctx.fillStyle = is.state === 'active' ? '#63e0ff' : is.state === 'stunned' ? '#ffb347' : '#b993ff';
          ctx.fillRect(this.x - w / 2, sy, w * Math.max(0, Math.min(1, frac)), 3.2);
        }
      }
    }
  }

  // ---------------- gestor ----------------

  Enemy.captainAttackSum = captainAttackSum;
  G.Enemy = Enemy;

  G.EnemyMgr = (() => {
    let list = [];            // vivos
    let corpses = [];         // cayendo / desvaneciéndose
    let pendingRespawns = []; // avisos de reaparición por atasco
    const WALL_STUCK_LIMIT = 5;
    const CELL = 52;
    const grid = new Map();
    const bucketPool = [];

    const byId = new Map();
    function clear() { list = []; corpses = []; pendingRespawns = []; for (const b of grid.values()) { b.length = 0; bucketPool.push(b); } grid.clear(); byId.clear(); }
    function all() { return list; }
    function add(e) {
      list.push(e);
      byId.set(e.id, e);
      if (G.Coop.isHost) G.Coop.enemyAdded(e);
      return e;
    }
    function get(id) { return byId.get(id); }

    /** Copia local de un enemigo del anfitrión (cooperativo). */
    function addRemote(o) {
      if (byId.has(o.id)) return byId.get(o.id);
      const def = { dex: o.dex, mega: o.mega, hp: o.hp, spd: 0, dmg: o.dmg, xp: 0, behavior: o.beh || 'remote', networkStats: true };
      const e = new Enemy(def, o.x, o.y, { hp: 1, spd: 1, dmg: 1 }, o.boss);
      e.id = o.id;
      e.remote = true; e.legend=!!o.legend;
      if (o.shiny) e.makeShiny();
      if(o.elite)e.makeElite(false);
      e.maxHp = o.hp; e.hp = o.hp;
      e.net = { x: o.x, y: o.y, vx: 0, vy: 0, age: 0, dir: 0, anim: 0, st: 0 };
      list.push(e);
      byId.set(e.id, e);
      return e;
    }

    // --- arena de la grieta ---
    let stashed = null;

    /** Guarda los enemigos del mapa mientras dura la arena. */
    function stash() {
      stashed = list.filter(e => !e.dead);
      for (const e of stashed) byId.delete(e.id);
      list = []; corpses = []; pendingRespawns = [];
    }

    /** Al volver: quita los de la arena y devuelve los del mapa (avisando a los demás). */
    function restore() {
      for (const e of list) { byId.delete(e.id); if (G.Coop.isHost) G.Coop.enemyGone(e, false); }
      list = []; corpses = []; pendingRespawns = [];
      for (const e of stashed || []) add(e);
      stashed = null;
    }

    /** Invitado: borra las copias (llegarán otra vez del anfitrión). */
    function clearRemote() {
      for (const e of list) if (e.remote) byId.delete(e.id);
      list = list.filter(e => !e.remote);
      corpses = corpses.filter(e => !e.remote);
    }

    /** Quita una copia (el anfitrión dice que ha caído o que se ha alejado). */
    function removeRemote(id, died) {
      const e = byId.get(id);
      if (!e) return;
      byId.delete(id);
      if (died) { e.die(); G.Progress.kill(e); }
      const i = list.indexOf(e);
      if (i >= 0) list.splice(i, 1);
      if (died) corpses.push(e);
    }

    function key(cx, cy) { return (cx + 1048576) * 2097152 + (cy + 1048576); }

    function rebuildGrid() {
      for (const b of grid.values()) { b.length = 0; bucketPool.push(b); }
      grid.clear();
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.dead) continue;
        const k = key(Math.floor(e.x / CELL), Math.floor(e.y / CELL));
        let b = grid.get(k);
        if (!b) { b = bucketPool.length ? bucketPool.pop() : []; grid.set(k, b); }
        b.push(e);
      }
    }

    /** Enemigos vivos cuyo círculo toca este círculo (con fallback lineal para radios grandes). */
    function forEachInCircle(x, y, r, fn) {
      const n = list.length;
      if (!n) return;
      const c0x = Math.floor((x - r) / CELL) - 1, c1x = Math.floor((x + r) / CELL) + 1;
      const c0y = Math.floor((y - r) / CELL) - 1, c1y = Math.floor((y + r) / CELL) + 1;
      const cells = (c1x - c0x + 1) * (c1y - c0y + 1);
      if (cells > n) {
        for (let i = 0; i < n; i++) {
          const e = list[i];
          if (e.dead) continue;
          const dx = e.x - x, dy = e.y - y, rr = r + e.r;
          if (dx * dx + dy * dy <= rr * rr) fn(e);
        }
        return;
      }
      for (let cy = c0y; cy <= c1y; cy++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          const b = grid.get(key(cx, cy));
          if (!b) continue;
          for (let i = 0; i < b.length; i++) {
            const e = b[i];
            if (e.dead) continue;
            const dx = e.x - x, dy = e.y - y, rr = r + e.r;
            if (dx * dx + dy * dy <= rr * rr) fn(e);
          }
        }
      }
    }

    function queryCircle(x, y, r) {
      const out = [];
      const n = list.length;
      if (!n) return out;
      const c0x = Math.floor((x - r) / CELL) - 1, c1x = Math.floor((x + r) / CELL) + 1;
      const c0y = Math.floor((y - r) / CELL) - 1, c1y = Math.floor((y + r) / CELL) + 1;
      const cells = (c1x - c0x + 1) * (c1y - c0y + 1);
      if (cells > n) {
        for (let i = 0; i < n; i++) {
          const e = list[i];
          if (e.dead) continue;
          const dx = e.x - x, dy = e.y - y, rr = r + e.r;
          if (dx * dx + dy * dy <= rr * rr) out.push(e);
        }
        return out;
      }
      for (let cy = c0y; cy <= c1y; cy++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          const b = grid.get(key(cx, cy));
          if (!b) continue;
          for (let i = 0; i < b.length; i++) {
            const e = b[i];
            if (e.dead) continue;
            const dx = e.x - x, dy = e.y - y, rr = r + e.r;
            if (dx * dx + dy * dy <= rr * rr) out.push(e);
          }
        }
      }
      return out;
    }

    function separate(dt) {
      for (const e of list) {
        if (e.dead || e.immobile) continue;
        const cx = Math.floor(e.x / CELL), cy = Math.floor(e.y / CELL);
        let px = 0, py = 0, n = 0;
        outer: for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            const b = grid.get(key(cx + i, cy + j));
            if (!b) continue;
            for (let k = 0; k < b.length; k++) {
              const o = b[k];
              if (o === e || o.dead) continue;
              const min = (e.r + o.r) * 0.82;
              const dx = e.x - o.x, dy = e.y - o.y;
              const d2 = dx * dx + dy * dy;
              if (d2 > min * min || d2 < 1e-4) continue;
              const d = Math.sqrt(d2);
              const f = (min - d) / min;
              px += (dx / d) * f; py += (dy / d) * f;
              if (++n >= 6) break outer;
            }
          }
        }
        if (n) {
          const hold=e.contactHold>0?.05:1;
          e.x += px * 42 * dt*hold;
          e.y += py * 42 * dt*hold;
          if (!e.flying) G.World.collide(e); else G.World.clampToArena?.(e);
        }
      }
    }

    /** El jugador vivo más cercano (los caídos no atraen a nadie). */
    function nearestPlayer(players, x, y) {
      let best = null, bd = Infinity;
      for (const p of players) {
        if (p.dead) continue;
        const d = G.U.dist2(x, y, p.x, p.y);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    }

    /**
     * @param players  [jugador local, ...compañeros]. Las estadísticas de la
     *                 run (derrotados, jefes) se apuntan en el primero.
     */
    // Segundos que un rezagado tiene que llevar fuera de la vista antes de volver por delante.
    const LAG_T = 2.5;

    function update(dt, players) {
      if (!Array.isArray(players)) players = [players];
      const pl = players[0];
      // Velocidad suavizada de cada jugador (vale también para los compañeros).
      for (const p of players) {
        if (p._px != null && dt > 0) {
          const k = Math.min(1, dt * 5);
          p._vx += ((p.x - p._px) / dt - p._vx) * k; p._vy += ((p.y - p._py) / dt - p._vy) * k;
          if (Math.abs(p.x - p._px) > 200 || Math.abs(p.y - p._py) > 200) p._vx = p._vy = 0;    // teletransporte
        } else { p._vx = 0; p._vy = 0; }
        p._px = p.x; p._py = p.y;
      }
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e) continue;
        if (e.remote) e.netUpdate(dt);
        else {
          const near = players.length === 1 ? pl : (nearestPlayer(players, e.x, e.y) || pl);
          e._near = near;
          e.update(dt, near);
        }
      }
      rebuildGrid();
      if (!G.Coop.active || G.Coop.isHost) separate(dt);
      const outerR = G.Camera.outerRadius() + 40, outerR2 = outerR * outerR;
      for (let i = list.length - 1; i >= 0; i--) {
        if (i >= list.length) continue;
        const e = list[i];
        if (!e || e.remote) continue;
        if (e.dead) {
          pl.kills++;
          if(G.Game.scoreKill)G.Game.scoreKill(e);
          if (e.boss && !e.judge) pl.bosses++;
          G.Progress.kill(e);
          corpses.push(e);
          list.splice(i, 1);
          byId.delete(e.id);
          if (G.Coop.isHost) G.Coop.enemyGone(e, true);
          continue;
        }
        const near = e._near || pl;
        // El duende del tesoro se escapa si no lo atrapas a tiempo.
        if (e.behavior === 'thief' && (e.life -= dt) <= 0) {
          G.FX.burst(e.x, e.y - 10, '#ffd23f', 16, 140);
          G.Spawner.say('¡' + e.name + ' se ha escapado!', 2.4);
          list.splice(i, 1); byId.delete(e.id);
          if (G.Coop.isHost) G.Coop.enemyGone(e, false);
          continue;
        }
        if (e.wallStuckT >= WALL_STUCK_LIMIT) {
          if (G.Camera.sees(e.x, e.y, 40)) G.FX.ring(e.x, e.y, e.r * 0.5, e.r * 1.8, '#9ca3af', 0.25, 2);
          list.splice(i, 1);
          byId.delete(e.id);
          if (G.Coop.isHost) G.Coop.enemyGone(e, false);
          if (G.Expedition?.active && G.Expedition.inCombat && G.Expedition.requeueEnemy) {
            G.Expedition.requeueEnemy(e, near);
          } else {
            const pt = findFreeNear(near, Math.max(16, e.r));
            e.resetFullState(pt[0], pt[1]);
            pendingRespawns.push({ enemy: e, left: 2 });
          }
          continue;
        }
        if (e.boss || e.shiny || G.Rift.inArena) continue;
        // Rezagados: los que se quedan atrás mientras corres y llevan un rato
        // FUERA DE LA VISTA (de todos) vuelven a salir por delante de ti. Así
        // no se puede huir sin más, y nunca desaparece uno que estés viendo.
        const d2 = G.U.dist2(e.x, e.y, near.x, near.y);
        const unseen = d2 > outerR2 && !G.Camera.sees(e.x, e.y, 60);
        if (unseen) {
          const sp = Math.hypot(near._vx || 0, near._vy || 0);
          const behind = sp > 40 && ((e.x - near.x) * near._vx + (e.y - near.y) * near._vy) < -0.2 * Math.sqrt(d2) * sp;
          if (behind) e.lagT += dt;
        } else e.lagT = 0;
        if ((unseen && e.lagT > LAG_T) || d2 > 1400 * 1400) {
          e.lagT = 0;
          if (!G.Spawner.ahead(e, near) && !e.expedition) { list.splice(i, 1); byId.delete(e.id); if (G.Coop.isHost) G.Coop.enemyGone(e, false); }
        }
      }
      for (let i = corpses.length - 1; i >= 0; i--) {
        if (i >= corpses.length || !corpses[i]) continue;
        if (corpses[i].remote) corpses[i].netUpdate(dt); else corpses[i].update(dt, pl);
        if (corpses[i] && corpses[i].fade <= 0) corpses.splice(i, 1);
      }
      if (corpses.length > 120) corpses.splice(0, corpses.length - 120);
      for (let i = pendingRespawns.length - 1; i >= 0; i--) {
        if (i >= pendingRespawns.length || !pendingRespawns[i]) continue;
        pendingRespawns[i].left -= dt;
        if (pendingRespawns[i].left <= 0) {
          const w = pendingRespawns.splice(i, 1)[0];
          if (w?.enemy) add(w.enemy);
        }
      }
    }

    function findFreeNear(anchor, radius = 20) {
      const maxR = Math.max(180, G.Camera?.outerRadius?.() || 300);
      for (let i = 0; i < 24; i++) {
        const a = Math.random() * Math.PI * 2, d = 100 + Math.sqrt(Math.random()) * maxR;
        const px = anchor.x + Math.cos(a) * d, py = anchor.y + Math.sin(a) * d;
        if ((!G.World.isFree || G.World.isFree(px, py, radius)) && (!G.World.arenaContains || G.World.arenaContains(px, py, radius + 16))) return [px, py];
      }
      for (let r = 100; r <= maxR + 180; r += 40) {
        for (let j = 0; j < 32; j++) {
          const a = j * Math.PI / 16, px = anchor.x + Math.cos(a) * r, py = anchor.y + Math.sin(a) * r;
          if ((!G.World.isFree || G.World.isFree(px, py, radius)) && (!G.World.arenaContains || G.World.arenaContains(px, py, radius + 16))) return [px, py];
        }
      }
      return [anchor.x, anchor.y];
    }

    function drawWarnings(ctx) {
      if (!pendingRespawns.length) return;
      ctx.save(); ctx.textAlign = 'center'; ctx.font = 'bold 15px sans-serif';
      for (const w of pendingRespawns) {
        const e = w.enemy, r = e.boss ? 65 : 30, k = 1 - w.left / 2;
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(k * Math.PI * 8) ** 2;
        ctx.fillStyle = '#571438'; ctx.strokeStyle = '#fff494'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(e.x, e.y, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillText('! ' + Math.max(0, w.left).toFixed(1), e.x, e.y + 5);
      }
      ctx.restore();
    }

    /** Lo que hay que dibujar ordenado por Y junto al resto de la escena. */
    function drawables(cam) {
      const out = [];
      for (const e of corpses) if (cam.sees(e.x, e.y, 80)) out.push(e);
      for (const e of list) if (cam.sees(e.x, e.y, 80)) out.push(e);
      return out;
    }

    function bossAlive() { return list.some(e => e.boss && !e.dead); }
    function shinies() { return list.filter(e => e.shiny && !e.dead); }

    return { clear, all, add, get, addRemote, removeRemote, stash, restore, clearRemote, update, drawables, drawWarnings, findFreeNear, queryCircle, forEachInCircle, rebuildGrid, bossAlive, shinies, nearestPlayer,
             get count() { return list.length; }, get pendingCount() { return pendingRespawns.length; } };
  })();
})();
