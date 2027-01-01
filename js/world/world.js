/* ============ world.js — arena abierta infinita con obstáculos ============
 *
 * Terreno por tile, determinista (ruido de valor con semilla):
 *   floor   suelo (con manchas de tierra)
 *   wall    formaciones rocosas: bloquean a quien camina y a los proyectiles
 *   liquid  agua (ralentiza) o lava en el volcán (quema)
 *
 * Objetos del escenario (props), dibujados ordenados por Y con las entidades:
 *   tree    bloquea proyectiles, indestructible (cobertura)
 *   rock    bloquea, se rompe; puede soltar experiencia, monedas o bayas
 *   chest   bloquea, se rompe; suelta un buen botín
 *   grass   hierba alta, no bloquea; se corta con cualquier ataque
 *   altar   altar de poder: al tocarlo da un poder temporal (una vez)
 *   spring  manantial: cura mientras estás encima; se agota y se recarga
 *   bigchest cofre con candado: se abre quedándote al lado unos segundos
 *   trap    trampa (veneno, pegajosa, explosiva): salta al pisarla, también
 *           con los enemigos
 *   (la lógica de los interactivos está en systems/interact.js)
 *
 * Grieta: setArena() convierte una zona lejana del mapa en una arena redonda
 * cerrada por paredes, donde se lucha contra un legendario (systems/rift.js).
 *
 * Los Pokémon voladores, los fantasma y los jefes ignoran el terreno.
 *
 * Coordenadas: (x, y) de una entidad = sus PIES, en el plano del suelo.
 * Los chunks se separan en DATOS (baratos, siempre) e IMAGEN (horneada a
 * resolución de arte y sólo para los visibles).
 */
G.World = (() => {
  const T = G.Tiles.T;                     // px de arte por tile
  const N = 16;                            // tiles por chunk
  const TS = T * G.Sprites.PX;             // tamaño de tile en mundo (32)
  const CW = N * TS;                       // tamaño de chunk en mundo (512)
  const FLOOR = 0, WALL = 1, LIQUID = 2;
  const KIND = ['floor', 'wall', 'liquid'];

  let seed = 1, biome = 0;
  let arena = null;                        // { tx, ty, r } en tiles
  const data = new Map();                  // "cx,cy" -> datos del chunk
  let images = new Map();                  // "cx,cy" -> canvas horneado
  // Cambio de bioma: durante FADE segundos se funde la paleta vieja con la nueva.
  const FADE = 2.6;
  let fade = null;                         // { from, images, t }
  const MAX_IMAGES = 48, MAX_DATA = 400;
  const broken = new Set();                // props destruidos: "tx,ty"
  let nextPropId = 1;

  // ---------------- ruido ----------------

  const H = (x, y, s) => G.U.hash(x, y, s);

  function mulberry32(a) {
    let t = a >>> 0;
    return () => {
      t = (t + 0x6D2B79F5) >>> 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashStr(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function rectInsideTile(a, tx, ty) {
    return tx >= -a.halfW && tx < a.halfW && ty >= -a.halfH && ty < a.halfH;
  }

  function buildRectArenaLayout(a) {
    const W = a.halfW * 2, Hh = a.halfH * 2;
    const terr = new Uint8Array(W * Hh); // all FLOOR (0)
    const propPlan = new Map();
    const th = a.th || G.Tiles.ARENA_THEMES.normal;
    const rng = mulberry32(((a.seed | 0) ^ hashStr(String(a.type || 'normal'))) >>> 0);
    const idxOf = (tx, ty) => (ty + a.halfH) * W + (tx + a.halfW);
    const keyOf = (tx, ty) => tx + ',' + ty;
    const isSolidPropType = t => t === 'rock' || t === 'chest' || t === 'altar' || t === 'bigchest';

    // 1. Sparse internal WALL pillars (small 2x2 or 2x1 cover blocks, wide corridors guaranteed)
    const pillars = [];
    const targetPillars = th.pillars > 0
      ? Math.min(6, Math.max(3, Math.round(3 + th.pillars * 28)))
      : 3;
    const wallTiles = [];
    const wallClear = (tx, ty, pw, ph, minGap) => {
      if (tx < -a.halfW + 5 || tx + pw - 1 > a.halfW - 6 || ty < -a.halfH + 5 || ty + ph - 1 > a.halfH - 6) return false;
      for (let dy = 0; dy < ph; dy++) for (let dx = 0; dx < pw; dx++) {
        const cx = tx + dx, cy = ty + dy;
        if (Math.hypot(cx + 0.5, cy + 0.5) < 6.5) return false;
        for (const [wx, wy] of wallTiles) {
          if (Math.max(Math.abs(cx - wx), Math.abs(cy - wy)) < minGap) return false;
        }
      }
      return true;
    };
    for (let attempt = 0; attempt < 220 && pillars.length < targetPillars; attempt++) {
      const pw = rng() < 0.72 ? 2 : 1;
      const ph = pw === 1 ? 2 : (rng() < 0.75 ? 2 : 1);
      const tx = -a.halfW + 5 + Math.floor(rng() * (W - 10 - pw));
      const ty = -a.halfH + 5 + Math.floor(rng() * (Hh - 10 - ph));
      if (!wallClear(tx, ty, pw, ph, 6)) continue;
      const tiles = [];
      for (let dy = 0; dy < ph; dy++) for (let dx = 0; dx < pw; dx++) {
        const cx = tx + dx, cy = ty + dy;
        terr[idxOf(cx, cy)] = WALL;
        wallTiles.push([cx, cy]);
        tiles.push([cx, cy]);
      }
      pillars.push({ tx, ty, pw, ph, tiles });
    }

    // 2. Small liquid pools (only for themes with pools > 0; capped at <= 6.5% area)
    if (th.pools > 0) {
      const maxLiquid = Math.floor(W * Hh * 0.065);
      let liquidCount = 0;
      const poolTarget = th.pools >= 0.25 ? 4 : 3;
      const poolCenters = [];
      for (let attempt = 0; attempt < 120 && poolCenters.length < poolTarget && liquidCount < maxLiquid; attempt++) {
        const cx = -a.halfW + 4 + Math.floor(rng() * (W - 8));
        const cy = -a.halfH + 4 + Math.floor(rng() * (Hh - 8));
        if (Math.hypot(cx + 0.5, cy + 0.5) < 6.5) continue;
        if (poolCenters.some(([px, py]) => Math.hypot(cx - px, cy - py) < 10)) continue;
        const rx = 2.0 + rng() * 1.1, ry = 1.8 + rng() * 1.0;
        let placedAny = false;
        for (let ty = Math.floor(cy - ry - 1); ty <= Math.ceil(cy + ry + 1); ty++) {
          for (let tx = Math.floor(cx - rx - 1); tx <= Math.ceil(cx + rx + 1); tx++) {
            if (liquidCount >= maxLiquid) break;
            if (tx < -a.halfW + 3 || tx > a.halfW - 4 || ty < -a.halfH + 3 || ty > a.halfH - 4) continue;
            if (Math.hypot(tx + 0.5, ty + 0.5) < 5.5) continue;
            const nd = ((tx - cx) / rx) ** 2 + ((ty - cy) / ry) ** 2;
            if (nd > 1.0) continue;
            const id = idxOf(tx, ty);
            if (terr[id] !== FLOOR) continue;
            // Avoid touching WALL directly so corridors stay clean
            let nearWall = false;
            for (let oy = -1; oy <= 1 && !nearWall; oy++) for (let ox = -1; ox <= 1; ox++) {
              if (rectInsideTile(a, tx + ox, ty + oy) && terr[idxOf(tx + ox, ty + oy)] === WALL) nearWall = true;
            }
            if (nearWall) continue;
            terr[id] = LIQUID;
            liquidCount++;
            placedAny = true;
          }
        }
        if (placedAny) poolCenters.push([cx, cy]);
      }
    }

    // 3. Sparse props plan (rocks, chests, interactive specials, trees, grass)
    const solidProps = [];
    const canPlaceSolidProp = (tx, ty) => {
      if (tx < -a.halfW + 5 || tx > a.halfW - 6 || ty < -a.halfH + 5 || ty > a.halfH - 6) return false;
      if (Math.hypot(tx + 0.5, ty + 0.5) < 5.5) return false;
      if (terr[idxOf(tx, ty)] !== FLOOR) return false;
      if (propPlan.has(keyOf(tx, ty))) return false;
      for (const [wx, wy] of wallTiles) {
        if (Math.max(Math.abs(tx - wx), Math.abs(ty - wy)) < 5) return false;
      }
      for (const [px, py] of solidProps) {
        if (Math.max(Math.abs(tx - px), Math.abs(ty - py)) < 5) return false;
      }
      return true;
    };
    const placeSolid = (type, count, kindFn = () => 0) => {
      let placed = 0;
      for (let attempt = 0; attempt < count * 50 && placed < count; attempt++) {
        const tx = -a.halfW + 5 + Math.floor(rng() * (W - 10));
        const ty = -a.halfH + 5 + Math.floor(rng() * (Hh - 10));
        if (!canPlaceSolidProp(tx, ty)) continue;
        propPlan.set(keyOf(tx, ty), { type, kind: kindFn() });
        solidProps.push([tx, ty]);
        placed++;
      }
    };

    // Destructible rocks (10-11 per 60x40 arena for Rock 3/6 bond without cluttering movement)
    placeSolid('rock', 11);
    // 2-3 small destructible chests
    placeSolid('chest', rng() < 0.6 ? 3 : 2);
    // 1 interactive altar or spring + 1 trap/bigchest + occasional bonus non-solid special
    if (rng() < 0.5) {
      placeSolid('altar', 1, () => Math.floor(rng() * 4));
    } else {
      for (let attempt = 0; attempt < 50; attempt++) {
        const tx = -a.halfW + 4 + Math.floor(rng() * (W - 8));
        const ty = -a.halfH + 4 + Math.floor(rng() * (Hh - 8));
        if (Math.hypot(tx + 0.5, ty + 0.5) < 6 || terr[idxOf(tx, ty)] !== FLOOR || propPlan.has(keyOf(tx, ty))) continue;
        propPlan.set(keyOf(tx, ty), { type: 'spring', kind: 0 });
        break;
      }
    }
    if (rng() < 0.45) {
      placeSolid('bigchest', 1);
    } else {
      for (let attempt = 0; attempt < 50; attempt++) {
        const tx = -a.halfW + 4 + Math.floor(rng() * (W - 8));
        const ty = -a.halfH + 4 + Math.floor(rng() * (Hh - 8));
        if (Math.hypot(tx + 0.5, ty + 0.5) < 6 || terr[idxOf(tx, ty)] !== FLOOR || propPlan.has(keyOf(tx, ty))) continue;
        propPlan.set(keyOf(tx, ty), { type: 'trap', kind: Math.floor(rng() * 3) });
        break;
      }
    }
    if (rng() < 0.55) {
      for (let attempt = 0; attempt < 50; attempt++) {
        const tx = -a.halfW + 4 + Math.floor(rng() * (W - 8));
        const ty = -a.halfH + 4 + Math.floor(rng() * (Hh - 8));
        if (Math.hypot(tx + 0.5, ty + 0.5) < 6 || terr[idxOf(tx, ty)] !== FLOOR || propPlan.has(keyOf(tx, ty))) continue;
        propPlan.set(keyOf(tx, ty), { type: rng() < 0.5 ? 'spring' : 'trap', kind: Math.floor(rng() * 3) });
        break;
      }
    }

    // Trees (movement-passable projectile cover, 10-18)
    const treeTarget = Math.min(18, Math.max(10, Math.round(10 + (th.props?.tree || 0.02) * 160)));
    let treesPlaced = 0;
    for (let attempt = 0; attempt < treeTarget * 30 && treesPlaced < treeTarget; attempt++) {
      const tx = -a.halfW + 2 + Math.floor(rng() * (W - 4));
      const ty = -a.halfH + 2 + Math.floor(rng() * (Hh - 4));
      if (Math.hypot(tx + 0.5, ty + 0.5) < 5.5 || terr[idxOf(tx, ty)] !== FLOOR || propPlan.has(keyOf(tx, ty))) continue;
      let nearSolid = false;
      for (let oy = -1; oy <= 1 && !nearSolid; oy++) for (let ox = -1; ox <= 1; ox++) {
        const nx = tx + ox, ny = ty + oy;
        if (!rectInsideTile(a, nx, ny) || terr[idxOf(nx, ny)] === WALL || propPlan.has(keyOf(nx, ny))) nearSolid = true;
      }
      if (nearSolid) continue;
      propPlan.set(keyOf(tx, ty), { type: 'tree', kind: 0 });
      treesPlaced++;
    }

    // Decorative grass clusters (non-solid, 62-110)
    const grassTarget = Math.min(110, Math.max(62, Math.round(68 + (th.props?.grass || 0.05) * 340)));
    let grassPlaced = 0;
    for (let attempt = 0; attempt < grassTarget * 12 && grassPlaced < grassTarget; attempt++) {
      const tx = -a.halfW + 1 + Math.floor(rng() * (W - 2));
      const ty = -a.halfH + 1 + Math.floor(rng() * (Hh - 2));
      if (Math.hypot(tx + 0.5, ty + 0.5) < 4 || terr[idxOf(tx, ty)] !== FLOOR || propPlan.has(keyOf(tx, ty))) continue;
      propPlan.set(keyOf(tx, ty), { type: 'grass', kind: 0 });
      grassPlaced++;
    }

    // 4. Wide-body BFS connectivity guarantee (5x5 tile = 160x160px footprint for giant Pokemon!)
    const blocksWide = (tx, ty) => {
      if (!rectInsideTile(a, tx, ty)) return true;
      if (terr[idxOf(tx, ty)] === WALL) return true;
      const sp = propPlan.get(keyOf(tx, ty));
      return !!(sp && isSolidPropType(sp.type));
    };
    const widePassable = (tx, ty) => {
      if (tx < -a.halfW + 2 || tx > a.halfW - 3 || ty < -a.halfH + 2 || ty > a.halfH - 3) return false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (blocksWide(tx + dx, ty + dy)) return false;
      }
      return true;
    };

    const runWideBfs = () => {
      const passable = new Uint8Array(W * Hh);
      let totalWide = 0;
      for (let ty = -a.halfH + 2; ty <= a.halfH - 3; ty++) {
        for (let tx = -a.halfW + 2; tx <= a.halfW - 3; tx++) {
          if (widePassable(tx, ty)) {
            passable[idxOf(tx, ty)] = 1;
            totalWide++;
          }
        }
      }
      const visited = new Uint8Array(W * Hh);
      const qx = [], qy = [];
      if (passable[idxOf(0, 0)]) {
        visited[idxOf(0, 0)] = 1;
        qx.push(0); qy.push(0);
      }
      let head = 0, visitedCount = qx.length;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      while (head < qx.length) {
        const cx = qx[head], cy = qy[head];
        head++;
        for (const [dx, dy] of dirs) {
          const nx = cx + dx, ny = cy + dy;
          if (!rectInsideTile(a, nx, ny)) continue;
          const id = idxOf(nx, ny);
          if (!passable[id] || visited[id]) continue;
          visited[id] = 1;
          visitedCount++;
          qx.push(nx); qy.push(ny);
        }
      }
      // Find any unvisited wide tile OR any open floor tile not within Chebyshev <= 2 of a visited wide tile
      let problem = null;
      if (visitedCount < totalWide) {
        for (let ty = -a.halfH + 2; ty <= a.halfH - 3 && !problem; ty++) {
          for (let tx = -a.halfW + 2; tx <= a.halfW - 3; tx++) {
            const id = idxOf(tx, ty);
            if (passable[id] && !visited[id]) { problem = [tx, ty]; break; }
          }
        }
      }
      if (!problem) {
        for (let ty = -a.halfH; ty < a.halfH && !problem; ty++) {
          for (let tx = -a.halfW; tx < a.halfW; tx++) {
            if (blocksWide(tx, ty)) continue;
            let nearReached = false;
            for (let dy = -2; dy <= 2 && !nearReached; dy++) {
              for (let dx = -2; dx <= 2; dx++) {
                const nx = tx + dx, ny = ty + dy;
                if (rectInsideTile(a, nx, ny) && visited[idxOf(nx, ny)]) { nearReached = true; break; }
              }
            }
            if (!nearReached) { problem = [tx, ty]; break; }
          }
        }
      }
      return { totalWide, visitedCount, problem };
    };

    let bfs = runWideBfs();
    for (let fix = 0; fix < 32 && bfs.problem; fix++) {
      const [px, py] = bfs.problem;
      // Remove closest solid prop first; if none nearby, remove closest internal wall pillar
      let bestPropKey = null, bestPropD = Infinity;
      for (const [k, sp] of propPlan.entries()) {
        if (!isSolidPropType(sp.type)) continue;
        const [ox, oy] = k.split(',').map(Number);
        const d = Math.hypot(ox - px, oy - py);
        if (d < bestPropD) { bestPropD = d; bestPropKey = k; }
      }
      if (bestPropKey && bestPropD <= 8) {
        propPlan.delete(bestPropKey);
      } else if (pillars.length) {
        let bi = 0, bd = Infinity;
        for (let i = 0; i < pillars.length; i++) {
          const d = Math.hypot(pillars[i].tx - px, pillars[i].ty - py);
          if (d < bd) { bd = d; bi = i; }
        }
        const rem = pillars.splice(bi, 1)[0];
        for (const [wx, wy] of rem.tiles) terr[idxOf(wx, wy)] = FLOOR;
      } else if (bestPropKey) {
        propPlan.delete(bestPropKey);
      } else {
        break;
      }
      bfs = runWideBfs();
    }

    a.width = W;
    a.height = Hh;
    a.terr = terr;
    a.propPlan = propPlan;
    a.wideTotalCount = bfs.totalWide;
    a.wideReachableCount = bfs.visitedCount;
    a.wideConnected = !bfs.problem && bfs.totalWide > 0 && bfs.visitedCount === bfs.totalWide;
  }

  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = H(xi, yi, s), b = H(xi + 1, yi, s), c = H(xi, yi + 1, s), d = H(xi + 1, yi + 1, s);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  const fbm = (x, y, s) => vnoise(x, y, s) * 0.65 + vnoise(x * 2.13 + 17, y * 2.13 - 9, s + 1) * 0.35;

  /** Terreno "puro" de un tile (sin caché). */
  function arenaDist(tx, ty) { return arena && arena.shape !== 'rect' ? Math.hypot(tx - arena.tx, ty - arena.ty) : Infinity; }

  /**
   * Pasillo libre de la arena: donde aparecéis (sur) y el legendario (norte).
   * Con `clear` en el tema, además un claro donde aterriza Arceus (5 al norte).
   */
  function arenaSafe(tx, ty) {
    const lx = tx - arena.tx, ly = ty - arena.ty;
    return (Math.abs(lx) <= 2 && ly >= -6 && ly <= 5) || Math.hypot(lx, ly) < 2.5 ||
           (arena.th.clear > 0 && Math.hypot(lx, ly + 5) < arena.th.clear);
  }

  function terrainRaw(tx, ty) {
    if (arena?.shape === 'rect') {
      // Keep ground continuous under the dense outer forest border; hard air wall is enforced by arenaContains/clampToArena.
      if (!rectInsideTile(arena, tx, ty)) return FLOOR;
      return arena.terr[(ty + arena.halfH) * arena.width + (tx + arena.halfW)];
    }
    const ad = arenaDist(tx, ty);
    if (ad < arena_outer()) {
      if (ad >= arena.r) return WALL;
      if (arenaSafe(tx, ty)) return FLOOR;
      const th = arena.th;
      // Columnas de 2×2 (cobertura) y charcos según el tipo de la arena.
      if (th.pillars && ad < arena.r - 2 && H(tx >> 1, ty >> 1, seed + 31 + arena.tx) < th.pillars) return WALL;
      if (th.pools && ad < arena.r - 1.5 && fbm(tx / 3.2, ty / 3.2, seed + 37 + arena.tx) < th.pools) return LIQUID;
      return FLOOR;
    }
    const d = Math.hypot(tx, ty);
    if (d < 9) return FLOOR;                          // claro inicial
    const ramp = G.U.clamp((d - 9) / 8, 0, 1);       // aparición suave
    if (fbm(tx / 13, ty / 13, seed + 101) < 0.04 + 0.23 * ramp) return LIQUID;
    if (fbm(tx / 8, ty / 8, seed + 202) > 1 - 0.27 * ramp) return WALL;
    return FLOOR;
  }

  // ---------------- datos de chunk ----------------

  const dataByNum = new Map();
  let lastCx = NaN, lastCy = NaN, lastChunk = null;
  const chunkKeyNum = (cx, cy) => (cx + 0x40000) * 0x80000 + (cy + 0x40000);
  function getChunk(cx, cy) {
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) { cx = 0; cy = 0; }
    if (cx === lastCx && cy === lastCy && lastChunk) return lastChunk;
    let c = dataByNum.get(chunkKeyNum(cx, cy));
    if (!c) c = chunkData(cx, cy);
    lastCx = cx; lastCy = cy; lastChunk = c;
    return c;
  }

  function chunkData(cx, cy) {
    const k = cx + ',' + cy;
    let c = data.get(k);
    if (c) return c;

    c = { cx, cy, terr: new Uint8Array(N * N), solidAt: new Array(N * N),
          props: [], propAt: new Map(), liquids: [] };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const tx = cx * N + i, ty = cy * N + j;
      const t = terrainRaw(tx, ty);
      c.terr[j * N + i] = t;
      if (t === LIQUID) c.liquids.push(tx, ty);
    }
    if (data.size > MAX_DATA) {
      const oldK = data.keys().next().value;
      const oldC = data.get(oldK);
      data.delete(oldK);
      if (oldC) {
        dataByNum.delete(chunkKeyNum(oldC.cx, oldC.cy));
        if (lastChunk === oldC) { lastCx = lastCy = NaN; lastChunk = null; }
      }
    }
    data.set(k, c);
    dataByNum.set(chunkKeyNum(cx, cy), c);
    placeProps(c);
    return c;
  }

  function terrainAt(tx, ty) {
    const cx = Math.floor(tx / N), cy = Math.floor(ty / N);
    const c = getChunk(cx, cy);
    return c.terr[(ty - cy * N) * N + (tx - cx * N)];
  }

  const arena_outer = () => (arena && arena.shape !== 'rect' ? arena.r + 7 : 0);

  function placeProps(c) {
    if (arena?.shape === 'rect') {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        if (c.terr[j * N + i] !== FLOOR) continue;
        const tx = c.cx * N + i, ty = c.cy * N + j;
        if (!rectInsideTile(arena, tx, ty)) {
          // Dense randomized forest framing the rectangular arena outside the air wall
          const outX = tx < -arena.halfW ? -arena.halfW - tx : (tx >= arena.halfW ? tx - arena.halfW + 1 : 0);
          const outY = ty < -arena.halfH ? -arena.halfH - ty : (ty >= arena.halfH ? ty - arena.halfH + 1 : 0);
          const outD = Math.max(outX, outY);
          if (outD < 1 || outD > 14) continue;
          const h = H(tx, ty, (arena.seed | 0) + 7123);
          const density = outD === 1 ? 0.94 : outD === 2 ? 0.90 : 0.84;
          if (h < density) {
            const p = makeProp('tree', tx, ty, 0);
            const jx = (H(tx, ty, (arena.seed | 0) + 7129) - 0.5) * (outD === 1 ? 10 : 18);
            const jy = (H(tx, ty, (arena.seed | 0) + 7133) - 0.5) * (outD === 1 ? 10 : 18);
            const pushX = outD === 1 ? (tx < -arena.halfW ? -4 : tx >= arena.halfW ? 4 : 0) : 0;
            const pushY = outD === 1 ? (ty < -arena.halfH ? -4 : ty >= arena.halfH ? 4 : 0) : 0;
            p.x += jx + pushX;
            p.y += jy + pushY;
            p.borderForest = true;
            c.props.push(p);
            c.propAt.set(tx + ',' + ty, p);
            c.solidAt[j * N + i] = p;
          } else if (outD >= 2 && h > 0.94) {
            const g = makeProp('grass', tx, ty, 0);
            g.borderForest = true;
            c.props.push(g);
          }
          continue;
        }
        const k = tx + ',' + ty;
        if (broken.has(k)) continue;
        const spec = arena.propPlan?.get(k);
        if (!spec) continue;
        const p = makeProp(spec.type, tx, ty, spec.kind || 0);
        c.props.push(p);
        if (p.solid) { c.propAt.set(k, p); c.solidAt[j * N + i] = p; }
      }
      return;
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (c.terr[j * N + i] !== FLOOR) continue;
      const tx = c.cx * N + i, ty = c.cy * N + j;
      if (Math.hypot(tx, ty) < 7) continue;
      if (broken.has(tx + ',' + ty)) continue;

      // Necesita suelo alrededor para no pegarse a paredes / agua.
      let open = true;
      for (let b = -1; b <= 1 && open; b++) for (let a = -1; a <= 1; a++)
        if (terrainRaw(tx + a, ty + b) !== FLOOR) { open = false; break; }

      // Dentro de la arena: la decoración de su tipo (y nada en el pasillo).
      const ad = arenaDist(tx, ty);
      if (ad < arena_outer() + 2) {
        if (!arena || ad >= arena.r - 1.2 || arenaSafe(tx, ty)) continue;
        const pr = arena.th.props, hh = H(tx, ty, seed + 777);
        let at = null;
        if (open && hh < (pr.tree || 0)) at = 'tree';
        else if (open && hh < (pr.tree || 0) + (pr.rock || 0)) at = 'rock';
        else if (hh > 1 - (pr.grass || 0)) at = 'grass';
        if (at) { const p = makeProp(at, tx, ty); c.props.push(p); if (p.solid) { c.propAt.set(tx + ',' + ty, p); c.solidAt[j * N + i] = p; } }
        continue;
      }

      const h = H(tx, ty, seed + 404);
      const grove = fbm(tx / 10, ty / 10, seed + 505) > 0.6;
      let type = null, kind = 0;
      // Interactivos (raros), lejos del claro del principio.
      const hs = H(tx, ty, seed + 909);
      if (open && Math.hypot(tx, ty) > 12 && hs < 0.0032) {
        type = hs < 0.0004 ? 'altar' : hs < 0.0008 ? 'spring' : hs < 0.0011 ? 'bigchest' : 'trap';
        kind = Math.floor(H(tx, ty, seed + 910) * (type === 'altar' ? 4 : 3));
      }
      if (type) { /* ya elegido */ }
      else if (open && h < (grove ? 0.07 : 0.006)) type = 'tree';
      else if (open && h > 0.992) type = 'rock';
      else if (open && h > 0.985 && h <= 0.992 && H(tx, ty, seed + 606) < 0.07) type = 'chest';
      else if (fbm(tx / 5, ty / 5, seed + 707) > 0.66 && H(tx, ty, seed + 808) < 0.75) type = 'grass';
      if (!type) continue;

      const p = makeProp(type, tx, ty, kind);
      c.props.push(p);
      if (p.solid) { c.propAt.set(tx + ',' + ty, p); c.solidAt[j * N + i] = p; }
    }
  }

  const PROP = {
    tree:  { solid: true,  hp: Infinity, r: 13 },
    rock:  { solid: true,  hp: 34,       r: 12 },
    chest: { solid: true,  hp: 22,       r: 12 },
    grass: { solid: false, hp: 1,        r: 14 },
    altar:    { solid: true,  hp: Infinity, r: 9 },
    spring:   { solid: false, hp: Infinity, r: 22, flat: true },
    bigchest: { solid: true,  hp: Infinity, r: 14 },
    trap:     { solid: false, hp: Infinity, r: 9, flat: true }
  };
  const SPECIAL = new Set(['altar', 'spring', 'bigchest', 'trap']);

  function makeProp(type, tx, ty, kind = 0) {
    const d = PROP[type];
    return {
      id: nextPropId++, type, tx, ty, kind,
      x: tx * TS + TS / 2, y: ty * TS + TS - 4,
      r: d.r, hp: d.hp, maxHp: d.hp, solid: d.solid, flat: !!d.flat,
      destructible: d.hp !== Infinity, flash: 0,
      wiggle: H(tx, ty, 9) * 6.28,
      used: false, charge: 1, open: 0          // altar / manantial / cofre con candado
    };
  }

  // ---------------- consultas ----------------

  const tileOf = v => Math.floor(v / TS);

  function kindAt(x, y) { return KIND[terrainAt(tileOf(x), tileOf(y))]; }
  function isWall(x, y) { return terrainAt(tileOf(x), tileOf(y)) === WALL; }
  function isLiquid(x, y) { return terrainAt(tileOf(x), tileOf(y)) === LIQUID; }
  function liquidKind() { return G.Tiles.BIOMES[biome].liquid; }

  /**
   * Efecto del charco actual sobre un Pokémon de estos tipos:
   *   { slow, dmg, every, color, slide }  (dmg en % de vida máxima)
   * Los de su tipo no sufren el suyo (Fuego en lava, Veneno en veneno...).
   */
  const LIQ = {
    water: { slow: 0.6, immune: ['water'] },     // los de tipo agua nadan sin frenarse
    swamp: { slow: 0.45, immune: ['water'] },
    lava:   { dmg: 0.06, flat: 5, every: 0.5, color: '#ff8a3d', immune: ['fire'] },
    poison: { dmg: 0.035, flat: 3, every: 0.5, color: '#c86bdc', immune: ['poison', 'steel'] },
    spark:  { dmg: 0.045, flat: 4, every: 0.7, color: '#ffe14d', immune: ['electric', 'ground'] },
    ice:    { slide: true, immune: ['ice'] }
  };
  function liquidEffect(types) {
    const e = LIQ[liquidKind()] || LIQ.water;
    if (e.immune && types && types.some(t => e.immune.includes(t))) return {};
    return e;
  }

  function propAtTile(tx, ty) {
    const cx = Math.floor(tx / N), cy = Math.floor(ty / N);
    const c = getChunk(cx, cy);
    return c.solidAt[(ty - cy * N) * N + (tx - cx * N)] || null;
  }

  /** ¿Se puede pasar por esta casilla andando? (pathing.js) */
  const blocksMovement = p => p && p.solid && p.type !== 'tree';
  function walkable(tx, ty) {
    const t = terrainAt(tx, ty);
    if (t === WALL) return false;
    if (t === LIQUID && (LIQ[liquidKind()] || {}).dmg) return false;   // lava, veneno, descarga
    const p = propAtTile(tx, ty);
    return !blocksMovement(p);
  }

  /** ¿Hay sitio para que algo de radio r esté aquí? */
  function isFree(x, y, r = 12, allowLiquid = false) {
    if (arena?.shape === 'rect' && !arenaContains(x, y, r)) return false;
    const t0x = tileOf(x - r), t1x = tileOf(x + r), t0y = tileOf(y - r), t1y = tileOf(y + r);
    for (let ty = t0y; ty <= t1y; ty++) for (let tx = t0x; tx <= t1x; tx++) {
      const t = terrainAt(tx, ty);
      if (t === WALL || (!allowLiquid && t === LIQUID)) return false;
      const p = propAtTile(tx, ty);
      if (blocksMovement(p) && G.U.dist2(x, y, p.x, p.y) < (r + p.r) ** 2) return false;
    }
    return true;
  }

  // Outer arena tiles are sealed even for terrain-piercing Z dashes.
  function arenaContains(x,y,r=0) {
    if(!arena)return true;
    if(arena.shape==='rect'){const hw=arena.halfW*TS,hh=arena.halfH*TS;return x-r>=-hw&&x+r<=hw&&y-r>=-hh&&y+r<=hh;}
    if(!arena)return true;
    for(let ty=tileOf(y-r);ty<=tileOf(y+r);ty++)for(let tx=tileOf(x-r);tx<=tileOf(x+r);tx++)
      if(arenaDist(tx,ty)>=arena.r)return false;
    return true;
  }
  function clampToArena(e, pad = 0) {
    if (!arena || arena.shape !== 'rect' || !e) return false;
    const r = (e.r || 0) + pad;
    const hw = arena.halfW * TS, hh = arena.halfH * TS;
    const minX = -hw + r, maxX = hw - r, minY = -hh + r, maxY = hh - r;
    const nx = minX <= maxX ? G.U.clamp(e.x, minX, maxX) : 0;
    const ny = minY <= maxY ? G.U.clamp(e.y, minY, maxY) : 0;
    if (nx !== e.x || ny !== e.y) { e.x = nx; e.y = ny; return true; }
    return false;
  }
  function limitArenaDash(sx,sy,x,y,r=0) {
    if(!arena)return [x,y];
    const length=Math.hypot(x-sx,y-sy),steps=Math.max(1,Math.ceil(length/4));
    let safe=[sx,sy];
    for(let i=1;i<=steps;i++){
      const px=sx+(x-sx)*i/steps,py=sy+(y-sy)*i/steps;
      if(!arenaContains(px,py,r))break;safe=[px,py];
    }
    return safe;
  }

  /** Objetos destructibles (incluida la hierba) que tocan un círculo. */
  function propsInCircle(x, y, r) {
    const out = [];
    const c0x = Math.floor((x - r) / CW), c1x = Math.floor((x + r) / CW);
    const c0y = Math.floor((y - r) / CW), c1y = Math.floor((y + r) / CW);
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      const c = chunkData(cx, cy);
      for (const p of c.props) {
        if (!p.destructible || p.hp <= 0) continue;
        if (G.U.dist2(x, y, p.x, p.y) <= (r + p.r) ** 2) out.push(p);
      }
    }
    return out;
  }

  /** Objetos interactivos (altares, manantiales, cofres con candado, trampas) cerca. */
  function specialsNear(x, y, r) {
    const out = [];
    const c0x = Math.floor((x - r) / CW), c1x = Math.floor((x + r) / CW);
    const c0y = Math.floor((y - r) / CW), c1y = Math.floor((y + r) / CW);
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      for (const p of chunkData(cx, cy).props) {
        if (SPECIAL.has(p.type) && G.U.dist2(x, y, p.x, p.y) <= (r + p.r) ** 2) out.push(p);
      }
    }
    return out;
  }

  /** Roca o cofre más cercano (para apuntar cuando no hay enemigos). */
  function nearestBreakable(x, y, r) {
    let best = null, bd = r * r;
    for (const p of propsInCircle(x, y, r)) {
      if (!p.solid) continue;
      const d = G.U.dist2(x, y, p.x, p.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  /**
   * Empuja un círculo fuera de paredes y objetos sólidos (deslizando).
   * Devuelve true si ha chocado con algo.
   */
  function collide(e) {
    if(G.LeaderAbilities?.phase(e))return clampToArena(e);
    if (G.Abilities && G.Abilities.has(e, 'levitate')) { G.Abilities.updatePhase(e); return clampToArena(e); }
    const r = e.r;
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      let passHit = false;
      const t0x = tileOf(e.x - r), t1x = tileOf(e.x + r), t0y = tileOf(e.y - r), t1y = tileOf(e.y + r);
      for (let ty = t0y; ty <= t1y; ty++) for (let tx = t0x; tx <= t1x; tx++) {
        const cx = Math.floor(tx / N), cy = Math.floor(ty / N), c = getChunk(cx, cy), idx = (ty - cy * N) * N + (tx - cx * N);
        if (c.terr[idx] === WALL) {
          // Punto más cercano de la caja del tile al centro del círculo.
          const bx0 = tx * TS, by0 = ty * TS, bx1 = bx0 + TS, by1 = by0 + TS;
          const qx = G.U.clamp(e.x, bx0, bx1), qy = G.U.clamp(e.y, by0, by1);
          let dx = e.x - qx, dy = e.y - qy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= r * r) continue;
          hit = passHit = true;
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            e.x += dx / d * (r - d); e.y += dy / d * (r - d);
          } else {
            // Centro dentro de la caja: sal por el lado más cercano.
            const l = e.x - bx0, rr = bx1 - e.x, u = e.y - by0, b = by1 - e.y;
            const m = Math.min(l, rr, u, b);
            if (m === l) e.x = bx0 - r; else if (m === rr) e.x = bx1 + r;
            else if (m === u) e.y = by0 - r; else e.y = by1 + r;
          }
        }
        const p = c.solidAt[idx];
        if (blocksMovement(p)) {
          const dx = e.x - p.x, dy = e.y - p.y;
          const min = r + p.r, d2 = dx * dx + dy * dy;
          if (d2 < min * min) {
            hit = passHit = true;
            const d = Math.sqrt(d2) || 0.01;
            e.x = p.x + dx / d * min; e.y = p.y + dy / d * min;
          }
        }
      }
      if (!passHit) break;
    }
    if (clampToArena(e)) hit = true;
    return hit;
  }

  /** Intersección del cuerpo con paredes y objetos sólidos, sin moverlo. */
  function overlapsSolid(x, y, r) {
    for (let ty = tileOf(y - r); ty <= tileOf(y + r); ty++) for (let tx = tileOf(x - r); tx <= tileOf(x + r); tx++) {
      if (terrainAt(tx, ty) === WALL) {
        const qx = G.U.clamp(x, tx * TS, (tx + 1) * TS), qy = G.U.clamp(y, ty * TS, (ty + 1) * TS);
        if ((x - qx) ** 2 + (y - qy) ** 2 < r * r) return true;
      }
      const p = propAtTile(tx, ty);
      if (blocksMovement(p) && G.U.dist2(x, y, p.x, p.y) < (r + p.r) ** 2) return true;
    }
    return false;
  }

  /** ¿Choca un proyectil aquí? Devuelve 'wall', el prop sólido, o null. */
  function projectileBlock(x, y, r) {
    const tx = tileOf(x), ty = tileOf(y);
    if (terrainAt(tx, ty) === WALL) return 'wall';
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const p = propAtTile(tx + a, ty + b);
      if (p && p.solid && G.U.dist2(x, y, p.x, p.y) < (r + p.r) ** 2) return p;
    }
    return null;
  }

  // ---------------- daño a objetos ----------------

  function damageProp(p, amount, color = '#fff') {
    if (!p.destructible || p.hp <= 0) return false;
    p.hp -= amount;
    p.flash = 0.08;
    if (p.type !== 'grass') G.FX.spark(p.x, p.y - 10, color, 0, -1, 3);
    if (p.hp <= 0) { destroyProp(p); return true; }
    return false;
  }

  /** Rompe el objeto de esa casilla (llega por la red en cooperativo). */
  function breakAt(tx, ty) {
    const k = tx + ',' + ty;
    if (broken.has(k)) return;
    const c = data.get(Math.floor(tx / N) + ',' + Math.floor(ty / N));
    const p = c && c.props.find(o => o.tx === tx && o.ty === ty);
    if (p) destroyProp(p, true); else broken.add(k);
  }

  function destroyProp(p, fromNet = false) {
    broken.add(p.tx + ',' + p.ty);
    if (G.Coop.active && !fromNet) G.Coop.propBroken(p);
    const cx = Math.floor(p.tx / N), cy = Math.floor(p.ty / N);
    const c = data.get(cx + ',' + cy);
    if (c) {
      c.props.splice(c.props.indexOf(p), 1);
      c.propAt.delete(p.tx + ',' + p.ty);
      c.solidAt[(p.ty - cy * N) * N + (p.tx - cx * N)] = null;
    }
    const B = G.Tiles.BIOMES[biome];
    G.Audio.sfx(p.type === 'grass' ? 'grass' : p.type === 'chest' ? 'chest' : 'break');
    if (p.type === 'grass') {
      G.FX.burst(p.x, p.y - 6, B.grass[1], 6, 70);
      const r = Math.random();
      if (r < 0.05) G.Pickups.drop('heal', p.x, p.y);
      else if (r < 0.11) G.Pickups.drop('coin', p.x, p.y, 1);
      return;
    }
    if (p.type === 'rock') {
      G.TypeBonds?.onRockDestroyed?.();
      G.FX.burst(p.x, p.y - 10, B.rock[1], 14, 140);
      G.FX.ring(p.x, p.y - 8, 4, 26, B.rock[2], 0.3, 3);
      const r = Math.random();
      if (r < 0.40) G.Pickups.dropXp(p.x, p.y, 6);
      if (r > 0.75) G.Pickups.drop('coin', p.x, p.y, 2);
      if (r > 0.94) G.Pickups.drop('heal', p.x + 8, p.y);
      return;
    }
    if (p.type === 'chest') {
      G.FX.burst(p.x, p.y - 10, '#f2c443', 22, 180);
      G.FX.ring(p.x, p.y - 8, 6, 46, '#f2c443', 0.45, 4);
      G.Camera.kick(0.25);
      const n = G.U.randInt(4, 7);
      for (let i = 0; i < n; i++) G.Pickups.drop('coin', p.x + G.U.rand(-14, 14), p.y + G.U.rand(-10, 10), 3);
      if(Math.random()<.5)G.Pickups.drop('heal',p.x,p.y);
      G.Pickups.dropXp(p.x, p.y, 20);
      if (!G.Expedition?.active && Math.random() < 0.08) G.Pickups.drop('item', p.x, p.y - 12, G.Items.roll());
      return;
    }
    if (p.type === 'bigchest') {
      // Botín grande: monedas, tickets y experiencia para subir un nivel.
      G.FX.burst(p.x, p.y - 12, '#f2c443', 34, 220);
      G.FX.ring(p.x, p.y - 8, 6, 80, '#f2c443', 0.6, 5);
      G.Camera.kick(0.4);
      for (let i = 0; i < 9; i++) G.Pickups.drop('coin', p.x + G.U.rand(-22, 22), p.y + G.U.rand(-14, 14), 4);
      const tk = G.U.randInt(1, 3);
      for (let i = 0; i < tk; i++) G.Pickups.drop('ticket', p.x + G.U.rand(-16, 16), p.y + G.U.rand(-10, 10), 1);
      if (Math.random() < 0.15) G.Pickups.drop('ticket10', p.x, p.y - 10, 1);
      if (Math.random() < 0.30) G.Pickups.drop('pokeball', p.x + G.U.rand(-10, 10), p.y - 8, 1);
      if (!G.Expedition?.active && Math.random() < 0.5) G.Pickups.drop('item', p.x + 14, p.y - 14, G.Items.roll());
      G.Pickups.dropXp(p.x, p.y, G.Game.levelXp());
      G.Progress.event('chest');
      return;
    }
    if (p.type === 'trap') G.Interact.trapEffect(p);
  }

  // ---------------- dibujo ----------------

  function chunkImage(cx, cy, bi = biome, cache = images) {
    const k = cx + ',' + cy;
    let img = cache.get(k);
    if (img) return img;
    const at = (tx, ty) => KIND[terrainAt(tx, ty)];
    // Campo continuo de "tierra"; tiles.js lo muestrea en rejilla y lo
    // interpola por píxel para que las manchas tengan bordes orgánicos.
    const S = 6 * G.Tiles.T;
    const dirtField = (gx, gy) => fbm(gx / S, gy / S, seed + 303);
    img = G.Tiles.paintChunk(cx, cy, N, at, dirtField, bi, seed);
    if (cache.size > MAX_IMAGES) cache.delete(cache.keys().next().value);
    cache.set(k, img);
    return img;
  }

  /** 0..1 del fundido de bioma (suavizado), o null si no hay. */
  function fadeK() { if (!fade) return null; const x = Math.min(1, fade.t / FADE); return x * x * (3 - 2 * x); }

  function visibleChunks(cam, pad = 0) {
    const out = [];
    const x0 = Math.floor((cam.left() - pad) / CW), x1 = Math.floor((cam.left() + cam.w + pad) / CW);
    const y0 = Math.floor((cam.top() - pad) / CW), y1 = Math.floor((cam.top() + cam.h + pad) / CW);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) out.push([cx, cy]);
    return out;
  }

  function drawGround(ctx, cam) {
    ctx.imageSmoothingEnabled = false;
    const k = fadeK();
    for (const [cx, cy] of visibleChunks(cam)) {
      // +1 de solape: con escalas no enteras evita juntas entre chunks.
      if (k == null) { ctx.drawImage(chunkImage(cx, cy), cx * CW, cy * CW, CW + 1, CW + 1); continue; }
      // Fundido: el bioma viejo debajo y el nuevo apareciendo encima.
      ctx.drawImage(chunkImage(cx, cy, fade.from, fade.images), cx * CW, cy * CW, CW + 1, CW + 1);
      ctx.globalAlpha = k;
      ctx.drawImage(chunkImage(cx, cy), cx * CW, cy * CW, CW + 1, CW + 1);
      ctx.globalAlpha = 1;
    }
  }

  /** Brillos animados sobre el agua / burbujas de la lava (y del veneno y la electricidad). */
  function drawLiquid(ctx, cam, t) {
    if (G.Settings?.get?.('reduceEnvFx')) return;
    const B = G.Tiles.BIOMES[biome];
    const lava = B.liquid === 'lava' || B.liquid === 'poison' || B.liquid === 'spark';
    ctx.fillStyle = B.foam;
    const P = G.Sprites.PX;
    for (const [cx, cy] of visibleChunks(cam)) {
      const c = chunkData(cx, cy);
      for (let i = 0; i < c.liquids.length; i += 2) {
        const tx = c.liquids[i], ty = c.liquids[i + 1];
        const x = tx * TS, y = ty * TS;
        if (!cam.sees(x + TS / 2, y + TS / 2, TS)) continue;
        const ph = H(tx, ty, 77) * 6.28;
        const k = (Math.sin(t * (lava ? 2.2 : 1.6) + ph) + 1) / 2;
        ctx.globalAlpha = lava ? 0.35 + k * 0.5 : k * 0.7;
        const sx = x + Math.floor(H(tx, ty, 78) * 12 + 2) * P;
        const sy = y + Math.floor(H(tx, ty, 79) * 12 + 2) * P;
        ctx.fillRect(sx + Math.round(k * 2) * P, sy, P * (lava ? 2 : 3), P);
        if (lava && k > 0.8) ctx.fillRect(sx, sy - P * 2, P, P);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Props visibles, para mezclarlos en el orden por Y con las entidades. */
  const visPropsOut = [];
  function visibleProps(cam) {
    visPropsOut.length = 0;
    for (const [cx, cy] of visibleChunks(cam, 48)) {
      for (const p of chunkData(cx, cy).props) if (cam.sees(p.x, p.y, 48)) visPropsOut.push(p);
    }
    return visPropsOut;
  }

  function drawProp(ctx, p, t) {
    const P = G.Sprites.PX, lowEnv = !!G.Settings?.get?.('reduceEnvFx');
    const variant = p.type === 'grass' ? (!lowEnv && Math.sin(t * 2.4 + p.wiggle) > 0.55 ? 1 : 0)
                  : p.type === 'rock' ? (p.hp < p.maxHp * 0.5 ? 1 : 0)
                  : p.type === 'altar' ? p.kind * 2 + (p.used ? 1 : 0)
                  : p.type === 'spring' ? (p.charge < 0.15 ? 1 : 0)
                  : p.type === 'trap' ? p.kind : 0;
    const img = G.Tiles.propSprite(biome, p.type, variant);
    const w = img.width * P, h = img.height * P;
    if (p.flat) {
      // Planos (manantial, trampa): pegados al suelo, centrados en su casilla.
      ctx.drawImage(img, Math.round(p.x - w / 2), Math.round(p.y - 8 - h / 2), w, h);
      if (!lowEnv && p.type === 'spring' && p.charge >= 0.15 && Math.sin(t * 3 + p.wiggle) > 0.92) {
        G.FX.twinkle(p.x + G.U.rand(-20, 20), p.y - 8 + G.U.rand(-6, 6));
      }
      return;
    }
    if (p.type === 'altar' && !p.used) {
      // Halo del orbe, latiendo.
      const col = ['#ff5f6d', '#5fd4ff', '#ff8ad8', '#ffd23f'][p.kind];
      ctx.save();
      ctx.globalAlpha = lowEnv ? 0.14 : (0.22 + Math.sin(t * 3 + p.wiggle) * 0.1);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(p.x, p.y - h + 11 * P, 13, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
    if (p.type === 'bigchest' && p.open > 0) {
      ctx.save();
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y - h / 2, 26, -Math.PI / 2, -Math.PI / 2 + 6.2832 * Math.min(1, p.open / G.Interact.CHEST_TIME));
      ctx.stroke();
      ctx.restore();
    }
    if (p.type !== 'grass') {
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.1, p.r * 0.38, 0, 0, 6.2832); ctx.fill();
    }
    ctx.save();
    const x = Math.round(p.x - w / 2), y = Math.round(p.y - h + (p.type === 'grass' ? 4 : 2));
    const k = fadeK();
    if (k != null) {
      // El objeto viejo se desvanece mientras aparece el nuevo.
      const old = G.Tiles.propSprite(fade.from, p.type, variant);
      ctx.globalAlpha = 1 - k;
      ctx.drawImage(old, Math.round(p.x - old.width * P / 2), Math.round(p.y - old.height * P + (p.type === 'grass' ? 4 : 2)), old.width * P, old.height * P);
      ctx.globalAlpha = k;
    }
    ctx.drawImage(img, x, y, w, h);
    if (p.flash > 0) { ctx.globalAlpha = 0.6; ctx.drawImage(G.Sprites.white(img), x, y, w, h); }
    ctx.restore();
  }

  function update(dt, cam) {
    if (fade && (fade.t += dt) >= FADE) fade = null;
    for (const [cx, cy] of visibleChunks(cam, 60)) {
      for (const p of chunkData(cx, cy).props) if (p.flash > 0) p.flash -= dt;
    }
  }

  // ---------------- control ----------------

  function reset(s) {
    seed = (s | 0) || 1;
    data.clear(); dataByNum.clear(); lastCx = lastCy = NaN; lastChunk = null;
    images.clear(); broken.clear();
    fade = null; arena = null;
  }

  /**
   * @param i        bioma (G.Tiles.ARENA y siguientes son las arenas de la grieta)
   * @param instant  sin fundido (al empezar una run)
   * Una run cambia de bioma cada 4 min y recorre toda la lista; al acabarse,
   * vuelve a empezar. (Antes, pasado el último, hacia el minuto 84, se pedía
   * un bioma que no existe: pantalla negra, el juego roto y niveles sin fin.)
   */
  function setBiome(i, instant = false) {
    const n = G.Tiles.BIOMES.length;
    const b = ((i % n) + n) % n;
    if (b === biome) return;
    // El terreno es el mismo: sólo cambia la paleta, fundiéndose poco a poco.
    fade = instant ? null : { from: biome, images, t: 0 };
    biome = b;
    images = new Map();
  }

  function biomeName() { return G.Tiles.BIOMES[biome].name; }

  let vigW = 0, vigH = 0, vigG = null;
  /** Viñeta en coordenadas de pantalla. */
  let vigTex = null;
  function drawVignette(ctx, w, h) {
    if (G.Settings?.get?.('reduceEnvFx')) return;
    if (!vigTex && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 72;
      const g = c.getContext && c.getContext('2d');
      if (!g) return;
      const gr = g.createRadialGradient(64, 36, 72 * 0.34, 64, 36, 128 * 0.78);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(0,0,0,.5)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 72);
      vigTex = c;
    }
    if (!vigTex) return;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(vigTex, 0, 0, w, h);
    ctx.restore();
  }

  function setRectArena(opts = {}) {
    const halfW = Math.max(8, Math.floor(opts.halfW || 30));
    const halfH = Math.max(8, Math.floor(opts.halfH || 20));
    const type = G.Tiles?.ARENA_THEMES?.[opts.type] ? opts.type : 'normal';
    const aSeed = ((opts.seed | 0) || 1);
    const a = {
      shape: 'rect',
      halfW,
      halfH,
      type,
      seed: aSeed,
      th: G.Tiles.ARENA_THEMES[type] || G.Tiles.ARENA_THEMES.normal
    };
    buildRectArenaLayout(a);
    arena = a;
    seed = aSeed;
    data.clear(); dataByNum.clear(); lastCx = lastCy = NaN; lastChunk = null;
    images.clear(); broken.clear(); fade = null;
    const bIdx = G.Tiles?.arenaBiome ? G.Tiles.arenaBiome(type) : 0;
    biome = ((bIdx % G.Tiles.BIOMES.length) + G.Tiles.BIOMES.length) % G.Tiles.BIOMES.length;
    return arena;
  }
  function refreshRectProps() {
    if (arena?.shape !== 'rect') return false;
    broken.clear();
    data.clear(); dataByNum.clear(); lastCx = lastCy = NaN; lastChunk = null;
    return true;
  }
  return {
    snapshot:()=>({seed,biome,broken:[...broken],rectArena:arena?.shape==='rect'?{halfW:arena.halfW,halfH:arena.halfH,type:arena.type,seed:arena.seed}:null}),restore:s=>{if(s?.rectArena){setRectArena(s.rectArena);for(const k of s.broken||[])broken.add(k);return;}reset(s.seed);setBiome(s.biome,true);for(const k of s.broken||[])broken.add(k);},TS, CW, reset, setBiome, biomeName, liquidKind, liquidEffect, walkable,
    kindAt, isWall, isLiquid, isFree, arenaContains, clampToArena, limitArenaDash, collide, overlapsSolid, projectileBlock, propsInCircle, nearestBreakable,
    damageProp, breakAt, specialsNear, update, setRectArena, refreshRectProps,
    breakProp(p) { if (!broken.has(p.tx + ',' + p.ty)) destroyProp(p); },
    /** Arena de la grieta: { tx, ty, r } (en tiles) o null. */
    setArena(a) {
      const wasRect = arena?.shape === 'rect';
      arena = a;
      if (!a) {
        if (wasRect) { data.clear(); dataByNum.clear(); images.clear(); lastCx = lastCy = NaN; lastChunk = null; }
        return;
      }
      a.th = G.Tiles.ARENA_THEMES[a.type] || G.Tiles.ARENA_THEMES.normal;
      // Olvida los chunks de esa zona (si se hubieran generado antes).
      const R = a.r + 9;
      for (const k of [...data.keys(), ...images.keys()]) {
        const [cx, cy] = k.split(',').map(Number);
        if (Math.abs(cx * N + N / 2 - a.tx) < R + N && Math.abs(cy * N + N / 2 - a.ty) < R + N) { data.delete(k); dataByNum.delete(chunkKeyNum(cx, cy)); images.delete(k); }
      }
      lastCx = lastCy = NaN; lastChunk = null;
    },
    get arena() { return arena; }, drawGround, drawLiquid, visibleProps, drawProp, drawVignette,
    get biome() { return biome; }
  };
})();
