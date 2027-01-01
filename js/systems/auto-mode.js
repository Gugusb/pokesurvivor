/* ============ auto-mode.js — 队长自动模式 ============
 * 开启后：
 * 仅控制队长移动，招式沿用原释放设置。 每 1 秒做一次移动方向决策：
 *    - 75% 概率选择当前最能规避伤害的最优方向；
 *    - 15% 概率保持上一次移动方向；
 *    - 10% 概率选择随机可通行方向。
 * 玩家仍可随时手动移动，以及手动使用 Mega、Z 招式、队长主动与主动道具。
 */
G.AutoMode = (() => {
  const DECISION_INTERVAL = 1.0;
  const P_OPTIMAL = 0.75;
  const P_KEEP = 0.15;
  const DIRS = [
    [1, 0],
    [Math.SQRT1_2, Math.SQRT1_2],
    [0, 1],
    [-Math.SQRT1_2, Math.SQRT1_2],
    [-1, 0],
    [-Math.SQRT1_2, -Math.SQRT1_2],
    [0, -1],
    [Math.SQRT1_2, -Math.SQRT1_2],
  ];
  const DANGER_LIQUIDS = new Set(['lava', 'poison', 'spark']);
  const stateMap = new WeakMap();

  function isOn() {
    return G.Settings?.get?.('autoMode') === true;
  }

  function set(on) {
    G.Settings?.set?.('autoMode', !!on);
    return isOn();
  }

  function toggle() {
    const next = set(!isOn());
    if (G.UI?.toast) {
      const lang = G.I18n?.lang || 'es';
      G.UI.toast(
        lang === 'zh'
          ? (next ? '自动模式：开启' : '自动模式：关闭')
          : lang === 'en'
            ? (next ? 'Auto mode: ON' : 'Auto mode: OFF')
            : (next ? 'Modo automático: ACTIVO' : 'Modo automático: DESACTIVADO'),
        1600
      );
    }
    return next;
  }

  function actorState(p) {
    let s = stateMap.get(p);
    if (!s) {
      s = { timer: 0, dx: 0, dy: 0, initialized: false, lastKind: 'optimal' };
      stateMap.set(p, s);
    }
    return s;
  }

  function reset(p) {
    if (p) stateMap.delete(p);
  }

  function walkableAt(p, x, y) {
    const r = p.r || 14;
    if (G.World?.isWall?.(x, y)) return false;
    if (G.World?.isFree && !G.World.isFree(x, y, r, true)) return false;
    if (G.World?.arenaContains && !G.World.arenaContains(x, y, r)) return false;
    return true;
  }

  function segmentPointDist2(px, py, ax, ay, bx, by) {
    const abx = bx - ax, aby = by - ay;
    const len2 = abx * abx + aby * aby;
    if (len2 <= 1e-6) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
    const cx = ax + abx * t, cy = ay + aby * t;
    return (px - cx) * (px - cx) + (py - cy) * (py - cy);
  }

  function evaluatePosition(p, x, y, lookAhead) {
    const r = p.r || 14;
    if (!walkableAt(p, x, y)) return -1e9;
    if (lookAhead && !walkableAt(p, p.x + (x - p.x) * 0.5, p.y + (y - p.y) * 0.5)) return -1e9;

    let score = 0;

    // 1. 避开岩浆/毒池/电网等伤害地形
    if (G.World?.isLiquid?.(x, y) && DANGER_LIQUIDS.has(G.World.liquidKind?.())) {
      score -= 1400;
    }

    // 2. 避开地面预警/激光/范围伤害 (Hazards)
    const hazards = G.Hazards?.all || [];
    for (const h of hazards) {
      if (h.hit) continue;
      if (G.Hazards.inside?.(h, x, y, r + 18)) {
        const urgency = h.delay > 0 ? Math.min(1.6, 0.7 + (h.t || 0) / h.delay) : 1;
        score -= 1800 * urgency;
      }
    }

    // 3. 避开未落地的敌人生成预警圈
    const pending = G.Expedition?.run?.pendingSpawns || [];
    for (const w of pending) {
      const e = w.enemy;
      if (!e) continue;
      const wr = (e.boss ? 65 : 30) + r + 14;
      const d = Math.hypot(x - e.x, y - e.y);
      if (d < wr) score -= ((wr - d) / wr) * 750;
    }

    // 4. 避开敌方飞行投射物轨迹
    const shots = G.Projectiles?.all?.() || [];
    for (const s of shots) {
      if (s.friendly !== false) continue;
      const vx = s.vx || 0, vy = s.vy || 0;
      const d = Math.sqrt(segmentPointDist2(x, y, s.x, s.y, s.x + vx * 0.55, s.y + vy * 0.55));
      const dangerR = (s.r || 6) + r + 32;
      if (d < dangerR) score -= (dangerR - d) * 22;
    }

    // 5. 与敌人保持安全拉扯距离
    const enemies = G.EnemyMgr?.all?.() || [];
    let nearest = Infinity;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = Math.hypot(x - e.x, y - e.y);
      if (d < nearest) nearest = d;
      if (d > 380) continue;
      const safeR = r + (e.r || 16) + (e.boss ? 90 : e.elite ? 60 : 44);
      if (d < safeR) {
        const w = e.boss ? 1050 : e.elite ? 680 : 460;
        score -= ((safeR - d) / safeR) * w + (d < r + (e.r || 16) + 8 ? 500 : 0);
      }
    }

    // 在安全前提下维持适中接战距离，不至于一味跑到战场极边缘
    if (Number.isFinite(nearest) && nearest > 185) {
      score -= Math.min(90, (nearest - 185) * 0.18);
    }

    // 6. 有限矩形场地：轻微回避贴墙与四角，避免把自己逼入墙角
    if (G.World?.arena?.shape === 'rect') {
      const ts = G.World.TS || 32;
      const hw = G.World.arena.halfW * ts, hh = G.World.arena.halfH * ts;
      const dxEdge = hw - Math.abs(x), dyEdge = hh - Math.abs(y);
      const pad = 96;
      if (dxEdge < pad) score -= (pad - dxEdge) * 2.2;
      if (dyEdge < pad) score -= (pad - dyEdge) * 2.2;
      if (dxEdge < pad && dyEdge < pad) score -= ((pad - dxEdge) + (pad - dyEdge)) * 2.5;
    }

    return score;
  }

  function pickOptimalDir(p, rng = Math.random) {
    const step = Math.max(46, (p.spd || 140) * 0.45);
    let bestScore = evaluatePosition(p, p.x, p.y, false) - 4; // 轻微惩罚完全原地不动以利于拉扯
    let bestDirs = [[0, 0]];

    for (const [dx, dy] of DIRS) {
      const nx = p.x + dx * step, ny = p.y + dy * step;
      const sc = evaluatePosition(p, nx, ny, true);
      if (sc > bestScore + 1e-6) {
        bestScore = sc;
        bestDirs = [[dx, dy]];
      } else if (Math.abs(sc - bestScore) <= 1e-6) {
        bestDirs.push([dx, dy]);
      }
    }
    return bestDirs[Math.floor(rng() * bestDirs.length)];
  }

  function pickRandomDir(p, rng = Math.random) {
    const step = Math.max(40, (p.spd || 140) * 0.4);
    const valid = DIRS.filter(([dx, dy]) => walkableAt(p, p.x + dx * step, p.y + dy * step));
    const pool = valid.length ? valid : DIRS;
    return pool[Math.floor(rng() * pool.length)];
  }

  function chooseDecision(p, prevDx = 0, prevDy = 0, rng = Math.random) {
    const roll = rng();
    if (roll < P_OPTIMAL) {
      const [dx, dy] = pickOptimalDir(p, rng);
      return { kind: 'optimal', dx, dy };
    }
    if (roll < P_OPTIMAL + P_KEEP) {
      return { kind: 'keep', dx: prevDx || 0, dy: prevDy || 0 };
    }
    const [dx, dy] = pickRandomDir(p, rng);
    return { kind: 'random', dx, dy };
  }

  function steer(p, manualAx, manualAy, dt, rng = Math.random) {
    if (!p || p.isSquadMember || p.dead || p.frozen) return [manualAx, manualAy];
    if (!isOn()) return [manualAx, manualAy];

    const st = actorState(p);
    if (manualAx !== 0 || manualAy !== 0) {
      const len = Math.hypot(manualAx, manualAy) || 1;
      st.dx = manualAx / len;
      st.dy = manualAy / len;
      st.initialized = true;
      st.timer = Math.max(0, st.timer - dt);
      return [manualAx, manualAy];
    }

    st.timer -= dt;
    if (!st.initialized || st.timer <= 0) {
      const wasInit = st.initialized;
      const d = chooseDecision(p, st.dx, st.dy, rng);
      st.dx = d.dx;
      st.dy = d.dy;
      st.lastKind = d.kind;
      st.initialized = true;
      st.timer = wasInit ? st.timer + DECISION_INTERVAL : DECISION_INTERVAL;
      if (st.timer <= 0) st.timer = DECISION_INTERVAL;
    }

    return [st.dx, st.dy];
  }

  return {
    DECISION_INTERVAL,
    P_OPTIMAL,
    P_KEEP,
    isOn,
    set,
    toggle,
    reset,
    steer,
    chooseDecision,
    evaluatePosition,
  };
})();
