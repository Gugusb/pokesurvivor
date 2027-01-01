/* ============ player.js — el Pokémon que controlas ============
 * (x, y) son los PIES. Sólo UN movimiento está activo a la vez: se dispara
 * solo y se cambia con 1-4 / Q / E. Cada disparo reproduce la animación de
 * ataque de Mundo Misterioso que le toca (Attack, Shoot o Charge).
 */
G.Player = class Player {
  /**
   * @param mon   entrada de G.DEX
   * @param perks mejoras permanentes ya resueltas (ver data/upgrades.js)
   * @param ivDex entrada inicial; cada evolución lee su propia entrada
   */
  constructor(mon, perks = {}, shiny = false, ivDex = mon.dex, initialIV = null) {
    this.mon = mon;
    this.dex = mon.dex;
    this.ivDex = ivDex || mon.dex;
    this.spriteDex = mon.dex; this.megaForm = null;
    this.shiny = shiny && G.Sprites.hasShiny(mon.dex);
    this.anim = new G.Sprites.Animator(mon.dex, 1, this.shiny);
    this.x = 0; this.y = 0;
    this.hitKnockback = null;
    this.r = G.Sprites.bodyRadius(mon.dex);
    this.bodyH = G.Sprites.bodyHeight(mon.dex);

    this.atkMul = perks.atkMul || 1;
    this.damageBonus = 0;
    this.permanentGrowth={...(perks.statGrowth||{})};this.specTokens=0;
    this.attackDebuff = 0; this.attackDebuffT = 0;
    this.spdMul = perks.spdMul || 1;
    this.cdMul = perks.cdMul || 1;
    this.dmgReduce = perks.dmgReduce || 0;
    this.regenFlat = perks.regen || 0;
    this.regenBase = perks.regenBase || 0;
    this.magnet = 78 * (perks.magnetMul || 1);
    this.xpMul = perks.xpMul || 1;
    this.baseCoinMul = perks.coinMul || 1;

    const ivs = initialIV ? G.MonProgression.normalizeIV(initialIV) : G.MonProgression ? G.MonProgression.values(this.dex) : Array(8).fill(16);
    const ivm = G.MonProgression ? ivs.map(G.MonProgression.ivMod) : Array(8).fill(1);
    this.statGrowth = Object.assign({hp:0,atk:0,spa:0,defense:0,spdef:0,spd:0,agility:0,stamina:0},perks.statGrowth);
    this.baseHp = mon.hp * ivm[0];
    this.baseAgility = (G.MonProgression?.agilityBase(mon) || 80) * ivm[6];
    this.baseStamina = (G.MonProgression?.staminaBase(mon) || 80) * ivm[7];
    this.maxPpBonus = perks.maxPpBonus || 0; this.ppRetention=perks.ppRetention||0; this.tempPP = 0; this.ppPotionReady=0;
    this.flatHpBonus = perks.hp || 0;
    this.hoennPaidHp = 0;
    this.maxHp = this.baseHp * (1 + this.statGrowth.hp) + this.flatHpBonus;
    this._syncedMaxHp = this.maxHp;
    this.hp = this.maxHp;
    this.baseSpd = mon.spd * ivm[2];
    this.baseAtk = mon.atk * ivm[1];
    this.baseSpa = (mon.spa ?? mon.atk) * ivm[3];
    this.baseDefense = mon.defense ? mon.defense * ivm[4] : 1;
    this.baseSpDef = mon.spdef ? mon.spdef * ivm[5] : 1;
    this.ability = G.Abilities.equipped(G.DB.save, mon.dex);
    this.snowHealCd = 0; this.syncCd = 0;

    this.moves = [];           // todos los movimientos aprendidos
    this.slots = [];           // huecos: cada uno, una lista de movimientos que se lanzan a la vez
    this.active = 0;           // hueco activo
    this.maxMoves = 4;         // huecos
    this.bonds = 0;            // vínculos por usar (premio de los legendarios)

    this.buffs = {
      atk: { n: 0, t: 0, amount: 0 },
      spd: { n: 0, t: 0, amount: 0 },
      def: { n: 0, t: 0, amount: 0 },
      regen: { n: 0, t: 0, amount: 0 }
    };

    this.level = 1;
    this.xp = 0;
    this.xpNext = Player.xpFor(1);
    this.kills = 0;
    this.bosses = 0;
    this.rerolls = 0;          // veces que ha cambiado las cartas de nivel en esta run
    this.rerollBonus = perks.rerolls || 0;   // cambios comprados en Mejoras (más el gratis)
    this.critChance = perks.crit || 0;       // probabilidad de golpe crítico (Mejoras)
    this.banned = new Set();                 // movimientos vetados (Mejoras → Veto): no salen en las cartas
    this.bind = {};                          // movimiento -> hueco fijo (0-3), elegido en Mejoras
    this.coins = 0;            // monedas recogidas en esta run
    this.t1 = 0; this.t10 = 0; // tickets del gacha recogidos en esta run
    this.dmgDealt = 0;

    this.invuln = 0;
    this.kbImmune = 0;
    this.dashGuardT = 0;
    this.flash = 0;
    this.aim = Math.PI / 2;
    this.moveAngle = Math.PI / 2;
    this.walking = false;
    this.inLiquid = false;
    this.lavaTick = 0;
    this.attackFace = 0;       // tiempo que sigue mirando al objetivo tras atacar
    this.dead = false;
    this.power = null;         // poder de altar activo: { def, t, dur }
    this.slowT = 0;            // pegado por una trampa
    this.item = null; this.specialItems={};
    this.activeItem=G.Equipment?.active(G.DB.save,this.ivDex)||null;this.activeItemCd=0;          // objeto equipado (data/items.js), uno por run
    this.bellHeal = 0;         // curación pendiente del Cascabel Concha
    this.statsTaken = {};      // mejoras de stat cogidas (condición de evolución)
    if (G.Mega) G.Mega.init(this, G.DB.save);
    if (G.ZMoves) G.ZMoves.init(this, G.DB.save);
  }

  /** Segundos que hay que estar junto a un compañero caído para levantarlo. */
  static get REVIVE_TIME() { return 3; }

  // (×2 y luego ×4 el 2026-10-10: se subía de nivel demasiado rápido.)
  static xpFor(level) {
    return Math.floor((8 + level * 6 + Math.pow(level, 1.75) * 1.6) * 4);
  }

  cy() { return this.y; }

  // ---------------- stats efectivos ----------------
  buffStacks(b) { return G.Mega ? G.Mega.buffStacks(this, b.n) : b.n; }
  buffFraction(stat) { const b = this.buffs[stat]; return this.buffStacks(b) * b.amount; }
  get attackMultiplier() { return Math.max(0, this.atkMul +
    G.Abilities.attackBonus(this) - (G.Abilities.has(this, 'defiant')||(G.LeaderJohto?.guts(this)||G.LeaderHoenn?.guts(this)||G.LeaderSinnoh?.guts(this)||G.LeaderUnova?.guts(this)) ? 0 : this.attackDebuff)); }
  attackParts(key) {
    const isSpa = key === 'spa';
    const base = (isSpa ? this.baseSpa : this.baseAtk)
      + (G.TypeBonds?.baseBonus(this, key) || 0)
      + (G.SquadTraits?.flat(this, key) || 0)
      + (G.UniqueItems?.attackFlat?.(this, key) || 0);
    let add = (this.statGrowth[key] || 0)
      + (G.TrainerTalents?.attackPct(this) || 0)
      + (G.Squad?.growth(this, 'atk') || 0)
      + this.buffFraction('atk')
      + (G.UniqueItems?.attackBonus?.(this) || 0)
      + (G.SpecialBonds?.attackBonus?.(this) || 0);
    let penalty = 1;
    const merge = f => {
      if (!Number.isFinite(f)) return;
      if (f <= 0) { penalty = 0; return; }
      if (f >= 1) add += (f - 1);
      else penalty *= f;
    };
    merge(this.atkMul);
    const abBonus = G.Abilities.attackBonus(this) || 0;
    if (abBonus >= 0) add += abBonus;
    else penalty *= Math.max(0, 1 + abBonus);
    const ignoreDebuff = G.Abilities.has(this, 'defiant')
      || G.LeaderJohto?.guts(this) || G.LeaderHoenn?.guts(this)
      || G.LeaderSinnoh?.guts(this) || G.LeaderUnova?.guts(this);
    if (!ignoreDebuff && this.attackDebuff > 0) penalty *= Math.max(0, 1 - this.attackDebuff);
    merge(G.SquadTraits?.factor(this, key) || 1);
    merge(G.LeaderAbilities?.factor(this, key) || 1);
    const typeBond = G.TypeBonds?.statFactor?.(this, key) || 1;
    const mega = G.Mega?.statFactor?.(this, key) || 1;
    const total = Math.max(0, base * Math.max(0, 1 + add) * penalty * typeBond * mega);
    return { base, add, penalty, typeBond, mega, total };
  }
  get atk() { return this.attackParts('atk').total; }
  get spa() { return this.attackParts('spa').total; }
  agilityParts(m = null) {
    const base = this.baseAgility;
    const mul = (this.statGrowth.agility || 0)
      + (G.Squad?.growth(this, 'agility') || 0)
      + ((G.SquadTraits?.factor(this, 'agility') || 1) - 1)
      + ((G.LeaderAbilities?.factor(this, 'agility') || 1) - 1)
      + (m ? ((G.LeaderAbilities?.agility(this, m) || 1) - 1) : 0)
      + (m && this.isSquadMember ? (G.SquadBonds?.agilityPct ? G.SquadBonds.agilityPct(this, m) : ((G.SquadBonds?.agility(this, m) || 1) - 1)) : 0)
      + (G.UniqueItems?.agilityBonus?.(this) || 0)
      + (G.SpecialBonds?.agilityBonus?.(this) || 0)
      + (G.FateEvents?.agilityBonus?.(this) || 0);
    const extra = (G.Items?.agilityBonus?.(this) || 0)
      + (G.SquadTraits?.flat(this, 'agility') || 0)
      + (G.SquadTraits?.agilityExtra?.(this) || 0)
      + (G.TypeBonds?.baseBonus(this, 'agility') || 0)
      + (G.TypeBonds?.agilityFlat?.(this) || 0)
      + (G.TrainerTalents?.agilityExtra?.(this) || 0);
    const typeBond = G.TypeBonds?.statFactor?.(this, 'agility') || 1;
    const total = Math.max(0, (base * Math.max(0.1, 1 + mul) + extra) * typeBond * (G.Mega?.statFactor?.(this, 'agility') || 1));
    return { base, mul, extra, typeBond, total };
  }
  get agility() { return this.agilityParts(null).total; }
  staminaParts() {
    const base = this.baseStamina * (1 + (G.TrainerTalents?.staminaBasePct(this) || 0))
      + (G.TypeBonds?.baseBonus(this, 'stamina') || 0)
      + (G.SquadTraits?.flat(this, 'stamina') || 0);
    let add = (this.statGrowth.stamina || 0)
      + (G.Squad?.growth(this, 'stamina') || 0)
      + (G.UniqueItems?.staminaBonus?.(this) || 0);
    let penalty = 1;
    const merge = f => {
      if (!Number.isFinite(f)) return;
      if (f <= 0) { penalty = 0; return; }
      if (f >= 1) add += (f - 1);
      else penalty *= f;
    };
    merge(G.SquadTraits?.factor(this, 'stamina') || 1);
    merge(G.LeaderAbilities?.factor(this, 'stamina') || 1);
    const typeBond = G.TypeBonds?.statFactor?.(this, 'stamina') || 1;
    const mega = G.Mega?.statFactor?.(this, 'stamina') || 1;
    const total = Math.max(0, base * Math.max(0, 1 + add) * penalty * typeBond * mega);
    return { base, add, penalty, typeBond, mega, total };
  }
  get stamina() { return this.staminaParts().total; }
  get agilityCooldown() { return G.MonProgression ? G.MonProgression.cooldownFactor(this.agility) : 1; }
  get ppInterval() { return G.MonProgression ? G.MonProgression.ppInterval(this.stamina) : 1; }
  isPrimaryMove(m) { const group=this.slots.find(g=>g.some(x=>x===m||x.id===m?.id));return !group||group===this.activeGroup(); }
  agilityFor(m) { return this.agilityParts(m).total * (this.isSquadMember ? 0.8 : (this.isPrimaryMove(m) ? 1 : 0.5)); }
  staminaFor(m) { return this.stamina*(this.isPrimaryMove(m)?1:.5); }
  agilityCooldownFor(m) { return G.MonProgression?G.MonProgression.cooldownFactor(this.agilityFor(m)):this.agilityCooldown; }
  ppIntervalFor(m,primary=this.isPrimaryMove(m)) { return G.MonProgression?G.MonProgression.ppInterval(this.stamina*(primary?1:.5)):this.ppInterval; }
  maxHpParts() {
    const base = this.baseHp
      + (G.TypeBonds?.baseBonus(this, 'hp') || 0)
      + (G.SquadTraits?.flat(this, 'hp') || 0);
    let add = (this.statGrowth.hp || 0)
      + (G.Squad?.growth(this, 'hp') || 0)
      + (G.TrainerTalents?.hpBonusPct?.(this) || 0)
      + (G.UniqueItems?.maxHpBonus?.(this) || 0)
      + (G.SpecialBonds?.maxHpBonus?.(this) || 0);
    let penalty = 1;
    const merge = f => {
      if (!Number.isFinite(f)) return;
      if (f <= 0) { penalty = 0; return; }
      if (f >= 1) add += (f - 1);
      else penalty *= f;
    };
    merge(G.SquadTraits?.factor(this, 'hp') || 1);
    merge(G.LeaderAbilities?.factor(this, 'hp') || 1);
    const typeBond = G.TypeBonds?.statFactor?.(this, 'hp') || 1;
    const quality = this.isSquadMember ? (G.ExpeditionQuality?.factors(this).hp || 1) : 1;
    const mega = G.Mega?.statFactor?.(this, 'hp') || 1;
    const flat = (this.flatHpBonus || 0) + (this.hoennPaidHp || 0);
    const total = Math.max(1, (base * Math.max(0.1, 1 + add) * penalty * typeBond + flat) * quality * mega)
      + (G.SquadTraits?.shared?.(this, 'hp') || 0);
    return { base, add, penalty, typeBond, flat, quality, mega, total };
  }
  syncMaxHp(preserveRatio = true) {
    if (this._syncedMaxHp != null && Math.abs(this.maxHp - this._syncedMaxHp) > 1e-4) return this.maxHp;
    const next = this.maxHpParts().total;
    if (Math.abs(next - this.maxHp) > 1e-8) {
      if (preserveRatio) {
        const ratio = this.maxHp > 0 ? Math.max(0, Math.min(1, this.hp / this.maxHp)) : 1;
        this.maxHp = next;
        this.hp = this.dead ? 0 : Math.min(this.maxHp, this.maxHp * ratio);
      } else {
        const delta = next - this.maxHp;
        this.maxHp = next;
        if (!this.dead) this.hp = Math.min(this.maxHp, Math.max(1, this.hp + delta));
      }
    }
    this._syncedMaxHp = this.maxHp;
    return this.maxHp;
  }
  growStat(key, fraction) {
    this.statGrowth[key]=(this.statGrowth[key]||0)+fraction;
    if (key === 'hp') {
      if (this._syncedMaxHp != null && Math.abs(this.maxHp - this._syncedMaxHp) > 1e-4) {
        this.addMaxHp(this.baseHp * fraction);
      } else {
        this.syncMaxHp(false);
      }
    }
  }
  attackFor(move) {
    return move?.damageClass === 'special'
      ? this.spa * 0.65 + this.atk * 0.35
      : this.atk * 0.65 + this.spa * 0.35;
  }
  defenseParts(key) {
    const isSpDef = key === 'spdef';
    const base = (isSpDef ? this.baseSpDef : this.baseDefense)
      + (G.TypeBonds?.baseBonus(this, key) || 0)
      + (G.SquadTraits?.flat(this, key) || 0);
    let add = (this.statGrowth[key] || 0) + this.buffFraction('def')
      + (G.UniqueItems?.defenseBonus?.(this, key) || 0)
      + (G.SpecialBonds?.defenseBonus?.(this, key) || 0);
    let penalty = 1;
    const merge = f => {
      if (!Number.isFinite(f)) return;
      if (f <= 0) { penalty = 0; return; }
      if (f >= 1) add += (f - 1);
      else penalty *= f;
    };
    merge(G.TrainerTalents?.defFactor(this) || 1);
    merge(G.SquadTraits?.factor(this, key) || 1);
    merge(G.LeaderAbilities?.factor(this, key) || 1);
    const typeBond = G.TypeBonds?.statFactor?.(this, key) || 1;
    const mega = G.Mega?.statFactor?.(this, key) || 1;
    const total = Math.max(0.1, base * Math.max(0, 1 + add) * penalty * typeBond * mega)
      + (G.SquadTraits?.shared?.(this, key) || 0);
    return { base, add, penalty, typeBond, mega, total };
  }
  defenseFor(source) {
    const kind = source?.kind;
    if (kind === 'contact' || kind === 'melee') return this.defenseParts('defense').total;
    if (kind === 'ranged' || kind === 'projectile' || kind === 'beam') return this.defenseParts('spdef').total;
    return 1;
  }
  speedParts() {
    if (this.actorStunT > 0 || G.LeaderUnova?.immobile(this)) {
      return { base: this.baseSpd, add: 0, penalty: 0, typeBond: 1, mega: 1, env: 0, total: 0 };
    }
    const base = this.baseSpd
      + (G.TypeBonds?.baseBonus(this, 'spd') || 0)
      + (G.SquadTraits?.flat(this, 'spd') || 0);
    let add = (this.statGrowth.spd || 0)
      + this.buffFraction('spd')
      + (G.TrainerTalents?.speedPct(this) || 0)
      + (G.UniqueItems?.speedBonus?.(this) || 0);
    let penalty = 1;
    const merge = f => {
      if (!Number.isFinite(f)) return;
      if (f <= 0) { penalty = 0; return; }
      if (f >= 1) add += (f - 1);
      else penalty *= f;
    };
    merge(this.spdMul);
    const growthSpd = G.Abilities.state(this).growthSpeed || 0;
    if (growthSpd >= 0) add += growthSpd; else penalty *= Math.max(0, 1 + growthSpd);
    add += 0.07 * (G.Items?.count(this, 'choicescarf') || 0);
    const abSpd = G.Abilities.speedBonus(this) || 0;
    if (abSpd >= 0) add += abSpd; else penalty *= Math.max(0, 1 + abSpd);
    merge(G.SquadTraits?.factor(this, 'spd') || 1);
    merge(G.LeaderAbilities?.factor(this, 'spd') || 1);
    const typeBond = G.TypeBonds?.speed(this) || 1;
    const mega = G.Mega?.statFactor?.(this, 'spd') || 1;
    const envImmune = G.LeaderKalos?.terrainImmune(this) || G.UniqueItems?.terrainSlowImmune?.(this);
    const w = envImmune ? 1 : G.Weather.speedFor(this.mon.types);
    const slow = envImmune ? 1 : this.inLiquid ? G.World.liquidEffect(this.mon.types).slow || 1 : 1;
    const env = (G.Abilities.slowImmune(this) ? 1 : ((G.LeaderJohto?.floating(this) || G.LeaderHoenn?.floating(this) || G.LeaderSinnoh?.floating(this)) ? 1 : slow) * w * (this.slowT > 0 ? 0.5 : 1))
      * G.Abilities.movementFactor(this)
      * (G.ZMoves && G.ZMoves.busy(this) ? 0.001 : 1);
    const total = Math.max(0, base * Math.max(0, 1 + add) * penalty * typeBond * mega * env);
    return { base, add, penalty, typeBond, mega, env, total };
  }
  get spd() { return this.speedParts().total; }
  get reduction() { return Math.max(0, this.dmgReduce + 0.04 * (G.Items?.count(this, 'assaultvest') || 0)); }
  get flatRegen() { return this.regenFlat + this.baseHp*this.regenBase + this.maxHp*.003*(G.Items?.count(this,'leftovers')||0)+this.baseHp*(G.Squad?.growth(this,'regen')||0)+(G.TypeBonds?.regen(this)||0)+(G.UniqueItems?.flatRegenBonus?.(this)||0); }
  get missingHpRegen() { return this.buffFraction('regen') + (G.TypeBonds?.missingHpRegen?.(this) || 0); }
  get regen() { return this.flatRegen + Math.max(0,this.maxHp-this.hp)*this.missingHpRegen; }
  regenerate(dt) {
    if (this.dead || !(dt > 0) || this.hp >= this.maxHp) return;
    const missing = this.maxHp-this.hp, rate = this.missingHpRegen, flat = this.flatRegen;
    // Integrate missing-HP healing continuously so frame rate cannot change its yield.
    const leaderRegen=G.LeaderAbilities?.regen(this)??1;const healed = leaderRegen*(rate > 0 ? (missing+flat/rate)*-Math.expm1(-rate*dt) : flat*dt);
    if (healed > 0) {this.hp = Math.min(this.maxHp,this.hp+healed);G.LeaderAbilities?.healEvent(this,healed);G.UniqueItems?.onHealed?.(this,healed);}
  }
  get effectiveXpMul() { return (G.ExpeditionSupplies?.xpFactor(this)||1)*this.xpMul * (G.LeaderAbilities?.xp(this)||1) * G.Abilities.xpFactor(this) * (1+.06*(G.Items?.count(this,'luckyegg')||0)) * (G.FailureProtection?.xpFactor(this)||1); }

  get coinMul(){return this.baseCoinMul*(1+.1*(G.Items?.count(this,'amuletcoin')||0));}

  // ---------------- movimientos ----------------
  addMove(id) {
    if (this.slots.length >= this.maxMoves || this.hasMove(id)) return false;
    const m = G.Moves.instance(id, 1);
    this.moves.push(m);
    const group = [m];
    this.slots.push(group);
    this.arrange();
    // Se cambia al nuevo, salvo si estás usando un vínculo (no te quita el grupo).
    if (!(this.slots[this.active] && this.slots[this.active].length > 1)) this.setActive(this.slots.indexOf(group));
    return true;
  }

  /**
   * Huecos fijos (Mejoras → Atajos): cada movimiento con hueco elegido se pone
   * en ese número para la memoria muscular (Confusión siempre en el 1...).
   * Mientras no tengas tantos movimientos, va al más cercano; los demás
   * rellenan los huecos libres en el orden en que los aprendiste.
   */
  arrange() {
    const n = this.slots.length;
    if (n < 2 || !this.bind) return;
    const cur = this.slots[this.active];
    const want = g => { let k = Infinity; for (const m of g) if (this.bind[m.id] != null) k = Math.min(k, this.bind[m.id]); return k; };
    const out = new Array(n).fill(null);
    const bound = this.slots.filter(g => want(g) < Infinity).sort((a, b) => want(a) - want(b));
    for (const g of bound) {
      let p = Math.min(want(g), n - 1);
      while (p >= 0 && out[p]) p--;                          // ocupado: el de antes
      if (p < 0) { p = 0; while (out[p]) p++; }              // o el primero libre
      out[p] = g;
    }
    for (const g of this.slots) if (!out.includes(g)) out[out.indexOf(null)] = g;
    this.slots = out;
    if (cur) this.active = out.indexOf(cur);
  }

  hasMove(id) { return this.moves.some(m => m.id === id); }

  setActive(i) {
    if (G.ZMoves && G.ZMoves.busy(this)) return G.ZMoves.choose(this, i);
    if (i < 0 || i >= this.slots.length || i === this.active) return;
    G.BreakItems?.switched(this,this.activeGroup(),this.slots[i]);
    this.active = i;
    G.Audio.sfx('select');
    const m = this.slots[i][0];
    G.FX.ring(this.x, this.y - G.LIFT * 0.5, 6, this.r * 3.4, G.U.TYPE_COLOR[m.type], 0.3, 3);
  }

  cycle(dir) {
    if (!this.slots.length) return;
    this.setActive((this.active + dir + this.slots.length) % this.slots.length);
  }

  // ---------------- vínculos (fusiones) ----------------
  // Cada legendario vencido da un vínculo. Con él se juntan movimientos en un
  // solo hueco y se lanzan a la vez. Sólo crece un grupo (hasta BOND_MAX); si
  // no hay ninguno a medias, el vínculo une dos movimientos sueltos.
  static get BOND_MAX() { return 4; }

  /** Lo que se puede hacer ahora con un vínculo: añadir a un grupo o unir dos sueltos. */
  bondOptions() {
    const loose = this.slots.filter(s => s.length === 1).map(s => s[0]);
    const grow = this.slots.find(s => s.length > 1 && s.length < Player.BOND_MAX);
    if (grow) return loose.length ? { mode: 'add', group: grow, loose } : null;
    return loose.length >= 2 ? { mode: 'pair', group: null, loose } : null;
  }

  /** Junta `moves` (sueltos) en el grupo `group` (o en uno nuevo) y gasta un vínculo. */
  fuse(moves, group = null) {
    const target = group || this.slots.find(s => s[0] === moves[0]);
    for (const m of moves) {
      if (target.includes(m)) continue;
      const i = this.slots.findIndex(s => s.length === 1 && s[0] === m);
      if (i < 0) continue;
      this.slots.splice(i, 1);
      target.push(m);
    }
    this.arrange();
    this.active = this.slots.indexOf(target);
    this.bonds = Math.max(0, this.bonds - 1);
    G.Projectiles.clearOrbs(this);
    return target;
  }

  /** Movimientos que se lanzan ahora (el grupo del hueco activo). */
  activeGroup() { return this.slots[this.active] || []; }

  activeMove() { return this.activeGroup()[0]; }

  /**
   * Lo llama combat.js al lanzar un movimiento. Elige la animación de PMD y la
   * acelera si la recarga es más corta que la animación, para que encadene.
   */
  cast(m) {
    const anim = { melee: 'Attack', beam: 'Shoot', projectile: 'Shoot', nova: 'Attack',
                   aura: 'Charge', buff: 'Charge', orbit: 'Charge', boomerang: 'Shoot', chain: 'Shoot',
                   mine: 'Charge', meteor: 'Charge', turret: 'Charge', dash: 'Attack', trail: 'Walk', cone: 'Shoot' }[m.kind] || 'Attack';
    G.LeaderAbilities?.onCast(this,m);G.Audio.sfx('shot', { kind: m.kind, type: m.type });G.TrainerTalents?.onCast(this,m);G.SquadSupport?.cast(this,m);
    if (!this.remote && !m.extraCast && (m.def?.innate || G.Moves?.INNATE_BY_ID?.[m.id])) G.Research?.recordInnateCast?.(this.dex);
    if (m.kind === 'trail'||!this.isSquadMember&&!this.isPrimaryMove(m)) return;
    // No reinicies una animación que va por la mitad: se vería a tirones.
    if (this.anim.busy() && this.anim.progress() < 0.65) return;
    const meta = G.Sprites.animMeta(this.spriteDex, anim);
    const len = meta ? meta.d.reduce((a, b) => a + b, 0) / 60 : 0.4;
    const cd = Math.max(0.12, G.Combat?.effectiveCooldown ? G.Combat.effectiveCooldown(this, m) : ((m.baseCd ?? m.cd) * this.cdMul * (this.agilityCooldownFor(m) || 1)));
    this.anim.play(anim, { speed: Math.max(1, len / (cd * 0.9)) });
    this.attackFace = 0.35;
  }

  // ---------------- daño y curación ----------------
  // Short cooldowns leave 10% of the cast interval without dash protection.
  // Post-hit immunity has its own timer and is never extended by a dash.
  grantDashGuard(cooldown) {
    if (this.dead || !(cooldown > 0) || !Number.isFinite(cooldown)) return false;
    const duration = (cooldown < 0.3 ? cooldown * 0.9 : 0.3) + (G.UniqueItems?.dashGuardBonus?.(this) || 0);
    this.dashGuardT = Math.max(this.dashGuardT, duration);
    return true;
  }
  /**
   * @param type  tipo del ataque (tabla de tipos y clima); sin tipo, daño tal cual
   * @param pure  daño que no baja con la defensa ni el cuerpo a cuerpo (Arceus)
   */
  hurt(amount, type = null, pure = false, source = { kind: 'environment' }) {
    if (this.dead || !(amount > 0)) return false;
    if (G.Expedition?.inOutro) return false;
    if (G.ZMoves && G.ZMoves.immune(this)) return false;
    if (G.Dev && G.Dev.invincible) return false;
    if (type === 'electric' && G.Abilities.has(this, 'voltabsorb')) { this.heal(this.maxHp * 0.25); return false; }
    if ((this.invuln > 0 || this.dashGuardT > 0)&&source.kind!=='status') {G.LeaderJohto?.guarded?.(this,source);return false;}
    source={...source,rawAmount:amount};
    if(G.LeaderAbilities&&!G.LeaderAbilities.beforeHurt(this,type,source))return false;
    if (!G.Abilities.beforeHurt(this, source)) return false;
    if(G.TypeBonds?.block(this,source)){this.invuln=.45;return false;}
    let eff = null;
    if (type) {
      const k = G.Abilities.has(this, 'multitype') ? 1 : G.Types.mult(type, this.mon.types);
      if (k === 0) return false;
      eff = G.Types.label(k);
      amount *= k * G.Weather.mult(type) * G.Abilities.fieldDamage(type);
    }
    // Stage 1: Raw damage (type effectiveness * weather * electric field)
    // Stage 2: Base damage (raw damage divided by target defense; pure skips defense)
    // Stage 3: Effective damage (base damage / (1 + unified DR bonus) * independent vulnerability)
    // Stage 4: Final damage (effective damage after shield absorption & caps)
    const rawDamage = amount;
    const baseDamage = pure ? rawDamage : (rawDamage / this.defenseFor(source));
    let drBonus = this.reduction + (G.Squad?.slotReduction?.(this) || 0);
    if (this.activeGroup().some(m => m.kind === 'melee')) drBonus += 0.25;
    if (G.Abilities.damageReductionBonus) {
      drBonus += G.Abilities.damageReductionBonus(this, source, type);
    } else {
      const abF = G.Abilities.damageFactor(this, source, type);
      if (abF <= 0) return false;
      if (abF < 1) drBonus += (1 - abF);
    }
    if (G.Mega && this.megaDashGuard > 0) drBonus += 0.7;
    if (['environment', 'weather'].includes(source.kind)) drBonus += 0.1 * (G.Items?.count(this, 'safetygoggles') || 0);
    drBonus += G.TypeBonds?.defenseBonus ? G.TypeBonds.defenseBonus(this) : Math.max(0, 1 - (G.TypeBonds?.defense(this) || 1));
    drBonus += G.TrainerTalents?.incomingReduction ? G.TrainerTalents.incomingReduction(this, source) : Math.max(0, 1 - (G.TrainerTalents?.incoming(this, source) || 1));
    drBonus += G.SquadSupport?.reductionBonus ? G.SquadSupport.reductionBonus(this) : Math.max(0, 1 - (G.SquadSupport?.reduction(this) || 1));
    drBonus += G.UniqueItems?.drBonus?.(this) || 0;
    drBonus += G.FateEvents?.drBonus?.(this) || 0;

    const drCtx = { dr: drBonus, vuln: 1, zero: false };
    const leaderSplit = typeof G.LeaderAbilities?.incomingMod === 'function';
    if (leaderSplit) G.LeaderAbilities.incomingMod(this, type, source, drCtx);
    if (drCtx.zero) { this.invuln = .45; return false; }

    const drMult = Math.max(1, 1 + Math.max(0, drCtx.dr));
    const effectiveDamage = Math.max(1, baseDamage / drMult * Math.max(0, drCtx.vuln));
    const d = effectiveDamage;
    let finalDamage = G.TrainerTalents?.absorb(this, effectiveDamage) ?? effectiveDamage;
    finalDamage = G.LeaderAbilities?.incoming(this, finalDamage, type, leaderSplit ? Object.assign({}, source, { _leaderDrApplied: true }) : source) ?? finalDamage;
    finalDamage = G.SquadTraits?.absorb(this, finalDamage) ?? finalDamage;
    finalDamage = G.UniqueItems?.absorb?.(this, finalDamage) ?? finalDamage;
    finalDamage = G.TypeBonds?.absorb?.(this, finalDamage) ?? finalDamage;
    if (!(finalDamage > 0)) { this.invuln = .45; return false; }
    if (G.FailureProtection?.avoidLethal(this,finalDamage)) return false;
    const hpLost=Math.min(this.hp,finalDamage);
    this.hp -= finalDamage;G.TypeBonds?.onDamage(this,hpLost);
    if(G.BossCombat&&source.enemy){G.BossCombat.leech(source.enemy,hpLost,this.maxHp);G.BossCombat.onHitPlayer?.(source.enemy,this,hpLost);}
    G.Abilities.onDamage(this);
    G.Abilities.afterHurt(this, source, type);
    if(d>0&&G.Difficulty)G.Difficulty.onHurt(this);
    const canKnock = !(this.kbImmune > 0);
    if(source.kind!=='status'){
      this.invuln = 0.45*(source.kind==='contact'?(G.LeaderAbilities?.profile()?.contactIFrames||1):1);
      this.kbImmune = Math.max(this.kbImmune || 0, this.invuln * 2);
    }
    G.BreakItems?.afterHurt(this,source);
    G.UniqueItems?.afterHurt?.(this,hpLost);
    this.flash = 0.14;
    G.Audio.sfx('hurt');
    const impact = source.enemy || Number.isFinite(source.impactX)
      || ['contact', 'melee', 'ranged', 'projectile', 'beam', 'attack'].includes(source.kind);
    const impactSeverity = Math.min(1, hpLost / (this.maxHp * 0.25));
    if (impact && canKnock) this.startHitKnockback(source, impactSeverity);
    if (this === G.Game?.player) {
      G.Camera.kick(impact ? 0.8 + 0.32 * impactSeverity : 0.38);
      if (!['environment', 'weather'].includes(source.kind) || impact) G.Game.hitStop?.();
    }
    G.FX.dmgText(this.x, this.y - this.bodyH - 4, '-' + Math.max(1,Math.round(finalDamage)), eff === 'super' ? '#ff3048' : eff === 'weak' ? '#c9a0a8' : '#ff6b7a', eff === 'super');
    G.FX.burst(this.x, this.y - this.bodyH * 0.5, '#ff5f6d', 6, 90);
    G.LeaderAbilities?.hurt(this,hpLost,type,source);if (this.hp <= 0) {G.LeaderAbilities?.rescue(this);G.Abilities.saveLethal(this);}
    // Cada Banda Focus evita un golpe mortal y se consume.
    if(this.hp<=0&&this.hasItem('focussash')){
      G.Items.remove(this,'focussash');this.hp=1;this.invuln=1.2;this.kbImmune=Math.max(this.kbImmune||0,this.invuln*2);
      G.FX.dmgText(this.x,this.y-this.bodyH-16,'¡Banda Focus!','#ff9a3d',true);
      G.FX.ring(this.x,this.y,6,70,'#ff9a3d',.5,4);
    }

    if(this.hp<=0)G.TrainerTalents?.rescueCaptain(this);
    if(this.hp<=0)G.TypeBonds?.rescue?.(this);
    if (this.hp <= 0) {
      this.hp = 0; this.dead = true;
      this.hitKnockback = null;
      this.anim.play('Faint', { hold: true });
      G.Projectiles.clearOrbs(this);
      this.reviveT = 0;
    }
    G.SquadTraits?.hurt(this,hpLost,source);
    return true;
  }

  heal(amount) {
    const before = this.hp;
    G.BreakItems?.healed(this,Math.max(0,this.hp+amount-this.maxHp));
    this.hp = Math.min(this.maxHp, this.hp + amount);
    G.LeaderAbilities?.healEvent(this,Math.max(0,this.hp-before));const got = Math.round(this.hp - before);
    if (this.hp - before > 0) G.UniqueItems?.onHealed?.(this, this.hp - before);
    if (got >= 1) G.FX.dmgText(this.x, this.y - this.bodyH - 6, '+' + got, '#5fe08a');
  }

  applyAttackDebuff(amount, duration) {
    if (!(amount > 0) || !(duration > 0) || G.LeaderUnova?.status(this,'attack',null)===false||G.LeaderAbilities?.active()&&G.LeaderAbilities.profile().attackDebuffImmune || G.Abilities.has(this, 'defiant') || G.Abilities.debuffImmune(this)) return false;
    this.attackDebuff = Math.max(this.attackDebuff, Math.min(1, amount));
    this.attackDebuffT = Math.max(this.attackDebuffT, duration); return true;
  }

  addMaxHp(amount) {
    if (this._syncedMaxHp != null && Math.abs(this.maxHp - this._syncedMaxHp) > 1e-4) {
      const q = this.isSquadMember ? (G.ExpeditionQuality?.factors(this).hp || 1) : 1;
      const m = G.Mega && G.Mega.active(this) ? G.Mega.HP : 1;
      const delta = amount * q * m;
      this.maxHp = Math.max(1, this.maxHp + delta);
      if (!this.dead) this.hp = Math.min(this.maxHp, Math.max(1, this.hp + delta));
      return;
    }
    this.flatHpBonus = (this.flatHpBonus || 0) + amount;
    this.syncMaxHp(false);
  }

  /** Devuelve cuántos niveles ha subido (pueden ser varios de golpe). */
  gainXp(amount) {
    const earned=amount*this.effectiveXpMul;this.xp+=earned;G.Expedition?.recordPokemonXp?.(this,earned);
    let leveled = 0;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level++;
      G.Abilities.onLevel(this);
      this.xpNext = Player.xpFor(this.level);
      leveled++;
    }
    if(leveled){
      G.ExpeditionGrowth?.sync();
      if(!this.isSquadMember&&G.Expedition?.run?.captain===this)G.SquadTraits?.captainLevelUp?.(leveled);
    }
    return leveled;
  }

  // ---------------- objeto equipado ----------------
  hasItem(id) { return (G.Items?.count(this,id)||0)>0; }
  equip(id) { return G.Items?.gain(this,id)||false; }
  onDealt(dmg) {
    if(G.LeaderHoenn?.has(this)&&G.LeaderHoenn.f().noLeech)return;
    const n=G.Items?.count(this,'shellbell')||0;
    if(n)this.bellHeal=Math.min(.8*n,this.bellHeal+dmg*.008*n);
  }

  /** Poder de un altar (ver systems/interact.js): se aplica y se quita solo. */
  clearPower() {
    if (!this.power) return;
    const cur = this.power;
    this.power = null;
    const liveDef = typeof cur.def?.off === 'function'
      ? cur.def
      : G.Interact?.POWERS?.find(x => x.id === cur.def?.id || x.name === cur.def?.name);
    if (typeof liveDef?.off === 'function') liveDef.off(this);
  }

  addPower(def, dur) {
    if (!def) return;
    const liveDef = typeof def.on === 'function'
      ? def
      : G.Interact?.POWERS?.find(x => x.id === def.id || x.name === def.name);
    if (!liveDef) return;
    this.clearPower();
    liveDef.on(this);
    dur = G.Abilities.buffDuration(this, dur);
    this.power = { def: liveDef, t: dur, dur };
  }

  addBuff(stat, amount, dur, maxStacks) {
    const b = this.buffs[stat];
    if (!b) return;
    b.amount = amount;
    b.n = Math.min(maxStacks, b.n + 1);
    b.t = G.Abilities.buffDuration(this, dur)*(1+.1*G.Items.count(this,'lightclay'));
  }

  startHitKnockback(source, severity) {
    let dx = source.impactVx ?? 0, dy = source.impactVy ?? 0;
    if (Math.hypot(dx, dy) < 0.001 && Number.isFinite(source.impactX)) {
      dx = this.x - source.impactX;
      dy = this.y - source.impactY;
    }
    if (Math.hypot(dx, dy) < 0.001 && source.enemy) {
      dx = this.x - source.enemy.x;
      dy = this.y - source.enemy.y;
    }
    if (Math.hypot(dx, dy) < 0.001) {
      dx = -Math.cos(this.aim);
      dy = -Math.sin(this.aim);
    }
    const distance = 24 + 16 * severity;
    const [nx, ny] = G.U.norm(dx, dy);
    this.hitKnockback = { dx: nx * distance, dy: ny * distance, progress: 0 };
  }

  moveHitKnockback(dt) {
    const hit = this.hitKnockback;
    if (!hit) return false;
    const progress = Math.min(1, hit.progress + dt / 0.16);
    const fraction = (1 - hit.progress) ** 2 - (1 - progress) ** 2;
    const steps = Math.max(1, Math.ceil(Math.hypot(hit.dx, hit.dy) * fraction / 4));
    for (let i = 0; i < steps; i++) {
      const x = this.x + hit.dx * fraction / steps;
      const y = this.y + hit.dy * fraction / steps;
      if (G.World.arenaContains?.(x, y, this.r) === false || G.World.isFree?.(x, y, this.r, true) === false) {
        this.hitKnockback = null;
        return true;
      }
      this.x = x;
      this.y = y;
    }
    hit.progress = progress;
    if (progress >= 1) this.hitKnockback = null;
    return true;
  }

  // ---------------- ciclo ----------------
  update(dt) {
    this.difficultyCurseT=Math.max(0,(this.difficultyCurseT||0)-dt);
    if (G.Mega) G.Mega.tick(this, dt);
    this.megaDashGuard = Math.max(0, (this.megaDashGuard || 0) - dt);
    this.anim.update(dt);
    if (this.dead) return;
    G.BreakItems?.tick(this);
    G.UniqueItems?.tick?.(this, dt);
    this.activeItemCd=Math.max(0,this.activeItemCd-dt);
    G.Abilities.playerTick(this, dt);
    this.attackDebuffT = Math.max(0, this.attackDebuffT - dt);
    if (!this.attackDebuffT || G.Abilities.has(this, 'defiant') || G.Abilities.debuffImmune(this)) this.attackDebuff = this.attackDebuffT = 0;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.kbImmune > 0) this.kbImmune = Math.max(0, this.kbImmune - dt);
    this.dashGuardT = Math.max(0, this.dashGuardT - dt);
    if (this.flash > 0) this.flash -= dt;
    if (this.attackFace > 0) this.attackFace -= dt;

    for (const k in this.buffs) {
      const b = this.buffs[k];
      if (b.n > 0) { b.t -= dt; if (b.t <= 0) b.n = 0; }
    }
    if (this.slowT > 0) this.slowT -= dt;
    if (this.bellHeal > 0) { const h = Math.min(this.bellHeal, .8*G.Items.count(this,'shellbell')*dt); if(G.LeaderKalos?.has(this))G.LeaderKalos.itemHeal(this,h);else if(G.LeaderSinnoh?.has(this))G.LeaderSinnoh.leech(this,h);else this.hp = Math.min(this.maxHp, this.hp + h); this.bellHeal -= h; }
    if (this.power && (this.power.t -= dt) <= 0) { this.clearPower(); }
    this.regenerate(dt);

    // --- movimiento con colisiones ---
    // (En cooperativo la pausa no para el juego: sólo te quedas quieto.)
    const zDash = G.ZMoves && G.ZMoves.dashing(this);
    const knockedBack = this.moveHitKnockback(dt);
    let [ax, ay] = this.frozen || zDash || knockedBack ? [0, 0] : G.Input.axis();
    if (!this.frozen && !zDash && !knockedBack && G.AutoMode) [ax, ay] = G.AutoMode.steer(this, ax, ay, dt);
    if (G.LeaderUnova && !knockedBack) [ax, ay] = G.LeaderUnova.steer(this, ax, ay, dt);
    this.walking = ax !== 0 || ay !== 0;
    const s = this.spd;
    // Hielo: resbalas (la velocidad cambia despacio).
    const slide = !(G.ZMoves && G.ZMoves.busy(this)) && this.inLiquid && G.World.liquidEffect(this.mon.types).slide;
    this.svx = slide ? G.U.damp(this.svx || 0, ax * s * 1.15, 1.6, dt) : ax * s;
    this.svy = slide ? G.U.damp(this.svy || 0, ay * s * 1.15, 1.6, dt) : ay * s;
    if (knockedBack) this.svx = this.svy = 0;
    this.x += this.svx * dt;
    this.y += this.svy * dt;
    if (!zDash) G.World.collide(this);
    else G.World.clampToArena?.(this);
    if (this.walking) this.moveAngle = Math.atan2(ay, ax);

    // --- terreno líquido ---
    this.inLiquid = G.World.isLiquid(this.x, this.y);
    if (this.inLiquid) {
      const le = G.World.liquidEffect(this.mon.types);
      if (le.dmg) {
        this.lavaTick -= dt;
        if (this.lavaTick <= 0) {
          this.lavaTick = le.every; this.invuln = this.dashGuardT = 0;
          this.hurt(Math.max(le.flat, this.maxHp * le.dmg * 0.5));
          G.FX.burst(this.x, this.y - 4, le.color, 5, 70);
        }
      } else if (this.walking && Math.random() < dt * 8) {
        G.FX.burst(this.x, this.y, le.slide ? '#ffffff' : '#b3defa', 2, 40);
      }
    }

    // --- apuntado: enemigo más cercano; si no hay, hacia donde caminas ---
    // Prioridad de blanco según el ataque activo:
    //   a distancia (proyectil, rayo): el jefe si está a tiro > lo que te toca > el más cercano
    //   cuerpo a cuerpo y el resto:   lo que te toca > el jefe > el más cercano
    // Con una horda encima casi siempre te toca algo; si eso ganara siempre,
    // los ataques a distancia no le darían nunca al jefe.
    // Sin enemigos, apunta a la roca o cofre más cercano.
    if(!G.Targeting?.update(this)) {
      const all = G.EnemyMgr.all();
      const m = this.activeMove();
      const ranged = !!m && (m.kind === 'projectile' || m.kind === 'beam');
      const threat = G.Projectiles.nearest(all, this.x, this.y, this.r + 24);
      const boss = all.find(e => e.boss && !e.dead && G.U.dist(this.x, this.y, e.x, e.y) < 330);
      const tg = (ranged ? boss || threat : threat || boss)
              || G.Projectiles.nearest(all, this.x, this.y, 520)
              || G.World.nearestBreakable(this.x, this.y, 200);
      this.target = tg;
      if (tg) this.aim = Math.atan2(tg.y - this.y, tg.x - this.x);
      else if (this.walking) this.aim = this.moveAngle;

    }

    // --- animación: mira al objetivo al atacar, si no a donde camina ---
    const face = this.manualAim || this.attackFace > 0 || !this.walking ? this.aim : this.moveAngle;
    this.anim.dir = G.Sprites.dirFromAngle(face);
    this.anim.loop(G.ZMoves && G.ZMoves.busy(this) ? 'Charge' : this.walking ? 'Walk' : 'Idle', this.walking ? s / 110 : 1);
  }

  /** Vuelve a levantarse (lo revive un compañero en cooperativo). */
  revive(frac = 0.5) {
    this.hitKnockback = null;
    this.dead = false;
    this.hp = Math.max(1, this.maxHp * frac);
    this.invuln = 2;
    this.reviveT = 0;
    this.anim._start('Idle', false);
    G.FX.ring(this.x, this.y, 6, 70, '#5fe08a', 0.5, 4);
    G.FX.burst(this.x, this.y - this.bodyH * 0.5, '#9dffb8', 18, 150);
    G.Audio.sfx('heal');
  }

  // ---------------- compañero (cooperativo) ----------------

  /**
   * Un compañero en otro ordenador: su dueño manda su estado (posición, vida,
   * movimiento activo...) y aquí se sigue con suavidad.
   * n = { x, y, ang, walk, hp, maxHp, dead, mv, ml, mag, aim, rev }
   */
  netUpdate(dt) {
    this.anim.update(dt);
    const n = this.net;
    if (!n) return;
    if (G.Mega) G.Mega.sync(this, n.mega, n.megaLeft, n.stone);
    if (G.ZMoves) G.ZMoves.sync(this,n.z);
    if (this.flash > 0) this.flash -= dt;
    if (this.attackFace > 0) this.attackFace -= dt;
    if (G.U.dist2(this.x, this.y, n.x, n.y) > 300 * 300) { this.x = n.x; this.y = n.y; }
    else { this.x = G.U.damp(this.x, n.x, 14, dt); this.y = G.U.damp(this.y, n.y, 14, dt); }
    if (n.hp < this.hp - 0.5 && !n.dead) this.flash = 0.14;
    this.hp = n.hp; this.maxHp = n.maxHp;
    this.ability = n.ability || null;
    this.damageBonus = n.damageBonus || 0;
    this.magnet = n.mag || this.magnet;
    this.reviveT = n.rev || 0;
    if (n.dead && !this.dead) { this.dead = true; this.anim.play('Faint', { hold: true }); G.Projectiles.clearOrbs(this); }
    else if (!n.dead && this.dead) this.revive(n.hp / (n.maxHp || 1));
    // Movimiento activo (para el halo, el HUD y los orbes).
    if(!n.mv&&this.moves.length){this.moves=[];this.slots=[];this.active=0;}
    if (n.mv && (!this.moves[0] || this.moves[0].id !== n.mv || this.moves[0].lvl !== n.ml) && G.Moves.BY_ID[n.mv]) {
      this.moves = [G.Moves.instance(n.mv, n.ml || 1)];
      this.slots = [this.moves.slice()];
      this.active = 0;
    }
    if (this.dead) return;
    this.walking = !!n.walk;
    this.moveAngle = n.ang;
    this.aim = n.aim;
    const face = this.attackFace > 0 || !this.walking ? this.aim : this.moveAngle;
    this.anim.dir = G.Sprites.dirFromAngle(face);
    this.anim.loop(G.ZMoves && G.ZMoves.busy(this) ? 'Charge' : this.walking ? 'Walk' : 'Idle', this.walking ? this.baseSpd / 110 : 1);
  }

  draw(ctx) {
    const tp = G.Expedition?.allyTeleportProgress?.() || 0;
    if (tp > 0) {
      const talentScale=(G.TrainerTalents?.visualScale(this)||1)*(G.SquadTraits?.visualScale(this)||1);
      const ease = tp * tp * (3 - 2 * tp);
      const rise = tp * tp;
      const bodyAlpha = Math.max(0, 1 - Math.max(0, (tp - 0.25) / 0.75));
      const beamAlpha = tp < 0.2 ? tp / 0.2 : Math.max(0, 1 - (tp - 0.2) / 0.8);
      const bw = Math.max(12, this.r * (1.25 - tp * 0.55));
      const bh = 180 + ease * 110;
      ctx.save();
      if (beamAlpha > 0.01) {
        if (!Player._tpBeamTex && typeof document !== 'undefined') {
          const mk = (stops) => { const c = document.createElement('canvas'); c.width = 8; c.height = 64; const g = c.getContext && c.getContext('2d'); if (!g) return null; const gr = g.createLinearGradient(0, 64, 0, 0); for (const [p, col] of stops) gr.addColorStop(p, col); g.fillStyle = gr; g.fillRect(0, 0, 8, 64); return c; };
          Player._tpBeamTex = mk([[0, 'rgba(120,235,255,0.72)'], [0.55, 'rgba(180,248,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
          Player._tpCoreTex = mk([[0, 'rgba(255,255,255,0.92)'], [1, 'rgba(255,255,255,0)']]);
        }
        ctx.globalAlpha = beamAlpha;
        if (Player._tpBeamTex) ctx.drawImage(Player._tpBeamTex, this.x - bw, this.y - bh, bw * 2, bh + 6);
        const coreW = bw * 0.42;
        if (Player._tpCoreTex) ctx.drawImage(Player._tpCoreTex, this.x - coreW, this.y - bh * 0.85, coreW * 2, bh * 0.85 + 4);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = `rgba(155,245,255,${(0.85 * beamAlpha).toFixed(3)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(this.x, this.y, this.r * (1.1 + ease * 1.15), this.r * (0.45 + ease * 0.42), 0, 0, 6.2832);
        ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const p = (tp * 1.6 + k * 0.25) % 1;
          const ang = k * 1.57 + tp * 4.5;
          const mx = this.x + Math.cos(ang) * bw * 0.85;
          const my = this.y - p * 145;
          ctx.fillStyle = `rgba(220,252,255,${((1 - p) * beamAlpha).toFixed(3)})`;
          ctx.fillRect(mx - 2, my - 5, 4, 10);
        }
      }
      if (bodyAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - tp * 1.5);
        G.Sprites.drawShadow(ctx, this.spriteDex, this.x, this.y);
        ctx.restore();
        const sx = Math.max(0.18, 1 - ease * 0.72) * talentScale;
        const sy = (1 + ease * 1.35) * talentScale;
        const liftY = rise * 140;
        ctx.save();
        ctx.translate(this.x, this.y - liftY);
        ctx.scale(sx, sy);
        ctx.translate(-this.x, -this.y);
        this.anim.draw(ctx, this.x, this.y, { flash: tp > 0.1 && tp < 0.6, softFlash: true, alpha: bodyAlpha, gray: !!this.dead, color: '#a8f4ff' });
        ctx.restore();
      }
      ctx.restore();
      return;
    }
    const talentScale=(G.TrainerTalents?.visualScale(this)||1)*(G.SquadTraits?.visualScale(this)||1);ctx.save();if(talentScale!==1){ctx.translate(this.x,this.y);ctx.scale(talentScale,talentScale);ctx.translate(-this.x,-this.y);}
    // Halo del tipo del movimiento activo, en el suelo.
    const m = this.activeMove();
    if (m && !this.dead) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = G.U.TYPE_COLOR[m.type];
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r * 1.5, this.r * 0.6, 0, 0, 6.2832); ctx.stroke();
      ctx.restore();
    }
    G.Sprites.drawShadow(ctx, this.spriteDex, this.x, this.y);
    // Poder de altar: aro de su color latiendo bajo los pies.
    if (this.power && !this.dead) {
      ctx.save();
      ctx.globalAlpha = 0.35 + Math.sin(performance.now() / 120) * 0.15;
      ctx.strokeStyle = this.power.def.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r * 2.1, this.r * 0.85, 0, 0, 6.2832); ctx.stroke();
      ctx.restore();
    }

    const protection = Math.max(this.invuln, this.dashGuardT);
    const alpha = protection > 0 && !this.dead ? (Math.floor(protection * 18) % 2 ? 0.45 : 1) : 1;
    // Crisp cyan floor ring marks squad actors without invoking per-frame GPU shadowBlur shader passes.
    if ((this.squadCaptain || this.isSquadMember) && !this.dead) {
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.strokeStyle = '#49c9ff';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r * 1.28, this.r * 0.5, 0, 0, 6.2832); ctx.stroke();
      ctx.restore();
    }
    this.anim.draw(ctx, this.x, this.y, { flash: this.flash > 0, softFlash: true, alpha, gray: !!this.dead, color: '#ffcb3d' });

    // Arcos de buff alrededor de los pies.
    const COL = { atk: '#ff6b4d', spd: '#7fe0ff', def: '#b0b8c8', regen: '#5fe08a' };
    let i = 0;
    for (const k in this.buffs) {
      const b = this.buffs[k];
      if (b.n <= 0) continue;
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = COL[k];
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y, this.r * 1.8 + i * 5, (this.r * 1.8 + i * 5) * 0.42, 0, 0, 6.2832 * (b.n / 5));
      ctx.stroke();
      ctx.restore();
      i++;
    }

    // Cooperativo: anillo de "reviviendo" y nombre encima.
    if (this.dead && this.reviveT > 0) {
      ctx.save();
      ctx.strokeStyle = '#5fe08a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y, this.r * 2.4, this.r * 1.0, 0, -Math.PI / 2, -Math.PI / 2 + 6.2832 * Math.min(1, this.reviveT / G.Player.REVIVE_TIME));
      ctx.stroke();
      ctx.restore();
    }
    if (this.tag) {
      ctx.save();
      ctx.font = '700 7px Pixelify,"Segoe UI",sans-serif';
      ctx.textAlign = 'center';
      const y = this.y - this.bodyH - 8;
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,.75)';
      ctx.strokeText(this.tag, this.x, y);
      ctx.fillStyle = this.dead ? '#ff8a96' : this.tagColor || '#fff';
      ctx.fillText(this.tag, this.x, y);
      if (this.dead) {
        ctx.font = '700 6px Pixelify,"Segoe UI",sans-serif';
        ctx.strokeText(this.revLabel || '', this.x, y - 8);
        ctx.fillText(this.revLabel || '', this.x, y - 8);
      }
      ctx.restore();
    }
    ctx.restore();
  }
};
