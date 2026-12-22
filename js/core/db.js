/* ============ db.js — base de datos: Firebase (nube) o local ============
 * TODO el acceso a datos persistentes pasa por aquí. El resto del juego sólo
 * usa G.DB.*.
 *
 * Dos modos (se decide en ready()):
 *
 *   NUBE  (Firebase Authentication + Cloud Firestore)
 *     Si hay configuración en js/core/firebase-config.js y el juego se abre
 *     desde una web (http/https, también localhost). La partida se guarda en
 *     saves/{uid} y se puede seguir en cualquier ordenador.
 *       - Usuario + contraseña: Firebase pide un email, así que el nombre se
 *         convierte en uno interno (nunca se le envía nada).
 *       - Cuenta de Google.
 *     Además se guarda una copia local para poder jugar sin conexión; al
 *     sincronizar se FUSIONA (ver merge): las colecciones se unen y nunca se
 *     pierde un Pokémon ni un shiny.
 *
 *   LOCAL (localStorage)
 *     Si no hay configuración o se abre con doble clic (file://). Igual que
 *     antes: cuentas y partidas sólo en este navegador.
 *       ps.accounts      { clave: { name, salt, hash, created } }
 *       ps.save.<clave>  partida de esa cuenta
 *       ps.session       última cuenta con sesión iniciada
 *
 * El modo invitado juega con una partida en memoria que no se guarda.
 */
G.DB = (() => {
  const K_ACC = 'ps.accounts', K_SES = 'ps.session', K_SAVE = 'ps.save.';
  const K_CLOUD = 'ps.cloud.', K_MIGRATED = 'ps.migrated.';
  const VERSION = 9;
  const START_COINS = 500;
  const SDK = 'https://www.gstatic.com/firebasejs/13.0.0/';
  const NAME_DOMAIN = 'jugadores.pokesurvivor.net';   // sólo para el email interno

  // A web account must never change identity just because its API is unavailable.
  let mode = typeof location !== 'undefined' && /^https?:$/.test(location.protocol) ? 'server' : 'local';
  let localReason = '';     // por qué no hay nube: 'file' | 'config' | 'error'
  let user = null;          // nombre visible
  let key = null;           // clave local (minúsculas) o uid de Firebase
  let guest = false;
  let save = null;
  let storageOk = true;

  // ---------------- almacenamiento local seguro ----------------

  function read(k) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; }
    catch (e) { storageOk = false; return null; }
  }
  function write(k, v) {
    const s = JSON.stringify(v);
    try { localStorage.setItem(k, s); return true; }
    catch (e) {
      // Navegador lleno (sobre todo por lo que guarda el ranking): se libera lo
      // prescindible y se reintenta. Antes la copia de la partida dejaba de
      // guardarse sin avisar y, al recargar, se volvía a la de la nube.
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const key = localStorage.key(i);
          if (key && /^ps\.rk\.c\./.test(key)) localStorage.removeItem(key);
        }
        localStorage.setItem(k, s); return true;
      } catch (e2) { storageOk = false; return false; }
    }
  }
  function remove(k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } }

  // ---------------- partida ----------------

  function newSave(name) {
    return {
      v: VERSION,
      name,
      created: Date.now(),
      updated: Date.now(),    // última modificación (para fusionar)
      coins: START_COINS,
      leagueCoins: 0,
      owned: {},              // dex -> { at, from: 'starter'|'gacha'|'capture'|'golden-ball' }
      invites: {},            // dex -> count of invitation cards
      inviteIVs: {},          // dex -> 8-stat max IV array recorded from invitations before permanent ownership
      pokeballs: { pokeball: 5, masterball: 0 },
      pokeballFails: 0,
      expeditionLossStreak: 0,
      disabledFruits: {},
      homestead: [],
      nobility: { level: 1, xp: 0, totalMedals: 0 },
      mailbox: [],
      research: {},           // rootDex -> { diff, star3, riftBosses, zCasts, innateCasts, claimed: {} }
      titles: [],             // unlocked custom title IDs
      avatars: [],            // unlocked avatar dex IDs
      avatarFrames: [],       // unlocked custom avatar frame IDs
      shiny: {},              // dex -> { at, from } — variantes shiny conseguidas
      partner: null,          // dex del Pokémon con el que juegas
      partnerShiny: false,    // jugar con su versión shiny (si la tienes)
      starter: null,          // dex que te tocó en el test
      personality: null,      // { trait, scores }
      upgrades: {},           // (antiguo) mejoras de la cuenta; ahora van por Pokémon
      pupg: {},               // evolution root dex -> { id -> nivel }
      tickets: { t1: 0, t10: 0 },   // tickets del gacha (x1 y x10)
      pity: {},               // generación del banner -> tiradas sin ★5
      abilityGems: 10,        // regalo inicial, una sola vez por partida guardada
      abilityStarterGranted: true,
      abilityMedals: {},      // dex-habilidad -> { at, from }
      abilityVouchers: {},    // medalId -> count (duplicate leader medals)
      abilityPity: {},        // contador independiente por banner de habilidades
      abilityEquipped: {},    // una sola medalla equipada por especie
      megaStones: {},         // permanent collection keyed by Mega form
      tmUnlocked: {},         // innate skill TMs unlocked via Mystery Shop: moveId -> { at }
      activeEquipped: {}, megaEquipped: {},       // one matching stone per base species
      zStones: {}, zEquipped: {}, zAccess:{}, zDuplicates:{}, zAccessMigrated:true,
      difficulty: { selected: 1, cleared: {}, cashouts:{} },
      leagueRank: {v:1,results:{}},
      leagueRankRewards: {},  // tierKey -> leagueCoins already claimed,
      difficultyRecords: {},  // dex -> stars -> { best: seconds, won }
      failureProtection: {},
      offline: { seen: 0, carry: 0, rates: null },
      legends: {},            // dex -> fecha: legendarios vencidos en grietas
      arenas: {},             // tipo -> fecha: arenas de grieta ganadas
      itemsFound: {},         // id -> fecha: objetos equipables encontrados
      evoMoves: {},           // id -> fecha: movimientos evolucionados alguna vez
      ach: {},                // id -> fecha: logros conseguidos
      missions: {},           // misiones del día / semana (systems/progress.js)
      profile: { favs: [], title: '', avatar: 0 },   // perfil público: 3 favoritos, título y avatar
      stats: { runs: 0, bestScore: 0, bestTime: 0, bestLevel: 0, totalKills: 0, pulls: 0, coinsEarned: 0, shinies: 0,
               bossesTotal: 0, riftWins: 0, evolutions: 0, missionsDone: 0, groupRuns: 0, bestGroupTime: 0, abilityPulls: 0 }
    };
  }

  /** Rellena campos que falten en partidas de versiones anteriores. */
  function migrate(s, name) {
    if(s.zAccessMigrated==null)s.zAccessMigrated=false;
    const needsAbilityGift = !s.abilityStarterGranted;
    const base = newSave(name || s.name);
    for (const k in base) if (s[k] == null) s[k] = base[k];
    for (const k in base.stats) if (s.stats[k] == null) s.stats[k] = base.stats[k];
    // v1 -> v2: había un único banner (Kanto) con el pity como número.
    if (typeof s.pity === 'number') s.pity = { 1: s.pity };
    // v2 -> v3: las mejoras eran de la cuenta; pasan al compañero de entonces.
    if (!s.pupgDone) {
      if (s.partner && Object.values(s.upgrades || {}).some(v => v > 0)) {
        s.pupg[s.partner] = Object.assign({}, s.upgrades);
      }
      s.pupgDone = true;
    }
    s.tickets = Object.assign({ t1: 0, t10: 0 }, s.tickets);
    if (needsAbilityGift) { s.abilityGems = 10; s.abilityStarterGranted = true; }
    sanitize(s);
    s.v = VERSION;
    return s;
  }

  /**
   * Quita lo imposible de una partida editada a mano (la copia del navegador
   * se puede tocar): números negativos o raros, mejoras por encima del
   * máximo y Pokémon que no existen. Lo que sí sea posible lo frena el
   * servidor (firestore.rules, saves).
   */
  function sanitize(s) {
    G.CardPacks?.normalize(s);
    if (G.ZAccess) G.ZAccess.normalize(s);
    if (G.ZMoves) G.ZMoves.normalize(s);
    if (G.Difficulty) G.Difficulty.normalize(s);
    G.LeagueRank?.normalize(s);
    if (G.FailureProtection) G.FailureProtection.normalize(s);
    if (G.Offline) G.Offline.normalize(s);
    if (!Array.isArray(s.avatarFrames)) s.avatarFrames = [];
    G.Namecard?.normalize(s);
    if (!s.megaStones || typeof s.megaStones !== 'object' || Array.isArray(s.megaStones)) s.megaStones = {};
    if (!s.megaEquipped || typeof s.megaEquipped !== 'object' || Array.isArray(s.megaEquipped)) s.megaEquipped = {};
    if (G.Mega) {
      for (const id of Object.keys(s.megaStones)) if (!G.Mega.BY[id] || !s.megaStones[id] || typeof s.megaStones[id] !== 'object' || Array.isArray(s.megaStones[id])) delete s.megaStones[id];
      for (const dex of Object.keys(s.megaEquipped)) {
        const id = s.megaEquipped[dex];
        if (id === null && G.Mega.formsFor(+dex).length) continue;
        if (!G.Mega.owns(s, id) || G.Mega.BY[id].dex !== +dex) delete s.megaEquipped[dex];
      }
    }
    G.Equipment?.normalize(s);
    const n = v => (Number.isFinite(+v) && +v > 0 ? Math.floor(+v) : 0);
    s.coins = n(s.coins);
    s.leagueCoins = n(s.leagueCoins);
    s.tickets.t1 = n(s.tickets.t1);
    s.tickets.t10 = n(s.tickets.t10);
    s.abilityGems = n(s.abilityGems);
    s.expeditionLossStreak = Math.min(9999, n(s.expeditionLossStreak));
    if (!s.disabledFruits || typeof s.disabledFruits !== 'object' || Array.isArray(s.disabledFruits)) s.disabledFruits = {};
    const validFruits = G.ExpeditionCards?.FRUITS ? new Set(G.ExpeditionCards.FRUITS.map(f => f.id)) : null;
    for (const id of Object.keys(s.disabledFruits)) {
      if (s.disabledFruits[id] !== true || (validFruits && !validFruits.has(id)) || (!validFruits && !String(id).startsWith('fruit:'))) {
        delete s.disabledFruits[id];
      }
    }
    if (!s.abilityVouchers || typeof s.abilityVouchers !== 'object' || Array.isArray(s.abilityVouchers)) s.abilityVouchers = {};
    for (const id of Object.keys(s.abilityVouchers)) {
      const cnt = Math.min(9999, n(s.abilityVouchers[id]));
      if (cnt <= 0 || (G.AbilityDefs && !Object.prototype.hasOwnProperty.call(G.AbilityDefs.BY_ID, id))) delete s.abilityVouchers[id];
      else s.abilityVouchers[id] = cnt;
    }
    if (!s.leagueRankRewards || typeof s.leagueRankRewards !== 'object' || Array.isArray(s.leagueRankRewards)) s.leagueRankRewards = {};
    if (!s.abilityMedals || typeof s.abilityMedals !== 'object' || Array.isArray(s.abilityMedals)) s.abilityMedals = {};
    if (G.AbilityDefs) {
      for (const id of Object.keys(s.abilityMedals)) {
        const medal = s.abilityMedals[id];
        if (!Object.prototype.hasOwnProperty.call(G.AbilityDefs.BY_ID, id) || !medal || typeof medal !== 'object' || Array.isArray(medal)) {
          delete s.abilityMedals[id];
        }
      }
    }
    if (!s.abilityPity || typeof s.abilityPity !== 'object' || Array.isArray(s.abilityPity)) s.abilityPity = {};
    for (const gen of Object.keys(s.abilityPity)) s.abilityPity[gen] = n(s.abilityPity[gen]);
    if (!s.abilityEquipped || typeof s.abilityEquipped !== 'object' || Array.isArray(s.abilityEquipped)) s.abilityEquipped = {};
    if (G.AbilityDefs) for (const dex of Object.keys(s.abilityEquipped)) {
      const id = s.abilityEquipped[dex], def = G.AbilityDefs.BY_ID[id];
      if (id === null && G.AbilityDefs.medalsFor(+dex).length) continue;
      if (!def || def.dex !== +dex || !s.abilityMedals[id]) delete s.abilityEquipped[dex];
    }
    if (G.DEX_BY) for (const coll of ['owned', 'shiny']) {
      for (const d of Object.keys(s[coll] || {})) if (!G.DEX_BY[d]) delete s[coll][d];
    }
    for (const entry of Object.values(s.owned || {}))
      if (entry && G.MonProgression) entry.iv = G.MonProgression.normalizeIV(entry.iv);
    if (!s.invites || typeof s.invites !== 'object' || Array.isArray(s.invites)) s.invites = {};
    for (const d of Object.keys(s.invites)) {
      const cnt = Math.max(0, Math.floor(+s.invites[d] || 0));
      if (!G.DEX_BY?.[d] || cnt <= 0 || s.owned?.[d]) delete s.invites[d];
      else s.invites[d] = cnt;
    }
    if (!s.inviteIVs || typeof s.inviteIVs !== 'object' || Array.isArray(s.inviteIVs)) s.inviteIVs = {};
    for (const d of Object.keys(s.inviteIVs)) {
      if (!G.DEX_BY?.[d] || s.owned?.[d]) delete s.inviteIVs[d];
      else if (G.MonProgression) s.inviteIVs[d] = G.MonProgression.normalizeIV(s.inviteIVs[d]);
    }
    if (!s.pokeballs || typeof s.pokeballs !== 'object' || Array.isArray(s.pokeballs)) s.pokeballs = { pokeball: 5, masterball: 0 };
    const legacyPoke = Math.max(0, Math.floor(+s.pokeballs.greatball || 0)) * 2 + Math.max(0, Math.floor(+s.pokeballs.ultraball || 0)) * 5;
    s.pokeballs = {
      pokeball: Math.max(0, Math.min(9999, Math.floor(+s.pokeballs.pokeball || 0) + legacyPoke)),
      masterball: Math.max(0, Math.min(9999, Math.floor(+s.pokeballs.masterball || 0)))
    };
    s.pokeballFails = Math.max(0, Math.min(9999, Math.floor(+s.pokeballFails || 0)));
    if (G.Homestead?.normalize) G.Homestead.normalize(s);
    else if (!Array.isArray(s.homestead)) s.homestead = [];
    if (G.Nobility?.normalize) s.nobility = G.Nobility.normalize(s);
    else if (!s.nobility || typeof s.nobility !== 'object' || Array.isArray(s.nobility)) s.nobility = { level: 1, xp: 0, totalMedals: 0 };
    if (G.Mailbox?.normalize) G.Mailbox.normalize(s);
    else if (!Array.isArray(s.mailbox)) s.mailbox = [];
    if (!s.tmUnlocked || typeof s.tmUnlocked !== 'object' || Array.isArray(s.tmUnlocked)) s.tmUnlocked = {};
    if (!s.research || typeof s.research !== 'object' || Array.isArray(s.research)) s.research = {};
    if (!Array.isArray(s.titles)) s.titles = [];
    if (!Array.isArray(s.avatars)) s.avatars = [];
    if (!s.profile || typeof s.profile !== 'object') s.profile = { favs: [], title: '', avatar: 0 };
    if (s.profile.avatar == null) s.profile.avatar = 0;
    // Atajos: 4 huecos con un movimiento que exista (o null), sin repetir.
    if (s.pbind && typeof s.pbind === 'object') {
      for (const d of Object.keys(s.pbind)) {
        const l = Array.isArray(s.pbind[d]) ? s.pbind[d].slice(0, 4) : [];
        const seen = new Set();
        s.pbind[d] = [0, 1, 2, 3].map(i => {
          const id = l[i];
          if (typeof id !== 'string' || (G.Moves && !G.Moves.BY_ID[id]) || seen.has(id)) return null;
          seen.add(id); return id;
        });
      }
    } else s.pbind = {};
    // Veto: listas de movimientos que existen, sin repetir, como mucho 3.
    if (s.pban && typeof s.pban === 'object') {
      for (const d of Object.keys(s.pban)) {
        const l = Array.isArray(s.pban[d]) ? s.pban[d] : [];
        s.pban[d] = [...new Set(l.filter(id => typeof id === 'string' && (!G.Moves || G.Moves.BY_ID[id])))].slice(0, 3);
      }
    } else s.pban = {};
    if (G.Upgrades) for (const d of Object.keys(s.pupg || {})) {
      const u = s.pupg[d];
      if (!u || typeof u !== 'object') { delete s.pupg[d]; continue; }
      for (const id of Object.keys(u)) {
        if (!G.Upgrades.BY[id]) delete u[id];
        else u[id] = Math.min(G.Upgrades.BY[id].max, n(u[id]));
      }
    }
    normalizeUpgrades(s);
  }

  /**
   * Fusiona dos versiones de la misma partida (p. ej. una jugada sin
   * conexión y la de la nube). Nunca se pierde nada conseguido:
   *   - colecciones (owned, shiny): unión
   *   - mejoras y estadísticas: el máximo de cada una
   *   - monedas, compañero, pity...: los de la versión más reciente
   * Es idempotente: fusionar dos veces da lo mismo.
   */
  function merge(a, b) {
    if (!a) return b;
    if (!b) return a;
    const newer = (a.updated || 0) >= (b.updated || 0) ? a : b;
    const older = newer === a ? b : a;
    const r = JSON.parse(JSON.stringify(newer));
    if (G.ZAccess) Object.assign(r,G.ZAccess.merge(newer,older));
    if (G.Difficulty) Object.assign(r, G.Difficulty.merge(newer, older));
    if(G.LeagueRank)Object.assign(r,G.LeagueRank.merge(newer,older));
    if (G.FailureProtection) Object.assign(r,G.FailureProtection.merge(newer,older));
    if(G.Difficulty)r.coins=Math.max(0,(r.coins||0)+G.Difficulty.cashoutTotal(r)-G.Difficulty.cashoutTotal(newer));
    if (G.Offline) {
      r.offline = G.Offline.merge(newer, older);
      const delta = k => Math.max(0, r.offline.total[k] - (newer.offline?.total?.[k] || 0));
      r.coins = (r.coins || 0) + delta('coins');
      r.tickets ||= {t1:0,t10:0}; r.tickets.t1 += delta('tickets');
      r.abilityGems = (r.abilityGems || 0) + delta('gems');
    }
    for (const coll of ['owned', 'shiny', 'abilityMedals', 'megaStones', 'zStones', 'tmUnlocked']) {
      r[coll] = r[coll] || {};
      for (const k in older[coll] || {}) {
        if (!r[coll][k] || (older[coll][k].at || 0) < (r[coll][k].at || 0)) r[coll][k] = older[coll][k];
      }
    }
    // Un cliente antiguo no conoce estos campos: conservarlos si los omite.
    if (G.MonProgression) for (const d of Object.keys(r.owned || {})) {
      const aIV=G.MonProgression.normalizeIV(a.owned?.[d]?.iv),bIV=G.MonProgression.normalizeIV(b.owned?.[d]?.iv);
      r.owned[d]={...r.owned[d],iv:aIV.map((v,i)=>Math.max(v,bIV[i]))};
    }
    r.inviteIVs = r.inviteIVs || {};
    if (G.MonProgression) for (const d of new Set([...Object.keys(a.inviteIVs || {}), ...Object.keys(b.inviteIVs || {})])) {
      if (r.owned?.[d]) { delete r.inviteIVs[d]; continue; }
      const aIV = G.MonProgression.normalizeIV(a.inviteIVs?.[d]), bIV = G.MonProgression.normalizeIV(b.inviteIVs?.[d]);
      r.inviteIVs[d] = aIV.map((v, i) => Math.max(v, bIV[i]));
    }
    r.titles = [...new Set([...(newer.titles || []), ...(older.titles || [])])];
    r.avatars = [...new Set([...(newer.avatars || []), ...(older.avatars || [])])];
    r.research = r.research || {};
    for (const d of Object.keys(older.research || {})) {
      const cur = r.research[d] || { diff: {}, star3: 0, riftBosses: 0, zCasts: 0, innateCasts: 0, claimed: {} };
      const old = older.research[d] || {};
      const diff = { ...(old.diff || {}) };
      for (const [k, v] of Object.entries(cur.diff || {})) diff[k] = Math.max(diff[k] || 0, v || 0);
      r.research[d] = {
        diff,
        star3: Math.max(cur.star3 || 0, old.star3 || 0),
        riftBosses: Math.max(cur.riftBosses || 0, old.riftBosses || 0),
        zCasts: Math.max(cur.zCasts || 0, old.zCasts || 0),
        innateCasts: Math.max(cur.innateCasts || 0, old.innateCasts || 0),
        battles: Math.max(cur.battles || 0, old.battles || 0),
        kills: Math.max(cur.kills || 0, old.kills || 0),
        bosses: Math.max(cur.bosses || 0, old.bosses || 0),
        wins: Math.max(cur.wins || 0, old.wins || 0),
        maxLv: Math.max(cur.maxLv || 0, old.maxLv || 0),
        claimed: { ...(old.claimed || {}), ...(cur.claimed || {}) }
      };
    }
    if (r.pokeballFails == null) r.pokeballFails = older.pokeballFails || 0;
    if (r.expeditionLossStreak == null) r.expeditionLossStreak = older.expeditionLossStreak || 0;
    if (!r.disabledFruits || typeof r.disabledFruits !== 'object' || Array.isArray(r.disabledFruits)) {
      r.disabledFruits = older.disabledFruits && typeof older.disabledFruits === 'object' ? { ...older.disabledFruits } : {};
    }
    if (Array.isArray(older.homestead) || Array.isArray(r.homestead)) {
      const mergedHs = [...(r.homestead || []), ...(older.homestead || [])];
      r.homestead = mergedHs;
      if (G.Homestead?.normalize) G.Homestead.normalize(r);
    }
    if (a.nobility || b.nobility) {
      const na = G.Nobility?.normalize ? G.Nobility.normalize(a) : (a.nobility || { level: 1, xp: 0, totalMedals: 0 });
      const nb = G.Nobility?.normalize ? G.Nobility.normalize(b) : (b.nobility || { level: 1, xp: 0, totalMedals: 0 });
      const useA = na.level > nb.level || (na.level === nb.level && na.xp >= nb.xp);
      const best = useA ? na : nb;
      r.nobility = { level: best.level, xp: best.xp, totalMedals: Math.max(na.totalMedals || 0, nb.totalMedals || 0, best.totalMedals || 0) };
      if (G.Nobility?.normalize) r.nobility = G.Nobility.normalize(r);
    }
    if (Array.isArray(older.mailbox) || Array.isArray(r.mailbox)) {
      const byDate = new Map();
      for (const m of [...(older.mailbox || []), ...(r.mailbox || [])]) {
        if (!m || typeof m.date !== 'string') continue;
        const prev = byDate.get(m.date);
        if (!prev) { byDate.set(m.date, { ...m }); continue; }
        byDate.set(m.date, {
          ...prev,
          ...m,
          claimed: !!(prev.claimed || m.claimed),
          claimedAt: prev.claimedAt || m.claimedAt || 0,
          balls: Math.max(+prev.balls || 0, +m.balls || 0),
          level: Math.max(+prev.level || 1, +m.level || 1)
        });
      }
      r.mailbox = [...byDate.values()];
      if (G.Mailbox?.normalize) G.Mailbox.normalize(r);
    }
    // Cuando están presentes, el saldo y el pity son los de la copia reciente.
    if (r.abilityGems == null) r.abilityGems = older.abilityGems || 0;
    if (r.leagueCoins == null) r.leagueCoins = older.leagueCoins || 0;
    r.abilityVouchers = Object.assign({}, older.abilityVouchers || {}, r.abilityVouchers || {});
    r.leagueRankRewards = Object.assign({}, older.leagueRankRewards || {}, r.leagueRankRewards || {});
    if (r.abilityPity == null) r.abilityPity = JSON.parse(JSON.stringify(older.abilityPity || {}));
    if (r.abilityEquipped == null) r.abilityEquipped = JSON.parse(JSON.stringify(older.abilityEquipped || {}));
    if (r.megaEquipped == null) r.megaEquipped = JSON.parse(JSON.stringify(older.megaEquipped || {}));
    if (r.activeEquipped == null) r.activeEquipped = JSON.parse(JSON.stringify(older.activeEquipped || {}));
    if (r.zEquipped == null) r.zEquipped = JSON.parse(JSON.stringify(older.zEquipped || {}));
    r.abilityStarterGranted = !!(newer.abilityStarterGranted || older.abilityStarterGranted);
    for (const k in older.upgrades || {}) r.upgrades[k] = Math.max(r.upgrades[k] || 0, older.upgrades[k]);
    r.pupg = r.pupg || {};
    for (const d in older.pupg || {}) {
      const mine = r.pupg[d] = r.pupg[d] || {};
      for (const k in older.pupg[d]) mine[k] = Math.max(mine[k] || 0, older.pupg[d][k]);
    }
    r.pupgDone = r.pupgDone || older.pupgDone;
    // Lo conseguido nunca se pierde: unión de legendarios, arenas, objetos, logros...
    for (const coll of ['legends', 'arenas', 'itemsFound', 'evoMoves', 'ach']) {
      r[coll] = r[coll] || {};
      for (const k in older[coll] || {}) if (!r[coll][k]) r[coll][k] = older[coll][k];
    }
    // Misiones del mismo día/semana: el mayor progreso y lo ya recogido.
    const mo = older.missions || {}, mr = r.missions = r.missions || {};
    for (const [per, list] of [['day', 'daily'], ['week', 'weekly']]) {
      if (mr[per] !== mo[per] || !mr[list] || !mo[list]) continue;
      mr[list].forEach((m, i) => {
        const o = mo[list][i];
        if (!o || o.id !== m.id) return;
        m.prog = Math.max(m.prog || 0, o.prog || 0);
        m.claimed = m.claimed || o.claimed;
        m.told = m.told || o.told;
      });
    }
    for (const k in older.stats || {}) r.stats[k] = Math.max(r.stats[k] || 0, older.stats[k] || 0);
    if(G.Difficulty)r.stats.coinsEarned=Math.max(0,(newer.stats?.coinsEarned||0)-G.Difficulty.cashoutTotal(newer),(older.stats?.coinsEarned||0)-G.Difficulty.cashoutTotal(older))+G.Difficulty.cashoutTotal(r);
    if (r.starter == null) r.starter = older.starter;
    if (r.personality == null) r.personality = older.personality;
    if (r.partner == null || (!r.owned[r.partner] && !(r.invites?.[r.partner] > 0))) { r.partner = older.partner; r.partnerShiny = older.partnerShiny; }
    r.created = Math.min(a.created || Date.now(), b.created || Date.now());
    r.updated = Math.max(a.updated || 0, b.updated || 0);
    if(G.CardPacks){const pack=newer.cardPack||older.cardPack;if(pack)r.cardPack=JSON.parse(JSON.stringify(pack));G.CardPacks.normalize(r);}else normalizeUpgrades(r);
    G.Equipment?.normalize(r);
    return r;
  }

  /** Sustituye el contenido de `save` sin cambiar el objeto (otros módulos lo tienen). */
  // Copia `s` sobre la partida SIN cambiar los objetos de dentro (mejoras,
  // Pokémon...): las pantallas abiertas guardan referencias a ellos. Antes se
  // sustituían y una compra hecha justo después de subir la partida se
  // apuntaba en la copia vieja: se cobraban las monedas y la mejora se perdía.
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function assignDeep(dst, src) {
    for (const k of Object.keys(dst)) if (!(k in src)) delete dst[k];
    for (const k in src) {
      if (isObj(src[k]) && isObj(dst[k])) assignDeep(dst[k], src[k]);
      else dst[k] = src[k];
    }
  }
  function applyInPlace(s) { assignDeep(save, s); }

  const VALID = /^[A-Za-z0-9_ñÑáéíóúÁÉÍÓÚ]{3,16}$/;

  // =====================================================================
  //                               MODO LOCAL
  // =====================================================================

  async function hash(pass, salt) {
    const text = salt + ':' + pass;
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    return 'f' + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }

  function randomSalt() {
    const a = new Uint8Array(12);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (let i = 0; i < a.length; i++) a[i] = Math.random() * 256;
    return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function loadLocal(k, name) {
    const s = read(K_SAVE + k);
    return s ? migrate(s, name) : newSave(name);
  }

  function beginLocal(k, name) {
    key = k; user = name; guest = false;
    save = loadLocal(k, name);
    write(K_SES, k);
  }

  async function registerLocal(name, pass) {
    const accs = read(K_ACC) || {};
    const k = name.toLowerCase();
    if (accs[k]) return { ok: false, error: 'Ese nombre ya existe.' };
    const salt = randomSalt();
    accs[k] = { name, salt, hash: await hash(pass, salt), created: Date.now() };
    if (!write(K_ACC, accs)) return { ok: false, error: 'El navegador no deja guardar datos (¿modo incógnito?).' };
    beginLocal(k, name);
    write(K_SAVE + k, save);
    return { ok: true, isNew: true };
  }

  async function loginLocal(name, pass) {
    const accs = read(K_ACC) || {};
    const acc = accs[name.toLowerCase()];
    if (!acc || acc.hash !== await hash(pass || '', acc.salt)) {
      return { ok: false, error: 'Usuario o contraseña incorrectos.' };
    }
    beginLocal(name.toLowerCase(), acc.name);
    return { ok: true, isNew: !save.partner };
  }

  function restoreLocal() {
    const k = read(K_SES);
    if (!k) return false;
    const accs = read(K_ACC) || {};
    if (!accs[k]) { remove(K_SES); return false; }
    beginLocal(k, accs[k].name);
    return true;
  }

  /** Partida de una cuenta local antigua, si el nombre y la contraseña coinciden. */
  async function legacySave(name, pass) {
    const k = (name || '').toLowerCase();
    const acc = (read(K_ACC) || {})[k];
    if (!acc || read(K_MIGRATED + k)) return null;
    if (acc.hash !== await hash(pass || '', acc.salt)) return null;
    const s = read(K_SAVE + k);
    return s ? { key: k, save: migrate(s, acc.name) } : null;
  }

  // =====================================================================
  //                               MODO NUBE
  // =====================================================================

  let auth = null, fs = null, rtdb = null, uid = null, unlisten = null;
  let pushT = 0, retryT = 0, pending = false, pushing = null, lastPush = 0;
  // Como mucho una subida cada 30 min (con miles de jugadores, cada 5 min
  // eran decenas de miles de escrituras por hora); lo que cuesta algo
  // (gacha, mejoras), a los 30 s. La copia local se guarda siempre al momento (y se fusiona con la
  // nube al volver a entrar), y al ocultar o cerrar la pestaña se sube lo pendiente.
  // Tras tiradas y compras se sube a los 3 min (era 30 s: quien hacía muchas tiradas
  // guardaba 2 veces por minuto y eran millones de escrituras al día). Lo hecho sigue
  // en la copia del navegador al momento, y se sube al salir de la pestaña.
  // Desde el 13-10-2026, lo normal cada 2 h (era 30 min: 216.000 jugadores al día
  // guardaban unas 12 millones de veces); al cerrar la pestaña, siempre; al
  // cambiar de pestaña, si hace más de 30 min.
  // Lo que vale algo (tiradas, compras, Pokémon nuevos, shinies, premios,
  // récords que entran en un top) se sube enseguida, y al acabar cada partida
  // como mucho cada 30 min:
  // con 2 h, quien abría el juego en otro aparato (o en el navegador de otra
  // app) veía la copia vieja de la nube y creía que lo había perdido.
  const PUSH_GAP = 2 * 3600 * 1000, PUSH_GAP_URGENT = 15 * 1000, PUSH_GAP_RUN = 30 * 60 * 1000, HIDE_GAP = 30 * 60 * 1000;
  let syncState = 'local';           // 'ok' | 'syncing' | 'pending' | 'offline' | 'local'
  const listeners = new Set();

  function setSync(s) { syncState = s; listeners.forEach(fn => { try { fn(s); } catch (e) { /* nada */ } }); }

  function loadScript(src) {
    return new Promise((res, rej) => {
      const el = document.createElement('script');
      el.src = src; el.async = true;
      el.onload = res; el.onerror = () => rej(new Error('No se pudo cargar ' + src));
      document.head.appendChild(el);
    });
  }

  async function initCloud() {
    const cfg = G.FIREBASE_CONFIG;
    if (!/^https?:$/.test(location.protocol)) { localReason = 'file'; return false; }
    if (!cfg || !cfg.apiKey || !cfg.projectId) { localReason = 'config'; return false; }
    await loadScript(SDK + 'firebase-app-compat.js');
    await loadScript(SDK + 'firebase-auth-compat.js');
    await loadScript(SDK + 'firebase-firestore-compat.js');
    // Base de datos en tiempo real: amigos en línea, invitaciones y salas.
    if (cfg.databaseURL) await loadScript(SDK + 'firebase-database-compat.js');
    firebase.initializeApp(cfg);
    auth = firebase.auth();
    fs = firebase.firestore();
    // Algunas redes y antivirus cortan las actualizaciones en directo (amigos,
    // invitaciones): Firebase prueba otra forma de recibirlas si hace falta.
    try { fs.settings({ experimentalAutoDetectLongPolling: true }); } catch (e) { /* ya estaba */ }
    rtdb = cfg.databaseURL ? firebase.database() : null;
    // Sólo para pruebas: { ..., emulator: true } usa el emulador local de Firebase.
    if (cfg.emulator) {
      auth.useEmulator('http://127.0.0.1:9099');
      fs.useEmulator('127.0.0.1', 8080);
      if (rtdb) rtdb.useEmulator('127.0.0.1', 9000);
    }
    await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    auth.languageCode = 'es';
    addEventListener('online', () => { if (pending) pushNow(); });
    // Al salir de la pestaña o cerrarla se sube lo pendiente, pero no más de una
    // vez cada 10 min: la gente cambia de pestaña a menudo y cada partida se
    // subía cada ~9 min en vez de cada 30 (12-10-2026, el mayor gasto de
    // Firebase). Lo que no se sube sigue en la copia de este navegador y se
    // sube al volver a entrar.
    const hideFlush = () => { if (pending && Date.now() - lastPush > HIDE_GAP) pushNow(); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hideFlush(); });
    // Al cerrar o recargar la página, lo pendiente se sube siempre.
    addEventListener('pagehide', () => { if (pending) pushNow(); });
    return true;
  }

  /** Firebase pide email: el nombre se codifica en uno interno, único y válido. */
  function nameToEmail(name) {
    const hex = [...new TextEncoder().encode(name.trim().toLowerCase())].map(b => b.toString(16).padStart(2, '0')).join('');
    return hex + '@' + NAME_DOMAIN;
  }

  function displayNameOf(u) {
    const n = ((u && u.displayName) || 'Entrenador').trim().split(/\s+/)[0].replace(/[^A-Za-z0-9_ñÑáéíóúÁÉÍÓÚ]/g, '');
    return (n || 'Entrenador').slice(0, 16);
  }

  const docRef = () => fs.collection('saves').doc(uid);
  const plain = s => JSON.parse(JSON.stringify(s));      // Firestore no admite undefined

  /** Abre la partida de la nube de un usuario recién autenticado. */
  async function openCloud(u, opts = {}) {
    uid = u.uid;
    if (G.Signups) G.Signups.report(u);          // tope de cuentas del mes (net/signups.js)
    const cached = read(K_CLOUD + uid);
    let remote = null, online = true;
    try {
      const snap = await docRef().get();
      remote = snap.exists ? snap.data().save : null;
    } catch (e) {
      if (!cached) throw e;                // sin conexión y sin copia: no hay nada que abrir
      online = false;
    }
    let s = merge(cached && migrate(cached), remote && migrate(remote));
    if (!s) s = newSave(opts.name || displayNameOf(u));
    if (opts.legacy) {
      s = merge(s, opts.legacy.save);
      write(K_MIGRATED + opts.legacy.key, uid);
    }
    save = migrate(s, s.name);
    key = uid; user = save.name; guest = false;
    write(K_CLOUD + uid, save);
    // Sólo se sube si hay algo que la nube no tenga (cuenta nueva, progreso de
    // este ordenador sin subir...), y SIN esperar: antes el menú no salía hasta
    // terminar la subida, y con Firebase lento se tardaba hasta 9 s en entrar.
    // (Comparar el texto entero daba "distinto" casi siempre y se subía en cada
    // entrada: ahora sólo si esta copia es más nueva que la de la nube.)
    const same = remote && !opts.legacy && (!cached || (cached.updated || 0) <= (remote.updated || 0));
    lastPush = Date.now();       // la primera compra o ticket no sube al momento: espera como las demás
    if (!online) { pending = true; setSync('offline'); scheduleRetry(); }
    else if (same) setSync('ok');
    else pushNow();
  }

  /*
   * Ya no se escucha el documento en vivo (cada cambio costaba una lectura).
   * Si juegas en dos ordenadores, las partidas se fusionan al entrar y en
   * cada subida (transacción con merge()).
   */
  function stopListening() { if (unlisten) { unlisten(); unlisten = null; } }

  /*
   * Si el admin ha baneado la cuenta del ranking (ban = true en la nube, ver
   * firestore.rules), cada guardado tiene que conservarlo: se copia de la nube.
   * Nunca se sube dos veces en menos de 65 s; mientras, todo está en el navegador.
   */
  const K_OK = 'ps.cloudok.', MIN_GAP = 65000;
  const sinceOk = () => Date.now() - (+read(K_OK + uid) || 0);

  /** Sube la partida fusionándola con lo que haya en la nube (transacción). */
  function pushNow() {
    if (mode === 'server') return G.Server.flush();
    if (mode !== 'cloud' || guest || !save || !uid) return Promise.resolve();
    // Si ya hay una subida en marcha, se hace otra justo después (para lo que haya cambiado mientras).
    if (pushing) { pending = true; return pushing.then(() => (pending ? pushNow() : undefined)); }
    clearTimeout(pushT); pushT = 0; pushDue = 0;
    if (navigator.onLine === false) {
      pending = true; setSync('offline'); scheduleRetry();
      return Promise.resolve();
    }
    if (sinceOk() < MIN_GAP) {
      pending = true; setSync('pending');
      schedulePush(MIN_GAP - sinceOk() + 500);
      return Promise.resolve();
    }
    pending = false;
    lastPush = Date.now();
    setSync('syncing');
    let merged = null;
    const tr = fs.runTransaction(async tx => {
      const ref = docRef();
      const snap = await tx.get(ref);
      const remote = snap.exists ? migrate(snap.data().save) : null;
      merged = remote ? merge(plain(save), remote) : plain(save);
      const doc = { save: merged, updatedAt: firebase.firestore.FieldValue.serverTimestamp(), v: VERSION };
      if (snap.exists && snap.data().ban === true) doc.ban = true;
      tx.set(ref, doc);
    });
    // Si la red se cae a medias, Firestore puede quedarse esperando: tope de 12 s.
    const timeout = new Promise((_, rej) => setTimeout(() => rej({ code: 'unavailable' }), 12000));
    let failed = false;
    pushing = Promise.race([tr, timeout]).then(() => {
      fails = 0;
      write(K_OK + uid, Date.now());
      // Se FUSIONA con lo de ahora (no se sobrescribe): si has cambiado algo
      // mientras se subía (elegir compañero, una compra...), no se pierde.
      if (merged && save) { applyInPlace(merge(plain(save), merged)); write(K_CLOUD + uid, save); }
      setSync(pending ? 'pending' : 'ok');
      if (G.UI && G.UI.refreshCoins) G.UI.refreshCoins();
    }).catch(e => {
      console.warn('[DB] no se pudo sincronizar:', e.code || e.message);
      pending = true; failed = true;
      setSync(navigator.onLine === false || e.code === 'unavailable' ? 'offline' : 'pending');
      scheduleRetry();
    }).finally(() => {
      pushing = null;
      // (Si ha fallado, el reintento ya está programado con su espera creciente.)
      if (!failed && pending && syncState === 'pending') schedulePush(Math.max(1500, PUSH_GAP - (Date.now() - lastPush)));
    });
    return pushing;
  }

  // Si ya había una subida programada antes, se respeta (una compra no espera a la siguiente partida).
  let pushDue = 0;
  function schedulePush(ms) {
    const due = Date.now() + ms;
    if (pushT && pushDue && pushDue <= due) return;
    clearTimeout(pushT); pushDue = due;
    pushT = setTimeout(() => { pushT = 0; pushDue = 0; pushNow(); }, ms);
  }
  /**
   * Reintento con espera creciente: 15 s, 30 s, 1 min, 2 min... hasta 10 min.
   * Con muchos jugadores, reintentar siempre a los 15 s cuando Firebase falla
   * (cupo agotado, caída) multiplicaba las lecturas (pasó el 10-10-2026).
   */
  let fails = 0;
  function scheduleRetry() {
    const ms = Math.min(10 * 60e3, 15e3 * Math.pow(2, fails)) * (0.8 + Math.random() * 0.4);
    fails = Math.min(fails + 1, 8);
    clearTimeout(retryT);
    retryT = setTimeout(() => { if (pending) pushNow(); }, ms);
  }

  function authError(e) {
    const c = (e && e.code) || '';
    const M = {
      'auth/email-already-in-use': 'Ese nombre ya existe.',
      'auth/invalid-credential': 'Usuario o contraseña incorrectos.',
      'auth/invalid-login-credentials': 'Usuario o contraseña incorrectos.',
      'auth/wrong-password': 'Usuario o contraseña incorrectos.',
      'auth/user-not-found': 'Usuario o contraseña incorrectos.',
      'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
      'auth/too-many-requests': 'Demasiados intentos seguidos. Espera un poco.',
      'auth/network-request-failed': 'Sin conexión a internet.',
      'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes.',
      'auth/unauthorized-domain': 'Este dominio no está autorizado en Firebase (Authentication > Configuración > Dominios autorizados).',
      'auth/operation-not-allowed': 'Ese método de inicio de sesión no está activado en Firebase.',
      // Registro de cuentas nuevas desactivado en Firebase (Authentication > Configuración).
      'auth/admin-restricted-operation': 'Ahora mismo no se pueden crear cuentas nuevas. Si ya tienes cuenta, entra normal; si no, puedes jugar como invitado.',
      'auth/requires-recent-login': 'Por seguridad, vuelve a iniciar sesión y repite la operación.',
      'permission-denied': 'La base de datos rechazó el acceso (revisa las reglas de Firestore).',
      'unavailable': 'Sin conexión con la base de datos.'
    };
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return '';
    // El "portero" de Firebase (functions/index.js) ha rechazado la cuenta nueva: tope del mes.
    if (/error-code:-47|BLOCKING_FUNCTION|resource-exhausted|cuentas nuevas/i.test(c + ' ' + ((e && e.message) || '')))
      return 'Este mes ya no quedan plazas para cuentas nuevas (vuelven el 1 de ' + (G.Signups ? G.Signups.nextMonthName() : 'mes que viene') + '). Mientras, puedes jugar como invitado.';
    return M[c] || ('Error: ' + (c || (e && e.message) || 'desconocido'));
  }

  // =====================================================================
  //                           API PÚBLICA
  // =====================================================================

  let readyP = null;

  /** Arranca la base de datos y recupera la sesión anterior. → true si hay sesión. */
  function ready() {
    if (readyP) return readyP;
    readyP = (async () => {
      if (/^https?:$/.test(location.protocol)) {
        mode = 'server';
        if (G.Server && await G.Server.probe()) {
          write('ps.accountBackend', 'server');
          return G.Server.restore();
        }
        // Preserve the documented loopback-only static preview, but only when
        // its API is explicitly absent and this origin has never been a server.
        const loopback = /^(localhost|127\.0\.0\.1|\[?::1\]?)$/i.test(location.hostname || '');
        if (!loopback || G.Server?.probeStatus !== 404 || read('ps.accountBackend') === 'server') {
          setSync('offline');
          return false;
        }
        mode = 'local'; localReason = 'static';
      } else { mode = 'local'; localReason = 'file'; }
      if (mode === 'local') { setSync('local'); return restoreLocal(); }
      const u = await new Promise(res => { const off = auth.onAuthStateChanged(x => { off(); res(x); }); });
      if (!u) return false;
      try { await openCloud(u); return true; }
      catch (e) { console.warn('[DB] no se pudo abrir la partida:', e.code || e.message); return false; }
    })();
    return readyP;
  }

  async function retryConnection() {
    if (mode !== 'server' || !G.Server || !await G.Server.probe()) return { ok: false, restored: false };
    write('ps.accountBackend', 'server');
    return { ok: true, restored: await G.Server.restore() };
  }

  // Back up legacy browser saves without exporting credentials or sessions.
  // Deliberately do not merge them into the server's economy or medal records.
  function legacyBackup() {
    const entries = [];
    for (const [k, account] of Object.entries(read(K_ACC) || {})) {
      const data = read(K_SAVE + k);
      if (account && typeof account.name === 'string' && data && typeof data === 'object')
        entries.push({ name: account.name, save: data });
    }
    return { format: 'pokesurvivor-legacy-saves', version: 1, exportedAt: Date.now(), entries };
  }

  async function register(name, pass) {
    if (mode === 'server') return G.Server.authenticate('register',name,pass);
    name = (name || '').trim();
    if (!VALID.test(name)) return { ok: false, error: 'El nombre debe tener 3-16 letras, números o _.' };
    const min = mode === 'cloud' ? 6 : 4;
    if ((pass || '').length < min) return { ok: false, error: `La contraseña debe tener al menos ${min} caracteres.` };
    if (mode === 'local') return registerLocal(name, pass);
    // Tope de cuentas del mes (Firebase cobra a partir de 50.000 al mes).
    if (G.Signups && !(await G.Signups.check())) return { ok: false, error: 'Este mes ya no quedan plazas para cuentas nuevas (vuelven el 1 de ' + G.Signups.nextMonthName() + '). Mientras, puedes jugar como invitado.' };
    try {
      const legacy = await legacySave(name, pass);
      const cred = await auth.createUserWithEmailAndPassword(nameToEmail(name), pass);
      if (G.Signups) G.Signups.markNew(cred.user.uid);   // ya la apuntó el portero
      await openCloud(cred.user, { name, legacy });
      return { ok: true, isNew: !save.partner, imported: !!legacy };
    } catch (e) { return { ok: false, error: authError(e) }; }
  }

  async function login(name, pass) {
    if (mode === 'server') return G.Server.authenticate('login',name,pass);
    name = (name || '').trim();
    if (mode === 'local') return loginLocal(name, pass);
    try {
      const legacy = await legacySave(name, pass);
      const cred = await auth.signInWithEmailAndPassword(nameToEmail(name), pass || '');
      await openCloud(cred.user, { name, legacy });
      return { ok: true, isNew: !save.partner, imported: !!legacy };
    } catch (e) { return { ok: false, error: authError(e) }; }
  }

  async function loginWithGoogle() {
    if (mode !== 'cloud') return { ok: false, error: 'Entrar con Google necesita la versión publicada del juego.' };
    try {
      const cred = await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
      // Cuenta de Google nueva con el tope del mes alcanzado: no se crea.
      if (cred.additionalUserInfo && cred.additionalUserInfo.isNewUser && G.Signups && !(await G.Signups.check())) {
        await cred.user.delete().catch(() => {});
        await auth.signOut().catch(() => {});
        return { ok: false, error: 'Este mes ya no quedan plazas para cuentas nuevas (vuelven el 1 de ' + G.Signups.nextMonthName() + '). Mientras, puedes jugar como invitado.' };
      }
      if (cred.additionalUserInfo && cred.additionalUserInfo.isNewUser && G.Signups) G.Signups.markNew(cred.user.uid);
      await openCloud(cred.user, { name: displayNameOf(cred.user) });
      return { ok: true, isNew: !save.partner };
    } catch (e) { return { ok: false, error: authError(e) }; }
  }

  /** Cambia el nombre que se ve en la partida (al elegir apodo). */
  function setName(n) {
    if (!save || guest) return;
    save.name = n; user = n;
    commit();
  }

  function playAsGuest() {
    user = 'Invitado'; key = null; guest = true; uid = null;
    save = newSave('Invitado');
    if (mode === 'local') remove(K_SES);
    return { ok: true, isNew: true };
  }

  /**
   * Guarda la partida actual (no hace nada en modo invitado). En el navegador,
   * al momento; en la nube:
   * @param urgent  true: lo que vale algo (tiradas, compras, Pokémon, premios): enseguida
   *                'run': al acabar una partida (como mucho cada 30 min) · false: cada 2 h
   */
  function commit(urgent = false) {
    if (guest || !key || !save) return false;
    save.updated = Date.now();
    if (mode === 'server') return G.Server.commit(urgent);
    if (mode === 'local') return write(K_SAVE + key, save);
    write(K_CLOUD + uid, save);
    pending = true;
    setSync('pending');
    const gap = urgent === 'run' ? PUSH_GAP_RUN : urgent ? PUSH_GAP_URGENT : PUSH_GAP;
    schedulePush(Math.max(1200, gap - (Date.now() - lastPush)));
    return true;
  }

  /** Funciones que se ejecutan al cerrar sesión o borrar la cuenta (amigos, salas...). */
  const leaveHooks = [];

  /** Offline rewards commit with the cursor, atomically for cloud accounts. */
  async function settleOffline(now) {
    if (mode === 'server' && !guest) return G.Server.settleOffline();
    if (guest || !save || !key || !G.Offline) return null;
    const account = key;
    const settle = async () => {
      if (key !== account || guest || !save) return null;
      if (mode === 'local') {
        const stored = read(K_SAVE + key);
        if (stored) applyInPlace(merge(plain(save), migrate(stored)));
        const result = G.Offline.claim(save, now); commit(true); return result;
      }
      if (pushing) await pushing;
      let result, settled;
      const transaction = fs.runTransaction(async tx => {
        if (key !== account || !save) throw new Error('Account changed');
        const ref = docRef(), snap = await tx.get(ref);
        settled = snap.exists ? merge(plain(save), migrate(snap.data().save)) : plain(save);
        result = G.Offline.claim(settled, now); settled.updated = Date.now();
        const doc = { save: settled, updatedAt: firebase.firestore.FieldValue.serverTimestamp(), v: VERSION };
        if (snap.exists && snap.data().ban === true) doc.ban = true;
        tx.set(ref, doc);
      });
      await Promise.race([transaction, new Promise((_, reject) => setTimeout(() => reject(new Error('Offline settlement timed out')), 12000))]);
      if (key === account && save) {
        applyInPlace(merge(plain(save), settled)); write(K_CLOUD + uid, save);
      }
      return result;
    };
    // Serialize tabs in the same browser; Firestore serializes different devices.
    return navigator.locks ? navigator.locks.request('ps.offline.' + account, settle) : settle();
  }

  /** Commit the full doubled payout with its once-per-star receipt. */
  async function claimVictoryBonus(run,coins){
    if (mode === 'server' && !guest) return G.Server.claimBonus(run,coins);
    if(!save||!G.Difficulty||!run?.eligible||!run.victory)return 0;
    const account=key,target=save;
    const claim=async()=>{
      if(save!==target||key!==account)throw new Error('Account changed');
      if(guest||mode==='local'){
        const stored=!guest&&read(K_SAVE+key);
        if(stored)applyInPlace(merge(plain(save),migrate(stored)));
        const before=plain(save),extra=G.Difficulty.claimBonus(save,run,coins);
        if(extra&&!guest&&!commit(true)){applyInPlace(before);throw new Error('Save failed');}
        return extra;
      }
      if(navigator.onLine===false)throw new Error('Offline');
      if(pushing)await pushing;
      let settled,extra;
      await fs.runTransaction(async tx=>{
        if(save!==target||key!==account)throw new Error('Account changed');
        const ref=docRef(),snap=await tx.get(ref);
        settled=snap.exists?merge(plain(save),migrate(snap.data().save)):plain(save);
        extra=G.Difficulty.claimBonus(settled,run,coins);settled.updated=Date.now();
        const doc={save:settled,updatedAt:firebase.firestore.FieldValue.serverTimestamp(),v:VERSION};
        if(snap.exists&&snap.data().ban===true)doc.ban=true;
        tx.set(ref,doc);
      });
      if(save!==target||key!==account)throw new Error('Account changed');
      applyInPlace(merge(plain(save),settled));write(K_CLOUD+uid,save);return extra;
    };
    return navigator.locks?navigator.locks.request('ps.victory.'+account,claim):claim();
  }

  async function logout() {
    for (const fn of leaveHooks) { try { await fn('logout'); } catch (e) { /* nada */ } }
    if (mode === 'server' && !guest) { await G.Server.logout(); }
    else if (mode === 'cloud' && !guest && save) {
      if (pending) { try { await pushNow(); } catch (e) { /* queda la copia local */ } }
      stopListening();
      try { await auth.signOut(); } catch (e) { /* nada */ }
    } else if (mode === 'local' && !guest) {
      commit();
      remove(K_SES);
    }
    clearTimeout(pushT); clearTimeout(retryT);
    user = key = save = uid = null; guest = false; pending = false;
    setSync(mode === 'cloud' ? 'ok' : 'local');
  }

  function nameAccount() { return !!(auth && auth.currentUser && (auth.currentUser.email || '').endsWith('@' + NAME_DOMAIN)); }

  /*
   * Recuperar la cuenta: las de nombre y contraseña no tienen correo de verdad
   * (no se les puede mandar un enlace), así que se les ofrece VINCULAR su Gmail:
   * si un día olvidan la contraseña, entran con Google y es la misma cuenta.
   * Lo hace el sistema de cuentas de Firebase (gratis): ni una lectura ni una
   * escritura de la base de datos.
   */
  function hasGoogle() {
    const u = auth && auth.currentUser;
    return !!(u && u.providerData.some(p => p.providerId === 'google.com'));
  }
  async function linkGoogle() {
    if (!auth || !auth.currentUser) return { ok: false, error: 'Inicia sesión primero.' };
    try {
      await auth.currentUser.linkWithPopup(new firebase.auth.GoogleAuthProvider());
      return { ok: true };
    } catch (e) {
      const c = (e && e.code) || '';
      if (c === 'auth/provider-already-linked') return { ok: true };
      if (c === 'auth/credential-already-in-use' || c === 'auth/email-already-in-use')
        return { ok: false, error: 'Ese Gmail ya tiene su propia cuenta del juego. Usa otro Gmail.' };
      return { ok: false, error: authError(e) };
    }
  }

  /**
   * Borra la cuenta y la partida (en la nube o en este navegador).
   * @param pass  contraseña (cuentas de nombre y contraseña)
   */
  async function deleteAccount(pass) {
    if (mode === 'server') return G.Server.deleteAccount(pass);
    if (guest || !key) return { ok: false, error: 'No hay cuenta que borrar.' };
    if (mode === 'local') {
      const accs = read(K_ACC) || {};
      delete accs[key];
      write(K_ACC, accs);
      remove(K_SAVE + key); remove(K_SES);
      user = key = save = null;
      return { ok: true };
    }
    try {
      // Primero se confirma quién eres: Firebase sólo deja borrar la cuenta si
      // se ha entrado hace poco. Antes se borraban los datos y luego fallaba
      // ese último paso: la cuenta quedaba vacía pero existía y su nombre no
      // se podía volver a usar.
      const cu = auth.currentUser;
      if (nameAccount()) {
        if (!pass) return { ok: false, error: 'Escribe tu contraseña.' };
        await cu.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(cu.email, pass));
      } else {
        await cu.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider());
      }
      clearTimeout(pushT); clearTimeout(retryT); pending = false;
      stopListening();
      for (const fn of leaveHooks) await fn('delete');
      await docRef().delete();
      remove(K_CLOUD + uid);
      await auth.currentUser.delete();
      user = key = save = uid = null;
      return { ok: true };
    } catch (e) { return { ok: false, error: authError(e) }; }
  }

  // ---------------- helpers de partida ----------------

  function owns(dex) { return !!(save && save.owned[dex]); }

  function randomIv() { return 1 + Math.floor(Math.random() * 31); }
  function ivOf(dex) {
    if (!save) return null;
    const e = save.owned[dex] || (save.owned[dex] = { at: Date.now(), from: 'unknown' });
    if (!Array.isArray(e.iv) || e.iv.length < 3) e.iv = Array.from({length:8},randomIv);
    e.iv = G.MonProgression.normalizeIV(e.iv);
    return e.iv;
  }

  function canUse(dex) { return !!(owns(dex) || (save?.invites?.[dex] || 0) > 0); }

  function mergeIvArray(target, incoming) {
    const raised = [];
    for (let i = 0; i < 8; i++) {
      if (incoming[i] > target[i]) raised.push(i);
      target[i] = Math.max(target[i], incoming[i]);
    }
    return raised;
  }

  function grant(dex, from, targetSave = save, ivOverride = null) {
    const s = targetSave;
    const fresh = !s.owned[dex];
    const ivRoll = Array.isArray(ivOverride) && ivOverride.length === 8
      ? (G.MonProgression ? G.MonProgression.normalizeIV(ivOverride) : ivOverride.map(v => Math.max(1, Math.min(31, Math.round(+v || 1)))))
      : Array.from({ length: 8 }, randomIv);
    if (fresh) {
      const invIv = s.inviteIVs?.[dex];
      const baseIv = invIv ? invIv.map((v, i) => Math.max(v, ivRoll[i])) : ivRoll;
      s.owned[dex] = { at: Date.now(), from, iv: baseIv };
      if (s.inviteIVs) delete s.inviteIVs[dex];
    }
    const old = fresh ? s.owned[dex].iv : (s === save ? ivOf(dex) : s.owned[dex].iv);
    const raised = fresh ? [] : mergeIvArray(old, ivRoll);
    let convertedCoins = 0;
    if (s.invites && s.invites[dex] > 0) {
      const rate = G.Gacha?.REFUND?.[G.DEX_BY?.[dex]?.rarity] || 30;
      convertedCoins = s.invites[dex] * rate;
      s.coins = (s.coins || 0) + convertedCoins;
      delete s.invites[dex];
    }
    return { isNew: fresh, ivUp: raised.length > 0, ivRaised: raised, iv: ivRoll.slice(), convertedCoins, zUnlocked: false };
  }

  function grantFamily(dex, from, targetSave = save, ivOverride = null) {
    const fam = G.MonProgression?.familyFor(dex) || [+dex];
    let first = null;
    for (const d of fam) {
      const r = grant(d, from, targetSave, ivOverride);
      if (+d === +dex || !first) first = r;
    }
    return first;
  }

  function grantInvitation(dex, targetSave = save) {
    const s = targetSave;
    const ivRoll = Array.from({ length: 8 }, randomIv);
    if (s.owned?.[dex]) {
      const raised = mergeIvArray(s.owned[dex].iv, ivRoll);
      const coins = G.Gacha?.REFUND?.[G.DEX_BY?.[dex]?.rarity] || 30;
      s.coins = (s.coins || 0) + coins;
      return { owned: true, convertedCoins: coins, ivUp: raised.length > 0, ivRaised: raised };
    }
    s.invites ||= {};
    s.inviteIVs ||= {};
    s.invites[dex] = (s.invites[dex] || 0) + 1;
    const prev = s.inviteIVs[dex] || Array(8).fill(0);
    const raised = mergeIvArray(prev, ivRoll);
    s.inviteIVs[dex] = prev;
    return { owned: false, count: s.invites[dex], ivUp: raised.length > 0, ivRaised: raised };
  }

  function consumeInvitation(dex, targetSave = save) {
    const s = targetSave;
    if (!s || s.owned?.[dex] || !(s.invites?.[dex] > 0)) return false;
    s.invites[dex]--;
    if (s.invites[dex] <= 0) delete s.invites[dex];
    return true;
  }

  function ownsShiny(dex) { return !!(save && save.shiny && save.shiny[dex]); }

  const upgradeRoot = dex => (G.EVOLUTION_PATHS?.[dex] || G.MonProgression?.pathFor(+dex) || [+dex])[0];
  // Store one record per family, merging legacy per-species purchases by maximum.
  function normalizeUpgrades(s) {
    s.pupg ||= {};
    for (const dex of Object.keys(s.pupg)) {
      const root = upgradeRoot(dex), levels = s.pupg[dex];
      if (!levels || typeof levels !== 'object' || Array.isArray(levels)) { delete s.pupg[dex]; continue; }
      if (String(root) === dex) continue;
      const shared = s.pupg[root] ||= {};
      for (const [id, level] of Object.entries(levels)) shared[id] = Math.max(shared[id] || 0, level | 0);
      delete s.pupg[dex];
    }
  }

  /** Mejoras compradas para una familia: { id -> nivel }. */
  function upgradesOf(dex) {
    if (!save) return {};
    if(G.CardPacks)return G.CardPacks.levels(save);
    normalizeUpgrades(save);
    return save.pupg[upgradeRoot(dex)] ||= {};
  }

  /** Da la versión shiny (y la normal, si no la tenía). Desbloquea shiny para toda la familia. */
  function grantShiny(dex, from, targetSave = save, ivOverride = null) {
    const s = targetSave;
    const result = grantFamily(dex, from, s, ivOverride);
    s.shiny ||= {};
    const fam = G.MonProgression?.familyFor(dex) || [+dex];
    let shinyNew = false;
    for (const d of fam) {
      if (!G.Sprites?.hasShiny(d) && +d !== +dex) continue;
      if (!s.shiny[d]) {
        s.shiny[d] = { at: Date.now(), from };
        if (+d === +dex) shinyNew = true;
      }
    }
    return { ...result, shinyNew };
  }

  return {
    fresh: newSave, normalize: migrate,
    serverOpen(data) { mode='server'; write('ps.accountBackend', 'server'); uid=key=data.user.uid; user=data.user.name; guest=false; save=migrate(data.save || newSave(user),user); setSync('ok'); },
    serverApply(data) { if (save) applyInPlace(migrate(data, user)); },
    serverSync: setSync,
    serverClear() {user=key=save=uid=null;guest=false;setSync('ok');},
    ready, register, login, retryConnection, legacyBackup, loginWithGoogle, playAsGuest, logout, commit, deleteAccount, settleOffline, claimVictoryBonus, flush: pushNow,
    owns, canUse, grant, grantFamily, grantInvitation, consumeInvitation, ownsShiny, grantShiny, ivOf, merge, setName, upgradesOf,
    onSync(fn) { listeners.add(fn); },
    onLeave(fn) { leaveHooks.push(fn); },
    /** Acceso de bajo nivel para los módulos de red (sólo en modo nube). */
    get fb() { return mode === 'server' ? {uid} : mode === 'cloud' ? { auth, fs, rtdb, uid, emulator: !!(G.FIREBASE_CONFIG || {}).emulator } : null; },
    /** ¿Está disponible lo online (amigos, ranking, multijugador)? */
    get online() { return (mode === 'server' || mode === 'cloud') && !guest && !!uid && !!save; },
    /** ¿La cuenta es de usuario y contraseña (no de Google)? */
    get nameAccount() { return mode === 'server' || nameAccount(); },
    get hasGoogle() { return hasGoogle(); }, linkGoogle,
    get mode() { return mode; },
    get localReason() { return localReason; },
    get syncState() { return syncState; },
    get user() { return user; },
    get guest() { return guest; },
    get save() { return save; },
    get loggedIn() { return !!save; },
    get storageOk() { return storageOk; },
    START_COINS
  };
})();
