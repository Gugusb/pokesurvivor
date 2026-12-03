/* ============ capture-stage.js — 精致 2D 精灵球捕捉演出引擎（单抽 / 十连同屏 / 演示台） ============
 * - 严格结果与动画分离：playCapture({ success, seed }) 在起手前即锁定终点指针位置与随机种子。
 * - 真实时间推进 (requestAnimationFrame) + 页面后台切回防爆闪/防跳帧保护。
 * - 独立状态机实例：支持单场特写演出，也支持 10 个以上同屏实例（十连捕捉）共用单帧调度。
 * - 纯 Canvas 2D 分层景深草地场景 + Web Audio 合成简短音画反馈 + 减弱震动/闪光无障碍支持。
 */
G.CaptureStage = (() => {
  const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;

  // ---------------- 集中可调整参数表 ----------------
  const DEFAULT_CONFIG = {
    durations: {
      buttonFade: 0.16,
      windup: 0.26,
      flight: 0.56,
      hitstop: 0.078,
      absorb: 0.94,
      fall: 0.68,
      gaugeIntro: 0.24,
      shake1: 0.68,
      pause1: 0.22,
      shake2: 0.80,
      pause2: 0.44,
      shake3: 0.84,
      suspense: 0.42,
      successLock: 0.24,
      successBurst: 1.32,
      failShake: 0.32,
      failBreak: 1.18
    },
    shakes: [
      { angle: 0.28, dx: 8, glow: 0.08, freq: 2.0 },
      { angle: 0.37, dx: 12, glow: 0.46, freq: 2.0 },
      { angle: 0.33, dx: 10, glow: 0.68, freq: 1.5 }
    ],
    gauge: {
      zoneStart: 0.60,
      zoneEnd: 0.78,
      safeMargin: 0.036
    },
    particles: {
      ambientMotes: 14,
      grassBlades: 24,
      trailMax: 16,
      hitSparks: 14,
      absorbDots: 18,
      absorbGhosts: 4,
      dustPuffs: 8,
      winStars: 16,
      winRibbons: 22,
      winGlitter: 14,
      failSparks: 14
    },
    colors: {
      skyTop: '#16353b',
      skyMid: '#245953',
      skyWarm: '#68a67d',
      meadowFar: '#2f6e53',
      meadowMid: '#3d885c',
      meadowNear: '#275942',
      sunbeam: 'rgba(254, 243, 199, 0.09)',
      energyCore: '#fef08a',
      energyCyan: '#67e8f9',
      energyGlow: 'rgba(103, 232, 249, 0.72)',
      pokeballTop: '#ef4444',
      pokeballHighlight: '#fca5a5',
      masterballTop: '#9333ea',
      masterballAccent: '#f472b6',
      ballBottom: '#f8fafc',
      ballBand: '#1e293b',
      gaugeBg: 'rgba(15, 23, 42, 0.84)',
      gaugeBorder: 'rgba(226, 232, 240, 0.38)',
      gaugeZone: '#ef4444',
      gaugeZoneGlow: 'rgba(239, 68, 68, 0.55)',
      pointer: '#fef08a',
      successGold: '#fde047',
      successMint: '#4ade80'
    }
  };

  // ---------------- 可复现伪随机数生成器 ----------------
  function mulberry32(seed) {
    let a = (Number(seed) || 12345) >>> 0;
    if (a === 0) a = 0x9e3779b9;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------------- 缓动与插值工具 ----------------
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOutQuint = t => 1 - Math.pow(1 - t, 5);
  const easeOutBack = (t, s = 1.65) => {
    const u = t - 1;
    return 1 + u * u * ((s + 1) * u + s);
  };

  function traceRoundRect(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  // Normalized cumulative distance S(u) in [0,1] for 0->100 wrapping gauge:
  // Speed starts at normal (v0), accelerates to fast (vPeak at uPeak), then smoothly decelerates to 0 at u=1.
  const GAUGE_U_PEAK = 0.34;
  const GAUGE_V0 = 0.95;
  const GAUGE_V_PEAK = 3.15;
  const GAUGE_AREA_A = GAUGE_U_PEAK * (GAUGE_V0 + (2 / 3) * (GAUGE_V_PEAK - GAUGE_V0));
  const GAUGE_AREA_B = (1 - GAUGE_U_PEAK) * GAUGE_V_PEAK * (8 / 15);
  const GAUGE_TOTAL_AREA = GAUGE_AREA_A + GAUGE_AREA_B;

  function gaugeSpeedStats(u) {
    const c = clamp(u, 0, 1);
    if (c <= GAUGE_U_PEAK) {
      const s = c / GAUGE_U_PEAK;
      const area = GAUGE_U_PEAK * (GAUGE_V0 * s + (GAUGE_V_PEAK - GAUGE_V0) * (s * s - (s * s * s) / 3));
      const speed = GAUGE_V0 + (GAUGE_V_PEAK - GAUGE_V0) * s * (2 - s);
      return { progress: area / GAUGE_TOTAL_AREA, speed };
    }
    const r = (c - GAUGE_U_PEAK) / (1 - GAUGE_U_PEAK);
    const r2 = r * r;
    const area = GAUGE_AREA_A + (1 - GAUGE_U_PEAK) * GAUGE_V_PEAK * (r - (2 / 3) * r2 * r + 0.2 * r2 * r2 * r);
    const oneMinus = 1 - r2;
    const speed = GAUGE_V_PEAK * oneMinus * oneMinus;
    return { progress: clamp(area / GAUGE_TOTAL_AREA, 0, 1), speed };
  }

  // Pre-plan deterministic 0->100 wrapping roll & particles from { success, seed } BEFORE frame 1.
  // Shared early parameters (arcSide, laps) are drawn BEFORE finalPos so win & lose share the exact same rhythm.
  function planTrajectory(success, seed, gaugeCfg = DEFAULT_CONFIG.gauge) {
    const rnd = mulberry32(seed);
    const { zoneStart, zoneEnd, safeMargin } = gaugeCfg;
    const arcSide = (rnd() > 0.5 ? 1 : -1) * (0.07 + rnd() * 0.04);
    const laps = 5 + (rnd() > 0.5 ? 1 : 0);

    let finalPos;
    if (success) {
      finalPos = lerp(zoneStart + safeMargin, zoneEnd - safeMargin, 0.18 + rnd() * 0.64);
    } else {
      const roll = rnd();
      if (roll < 0.38) {
        finalPos = clamp(zoneStart - (0.032 + rnd() * 0.075), 0.12, zoneStart - 0.028);
      } else if (roll < 0.68) {
        finalPos = clamp(zoneEnd + (0.032 + rnd() * 0.075), zoneEnd + 0.028, 0.91);
      } else {
        finalPos = 0.18 + rnd() * 0.32;
      }
    }

    const totalDist = laps + finalPos;
    const sampleAt = u => {
      if (u <= 0) return 0;
      if (u >= 1) return finalPos;
      const dist = gaugeSpeedStats(u).progress * totalDist;
      return dist - Math.floor(dist);
    };

    return { success: !!success, seed: (Number(seed) || 12345) >>> 0, finalPos, laps, totalDist, sampleAt, arcSide, rnd };
  }

  // ---------------- Web Audio 轻量合成音效 ----------------
  const CaptureAudio = (() => {
    let ctx = null;
    let muted = false;
    try { muted = localStorage.getItem('ps.capture.muted') === '1'; } catch {}

    function ensure() {
      if (muted) return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) {
        try { ctx = new AC(); } catch { return null; }
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }

    function unlock() { ensure(); }

    function setMuted(m) {
      muted = !!m;
      try { localStorage.setItem('ps.capture.muted', muted ? '1' : '0'); } catch {}
    }

    function tone(freq0, freq1, dur, type = 'sine', vol = 0.11, delay = 0) {
      const c = ensure();
      if (!c || c.state !== 'running') return;
      try {
        const t0 = c.currentTime + delay;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(40, freq0), t0);
        if (freq1 !== freq0) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq1), t0 + dur);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.018, dur * 0.25));
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      } catch {}
    }

    function play(kind, step = 0, gainScale = 1) {
      if (muted || gainScale <= 0) return;
      const v = clamp(gainScale, 0.15, 1);
      switch (kind) {
        case 'windup':
          tone(210, 165, 0.14, 'triangle', 0.07 * v);
          break;
        case 'throw':
          tone(260, 680, 0.22, 'sine', 0.10 * v);
          break;
        case 'hit':
          tone(520, 190, 0.11, 'triangle', 0.14 * v);
          tone(980, 1320, 0.09, 'sine', 0.09 * v, 0.02);
          break;
        case 'absorb':
          tone(740, 320, 0.45, 'sine', 0.09 * v);
          tone(1120, 480, 0.38, 'triangle', 0.06 * v, 0.08);
          break;
        case 'latch':
          tone(620, 920, 0.07, 'square', 0.07 * v);
          break;
        case 'bounce': {
          const att = step === 0 ? 1 : step === 1 ? 0.65 : 0.4;
          tone(185 - step * 18, 88, 0.09, 'triangle', 0.11 * att * v);
          break;
        }
        case 'shake':
          tone(250 + step * 32, 340 + step * 38, 0.13, 'sine', 0.09 * v);
          tone(330 + step * 28, 220 + step * 20, 0.14, 'triangle', 0.07 * v, 0.11);
          break;
        case 'suspense':
          tone(196, 185, 0.24, 'sine', 0.06 * v);
          break;
        case 'lock':
          tone(880, 1175, 0.09, 'triangle', 0.11 * v);
          tone(1318, 1760, 0.11, 'sine', 0.10 * v, 0.06);
          break;
        case 'success':
          tone(523.25, 523.25, 0.13, 'triangle', 0.11 * v, 0.00);
          tone(659.25, 659.25, 0.13, 'triangle', 0.11 * v, 0.10);
          tone(783.99, 783.99, 0.14, 'triangle', 0.12 * v, 0.20);
          tone(1046.5, 1046.5, 0.38, 'sine', 0.14 * v, 0.31);
          break;
        case 'fail-pop':
          tone(460, 160, 0.16, 'sawtooth', 0.08 * v);
          break;
        case 'fail':
          tone(392, 349.2, 0.16, 'triangle', 0.09 * v, 0.00);
          tone(329.6, 261.6, 0.26, 'sine', 0.09 * v, 0.15);
          break;
      }
    }

    return { unlock, play, setMuted, isMuted: () => muted };
  })();

  // ---------------- 减弱动态/闪光偏好 ----------------
  let userReduceMotion = false;
  try { userReduceMotion = localStorage.getItem('ps.capture.reduceMotion') === '1'; } catch {}
  function prefersReducedMotion() {
    if (userReduceMotion) return true;
    try { return !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches; } catch { return false; }
  }
  function setReduceMotion(on) {
    userReduceMotion = !!on;
    try { localStorage.setItem('ps.capture.reduceMotion', userReduceMotion ? '1' : '0'); } catch {}
  }

  // ---------------- 全局共享 rAF 调度器（支持十连同屏，切后台安全） ----------------
  const activeStages = new Set();
  let rafId = 0;
  let lastFrameTs = 0;

  function stepAll(now) {
    if (!activeStages.size) { rafId = 0; lastFrameTs = 0; return; }
    let dt = lastFrameTs ? (now - lastFrameTs) / 1000 : 1 / 60;
    lastFrameTs = now;
    // Clamp dt strictly so background tab switches or lag spikes never skip phases or flash-spam
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;
    for (const st of [...activeStages]) {
      if (st.destroyed) { activeStages.delete(st); continue; }
      st.tick(dt);
    }
    if (activeStages.size) rafId = requestAnimationFrame(stepAll);
    else { rafId = 0; lastFrameTs = 0; }
  }

  function ensureTicker() {
    if (!rafId && activeStages.size) {
      lastFrameTs = performance.now();
      rafId = requestAnimationFrame(stepAll);
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      lastFrameTs = performance.now();
    });
  }

  // ---------------- 单个 2D 捕捉舞台实例 ----------------
  function createStage(container, options = {}) {
    const cfg = {
      ...DEFAULT_CONFIG,
      ...(options.config || {}),
      durations: { ...DEFAULT_CONFIG.durations, ...(options.config?.durations || {}) },
      gauge: { ...DEFAULT_CONFIG.gauge, ...(options.config?.gauge || {}) },
      particles: { ...DEFAULT_CONFIG.particles, ...(options.config?.particles || {}) },
      colors: { ...DEFAULT_CONFIG.colors, ...(options.config?.colors || {}) }
    };

    const compact = !!options.compact;
    const audioGain = options.audioGain == null ? (compact ? 0.35 : 1) : options.audioGain;
    let dex = Number(options.dex) || 25;
    let shiny = !!options.shiny;
    let ballId = options.ballId === 'masterball' ? 'masterball' : 'pokeball';

    const canvas = document.createElement('canvas');
    canvas.className = 'capture-stage-canvas' + (compact ? ' compact' : '');
    container.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    // Offscreen scratch buffer for clean energy wrap / silhouette tinting without DOM spam or ctx.filter
    const spriteBuf = document.createElement('canvas');
    spriteBuf.width = 180;
    spriteBuf.height = 180;
    const sctx = spriteBuf.getContext('2d');

    let width = 360, height = 420, dpr = 1;
    function resize() {
      const rect = container.getBoundingClientRect();
      width = Math.max(150, Math.round(rect.width || (compact ? 200 : 420)));
      height = Math.max(170, Math.round(rect.height || (compact ? 220 : 440)));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
    }

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => resize());
      ro.observe(container);
    }

    // Pokémon PMD sprite animator
    let animator = null;
    function rebuildAnimator() {
      G.Sprites?.preload?.([dex], 2000, shiny);
      const sc = compact ? 1.05 : 1.7;
      animator = G.Sprites?.Animator ? new G.Sprites.Animator(dex, sc, shiny) : null;
      if (animator) animator.loop('Idle', 1);
    }
    rebuildAnimator();

    // State machine & deterministic scene state
    let phase = 'ready';
    let phaseT = 0;
    let sceneClock = 0;
    let currentSeed = Number(options.seed) || 20261203;
    let currentSuccess = true;
    let lastPlan = null;
    let resolvePlay = null;
    let completed = false;
    let shakeSoundPlayed = [false, false, false];
    let bounceSoundPlayed = [false, false];

    let ambientMotes = [];
    let grassBlades = [];
    let flightTrail = [];
    let fxParticles = [];
    let ribbons = [];
    let rings = [];

    function initEnvironment(seed) {
      const rnd = mulberry32((seed ^ 0x5bd1e995) >>> 0);
      const moteCount = compact ? 6 : cfg.particles.ambientMotes;
      const grassCount = compact ? 12 : cfg.particles.grassBlades;
      ambientMotes = Array.from({ length: moteCount }, () => ({
        x: rnd(),
        y: 0.12 + rnd() * 0.68,
        r: (compact ? 1.2 : 1.8) + rnd() * (compact ? 1.4 : 2.2),
        vx: (rnd() - 0.5) * 0.025,
        vy: -0.008 - rnd() * 0.014,
        phase: rnd() * Math.PI * 2,
        warm: rnd() > 0.35
      }));
      grassBlades = Array.from({ length: grassCount }, (_, i) => {
        const side = i % 2 === 0 ? -1 : 1;
        const spread = 0.08 + rnd() * 0.40;
        return {
          nx: 0.5 + side * spread,
          ny: 0.34 + rnd() * 0.34,
          h: (compact ? 7 : 11) + rnd() * (compact ? 6 : 10),
          lean: (rnd() - 0.5) * 0.35,
          phase: rnd() * Math.PI * 2,
          rustle: 0
        };
      });
    }
    initEnvironment(currentSeed);

    function buildPlan(success, seed) {
      return planTrajectory(success, seed, cfg.gauge);
    }

    function samplePointer(u) {
      if (!lastPlan) return 0;
      return lastPlan.sampleAt(u);
    }

    function spawnHitBurst(x, y, rnd, reduced) {
      const count = reduced ? 6 : (compact ? 8 : cfg.particles.hitSparks);
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
        const spd = (compact ? 48 : 84) + rnd() * (compact ? 38 : 68);
        fxParticles.push({
          kind: 'spark',
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0,
          maxLife: 0.28 + rnd() * 0.16,
          size: (compact ? 3 : 4.5) + rnd() * 3,
          color: i % 2 === 0 ? '#fef08a' : '#67e8f9'
        });
      }
      rings.push({ x, y, r0: 6, r1: compact ? 38 : 66, life: 0, maxLife: 0.34, color: '#fef08a', width: 3 });
      rings.push({ x, y, r0: 4, r1: compact ? 26 : 44, life: 0, maxLife: 0.26, color: '#67e8f9', width: 2 });
    }

    function spawnDust(x, y, scaleK, rnd) {
      const count = compact ? 4 : cfg.particles.dustPuffs;
      for (let i = 0; i < count; i++) {
        const dir = i % 2 === 0 ? -1 : 1;
        fxParticles.push({
          kind: 'dust',
          x: x + dir * (4 + rnd() * 10) * scaleK,
          y: y + (rnd() - 0.5) * 4,
          vx: dir * (18 + rnd() * 28) * scaleK,
          vy: -(8 + rnd() * 16) * scaleK,
          life: 0,
          maxLife: 0.32 + rnd() * 0.15,
          size: (compact ? 2.5 : 4) + rnd() * 2.5,
          color: 'rgba(217, 249, 157, 0.55)'
        });
      }
      for (const g of grassBlades) {
        const gx = g.nx * width, gy = g.ny * height;
        if (Math.hypot(gx - x, gy - y) < (compact ? 42 : 76)) g.rustle = 1 * scaleK;
      }
    }

    function spawnSuccessCelebration(ballX, ballY, rnd, reduced) {
      const starN = reduced ? 8 : (compact ? 9 : cfg.particles.winStars);
      for (let i = 0; i < starN; i++) {
        const ang = -Math.PI + (i / Math.max(1, starN - 1)) * Math.PI * 2;
        const spd = (compact ? 52 : 92) + rnd() * (compact ? 40 : 65);
        fxParticles.push({
          kind: 'star',
          x: ballX + Math.cos(ang) * 10,
          y: ballY + Math.sin(ang) * 8,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 22,
          gravity: 85,
          life: 0,
          maxLife: 0.65 + rnd() * 0.35,
          size: (compact ? 3.5 : 5.5) + rnd() * 3,
          color: ['#fde047', '#4ade80', '#38bdf8', '#f472b6'][i % 4]
        });
      }

      // Ribbons fountain from left/right flanks so they NEVER cover the central Poké Ball or result text!
      const ribN = reduced ? 8 : (compact ? 10 : cfg.particles.winRibbons);
      const palette = ['#fb7185', '#fde047', '#34d399', '#60a5fa', '#c084fc'];
      for (let i = 0; i < ribN; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const startX = ballX + side * ((compact ? 24 : 46) + rnd() * (compact ? 26 : 56));
        ribbons.push({
          x: startX,
          y: ballY - 6,
          vx: side * (16 + rnd() * 44),
          vy: -(compact ? 95 : 155) - rnd() * (compact ? 45 : 75),
          gravity: compact ? 135 : 210,
          drag: 1.8,
          rot: rnd() * Math.PI * 2,
          vrot: (rnd() - 0.5) * 7,
          swayPhase: rnd() * Math.PI * 2,
          w: compact ? 4 : 6.5,
          h: compact ? 7 : 11,
          life: -0.06 - (i % 4) * 0.025, // slight stagger
          maxLife: 1.18 + rnd() * 0.25,
          color: palette[i % palette.length]
        });
      }

      const glitN = reduced ? 6 : (compact ? 7 : cfg.particles.winGlitter);
      for (let i = 0; i < glitN; i++) {
        const ang = -Math.PI * 0.88 + rnd() * Math.PI * 0.76;
        const spd = (compact ? 42 : 76) + rnd() * 55;
        fxParticles.push({
          kind: 'glitter',
          x: ballX,
          y: ballY - 4,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 25,
          gravity: 130,
          life: -0.10,
          maxLife: 0.95 + rnd() * 0.3,
          size: compact ? 2.2 : 3.2,
          color: i % 2 === 0 ? '#fef08a' : '#a7f3d0'
        });
      }

      rings.push({ x: ballX, y: ballY + 8, r0: 8, r1: compact ? 56 : 98, life: 0, maxLife: 0.68, color: '#fde047', width: 3 });
      rings.push({ x: ballX, y: ballY + 8, r0: 6, r1: compact ? 40 : 72, life: -0.10, maxLife: 0.62, color: '#4ade80', width: 2 });
    }

    function spawnFailBurst(ballX, ballY, rnd, reduced) {
      const n = reduced ? 6 : (compact ? 8 : cfg.particles.failSparks);
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.3;
        const spd = (compact ? 45 : 78) + rnd() * 55;
        fxParticles.push({
          kind: 'spark',
          x: ballX,
          y: ballY,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 16,
          life: 0,
          maxLife: 0.36 + rnd() * 0.18,
          size: compact ? 3 : 4.5,
          color: i % 2 === 0 ? '#fda4af' : '#fef08a'
        });
      }
      rings.push({ x: ballX, y: ballY, r0: 6, r1: compact ? 42 : 74, life: 0, maxLife: 0.36, color: '#fda4af', width: 3 });
    }

    function resetState(seed = currentSeed) {
      currentSeed = (Number(seed) || 20261203) >>> 0;
      phase = 'ready';
      phaseT = 0;
      completed = false;
      flightTrail = [];
      fxParticles = [];
      ribbons = [];
      rings = [];
      shakeSoundPlayed = [false, false, false];
      bounceSoundPlayed = [false, false];
      initEnvironment(currentSeed);
      if (animator) animator.loop('Idle', 1);
      options.onStateChange?.(phase);
    }

    function enterPhase(next) {
      phase = next;
      phaseT = 0;
      const rnd = lastPlan ? lastPlan.rnd : Math.random;
      const reduced = prefersReducedMotion();
      const monPos = getMonRestPos();
      const groundPos = getBallGroundPos();

      if (next === 'windup') {
        CaptureAudio.play('windup', 0, audioGain);
      } else if (next === 'flight') {
        CaptureAudio.play('throw', 0, audioGain);
      } else if (next === 'hitstop') {
        CaptureAudio.play('hit', 0, audioGain);
        spawnHitBurst(monPos.x, monPos.y - (compact ? 14 : 24), rnd, reduced);
      } else if (next === 'absorb') {
        CaptureAudio.play('absorb', 0, audioGain);
      } else if (next === 'fall') {
        CaptureAudio.play('latch', 0, audioGain);
        rings.push({ x: monPos.x, y: monPos.y - (compact ? 18 : 30), r0: compact ? 24 : 40, r1: 4, life: 0, maxLife: 0.22, color: '#67e8f9', width: 2.5 });
      } else if (next === 'suspense') {
        CaptureAudio.play('suspense', 0, audioGain);
      } else if (next === 'successLock') {
        CaptureAudio.play('lock', 0, audioGain);
        rings.push({ x: groundPos.x, y: groundPos.y, r0: 4, r1: compact ? 26 : 42, life: 0, maxLife: 0.24, color: '#4ade80', width: 2.5 });
      } else if (next === 'successBurst') {
        CaptureAudio.play('success', 0, audioGain);
        spawnSuccessCelebration(groundPos.x, groundPos.y, rnd, reduced);
      } else if (next === 'failShake') {
        CaptureAudio.play('shake', 2, audioGain);
      } else if (next === 'failBreak') {
        CaptureAudio.play('fail-pop', 0, audioGain);
        CaptureAudio.play('fail', 0, audioGain);
        spawnFailBurst(groundPos.x, groundPos.y, rnd, reduced);
        if (animator) animator.loop('Idle', 1.25);
      } else if (next === 'done') {
        if (!completed) {
          completed = true;
          const payload = { success: currentSuccess, seed: currentSeed, finalPos: lastPlan?.finalPos ?? 0 };
          options.onComplete?.(payload);
          if (resolvePlay) {
            const r = resolvePlay;
            resolvePlay = null;
            r(payload);
          }
        }
      }
      options.onStateChange?.(phase);
    }

    function getMonRestPos() {
      return { x: width * 0.5, y: height * (compact ? 0.39 : 0.37) };
    }
    function getBallStartPos() {
      return { x: width * 0.5, y: height * (compact ? 0.84 : 0.83) };
    }
    function getBallGroundPos() {
      return { x: width * 0.5, y: height * (compact ? 0.56 : 0.55) };
    }
    function getGaugePos() {
      return {
        x: width * 0.5,
        y: height * (compact ? 0.75 : 0.73),
        w: Math.min(width * 0.76, compact ? 168 : 286),
        h: compact ? 11 : 15
      };
    }

    // Advance state machine in real seconds
    function updateState(dt) {
      const D = cfg.durations;
      phaseT += dt;
      switch (phase) {
        case 'ready':
          break;
        case 'windup':
          if (phaseT >= D.windup) enterPhase('flight');
          break;
        case 'flight': {
          const u = clamp(phaseT / D.flight, 0, 1);
          const pos = computeFlightBall(u);
          flightTrail.push({ x: pos.x, y: pos.y, r: pos.scale * (compact ? 5 : 8), life: 0, maxLife: 0.22 });
          if (flightTrail.length > cfg.particles.trailMax) flightTrail.shift();
          if (phaseT >= D.flight) enterPhase('hitstop');
          break;
        }
        case 'hitstop':
          if (phaseT >= D.hitstop) enterPhase('absorb');
          break;
        case 'absorb':
          if (phaseT >= D.absorb) enterPhase('fall');
          break;
        case 'fall': {
          const u = clamp(phaseT / D.fall, 0, 1);
          const gp = getBallGroundPos();
          const rnd = lastPlan ? lastPlan.rnd : Math.random;
          if (u >= 0.44 && !bounceSoundPlayed[0]) {
            bounceSoundPlayed[0] = true;
            CaptureAudio.play('bounce', 0, audioGain);
            spawnDust(gp.x, gp.y + (compact ? 7 : 12), 1, rnd);
          }
          if (u >= 0.76 && !bounceSoundPlayed[1]) {
            bounceSoundPlayed[1] = true;
            CaptureAudio.play('bounce', 1, audioGain);
            spawnDust(gp.x, gp.y + (compact ? 7 : 12), 0.55, rnd);
          }
          if (phaseT >= D.fall) enterPhase('gaugeIntro');
          break;
        }
        case 'gaugeIntro':
          if (phaseT >= D.gaugeIntro) enterPhase('shake1');
          break;
        case 'shake1':
          if (!shakeSoundPlayed[0] && phaseT >= 0.05) {
            shakeSoundPlayed[0] = true;
            CaptureAudio.play('shake', 0, audioGain);
          }
          if (phaseT >= D.shake1) enterPhase('pause1');
          break;
        case 'pause1':
          if (phaseT >= D.pause1) enterPhase('shake2');
          break;
        case 'shake2':
          if (!shakeSoundPlayed[1] && phaseT >= 0.05) {
            shakeSoundPlayed[1] = true;
            CaptureAudio.play('shake', 1, audioGain);
          }
          if (phaseT >= D.shake2) enterPhase('pause2');
          break;
        case 'pause2':
          if (phaseT >= D.pause2) enterPhase('shake3');
          break;
        case 'shake3':
          if (!shakeSoundPlayed[2] && phaseT >= 0.05) {
            shakeSoundPlayed[2] = true;
            CaptureAudio.play('shake', 2, audioGain);
          }
          if (phaseT >= D.shake3) enterPhase('suspense');
          break;
        case 'suspense':
          if (phaseT >= D.suspense) enterPhase(currentSuccess ? 'successLock' : 'failShake');
          break;
        case 'successLock':
          if (phaseT >= D.successLock) enterPhase('successBurst');
          break;
        case 'successBurst':
          if (phaseT >= D.successBurst) enterPhase('done');
          break;
        case 'failShake':
          if (phaseT >= D.failShake) enterPhase('failBreak');
          break;
        case 'failBreak': {
          const monPos = getMonRestPos();
          if (Math.abs(phaseT - 0.52) < dt && lastPlan) {
            spawnDust(monPos.x, monPos.y + 4, 0.8, lastPlan.rnd);
          }
          if (phaseT >= D.failBreak) enterPhase('done');
          break;
        }
        case 'done':
          break;
      }
    }

    function computeFlightBall(u) {
      const start = getBallStartPos();
      const target = getMonRestPos();
      const hitY = target.y - (compact ? 14 : 24);
      // Fast energetic launch with perspective slowdown near apex
      const prog = u < 0.65 ? easeOutCubic(u / 0.65) * 0.76 : 0.76 + easeInOutCubic((u - 0.65) / 0.35) * 0.24;
      const side = (lastPlan?.arcSide || 0.08) * width;
      const x = lerp(start.x, target.x, prog) + Math.sin(prog * Math.PI) * side;
      const arcLift = Math.sin(prog * Math.PI) * height * 0.14;
      const y = lerp(start.y, hitY, prog) - arcLift;
      const scale = lerp(1.18, 0.80, prog);
      const rot = prog * Math.PI * 3.6;
      return { x, y, scale, rot };
    }

    function computeFallBall(u) {
      const monPos = getMonRestPos();
      const topY = monPos.y - (compact ? 18 : 30);
      const ground = getBallGroundPos();
      let y = ground.y;
      let sx = 1, sy = 1;
      if (u < 0.44) {
        const k = u / 0.44;
        y = lerp(topY, ground.y, k * k);
        sy = 1 + k * 0.08;
        sx = 1 - k * 0.05;
      } else if (u < 0.50) {
        // First impact squash
        const k = (u - 0.44) / 0.06;
        const sq = Math.sin(k * Math.PI);
        sx = 1 + 0.19 * sq;
        sy = 1 - 0.17 * sq;
      } else if (u < 0.76) {
        // First bounce arc
        const k = (u - 0.50) / 0.26;
        y = ground.y - Math.sin(k * Math.PI) * (compact ? 22 : 36);
      } else if (u < 0.81) {
        const k = (u - 0.76) / 0.05;
        const sq = Math.sin(k * Math.PI);
        sx = 1 + 0.10 * sq;
        sy = 1 - 0.09 * sq;
      } else if (u < 0.94) {
        // Second small bounce
        const k = (u - 0.81) / 0.13;
        y = ground.y - Math.sin(k * Math.PI) * (compact ? 7 : 12);
      }
      return { x: ground.x, y, sx, sy };
    }

    function gaugeTimelineProgress() {
      const D = cfg.durations;
      const total = D.shake1 + D.pause1 + D.shake2 + D.pause2 + D.shake3 + D.suspense;
      let acc = 0;
      if (phase === 'gaugeIntro') return 0;
      if (phase === 'shake1') acc = phaseT;
      else if (phase === 'pause1') acc = D.shake1 + phaseT;
      else if (phase === 'shake2') acc = D.shake1 + D.pause1 + phaseT;
      else if (phase === 'pause2') acc = D.shake1 + D.pause1 + D.shake2 + phaseT;
      else if (phase === 'shake3') acc = D.shake1 + D.pause1 + D.shake2 + D.pause2 + phaseT;
      else if (phase === 'suspense') acc = D.shake1 + D.pause1 + D.shake2 + D.pause2 + D.shake3 + phaseT;
      else return 1;
      return clamp(acc / total, 0, 1);
    }

    function updateParticles(dt, quietFactor) {
      for (const m of ambientMotes) {
        m.x += m.vx * dt * quietFactor;
        m.y += m.vy * dt * quietFactor;
        if (m.y < 0.08) { m.y = 0.78; m.x = (m.x + 0.37) % 1; }
        if (m.x < 0.04) m.x = 0.96;
        if (m.x > 0.96) m.x = 0.04;
      }
      for (const g of grassBlades) {
        if (g.rustle > 0) g.rustle = Math.max(0, g.rustle - dt * 2.6);
      }
      for (let i = flightTrail.length - 1; i >= 0; i--) {
        flightTrail[i].life += dt;
        if (flightTrail[i].life >= flightTrail[i].maxLife) flightTrail.splice(i, 1);
      }
      for (let i = fxParticles.length - 1; i >= 0; i--) {
        const p = fxParticles[i];
        p.life += dt;
        if (p.life < 0) continue;
        if (p.life >= p.maxLife) { fxParticles.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.gravity) p.vy += p.gravity * dt;
      }
      for (let i = ribbons.length - 1; i >= 0; i--) {
        const r = ribbons[i];
        r.life += dt;
        if (r.life < 0) continue;
        if (r.life >= r.maxLife) { ribbons.splice(i, 1); continue; }
        r.vx *= Math.max(0, 1 - r.drag * dt);
        r.vy += r.gravity * dt;
        r.x += (r.vx + Math.sin(sceneClock * 5 + r.swayPhase) * 22) * dt;
        r.y += r.vy * dt;
        r.rot += r.vrot * dt;
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        rings[i].life += dt;
        if (rings[i].life >= rings[i].maxLife) rings.splice(i, 1);
      }
    }

    // ---------------- 绘制：景深林间草地背景 ----------------
    function drawBackground(dimFactor) {
      const C = cfg.colors;
      const sky = ctx.createLinearGradient(0, 0, 0, height * 0.62);
      sky.addColorStop(0, C.skyTop);
      sky.addColorStop(0.58, C.skyMid);
      sky.addColorStop(1, C.skyWarm);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Soft ambient sunbeams drifting slowly across the clearing
      ctx.save();
      const beamShift = Math.sin(sceneClock * 0.45) * width * 0.04;
      ctx.fillStyle = C.sunbeam;
      for (let i = 0; i < 3; i++) {
        const bx = width * (0.18 + i * 0.28) + beamShift;
        ctx.beginPath();
        ctx.moveTo(bx - width * 0.06, 0);
        ctx.lineTo(bx + width * 0.09, 0);
        ctx.lineTo(bx + width * 0.24, height * 0.68);
        ctx.lineTo(bx + width * 0.03, height * 0.68);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Distant soft forest silhouettes (depth layer 1)
      ctx.fillStyle = '#1b433d';
      const treeR = compact ? 22 : 38;
      for (let i = -1; i <= 6; i++) {
        const tx = (i / 5) * width;
        const ty = height * 0.30 + Math.sin(i * 1.9) * 8;
        ctx.beginPath();
        ctx.arc(tx, ty, treeR, Math.PI, 0);
        ctx.lineTo(tx + treeR, height * 0.5);
        ctx.lineTo(tx - treeR, height * 0.5);
        ctx.closePath();
        ctx.fill();
      }

      // Midground sunlit meadow hill + clearing patch
      const turfGrad = ctx.createLinearGradient(0, height * 0.30, 0, height);
      turfGrad.addColorStop(0, C.meadowMid);
      turfGrad.addColorStop(0.52, C.meadowFar);
      turfGrad.addColorStop(1, C.meadowNear);
      ctx.fillStyle = turfGrad;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.34);
      ctx.quadraticCurveTo(width * 0.5, height * 0.28, width, height * 0.35);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      // Soft sunlit clearing spot beneath Pokémon & Ball
      const spot = ctx.createRadialGradient(
        width * 0.5, height * 0.46, 8,
        width * 0.5, height * 0.48, width * 0.44
      );
      spot.addColorStop(0, 'rgba(217, 249, 157, 0.24)');
      spot.addColorStop(0.65, 'rgba(134, 239, 172, 0.07)');
      spot.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, height * 0.25, width, height * 0.62);

      // Gently swaying grass blades
      ctx.lineCap = 'round';
      for (const g of grassBlades) {
        const gx = g.nx * width, gy = g.ny * height;
        const sway = Math.sin(sceneClock * 1.9 + g.phase) * 2.6 + Math.sin(sceneClock * 14) * g.rustle * 6;
        ctx.strokeStyle = g.ny > 0.52 ? 'rgba(110, 231, 183, 0.42)' : 'rgba(167, 243, 208, 0.32)';
        ctx.lineWidth = compact ? 1.4 : 2;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + sway * 0.5, gy - g.h * 0.55, gx + g.lean * 8 + sway, gy - g.h);
        ctx.stroke();
      }

      // Floating forest light motes
      for (const m of ambientMotes) {
        const pulse = (0.45 + 0.55 * Math.sin(sceneClock * 2.4 + m.phase)) * (1 - dimFactor * 0.65);
        ctx.fillStyle = m.warm ? `rgba(254, 240, 138, ${0.46 * pulse})` : `rgba(165, 243, 252, ${0.42 * pulse})`;
        ctx.beginPath();
        ctx.arc(m.x * width, m.y * height, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Suspense / vignette subtle dimming
      if (dimFactor > 0.005) {
        const vig = ctx.createRadialGradient(
          width * 0.5, height * 0.55, width * 0.10,
          width * 0.5, height * 0.55, width * 0.72
        );
        vig.addColorStop(0, `rgba(8, 15, 28, ${dimFactor * 0.15})`);
        vig.addColorStop(1, `rgba(6, 11, 22, ${dimFactor * 0.68})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, width, height);
      }
    }

    function drawShadow(x, y, rx, ry, alpha = 0.34) {
      if (alpha <= 0.01 || rx <= 0.5) return;
      ctx.save();
      ctx.fillStyle = `rgba(10, 22, 18, ${clamp(alpha, 0, 0.65)})`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, Math.max(2, ry), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // ---------------- 绘制：宝可梦（含能量包裹/轮廓拉伸/残影/挣脱） ----------------
    function drawPokemonStamp(x, y, scaleX, scaleY, rot, energyMix, alpha, tintColor) {
      if (alpha <= 0.01) return;
      const bw = spriteBuf.width, bh = spriteBuf.height;
      sctx.clearRect(0, 0, bw, bh);
      sctx.imageSmoothingEnabled = false;
      const anchorX = bw * 0.5, anchorY = bh * 0.74;

      if (animator) {
        animator.draw(sctx, anchorX, anchorY, { flash: energyMix > 0.52, softFlash: energyMix > 0.12 && energyMix <= 0.52 });
      } else {
        sctx.fillStyle = '#fde047';
        sctx.beginPath();
        sctx.arc(anchorX, anchorY - 22, 18, 0, Math.PI * 2);
        sctx.fill();
      }

      if (energyMix > 0.02) {
        sctx.save();
        sctx.globalCompositeOperation = 'source-atop';
        sctx.fillStyle = tintColor || `rgba(103, 232, 249, ${clamp(energyMix * 0.92, 0, 0.95)})`;
        sctx.fillRect(0, 0, bw, bh);
        sctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(x, y);
      if (rot) ctx.rotate(rot);
      ctx.scale(scaleX, scaleY);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spriteBuf, -anchorX, -anchorY);
      ctx.restore();
    }

    function renderPokemon() {
      const rest = getMonRestPos();
      const D = cfg.durations;
      const shadowRx = compact ? 18 : 30;
      const shadowRy = compact ? 5 : 8;

      if (phase === 'ready' || phase === 'windup' || phase === 'flight') {
        const bob = Math.sin(sceneClock * 2.8) * (compact ? 1.2 : 2);
        drawShadow(rest.x, rest.y + 4, shadowRx, shadowRy, 0.34);
        drawPokemonStamp(rest.x, rest.y + bob, 1, 1, 0, 0, 1);
        return;
      }

      if (phase === 'hitstop') {
        drawShadow(rest.x, rest.y + 4, shadowRx * 0.92, shadowRy, 0.30);
        drawPokemonStamp(rest.x + (compact ? 2 : 4), rest.y - 3, 1.08, 0.92, 0.05, 0.55, 1, 'rgba(254, 240, 138, 0.72)');
        return;
      }

      if (phase === 'absorb') {
        const u = clamp(phaseT / D.absorb, 0, 1);
        const ballApex = { x: rest.x, y: rest.y - (compact ? 20 : 32) };

        // Curved suction Bézier control point
        const ctrlX = rest.x + (lastPlan?.arcSide || 0.08) * width * 0.85;
        const ctrlY = rest.y - (compact ? 38 : 64);
        const posAt = s => {
          const inv = 1 - s;
          return {
            x: inv * inv * rest.x + 2 * inv * s * ctrlX + s * s * ballApex.x,
            y: inv * inv * rest.y + 2 * inv * s * ctrlY + s * s * ballApex.y
          };
        };

        if (u < 0.88) {
          // 0..0.24 energy wrap -> 0.24..0.52 stretch -> 0.52..0.88 curved suction into ball
          const moveU = clamp((u - 0.20) / 0.66, 0, 1);
          const curvedS = easeInOutCubic(moveU);
          const cur = posAt(curvedS);
          const shrink = u < 0.25 ? 1 : Math.max(0.05, 1 - easeInOutCubic((u - 0.25) / 0.62));
          const stretch = u > 0.18 && u < 0.78 ? 1 + Math.sin(((u - 0.18) / 0.60) * Math.PI) * 0.34 : 1;
          const rot = Math.sin(curvedS * Math.PI) * 0.28;
          const energyMix = clamp(u / 0.30, 0, 1);

          drawShadow(rest.x, rest.y + 4, shadowRx * shrink, shadowRy * shrink, 0.32 * shrink);

          // Glowing energy aura outline before full shrink
          if (u < 0.58) {
            const auraR = (compact ? 18 : 30) * shrink;
            const g = ctx.createRadialGradient(cur.x, cur.y - auraR * 0.6, 2, cur.x, cur.y - auraR * 0.6, auraR * 1.45);
            g.addColorStop(0, 'rgba(254, 240, 138, 0.45)');
            g.addColorStop(0.55, 'rgba(103, 232, 249, 0.28)');
            g.addColorStop(1, 'rgba(103, 232, 249, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(cur.x, cur.y - auraR * 0.6, auraR * 1.45, 0, Math.PI * 2);
            ctx.fill();
          }

          // Trailing curved afterimages during suction
          if (u > 0.26) {
            const ghosts = compact ? 2 : cfg.particles.absorbGhosts;
            for (let gIdx = ghosts; gIdx >= 1; gIdx--) {
              const backS = clamp(curvedS - gIdx * 0.085, 0, 1);
              const gp = posAt(backS);
              const gs = shrink * (1 + gIdx * 0.08);
              drawPokemonStamp(gp.x, gp.y, gs * 0.86, gs * stretch, rot * 0.8, 1, 0.18 / gIdx, 'rgba(103, 232, 249, 0.92)');
            }
          }

          // Spiraling suction streamlines & energy motes
          const streamN = compact ? 8 : cfg.particles.absorbDots;
          ctx.save();
          for (let i = 0; i < streamN; i++) {
            const st = ((u * 2.2 + i / streamN) % 1);
            const ang = i * 1.37 + st * 4.5;
            const rad = (1 - st) * (compact ? 28 : 48);
            const sx = lerp(cur.x + Math.cos(ang) * rad, ballApex.x, st * st);
            const sy = lerp(cur.y - 12 + Math.sin(ang) * rad * 0.65, ballApex.y, st * st);
            ctx.fillStyle = i % 2 === 0 ? `rgba(254, 240, 138, ${0.75 * (1 - st * 0.4)})` : `rgba(103, 232, 249, ${0.75 * (1 - st * 0.4)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, (compact ? 1.5 : 2.3) * (1 - st * 0.4), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();

          drawPokemonStamp(
            cur.x,
            cur.y,
            shrink * (1 / Math.sqrt(stretch)),
            shrink * stretch,
            rot,
            energyMix,
            1,
            u > 0.36 ? 'rgba(165, 243, 252, 0.96)' : 'rgba(254, 249, 195, 0.76)'
          );
        }
        return;
      }

      // After capture succeeds: Pokémon materializes happily & plays its live Idle animation!
      if ((phase === 'successBurst' && phaseT >= D.successBurst * 0.44) || (phase === 'done' && currentSuccess)) {
        if (phase === 'done') {
          const bob = Math.sin(sceneClock * 2.9) * (compact ? 1.3 : 2.1);
          drawShadow(rest.x, rest.y + 4, shadowRx, shadowRy, 0.35);
          drawPokemonStamp(rest.x, rest.y + bob, 1, 1, 0, 0, 1);
          return;
        }
        const u = clamp((phaseT - D.successBurst * 0.44) / (D.successBurst * 0.56), 0, 1);
        const pop = easeOutBack(clamp(u / 0.65, 0, 1), 1.5);
        const sc = lerp(0.28, 1, pop);
        const hop = u < 0.65 ? Math.sin((u / 0.65) * Math.PI) * (compact ? 10 : 18) : 0;
        const emix = clamp(1 - u * 1.8, 0, 1);
        drawShadow(rest.x, rest.y + 4, shadowRx * clamp(sc, 0.3, 1.05), shadowRy, 0.34);
        drawPokemonStamp(rest.x, rest.y - hop, sc, sc, 0, emix, 1, 'rgba(134, 239, 172, 0.82)');
        return;
      }

      if (phase === 'failBreak' || (phase === 'done' && !currentSuccess)) {
        const ground = getBallGroundPos();
        if (phase === 'done') {
          const bob = Math.sin(sceneClock * 3.1) * (compact ? 1.4 : 2.2);
          drawShadow(rest.x, rest.y + 4, shadowRx, shadowRy, 0.34);
          drawPokemonStamp(rest.x, rest.y + bob, 1, 1, 0, 0, 1);
          return;
        }
        const u = clamp(phaseT / D.failBreak, 0, 1);
        let px = rest.x, py = rest.y, sx = 1, sy = 1, emix = 0;
        if (u < 0.46) {
          const k = easeOutCubic(u / 0.46);
          px = lerp(ground.x, rest.x, k);
          py = lerp(ground.y, rest.y, k) - Math.sin(k * Math.PI) * (compact ? 24 : 42);
          const sc = lerp(0.22, 1.08, k);
          sx = sc; sy = sc;
          emix = 1 - k;
        } else if (u < 0.74) {
          // Cute break-free proud hop!
          const k = (u - 0.46) / 0.28;
          py = rest.y - Math.sin(k * Math.PI) * (compact ? 10 : 18);
          sx = 1 - Math.sin(k * Math.PI) * 0.06;
          sy = 1 + Math.sin(k * Math.PI) * 0.08;
        }
        drawShadow(px, rest.y + 4, shadowRx * clamp(sx, 0.3, 1.1), shadowRy, 0.32);
        drawPokemonStamp(px, py, sx, sy, 0, emix, 1, 'rgba(254, 240, 138, 0.85)');
      }
    }

    // ---------------- 绘制：精致 2D 精灵球 / 大师球 ----------------
    function drawPokeball(x, y, radius, opts = {}) {
      const C = cfg.colors;
      const isMaster = ballId === 'masterball';
      const rot = opts.rot || 0;
      const sx = opts.sx || 1;
      const sy = opts.sy || 1;
      const openAmt = opts.open || 0; // 0..1 lid open
      const seamGlow = opts.seamGlow || 0;
      const buttonLit = opts.buttonLit || 0;
      const auraGlow = opts.auraGlow || 0;

      ctx.save();
      ctx.translate(x, y);

      if (auraGlow > 0.01) {
        const g = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, radius * 2.3);
        g.addColorStop(0, `rgba(253, 224, 71, ${0.42 * auraGlow})`);
        g.addColorStop(0.55, `rgba(74, 222, 128, ${0.22 * auraGlow})`);
        g.addColorStop(1, 'rgba(74, 222, 128, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.rotate(rot);
      ctx.scale(sx, sy);

      // Internal glowing core when open (absorb / break-free)
      if (openAmt > 0.02) {
        const coreR = radius * (0.9 + openAmt * 0.55);
        const cg = ctx.createRadialGradient(0, 2, 1, 0, 2, coreR);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.45, C.energyCore);
        cg.addColorStop(0.8, C.energyCyan);
        cg.addColorStop(1, 'rgba(103, 232, 249, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 2, coreR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bottom white hemisphere
      ctx.fillStyle = C.ballBottom;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI);
      ctx.closePath();
      ctx.fill();

      // Subtle bottom shading
      ctx.fillStyle = 'rgba(148, 163, 184, 0.32)';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.92, 0.22, Math.PI - 0.22);
      ctx.fill();

      // Top red/purple hemisphere (tilts upward if openAmt > 0)
      ctx.save();
      if (openAmt > 0.01) {
        ctx.translate(-radius * 0.72, 0);
        ctx.rotate(-openAmt * 0.95);
        ctx.translate(radius * 0.72, -openAmt * radius * 0.22);
      }
      ctx.fillStyle = isMaster ? C.masterballTop : C.pokeballTop;
      ctx.beginPath();
      ctx.arc(0, 0, radius, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();

      if (isMaster) {
        ctx.fillStyle = C.masterballAccent;
        ctx.beginPath();
        ctx.arc(-radius * 0.45, -radius * 0.48, radius * 0.24, 0, Math.PI * 2);
        ctx.arc(radius * 0.45, -radius * 0.48, radius * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }

      // Specular glossy highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.ellipse(-radius * 0.32, -radius * 0.46, radius * 0.28, radius * 0.14, -0.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = C.ballBand;
      ctx.lineWidth = Math.max(1.5, radius * 0.14);
      ctx.beginPath();
      ctx.arc(0, 0, radius, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Outer rim on bottom half + center band
      ctx.strokeStyle = C.ballBand;
      ctx.lineWidth = Math.max(1.5, radius * 0.14);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI);
      ctx.stroke();

      if (openAmt < 0.35) {
        ctx.beginPath();
        ctx.moveTo(-radius, 0);
        ctx.lineTo(radius, 0);
        ctx.stroke();
      }

      // Seam leaking energy light (Shake 2, Shake 3, Fail shudder)
      if (seamGlow > 0.02) {
        ctx.save();
        ctx.strokeStyle = `rgba(254, 240, 138, ${clamp(seamGlow, 0, 1)})`;
        ctx.lineWidth = Math.max(2, radius * 0.20);
        ctx.beginPath();
        ctx.moveTo(-radius * 0.92, 0);
        ctx.lineTo(radius * 0.92, 0);
        ctx.stroke();
        ctx.restore();
      }

      // Center latch button
      if (openAmt < 0.5) {
        const btnR = radius * 0.30;
        ctx.fillStyle = C.ballBand;
        ctx.beginPath();
        ctx.arc(0, 0, btnR * 1.32, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = buttonLit > 0.05
          ? (buttonLit > 0.6 ? '#86efac' : '#fde047')
          : '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, btnR * 0.88, 0, Math.PI * 2);
        ctx.fill();

        if (buttonLit > 0.05) {
          const bg = ctx.createRadialGradient(0, 0, 1, 0, 0, btnR * 2.6);
          bg.addColorStop(0, `rgba(134, 239, 172, ${0.85 * buttonLit})`);
          bg.addColorStop(1, 'rgba(134, 239, 172, 0)');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(0, 0, btnR * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    function renderBall() {
      const baseR = compact ? 11 : 17;
      const start = getBallStartPos();
      const monPos = getMonRestPos();
      const ground = getBallGroundPos();
      const D = cfg.durations;

      // Flight arc trail
      if (flightTrail.length > 1) {
        for (const tr of flightTrail) {
          const a = 1 - tr.life / tr.maxLife;
          ctx.fillStyle = ballId === 'masterball'
            ? `rgba(232, 121, 249, ${0.34 * a})`
            : `rgba(254, 240, 138, ${0.36 * a})`;
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, tr.r * a, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (phase === 'ready') {
        const bob = Math.sin(sceneClock * 3.2) * 2;
        drawShadow(start.x, start.y + baseR * 1.15, baseR * 1.15, baseR * 0.34, 0.34);
        drawPokeball(start.x, start.y + bob, baseR * 1.15, {});
        return;
      }

      if (phase === 'windup') {
        const u = easeInOutCubic(clamp(phaseT / D.windup, 0, 1));
        const wy = start.y + u * (compact ? 8 : 14);
        drawShadow(start.x, start.y + baseR * 1.2, baseR * (1.15 + u * 0.12), baseR * 0.34, 0.38);
        drawPokeball(start.x, wy, baseR * 1.16, { sx: 1 + u * 0.12, sy: 1 - u * 0.10, rot: -u * 0.32 });
        return;
      }

      if (phase === 'flight') {
        const b = computeFlightBall(clamp(phaseT / D.flight, 0, 1));
        drawPokeball(b.x, b.y, baseR * b.scale, { rot: b.rot });
        return;
      }

      if (phase === 'hitstop') {
        const hitY = monPos.y - (compact ? 14 : 24);
        drawPokeball(monPos.x, hitY, baseR * 0.85, { sx: 1.24, sy: 0.80, rot: 0.2, seamGlow: 0.7 });
        return;
      }

      if (phase === 'absorb') {
        const u = clamp(phaseT / D.absorb, 0, 1);
        const apexY = monPos.y - (compact ? 20 : 32);
        const open = u < 0.16 ? easeOutCubic(u / 0.16) : u < 0.84 ? 1 : 1 - easeInOutCubic((u - 0.84) / 0.16);
        const latchGlow = u > 0.84 ? Math.sin(((u - 0.84) / 0.16) * Math.PI) : 0;

        // Soft energy cone from open ball toward Pokémon
        if (open > 0.15 && u < 0.82) {
          ctx.save();
          const cone = ctx.createLinearGradient(monPos.x, apexY, monPos.x, monPos.y + 12);
          cone.addColorStop(0, `rgba(103, 232, 249, ${0.42 * open})`);
          cone.addColorStop(1, 'rgba(254, 240, 138, 0.03)');
          ctx.fillStyle = cone;
          ctx.beginPath();
          ctx.moveTo(monPos.x - 8, apexY);
          ctx.lineTo(monPos.x + 8, apexY);
          ctx.lineTo(monPos.x + (compact ? 24 : 38), monPos.y + 10);
          ctx.lineTo(monPos.x - (compact ? 24 : 38), monPos.y + 10);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        drawPokeball(monPos.x, apexY, baseR * 0.92, { open, buttonLit: latchGlow, seamGlow: latchGlow * 0.6 });
        return;
      }

      if (phase === 'fall') {
        const b = computeFallBall(clamp(phaseT / D.fall, 0, 1));
        const hRatio = clamp((ground.y - b.y) / (compact ? 70 : 115), 0, 1);
        drawShadow(ground.x, ground.y + baseR * 0.92, baseR * (1.05 - hRatio * 0.55), baseR * 0.32, 0.38 * (1 - hRatio * 0.65));
        drawPokeball(b.x, b.y, baseR, { sx: b.sx, sy: b.sy });
        return;
      }

      if (phase === 'gaugeIntro' || phase === 'pause1' || phase === 'pause2' || phase === 'suspense') {
        const seam = phase === 'pause2' ? 0.16 : phase === 'suspense' ? 0.25 + 0.15 * Math.sin(phaseT * 14) : 0;
        drawShadow(ground.x, ground.y + baseR * 0.92, baseR * 1.05, baseR * 0.32, 0.40);
        drawPokeball(ground.x, ground.y, baseR, { seamGlow: seam });
        return;
      }

      if (phase === 'shake1' || phase === 'shake2' || phase === 'shake3') {
        const idx = phase === 'shake1' ? 0 : phase === 'shake2' ? 1 : 2;
        const spec = cfg.shakes[idx];
        const dur = idx === 0 ? D.shake1 : idx === 1 ? D.shake2 : D.shake3;
        const u = clamp(phaseT / dur, 0, 1);
        const env = Math.sin(u * Math.PI) * (1 - u * 0.25);
        const wave = Math.sin(u * Math.PI * 2 * spec.freq);
        const dx = wave * spec.dx * (compact ? 0.6 : 1) * env;
        const rot = wave * spec.angle * env;
        const lift = Math.abs(wave) * 2.5 * env;

        drawShadow(ground.x + dx * 0.82, ground.y + baseR * 0.92, baseR * (1.05 + Math.abs(wave) * 0.08 * env), baseR * 0.32, 0.40);
        // Pivot around bottom contact point so tilt feels weighty and natural
        drawPokeball(ground.x + dx, ground.y - lift, baseR, { rot, seamGlow: spec.glow * env });
        return;
      }

      if (phase === 'successLock' || phase === 'successBurst' || (phase === 'done' && currentSuccess)) {
        const aura = phase === 'successLock'
          ? easeOutCubic(clamp(phaseT / D.successLock, 0, 1))
          : 0.72 + 0.22 * Math.sin(sceneClock * 3.5);
        // Gently slide the glowing Poké Ball slightly forward-right once the Pokémon returns to idle on stage
        let shiftT = 0;
        if (phase === 'done') shiftT = 1;
        else if (phase === 'successBurst' && phaseT > D.successBurst * 0.40) {
          shiftT = easeInOutCubic(clamp((phaseT - D.successBurst * 0.40) / (D.successBurst * 0.45), 0, 1));
        }
        const bx = lerp(ground.x, ground.x + (compact ? 22 : 38), shiftT);
        const by = lerp(ground.y, ground.y + (compact ? 3 : 6), shiftT);
        const br = baseR * lerp(1, 0.84, shiftT);
        drawShadow(bx, by + br * 0.92, br * 1.05, br * 0.32, 0.42);
        drawPokeball(bx, by, br, { buttonLit: 1, auraGlow: aura });
        return;
      }

      if (phase === 'failShake') {
        const u = clamp(phaseT / D.failShake, 0, 1);
        const shudder = Math.sin(u * Math.PI * 9) * (compact ? 4 : 7) * u;
        drawShadow(ground.x + shudder * 0.6, ground.y + baseR * 0.92, baseR * 1.08, baseR * 0.32, 0.38);
        drawPokeball(ground.x + shudder, ground.y, baseR, {
          rot: shudder * 0.04,
          sx: 1 + u * 0.08,
          sy: 1 - u * 0.06,
          seamGlow: 0.45 + u * 0.55
        });
        return;
      }

      if (phase === 'failBreak') {
        const u = clamp(phaseT / D.failBreak, 0, 1);
        if (u < 0.55) {
          const a = 1 - u / 0.55;
          ctx.save();
          ctx.globalAlpha = a;
          drawPokeball(ground.x, ground.y + u * 8, baseR, { open: Math.min(1, u * 4.5), seamGlow: a });
          ctx.restore();
        }
      }
    }

    // ---------------- 绘制：场景融合捕捉指示条 ----------------
    function renderGauge() {
      const showPhases = ['gaugeIntro', 'shake1', 'pause1', 'shake2', 'pause2', 'shake3', 'suspense', 'successLock', 'successBurst', 'failShake', 'failBreak', 'done'];
      if (!showPhases.includes(phase)) return;

      const Gpos = getGaugePos();
      const C = cfg.colors;
      const D = cfg.durations;
      let alpha = 1;
      let yOff = 0;
      if (phase === 'gaugeIntro') {
        const k = easeOutCubic(clamp(phaseT / D.gaugeIntro, 0, 1));
        alpha = k;
        yOff = (1 - k) * 8;
      } else if (phase === 'failBreak' || (phase === 'done' && !currentSuccess)) {
        const fadeU = phase === 'done' ? 1 : clamp((phaseT - 0.35) / 0.55, 0, 1);
        alpha = 1 - fadeU * 0.65;
      }

      const x0 = Gpos.x - Gpos.w * 0.5;
      const y0 = Gpos.y - Gpos.h * 0.5 + yOff;
      const r = Gpos.h * 0.5;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Dark translucent capsule backdrop
      ctx.fillStyle = C.gaugeBg;
      ctx.beginPath();
      traceRoundRect(ctx, x0 - 4, y0 - 4, Gpos.w + 8, Gpos.h + 8, r + 4);
      ctx.fill();
      ctx.strokeStyle = C.gaugeBorder;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Inner track
      ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
      ctx.beginPath();
      traceRoundRect(ctx, x0, y0, Gpos.w, Gpos.h, r);
      ctx.fill();

      // Explicit Red Success Zone
      const zx = x0 + cfg.gauge.zoneStart * Gpos.w;
      const zw = (cfg.gauge.zoneEnd - cfg.gauge.zoneStart) * Gpos.w;
      const lockedWin = phase === 'successLock' || phase === 'successBurst' || (phase === 'done' && currentSuccess);

      ctx.fillStyle = lockedWin ? '#f87171' : C.gaugeZone;
      ctx.fillRect(zx, y0 + 1, zw, Gpos.h - 2);

      // Soft glow on target zone
      ctx.fillStyle = lockedWin ? 'rgba(253, 224, 71, 0.38)' : 'rgba(252, 165, 165, 0.24)';
      ctx.fillRect(zx, y0 + 1, zw, (Gpos.h - 2) * 0.45);

      // Zone boundary ticks
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(zx, y0 - 2); ctx.lineTo(zx, y0 + Gpos.h + 2);
      ctx.moveTo(zx + zw, y0 - 2); ctx.lineTo(zx + zw, y0 + Gpos.h + 2);
      ctx.stroke();

      // Subtle ruler ticks along gauge
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
      ctx.lineWidth = 1;
      for (let t = 1; t < 10; t++) {
        const tx = x0 + (t / 10) * Gpos.w;
        ctx.beginPath();
        ctx.moveTo(tx, y0 + Gpos.h - 3.5);
        ctx.lineTo(tx, y0 + Gpos.h);
        ctx.stroke();
      }

      // Pointer position: unidirectional 0->100 wrapping roll (normal -> fast -> slow stop)
      const gProg = gaugeTimelineProgress();
      const ptrNorm = samplePointer(gProg);
      const px = x0 + ptrNorm * Gpos.w;

      // Subtle motion streak behind pointer proportional to instantaneous speed during active sweep
      if (gProg > 0 && gProg < 0.98 && !lockedWin && phase !== 'failShake' && phase !== 'failBreak') {
        const spd = gaugeSpeedStats(gProg).speed;
        const tailW = Math.min(px - x0, spd * (compact ? 6 : 11));
        if (tailW > 1.5) {
          const tg = ctx.createLinearGradient(px - tailW, 0, px, 0);
          tg.addColorStop(0, 'rgba(254, 240, 138, 0)');
          tg.addColorStop(1, 'rgba(254, 240, 138, 0.48)');
          ctx.fillStyle = tg;
          ctx.fillRect(px - tailW, y0 + 1, tailW, Gpos.h - 2);
        }
      }

      // Pointer glow & diamond needle
      const ptrColor = lockedWin ? '#4ade80' : (phase === 'failShake' || phase === 'failBreak') ? '#fda4af' : C.pointer;
      ctx.fillStyle = ptrColor;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      const tri = compact ? 4.5 : 6;
      ctx.moveTo(px, y0 + 1);
      ctx.lineTo(px - tri, y0 - tri - 1);
      ctx.lineTo(px + tri, y0 - tri - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillRect(px - 1.3, y0, 2.6, Gpos.h);
      ctx.restore();
    }

    // ---------------- 绘制：光环、粒子、彩带与结果标语 ----------------
    function renderFXAndBanner() {
      for (const rg of rings) {
        if (rg.life < 0) continue;
        const u = clamp(rg.life / rg.maxLife, 0, 1);
        const rad = lerp(rg.r0, rg.r1, easeOutCubic(u));
        ctx.save();
        ctx.globalAlpha = (1 - u) * 0.85;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = rg.width * (1 - u * 0.5);
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, Math.max(1, rad), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Ribbons (drawn behind result banner and away from central ball)
      for (const rb of ribbons) {
        if (rb.life < 0) continue;
        const u = clamp(rb.life / rb.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = u > 0.75 ? (1 - u) / 0.25 : 0.92;
        ctx.translate(rb.x, rb.y);
        ctx.rotate(rb.rot);
        ctx.scale(Math.cos(rb.life * 8 + rb.swayPhase), 1);
        ctx.fillStyle = rb.color;
        ctx.fillRect(-rb.w * 0.5, -rb.h * 0.5, rb.w, rb.h);
        ctx.restore();
      }

      for (const p of fxParticles) {
        if (p.life < 0) continue;
        const u = clamp(p.life / p.maxLife, 0, 1);
        const a = 1 - u;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        if (p.kind === 'star') {
          const s = p.size * (1 - u * 0.35);
          ctx.translate(p.x, p.y);
          ctx.rotate(u * 2.2);
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const rr = k % 2 === 0 ? s : s * 0.38;
            const ang = (k * Math.PI) / 4;
            if (k === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
            else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.8, p.size * (p.kind === 'dust' ? 0.7 + u * 0.7 : 1 - u * 0.4)), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Result text banner (Success vs Fail)
      const showSuccessText = phase === 'successBurst' || (phase === 'done' && currentSuccess);
      const showFailText = (phase === 'failBreak' && phaseT > 0.28) || (phase === 'done' && !currentSuccess);
      if (showSuccessText || showFailText) {
        const rawT = showSuccessText ? phaseT : (phase === 'done' ? 1 : phaseT - 0.28);
        const pop = phase === 'done' && rawT > 0.4 ? 1 : easeOutBack(clamp(rawT / 0.34, 0, 1), 1.85);
        const bannerY = height * (compact ? 0.15 : 0.14);
        const text = showSuccessText
          ? L('¡Capturado!', 'Caught!', '捕捉成功！')
          : L('¡Casi lo logras!', 'So close!', '差一点就成功了！');

        ctx.save();
        ctx.translate(width * 0.5, bannerY);
        ctx.scale(pop, pop);
        ctx.font = `900 ${compact ? 14 : 22}px system-ui, "Microsoft YaHei", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Crisp dark outline + warm fill
        ctx.lineWidth = compact ? 3.5 : 5;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.strokeText(text, 0, 0);
        ctx.fillStyle = showSuccessText ? '#fde047' : '#fecdd3';
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
    }

    // ---------------- 主帧推进与渲染 ----------------
    function tick(dt) {
      if (inst.destroyed) return;
      sceneClock += dt;
      const freezeAnim = phase === 'hitstop';
      if (!freezeAnim && animator) animator.update(dt);

      const quietFactor = phase === 'suspense' ? 0.18 : (phase === 'pause2' ? 0.45 : 1);
      if (!freezeAnim) updateParticles(dt, quietFactor);
      updateState(dt);
      drawFrame();
    }

    function drawFrame() {
      if (width <= 0 || height <= 0) resize();
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Subtle camera focus during suspense & micro-shake on impact
      const reduced = prefersReducedMotion();
      const ground = getBallGroundPos();
      let zoom = 1;
      if (phase === 'suspense') {
        zoom = 1 + easeOutCubic(clamp(phaseT / cfg.durations.suspense, 0, 1)) * 0.048;
      } else if (phase === 'successLock') {
        zoom = 1.048 - easeOutCubic(clamp(phaseT / cfg.durations.successLock, 0, 1)) * 0.048;
      }

      let shakeX = 0, shakeY = 0;
      if (!reduced && (phase === 'hitstop' || (phase === 'absorb' && phaseT < 0.09))) {
        const mag = compact ? 1.8 : 3.4;
        shakeX = Math.sin(sceneClock * 95) * mag;
        shakeY = Math.cos(sceneClock * 82) * mag * 0.7;
      }

      if (zoom !== 1 || shakeX || shakeY) {
        ctx.translate(ground.x + shakeX, ground.y + shakeY);
        ctx.scale(zoom, zoom);
        ctx.translate(-ground.x, -ground.y);
      }

      let dim = 0;
      if (phase === 'shake3') dim = clamp(phaseT / cfg.durations.shake3, 0, 1) * 0.35;
      else if (phase === 'suspense') dim = 0.35 + clamp(phaseT / cfg.durations.suspense, 0, 1) * 0.55;
      else if (phase === 'successLock') dim = 0.9 * (1 - clamp(phaseT / cfg.durations.successLock, 0, 1));
      else if (phase === 'failShake') dim = 0.65;

      drawBackground(dim);
      renderPokemon();
      renderBall();
      renderFXAndBanner();
      renderGauge();

      ctx.restore();
    }

    // ---------------- 公开实例 API ----------------
    const inst = {
      canvas,
      destroyed: false,
      get phase() { return phase; },
      get isPlaying() { return phase !== 'ready' && phase !== 'done'; },
      get lastOptions() { return { success: currentSuccess, seed: currentSeed, ballId, dex, shiny }; },
      setSubject(next = {}) {
        if (next.dex && Number(next.dex) !== dex) { dex = Number(next.dex); shiny = !!next.shiny; rebuildAnimator(); }
        else if (next.shiny != null && !!next.shiny !== shiny) { shiny = !!next.shiny; rebuildAnimator(); }
        if (next.ballId) ballId = next.ballId === 'masterball' ? 'masterball' : 'pokeball';
        drawFrame();
      },
      prepare(seed = currentSeed) {
        if (resolvePlay) { resolvePlay({ cancelled: true }); resolvePlay = null; }
        resetState(seed);
        drawFrame();
      },
      playCapture(params = {}) {
        if (inst.isPlaying && !params.force) return Promise.resolve({ busy: true });
        CaptureAudio.unlock();
        if (params.ballId) ballId = params.ballId === 'masterball' ? 'masterball' : 'pokeball';
        if (params.dex) inst.setSubject({ dex: params.dex, shiny: params.shiny });
        currentSuccess = params.success !== false;
        const seed = params.seed != null ? (Number(params.seed) >>> 0) : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
        resetState(seed);
        lastPlan = buildPlan(currentSuccess, currentSeed);
        activeStages.add(inst);
        ensureTicker();
        return new Promise(resolve => {
          resolvePlay = resolve;
          enterPhase('windup');
        });
      },
      showSuccessIdle(params = {}) {
        if (params.ballId) ballId = params.ballId === 'masterball' ? 'masterball' : 'pokeball';
        if (params.dex) inst.setSubject({ dex: params.dex, shiny: params.shiny, ballId });
        currentSuccess = true;
        const seed = params.seed != null ? (Number(params.seed) >>> 0) : currentSeed;
        resetState(seed);
        lastPlan = buildPlan(true, currentSeed);
        phase = 'done';
        phaseT = 1;
        completed = true;
        const gp = getBallGroundPos();
        spawnSuccessCelebration(gp.x, gp.y, lastPlan.rnd, prefersReducedMotion());
        activeStages.add(inst);
        ensureTicker();
        drawFrame();
      },
      replay() {
        return inst.playCapture({
          success: currentSuccess,
          seed: currentSeed,
          ballId,
          dex,
          shiny,
          force: true
        });
      },
      tick,
      resize,
      destroy() {
        inst.destroyed = true;
        activeStages.delete(inst);
        if (ro) { try { ro.disconnect(); } catch {} ro = null; }
        if (resolvePlay) { resolvePlay({ cancelled: true }); resolvePlay = null; }
        canvas.remove();
      }
    };

    resize();
    activeStages.add(inst);
    ensureTicker();
    drawFrame();
    return inst;
  }

  // ---------------- 独立演示剧场（支持成功/失败/重播/十连同屏/静音/减震） ----------------
  let demoOverlay = null;
  function openDemo(initialOpts = {}) {
    if (demoOverlay) demoOverlay.remove();
    const save = G.DB?.save;
    const defaultDex = initialOpts.dex || save?.partner || 25;

    const ov = document.createElement('div');
    ov.id = 'capture-demo-overlay';
    ov.className = 'capture-modal-backdrop';

    const shell = document.createElement('div');
    shell.className = 'capture-modal-shell demo-mode';

    const topBar = document.createElement('div');
    topBar.className = 'capture-edge-bar top';
    topBar.innerHTML = `
      <span class="capture-edge-title">${L('Demostración de Captura 2D', '2D Capture Showcase', '精灵球捕捉 2D 演出演示')}</span>
      <div class="capture-edge-toggles">
        <button type="button" class="capture-pill-btn" id="cap-demo-sound"></button>
        <button type="button" class="capture-pill-btn" id="cap-demo-motion"></button>
        <button type="button" class="capture-pill-btn" id="cap-demo-close">✕</button>
      </div>`;

    const viewport = document.createElement('div');
    viewport.className = 'capture-stage-viewport';

    const throwBtn = document.createElement('button');
    throwBtn.type = 'button';
    throwBtn.className = 'capture-throw-btn';
    throwBtn.textContent = L('Lanzar Poké Ball', 'Throw Poké Ball', '投出精灵球');
    viewport.appendChild(throwBtn);

    const bottomBar = document.createElement('div');
    bottomBar.className = 'capture-edge-bar bottom';
    bottomBar.innerHTML = `
      <button type="button" class="btn small gold" id="cap-demo-win">${L('Éxito', 'Play Success', '播放成功演出')}</button>
      <button type="button" class="btn small" id="cap-demo-fail">${L('Fallo', 'Play Failure', '播放失败演出')}</button>`;

    shell.append(topBar, viewport, bottomBar);
    ov.appendChild(shell);
    document.body.appendChild(ov);
    demoOverlay = ov;

    let singleStage = createStage(viewport, { dex: defaultDex, shiny: !!initialOpts.shiny, ballId: initialOpts.ballId || 'pokeball' });
    let multiStages = [];
    let isMulti = false;
    let lastDemoSeed = 12345;
    let lastDemoSuccess = true;

    const btnWin = ov.querySelector('#cap-demo-win');
    const btnFail = ov.querySelector('#cap-demo-fail');
    const btnSound = ov.querySelector('#cap-demo-sound');
    const btnMotion = ov.querySelector('#cap-demo-motion');

    function syncToggles() {
      btnSound.textContent = CaptureAudio.isMuted()
        ? L('🔇 Silencio', '🔇 Muted', '🔇 音效：关')
        : L('🔊 Sonido', '🔊 Sound', '🔊 音效：开');
      btnMotion.textContent = prefersReducedMotion()
        ? L('✨ Menos destello: Sí', '✨ Reduced FX: On', '✨ 减震减闪：开')
        : L('✨ Efectos completos', '✨ Reduced FX: Off', '✨ 减震减闪：关');
    }
    syncToggles();

    function setControlsBusy(b) {
      btnWin.disabled = b;
      btnFail.disabled = b;
    }

    function ensureSingleMode() {
      if (!isMulti && singleStage) return;
      for (const s of multiStages) s.destroy();
      multiStages = [];
      isMulti = false;
      viewport.classList.remove('multi-grid');
      viewport.replaceChildren(throwBtn);
      singleStage = createStage(viewport, { dex: defaultDex });
    }

    async function runSingle(success, seed) {
      if (singleStage?.isPlaying || multiStages.some(s => s.isPlaying)) return;
      ensureSingleMode();
      lastDemoSuccess = success;
      lastDemoSeed = seed >>> 0;
      throwBtn.classList.add('fading');
      setControlsBusy(true);
      await singleStage.playCapture({ success, seed: lastDemoSeed });
      setControlsBusy(false);
    }

    async function runMulti10(replaySame = false) {
      if (singleStage?.isPlaying || multiStages.some(s => s.isPlaying)) return;
      if (singleStage) { singleStage.destroy(); singleStage = null; }
      for (const s of multiStages) s.destroy();
      multiStages = [];
      isMulti = true;
      throwBtn.classList.add('fading');
      viewport.classList.add('multi-grid');
      viewport.replaceChildren();

      const samplePool = [1, 4, 7, 25, 39, 52, 94, 133, 143, 151].filter(d => G.SPRITE_META?.[d]);
      if (!replaySame) lastDemoSeed = (Date.now() & 0x7fffffff) || 24680;
      const rnd = mulberry32(lastDemoSeed);
      setControlsBusy(true);

      const tasks = Array.from({ length: 10 }, (_, i) => {
        const cell = document.createElement('div');
        cell.className = 'capture-multi-cell';
        viewport.appendChild(cell);
        const st = createStage(cell, {
          dex: samplePool[i % samplePool.length] || 25,
          shiny: i === 9,
          ballId: i === 9 ? 'masterball' : 'pokeball',
          compact: true,
          audioGain: i === 0 ? 0.85 : 0
        });
        multiStages.push(st);
        const subSeed = (lastDemoSeed + (i + 1) * 7919) >>> 0;
        const win = i === 9 ? true : rnd() < 0.45;
        return st.playCapture({ success: win, seed: subSeed });
      });

      await Promise.all(tasks);
      setControlsBusy(false);
    }

    throwBtn.onclick = () => runSingle(true, (Date.now() & 0x7fffffff) || 12345);
    btnWin.onclick = () => runSingle(true, (Date.now() & 0x7fffffff) || 12345);
    btnFail.onclick = () => runSingle(false, (Date.now() & 0x7fffffff) || 54321);
    btnSound.onclick = () => { CaptureAudio.setMuted(!CaptureAudio.isMuted()); if (!CaptureAudio.isMuted()) CaptureAudio.unlock(); syncToggles(); };
    btnMotion.onclick = () => { setReduceMotion(!userReduceMotion); syncToggles(); };

    const closeDemo = () => {
      if (singleStage) { singleStage.destroy(); singleStage = null; }
      for (const s of multiStages) s.destroy();
      multiStages = [];
      ov.remove();
      demoOverlay = null;
    };
    ov.querySelector('#cap-demo-close').onclick = closeDemo;
    ov.addEventListener('click', e => { if (e.target === ov && !singleStage?.isPlaying && !multiStages.some(s => s.isPlaying)) closeDemo(); });

    return { overlay: ov, getStage: () => singleStage, close: closeDemo };
  }

  return {
    DEFAULT_CONFIG,
    mulberry32,
    gaugeSpeedStats,
    planTrajectory,
    audio: CaptureAudio,
    prefersReducedMotion,
    setReduceMotion,
    create: createStage,
    openDemo,
    playCapture(opts = {}) {
      const demo = openDemo(opts);
      const st = demo.getStage();
      const btn = demo.overlay.querySelector('.capture-throw-btn');
      if (btn) btn.classList.add('fading');
      return st.playCapture(opts);
    }
  };
})();
if (typeof window !== 'undefined' && !window.playCapture) {
  window.playCapture = opts => G.CaptureStage.playCapture(opts);
}
