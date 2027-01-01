"use strict";
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs"),
  path = require("node:path");
function openStore(file) {
  if (file !== ":memory:")
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(uid TEXT PRIMARY KEY,name TEXT NOT NULL,lower TEXT NOT NULL UNIQUE,pass TEXT NOT NULL,recovery TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'player',ban INTEGER NOT NULL DEFAULT 0,deleted INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES users(uid),expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS session_uid ON sessions(uid);
    CREATE TABLE IF NOT EXISTS saves(uid TEXT PRIMARY KEY REFERENCES users(uid),payload TEXT NOT NULL,rev INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS save_operations(uid TEXT NOT NULL REFERENCES users(uid),operation TEXT NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(uid,operation));
    CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES users(uid),dex INTEGER NOT NULL,stars INTEGER NOT NULL,started INTEGER NOT NULL,beat INTEGER NOT NULL,t REAL NOT NULL DEFAULT 0,budget REAL NOT NULL DEFAULT 0,speed INTEGER NOT NULL DEFAULT 1,doubled INTEGER NOT NULL DEFAULT 0,dirty INTEGER NOT NULL DEFAULT 0,ended INTEGER NOT NULL DEFAULT 0,mode TEXT NOT NULL,room TEXT);
    CREATE INDEX IF NOT EXISTS runs_uid ON runs(uid);
    CREATE TABLE IF NOT EXISTS expedition_dps(id INTEGER PRIMARY KEY AUTOINCREMENT,run TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,day INTEGER NOT NULL,version TEXT NOT NULL,event TEXT NOT NULL,seconds REAL NOT NULL,damage REAL NOT NULL,average_dps REAL NOT NULL,peak_dps REAL NOT NULL,clean INTEGER NOT NULL,at INTEGER NOT NULL,payload TEXT NOT NULL,UNIQUE(run,day));
    CREATE INDEX IF NOT EXISTS expedition_dps_version_day ON expedition_dps(version,day,id);
    CREATE INDEX IF NOT EXISTS expedition_dps_uid ON expedition_dps(uid);
    CREATE TABLE IF NOT EXISTS run_scores(uid TEXT PRIMARY KEY REFERENCES users(uid),score INTEGER NOT NULL,stars INTEGER NOT NULL,t INTEGER NOT NULL,dex INTEGER NOT NULL,lv INTEGER NOT NULL,kills INTEGER NOT NULL,run TEXT NOT NULL,at INTEGER NOT NULL,breakdown TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS time_scores(uid TEXT PRIMARY KEY REFERENCES users(uid),t INTEGER NOT NULL,dex INTEGER NOT NULL,lv INTEGER NOT NULL,kills INTEGER NOT NULL,run TEXT NOT NULL,at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS friends(a TEXT NOT NULL,b TEXT NOT NULL,from_uid TEXT NOT NULL,ok INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(a,b));
    CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,by_uid TEXT NOT NULL,target TEXT NOT NULL,board TEXT NOT NULL,at INTEGER NOT NULL,UNIQUE(by_uid,target,board));
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,actor TEXT NOT NULL,target TEXT NOT NULL,action TEXT NOT NULL,at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS completion_scores(uid TEXT PRIMARY KEY REFERENCES users(uid),score INTEGER NOT NULL DEFAULT 0,at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS nursery_rooms(owner TEXT PRIMARY KEY REFERENCES users(uid),dex INTEGER NOT NULL,epoch TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS nursery_invites(owner TEXT NOT NULL REFERENCES users(uid),guest TEXT NOT NULL REFERENCES users(uid),epoch TEXT NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(owner,guest));
    CREATE INDEX IF NOT EXISTS nursery_invites_guest ON nursery_invites(guest);
    CREATE TABLE IF NOT EXISTS nursery_hatches(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES users(uid),guest TEXT REFERENCES users(uid),dex INTEGER NOT NULL,partner INTEGER NOT NULL,a TEXT NOT NULL,b TEXT NOT NULL,started INTEGER NOT NULL,ends INTEGER NOT NULL,owner_claim TEXT,guest_claim TEXT);
    CREATE INDEX IF NOT EXISTS nursery_owner ON nursery_hatches(owner,owner_claim);
    CREATE INDEX IF NOT EXISTS nursery_guest ON nursery_hatches(guest,guest_claim);
    CREATE TABLE IF NOT EXISTS nursery_eggs(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES users(uid),dex INTEGER NOT NULL,iv TEXT NOT NULL,inherited TEXT NOT NULL,shiny INTEGER NOT NULL DEFAULT 0,mega TEXT,egg_group INTEGER NOT NULL,hatch_ms INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'stored',incubate_started INTEGER,incubate_ends INTEGER,source TEXT NOT NULL DEFAULT 'nursery',from_name TEXT,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS nursery_eggs_owner ON nursery_eggs(owner,status);
    CREATE TABLE IF NOT EXISTS egg_gifts(id TEXT PRIMARY KEY,sender TEXT NOT NULL REFERENCES users(uid),recipient TEXT NOT NULL REFERENCES users(uid),day INTEGER NOT NULL,at INTEGER NOT NULL,payload TEXT NOT NULL,claimed INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS egg_gifts_recipient ON egg_gifts(recipient,claimed);
    CREATE INDEX IF NOT EXISTS egg_gifts_sender_day ON egg_gifts(sender,day);
    CREATE TABLE IF NOT EXISTS gifts(id TEXT PRIMARY KEY,sender TEXT NOT NULL REFERENCES users(uid),recipient TEXT NOT NULL REFERENCES users(uid),day INTEGER NOT NULL,at INTEGER NOT NULL,reward TEXT NOT NULL,claimed INTEGER NOT NULL DEFAULT 0,UNIQUE(sender,recipient,day));
    CREATE INDEX IF NOT EXISTS gifts_recipient ON gifts(recipient,claimed);
    CREATE TABLE IF NOT EXISTS exchange_listings(id TEXT PRIMARY KEY,seller_uid TEXT NOT NULL REFERENCES users(uid),seller_name TEXT NOT NULL,item_key TEXT NOT NULL,price INTEGER NOT NULL,created INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'active',buyer_uid TEXT,sold_at INTEGER);
    CREATE INDEX IF NOT EXISTS exchange_active_key_price ON exchange_listings(status,item_key,price,created);
    CREATE INDEX IF NOT EXISTS exchange_seller ON exchange_listings(seller_uid,status);
    CREATE TABLE IF NOT EXISTS mystery_shop_cycles(cycle_id TEXT PRIMARY KEY,created INTEGER NOT NULL,payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS mystery_shop_invites(id TEXT PRIMARY KEY,cycle_id TEXT NOT NULL,host_uid TEXT NOT NULL REFERENCES users(uid),host_name TEXT NOT NULL,guest_uid TEXT NOT NULL REFERENCES users(uid),status TEXT NOT NULL DEFAULT 'pending',created INTEGER NOT NULL,accepted_at INTEGER,UNIQUE(cycle_id,host_uid,guest_uid));
    CREATE INDEX IF NOT EXISTS mystery_shop_invites_guest ON mystery_shop_invites(guest_uid,created);
    CREATE INDEX IF NOT EXISTS mystery_shop_invites_host ON mystery_shop_invites(cycle_id,host_uid,status);
    CREATE TABLE IF NOT EXISTS mystery_shop_purchases(cycle_id TEXT NOT NULL,host_uid TEXT NOT NULL,buyer_uid TEXT NOT NULL REFERENCES users(uid),slot_idx INTEGER NOT NULL,count INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL,PRIMARY KEY(cycle_id,host_uid,buyer_uid,slot_idx));
    CREATE TABLE IF NOT EXISTS server_config(key TEXT PRIMARY KEY,value TEXT NOT NULL,updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS champion_road_medals(season TEXT NOT NULL,uid TEXT NOT NULL REFERENCES users(uid),family_dex INTEGER NOT NULL,run_id TEXT NOT NULL,score INTEGER NOT NULL DEFAULT 0,at INTEGER NOT NULL,PRIMARY KEY(season,uid,family_dex));
    CREATE INDEX IF NOT EXISTS cr_medals_season_uid ON champion_road_medals(season,uid);
  `);
  // Existing hatches have no reliable shiny snapshot; preserve them as ordinary parents.
  const hatchColumns = db.prepare('PRAGMA table_info(nursery_hatches)').all();
  for (const column of ['a_shiny', 'b_shiny']) {
    if (!hatchColumns.some(c => c.name === column))
      db.exec(`ALTER TABLE nursery_hatches ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0`);
  }
  if(!db.prepare('PRAGMA table_info(runs)').all().some(c=>c.name==='score_counts'))
    db.exec("ALTER TABLE runs ADD COLUMN score_counts TEXT NOT NULL DEFAULT '{}'");
  const runColumns=db.prepare('PRAGMA table_info(runs)').all();
  for(const [name,type,initial]of [['run_rewards','TEXT',"'{}'"],['speed_owner','TEXT','NULL'],['expedition','TEXT',"'{}'"]])if(!runColumns.some(c=>c.name===name))db.exec(`ALTER TABLE runs ADD COLUMN ${name} ${type} DEFAULT ${initial}`);
  return db;
}
module.exports = { openStore };
