"use strict";
const { randomUUID, randomInt } = require("node:crypto");
const { G } = require("./domain.cjs");
/* No browser clocks, balances, parental IVs or loot rolls are accepted here. */
module.exports = function socialServices({
  q,
  all,
  exec,
  atomic,
  saved,
  save,
  isFriend,
  now,
  fail,
  notifySocial,
  rng = () => randomInt(0x100000000) / 0x100000000,
}) {
  const day = () => Math.floor((now() + 8 * 3600000) / 86400000);
  const active = (owner) =>
    q(
      "SELECT * FROM nursery_hatches WHERE owner=? AND owner_claim IS NULL ORDER BY started DESC LIMIT 1",
      owner,
    );
  const validUser = (id) =>
    q("SELECT uid,name FROM users WHERE uid=? AND ban=0 AND deleted=0", id);
  const ensureFriend = (a, b) => {
    if (!isFriend(a, b) || !validUser(b))
      throw fail(403, "Accepted friend required");
  };
  function revision(uid, rev) {
    const current = saved(uid);
    if (current.rev !== rev)
      throw fail(
        409,
        "Save changed on another device. Reload before continuing.",
      );
    return current.save;
  }
  function parent(uid, dex) {
    const s = saved(uid).save;
    if (!Number.isInteger(dex) || !G.DEX_BY[dex] || !s.owned[dex])
      throw fail(400, "Choose an owned Pokemon");
    return G.MonProgression.normalizeIV(s.owned[dex].iv);
  }
  const eggCount = (uid) =>
    q("SELECT COUNT(*) AS n FROM nursery_eggs WHERE owner=?", uid)?.n || 0;
  const eggGiftsSentToday = (uid) =>
    q(
      "SELECT COUNT(*) AS n FROM egg_gifts WHERE sender=? AND day=?",
      uid,
      day(),
    )?.n || 0;
  const publicEgg = (row) =>
    row
      ? {
          id: row.id,
          dex: row.dex,
          types: (G.DEX_BY[row.dex]?.types || ["normal"]).slice(0, 2),
          eggGroup: row.egg_group,
          shiny: !!row.shiny,
          hatchMs: row.hatch_ms,
          status: row.status,
          incubateStarted: row.incubate_started || null,
          incubateEnds: row.incubate_ends || null,
          source: row.source || "nursery",
          fromName: row.from_name || null,
          created: row.created,
        }
      : null;
  function eggGiftsInbox(uid) {
    return all(
      "SELECT g.id,g.sender,g.at,g.payload,u.name FROM egg_gifts g JOIN users u ON u.uid=g.sender WHERE g.recipient=? AND g.claimed=0 ORDER BY g.at,g.id LIMIT 100",
      uid,
    ).map((row) => {
      const p = JSON.parse(row.payload);
      return {
        id: row.id,
        fromUid: row.sender,
        name: row.name,
        at: row.at,
        dex: p.dex,
        types: (G.DEX_BY[p.dex]?.types || ["normal"]).slice(0, 2),
        eggGroup: p.eggGroup,
        shiny: !!p.shiny,
        hatchMs: p.hatchMs,
      };
    });
  }
  function summary(uid) {
    const stayReady = !!q(
      "SELECT id FROM nursery_hatches WHERE ends<=? AND ((owner=? AND owner_claim IS NULL) OR (guest=? AND guest_claim IS NULL)) LIMIT 1",
      now(),
      uid,
      uid,
    );
    const hatchReady = !!q(
      "SELECT id FROM nursery_eggs WHERE owner=? AND status='incubating' AND incubate_ends<=? LIMIT 1",
      uid,
      now(),
    );
    return {
      gifts: {
        sent: all(
          "SELECT recipient FROM gifts WHERE sender=? AND day=?",
          uid,
          day(),
        ).map((v) => v.recipient),
        inbox: all(
          "SELECT g.id,u.name,g.at FROM gifts g JOIN users u ON u.uid=g.sender WHERE g.recipient=? AND g.claimed=0 ORDER BY g.at,g.id LIMIT 100",
          uid,
        ),
        day: day(),
      },
      eggGifts: {
        sentCount: eggGiftsSentToday(uid),
        limit: G.NurseryRules.MAX_DAILY_EGG_GIFTS,
        inbox: eggGiftsInbox(uid),
        day: day(),
      },
      nurseryInvites: all(
        "SELECT i.owner,i.epoch,i.at,u.name,r.dex FROM nursery_invites i JOIN nursery_rooms r ON r.owner=i.owner AND r.epoch=i.epoch JOIN users u ON u.uid=i.owner WHERE i.guest=? AND u.deleted=0 AND u.ban=0",
        uid,
      ).filter((i) => isFriend(i.owner, uid)),
      nurseryReady: stayReady || hatchReady,
    };
  }
  const publicHatch = (h) =>
    h
      ? {
          id: h.id,
          dex: h.dex,
          partner: h.partner,
          shiny: !!h.a_shiny,
          partnerShiny: !!h.b_shiny,
          started: h.started,
          ends: h.ends,
          friend: !!h.guest,
          guestName: h.guest
            ? q("SELECT name FROM users WHERE uid=?", h.guest)?.name || ""
            : null,
        }
      : null;
  function view(uid, owner = uid) {
    if (uid !== owner) ensureFriend(uid, owner);
    const room = q("SELECT * FROM nursery_rooms WHERE owner=?", owner),
      h = active(owner),
      invite =
        room &&
        q(
          "SELECT epoch FROM nursery_invites WHERE owner=? AND guest=?",
          owner,
          uid,
        );
    const participating = all(
      "SELECT * FROM nursery_hatches WHERE guest=? AND guest_claim IS NULL ORDER BY started",
      uid,
    ).map(publicHatch);
    const eggs = all(
      "SELECT * FROM nursery_eggs WHERE owner=? ORDER BY CASE WHEN status='incubating' THEN 0 ELSE 1 END, created ASC",
      uid,
    ).map(publicEgg);
    return {
      owner,
      name: q("SELECT name FROM users WHERE uid=?", owner)?.name,
      dex: room?.dex || null,
      shiny: !!room && !!saved(owner).save.shiny?.[room.dex],
      epoch: room?.epoch || null,
      hatch: publicHatch(h),
      invited: !!room && (uid === owner || invite?.epoch === room.epoch),
      participating,
      invitedFriends:
        uid === owner
          ? all(
              "SELECT guest FROM nursery_invites WHERE owner=? AND epoch=?",
              owner,
              room?.epoch || "",
            ).map((x) => x.guest)
          : [],
      eggs,
      maxEggs: G.NurseryRules.MAX_EGGS,
      eggGiftsSentToday: eggGiftsSentToday(uid),
      eggGiftsDailyLimit: G.NurseryRules.MAX_DAILY_EGG_GIFTS,
      eggGiftsInbox: eggGiftsInbox(uid),
      now: now(),
    };
  }
  function givePokemon(s, dex, iv) {
    const zUnlocked = G.ZAccess.acquired(s, dex, rng),
      entry = s.owned[dex];
    if (entry) {
      const old = G.MonProgression.normalizeIV(entry.iv);
      entry.iv = iv.map((v, i) => Math.max(v, old[i]));
    } else s.owned[dex] = { at: now(), from: "nursery", iv: iv.slice() };
    return zUnlocked;
  }
  function rollMegaFor(dex) {
    const family = G.MonProgression.familyFor(dex),
      forms = G.MEGA_FORMS.filter(
        (f) =>
          family.includes(f.dex) &&
          f.available &&
          f.basicComplete &&
          G.MEGA_TYPES[f.id],
      );
    if (forms.length && rng() < 0.005) {
      return forms[Math.floor(rng() * forms.length)].id;
    }
    return null;
  }
  // Claiming a completed 8h breeding stay produces a pre-rolled Egg in the player's Egg Hatchery (max 8).
  function claim(uid, b) {
    return atomic(() => {
      const h = q(
        "SELECT * FROM nursery_hatches WHERE id=?",
        String(b.id || ""),
      );
      if (!h || (h.owner !== uid && h.guest !== uid))
        throw fail(404, "Hatch not found");
      const column = h.owner === uid ? "owner_claim" : "guest_claim";
      if (h[column]) {
        const stored = JSON.parse(h[column]);
        return {
          ...saved(uid),
          egg: stored.egg || null,
          report: stored,
          nursery: view(uid, h.owner === uid ? uid : h.owner),
          alreadyClaimed: true,
        };
      }
      if (now() < h.ends) throw fail(409, "Stay not finished yet");
      if (eggCount(uid) >= G.NurseryRules.MAX_EGGS)
        throw fail(409, "Hatchery is full (max 8 eggs)");
      const generated = G.NurseryRules.generateEgg(
        h.dex,
        JSON.parse(h.a),
        JSON.parse(h.b),
        !!h.a_shiny,
        !!h.b_shiny,
        !!h.guest,
        rng,
      );
      const mega = rollMegaFor(h.dex);
      const eggId = randomUUID();
      const source = h.guest ? "friend_nursery" : "nursery";
      const otherUid = h.owner === uid ? h.guest : h.owner;
      const fromName = otherUid
        ? q("SELECT name FROM users WHERE uid=?", otherUid)?.name || null
        : null;
      exec(
        "INSERT INTO nursery_eggs(id,owner,dex,iv,inherited,shiny,mega,egg_group,hatch_ms,status,incubate_started,incubate_ends,source,from_name,created) VALUES(?,?,?,?,?,?,?,?,?,'stored',NULL,NULL,?,?,?)",
        eggId,
        uid,
        generated.dex,
        JSON.stringify(generated.iv),
        JSON.stringify(generated.inherited),
        generated.shiny ? 1 : 0,
        mega,
        generated.eggGroup,
        generated.hatchMs,
        source,
        fromName,
        now(),
      );
      const createdRow = q("SELECT * FROM nursery_eggs WHERE id=?", eggId);
      const pub = publicEgg(createdRow);
      const record = { kind: "egg", egg: pub };
      exec(
        `UPDATE nursery_hatches SET ${column}=? WHERE id=?`,
        JSON.stringify(record),
        h.id,
      );
      return {
        ...saved(uid),
        egg: pub,
        report: record,
        nursery: view(uid, h.owner === uid ? uid : h.owner),
      };
    });
  }
  function incubateEgg(uid, b) {
    return atomic(() => {
      const id = String(b.id || "");
      const egg = q(
        "SELECT * FROM nursery_eggs WHERE id=? AND owner=?",
        id,
        uid,
      );
      if (!egg) throw fail(404, "Egg not found");
      if (egg.status === "incubating")
        return { egg: publicEgg(egg), nursery: view(uid) };
      const busy = q(
        "SELECT id FROM nursery_eggs WHERE owner=? AND status='incubating' LIMIT 1",
        uid,
      );
      if (busy) throw fail(409, "Only one egg can be incubated at a time");
      const start = now();
      const ends = start + egg.hatch_ms;
      exec(
        "UPDATE nursery_eggs SET status='incubating', incubate_started=?, incubate_ends=? WHERE id=?",
        start,
        ends,
        egg.id,
      );
      const updated = q("SELECT * FROM nursery_eggs WHERE id=?", egg.id);
      return { egg: publicEgg(updated), nursery: view(uid) };
    });
  }
  function hatchEgg(uid, b) {
    return atomic(() => {
      const id = String(b.id || "");
      const egg = q(
        "SELECT * FROM nursery_eggs WHERE id=? AND owner=?",
        id,
        uid,
      );
      if (!egg) throw fail(404, "Egg not found");
      if (egg.status !== "incubating")
        throw fail(409, "Egg is not incubating");
      if (now() < egg.incubate_ends) throw fail(409, "Egg is not ready to hatch");
      const s = revision(uid, b.rev);
      const iv = G.MonProgression.normalizeIV(JSON.parse(egg.iv));
      const inherited = JSON.parse(egg.inherited || "[]");
      const zUnlocked = givePokemon(s, egg.dex, iv);
      const shiny = !!egg.shiny;
      if (shiny) {
        s.shiny ||= {};
        s.shiny[egg.dex] ||= { at: now(), from: "nursery" };
      }
      let mega = egg.mega || null;
      if (mega) {
        s.megaStones ||= {};
        s.megaStones[mega] ||= { at: now(), from: "nursery" };
      }
      exec("DELETE FROM nursery_eggs WHERE id=?", egg.id);
      G.Offline.stamp(s, now());
      const report = {
        kind: "hatched",
        dex: egg.dex,
        iv,
        inherited,
        shiny,
        zUnlocked,
        mega,
        eggGroup: egg.egg_group,
      };
      return { ...save(uid, s), report, nursery: view(uid) };
    });
  }
  function recycleEgg(uid, b) {
    return atomic(() => {
      const id = String(b.id || "");
      const egg = q(
        "SELECT * FROM nursery_eggs WHERE id=? AND owner=?",
        id,
        uid,
      );
      if (!egg) throw fail(404, "Egg not found");
      const s = revision(uid, b.rev);
      const span = G.NurseryRules.RECYCLE_MAX - G.NurseryRules.RECYCLE_MIN + 1;
      const coins = G.NurseryRules.RECYCLE_MIN + Math.floor(rng() * span);
      s.coins = Math.min(1e8, (s.coins || 0) + coins);
      if (s.stats) s.stats.coinsEarned = (s.stats.coinsEarned || 0) + coins;
      exec("DELETE FROM nursery_eggs WHERE id=?", egg.id);
      G.Offline.stamp(s, now());
      return {
        ...save(uid, s),
        report: { kind: "recycled", coins, dex: egg.dex },
        nursery: view(uid),
      };
    });
  }
  function giftEgg(uid, b) {
    const recipient = String(b.uid || "");
    const res = atomic(() => {
      ensureFriend(uid, recipient);
      const id = String(b.id || "");
      const egg = q(
        "SELECT * FROM nursery_eggs WHERE id=? AND owner=?",
        id,
        uid,
      );
      if (!egg) throw fail(404, "Egg not found");
      if (egg.status === "incubating")
        throw fail(409, "Cannot gift an incubating egg");
      if (eggGiftsSentToday(uid) >= G.NurseryRules.MAX_DAILY_EGG_GIFTS)
        throw fail(409, "Daily egg gift limit reached (2/day)");
      const payload = {
        dex: egg.dex,
        iv: JSON.parse(egg.iv),
        inherited: JSON.parse(egg.inherited || "[]"),
        shiny: !!egg.shiny,
        mega: egg.mega || null,
        eggGroup: egg.egg_group,
        hatchMs: egg.hatch_ms,
      };
      exec("DELETE FROM nursery_eggs WHERE id=?", egg.id);
      const giftId = randomUUID();
      exec(
        "INSERT INTO egg_gifts(id,sender,recipient,day,at,payload,claimed) VALUES(?,?,?,?,?,?,0)",
        giftId,
        uid,
        recipient,
        day(),
        now(),
        JSON.stringify(payload),
      );
      return {
        giftId,
        nursery: view(uid),
        summary: summary(uid),
      };
    });
    notifySocial(recipient);
    notifySocial(uid);
    return res;
  }
  function claimEggGift(uid, b) {
    const res = atomic(() => {
      const g = q(
        "SELECT g.*, u.name AS sender_name FROM egg_gifts g JOIN users u ON u.uid=g.sender WHERE g.id=? AND g.recipient=?",
        String(b.id || ""),
        uid,
      );
      if (!g) throw fail(404, "Egg gift not found");
      if (g.claimed)
        return {
          alreadyClaimed: true,
          nursery: view(uid),
          summary: summary(uid),
        };
      if (eggCount(uid) >= G.NurseryRules.MAX_EGGS)
        throw fail(409, "Hatchery is full (max 8 eggs)");
      const p = JSON.parse(g.payload);
      const eggId = randomUUID();
      exec(
        "INSERT INTO nursery_eggs(id,owner,dex,iv,inherited,shiny,mega,egg_group,hatch_ms,status,incubate_started,incubate_ends,source,from_name,created) VALUES(?,?,?,?,?,?,?,?,?,'stored',NULL,NULL,'gift',?,?)",
        eggId,
        uid,
        p.dex,
        JSON.stringify(p.iv),
        JSON.stringify(p.inherited || []),
        p.shiny ? 1 : 0,
        p.mega || null,
        p.eggGroup,
        p.hatchMs,
        g.sender_name || null,
        now(),
      );
      exec("UPDATE egg_gifts SET claimed=1 WHERE id=?", g.id);
      const row = q("SELECT * FROM nursery_eggs WHERE id=?", eggId);
      return {
        egg: publicEgg(row),
        nursery: view(uid),
        summary: summary(uid),
      };
    });
    notifySocial(uid);
    return res;
  }
  function route(route, uid, b, url) {
    if (route === "/nursery")
      return view(uid, url.searchParams.get("owner") || uid);
    if (route === "/nursery/primary")
      return atomic(() => {
        if (active(uid)) throw fail(409, "Claim the current stay first");
        if (b.dex != null) parent(uid, b.dex);
        exec("DELETE FROM nursery_invites WHERE owner=?", uid);
        exec("DELETE FROM nursery_rooms WHERE owner=?", uid);
        if (b.dex != null)
          exec(
            "INSERT INTO nursery_rooms VALUES(?,?,?)",
            uid,
            b.dex,
            randomUUID(),
          );
        return view(uid);
      });
    if (route === "/nursery/invite") {
      ensureFriend(uid, b.uid);
      const room = q("SELECT * FROM nursery_rooms WHERE owner=?", uid);
      if (!room) throw fail(409, "Place a primary Pokemon first");
      exec(
        "INSERT INTO nursery_invites VALUES(?,?,?,?) ON CONFLICT(owner,guest) DO UPDATE SET epoch=excluded.epoch,at=excluded.at",
        uid,
        b.uid,
        room.epoch,
        now(),
      );
      notifySocial(b.uid);
      return view(uid);
    }
    if (route === "/nursery/start") {
      const result = atomic(() => {
        const owner = b.owner || uid,
          friend = owner !== uid;
        if (friend) ensureFriend(uid, owner);
        const room = q("SELECT * FROM nursery_rooms WHERE owner=?", owner);
        if (!room || room.epoch !== b.epoch)
          throw fail(409, "Nursery primary changed");
        if (
          friend &&
          !q(
            "SELECT owner FROM nursery_invites WHERE owner=? AND guest=? AND epoch=?",
            owner,
            uid,
            room.epoch,
          )
        )
          throw fail(403, "Nursery invitation required");
        if (active(owner)) throw fail(409, "Nursery is occupied");
        if (
          friend &&
          q(
            "SELECT id FROM nursery_hatches WHERE guest=? AND guest_claim IS NULL LIMIT 1",
            uid,
          )
        )
          throw fail(409, "Already participating in a friend stay");
        const a = parent(owner, room.dex),
          p = parent(uid, b.dex),
          duration = G.NurseryRules.stayDuration(room.dex, b.dex, friend);
        if (!duration) throw fail(400, "Incompatible egg groups");
        // Breeding lodge stay is strictly fixed at 8 hours and cannot be shortened.
        exec(
          "INSERT INTO nursery_hatches(id,owner,guest,dex,partner,a,b,started,ends,a_shiny,b_shiny) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
          randomUUID(),
          owner,
          friend ? uid : null,
          room.dex,
          b.dex,
          JSON.stringify(a),
          JSON.stringify(p),
          now(),
          now() + duration,
          saved(owner).save.shiny?.[room.dex] ? 1 : 0,
          saved(uid).save.shiny?.[b.dex] ? 1 : 0,
        );
        return view(uid, owner);
      });
      notifySocial(b.owner || uid);
      if ((b.owner || uid) !== uid) notifySocial(uid);
      return result;
    }
    if (route === "/nursery/claim") {
      const result = claim(uid, b);
      notifySocial(uid);
      return result;
    }
    if (route === "/nursery/egg/incubate") {
      const result = incubateEgg(uid, b);
      notifySocial(uid);
      return result;
    }
    if (route === "/nursery/egg/hatch") {
      const result = hatchEgg(uid, b);
      notifySocial(uid);
      return result;
    }
    if (route === "/nursery/egg/recycle") {
      const result = recycleEgg(uid, b);
      notifySocial(uid);
      return result;
    }
    if (route === "/nursery/egg/gift") return giftEgg(uid, b);
    if (route === "/nursery/egg-gifts/claim") return claimEggGift(uid, b);
    if (route === "/gifts/send") {
      atomic(() => {
        ensureFriend(uid, b.uid);
        if (
          q(
            "SELECT id FROM gifts WHERE sender=? AND recipient=? AND day=?",
            uid,
            b.uid,
            day(),
          )
        )
          throw fail(409, "Gift already sent today");
        if (
          q(
            "SELECT COUNT(*) AS n FROM gifts WHERE sender=? AND day=?",
            uid,
            day(),
          ).n >= 10
        )
          throw fail(409, "Daily gift limit reached");
        const roll = rng(),
          reward =
            roll < 0.6
              ? { coins: 200 + Math.floor(rng() * 301) }
              : roll < 0.85
                ? { tickets: 1 }
                : { gems: 1 };
        exec(
          "INSERT INTO gifts(id,sender,recipient,day,at,reward) VALUES(?,?,?,?,?,?)",
          randomUUID(),
          uid,
          b.uid,
          day(),
          now(),
          JSON.stringify(reward),
        );
      });
      notifySocial(b.uid);
      notifySocial(uid);
      return summary(uid);
    }
    if (route === "/gifts/claim") {
      const result = atomic(() => {
        const g = q(
          "SELECT * FROM gifts WHERE id=? AND recipient=?",
          String(b.id || ""),
          uid,
        );
        if (!g) throw fail(404, "Gift not found");
        const report = JSON.parse(g.reward);
        if (g.claimed) return { ...saved(uid), report, alreadyClaimed: true };
        const s = revision(uid, b.rev);
        s.coins += report.coins || 0;
        s.tickets.t1 += report.tickets || 0;
        s.abilityGems += report.gems || 0;
        if (s.coins > 1e8 || s.abilityGems > 1e8 || s.tickets.t1 > 1e7)
          throw fail(409, "Wallet limit reached");
        exec("UPDATE gifts SET claimed=1 WHERE id=?", g.id);
        return { ...save(uid, s), report };
      });
      notifySocial(uid);
      return result;
    }
    throw fail(404, "Unknown social action");
  }
  // Only accelerates the currently incubating egg in the Hatchery:
  // 1 hour per full completed Expedition cycle (never shortens the 8h breeding stay!).
  function accelerate(uid, completedCycles) {
    const cycles = Math.floor(Number(completedCycles) || 0);
    if (!(cycles >= 1)) return [];
    const at = now();
    const egg = q(
      "SELECT id, incubate_ends FROM nursery_eggs WHERE owner=? AND status='incubating' AND incubate_ends>? LIMIT 1",
      uid,
      at,
    );
    if (!egg) return [];
    const reduceMs = Math.min(
      egg.incubate_ends - at,
      cycles * G.NurseryRules.CYCLE_ACCEL_MS,
    );
    if (reduceMs <= 0) return [];
    exec(
      "UPDATE nursery_eggs SET incubate_ends=incubate_ends-? WHERE id=?",
      reduceMs,
      egg.id,
    );
    notifySocial(uid);
    return [{ id: egg.id, cycles, seconds: Math.round(reduceMs / 1000) }];
  }
  return { summary, route, accelerate };
};
