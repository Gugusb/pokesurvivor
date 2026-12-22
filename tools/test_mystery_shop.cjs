"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("../server/server.cjs");
const { G } = require("../server/domain.cjs");
const {
  cycleInfo,
  pickUserPositions,
  generateCyclePayload,
  finalUnitPrice,
  POOL_SIZE,
  USER_SLOTS,
  MAX_ACCEPTED_INVITES,
} = require("../server/exchange.cjs");

test("Beijing 10:00 and 22:00 cycle boundaries & rounding", () => {
  // 2026-12-22 09:59:59 UTC+8 == 2026-12-22 01:59:59 UTC
  const before10 = cycleInfo(Date.parse("2026-12-22T01:59:59Z"));
  assert.equal(before10.cycleId, "2026-12-21-22");
  // 2026-12-22 10:00:00 UTC+8 == 2026-12-22 02:00:00 UTC
  const at10 = cycleInfo(Date.parse("2026-12-22T02:00:00Z"));
  assert.equal(at10.cycleId, "2026-12-22-10");
  // 2026-12-22 21:59:59 UTC+8 == 2026-12-22 13:59:59 UTC
  const before22 = cycleInfo(Date.parse("2026-12-22T13:59:59Z"));
  assert.equal(before22.cycleId, "2026-12-22-10");
  // 2026-12-22 22:00:00 UTC+8 == 2026-12-22 14:00:00 UTC
  const at22 = cycleInfo(Date.parse("2026-12-22T14:00:00Z"));
  assert.equal(at22.cycleId, "2026-12-22-22");

  // Ceiling discount rounding
  assert.equal(finalUnitPrice(1800, 0.9), 1620);
  assert.equal(finalUnitPrice(999, 0.8), 800);
  assert.equal(finalUnitPrice(1, 0.1), 1);
  assert.equal(finalUnitPrice(180000, 0.1), 18000);
});

test("500-slot pool generation and deterministic 10-slot per-UID mapping", () => {
  const payload = generateCyclePayload(G);
  assert.equal(payload.items.length, POOL_SIZE);
  assert.equal(payload.discounts.length, POOL_SIZE);
  for (const it of payload.items) {
    assert.ok(it && it.kind);
    if (it.kind === "mega_stone") assert.ok(G.MEGA_TYPES[it.subId]);
    if (it.kind === "skill_tm") assert.ok(G.INNATE_SKILLS.some((s) => s.id === it.subId));
    if (it.kind === "ability_medal") assert.ok(G.AbilityDefs.BY_ID[it.subId]?.leader);
  }
  const p1 = pickUserPositions("2026-12-22-10", "uid-alpha");
  const p2 = pickUserPositions("2026-12-22-10", "uid-alpha");
  const p3 = pickUserPositions("2026-12-22-10", "uid-beta");
  assert.equal(p1.length, USER_SLOTS);
  assert.equal(new Set(p1).size, USER_SLOTS);
  assert.deepEqual(p1, p2);
  assert.notDeepEqual(p1, p3);
  for (const pos of p1) assert.ok(pos >= 0 && pos < POOL_SIZE);
});

async function makeFixture(t, startMs) {
  let clock = startMs;
  const app = createApp({ coopEnabled: false, dbFile: ":memory:", now: () => clock });
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  t.after(() => app.close());
  const base = "http://127.0.0.1:" + app.server.address().port;

  async function req(route, body, cookie) {
    const res = await fetch(base + "/api" + route, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json", "X-PS-Client": "1" }),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    return {
      status: res.status,
      body: await res.json(),
      cookie: set ? set.split(";")[0] : cookie,
    };
  }

  async function signup(name) {
    const r = await req("/register", { name, pass: "test-only-strong-password" });
    assert.equal(r.status, 201);
    return { uid: r.body.user.uid, name: r.body.user.name, cookie: r.cookie };
  }

  async function beFriends(a, b) {
    const r1 = await req("/friends/request", { name: b.name }, a.cookie);
    assert.equal(r1.status, 200);
    const r2 = await req("/friends/accept", { uid: a.uid }, b.cookie);
    assert.equal(r2.status, 200);
  }

  function grantCoins(uid, leagueCoins, patchFn) {
    const row = app.db.prepare("SELECT payload, rev FROM saves WHERE uid=?").get(uid);
    const s = JSON.parse(row.payload);
    s.leagueCoins = leagueCoins;
    if (patchFn) patchFn(s);
    app.db.prepare("UPDATE saves SET payload=?, rev=rev+1 WHERE uid=?").run(JSON.stringify(s), uid);
  }

  return {
    app,
    req,
    signup,
    beFriends,
    grantCoins,
    advanceMs(ms) {
      clock += ms;
    },
  };
}

test("Mystery Shop: sharing quota (3/3), independent purchase limits, guards, and cycle expiration", async (t) => {
  // Start right at 2026-12-22 10:05 UTC+8
  const fx = await makeFixture(t, Date.parse("2026-12-22T02:05:00Z"));
  const host = await fx.signup("ShopHost");
  const f1 = await fx.signup("FriendOne");
  const f2 = await fx.signup("FriendTwo");
  const f3 = await fx.signup("FriendThree");
  const f4 = await fx.signup("FriendFour");

  for (const f of [f1, f2, f3, f4]) await fx.beFriends(host, f);
  fx.grantCoins(host.uid, 5000000);
  fx.grantCoins(f1.uid, 5000000);

  // Host views own shop
  const hostView = await fx.req("/mystery-shop", undefined, host.cookie);
  assert.equal(hostView.status, 200);
  assert.equal(hostView.body.cycleId, "2026-12-22-10");
  assert.equal(hostView.body.slots.length, USER_SLOTS);
  assert.equal(hostView.body.maxAccepted, MAX_ACCEPTED_INVITES);
  assert.equal(hostView.body.friends.length, 4);

  // Overwrite host's 10 positions in DB cycle payload deterministically to test every edge case cleanly:
  // slot 0: pokeball_5 (limit 5), slot 1: shiny_egg (placeholder), slot 2: mega_stone, slot 3: skill_tm, slot 4: ability_medal
  const cycleRow = fx.app.db.prepare("SELECT payload FROM mystery_shop_cycles WHERE cycle_id=?").get("2026-12-22-10");
  const payload = JSON.parse(cycleRow.payload);
  const pos0 = hostView.body.slots[0].poolPos;
  const pos1 = hostView.body.slots[1].poolPos;
  const pos2 = hostView.body.slots[2].poolPos;
  const pos3 = hostView.body.slots[3].poolPos;
  const pos4 = hostView.body.slots[4].poolPos;
  const sampleMega = G.MEGA_FORMS.find((m) => m.available && m.basicComplete && G.MEGA_TYPES[m.id]).id;
  const sampleTm = G.INNATE_SKILLS[0].id;
  const sampleMedal = Object.values(G.AbilityDefs.BY_ID).find((d) => d.leader).id;

  payload.items[pos0] = { kind: "pokeball_5" };
  payload.discounts[pos0] = 0.5;
  payload.items[pos1] = { kind: "shiny_egg" };
  payload.discounts[pos1] = 0.1;
  payload.items[pos2] = { kind: "mega_stone", subId: sampleMega };
  payload.discounts[pos2] = 0.8;
  payload.items[pos3] = { kind: "skill_tm", subId: sampleTm };
  payload.discounts[pos3] = 0.9;
  payload.items[pos4] = { kind: "ability_medal", subId: sampleMedal };
  payload.discounts[pos4] = 0.5;
  fx.app.db.prepare("UPDATE mystery_shop_cycles SET payload=? WHERE cycle_id=?").run(JSON.stringify(payload), "2026-12-22-10");

  // Placeholder item cannot be bought
  const eggBuy = await fx.req("/mystery-shop/buy", { hostUid: host.uid, slotIdx: 1, qty: 1 }, host.cookie);
  assert.equal(eggBuy.status, 400);

  // Mega Stone, Skill TM, Ability Medal purchase + duplicate rejection
  const megaBuy1 = await fx.req("/mystery-shop/buy", { hostUid: host.uid, slotIdx: 2, qty: 1 }, host.cookie);
  assert.equal(megaBuy1.status, 200);
  assert.ok(megaBuy1.body.save.megaStones[sampleMega]);
  const megaBuy2 = await fx.req("/mystery-shop/buy", { hostUid: host.uid, slotIdx: 2, qty: 1 }, host.cookie);
  assert.equal(megaBuy2.status, 400);

  const tmBuy = await fx.req("/mystery-shop/buy", { hostUid: host.uid, slotIdx: 3, qty: 1 }, host.cookie);
  assert.equal(tmBuy.status, 200);
  assert.ok(tmBuy.body.save.tmUnlocked[sampleTm]);

  const medalBuy = await fx.req("/mystery-shop/buy", { hostUid: host.uid, slotIdx: 4, qty: 1 }, host.cookie);
  assert.equal(medalBuy.status, 200);
  assert.ok(medalBuy.body.save.abilityMedals[sampleMedal]);

  // Share to all 4 friends (sending invites is allowed until 3 are accepted)
  for (const f of [f1, f2, f3, f4]) {
    const sh = await fx.req("/mystery-shop/share", { friendUid: f.uid }, host.cookie);
    assert.equal(sh.status, 200);
  }

  // f1, f2, f3 accept -> succeeds
  for (const f of [f1, f2, f3]) {
    const view = await fx.req("/mystery-shop", undefined, f.cookie);
    const inv = view.body.incomingInvites.find((x) => x.hostUid === host.uid);
    assert.equal(inv.status, "pending");
    const acc = await fx.req("/mystery-shop/accept", { inviteId: inv.id }, f.cookie);
    assert.equal(acc.status, 200);
  }

  // f4 sees invite marked 'full' and cannot accept (409)
  const f4View = await fx.req("/mystery-shop", undefined, f4.cookie);
  const f4Inv = f4View.body.incomingInvites.find((x) => x.hostUid === host.uid);
  assert.equal(f4Inv.status, "full");
  const f4Acc = await fx.req("/mystery-shop/accept", { inviteId: f4Inv.id }, f4.cookie);
  assert.equal(f4Acc.status, 409);

  // Host buys out ALL 5 of slot 0 (pokeball_5 at 50% off -> 4050 each -> 20250 total)
  const hostBuy0 = await fx.req("/mystery-shop/buy", { hostUid: host.uid, slotIdx: 0, qty: 5 }, host.cookie);
  assert.equal(hostBuy0.status, 200);
  assert.equal(hostBuy0.body.remaining, 0);
  assert.equal(hostBuy0.body.totalCost, Math.ceil(8100 * 0.5) * 5);

  // Host cannot buy a 6th
  const hostBuyOver = await fx.req("/mystery-shop/buy", { hostUid: host.uid, slotIdx: 0, qty: 1 }, host.cookie);
  assert.equal(hostBuyOver.status, 400);

  // Friend f1 visits Host's shop and STILL has full 5/5 independent limit on slot 0!
  const f1HostShop = await fx.req("/mystery-shop?host=" + encodeURIComponent(host.uid), undefined, f1.cookie);
  assert.equal(f1HostShop.status, 200);
  assert.equal(f1HostShop.body.hostUid, host.uid);
  assert.equal(f1HostShop.body.isSelf, false);
  assert.equal(f1HostShop.body.slots[0].bought, 0);
  assert.equal(f1HostShop.body.slots[0].remaining, 5);

  const f1Buy0 = await fx.req("/mystery-shop/buy", { hostUid: host.uid, slotIdx: 0, qty: 2 }, f1.cookie);
  assert.equal(f1Buy0.status, 200);
  assert.equal(f1Buy0.body.remaining, 3);
  assert.equal(f1Buy0.body.save.pokeballs.pokeball, 15); // 5 initial + 2×5 purchased

  // Research 3 unlocked TM cannot be bought again
  const tmDexEntry = Object.entries(G.FIXED_SKILLS).find(([, mid]) => mid === sampleTm);
  if (tmDexEntry) {
    const root = G.MonProgression.rootFor(+tmDexEntry[0]);
    fx.grantCoins(f1.uid, 5000000, (s) => {
      s.research = s.research || {};
      s.research[root] = { claimed: { diff5: true } };
    });
    const dupTmRes = await fx.req("/mystery-shop/buy", { hostUid: host.uid, slotIdx: 3, qty: 1 }, f1.cookie);
    assert.equal(dupTmRes.status, 400);
  }

  // Advance clock by 12 hours -> crosses Beijing 22:00 boundary -> new cycle '2026-12-22-22'
  fx.advanceMs(12 * 3600 * 1000);
  const f1Next = await fx.req("/mystery-shop", undefined, f1.cookie);
  assert.equal(f1Next.status, 200);
  assert.equal(f1Next.body.cycleId, "2026-12-22-22");
  const oldInv = f1Next.body.incomingInvites.find((x) => x.cycleId === "2026-12-22-10");
  assert.equal(oldInv.status, "expired");

  // f1 can no longer buy from host's shop in new cycle (403)
  const staleBuy = await fx.req("/mystery-shop/buy", { hostUid: host.uid, slotIdx: 0, qty: 1 }, f1.cookie);
  assert.equal(staleBuy.status, 403);

  // Host has fresh 0/3 accepted quota in the new cycle
  const hostNext = await fx.req("/mystery-shop", undefined, host.cookie);
  assert.equal(hostNext.body.myAcceptedCount, 0);
});
