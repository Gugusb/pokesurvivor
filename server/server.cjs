"use strict";
const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} = require("node:crypto");
const { promisify } = require("node:util"),
  { WebSocketServer, WebSocket } = require("ws");
const { openStore } = require("./store.cjs"),
  { ROOT, G, fresh, sanitize, clone, record, safeObject } = require("./domain.cjs");
const {characterFor}=require('./character-profiles.cjs');
const {createRecorder}=require('./expedition-recorder.cjs');
const {createExchange}=require('./exchange.cjs');
const derive = promisify(scrypt),
  digest = (s) => createHash("sha256").update(s).digest("hex");
const VERSION = require('./package.json').version,
  PROTOCOL = 2,
  MAX_BODY = 1024 * 1024;
const fail = (status, message) => Object.assign(new Error(message), { status });
async function hashPassword(pass) {
  const salt = randomBytes(16).toString("hex");
  return (
    salt +
    ":" +
    (await derive(pass, salt, 64, { N: 16384, r: 8, p: 1 })).toString("hex")
  );
}
async function verifyPassword(pass, stored) {
  const [salt, hex] = stored.split(":");
  const h = await derive(String(pass), salt, 64, { N: 16384, r: 8, p: 1 });
  return hex.length === 128 && timingSafeEqual(h, Buffer.from(hex, "hex"));
}
function password(pass) {
  if (typeof pass !== "string" || pass.length < 8 || pass.length > 128)
    throw fail(400, "Password must contain 8–128 characters");
}
function createApp(opts = {}) {
  const db = openStore(
    opts.dbFile ||
      process.env.DB_FILE ||
      path.join(__dirname, "data/game.sqlite"),
  );
  const origin = opts.origin || process.env.PUBLIC_ORIGIN || "",
    isProduction = Boolean(origin || process.env.NODE_ENV === "production"),
    now = opts.now || Date.now,
    coopEnabled = opts.coopEnabled === true; // Internal regression fixtures only; public service stays solo.
  const connections=new Map();
  const dpsRecorder=createRecorder(db,now);
  const sockets = new Map(),
    rooms = new Map(),
    invites = new Map(),
    limits = new Map();
  const iceServers = (
    opts.stunUrls ||
    process.env.STUN_URLS ||
    "stun:stun.cloudflare.com:3478"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4)
    .filter((s) => /^stuns?:[^\s]{1,500}$/.test(s))
    .map((urls) => ({ urls }));
  const traffic = {
    signalingMessages: 0,
    signalingBytes: 0,
    battleFramesRejected: 0,
  };
  const q = (sql, ...a) => db.prepare(sql).get(...a),
    all = (sql, ...a) => db.prepare(sql).all(...a),
    exec = (sql, ...a) => db.prepare(sql).run(...a);
  function clientIp(req) {
    const ip = req.socket.remoteAddress || "unknown";
    return process.env.TRUST_PROXY === "1" &&
      ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip)
      ? String(req.headers["x-forwarded-for"] || ip)
          .split(",")
          .at(-1)
          .trim()
      : ip;
  }
  function atomic(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const v = fn();
      db.exec("COMMIT");
      return v;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function rate(key, max, ms, cost = 1) {
    let r = limits.get(key);
    if (!r || now() > r.until) {
      r = { n: 0, until: now() + ms };
      limits.set(key, r);
    }
    r.n += cost;
    if (r.n > max) throw fail(429, "Too many requests; try again later");
  }
  function cookie(req) {
    const raw = (req.headers.cookie || "")
      .split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith("ps_session="));
    return raw ? raw.slice(11) : "";
  }
  function auth(req) {
    const t = cookie(req);
    const u =
      t &&
      q(
        "SELECT u.*,s.expires FROM sessions s JOIN users u ON u.uid=s.uid WHERE s.token=?",
        digest(t),
      );
    if (!u || u.expires < now() || u.deleted)
      throw fail(401, "Sign in required");
    if (u.ban) throw fail(403, "Account suspended");
    return u;
  }
  const displayName = u => characterFor(db,u.uid)?.name || u.name;
  const publicUser = (u) => ({ uid: u.uid, name: displayName(u), role: u.role });
  const saved = (uid) => {
    const r = q("SELECT payload,rev FROM saves WHERE uid=?", uid);
    if (!r) return null;
    const s=JSON.parse(r.payload);
    if(!s.cardPack||s.cardPack.skillMigrated!==1){G.CardPacks.normalize(s);exec("UPDATE saves SET payload=?,rev=rev+1 WHERE uid=?",JSON.stringify(s),uid);r.rev++;}
    for (const entry of Object.values(s.owned || {})) if(entry) entry.iv=G.MonProgression.normalizeIV(entry.iv);
    return { save:s, rev:r.rev };
  };
  function save(uid, s) {
    exec(
      "UPDATE saves SET payload=?,rev=rev+1 WHERE uid=?",
      JSON.stringify(s),
      uid,
    );
    return saved(uid);
  }
  function score(uid, s) {
    const n = G.Difficulty.completedCount(s);
    exec(
      "INSERT INTO completion_scores(uid,score,at) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET score=excluded.score,at=CASE WHEN score<>excluded.score THEN excluded.at ELSE at END",
      uid,
      n,
      now(),
    );
  }
  function session(res, u) {
    const token = randomBytes(32).toString("base64url");
    exec(
      "INSERT INTO sessions VALUES(?,?,?)",
      digest(token),
      u.uid,
      now() + 14 * 864e5,
    );
    res.setHeader(
      "Set-Cookie",
      `ps_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=1209600${origin.startsWith("https:") ? "; Secure" : ""}`,
    );
    return token;
  }
  function json(res, status, data) {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(JSON.stringify(data));
  }
  function checkOrigin(req) {
    const expected = origin || `http://${req.headers.host}`;
    if (req.headers.origin && req.headers.origin !== expected)
      throw fail(403, "Origin rejected");
  }
  async function body(req) {
    if (
      req.headers["content-type"]?.split(";")[0] !== "application/json" ||
      req.headers["x-ps-client"] !== "1"
    )
      throw fail(415, "JSON client required");
    const chunks = [];
    let length = 0;
    for await (const b of req) {
      length += b.length;
      chunks.push(b);
      if (length > MAX_BODY) throw fail(413, "Request too large");
    }
    const text = Buffer.concat(chunks).toString("utf8");
    try {
      return JSON.parse(text || "{}");
    } catch {
      throw fail(400, "Invalid JSON");
    }
  }
  function sendSocket(ws,msg){if(ws?.readyState===WebSocket.OPEN){if(ws.bufferedAmount>2e6){ws.close(1013,'Connection too slow');return;}ws.send(JSON.stringify(msg));}}
  function emit(uid,msg){
    if(msg.k==='signal'||msg.k==='net')sendSocket(sockets.get(uid),msg);
    else for(const ws of connections.get(uid)||[])sendSocket(ws,msg);
  }
  function closeConnections(uid,code,reason){for(const ws of connections.get(uid)||[])ws.close(code,reason);}
  const roomOf = (uid) => [...rooms.values()].find((r) => r.members.has(uid));
  function roomData(r, uid) {
    return r
      ? {
          id: r.id,
          host: r.host,
          isHost: r.host === uid,
          open: r.open,
          transport: "p2p",
          protocol: PROTOCOL,
          ready: [...(r.links || new Map())]
            .filter(([, l]) => l.ready.size === 2)
            .map(([uid]) => uid),
          members: [...r.members.values()],
        }
      : null;
  }
  function notifyRoom(r) {
    for (const uid of r.members.keys())
      emit(uid, { k: "room", room: roomData(r, uid) });
  }
  function leaveRoom(uid) {
    const r = roomOf(uid);
    if (!r) return;
    if (r.host === uid) {
      rooms.delete(r.id);
      for (const m of r.members.keys())
        emit(m, { k: "room", room: null, closed: true });
    } else {
      r.members.delete(uid);
      r.links?.delete(uid);
      emit(uid, { k: "room", room: null });
      notifyRoom(r);
    }
    for (const [k, v] of invites) if (v.room === r.id) invites.delete(k);
  }
  function friendList(uid) {
    return all("SELECT * FROM friends WHERE a=? OR b=?", uid, uid)
      .map((f) => {
        const id = f.a === uid ? f.b : f.a,
          u = q("SELECT uid,name FROM users WHERE uid=? AND deleted=0", id);
        return (
          u && {
            uid: id,
            name: displayName({...u,uid:id}),
            status: f.ok ? "ok" : f.from_uid === uid ? "out" : "in",
            online: sockets.has(id),
            play: !!roomOf(id) && !roomOf(id).open,
            room: roomOf(id)?.id || "",
          }
        );
      })
      .filter(Boolean);
  }
  function notifySocial(uid) {
    emit(uid, {
      k: "social",
      ...services.summary(uid),
      friends: friendList(uid),
      invites: [...invites.values()].filter(
        (v) => v.to === uid && v.at > now() - 180e3,
      ),
    });
  }
  function notifyFriends(uid) {
    notifySocial(uid);
    for (const f of friendList(uid)) notifySocial(f.uid);
  }
  function isFriend(a, b) {
    return !!q(
      "SELECT * FROM friends WHERE a=? AND b=? AND ok=1",
      ...[a, b].sort(),
    );
  }
  function member(u) {
    const s = saved(u.uid).save,
      dex = s.partner;
    if (!G.DEX_BY[dex] || (!s.owned[dex] && !(s.invites?.[dex] > 0)))
      throw fail(400, "Choose an owned partner first");
    const abilities = Object.fromEntries(
      G.MonProgression.familyFor(dex).map((d) => {
        const id = s.abilityEquipped?.[d];
        return [
          d,
          s.abilityMedals?.[id]
            ? G.AbilityDefs.BY_ID[id]?.ability || null
            : null,
        ];
      }),
    );
    return {
      uid: u.uid,
      name: displayName(u),
      dex,
      shiny: !!s.partnerShiny && !!s.shiny[dex],
      at: now(),
      difficultyLimit: G.Difficulty.unlocked(s),
      equipment: {
        abilities,
        megas: G.MonProgression.familyFor(dex)
          .map((d) => s.megaEquipped?.[d])
          .filter((id) => id && s.megaStones?.[id]),
        mega: s.megaStones?.[s.megaEquipped?.[dex]]
          ? s.megaEquipped[dex]
          : null,
        z: G.ZAccess.allowed(s,dex) && G.ZAccess.TYPES.includes(s.zEquipped?.[dex]) ? s.zEquipped[dex] : null,
      },
    };
  }
  function checkRun(u, b) {
    const r = q("SELECT * FROM runs WHERE id=? AND uid=?", b.id, u.uid);
    if (!r || r.ended) throw fail(409, "Run has ended or expired");
    const speed=b.speed??1,owner=saved(r.speed_owner||u.uid).save;
    if(![1,1.5,2,3].includes(speed)||!G.CardPacks.speedAllowed(owner,speed))throw fail(400,'Speed not unlocked');
    const reported=Number(b.t),stale=reported<r.t,t=Math.max(r.t,reported),
      budget = r.budget + ((now() - r.beat) / 1000) * r.speed;
    // Progress is client-side. Network gaps, long pauses and speed changes are not cheating.
    if (!Number.isFinite(reported) || reported < 0 || reported > 7*86400)
      throw fail(400, "Invalid run clock");
    const previous=G.Difficulty.scoreCounts(JSON.parse(r.score_counts)),previousKills=previous.normal+previous.elite+previous.boss+previous.rift;
    let counts;
    if(b.scoreCounts!==undefined){
      if(!b.scoreCounts||Array.isArray(b.scoreCounts)||typeof b.scoreCounts!=='object')throw fail(400,'Invalid score counters');
      for(const key of G.Difficulty.SCORE_KEYS){
        if(b.scoreCounts[key]===undefined&&(key==='speedClear'||key==='loot'))continue;
        if(!Number.isSafeInteger(b.scoreCounts[key])||b.scoreCounts[key]<0||!stale&&b.scoreCounts[key]<previous[key]||b.scoreCounts[key]>2e6)throw fail(400,'Invalid score counters');
      }
      counts=G.Difficulty.scoreCounts(Object.fromEntries(G.Difficulty.SCORE_KEYS.map(k=>[k,Math.max(previous[k],b.scoreCounts[k]===undefined?previous[k]:b.scoreCounts[k])])));
    }else counts={...previous,normal:previous.normal+Math.max(0,(b.kills||0)-previousKills)};
    const previousExpedition=JSON.parse(r.expedition||'{}');
    const expedition=r.mode==='q'?{...G.ExpeditionRules.progress(b.expedition,previousExpedition),squadHp:b.expedition?.squadHp??null,leagueTier:previousExpedition.leagueTier??G.LeagueRank.view(saved(u.uid).save).tier,championRoad:!!previousExpedition.championRoad,championRoadSeason:previousExpedition.championRoadSeason||null,championRoadFamily:previousExpedition.championRoadFamily||0,championRoadWon:!!(previousExpedition.championRoad&&(previousExpedition.championRoadWon||b.expedition?.championRoadWon===true))}:null;
    if(expedition&&expedition.squadHp!==null&&(!Number.isFinite(expedition.squadHp)||expedition.squadHp<0||expedition.squadHp>10000))throw fail(400,'Invalid squad HP');
    if(expedition?.arceus&&counts.boss<3&&counts.events<60)throw fail(400,'Invalid expedition victory');
    if(r.mode==='q'&&(!b.expedition||!Number.isSafeInteger(b.expedition.day)||b.expedition.day<0||b.expedition.day>10000))throw fail(400,'Invalid expedition progress');
    const totalKills=counts.normal+counts.elite+counts.boss+counts.rift;
    const maxSpeedClear=(counts.normal+counts.elite*5+counts.boss*100+counts.rift*120)*2+5000;
    if((b.kills!==undefined&&(!Number.isSafeInteger(b.kills)||b.kills<0||!stale&&b.kills!==totalKills))||totalKills>256+t*160||counts.boss+counts.rift>20+Math.floor(t/30)||counts.events>(r.mode==='q'?2+expedition.day:2+Math.floor(t/60))||counts.speedClear>maxSpeedClear)throw fail(400,'Invalid score counters');
    exec('UPDATE runs SET score_counts=?,expedition=? WHERE id=?',JSON.stringify(counts),JSON.stringify(expedition||{}),r.id);
    const dirty = r.dirty || b.clean !== true;
    exec(
      "UPDATE runs SET t=?,budget=?,beat=?,dirty=?,speed=?,doubled=? WHERE id=?",
      t,
      budget,
      now(),
      dirty ? 1 : 0,
      speed,
      r.doubled || speed>1 ? 1 : 0,
      r.id,
    );
    return { ...r, t, dirty, counts, expedition, doubled: r.doubled || speed>1 };
  }
  function runUpdate(u, b, end = false) {
    return atomic(() => {
      const current = saved(u.uid);
      const r = checkRun(u, b),
        s = current.save;
      const beforeRecords = JSON.stringify(s.difficultyRecords),
        beforeDifficulty = JSON.stringify(s.difficulty),
        beforeProtection = JSON.stringify(s.failureProtection);
      G.FailureProtection.record(s,r.stars,r.t,{failed:b.failed===true&&b.alive===false,ended:end,clean:!r.dirty,id:r.id},now());
      const oldRecords = clone(s.difficultyRecords);
      const allowDevRank = !isProduction && b.devAllowRank === true && r.mode === "q";
      const won = record(
        s,
        r,
        r.t,
        b.alive === true || (end && (r.mode === "q" ? r.expedition?.arceus : r.mode === "s" && r.t > G.Difficulty.WIN)),
        !r.dirty || allowDevRank,
      );
      const rewards=JSON.parse(r.run_rewards||'{}');rewards.packs ||= {};rewards.seen ||= {boss:0,rift:0};
      if(!r.dirty)for(const kind of ['boss','rift'])for(let i=rewards.seen[kind];i<r.counts[kind];i++){
        const pack=G.CardPacks.rollBoss(kind==='rift',opts.lootRng||(()=>randomBytes(4).readUInt32LE()/0x100000000));
        if(pack){G.CardPacks.grantToken(s,pack);rewards.packs[pack]=(rewards.packs[pack]||0)+1;}
      }
      rewards.seen={boss:r.counts.boss,rift:r.counts.rift};
      if (end) {
        if(r.mode==='q'){
          rewards.league=G.LeagueRank.settle(s,r.expedition,{id:r.id,clean:!r.dirty||allowDevRank,alive:b.alive===true&&b.failed!==true,stars:r.stars,at:now()});
          if(r.expedition?.championRoad&&r.expedition?.championRoadWon&&b.alive===true&&b.failed!==true&&(!r.dirty||allowDevRank)){
            const crSeason=r.expedition.championRoadSeason||championRoadConfig().championRoadSeason;
            const crFamily=r.expedition.championRoadFamily||G.ChampionRoad.familyRoot(r.dex);
            const crScore=G.Difficulty.score(r.counts,r.t,r.stars).total;
            if(crFamily){
              exec("INSERT OR IGNORE INTO champion_road_medals(season,uid,family_dex,run_id,score,at) VALUES(?,?,?,?,?,?)",crSeason,u.uid,crFamily,r.id,crScore,now());
              rewards.championRoad=G.ChampionRoad.recordLocalWin(s,crFamily,r.id,crScore,crSeason,now());
            }
          }
        }
        if(!r.dirty||allowDevRank){const cycleDays=G.EconomyConfig?.cycleLengthDays||20,completedCycles=r.mode==='q'?Math.floor((r.expedition?.day||0)/cycleDays):0;rewards.hatches=services.accelerate(u.uid,completedCycles);}
        exec("UPDATE runs SET ended=1 WHERE id=?", r.id);
        if(!r.dirty&&r.mode==='s'&&r.t>=1){
          const result=G.Difficulty.score(r.counts,r.t,r.stars);
          exec('INSERT INTO run_scores VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET score=excluded.score,stars=excluded.stars,t=excluded.t,dex=excluded.dex,lv=excluded.lv,kills=excluded.kills,run=excluded.run,at=excluded.at,breakdown=excluded.breakdown WHERE excluded.score>run_scores.score OR (excluded.score=run_scores.score AND excluded.t>run_scores.t)',
            u.uid,result.total,r.stars,Math.floor(r.t),r.dex,Math.max(1,Math.min(1000,b.lv|0)),r.counts.normal+r.counts.elite+r.counts.boss+r.counts.rift,r.id,now(),JSON.stringify(result));
        }
        if (
          !r.dirty &&
          r.stars === 8 &&
          r.mode === "s" &&
          r.t >= 1
        ) {
          const t = Math.floor(r.t);
          exec(
            "INSERT INTO time_scores VALUES(?,?,?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET t=excluded.t,dex=excluded.dex,lv=excluded.lv,kills=excluded.kills,run=excluded.run,at=excluded.at WHERE excluded.t>time_scores.t",
            u.uid,
            t,
            r.dex,
            Math.max(1, Math.min(1000, b.lv | 0)),
            Math.max(0, Math.min(1e6, b.kills | 0)),
            r.id,
            now(),
          );
        }
      }
      exec('UPDATE runs SET run_rewards=? WHERE id=?',JSON.stringify(rewards),r.id);
      score(u.uid, s);
      G.Offline.stamp(s, now());
      const value = save(u.uid, s);
      if (end) return {...value,won,runId:r.id,runLoot:rewards.packs,hatchAcceleration:rewards.hatches||[],leagueResult:rewards.league};
      const progress = {offline:s.offline,packTokens:G.CardPacks.normalize(s).tokens};
      if(beforeProtection!==JSON.stringify(s.failureProtection))progress.failureProtection=s.failureProtection;
      if (beforeDifficulty !== JSON.stringify(s.difficulty))
        progress.difficulty = s.difficulty;
      if (beforeRecords !== JSON.stringify(s.difficultyRecords)) {
        progress.records = Object.fromEntries(
          Object.entries(s.difficultyRecords).filter(
            ([dex, data]) =>
              JSON.stringify(data) !== JSON.stringify(oldRecords[dex]),
          ),
        );
      }
      return {rev:value.rev,won,progress,runId:r.id,runLoot:rewards.packs,...(b.rev!==current.rev?{save:value.save}:{})};
    });
  }
  const services = require('./social-services.cjs')({q,all,exec,atomic,saved,save,isFriend,now,fail,notifySocial,rng:opts.rewardRandom});
  const exchange = createExchange({db,G,q,all,exec,atomic,saved,save,displayName,isFriend,friendList,now,fail});
  function getServerCfg(key) { const row = q("SELECT value FROM server_config WHERE key=?", key); return row ? row.value : null; }
  function setServerCfg(key, val) { exec("INSERT INTO server_config(key,value,updated) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated=excluded.updated", key, String(val), now()); }
  function championRoadConfig() {
    const en = getServerCfg("champion_road_enabled");
    const se = getServerCfg("champion_road_season");
    return {
      championRoadEnabled: en !== null ? en === "1" : (opts.championRoadEnabled === true || process.env.CHAMPION_ROAD_ENABLED === "1"),
      championRoadSeason: (se && /^[\w-]{1,24}$/.test(se)) ? se : (opts.championRoadSeason || process.env.CHAMPION_ROAD_SEASON || "S1"),
    };
  }
  // Only keep public progression fields. Re-read a save when its revision changes.
  const rankStats = new Map();
  function seasonRanking(board, viewer, season) {
    const medals = new Map(all("SELECT uid,COUNT(DISTINCT family_dex) AS n FROM champion_road_medals WHERE season=? GROUP BY uid",season).map(r=>[r.uid,r.n]));
    const rows = [];
    for (const {uid,name,rev} of all("SELECT u.uid,u.name,s.rev FROM users u JOIN saves s ON s.uid=u.uid WHERE u.ban=0 AND u.deleted=0")) {
      let stats = rankStats.get(uid);
      if (stats?.rev !== rev) {
        const s = JSON.parse(q("SELECT payload FROM saves WHERE uid=?",uid).payload);
        const {tier,stars,protocol} = G.LeagueRank.view(s);
        const {level,xp} = G.Nobility.view(s);
        stats = {rev,tier,stars,protocol,level,xp,dex:Number(s.partner)||0};
        rankStats.set(uid, stats);
      }
      const {tier,stars,protocol,level,xp,dex} = stats;
      const count = medals.get(uid)||0;
      if (board === 'ladder' ? tier===1 && !stars && !count : level===1 && !xp) continue;
      rows.push({uid,name,tier,stars,protocol,level,xp,dex,medals:count});
    }
    rows.sort((a,b)=> (board==='nobility'
      ? b.level-a.level || b.xp-a.xp
      : b.tier-a.tier || (a.tier===8 ? b.medals-a.medals || b.protocol-a.protocol : b.stars-a.stars))
      || a.uid.localeCompare(b.uid));
    const present = (row,i) => {
      const actor=characterFor(db,row.uid);
      return {...row,pos:i+1,name:actor?.name||row.name,dex:actor?.team?.[0]||row.dex,character:!!actor};
    };
    const i=rows.findIndex(r=>r.uid===viewer);
    return {season,rows:rows.slice(0,100).map(present),me:i<0?null:present(rows[i],i)};
  }
  function championRoadHallData(viewerUid = null) {
    const cfg = championRoadConfig();
    const rows = all(
      `SELECT m.uid, u.name, COUNT(DISTINCT m.family_dex) AS medals, SUM(m.score) AS total_score, MIN(m.at) AS first_at, GROUP_CONCAT(m.family_dex) AS families
       FROM champion_road_medals m JOIN users u ON u.uid = m.uid
       WHERE m.season = ? AND u.deleted = 0 AND u.ban = 0
       GROUP BY m.uid
       ORDER BY medals DESC, total_score DESC, first_at ASC
       LIMIT 100`,
      cfg.championRoadSeason
    );
    const personal = rows.map((row, idx) => {
      const sv = saved(row.uid)?.save || {};
      return {
        rank: idx + 1,
        uid: row.uid,
        name: row.name,
        medals: Number(row.medals) || 0,
        totalScore: Number(row.total_score) || 0,
        families: String(row.families || "").split(",").map(Number).filter(Boolean),
        title: String(G.Namecard?.resolveTitleLabel ? G.Namecard.resolveTitleLabel(sv.profile?.title) : (sv.profile?.title || "")).slice(0, 40),
        leagueRank: G.LeagueRank.view(sv),
      };
    });
    let me = null;
    if (viewerUid) {
      const mine = personal.find(x => x.uid === viewerUid);
      if (mine) me = mine;
      else {
        const myRows = all("SELECT family_dex, score FROM champion_road_medals WHERE season=? AND uid=?", cfg.championRoadSeason, viewerUid);
        const uRow = q("SELECT name FROM users WHERE uid=?", viewerUid);
        const sv = saved(viewerUid)?.save || {};
        me = { rank: null, uid: viewerUid, name: uRow?.name || "", medals: myRows.length, totalScore: myRows.reduce((a, x) => a + (Number(x.score) || 0), 0), families: myRows.map(x => Number(x.family_dex)).filter(Boolean), title: String(G.Namecard?.resolveTitleLabel ? G.Namecard.resolveTitleLabel(sv.profile?.title) : (sv.profile?.title || "")).slice(0, 40), leagueRank: G.LeagueRank.view(sv) };
      }
    }
    return { enabled: cfg.championRoadEnabled, season: cfg.championRoadSeason, personal, family: [], me };
  }
  async function api(req, res, url) {
    checkOrigin(req);
    const route = url.pathname.slice(4),
      method = req.method;
    if (route === "/health" && method === "GET")
      return json(res, 200, {
        ok: true,
        version: VERSION,
        protocol: PROTOCOL,
        transport: "p2p",
        relay: false,
        coopEnabled,
        localPacks:true,
        ...championRoadConfig(),
      });
    if (route === "/config" && method === "GET") return json(res, 200, { ok: true, ...championRoadConfig() });
    rate("api:" + clientIp(req), 6000, 60e3);
    const reads = [
      "/session",
      "/ranking",
      "/social",
      "/nursery",
      "/exchange",
      "/mystery-shop",
      "/profile",
      "/config",
      "/champion-road/hall",
      "/admin/users",
      "/admin/reports",
      "/admin/expedition-dps",
    ];
    if (method !== (reads.includes(route) ? "GET" : "POST"))
      throw fail(405, "Method not allowed");
    const b = method === "GET" ? {} : await body(req);
    if (["/register", "/login", "/recover"].includes(route)) {
      rate("auth:" + clientIp(req), 120, 15 * 60e3);
      const name = typeof b.name === "string" ? b.name.trim() : "",
        lower = name.toLowerCase();
      rate("account:" + lower, 20, 15 * 60e3);
      if (!/^[\p{L}\p{N}_]{3,16}$/u.test(name))
        throw fail(400, "Username must contain 3–16 letters, numbers or _");
      let u = q("SELECT * FROM users WHERE lower=?", lower);
      if (route === "/register") {
        password(b.pass);
        if (u) throw fail(409, "Username unavailable");
        const uid = randomUUID(),
          recovery = randomBytes(24).toString("base64url"),
          pass = await hashPassword(b.pass);
        atomic(() => {
          if (q("SELECT uid FROM users WHERE lower=?", lower))
            throw fail(409, "Username unavailable");
          exec(
            "INSERT INTO users(uid,name,lower,pass,recovery,created) VALUES(?,?,?,?,?,?)",
            uid,
            name,
            lower,
            pass,
            digest(recovery),
            now(),
          );
          exec(
            "INSERT INTO saves(uid,payload) VALUES(?,?)",
            uid,
            JSON.stringify(fresh(name)),
          );
        });
        u = q("SELECT * FROM users WHERE uid=?", uid);
        session(res, u);
        return json(res, 201, { user: publicUser(u), ...saved(uid), recovery });
      }
      // Same password derivation for unknown users limits username timing leaks.
      if (route === "/recover") {
        password(b.pass);
        if (
          !u ||
          u.deleted ||
          u.ban ||
          typeof b.recovery !== "string" ||
          digest(b.recovery) !== u.recovery
        )
          throw fail(400, "Invalid recovery code or account");
        const pass = await hashPassword(b.pass),
          recovery = randomBytes(24).toString("base64url");
        atomic(() => {
          const latest = q(
            "SELECT recovery,ban,deleted FROM users WHERE uid=?",
            u.uid,
          );
          if (
            latest.ban ||
            latest.deleted ||
            latest.recovery !== digest(b.recovery)
          )
            throw fail(409, "Recovery code already used");
          exec(
            "UPDATE users SET pass=?,recovery=? WHERE uid=?",
            pass,
            digest(recovery),
            u.uid,
          );
          exec("DELETE FROM sessions WHERE uid=?", u.uid);
          exec(
            "UPDATE runs SET dirty=1,ended=1 WHERE uid=? AND ended=0",
            u.uid,
          );
        });
        closeConnections(u.uid,4003,"Session changed");
        return json(res, 200, { ok: true, recovery });
      }
      if (typeof b.pass !== "string" || b.pass.length > 128)
        throw fail(400, "Invalid credentials");
      const ok = await verifyPassword(
        b.pass,
        u?.pass || "00000000000000000000000000000000:" + "0".repeat(128),
      );
      u = u && q("SELECT * FROM users WHERE uid=?", u.uid);
      if (!ok || !u || u.deleted)
        throw fail(401, "Invalid username or password");
      if (u.ban) throw fail(403, "Account suspended");
      session(res, u);
      return json(res, 200, { user: publicUser(u), ...saved(u.uid) });
    }
    const u = auth(req);
    if(route==='/run/dps'){rate('dps:'+u.uid,120,60e3);return json(res,200,dpsRecorder.save(u,b.id,b.report));}
    if(!coopEnabled && (route.startsWith('/room/') || route==='/run/start' && b.mode==='g'))
      throw fail(403,'Co-op invitations temporarily unavailable');
    rate("user:" + u.uid, 900, 60e3);
    if (route === "/session" && method === "GET")
      return json(res, 200, { user: publicUser(u), ...saved(u.uid), ...championRoadConfig() });
    if (route === "/champion-road/hall" && method === "GET") {
      const cfg = championRoadConfig();
      if (!cfg.championRoadEnabled && isProduction) throw fail(403, "Champion Road is not enabled");
      return json(res, 200, championRoadHallData(u.uid));
    }
    if (route === "/admin/champion-road") {
      if (u.role !== "admin" && isProduction) throw fail(403, "Admin only");
      if (typeof b.enabled === "boolean") setServerCfg("champion_road_enabled", b.enabled ? "1" : "0");
      if (typeof b.season === "string" && /^[\w-]{1,24}$/.test(b.season.trim())) setServerCfg("champion_road_season", b.season.trim());
      return json(res, 200, { ok: true, ...championRoadConfig() });
    }
    if (route === "/logout") {
      exec("DELETE FROM sessions WHERE token=?", digest(cookie(req)));
      for(const ws of connections.get(u.uid)||[])if(ws.session===digest(cookie(req)))ws.close(1000,'Signed out');
      res.setHeader(
        "Set-Cookie",
        "ps_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
      );
      return json(res, 200, { ok: true });
    }
    if (route === "/account/delete") {
      if (!(await verifyPassword(b.pass || "", u.pass)))
        throw fail(401, "Invalid password");
      atomic(() => {
        exec(
          "UPDATE users SET deleted=1,pass=?,recovery=? WHERE uid=?",
          "",
          "",
          u.uid,
        );
        for (const table of [
          "sessions",
          "save_operations",
          "saves",
          "time_scores",
          "run_scores",
          "completion_scores",
          "expedition_dps",
        ])
          exec(`DELETE FROM ${table} WHERE uid=?`, u.uid);
        exec("DELETE FROM friends WHERE a=? OR b=?", u.uid, u.uid);
        exec('DELETE FROM nursery_invites WHERE owner=? OR guest=?',u.uid,u.uid);
        exec('DELETE FROM nursery_rooms WHERE owner=?',u.uid);
        // Running pairings retain snapshots so the other participant can still collect.
        exec("UPDATE nursery_hatches SET owner_claim=COALESCE(owner_claim,'{}') WHERE owner=?",u.uid);
        exec("UPDATE nursery_hatches SET guest_claim=COALESCE(guest_claim,'{}') WHERE guest=?",u.uid);
        // Keep the sent ledger: deleting a recipient must not replenish today's quota.
        // Gifts already sent by a deleted account remain claimable by their recipients.
        exec('UPDATE gifts SET claimed=1 WHERE recipient=?',u.uid);
        exec("DELETE FROM mystery_shop_invites WHERE host_uid=? OR guest_uid=?", u.uid, u.uid);
        exec("DELETE FROM mystery_shop_purchases WHERE buyer_uid=?", u.uid);
        exec("DELETE FROM runs WHERE uid=?", u.uid);
        exec("DELETE FROM reports WHERE target=? OR by_uid=?", u.uid, u.uid);
      });
      leaveRoom(u.uid);
      closeConnections(u.uid,4003,"Account deleted");
      return json(res, 200, { ok: true });
    }
    if (route === "/save") {
      const value = atomic(() => {
        const old = saved(u.uid);
        const operation=typeof b.operation==='string'&&/^[\w-]{8,100}$/.test(b.operation)?b.operation:null;
        if(operation&&q('SELECT 1 FROM save_operations WHERE uid=? AND operation=?',u.uid,operation))return {...old,duplicate:true};
        if (!operation && b.rev !== old.rev)
          throw fail(
            409,
            "Save changed on another device. Reload before continuing.",
          );
        let s;
        try {
          if(operation){
            if(!b.base||Array.isArray(b.base)||typeof b.base!=='object')throw Error('Invalid save base');
            if(!b.save||Array.isArray(b.save)||typeof b.save!=='object')throw Error('Invalid save');
            safeObject(b.base);safeObject(b.save);
          }
          const options={localPacks:!!operation&&b.localPacks===true};
          s = sanitize(operation?G.SaveSync.rebase(old.save,b.base,b.save,options):b.save, old.save, u.name,options);
        } catch (e) {
          throw fail(400, e.message);
        }
        const result=save(u.uid,s);
        if(operation)exec('INSERT INTO save_operations VALUES(?,?,?)',u.uid,operation,now());
        return result;
      });
      return json(res, 200, value);
    }
    if(route==='/packs/action'){
      const result=atomic(()=>{const old=saved(u.uid);if(b.rev!==old.rev)throw fail(409,'Save changed on another device. Reload before continuing.');const s=old.save;
        try{switch(b.action){case 'draw':if(b.count===100)G.CardPacks.drawBulk(s,Math.random,b.pack||'beginner',100);else if(b.count===10)G.CardPacks.drawMany(s,Math.random,b.pack||'beginner',b.token===true);else G.CardPacks.draw(s,Math.random,b.pack||'beginner',b.token===true);break;case 'choose':G.CardPacks.choose(s,b.seq,b.index);break;case 'toggle':G.CardPacks.toggle(s,b.id);break;case 'theme':G.CardPacks.equip(s,b.id);break;default:throw Error('Invalid pack action');}}catch(e){throw fail(400,e.message);}
        if(s.tickets.t1>1e7||s.abilityGems>1e8)throw fail(400,'Wallet limit reached');return save(u.uid,s);});return json(res,200,result);
    }
    if (route === "/offline") {
      const value = atomic(() => {
        const { save: s } = saved(u.uid);
        const report = G.Offline.claim(s, now());
        return { ...save(u.uid, s), report };
      });
      return json(res, 200, value);
    }
    if (route === "/run/start") {
      const id = typeof b.id==='string'&&/^[\w-]{8,100}$/.test(b.id)?b.id:randomUUID();
      const existing=q('SELECT uid FROM runs WHERE id=?',id);
      if(existing){if(existing.uid!==u.uid)throw fail(409,'Invalid run');return json(res,200,{id});}
      const s = saved(u.uid).save;
      const rootDex = G.MonProgression.rootFor(b.dex);
      const wantChampRoad = b.mode === "q" && b.championRoad === true;
      const crCfg = championRoadConfig();
      if (wantChampRoad) {
        if (!crCfg.championRoadEnabled && isProduction) throw fail(403, "Champion Road is not enabled");
        if (G.LeagueRank.view(s).tier < 8) throw fail(403, "Requires Hall of Fame Master (R8)");
        const locked = q("SELECT 1 FROM champion_road_medals WHERE season=? AND uid=? AND family_dex=?", crCfg.championRoadSeason, u.uid, rootDex);
        if (locked || G.ChampionRoad.isFamilyLocked(s, rootDex, crCfg.championRoadSeason)) throw fail(409, "This family already earned a Champion Medal this season");
        b.stars = 8;
      }
      const hasMon = !!s.owned?.[b.dex] || Object.keys(s.owned).some(d=>G.MonProgression.rootFor(+d)===rootDex) || (s.invites?.[b.dex] > 0) || (s.invites?.[rootDex] > 0);
      if (
        !G.DEX_BY[b.dex] ||
        !hasMon ||
        !Number.isInteger(b.stars) ||
        b.stars < 1 ||
        b.stars > G.Difficulty.unlocked(s)
      )
        throw fail(400, "Run not unlocked");
      const r = roomOf(u.uid);
      if (
        b.mode === "g" &&
        (!r || r.open || !r.members.has(u.uid) || b.stars !== r.cfg?.difficulty)
      )
        throw fail(400, "No matching co-op room");
      const speedOwner=b.mode==='g'?r.host:u.uid,initialSpeed=b.speed??1;
      if(!G.CardPacks.speedAllowed(saved(speedOwner).save,initialSpeed))throw fail(400,'Speed not unlocked');
      atomic(() => {
        exec(
          "INSERT INTO runs(id,uid,dex,stars,started,beat,dirty,mode,room) VALUES(?,?,?,?,?,?,?,?,?)",
          id,
          u.uid,
          b.dex,
          b.stars,
          Number.isFinite(b.clientStarted)?Math.max(now()-7*864e5,Math.min(now(),b.clientStarted)):now(),
          now(),
          b.clean === true ? 0 : 1,
          b.mode === "g" ? "g" : b.mode === "q" ? "q" : "s",
          r?.id || null,
        );
        exec('UPDATE runs SET speed=?,speed_owner=? WHERE id=?',initialSpeed,speedOwner,id);
        if(b.mode==='q')exec('UPDATE runs SET expedition=? WHERE id=?',JSON.stringify({day:0,arceus:false,cashout:false,leagueTier:G.LeagueRank.view(s).tier,championRoad:wantChampRoad,championRoadSeason:wantChampRoad?crCfg.championRoadSeason:null,championRoadFamily:wantChampRoad?rootDex:0,championRoadWon:false}),id);
      });
      return json(res, 200, { id });
    }
    if (route === "/run/beat" || route === "/run/end") {
      const old = q(
        "SELECT ended,run_rewards FROM runs WHERE id=? AND uid=?",
        String(b.id),
        u.uid,
      );
      if (route === "/run/end" && old?.ended)
        {const rewards=JSON.parse(old.run_rewards||'{}');return json(res,200,{...saved(u.uid),alreadyEnded:true,runId:b.id,runLoot:rewards.packs||{},hatchAcceleration:rewards.hatches||[],leagueResult:rewards.league});}
      return json(res, 200, runUpdate(u, b, route === "/run/end"));
    }
    if (route === "/run/abandon") {
      if (b.id) exec("UPDATE runs SET ended=1 WHERE id=? AND uid=? AND ended=0", String(b.id), u.uid);
      else exec("UPDATE runs SET ended=1 WHERE uid=? AND ended=0", u.uid);
      return json(res, 200, { ok: true });
    }
    if (route === "/dev/set-league-rank") {
      if (isProduction) throw fail(404, "Not found");
      if (req.method !== "POST") throw fail(405, "Method not allowed");
      const mode = ["up", "star", "set"].includes(b.mode) ? b.mode : "up";
      const out = atomic(() => {
        const current = saved(u.uid), s = current.save;
        G.LeagueRank.normalize(s);
        const cur = G.LeagueRank.view(s), ts = now(), uid = randomBytes(4).toString("hex");
        if (mode === "set") {
          const t = Math.max(1, Math.min(8, Math.floor(Number(b.tier) || 1)));
          s.leagueRank.results = {};
          for (let i = 1; i < t; i++) {
            s.leagueRank.results["dev-rank-set-" + i + "-" + ts] = { kind: "stars", award: 3, hp: 4, at: ts + i };
          }
        } else if (mode === "star") {
          if (cur.points < 21) s.leagueRank.results["dev-rank-star-" + ts + "-" + uid] = { kind: "stars", award: 1, hp: 4, at: ts };
          else if (cur.protocol < 20) s.leagueRank.results["dev-rank-prot-" + ts + "-" + uid] = { kind: "protocol", award: 1, hp: 4, at: ts };
        } else {
          if (cur.tier < 8) {
            const need = Math.max(1, Math.min(3, cur.tier * 3 - cur.points));
            s.leagueRank.results["dev-rank-up-" + ts + "-" + uid] = { kind: "stars", award: need, hp: 4, at: ts };
          } else if (cur.protocol < 20) {
            s.leagueRank.results["dev-rank-prot-" + ts + "-" + uid] = { kind: "protocol", award: 1, hp: 4, at: ts };
          }
        }
        G.LeagueRank.syncRewards(s);
        return save(u.uid, s);
      });
      return json(res, 200, out);
    }
    if (route === "/dev/set-master-rank") {
      if (isProduction) throw fail(404, "Not found");
      const out = atomic(() => {
        const current = saved(u.uid), s = current.save;
        G.LeagueRank.normalize(s);
        for (let i = 1; i <= 7; i++) {
          const rid = "dev-master-rank-" + i;
          s.leagueRank.results[rid] = { kind: "stars", award: 3, hp: 4, at: now() + i };
        }
        G.LeagueRank.syncRewards(s);
        return save(u.uid, s);
      });
      return json(res, 200, out);
    }
    if (route === "/dev/unlock-difficulties") {
      if (isProduction) throw fail(404, "Not found");
      if (req.method !== "POST") throw fail(405, "Method not allowed");
      const out = atomic(() => {
        const current = saved(u.uid), s = current.save;
        s.difficulty = s.difficulty && typeof s.difficulty === "object" ? s.difficulty : { selected: 1, cleared: {}, cashouts: {} };
        s.difficulty.cleared = s.difficulty.cleared && typeof s.difficulty.cleared === "object" ? s.difficulty.cleared : {};
        for (let n = 1; n <= 8; n++) s.difficulty.cleared[n] = true;
        G.Difficulty.normalize(s);
        return save(u.uid, s);
      });
      return json(res, 200, out);
    }
    if (route === "/presence") {
      const value = atomic(() => {
        const current = saved(u.uid);
        const s = current.save;
        G.Offline.stamp(s, now());
        const result=save(u.uid,s);return {rev:result.rev,progress:{offline:s.offline},...(b.rev!==current.rev?{save:result.save}:{})};
      });
      return json(res, 200, value);
    }
    if (route === "/run/bonus") {
      const value = atomic(() => {
        const r = checkRun(u, b),
          s = saved(u.uid).save;
        if (r.dirty || (r.mode==='q' ? !r.expedition?.arceus||!r.expedition?.cashout : r.t <= G.Difficulty.WIN) || b.alive !== true)
          throw fail(400, "No eligible victory");
        record(s, r, r.t, true, true);
        if (
          !Number.isSafeInteger(b.coins) ||
          b.coins < 1 ||
          b.coins > Math.min(5e6, 1000 + Math.floor(r.t) * 500)
        )
          throw fail(400, "Invalid payout");
        const extra = G.Difficulty.claimBonus(
          s,
          { eligible: true, victory: true, stars: r.stars },
          b.coins,
        );
        score(u.uid, s);
        return { ...save(u.uid, s), extra };
      });
      return json(res, 200, value);
    }
    if (route === "/ranking" && method === "GET") {
      const kind=url.searchParams.get("board"), season=championRoadConfig().championRoadSeason;
      if(kind==="ladder" || kind==="nobility") return json(res,200,seasonRanking(kind,u.uid,season));
      const board =
        url.searchParams.get("board") === "completion"
          ? "completion"
          : "survival";
      const rows =
        board === "completion"
          ? all(
              "SELECT c.uid,u.name,c.score,c.at FROM completion_scores c JOIN users u ON u.uid=c.uid WHERE u.ban=0 AND u.deleted=0 AND c.score>0 ORDER BY c.score DESC,c.at ASC,c.uid ASC",
            )
          : all(
              "SELECT t.uid,t.score,t.stars,t.t,t.dex,t.lv,t.kills,t.run,t.at,u.name FROM run_scores t JOIN users u ON u.uid=t.uid WHERE u.ban=0 AND u.deleted=0 ORDER BY t.score DESC,t.at ASC,t.uid ASC",
            );
      const i = rows.findIndex((v) => v.uid === u.uid);
      return json(res, 200, {
        season,
        rows: rows.slice(0, 100).map((v, i) => ({ ...v, character:!!characterFor(db,v.uid), name:displayName(v), pos: i + 1 })),
        me: i < 0 ? null : { ...rows[i], character:!!characterFor(db,rows[i].uid), name:displayName(rows[i]), pos: i + 1 },
      });
    }
    if (route === "/social" && method === "GET") {
      return json(res, 200, {
        ...services.summary(u.uid),
        friends: friendList(u.uid),
        invites: [...invites.values()].filter(
          (v) => v.to === u.uid && v.at > now() - 180e3,
        ),
        room: roomData(roomOf(u.uid), u.uid),
      });
    }
    if(route==='/nursery' || route.startsWith('/nursery/') || route.startsWith('/gifts/'))
      return json(res,200,services.route(route,u.uid,b,url));
    if(route==='/exchange' || route.startsWith('/exchange/') || route==='/mystery-shop' || route.startsWith('/mystery-shop/'))
      return json(res,200,exchange.route(route,u,b,url));
    if (route === "/friends/request") {
      const other = q(
        "SELECT uid FROM users WHERE lower=? AND deleted=0 AND ban=0",
        String(b.name || "").toLowerCase(),
      );
      if (!other || other.uid === u.uid) throw fail(400, "Player not found");
      const [a, c] = [u.uid, other.uid].sort();
      if (q("SELECT * FROM friends WHERE a=? AND b=?", a, c))
        throw fail(409, "Request already exists");
      exec("INSERT INTO friends(a,b,from_uid) VALUES(?,?,?)", a, c, u.uid);
      notifyFriends(u.uid);
      return json(res, 200, { ok: true });
    }
    if (route === "/friends/accept" || route === "/friends/remove") {
      const [a, c] = [u.uid, String(b.uid)].sort();
      const f = q("SELECT * FROM friends WHERE a=? AND b=?", a, c);
      if (!f) throw fail(404, "Request not found");
      if (route.endsWith("accept")) {
        if (f.from_uid === u.uid) throw fail(403, "Only recipient may accept");
        exec("UPDATE friends SET ok=1 WHERE a=? AND b=?", a, c);
      } else exec("DELETE FROM friends WHERE a=? AND b=?", a, c);
      notifyFriends(u.uid);
      notifySocial(b.uid);
      return json(res, 200, { ok: true });
    }
    if (route === "/room/create") {
      let r = roomOf(u.uid);
      if (!r) {
        r = {
          id: randomBytes(12).toString("base64url"),
          host: u.uid,
          open: true,
          members: new Map([[u.uid, member(u)]]),
          links: new Map(),
        };
        rooms.set(r.id, r);
      }
      notifyRoom(r);
      return json(res, 200, { room: roomData(r, u.uid) });
    }
    if (route === "/room/join") {
      const r = rooms.get(b.id),
        invite = invites.get(u.uid + ":" + r?.host);
      if (!r || !r.open) throw fail(409, "Room unavailable");
      if (
        !invite ||
        invite.room !== r.id ||
        now() - invite.at > 180e3 ||
        !isFriend(u.uid, r.host)
      )
        throw fail(403, "Friend invitation required");
      if (r.members.size >= 4) throw fail(409, "Room full");
      const m = member(u);
      leaveRoom(u.uid);
      r.members.set(u.uid, m);
      invites.delete(u.uid + ":" + r.host);
      notifyRoom(r);
      notifySocial(u.uid);
      return json(res, 200, { room: roomData(r, u.uid) });
    }
    if (route === "/room/leave") {
      leaveRoom(u.uid);
      notifyFriends(u.uid);
      return json(res, 200, { ok: true });
    }
    if (route === "/room/open") {
      const r = roomOf(u.uid);
      if (!r || r.host !== u.uid) throw fail(403, "Host required");
      r.open = true;
      delete r.cfg;
      notifyRoom(r);
      return json(res, 200, { ok: true });
    }
    if (route === "/room/member") {
      const r = roomOf(u.uid);
      if (r && r.open) {
        r.members.set(u.uid, member(u));
        notifyRoom(r);
      }
      return json(res, 200, { ok: true });
    }
    if (route === "/room/invite") {
      const r = roomOf(u.uid);
      if (
        !r ||
        r.host !== u.uid ||
        !r.open ||
        r.members.size >= 4 ||
        !isFriend(u.uid, b.uid)
      )
        throw fail(403, "Cannot invite");
      invites.set(b.uid + ":" + u.uid, {
        to: b.uid,
        from: u.uid,
        name: u.name,
        room: r.id,
        at: now(),
      });
      notifySocial(b.uid);
      return json(res, 200, { ok: true });
    }
    if (route === "/room/decline") {
      invites.delete(u.uid + ":" + b.uid);
      notifySocial(u.uid);
      return json(res, 200, { ok: true });
    }
    if (route === "/room/start") {
      const r = roomOf(u.uid);
      if (!r || r.host !== u.uid || !r.open || r.members.size < 2)
        throw fail(403, "Cannot start room");
      if ([...r.members.keys()].some((uid) => !sockets.has(uid)))
        throw fail(409, "Player disconnected");
      if (
        [...r.members.keys()].some(
          (uid) => uid !== r.host && r.links?.get(uid)?.ready.size !== 2,
        )
      )
        throw fail(409, "P2P connection not ready");
      const difficulty = Math.min(
        G.Difficulty.unlocked(saved(u.uid).save),
        G.Difficulty.level(b.difficulty),
        ...[...r.members.values()].map((m) => m.difficultyLimit),
      );
      r.open = false;
      r.cfg = {
        k: "start",
        seed: Math.floor(Math.random() * 1e6),
        host: u.uid,
        members: [...r.members.values()],
        difficulty,
        protocol: PROTOCOL,
        transport: "p2p",
      };
      notifyRoom(r);
      for (const uid of r.members.keys())
        emit(uid, { k: "net", from: r.host, msg: r.cfg });
      return json(res, 200, { cfg: r.cfg });
    }
    if (route === "/profile" && method === "GET") {
      const id = url.searchParams.get("uid"),
        p = q(
          "SELECT uid,name FROM users WHERE uid=? AND deleted=0 AND ban=0",
          id,
        );
      if (!p) throw fail(404, "Player not found");
      const s = saved(id).save;
      const character=characterFor(db,id),record=q('SELECT t FROM time_scores WHERE uid=?',id),bestScore=q('SELECT score,stars,t FROM run_scores WHERE uid=?',id);
      const curatedTime=character?Math.max(0,...Object.values(s.difficultyRecords||{}).map(rows=>rows[8]?.best||0)):0;
      const completed=Object.keys(s.difficultyRecords||{}).map(Number).filter(dex=>G.DEX_BY[dex]&&G.Difficulty.frame(s,dex)==='ruby');
      const lrView = G.LeagueRank.view(s);
      const nc = G.Namecard?.publicData
        ? G.Namecard.publicData(s, {
            name: displayName(p),
            ...(character ? { title: character.title?.zh || '', partnerDex: character.team?.[0] || s.partner || 321 } : {})
          })
        : null;
      return json(res, 200, {
        name: displayName(p),
        created: s.created || 0,
        character,
        partner:s.partner||null,
        completedDex:completed.slice(0,12),
        favs: character ? character.team.filter(dex=>G.DEX_BY[dex]).map(dex=>({dex,shiny:false})) : (s.profile?.favs || []).filter(f=>G.DEX_BY[f?.dex]).slice(0, 3),
        cardTheme: G.CardPacks.normalize(s).theme,
        title: String(G.Namecard?.resolveTitleLabel ? G.Namecard.resolveTitleLabel(s.profile?.title) : (s.profile?.title || "")).slice(0, 40),
        leagueRank: lrView,
        namecard: nc,
        best: {
          solo: s.stats.bestTime || 0,
          group: s.stats.bestGroupTime || 0,
          level: s.stats.bestLevel || 1,
          kills: s.stats.totalKills || 0,
          legends: Object.keys(s.legends || {}).length,
          medals: G.Difficulty.completedCount(s),
          eightStar:record?.t||curatedTime,
          score:bestScore?.score||(character?s.stats.bestScore||0:0),scoreStars:bestScore?.stars||(character&&s.stats.bestScore?8:0),
          runs:s.stats.runs||0,
          bosses:s.stats.bossesTotal||0,
        },
        medals: [],
      });
    }
    if (route === "/report") {
      if (
        !["completion", "survival", "ladder", "nobility"].includes(b.board) ||
        !q("SELECT uid FROM users WHERE uid=?", b.uid)
      )
        throw fail(400, "Invalid report");
      exec(
        "INSERT OR IGNORE INTO reports VALUES(?,?,?,?,?)",
        randomUUID(),
        u.uid,
        b.uid,
        b.board,
        now(),
      );
      return json(res, 200, { ok: true });
    }
    if (route.startsWith("/admin/")) {
      if (u.role !== "admin") throw fail(403, "Administrator required");
      if(route==='/admin/expedition-dps')return json(res,200,dpsRecorder.list(url.searchParams));
      if (route === "/admin/users" && method === "GET") {
        const search = String(url.searchParams.get("q") || "").slice(0, 32);
        return json(res, 200, {
          users: all(
            "SELECT uid,name,role,ban,deleted,created FROM users WHERE lower LIKE ? ORDER BY created DESC LIMIT 100",
            "%" + search.toLowerCase() + "%",
          ),
        });
      }
      if (route === "/admin/reports" && method === "GET")
        return json(res, 200, {
          reports: all(
            "SELECT r.*,u.name FROM reports r JOIN users u ON u.uid=r.target ORDER BY at DESC LIMIT 200",
          ),
        });
      if (route === "/admin/ban") {
        if (b.uid === u.uid) throw fail(400, "Cannot suspend yourself");
        atomic(() => {
          exec("UPDATE users SET ban=? WHERE uid=?", b.ban ? 1 : 0, b.uid);
          exec("DELETE FROM sessions WHERE uid=?", b.uid);
          exec("UPDATE runs SET dirty=1,ended=1 WHERE uid=?", b.uid);
          exec(
            "INSERT INTO audit(actor,target,action,at) VALUES(?,?,?,?)",
            u.uid,
            b.uid,
            b.ban ? "ban" : "unban",
            now(),
          );
        });
        leaveRoom(b.uid);
        closeConnections(b.uid,4003,"Account suspended");
        return json(res, 200, { ok: true });
      }
      if (route === "/admin/remove-score") {
        if (b.board === "survival")
          exec("DELETE FROM run_scores WHERE uid=?", b.uid);
        else
          throw fail(
            400,
            "Completion medals require manual audit; suspend the account",
          );
        exec(
          "INSERT INTO audit(actor,target,action,at) VALUES(?,?,?,?)",
          u.uid,
          b.uid,
          "remove-survival",
          now(),
        );
        return json(res, 200, { ok: true });
      }
      if (route === "/admin/dismiss") {
        exec("DELETE FROM reports WHERE id=?", b.id);
        return json(res, 200, { ok: true });
      }
    }
    throw fail(404, "Endpoint not found");
  }
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json",
    ".png": "image/png",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".jpg": "image/jpeg",
    ".txt": "text/plain; charset=utf-8",
    ".ico": "image/x-icon",
    ".webmanifest": "application/manifest+json",
  };
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname.startsWith("/api/")) return await api(req, res, url);
      if (!["GET", "HEAD"].includes(req.method))
        throw fail(405, "Method not allowed");
      let name = decodeURIComponent(url.pathname);
      if (name.endsWith("/")) name += "index.html";
      const file = path.resolve(ROOT, "." + name),
        rel = path.relative(ROOT, file);
      // Match the resolved path so encoded and redundant separators cannot bypass it.
      if ((origin || process.env.NODE_ENV === 'production') &&
          ['dev.html', 'js/ui/developer.js'].includes(rel.replace(/\\/g, '/').toLowerCase()))
        throw fail(404, "Not found");
      if (
        rel.startsWith("..") ||
        path.isAbsolute(rel) ||
        !types[path.extname(file)] ||
        rel
          .split(/[\\/]/)
          .some(
            (p) =>
              p.startsWith(".") ||
              [
                "server",
                "functions",
                "tools",
                "cloudflare",
                "node_modules",
              ].includes(p),
          )
      )
        throw fail(404, "Not found");
      const stat = await fs.promises.stat(file);
      if (!stat.isFile()) throw fail(404, "Not found");
      res.writeHead(200, {
        "Content-Type": types[path.extname(file)],
        "Content-Length": stat.size,
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "same-origin",
        "Cache-Control": /\.(html|js|css)$/.test(name)
          ? "no-cache"
          : "public, max-age=3600",
      });
      if (req.method === "HEAD") return res.end();
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      json(
        res,
        e.status || (["ENOENT", "ENOTDIR"].includes(e.code) ? 404 : 500),
        { error: e.status ? e.message : "Request failed" },
      );
    }
  });
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 24576,
    perMessageDeflate: false,
  });
  server.on("upgrade", (req, socket, head) => {
    try {
      if (req.url !== "/ws") throw fail(404, "Not found");
      checkOrigin(req);
      const u = auth(req);
      wss.handleUpgrade(req, socket, head, (ws) =>
        wss.emit("connection", ws, req, u),
      );
    } catch {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
    }
  });
  wss.on("connection", (ws, req, u) => {
    const group=connections.get(u.uid)||new Set();group.add(ws);connections.set(u.uid,group);
    if(!sockets.has(u.uid))sockets.set(u.uid,ws);
    ws.alive = true;
    ws.session=digest(cookie(req));
    sendSocket(ws, {
      k: "hello",
      signaling:sockets.get(u.uid)===ws,
      protocol: PROTOCOL,
      transport: "p2p",
      iceServers,
    });
    notifyFriends(u.uid);
    const r = roomOf(u.uid);
    if (r) notifyRoom(r);
    ws.on("pong", () => {
      ws.alive = true;
    });
    ws.on("message", (raw) => {
      try {
        if (sockets.get(u.uid) !== ws) return;
        rate("ws:" + u.uid, 240, 60000);
        const current = q("SELECT ban,deleted FROM users WHERE uid=?", u.uid);
        if (!current || current.ban || current.deleted)
          throw fail(403, "Account unavailable");
        const m = JSON.parse(raw);
        const r = roomOf(u.uid);
        if (m.k === "net") {
          traffic.battleFramesRejected++;
          throw fail(400, "Battle relay disabled");
        }
        if (!r || m.k !== "signal" || m.room !== r.id)
          throw fail(400, "Invalid signaling room");
        const target = String(m.to);
        if (!r.members.has(target) || target === u.uid)
          throw fail(403, "Invalid recipient");
        if (u.uid !== r.host && target !== r.host)
          throw fail(403, "Guests may only send to host");
        const guest = u.uid === r.host ? target : u.uid;
        r.links ||= new Map();
        let link = r.links.get(guest);
        if (
          typeof m.attempt !== "string" ||
          !/^[a-zA-Z0-9_-]{8,64}$/.test(m.attempt)
        )
          throw fail(400, "Invalid attempt");
        rate("signal-budget:" + u.uid, 98304, 60000, raw.length);
        let sig;
        if (m.description) {
          const d = m.description;
          if (
            typeof d.sdp !== "string" ||
            Buffer.byteLength(d.sdp) > 16384 ||
            !d.sdp.startsWith("v=0") ||
            !d.sdp.includes("m=application") ||
            !["offer", "answer"].includes(d.type) ||
            (d.type === "offer") !== (u.uid === r.host)
          )
            throw fail(400, "Invalid SDP");
          if (d.type === "offer") {
            // Only a new host negotiation can change the active generation.
            link = { attempt: m.attempt, ready: new Set() };
            r.links.set(guest, link);
          } else if (!link || link.attempt !== m.attempt) return;
          sig = { description: { type: d.type, sdp: d.sdp } };
        } else {
          if (!link || link.attempt !== m.attempt) return;
          if (m.ready === true) {
            if (!link.ready.has(u.uid)) {
              link.ready.add(u.uid);
              notifyRoom(r);
            }
            return;
          }
          if (m.retry === true && u.uid !== r.host) {
            rate("retry:" + u.uid, 6, 30000);
            link.ready.clear();
            sig = { retry: true };
          } else if (m.candidate && typeof m.candidate === "object") {
            const c = m.candidate;
            if (
              typeof c.candidate !== "string" ||
              c.candidate.length > 2048 ||
              !c.candidate.startsWith("candidate:") ||
              (c.sdpMid != null &&
                (typeof c.sdpMid !== "string" || c.sdpMid.length > 32)) ||
              (c.sdpMLineIndex != null &&
                (!Number.isInteger(c.sdpMLineIndex) ||
                  c.sdpMLineIndex < 0 ||
                  c.sdpMLineIndex > 8)) ||
              (c.usernameFragment != null &&
                (typeof c.usernameFragment !== "string" ||
                  c.usernameFragment.length > 256))
            )
              throw fail(400, "Invalid candidate");
            sig = {
              candidate: {
                candidate: c.candidate,
                sdpMid: c.sdpMid ?? null,
                sdpMLineIndex: c.sdpMLineIndex ?? null,
                ...(c.usernameFragment
                  ? { usernameFragment: c.usernameFragment }
                  : {}),
              },
            };
          } else throw fail(400, "Invalid signaling payload");
        }
        const out = {
          k: "signal",
          room: r.id,
          from: u.uid,
          attempt: m.attempt,
          ...sig,
        };
        traffic.signalingMessages++;
        traffic.signalingBytes += Buffer.byteLength(JSON.stringify(out));
        emit(target, out);
      } catch {
        ws.close(1008, "Invalid message");
      }
    });
    ws.on("close", () => {
      const group=connections.get(u.uid);group?.delete(ws);if(!group?.size)connections.delete(u.uid);
      if(sockets.get(u.uid)!==ws)return;
      const next=[...(group||[])].find(x=>x.readyState===WebSocket.OPEN);
      if(next){sockets.set(u.uid,next);sendSocket(next,{k:'hello',protocol:PROTOCOL,transport:'p2p',iceServers,signaling:true});return;}
      sockets.delete(u.uid);
      const currentRoom = roomOf(u.uid);
      if (currentRoom) {
        for (const [guest, link] of currentRoom.links || [])
          if (u.uid === currentRoom.host || u.uid === guest)
            link.ready.delete(u.uid);
        notifyRoom(currentRoom);
      }
      notifyFriends(u.uid);
      const grace = setTimeout(() => {
        if (!sockets.has(u.uid)&&roomOf(u.uid)?.id===currentRoom?.id) leaveRoom(u.uid);
      }, currentRoom&&!currentRoom.open?3600000:120000);
      grace.unref();
    });
    ws.on("error", () => {});
  });
  const housekeeping = setInterval(() => {
    for (const [k, v] of limits) if (v.until < now()) limits.delete(k);
    for (const [k, v] of invites) if (v.at < now() - 180e3) invites.delete(k);
    exec("DELETE FROM sessions WHERE expires<?", now());
    exec("DELETE FROM runs WHERE ended=1 AND beat<?", now() - 180 * 864e5);
    for (const group of connections.values()) for(const ws of group) {
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      ws.alive = false;
      ws.ping();
    }
  }, 30000);
  housekeeping.unref();
  return {
    server,
    db,
    rooms,
    traffic,
    sockets,
    async close() {
      clearInterval(housekeeping);
      for(const group of connections.values())for(const ws of group)ws.terminate();
      await new Promise((resolve) => wss.close(resolve));
      await new Promise((resolve) => server.close(resolve));
      db.close();
    },
  };
}
if (require.main === module) {
  const app = createApp(),
    port = Number(process.env.PORT || 8000),
    host = process.env.HOST || "127.0.0.1";
  app.server.listen(port, host, () =>
    console.log(`PokéSurvivor ${VERSION}: http://${host}:${port}`),
  );
  for (const sig of ["SIGINT", "SIGTERM"])
    process.on(sig, () => app.close().then(() => process.exit(0)));
}
module.exports = { createApp, hashPassword, verifyPassword, VERSION };
