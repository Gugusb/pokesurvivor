"use strict";
const { randomUUID, randomInt } = require("node:crypto");

const POOL_SIZE = 500;
const USER_SLOTS = 10;
const MAX_ACCEPTED_INVITES = 3;
const HALF_DAY_MS = 12 * 3600 * 1000;
const BJ_SHIFT_MS = 2 * 3600 * 1000; // UTC+8 minus 10h = -2h; cycles switch at 10:00 & 22:00 UTC+8

const ITEM_POOL = Object.freeze([
  { kind: "pokeball_1", limit: 10, price: 1800, weight: 200 },
  { kind: "pokeball_5", limit: 5, price: 8100, weight: 50 },
  { kind: "pokeball_20", limit: 3, price: 32400, weight: 20 },
  { kind: "ticket_1", limit: 10, price: 1000, weight: 50 },
  { kind: "ticket_10", limit: 3, price: 9800, weight: 20 },
  { kind: "ability_gem_1", limit: 10, price: 2500, weight: 50 },
  { kind: "ability_gem_10", limit: 3, price: 20000, weight: 20 },
  { kind: "mega_stone", limit: 1, price: 180000, weight: 1, concrete: "mega" },
  { kind: "skill_tm", limit: 1, price: 8000, weight: 20, concrete: "tm" },
  { kind: "ability_medal", limit: 1, price: 90000, weight: 5, concrete: "medal" },
  { kind: "coins_10000", limit: 10, price: 3000, weight: 50 },
  { kind: "masterball_1", limit: 3, price: 60000, weight: 2 },
  { kind: "shiny_egg", limit: 1, price: 80000, weight: 2, placeholder: true },
]);
const ITEM_BY_KIND = Object.fromEntries(ITEM_POOL.map((x) => [x.kind, x]));
const ITEM_TOTAL_WEIGHT = ITEM_POOL.reduce((s, x) => s + x.weight, 0);

const DISCOUNT_POOL = Object.freeze([
  { discount: 1.0, weight: 100 },
  { discount: 0.9, weight: 50 },
  { discount: 0.8, weight: 15 },
  { discount: 0.5, weight: 10 },
  { discount: 0.2, weight: 2 },
  { discount: 0.1, weight: 1 },
]);
const DISCOUNT_TOTAL_WEIGHT = DISCOUNT_POOL.reduce((s, x) => s + x.weight, 0);

function cycleInfo(nowMs = Date.now()) {
  const num = Math.floor((nowMs - BJ_SHIFT_MS) / HALF_DAY_MS);
  const startAt = num * HALF_DAY_MS + BJ_SHIFT_MS;
  const nextRefreshAt = (num + 1) * HALF_DAY_MS + BJ_SHIFT_MS;
  const bj = new Date(startAt + 8 * 3600 * 1000);
  const yyyy = bj.getUTCFullYear();
  const mm = String(bj.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(bj.getUTCDate()).padStart(2, "0");
  const hh = String(bj.getUTCHours()).padStart(2, "0");
  return { cycleId: `${yyyy}-${mm}-${dd}-${hh}`, cycleNum: num, startAt, nextRefreshAt };
}

function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted(list, totalWeight, rng) {
  let roll = rng() * totalWeight;
  for (const entry of list) {
    roll -= entry.weight;
    if (roll < 0) return entry;
  }
  return list[list.length - 1];
}

function pickUserPositions(cycleId, uid) {
  const seed = hashStr(`mystery-shop:${cycleId}:${uid}`);
  const rng = mulberry32(seed);
  const chosen = [];
  const used = new Set();
  while (chosen.length < USER_SLOTS) {
    const pos = Math.floor(rng() * POOL_SIZE);
    if (used.has(pos)) continue;
    used.add(pos);
    chosen.push(pos);
  }
  return chosen;
}

function concretePools(G) {
  const megaIds = (G.MEGA_FORMS || [])
    .filter((f) => f && f.available && f.basicComplete && G.MEGA_TYPES?.[f.id])
    .map((f) => f.id);
  const tmIds = (G.INNATE_SKILLS || [])
    .map((s) => s && s.id)
    .filter(Boolean);
  const medalIds = Object.values(G.AbilityDefs?.BY_ID || {})
    .filter((d) => d && d.leader)
    .map((d) => d.id);
  return { megaIds, tmIds, medalIds };
}

function generateCyclePayload(G, rng = () => randomInt(0x100000000) / 0x100000000) {
  const { megaIds, tmIds, medalIds } = concretePools(G);
  const pickOne = (arr) => (arr.length ? arr[Math.floor(rng() * arr.length)] : null);
  const items = new Array(POOL_SIZE);
  const discounts = new Array(POOL_SIZE);
  for (let i = 0; i < POOL_SIZE; i++) {
    const def = pickWeighted(ITEM_POOL, ITEM_TOTAL_WEIGHT, rng);
    let subId = null;
    if (def.concrete === "mega") subId = pickOne(megaIds);
    else if (def.concrete === "tm") subId = pickOne(tmIds);
    else if (def.concrete === "medal") subId = pickOne(medalIds);
    items[i] = subId ? { kind: def.kind, subId } : { kind: def.kind };
  }
  for (let i = 0; i < POOL_SIZE; i++) {
    discounts[i] = pickWeighted(DISCOUNT_POOL, DISCOUNT_TOTAL_WEIGHT, rng).discount;
  }
  return { items, discounts };
}

function finalUnitPrice(basePrice, discount) {
  return Math.max(1, Math.ceil(basePrice * discount));
}

function createExchange({ db, G, q, all, exec, atomic, saved, save, displayName, isFriend, friendList, now, fail }) {
  // Refund any active legacy consignment listings once on startup so migration never loses player items.
  function refundLegacyConsignments() {
    let legacy = [];
    try {
      legacy = all("SELECT id, seller_uid, item_key FROM exchange_listings WHERE status='active'");
    } catch {
      return;
    }
    if (!legacy.length) return;
    atomic(() => {
      for (const r of legacy) {
        const rec = saved(r.seller_uid);
        if (rec) {
          const s = rec.save;
          s.pokeballs = s.pokeballs || { pokeball: 0, masterball: 0 };
          s.abilityVouchers = s.abilityVouchers || {};
          if (r.item_key === "abilityGem") {
            s.abilityGems = Math.min(1e8, (s.abilityGems || 0) + 1);
          } else if (r.item_key === "pokeball") {
            s.pokeballs.pokeball = Math.min(9999, (s.pokeballs.pokeball || 0) + 1);
          } else if (r.item_key === "greatball") {
            s.pokeballs.pokeball = Math.min(9999, (s.pokeballs.pokeball || 0) + 2);
          } else if (r.item_key === "ultraball") {
            s.pokeballs.pokeball = Math.min(9999, (s.pokeballs.pokeball || 0) + 5);
          } else if (String(r.item_key).startsWith("voucher:")) {
            const medalId = String(r.item_key).slice(8);
            if (G.AbilityDefs?.BY_ID?.[medalId]) {
              s.abilityVouchers[medalId] = Math.min(9999, (s.abilityVouchers[medalId] || 0) + 1);
            }
          }
          save(r.seller_uid, s);
        }
        exec("UPDATE exchange_listings SET status='cancelled' WHERE id=?", r.id);
      }
    });
  }
  refundLegacyConsignments();

  function getOrCreateCycle(info) {
    const existing = q("SELECT payload FROM mystery_shop_cycles WHERE cycle_id=?", info.cycleId);
    if (existing) return JSON.parse(existing.payload);
    const payload = generateCyclePayload(G);
    exec(
      "INSERT OR IGNORE INTO mystery_shop_cycles(cycle_id,created,payload) VALUES(?,?,?)",
      info.cycleId,
      now(),
      JSON.stringify(payload),
    );
    const stored = q("SELECT payload FROM mystery_shop_cycles WHERE cycle_id=?", info.cycleId);
    return stored ? JSON.parse(stored.payload) : payload;
  }

  function acceptedCount(cycleId, hostUid) {
    const row = q(
      "SELECT COUNT(*) AS n FROM mystery_shop_invites WHERE cycle_id=? AND host_uid=? AND status='accepted'",
      cycleId,
      hostUid,
    );
    return Number(row?.n || 0);
  }

  function isTmUnlocked(s, moveId) {
    if (s?.tmUnlocked?.[moveId]) return true;
    const research = s?.research;
    if (!research || !G.FIXED_SKILLS) return false;
    for (const [dexStr, mid] of Object.entries(G.FIXED_SKILLS)) {
      if (mid !== moveId) continue;
      const root = G.MonProgression?.rootFor ? G.MonProgression.rootFor(+dexStr) : +dexStr;
      if (research[root]?.claimed?.diff5) return true;
    }
    return false;
  }

  function hasAccessToHost(cycleId, hostUid, viewerUid) {
    if (hostUid === viewerUid) return true;
    if (!isFriend?.(hostUid, viewerUid)) return false;
    const inv = q(
      "SELECT 1 FROM mystery_shop_invites WHERE cycle_id=? AND host_uid=? AND guest_uid=? AND status='accepted'",
      cycleId,
      hostUid,
      viewerUid,
    );
    return !!inv;
  }

  function buildSlotsForHost(cycleId, payload, hostUid, buyerUid) {
    const positions = pickUserPositions(cycleId, hostUid);
    const boughtRows = all(
      "SELECT slot_idx, count FROM mystery_shop_purchases WHERE cycle_id=? AND host_uid=? AND buyer_uid=?",
      cycleId,
      hostUid,
      buyerUid,
    );
    const boughtBySlot = new Map(boughtRows.map((r) => [Number(r.slot_idx), Number(r.count || 0)]));
    return positions.map((pos, slotIdx) => {
      const rawItem = payload.items[pos] || { kind: "pokeball_1" };
      const def = ITEM_BY_KIND[rawItem.kind] || ITEM_BY_KIND.pokeball_1;
      const discount = Number(payload.discounts[pos] ?? 1.0);
      const finalPrice = finalUnitPrice(def.price, discount);
      const bought = boughtBySlot.get(slotIdx) || 0;
      return {
        slotIdx,
        poolPos: pos,
        kind: def.kind,
        subId: rawItem.subId || null,
        basePrice: def.price,
        discount,
        finalPrice,
        limit: def.limit,
        bought,
        remaining: Math.max(0, def.limit - bought),
        placeholder: !!def.placeholder,
      };
    });
  }

  function incomingInviteHistory(viewerUid, currentCycleId) {
    const rows = all(
      "SELECT id, cycle_id, host_uid, host_name, status, created, accepted_at FROM mystery_shop_invites WHERE guest_uid=? ORDER BY created DESC LIMIT 40",
      viewerUid,
    );
    const countCache = new Map();
    const hostAccepted = (cid, huid) => {
      const k = cid + "|" + huid;
      if (!countCache.has(k)) countCache.set(k, acceptedCount(cid, huid));
      return countCache.get(k);
    };
    return rows.map((r) => {
      const isCurrent = r.cycle_id === currentCycleId;
      const used = hostAccepted(r.cycle_id, r.host_uid);
      let state = "expired";
      if (isCurrent) {
        if (r.status === "accepted") state = "accepted";
        else if (used >= MAX_ACCEPTED_INVITES) state = "full";
        else if (!isFriend?.(r.host_uid, viewerUid)) state = "expired";
        else state = "pending";
      }
      return {
        id: r.id,
        cycleId: r.cycle_id,
        hostUid: r.host_uid,
        hostName: r.host_name,
        status: state,
        rawStatus: r.status,
        acceptedCount: used,
        maxAccepted: MAX_ACCEPTED_INVITES,
        created: r.created,
        acceptedAt: r.accepted_at || null,
      };
    });
  }

  function viewShop(u, requestedHostUid) {
    const info = cycleInfo(now());
    const payload = getOrCreateCycle(info);
    let hostUid = typeof requestedHostUid === "string" && requestedHostUid ? requestedHostUid : u.uid;
    if (!hasAccessToHost(info.cycleId, hostUid, u.uid)) {
      hostUid = u.uid;
    }
    const hostUser = hostUid === u.uid ? u : q("SELECT uid, name FROM users WHERE uid=?", hostUid);
    const hostName = hostUser ? displayName(hostUser) : displayName(u);
    const slots = buildSlotsForHost(info.cycleId, payload, hostUid, u.uid);

    const myInvitesOut = all(
      "SELECT i.id, i.guest_uid, i.status, i.created, i.accepted_at, u.name AS guest_name FROM mystery_shop_invites i JOIN users u ON u.uid=i.guest_uid WHERE i.cycle_id=? AND i.host_uid=? ORDER BY i.created ASC",
      info.cycleId,
      u.uid,
    );
    const myAccepted = myInvitesOut.filter((x) => x.status === "accepted");
    const incoming = incomingInviteHistory(u.uid, info.cycleId);
    const accessibleShops = [
      { hostUid: u.uid, hostName: displayName(u), isSelf: true },
      ...incoming
        .filter((inv) => inv.status === "accepted")
        .map((inv) => ({ hostUid: inv.hostUid, hostName: inv.hostName, isSelf: false })),
    ];
    const friends = (friendList ? friendList(u.uid) : [])
      .filter((f) => f && (f.status === "ok" || f.ok))
      .map((f) => ({ uid: f.uid, name: f.name, online: !!f.online }));

    return {
      ok: true,
      cycleId: info.cycleId,
      startAt: info.startAt,
      nextRefreshAt: info.nextRefreshAt,
      serverNow: now(),
      poolSize: POOL_SIZE,
      hostUid,
      hostName,
      isSelf: hostUid === u.uid,
      slots,
      myAcceptedCount: myAccepted.length,
      maxAccepted: MAX_ACCEPTED_INVITES,
      sentInvites: myInvitesOut.map((r) => ({
        id: r.id,
        guestUid: r.guest_uid,
        guestName: r.guest_name,
        status: r.status,
        created: r.created,
        acceptedAt: r.accepted_at || null,
      })),
      incomingInvites: incoming,
      accessibleShops,
      friends,
    };
  }

  function buySlot(u, b) {
    const hostUid = typeof b?.hostUid === "string" && b.hostUid ? b.hostUid : u.uid;
    const slotIdx = Number(b?.slotIdx);
    const qty = b?.qty == null ? 1 : Number(b.qty);
    if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx >= USER_SLOTS) {
      throw fail(400, "Invalid shop slot");
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
      throw fail(400, "Invalid purchase quantity");
    }
    return atomic(() => {
      const info = cycleInfo(now());
      if (!hasAccessToHost(info.cycleId, hostUid, u.uid)) {
        throw fail(403, "Mystery shop invite not accepted or expired");
      }
      const payload = getOrCreateCycle(info);
      const positions = pickUserPositions(info.cycleId, hostUid);
      const pos = positions[slotIdx];
      const rawItem = payload.items[pos];
      const def = ITEM_BY_KIND[rawItem?.kind];
      if (!def) throw fail(400, "Invalid shop item");
      if (def.placeholder) throw fail(400, "This item is not yet open for purchase");

      const purchaseRow = q(
        "SELECT count FROM mystery_shop_purchases WHERE cycle_id=? AND host_uid=? AND buyer_uid=? AND slot_idx=?",
        info.cycleId,
        hostUid,
        u.uid,
        slotIdx,
      );
      const bought = Number(purchaseRow?.count || 0);
      if (bought + qty > def.limit) {
        throw fail(400, "Purchase limit reached for this slot");
      }

      const discount = Number(payload.discounts[pos] ?? 1.0);
      const unitPrice = finalUnitPrice(def.price, discount);
      const totalCost = unitPrice * qty;

      const rec = saved(u.uid);
      if (!rec) throw fail(404, "Save not found");
      const s = rec.save;
      if ((s.leagueCoins || 0) < totalCost) {
        throw fail(400, "Insufficient League Coins");
      }

      s.pokeballs = s.pokeballs || { pokeball: 0, masterball: 0 };
      s.tickets = s.tickets || { t1: 0, t10: 0 };
      s.megaStones = s.megaStones || {};
      s.tmUnlocked = s.tmUnlocked || {};
      s.abilityMedals = s.abilityMedals || {};

      switch (def.kind) {
        case "pokeball_1":
          s.pokeballs.pokeball = Math.min(9999, (s.pokeballs.pokeball || 0) + 1 * qty);
          break;
        case "pokeball_5":
          s.pokeballs.pokeball = Math.min(9999, (s.pokeballs.pokeball || 0) + 5 * qty);
          break;
        case "pokeball_20":
          s.pokeballs.pokeball = Math.min(9999, (s.pokeballs.pokeball || 0) + 20 * qty);
          break;
        case "masterball_1":
          s.pokeballs.masterball = Math.min(9999, (s.pokeballs.masterball || 0) + 1 * qty);
          break;
        case "ticket_1":
          s.tickets.t1 = Math.min(1e7, (s.tickets.t1 || 0) + 1 * qty);
          break;
        case "ticket_10":
          s.tickets.t10 = Math.min(1e7, (s.tickets.t10 || 0) + 1 * qty);
          break;
        case "ability_gem_1":
          s.abilityGems = Math.min(1e8, (s.abilityGems || 0) + 1 * qty);
          break;
        case "ability_gem_10":
          s.abilityGems = Math.min(1e8, (s.abilityGems || 0) + 10 * qty);
          break;
        case "coins_10000":
          s.coins = Math.min(1e8, (s.coins || 0) + 10000 * qty);
          if (s.stats) s.stats.coinsEarned = (s.stats.coinsEarned || 0) + 10000 * qty;
          break;
        case "mega_stone": {
          const id = rawItem.subId;
          if (!id || !G.MEGA_TYPES?.[id]) throw fail(400, "Invalid Mega Stone");
          if (s.megaStones[id]) throw fail(400, "Mega Stone already owned");
          s.megaStones[id] = { at: now(), from: "mystery_shop" };
          break;
        }
        case "skill_tm": {
          const moveId = rawItem.subId;
          const valid = (G.INNATE_SKILLS || []).some((x) => x.id === moveId);
          if (!moveId || !valid) throw fail(400, "Invalid Skill TM");
          if (isTmUnlocked(s, moveId)) throw fail(400, "Skill TM already unlocked");
          s.tmUnlocked[moveId] = { at: now(), from: "mystery_shop" };
          break;
        }
        case "ability_medal": {
          const medalId = rawItem.subId;
          if (!medalId || !G.AbilityDefs?.BY_ID?.[medalId]?.leader) throw fail(400, "Invalid Ability Medal");
          if (s.abilityMedals[medalId]) throw fail(400, "Ability Medal already owned");
          s.abilityMedals[medalId] = { at: now(), from: "mystery_shop" };
          break;
        }
        default:
          throw fail(400, "Unsupported item");
      }

      s.leagueCoins = (s.leagueCoins || 0) - totalCost;
      exec(
        `INSERT INTO mystery_shop_purchases(cycle_id,host_uid,buyer_uid,slot_idx,count,updated)
         VALUES(?,?,?,?,?,?)
         ON CONFLICT(cycle_id,host_uid,buyer_uid,slot_idx)
         DO UPDATE SET count=count+excluded.count, updated=excluded.updated`,
        info.cycleId,
        hostUid,
        u.uid,
        slotIdx,
        qty,
        now(),
      );
      const next = save(u.uid, s);
      return {
        ok: true,
        cycleId: info.cycleId,
        hostUid,
        slotIdx,
        qty,
        totalCost,
        bought: bought + qty,
        remaining: Math.max(0, def.limit - (bought + qty)),
        save: next.save,
        rev: next.rev,
      };
    });
  }

  function shareShop(u, b) {
    const friendUid = String(b?.friendUid || "");
    if (!friendUid || friendUid === u.uid) throw fail(400, "Choose a valid friend");
    if (!isFriend?.(u.uid, friendUid)) throw fail(403, "Accepted friend required");
    const friendUser = q("SELECT uid, name FROM users WHERE uid=? AND deleted=0 AND ban=0", friendUid);
    if (!friendUser) throw fail(404, "Friend not found");

    return atomic(() => {
      const info = cycleInfo(now());
      getOrCreateCycle(info);
      const used = acceptedCount(info.cycleId, u.uid);
      if (used >= MAX_ACCEPTED_INVITES) {
        throw fail(400, "Invite quota reached (3/3 accepted) for this refresh");
      }
      const existing = q(
        "SELECT id, status FROM mystery_shop_invites WHERE cycle_id=? AND host_uid=? AND guest_uid=?",
        info.cycleId,
        u.uid,
        friendUid,
      );
      if (existing) {
        throw fail(409, existing.status === "accepted" ? "Friend already accepted" : "Already shared with this friend this cycle");
      }
      const id = randomUUID();
      exec(
        "INSERT INTO mystery_shop_invites(id,cycle_id,host_uid,host_name,guest_uid,status,created) VALUES(?,?,?,?,?,'pending',?)",
        id,
        info.cycleId,
        u.uid,
        displayName(u),
        friendUid,
        now(),
      );
      return { ok: true, id, cycleId: info.cycleId, friendUid };
    });
  }

  function acceptInvite(u, b) {
    const inviteId = String(b?.inviteId || "");
    if (!inviteId) throw fail(400, "Missing invite id");
    return atomic(() => {
      const info = cycleInfo(now());
      const inv = q("SELECT * FROM mystery_shop_invites WHERE id=? AND guest_uid=?", inviteId, u.uid);
      if (!inv) throw fail(404, "Invite not found");
      if (inv.cycle_id !== info.cycleId) throw fail(400, "Invite has expired");
      if (!isFriend?.(inv.host_uid, u.uid)) throw fail(403, "Friendship no longer active");
      if (inv.status === "accepted") {
        return { ok: true, hostUid: inv.host_uid, hostName: inv.host_name, cycleId: inv.cycle_id, alreadyAccepted: true };
      }
      const used = acceptedCount(inv.cycle_id, inv.host_uid);
      if (used >= MAX_ACCEPTED_INVITES) {
        throw fail(409, "Invite quota full (3/3 friends already accepted)");
      }
      exec("UPDATE mystery_shop_invites SET status='accepted', accepted_at=? WHERE id=?", now(), inviteId);
      return { ok: true, hostUid: inv.host_uid, hostName: inv.host_name, cycleId: inv.cycle_id };
    });
  }

  function route(routePath, u, b, url) {
    const normalized = routePath.replace(/^\/mystery-shop/, "/exchange");
    if (normalized === "/exchange") {
      const host = url?.searchParams?.get("host") || b?.hostUid || u.uid;
      return viewShop(u, host);
    }
    if (normalized === "/exchange/buy") return buySlot(u, b);
    if (normalized === "/exchange/share") return shareShop(u, b);
    if (normalized === "/exchange/accept") return acceptInvite(u, b);
    throw fail(404, "Not found");
  }

  return {
    route,
    cycleInfo,
    pickUserPositions,
    generateCyclePayload,
    finalUnitPrice,
    ITEM_POOL,
    DISCOUNT_POOL,
    POOL_SIZE,
    USER_SLOTS,
    MAX_ACCEPTED_INVITES,
  };
}

module.exports = {
  createExchange,
  createMysteryShop: createExchange,
  cycleInfo,
  pickUserPositions,
  generateCyclePayload,
  finalUnitPrice,
  ITEM_POOL,
  DISCOUNT_POOL,
  POOL_SIZE,
  USER_SLOTS,
  MAX_ACCEPTED_INVITES,
};
