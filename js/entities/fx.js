/* ============ fx.js — partículas, números de daño y efectos (pixel art) ============
 * Todo lo puramente visual vive aquí. Nada de esto afecta al gameplay.
 *
 * Todo se dibuja en la rejilla de píxeles del juego (G.Sprites.PX): las
 * partículas son cuadrados, los anillos son puntos y los golpes y rayos se
 * construyen con bloques y con los sprites de G.VFX, para que los efectos
 * casen con los sprites de Mundo Misterioso.
 */
G.FX = (() => {
  const PX = G.Sprites.PX;
  // Topes según la calidad (Ajustes → Gráficos): bajo, medio, alto.
  const CAP_PARTS = [350, 800, 1400], CAP_SPRITES = [110, 210, 320], CAP_TEXTS = [25, 45, 70], DENS = [0.35, 0.65, 1];
  const q = () => G.Settings.fx;
  let parts = [], sprites = [], texts = [], rings = [], slashes = [], beams = [], blooms = [], bloomArcs = [], chainArcs = [], lastKOImpact=-Infinity;

  function clear() { lastKOImpact=-Infinity;parts = []; sprites = []; texts = []; rings = []; slashes = []; beams = []; blooms = []; bloomArcs = []; chainArcs = []; }

  const snap = v => Math.round(v / PX) * PX;

  // ---------------- partículas ----------------

  /** Partícula cuadrada. o: { vx, vy, life, size (en píxeles de arte), grav, drag } */
  function px(x, y, color, o = {}) {
    if (parts.length >= CAP_PARTS[q()]) return;
    parts.push({ x, y, vx: o.vx || 0, vy: o.vy || 0, t: 0, life: o.life || 0.4, color,
                 s: (o.size || 1) * PX, grav: o.grav || 0, drag: o.drag == null ? 0.9 : o.drag,realAt:o.realTime?performance.now():null });
  }

  function burst(x, y, color, n = 8, power = 110) {
    n = Math.max(1, Math.round(n * DENS[q()]));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, s = G.U.rand(power * 0.35, power);
      px(x, y, color, { vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: G.U.rand(0.22, 0.5), size: Math.random() < 0.35 ? 2 : 1 });
    }
  }

  function koSplash(x,y,colors,boss=false){
    if(G.Settings?.get?.('koFx')===false)return;
    const palette=colors?.length?colors:['#ffffff'],calm=G.Settings.get('calm'),now=performance.now();
    const bright=palette.map(c=>{const n=parseInt(c.slice(1),16);return '#'+[n>>16&255,n>>8&255,n&255].map(v=>Math.round(v+(255-v)*.62).toString(16).padStart(2,'0')).join('');});
    const n=Math.max(1,Math.round((boss?56:36)*DENS[q()]*(calm?.55:1))),power=(boss?480:380)*(calm?.65:1);
    for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,s=G.U.rand(power*.45,power);
      px(x,y,(i%4===0?bright:palette)[i%palette.length],{vx:Math.cos(a)*s,vy:Math.sin(a)*s-55,grav:320,drag:.96,life:G.U.rand(.35,.6),size:i%4===0?4:3,realTime:true});
    }
    if(!calm)px(x,y,bright[0],{life:.065,size:boss?10:6,realTime:true});
    if(!calm&&G.Game?.state==='playing'&&G.Camera.sees(x,y,0)&&now-lastKOImpact>=200){lastKOImpact=now;ring(x,y,5,boss?110:62,bright[0],.18,4,true);G.Camera.kick(.07);G.Game.hitStop?.(16);}
  }

  function spark(x, y, color, dirX, dirY, n = 4) {
    if (parts.length >= CAP_PARTS[q()]) return;
    n = Math.max(1, Math.round(n * DENS[q()]));
    const base = Math.atan2(dirY, dirX);
    for (let i = 0; i < n; i++) {
      if (parts.length >= CAP_PARTS[q()]) return;
      const a = base + G.U.rand(-0.9, 0.9), s = G.U.rand(60, 170);
      px(x, y, color, { vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: G.U.rand(0.14, 0.32) });
    }
  }

  /** Sprite de efecto suelto. o: { vx, vy, life, scale, angle, spin, grav, frameRate, fade } */
  function sp(shape, pal, x, y, o = {}) {
    if (sprites.length >= CAP_SPRITES[q()]) return;
    sprites.push({ shape, pal, x, y, vx: o.vx || 0, vy: o.vy || 0, t: 0, life: o.life || 0.4,
                   scale: o.scale || 1, angle: o.angle || 0, spin: o.spin || 0, grav: o.grav || 0,
                   fr: o.frameRate || 10, fade: o.fade !== false });
  }

  /** Centelleo de shiny (cruz de píxeles que nace y se apaga). */
  function twinkle(x, y) {
    if (sprites.length >= CAP_SPRITES[q()]) return;
    sprites.push({ twinkle: true, x, y, vx: 0, vy: -8, t: 0, life: G.U.rand(0.45, 0.7) });
  }

  /** Partículas de estela de los proyectiles, según el material. */
  function trail(kind, pal, x, y, vx, vy) {
    if (Math.random() > DENS[q()]) return;          // en calidad baja, menos estela
    const P = G.VFX.PAL[pal] || G.VFX.PAL.normal;
    const back = Math.atan2(-vy, -vx);
    const j = () => G.U.rand(-3, 3);
    switch (kind) {
      case 'ember':   px(x + j(), y + j(), P[Math.random() < 0.5 ? 3 : 2], { vx: Math.cos(back) * 30, vy: -40, life: 0.35 }); break;
      case 'drip':    px(x + j(), y + j(), P[3], { vx: Math.cos(back) * 20, vy: 10, grav: 260, life: 0.35 }); break;
      case 'spark':   px(x + j() * 2, y + j() * 2, Math.random() < 0.5 ? P[4] : P[3], { vx: G.U.rand(-60, 60), vy: G.U.rand(-60, 60), life: 0.16 }); break;
      case 'bubbles': px(x + j(), y + j(), P[3], { vy: -35, life: 0.45, size: Math.random() < 0.3 ? 2 : 1 }); break;
      case 'dirt':    px(x + j(), y + j(), P[Math.random() < 0.5 ? 2 : 1], { vx: Math.cos(back) * 25, vy: -20, grav: 300, life: 0.35 }); break;
      case 'wisp':    px(x + j() * 2, y + j() * 2, P[Math.random() < 0.5 ? 1 : 2], { vy: -30, life: 0.5, size: 2 }); break;
    }
  }

  function dmgText(x, y, value, color = '#ffffff', big = false) {
    // Con cientos de golpes por segundo no se leen igual: tope de 70 (los
    // grandes, como "¡Muy eficaz!" o los de jefe, siempre entran).
    // Ajustes → "Números de daño": los números se ocultan; los avisos de texto no.
    if (!big && texts.length >= CAP_TEXTS[q()]) return;
    if ((typeof value === 'number' || /^-\d/.test(value)) && !G.Settings.get('dmgNumbers')) return;
    if (texts.length >= CAP_TEXTS[q()]) texts.shift();
    const text=typeof value==='number' ? Math.round(value) : value;
    texts.push({ x: x + G.U.rand(-6, 6), y, vy: -46, t: 0, life: big ? 0.95 : 0.62, s: text, color, big });
  }

  /** Anillo de onda (puntos de píxel). */
  function ring(x, y, r0, r1, color, life = 0.3, width = 3, realTime = false) {
    rings.push({ x, y, r0, r1, color, life, realAt:realTime?performance.now():null,t: 0, width });
  }

  /** 绽放标记引爆：花朵盛开特效（低开销纯路径重瓣花冠 + 金蕊星芒 + 漂浮花屑）。 */
  function bloomBurst(x, y, radius = 64, color = '#ff8bc7', vis = null, tier2 = false) {
    if (blooms.length >= 16) blooms.shift();
    blooms.push({
      x, y, r: Math.max(28, radius || 64), color: color || '#ff8bc7',
      pal: vis?.pal || null, tier2: !!tier2,
      t: 0, life: 0.58, rot: Math.random() * 6.2832
    });
  }

  /** 二级绽放羁绊传导：轻盈飞花弧线。 */
  function bloomArc(x1, y1, x2, y2, color = '#ff8bc7') {
    if (bloomArcs.length >= 12) bloomArcs.shift();
    const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5 - 24;
    bloomArcs.push({ x1, y1, x2, y2, mx, my, color: color || '#ff8bc7', t: 0, life: 0.28 });
  }

  /** 三类连锁差异化特效：classic（原版柔和弧带）/ relay（羁绊2级棱镜节点延迟链）/ electric_bond（电系羁绊锯齿分叉闪电链）。 */
  function chainArc(x1, y1, x2, y2, style = 'classic', o = {}) {
    if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) return;
    if (chainArcs.length >= 48) chainArcs.shift();
    const life = o.life || (style === 'relay' ? 0.30 : style === 'electric_bond' ? 0.24 : 0.22);
    chainArcs.push({
      x1, y1, x2, y2,
      style,
      color: o.color || '#7fd8ff',
      pal: o.pal || 'normal',
      jump: o.jump || 0,
      seed: Math.random() * 1000,
      t: 0,
      life
    });
  }

  /** Golpe cuerpo a cuerpo. fx: { pal, melee } (ver G.VFX.forMove). */
  function slash(x, y, angle, radius, arc, color, fx = {}) {
    const pal = fx.pal || 'normal';
    const scale = fx.visualScale || 1;
    slashes.push({ x, y, angle, radius, arc, pal, t: 0, life: fx.life || (fx.zFx ? 0.36 : 0.22), zFx: !!fx.zFx });
    if (G.Settings?.get?.('dimSkillFx')) return;
    const mx = x + Math.cos(angle) * radius * 0.7, my = y + Math.sin(angle) * radius * 0.7;
    switch (fx.melee) {
      case 'impact': sp('impact', pal, mx, my, { life: 0.2, scale: 1.5 * scale, frameRate: 12, fade: false }); break;
      case 'jaws':   sp('jaws', pal, mx, my, { life: 0.24, scale: 1.5 * scale, frameRate: 9, fade: false }); break;
      case 'claw':   sp('claw', pal, mx, my, { life: 0.2, scale: 1.5 * scale, angle: angle - Math.PI / 4 }); break;
      case 'vine':
      case 'feather':
        for (let i = 0; i < 4; i++) {
          const a = angle + G.U.rand(-arc / 2, arc / 2), r = radius * G.U.rand(0.5, 1);
          sp('leaf', fx.melee === 'feather' ? 'flying' : pal, x + Math.cos(a) * r, y + Math.sin(a) * r,
             { vx: Math.cos(a) * 40, vy: Math.sin(a) * 40 + 20, life: 0.45, scale, spin: G.U.rand(-8, 8), grav: 60 });
        }
        break;
    }
  }

  /** Rayo recto. fx: { pal, beam } — beam = forma que viaja por él o 'lightning'. */
  function beam(x, y, angle, len, width, color, fx = {}) {
    beams.push({ x, y, angle, len, width, pal: fx.pal || 'normal', shape: fx.beam || null, t: 0, life: fx.life || (fx.zFx ? 0.36 : 0.2), seed: Math.random() * 100, zFx: !!fx.zFx, visualScale: fx.visualScale || 1 });
    if (G.Settings?.get?.('dimSkillFx')) return;
    sp('impact', fx.pal || 'normal', x + Math.cos(angle) * 10, y + Math.sin(angle) * 10, { life: 0.14, scale: fx.zFx ? 2.0 : 1 });
    sp('impact', fx.pal || 'normal', x + Math.cos(angle) * len, y + Math.sin(angle) * len, { life: 0.22, scale: fx.zFx ? 2.6 : 1.5 });
  }

  // ---------------- actualización ----------------

  function update(dt) {
    const now=performance.now();
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      const step=p.realAt==null?dt:Math.max(0,(now-p.realAt)/1000);if(p.realAt!=null)p.realAt=now;
      p.t += step;
      if (p.t >= p.life) { parts.splice(i, 1); continue; }
      p.vy += p.grav * step;
      p.x += p.vx * step; p.y += p.vy * step;
      const k = Math.pow(p.drag, step * 60);
      p.vx *= k; p.vy *= k;
    }
    for (let i = sprites.length - 1; i >= 0; i--) {
      const s = sprites[i];
      s.t += dt;
      if (s.t >= s.life) { sprites.splice(i, 1); continue; }
      s.vy += (s.grav || 0) * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.spin) s.angle += s.spin * dt;
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.t += dt;
      if (t.t >= t.life) { texts.splice(i, 1); continue; }
      t.y += t.vy * dt; t.vy *= 0.94;
    }
    for (const arr of [rings, slashes, beams, blooms, bloomArcs, chainArcs]) {
      for (let i = arr.length - 1; i >= 0; i--) {
        const fx=arr[i],step=fx.realAt==null?dt:Math.max(0,(now-fx.realAt)/1000);if(fx.realAt!=null)fx.realAt=now;
        fx.t += step;
        if (arr[i].t >= arr[i].life) arr.splice(i, 1);
      }
    }
  }

  // ---------------- dibujo ----------------

  // La transparencia va a escalones (1 · ,66 · ,33) para que no parezca vectorial.
  const step = k => k > 0.66 ? 1 : k > 0.33 ? 0.66 : 0.33;
  const skillDim = () => G.Settings?.get?.('dimSkillFx') ? 0.36 : 1;

  function drawBeam(ctx, b) {
    const k = 1 - b.t / b.life;
    const dim = skillDim();
    const P = G.VFX.PAL[b.pal] || G.VFX.PAL.normal;
    const a = b.precise ? b.angle : Math.round(b.angle / (Math.PI / 16)) * (Math.PI / 16);
    ctx.save();
    ctx.translate(snap(b.x), snap(b.y));
    ctx.rotate(a);
    ctx.globalAlpha = step(k) * dim;
    const seg = PX * 4, now = performance.now() / 1000;
    const from = Math.max(0, Math.floor((b.from || 0) / seg) * seg);

    if (b.shape === 'lightning') {
      // Zigzag que se redibuja cada fotograma.
      let py = 0;
      for (let d = from; d < b.len; d += seg) {
        const ny = d + seg >= b.len ? 0 : snap((G.U.hash(d | 0, (now * 30) | 0, b.seed | 0) - 0.5) * b.width);
        const lo = Math.min(py, ny), hi = Math.max(py, ny);
        if (b.zFx) { ctx.fillStyle = P[1]; ctx.fillRect(d - PX * 2, lo - PX * 4, seg + PX * 4, hi - lo + PX * 8); }
        ctx.fillStyle = P[3]; ctx.fillRect(d - PX, lo - PX * 2, seg + PX * 2, hi - lo + PX * 4);
        ctx.fillStyle = P[4]; ctx.fillRect(d, lo - PX, seg, hi - lo + PX * 2);
        py = ny;
      }
    } else {
      // Cuerpo del rayo a bloques, con el borde vibrando.
      for (let d = from; d < b.len; d += seg) {
        const wob = 0.7 + 0.3 * Math.sin(d * 0.18 + now * 30 + b.seed);
        const hw = Math.max(PX, snap(b.width / 2 * wob * (0.6 + 0.4 * k)));
        if (b.zFx) { ctx.fillStyle = P[0]; ctx.fillRect(d, -hw - PX * 3, seg, hw * 2 + PX * 6); }
        ctx.fillStyle = P[1]; ctx.fillRect(d, -hw - PX, seg, hw * 2 + PX * 2);
        ctx.fillStyle = P[2]; ctx.fillRect(d, -hw, seg, hw * 2);
        ctx.fillStyle = P[3]; ctx.fillRect(d, -snap(hw * 0.62), seg, snap(hw * 0.62) * 2);
        ctx.fillStyle = P[4]; ctx.fillRect(d, -(b.zFx ? PX * 2 : PX), seg, b.zFx ? PX * 4 : PX * 2);
      }
      // Sprites que viajan por el rayo (llamas, gotas, cristales, ondas).
      if (b.shape && dim >= 1) {
        const scale = b.visualScale || 1, gap = 26 * scale, off = (now * 420) % gap;
        for (let d = off + Math.max(0, Math.ceil((from - off) / gap)) * gap; d < b.len - 6; d += gap) {
          const yo = Math.sin(d * 0.3 + b.seed) * b.width * 0.18;
          G.VFX.draw(ctx, b.shape, b.pal, d, yo, { angle: 0.0001, scale: 1.5 * scale, frame: (d / gap + now * 12) | 0 });
        }
      }
    }
    ctx.restore();
  }

  function drawSlash(ctx, s) {
    const k = 1 - s.t / s.life;
    const dim = skillDim();
    const P = G.VFX.PAL[s.pal] || G.VFX.PAL.normal;
    const half = Math.min(s.arc, 6.2832) / 2;
    const r = s.radius * (0.72 + 0.28 * (1 - k));
    const stepArc = PX * 2;
    const n = Math.max(6, Math.min(72, Math.ceil(r * half * 2 / stepArc)));
    const layers = s.zFx && dim >= 1 ? [1, 0.86, 0.72] : [1];
    for (let li = 0; li < layers.length; li++) {
      const rrBase = r * layers[li];
      ctx.globalAlpha = step(k) * (li === 0 ? 1 : li === 1 ? 0.65 : 0.35) * dim;
      for (let i = 0; i <= n; i++) {
        const u = i / n, a = s.angle - half + u * half * 2;
        const thick = Math.round(Math.sin(Math.PI * u) * (s.zFx ? 5 : 3) * k);
        for (let j = (s.zFx ? -2 : -1); j <= thick; j += 2) {
          const rr = rrBase - j * PX;
          ctx.fillStyle = j < 0 ? P[j === -2 ? 0 : 1] : j >= thick - 1 ? P[4] : j > thick / 2 ? P[3] : P[2];
          ctx.fillRect(snap(s.x + Math.cos(a) * rr), snap(s.y + Math.sin(a) * rr), stepArc, stepArc);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawRing(ctx, r) {
    const k = r.t / r.life;
    const rad = G.U.lerp(r.r0, r.r1, k);
    const n = Math.max(10, Math.min(72, Math.ceil(rad * 6.2832 / (PX * 3))));
    const size = r.width >= 4 ? PX * 2 : PX;
    ctx.globalAlpha = step(1 - k);
    ctx.fillStyle = r.color;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832;
      ctx.fillRect(snap(r.x + Math.cos(a) * rad), snap(r.y + Math.sin(a) * rad * 0.9), size, size);
    }
    ctx.globalAlpha = 1;
  }

  // Shared by ordinary and Z meteors: the same warning shadow and falling sprite.
  function drawMeteorShadow(ctx, f) {
    const k = G.U.clamp(f.t / f.fall, 0, 1), dim = skillDim();
    ctx.save();ctx.globalAlpha = (f.zFx ? (0.28 + k * 0.35) : (0.2 + k * 0.3)) * dim;ctx.fillStyle = '#000';
    ctx.beginPath();ctx.ellipse(f.x, f.y, f.r * (0.3 + k * 0.7), f.r * 0.6 * (0.3 + k * 0.7), 0, 0, 6.2832);ctx.fill();
    ctx.globalAlpha = (f.zFx ? 0.85 : 0.6) * dim;ctx.strokeStyle = f.col;ctx.lineWidth = f.zFx ? 3 : 1.5;ctx.setLineDash(f.zFx ? [6, 4] : [4, 4]);
    ctx.beginPath();ctx.ellipse(f.x, f.y, f.r, f.r * 0.6, 0, 0, 6.2832);ctx.stroke();
    if (f.zFx && dim >= 1) { ctx.setLineDash([]); ctx.globalAlpha = 0.45; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * (1 - k * 0.7), f.r * 0.6 * (1 - k * 0.7), 0, 0, 6.2832); ctx.stroke(); }
    ctx.restore();
  }
  function drawMeteor(ctx, f) {
    if(f.t <= 0)return;
    const dim = skillDim();
    const k = G.U.clamp(f.t / f.fall, 0, 1), px = f.x + (1-k)*40, py = f.y - (1-k)*170 - 6, sc = 1.5*(f.visualScale||1), ang = Math.atan2(170,-40), fr = Math.floor(performance.now()/1000*12);
    if (f.zFx && dim >= 1) {
      G.VFX.draw(ctx, f.vis.proj, f.vis.pal, px + 14, py - 24, {scale: sc * 0.78, angle: ang, alpha: 0.35, frame: fr});
      G.VFX.draw(ctx, f.vis.proj, f.vis.pal, px + 7, py - 12, {scale: sc * 0.9, angle: ang, alpha: 0.6, frame: fr});
    }
    G.VFX.draw(ctx, f.vis.proj, f.vis.pal, px, py, {scale: sc, angle: ang, alpha: dim, frame: fr});
  }

  // Pre-baked offscreen flower corolla cache keyed by palette/tier2 colors (eliminates 12 quadraticCurveTo per burst per frame).
  const bloomSpriteCache = new Map();
  function bloomSprite(outerCol, innerCol, ringCol) {
    const key = outerCol + '|' + innerCol + '|' + ringCol;
    let c = bloomSpriteCache.get(key);
    if (c) return c;
    if (bloomSpriteCache.size >= 48) bloomSpriteCache.clear();
    const S = 128, mid = S / 2, rad = 52;
    c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    g.translate(mid, mid);
    // Outer 6-petal corolla
    const r0 = rad * 0.1, rM = rad * 0.55, r1 = rad * 0.95, w1 = rad * 0.3;
    g.globalAlpha = 0.82;
    g.fillStyle = outerCol;
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * 1.0472, ca = Math.cos(a), sa = Math.sin(a), px = -sa * w1, py = ca * w1;
      g.moveTo(ca * r0, sa * r0);
      g.quadraticCurveTo(ca * rM + px, sa * rM + py, ca * r1, sa * r1);
      g.quadraticCurveTo(ca * rM - px, sa * rM - py, ca * r0, sa * r0);
    }
    g.fill();
    // Inner 6-petal staggered corolla
    const irM = rad * 0.36, ir1 = rad * 0.62, iw = rad * 0.2;
    g.globalAlpha = 0.9;
    g.fillStyle = innerCol;
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = 0.5236 + i * 1.0472, ca = Math.cos(a), sa = Math.sin(a), px = -sa * iw, py = ca * iw;
      g.moveTo(0, 0);
      g.quadraticCurveTo(ca * irM + px, sa * irM + py, ca * ir1, sa * ir1);
      g.quadraticCurveTo(ca * irM - px, sa * irM - py, 0, 0);
    }
    g.fill();
    // Golden core + soft bloom ring
    g.globalAlpha = 0.95;
    g.fillStyle = '#fffbe0';
    g.beginPath();
    g.arc(0, 0, rad * 0.16, 0, 6.2832);
    g.fill();
    g.globalAlpha = 0.58;
    g.strokeStyle = ringCol;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, rad * 0.96, 0, 6.2832);
    g.stroke();
    bloomSpriteCache.set(key, c);
    return c;
  }

  function drawBloomBurst(ctx, b) {
    const k = G.U.clamp(b.t / b.life, 0, 1);
    const dim = skillDim();
    const fade = k < 0.18 ? (k / 0.18) : (1 - (k - 0.18) / 0.82);
    if (fade <= 0.02) return;
    const open = k < 0.42 ? (0.25 + 0.85 * Math.sin((k / 0.42) * (Math.PI / 2))) : 1.05;
    const rad = b.r * open;
    const P = (b.pal && G.VFX.PAL[b.pal]) || null;
    const outerCol = b.tier2 ? '#ff8bc7' : (P ? P[2] : b.color);
    const innerCol = b.tier2 ? '#fff4c8' : (P ? P[3] : '#ffe4f2');
    const ringCol = b.tier2 ? '#68fff5' : innerCol;
    const spr = bloomSprite(outerCol, innerCol, ringCol);
    const drawSize = rad * (128 / 52);

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot + k * 0.28);
    ctx.globalAlpha = 0.92 * fade * dim;
    ctx.drawImage(spr, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
    ctx.restore();
  }

  function drawBloomArc(ctx, a) {
    const k = G.U.clamp(a.t / a.life, 0, 1);
    const dim = skillDim();
    const fade = 1 - k * k;
    ctx.save();
    ctx.globalAlpha = 0.75 * fade * dim;
    ctx.strokeStyle = a.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x1, a.y1);
    ctx.quadraticCurveTo(a.mx, a.my, a.x2, a.y2);
    ctx.stroke();
    const u = 1 - k;
    const px = u * u * a.x1 + 2 * u * k * a.mx + k * k * a.x2;
    const py = u * u * a.y1 + 2 * u * k * a.my + k * k * a.y2;
    ctx.globalAlpha = 0.95 * fade * dim;
    ctx.fillStyle = '#fff5c8';
    ctx.beginPath();
    ctx.arc(px, py, 4.2, 0, 6.2832);
    ctx.fill();
    ctx.restore();
  }

  function drawChainArc(ctx, c) {
    const k = G.U.clamp(c.t / c.life, 0, 1);
    const fade = 1 - k * k;
    const dim = skillDim();
    const calm = G.Settings?.get?.('calm');
    const dx = c.x2 - c.x1, dy = c.y2 - c.y1;
    const len = Math.hypot(dx, dy);
    if (!(len > 1)) return;
    const nx = -dy / len, ny = dx / len;
    const P = G.VFX.PAL[c.pal] || G.VFX.PAL.normal;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (c.style === 'electric_bond') {
      const segs = Math.max(4, Math.min(9, Math.round(len / 26)));
      const tick = calm ? 0 : Math.floor(c.t * 32);
      const amp = Math.min(20, Math.max(8, len * 0.14));
      const pts = [[c.x1, c.y1]];
      for (let i = 1; i < segs; i++) {
        const u = i / segs;
        const j = (G.U.hash(i * 19, tick, c.seed | 0) - 0.5) * 2 * amp;
        pts.push([c.x1 + dx * u + nx * j, c.y1 + dy * u + ny * j]);
      }
      pts.push([c.x2, c.y2]);

      ctx.globalAlpha = 0.72 * fade * dim;
      ctx.strokeStyle = '#ffd633';
      ctx.lineWidth = 6.2 * (1 - 0.35 * k);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();

      ctx.globalAlpha = 0.92 * fade * dim;
      ctx.strokeStyle = '#75f3ff';
      ctx.lineWidth = 2.8 * (1 - 0.25 * k);
      ctx.stroke();

      if (!calm && pts.length >= 4) {
        const fi = 1 + ((c.seed | 0) % (pts.length - 2));
        const fp = pts[fi];
        const side = (c.jump % 2 === 0 ? 1 : -1);
        const fLen = Math.min(26, len * 0.28);
        const mx = fp[0] + (dx / len) * fLen * 0.45 + nx * side * fLen * 0.65;
        const my = fp[1] + (dy / len) * fLen * 0.45 + ny * side * fLen * 0.65;
        const ex = mx + (dx / len) * fLen * 0.45 + nx * side * fLen * 0.35;
        const ey = my + (dy / len) * fLen * 0.45 + ny * side * fLen * 0.35;
        ctx.globalAlpha = 0.8 * fade * dim;
        ctx.strokeStyle = '#ffe96b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(fp[0], fp[1]); ctx.lineTo(mx, my); ctx.lineTo(ex, ey);
        ctx.stroke();
      }

      ctx.globalAlpha = 0.98 * fade * dim;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();

      const sr = (9 + 6 * k) * (1 - 0.3 * k);
      ctx.strokeStyle = '#fff59c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x2 - sr, c.y2); ctx.lineTo(c.x2 + sr, c.y2);
      ctx.moveTo(c.x2, c.y2 - sr); ctx.lineTo(c.x2, c.y2 + sr);
      ctx.stroke();
    } else if (c.style === 'relay') {
      const lift = Math.min(44, Math.max(20, len * 0.26));
      const mx = (c.x1 + c.x2) * 0.5 + nx * (c.jump % 2 === 0 ? 10 : -10);
      const my = (c.y1 + c.y2) * 0.5 - lift;

      ctx.globalAlpha = 0.55 * fade * dim;
      ctx.strokeStyle = '#ff6ae6';
      ctx.lineWidth = 5.5 * (1 - 0.3 * k);
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.quadraticCurveTo(mx, my, c.x2, c.y2);
      ctx.stroke();

      ctx.globalAlpha = 0.9 * fade * dim;
      ctx.strokeStyle = '#ffe26a';
      ctx.lineWidth = 2;
      ctx.stroke();

      const nodes = Math.max(3, Math.min(6, Math.round(len / 34)));
      for (let i = 1; i < nodes; i++) {
        const u = i / nodes, iu = 1 - u;
        const bx = iu * iu * c.x1 + 2 * iu * u * mx + u * u * c.x2;
        const by = iu * iu * c.y1 + 2 * iu * u * my + u * u * c.y2;
        const r = (i === Math.floor(nodes / 2) ? 4.2 : 3.0) * (1 - 0.35 * k);
        ctx.fillStyle = i % 2 === 0 ? '#fff4b0' : '#ff99f0';
        ctx.beginPath();
        ctx.moveTo(bx, by - r); ctx.lineTo(bx + r, by); ctx.lineTo(bx, by + r); ctx.lineTo(bx - r, by);
        ctx.closePath();
        ctx.fill();
      }

      const dr = 8 + 10 * k;
      ctx.globalAlpha = 0.9 * fade * dim;
      ctx.strokeStyle = '#ffe570';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(c.x2, c.y2 - dr); ctx.lineTo(c.x2 + dr, c.y2);
      ctx.lineTo(c.x2, c.y2 + dr); ctx.lineTo(c.x2 - dr, c.y2);
      ctx.closePath();
      ctx.stroke();
    } else {
      const side = (c.jump % 2 === 0 ? 1 : -1);
      const bow = Math.min(26, Math.max(12, len * 0.16)) * side;
      const mx = (c.x1 + c.x2) * 0.5 + nx * bow;
      const my = (c.y1 + c.y2) * 0.5 + ny * bow;
      const outer = P[2] || c.color;
      const inner = P[4] || '#ffffff';

      ctx.globalAlpha = 0.55 * fade * dim;
      ctx.strokeStyle = outer;
      ctx.lineWidth = 7 * (1 - 0.35 * k);
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.quadraticCurveTo(mx, my, c.x2, c.y2);
      ctx.stroke();

      ctx.globalAlpha = 0.92 * fade * dim;
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 3.2 * (1 - 0.25 * k);
      ctx.stroke();

      ctx.globalAlpha = 0.9 * fade * dim;
      ctx.strokeStyle = inner;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.globalAlpha = 0.72 * fade * dim;
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x2, c.y2, 5 + 11 * k, 0, 6.2832);
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw(ctx) {
    for (const b of beams) drawBeam(ctx, b);
    for (const c of chainArcs) drawChainArc(ctx, c);
    for (const s of slashes) drawSlash(ctx, s);
    for (const r of rings) drawRing(ctx, r);
    for (const b of blooms) drawBloomBurst(ctx, b);
    for (const a of bloomArcs) drawBloomArc(ctx, a);

    for (const p of parts) {
      ctx.globalAlpha = step(1 - p.t / p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(snap(p.x), snap(p.y), p.s, p.s);
    }
    ctx.globalAlpha = 1;

    for (const s of sprites) {
      const k = 1 - s.t / s.life;
      if (s.twinkle) { G.Icons.twinkle(ctx, s.x, s.y, s.t / s.life, PX); continue; }
      G.VFX.draw(ctx, s.shape, s.pal, s.x, s.y, {
        angle: s.angle, scale: s.scale, alpha: s.fade ? step(k) : 1,
        frame: Math.floor(s.t * s.fr)
      });
    }

    // Offset shadow fillText avoids per-frame strokeText path tessellation on damage numbers.
    if (texts.length) {
      ctx.save();
      ctx.textAlign = 'center';
      let lastBig = null;
      for (const t of texts) {
        const k = 1 - t.t / t.life;
        if (lastBig !== !!t.big) {
          lastBig = !!t.big;
          ctx.font = (lastBig ? '700 20px' : '700 13px') + ' Pixelify,"Segoe UI",sans-serif';
        }
        ctx.globalAlpha = Math.min(1, k * 2.2);
        ctx.fillStyle = 'rgba(0,0,0,.78)';
        ctx.fillText(t.s, t.x + 1.5, t.y + 1.5);
        ctx.fillStyle = t.color;
        ctx.fillText(t.s, t.x, t.y);
      }
      ctx.restore();
    }
  }

  return { clear, px, burst, koSplash, spark, sp, twinkle, trail, dmgText, ring, bloomBurst, bloomArc, chainArc, slash, beam, update, draw,
           drawBeam, drawSlash, drawMeteorShadow, drawMeteor,
           get count() { return parts.length + sprites.length + texts.length; } };
})();
