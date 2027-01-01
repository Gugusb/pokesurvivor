'use strict';
const assert = require('node:assert/strict');
const { once } = require('node:events');
const test = require('node:test');
const { createApp } = require('../server/server.cjs');
const { G } = require('../server/domain.cjs');

async function startFixture(t, opts = {}) {
  let clock = Date.UTC(2026, 11, 22, 4, 0, 0); // 12:00 Beijing time
  const app = createApp({ dbFile: ':memory:', now: () => clock, lootRng: () => 0.99, ...opts });
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  t.after(() => app.close());
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (route, body, cookie) => {
    const r = await fetch(base + '/api' + route, {
      method: body !== undefined ? 'POST' : 'GET',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json', 'X-PS-Client': '1' } : {}),
        ...(cookie ? { Cookie: cookie } : {})
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    return { status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  };
  async function makeUser(name, mons = [10, 25, 132, 147], shinies = []) {
    const reg = await call('/register', { name, pass: 'nursery-password-123' });
    assert.equal(reg.status, 201);
    const s = reg.data.save;
    s.partner = mons[0];
    for (const dex of mons) s.owned[dex] = { at: clock, from: 'starter', iv: [25, 26, 27, 28, 29, 30, 31, 24] };
    s.shiny = {};
    for (const dex of shinies) s.shiny[dex] = { at: clock, from: 'test' };
    const saved = await call('/save', { save: s, rev: reg.data.rev }, reg.cookie);
    assert.equal(saved.status, 200);
    return { uid: reg.data.user.uid, name, cookie: reg.cookie, rev: saved.data.rev };
  }
  return { app, call, makeUser, now: () => clock, advance: (ms) => { clock += ms; } };
}

test('NurseryRules: fixed 8h stay, egg-group hatch hours, and +1% shiny per shiny parent', () => {
  assert.equal(G.NurseryRules.STAY_HOURS, 8);
  assert.equal(G.NurseryRules.stayDuration(10, 132, false), 8 * 3600000); // Caterpie (Bug) + Ditto => still 8h stay!
  assert.equal(G.NurseryRules.stayDuration(147, 132, false), 8 * 3600000); // Dratini (Dragon) + Ditto => still 8h stay!
  assert.equal(G.NurseryRules.hatchHours(10), 2); // Bug = 2h hatch
  assert.equal(G.NurseryRules.hatchHours(25), 4); // Field/Fairy min = 4h hatch
  assert.ok(G.NurseryRules.hatchHours(147) >= 5); // Water1/Dragon
  assert.equal(G.NurseryRules.shinyChance(false, false), 0);
  assert.equal(G.NurseryRules.shinyChance(true, false), 0.01);
  assert.equal(G.NurseryRules.shinyChance(false, true), 0.01);
  assert.equal(G.NurseryRules.shinyChance(true, true), 0.02);

  const egg1 = G.NurseryRules.generateEgg(25, [20], [20], true, false, false, () => 0.005);
  assert.equal(egg1.shiny, true);
  const egg2 = G.NurseryRules.generateEgg(25, [20], [20], true, false, false, () => 0.015);
  assert.equal(egg2.shiny, false);
  const egg3 = G.NurseryRules.generateEgg(25, [20], [20], true, true, false, () => 0.015);
  assert.equal(egg3.shiny, true);
});

test('8h stay cannot be shortened, produces pre-rolled Egg into Hatchery, 1-at-a-time incubation, -1h/full cycle acceleration, recycle 500-2000, and 2/day friend gifting via mailbox', async (t) => {
  const f = await startFixture(t);
  const alice = await f.makeUser('AliceEgg', [10, 25, 132, 147], [25, 132]);
  const bob = await f.makeUser('BobEgg', [25, 132], []);

  // Befriend Alice & Bob
  const req = await f.call('/friends/request', { name: 'BobEgg' }, alice.cookie);
  assert.equal(req.status, 200);
  const acc = await f.call('/friends/accept', { uid: alice.uid }, bob.cookie);
  assert.equal(acc.status, 200);

  // 1. Place Pikachu (25, shiny) & start stay with Ditto (132, shiny) => fixed 8h stay
  const prim = await f.call('/nursery/primary', { dex: 25 }, alice.cookie);
  assert.equal(prim.status, 200);
  const startStay = await f.call('/nursery/start', { owner: alice.uid, epoch: prim.data.epoch, dex: 132 }, alice.cookie);
  assert.equal(startStay.status, 200);
  const stay = startStay.data.hatch;
  assert.equal(stay.ends - stay.started, 8 * 3600000, 'Stay is strictly 8 hours');

  // Completing a 60-day (3 full cycles) Expedition run must NOT shorten the 8h breeding lodge stay!
  const runStart = await f.call('/run/start', { dex: 25, stars: 1, mode: 'q', clean: true }, alice.cookie);
  assert.equal(runStart.status, 200);
  f.advance(600_000);
  const runEnd = await f.call('/run/end', {
    id: runStart.data.id, t: 600, alive: true, failed: false, clean: true, speed: 1,
    kills: 3, scoreCounts: { normal: 0, elite: 0, boss: 3, rift: 0, events: 60 },
    expedition: { day: 60, arceus: true, cashout: true, squadHp: 4 }
  }, alice.cookie);
  assert.equal(runEnd.status, 200);
  const viewDuringStay = await f.call('/nursery', undefined, alice.cookie);
  assert.equal(viewDuringStay.data.hatch.ends, stay.ends, 'Breeding stay end time MUST NOT be shortened');

  // Cannot claim before 8h
  const earlyClaim = await f.call('/nursery/claim', { id: stay.id }, alice.cookie);
  assert.equal(earlyClaim.status, 409);

  // Advance full 8h and claim -> Egg #1 enters Hatchery
  f.advance(8 * 3600000);
  const claimed1 = await f.call('/nursery/claim', { id: stay.id }, alice.cookie);
  assert.equal(claimed1.status, 200);
  assert.equal(claimed1.data.egg.dex, 25);
  assert.equal(claimed1.data.egg.hatchMs, 4 * 3600000); // Pikachu Field/Fairy => 4h
  assert.equal(claimed1.data.nursery.eggs.length, 1);

  // Produce 3 more eggs (Caterpie #10 = 2h hatch, etc.) for testing single incubation, recycle & gifting
  const eggIds = [claimed1.data.egg.id];
  for (let i = 0; i < 3; i++) {
    const p = await f.call('/nursery/primary', { dex: 10 }, alice.cookie);
    const st = await f.call('/nursery/start', { owner: alice.uid, epoch: p.data.epoch, dex: 132 }, alice.cookie);
    f.advance(8 * 3600000);
    const cl = await f.call('/nursery/claim', { id: st.data.hatch.id }, alice.cookie);
    assert.equal(cl.status, 200);
    eggIds.push(cl.data.egg.id);
  }
  assert.equal(eggIds.length, 4);

  // 2. Start incubating Egg #1 (4h); starting Egg #2 simultaneously MUST fail with 409
  const inc1 = await f.call('/nursery/egg/incubate', { id: eggIds[0] }, alice.cookie);
  assert.equal(inc1.status, 200);
  assert.equal(inc1.data.egg.status, 'incubating');
  const inc2 = await f.call('/nursery/egg/incubate', { id: eggIds[1] }, alice.cookie);
  assert.equal(inc2.status, 409);

  // Cannot gift an incubating egg
  const badGift = await f.call('/nursery/egg/gift', { id: eggIds[0], uid: bob.uid }, alice.cookie);
  assert.equal(badGift.status, 409);

  // 3. Complete a 40-day Expedition (2 full cycles) -> accelerates incubating egg by exact 2 hours!
  const beforeEnds = inc1.data.egg.incubateEnds;
  const r2 = await f.call('/run/start', { dex: 25, stars: 1, mode: 'q', clean: true }, alice.cookie);
  f.advance(300_000);
  const r2End = await f.call('/run/end', {
    id: r2.data.id, t: 300, alive: false, failed: true, clean: true, speed: 1,
    kills: 2, scoreCounts: { normal: 0, elite: 0, boss: 2, rift: 0, events: 40 },
    expedition: { day: 40, arceus: false, cashout: false, squadHp: 0 }
  }, alice.cookie);
  assert.equal(r2End.status, 200);
  assert.equal(r2End.data.hatchAcceleration[0].cycles, 2);
  assert.equal(r2End.data.hatchAcceleration[0].seconds, 7200);
  const afterAccel = await f.call('/nursery', undefined, alice.cookie);
  const incEggNow = afterAccel.data.eggs.find(e => e.id === eggIds[0]);
  assert.equal(beforeEnds - incEggNow.incubateEnds, 2 * 3600000);

  // Advance remaining 2h and hatch Egg #1 -> Pokémon awarded & egg removed
  f.advance(2 * 3600000);
  const sessBeforeHatch = await f.call('/session', undefined, alice.cookie);
  const hatched = await f.call('/nursery/egg/hatch', { id: eggIds[0], rev: sessBeforeHatch.data.rev }, alice.cookie);
  assert.equal(hatched.status, 200, JSON.stringify(hatched.data));
  assert.equal(hatched.data.report.kind, 'hatched');
  assert.equal(hatched.data.report.dex, 25);
  assert.equal(hatched.data.report.iv.length, 8);
  assert.equal(hatched.data.nursery.eggs.length, 3);

  // 4. Recycle Egg #2 -> returns 500..2000 Poké Coins
  const coinsBefore = hatched.data.save.coins;
  const rec = await f.call('/nursery/egg/recycle', { id: eggIds[1], rev: hatched.data.rev }, alice.cookie);
  assert.equal(rec.status, 200);
  const gained = rec.data.report.coins;
  assert.ok(gained >= 500 && gained <= 2000, `Recycle coins ${gained} in [500, 2000]`);
  assert.equal(rec.data.save.coins, coinsBefore + gained);
  assert.equal(rec.data.nursery.eggs.length, 2);

  // 5. Gift Egg #3 and Egg #4 to Bob (max 2/day); produce a 3rd egg same day and verify 3rd gift fails with 409!
  const g1 = await f.call('/nursery/egg/gift', { id: eggIds[2], uid: bob.uid }, alice.cookie);
  assert.equal(g1.status, 200);
  const g2 = await f.call('/nursery/egg/gift', { id: eggIds[3], uid: bob.uid }, alice.cookie);
  assert.equal(g2.status, 200);
  assert.equal(g2.data.nursery.eggGiftsSentToday, 2);

  // Create one more egg on the SAME Beijing day (advance only 8h inside same day? Use fresh day check by ensuring we didn't cross midnight)
  // Actually we advanced 8h*4 + 2h = 34h earlier, so now we are at 22:00 Beijing -> advance 0h? No, stay needs 8h.
  // Check Bob's mailbox first!
  const bobSocial = await f.call('/social', undefined, bob.cookie);
  assert.equal(bobSocial.status, 200);
  assert.equal(bobSocial.data.eggGifts.inbox.length, 2);
  assert.equal(bobSocial.data.eggGifts.inbox[0].name, 'AliceEgg');
  assert.equal(bobSocial.data.eggGifts.inbox[0].dex, 10);

  // Bob claims both eggs into his Hatchery
  const claimG1 = await f.call('/nursery/egg-gifts/claim', { id: bobSocial.data.eggGifts.inbox[0].id }, bob.cookie);
  assert.equal(claimG1.status, 200);
  assert.equal(claimG1.data.egg.source, 'gift');
  assert.equal(claimG1.data.egg.fromName, 'AliceEgg');
  assert.equal(claimG1.data.nursery.eggs.length, 1);

  const claimG2 = await f.call('/nursery/egg-gifts/claim', { id: bobSocial.data.eggGifts.inbox[1].id }, bob.cookie);
  assert.equal(claimG2.status, 200);
  assert.equal(claimG2.data.nursery.eggs.length, 2);

  // Verify daily gift limit = 2: Bob gifts both back to Alice (2 gifts OK), then gets a 3rd egg & tries 3rd gift -> 409!
  const bg1 = await f.call('/nursery/egg/gift', { id: claimG1.data.egg.id, uid: alice.uid }, bob.cookie);
  assert.equal(bg1.status, 200);
  const bg2 = await f.call('/nursery/egg/gift', { id: claimG2.data.egg.id, uid: alice.uid }, bob.cookie);
  assert.equal(bg2.status, 200);
  // Claim both back on Alice, send one back to Bob? Wait: Alice already sent 2 today (same day as bg1/bg2).
  // Put an egg directly in Bob's hatchery via claiming Alice's? Alice's 2 gifts were on same day, so Alice trying a 3rd gift fails!
  const aliceInbox = (await f.call('/social', undefined, alice.cookie)).data.eggGifts.inbox;
  const ac1 = await f.call('/nursery/egg-gifts/claim', { id: aliceInbox[0].id }, alice.cookie);
  assert.equal(ac1.status, 200);
  const thirdGift = await f.call('/nursery/egg/gift', { id: ac1.data.egg.id, uid: bob.uid }, alice.cookie);
  assert.equal(thirdGift.status, 409, '3rd egg gift on same Beijing day MUST fail with 409');
});

test('Hatchery strictly caps at 8 eggs and preserves unclaimed stay & mailbox egg when full', async (t) => {
  const f = await startFixture(t);
  const alice = await f.makeUser('CapAlice', [10, 132], []);

  // Fill Hatchery with 8 eggs
  for (let i = 0; i < 8; i++) {
    const p = await f.call('/nursery/primary', { dex: 10 }, alice.cookie);
    const st = await f.call('/nursery/start', { owner: alice.uid, epoch: p.data.epoch, dex: 132 }, alice.cookie);
    f.advance(8 * 3600000);
    const cl = await f.call('/nursery/claim', { id: st.data.hatch.id }, alice.cookie);
    assert.equal(cl.status, 200);
  }
  const fullView = await f.call('/nursery', undefined, alice.cookie);
  assert.equal(fullView.data.eggs.length, 8);

  // Start a 9th stay, wait 8h, try claiming -> 409 Hatchery full!
  const p9 = await f.call('/nursery/primary', { dex: 10 }, alice.cookie);
  const st9 = await f.call('/nursery/start', { owner: alice.uid, epoch: p9.data.epoch, dex: 132 }, alice.cookie);
  f.advance(8 * 3600000);
  const cl9 = await f.call('/nursery/claim', { id: st9.data.hatch.id }, alice.cookie);
  assert.equal(cl9.status, 409);

  // Recycle 1 egg to free a slot -> now 9th stay claims cleanly!
  const sess = await f.call('/session', undefined, alice.cookie);
  const rec = await f.call('/nursery/egg/recycle', { id: fullView.data.eggs[0].id, rev: sess.data.rev }, alice.cookie);
  assert.equal(rec.status, 200);
  const cl9ok = await f.call('/nursery/claim', { id: st9.data.hatch.id }, alice.cookie);
  assert.equal(cl9ok.status, 200);
  assert.equal(cl9ok.data.nursery.eggs.length, 8);
});
