'use strict';
const assert = require('node:assert/strict');
const { once } = require('node:events');
const test = require('node:test');
const { createApp } = require('../server/server.cjs');
const { G } = require('../server/domain.cjs');

async function startFixture(t, opts = {}) {
  let clock = Date.now();
  const app = createApp({ dbFile: ':memory:', now: () => clock, lootRng: () => 0.99, ...opts });
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  t.after(() => app.close());
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (route, body, cookie, originHeader) => {
    const r = await fetch(base + '/api' + route, {
      method: body !== undefined ? 'POST' : 'GET',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json', 'X-PS-Client': '1' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(originHeader ? { Origin: originHeader } : {})
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    return { status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  };
  return { app, call, tick: (ms) => { clock += ms; } };
}

test('local dev server unlocks all difficulties and allows expedition victory league rank while keeping leaderboards clean', async (t) => {
  const f = await startFixture(t);
  const reg = await f.call('/register', { name: 'DevTester', pass: 'dev-test-password-123' });
  assert.equal(reg.status, 201);
  const cookie = reg.cookie;
  const seed = reg.data.save;
  seed.owned[4] = { at: Date.now(), from: 'starter', iv: Array(8).fill(20) };
  seed.partner = 4;
  assert.equal((await f.call('/save', { save: seed, rev: reg.data.rev }, cookie)).status, 200);

  // Unlock all difficulties via local dev route
  const unlocked = await f.call('/dev/unlock-difficulties', {}, cookie);
  assert.equal(unlocked.status, 200);
  assert.equal(G.Difficulty.unlocked(unlocked.data.save), 8);

  // Start a dirty (dev mode) 8★ expedition run
  const start = await f.call('/run/start', { dex: 4, stars: 8, mode: 'q', clean: false }, cookie);
  assert.equal(start.status, 200, JSON.stringify(start.data));
  f.tick(600_000);

  // End with Day-60 Arceus clear + devAllowRank -> awards league rank (3 + 1 bonus = 4 stars)
  const end = await f.call('/run/end', {
    id: start.data.id,
    t: 600,
    alive: true,
    failed: false,
    clean: false,
    devAllowRank: true,
    speed: 1,
    kills: 3,
    scoreCounts: { normal: 0, elite: 0, boss: 3, rift: 0, events: 60 },
    expedition: { day: 60, arceus: true, cashout: true, squadHp: 4 }
  }, cookie);
  assert.equal(end.status, 200, JSON.stringify(end.data));
  assert.equal(end.data.leagueResult.reason, 'cleared');
  assert.equal(end.data.leagueResult.award, 4); // 3 (SSS) + 1 (diff > rank)
  assert.equal(G.LeagueRank.view(end.data.save).points, 4);

  // Leaderboards remain completely untouched for dirty runs
  assert.equal(f.app.db.prepare('SELECT COUNT(*) AS n FROM run_scores').get().n, 0);
  assert.equal(f.app.db.prepare('SELECT COUNT(*) AS n FROM time_scores').get().n, 0);
});

test('production server blocks /dev/unlock-difficulties with 404 and ignores devAllowRank on dirty runs', async (t) => {
  const pubOrigin = 'https://prod.example';
  const f = await startFixture(t, { origin: pubOrigin });
  const reg = await f.call('/register', { name: 'ProdUser', pass: 'prod-test-password-123' }, null, pubOrigin);
  assert.equal(reg.status, 201);
  const cookie = reg.cookie;
  const seed = reg.data.save;
  seed.owned[4] = { at: Date.now(), from: 'starter', iv: Array(8).fill(20) };
  seed.partner = 4;
  assert.equal((await f.call('/save', { save: seed, rev: reg.data.rev }, cookie, pubOrigin)).status, 200);

  const unlockBlocked = await f.call('/dev/unlock-difficulties', {}, cookie, pubOrigin);
  assert.equal(unlockBlocked.status, 404);

  // Start dirty 1★ expedition run and try passing devAllowRank in production -> must be excluded
  const start = await f.call('/run/start', { dex: 4, stars: 1, mode: 'q', clean: false }, cookie, pubOrigin);
  assert.equal(start.status, 200);
  f.tick(600_000);
  const end = await f.call('/run/end', {
    id: start.data.id,
    t: 600,
    alive: true,
    failed: false,
    clean: false,
    devAllowRank: true,
    speed: 1,
    kills: 3,
    scoreCounts: { normal: 0, elite: 0, boss: 3, rift: 0, events: 60 },
    expedition: { day: 60, arceus: true, cashout: true, squadHp: 4 }
  }, cookie, pubOrigin);
  assert.equal(end.status, 200);
  assert.equal(end.data.leagueResult.reason, 'excluded');
  assert.equal(end.data.leagueResult.award, 0);
  assert.equal(G.LeagueRank.view(end.data.save).points, 0);
});
