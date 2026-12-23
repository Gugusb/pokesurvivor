#!/usr/bin/env node
/* CLI operator tool for Champion Road master switch & season control.
 * Usage:
 *   node tools/champion_road_admin.cjs status
 *   node tools/champion_road_admin.cjs enable
 *   node tools/champion_road_admin.cjs disable
 *   node tools/champion_road_admin.cjs season S2
 *   DB_FILE=path/to/pokesurvivor.db node tools/champion_road_admin.cjs status
 */
"use strict";
const path = require("node:path");
const { openStore } = require("../server/store.cjs");

const dbFile = process.env.DB_FILE || path.join(__dirname, "..", "server", "data", "pokesurvivor.db");
const db = openStore(dbFile);
const get = k => db.prepare("SELECT value, updated FROM server_config WHERE key=?").get(k);
const set = (k, v) => db.prepare("INSERT INTO server_config(key,value,updated) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated=excluded.updated").run(k, String(v), Date.now());

const cmd = (process.argv[2] || "status").toLowerCase();
const arg = process.argv[3];

if (cmd === "enable") {
  set("champion_road_enabled", "1");
  console.log("Champion Road master switch: ENABLED");
} else if (cmd === "disable") {
  set("champion_road_enabled", "0");
  console.log("Champion Road master switch: DISABLED");
} else if (cmd === "season") {
  if (!arg || !/^[\w-]{1,24}$/.test(arg)) {
    console.error("Invalid season id (expected 1-24 alphanumeric/_/- chars, e.g. S2)");
    process.exit(1);
  }
  set("champion_road_season", arg);
  console.log("Champion Road active season set to:", arg);
} else if (cmd !== "status") {
  console.error("Unknown command:", cmd, "(expected status | enable | disable | season <id>)");
  process.exit(1);
}

const en = get("champion_road_enabled");
const se = get("champion_road_season");
const season = se ? se.value : (process.env.CHAMPION_ROAD_SEASON || "S1");
const enabled = en ? en.value === "1" : (process.env.CHAMPION_ROAD_ENABLED === "1");
const count = db.prepare("SELECT COUNT(*) AS n, COUNT(DISTINCT uid) AS players FROM champion_road_medals WHERE season=?").get(season);
console.log(JSON.stringify({ dbFile, championRoadEnabled: enabled, championRoadSeason: season, seasonMedals: count.n, seasonPlayers: count.players }, null, 2));
