/* ============ sprites.js — sprites estilo Mundo Misterioso (locales) ============
 * Hojas de SpriteCollab en assets/pokemon/{dex}/{Anim}.png, geometría en
 * G.SPRITE_META (js/data/sprites-meta.js, generado por tools/fetch_sprites.py).
 *
 *   columnas = fotogramas · filas = 8 direcciones
 *   0 Down · 1 DownRight · 2 Right · 3 UpRight · 4 Up · 5 UpLeft · 6 Left · 7 DownLeft
 *
 * Cada animación tiene su propio tamaño de fotograma, así que se alinean por el
 * ancla al suelo (ax, ay): ese píxel cae siempre en los pies de la entidad y
 * el sprite no "salta" al pasar de Walk a Attack.
 */
G.Sprites = (() => {
  /** Unidades de mundo por píxel de arte. Tiles y sprites comparten escala. */
  const PX = 2;
  const sheets = new Map();          // "dex/Anim[/s]" -> {img, ready, failed}

  function meta(dex) { return G.MEGA_SPRITE_META && G.MEGA_SPRITE_META[dex] || G.SPRITE_META[dex] || null; }

  /** ¿Flota en su sprite? (tools/hover_flags.py) Pasa por encima de rocas y agua. */
  function hovers(dex) { const m = meta(dex); return !!(m && m.hv); }

  /**
   * Versión blanca de una imagen (para el destello al recibir un golpe).
   * Se hace una vez por hoja con composición "source-in": mucho más barato
   * que ctx.filter en cada dibujo, que era lo que más ralentizaba con muchos
   * enemigos a la vez.
   */
  const themeCache=new Map();
  // Sample one local sprite frame per species/variant; keep only a few color strings.
  function themeColors(dex,shiny=false){
    const key=dex+':'+!!shiny;if(themeCache.has(key))return themeCache.get(key);
    for(const anim of ['Idle','Walk']){
      const s=sheet(dex,anim,shiny),m=animMeta(dex,anim,shiny);if(!s?.ready||!m)continue;
      try{
        const cv=document.createElement('canvas');cv.width=Math.min(96,m.w);cv.height=Math.min(96,m.h);
        const c=cv.getContext('2d',{willReadFrequently:true});c.imageSmoothingEnabled=false;c.drawImage(s.img,0,0,m.w,m.h,0,0,cv.width,cv.height);
        const data=c.getImageData(0,0,cv.width,cv.height).data,bins=new Map();
        for(let i=0;i<data.length;i+=4){const r=data[i],g=data[i+1],b=data[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);if(data[i+3]<180||hi<45)continue;
          const k=(r>>4)+','+(g>>4)+','+(b>>4),score=.35+(hi-lo)/255;let v=bins.get(k);if(!v)bins.set(k,v={r:0,g:0,b:0,n:0,score:0});v.r+=r;v.g+=g;v.b+=b;v.n++;v.score+=score;
        }
        const colors=[];for(const v of [...bins.values()].sort((a,b)=>b.score-a.score)){
          const rgb=[v.r/v.n,v.g/v.n,v.b/v.n].map(Math.round);if(colors.some(c=>c.reduce((n,x,i)=>n+(x-rgb[i])**2,0)<48**2))continue;colors.push(rgb);if(colors.length===3)break;
        }
        if(colors.length){const palette=colors.map(rgb=>'#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join(''));if(themeCache.size>=512)themeCache.delete(themeCache.keys().next().value);themeCache.set(key,palette);return palette;}
      }catch(e){/* Missing/unsupported image data falls back to the species types. */}
    }
    return null;
  }
  const whites = new WeakMap();
  function white(img) {
    let c = whites.get(img);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, c.width, c.height);
    whites.set(img, c);
    return c;
  }

  const blacks = new WeakMap();
  function black(img) {
    let c = blacks.get(img);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#000000';
    x.fillRect(0, 0, c.width, c.height);
    blacks.set(img, c);
    return c;
  }

  // Precompute desaturated sheets once per image so fainted/downed units never trigger per-frame ctx.filter stalls.
  const grays = new WeakMap();
  let grayScratch = null, grayScratchCtx = null;
  function gray(img) {
    if (!img?.width || !img?.height) return img;
    let c = grays.get(img);
    if (c) return c;
    const w = img.width, h = img.height;
    c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    if (!grayScratch) {
      grayScratch = document.createElement('canvas');
      grayScratchCtx = grayScratch.getContext('2d', { willReadFrequently: true });
    }
    if (grayScratch.width < w) grayScratch.width = w;
    if (grayScratch.height < h) grayScratch.height = h;
    grayScratchCtx.clearRect(0, 0, w, h);
    grayScratchCtx.drawImage(img, 0, 0);
    try {
      const d = grayScratchCtx.getImageData(0, 0, w, h), p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        if (!p[i + 3]) continue;
        const y = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8;
        p[i] = p[i + 1] = p[i + 2] = y;
      }
      grayScratchCtx.putImageData(d, 0, 0);
      x.drawImage(grayScratch, 0, 0, w, h, 0, 0, w, h);
    } catch (e) {
      if ('filter' in x) x.filter = 'grayscale(1)';
      x.drawImage(img, 0, 0);
      if ('filter' in x) x.filter = 'none';
    }
    grays.set(img, c);
    return c;
  }

  /** ¿Tiene versión shiny? (assets/pokemon/{dex}/s/) */
  function hasShiny(dex) { const m = meta(dex); return !!(m && m.sh); }

  /** Animaciones disponibles para esa variante. */
  function has(m, anim, shiny) {
    return !!m.a[anim] && !(shiny && m.sm && m.sm.includes(anim));
  }

  function animName(dex, anim, shiny = false) {
    const m = meta(dex);
    if (!m) return null;
    shiny = shiny && !!m.sh;
    if (has(m, anim, shiny)) return anim;
    return has(m, 'Idle', shiny) ? 'Idle' : 'Walk';
  }

  /** Geometría de una animación (la shiny sólo difiere en casos raros). */
  function animMeta(dex, anim, shiny = false) {
    const m = meta(dex);
    if (!m) return null;
    const name = animName(dex, anim, shiny);
    if (shiny && m.sh && m.sa && m.sa[name]) return m.sa[name];
    return m.a[name] || null;
  }

  // Bounded LRU sheet cache; releasing old sheets also lets WeakMap whites/blacks/grays canvases GC.
  const MAX_SHEETS = 220, IDLE_MS = 20000;
  function dropEntry(k, s) {
    sheets.delete(k);
    if (s?.img) {
      s.img.onload = s.img.onerror = null;
      s.img.src = '';
    }
  }
  function evict(now) {
    const old = [...sheets].filter(([, s]) => now - s.at > IDLE_MS).sort((a, b) => a[1].at - b[1].at);
    const drop = old.slice(0, Math.max(sheets.size - Math.floor(MAX_SHEETS * 0.72), 0));
    for (const [k, s] of drop) dropEntry(k, s);
  }
  function trim(keepDexes = [], maxKeep = 40) {
    const keep = new Set((keepDexes || []).filter(v => v != null).map(String));
    const kept = [];
    for (const [k, s] of [...sheets]) {
      const dex = k.split('/')[0];
      if (keep.has(dex)) { kept.push([k, s]); continue; }
      dropEntry(k, s);
    }
    if (sheets.size > maxKeep) {
      kept.sort((a, b) => a[1].at - b[1].at);
      for (const [k, s] of kept.slice(0, sheets.size - maxKeep)) dropEntry(k, s);
    }
  }

  function sheet(dex, anim, shiny = false) {
    const m = meta(dex);
    shiny = shiny && !!(m && m.sh);
    const name = animName(dex, anim, shiny);
    if (!name) return null;
    const k = dex + '/' + name + (shiny ? '/s' : '');
    let s = sheets.get(k);
    const now = Date.now();
    if (s) {
      s.at = now;
      // Si la descarga se cortó (red mala, servidor saturado), reintenta más tarde.
      if (s.failed && performance.now() > s.retryAt) { s.failed = false; s.img.src = s.src + '?r=' + s.tries; }
      return s;
    }
    if (sheets.size >= MAX_SHEETS) evict(now);
    s = { ready: false, failed: false, img: new Image(), tries: 0, retryAt: 0, at: now,
          src: `${m.path || 'assets/pokemon/' + dex}/${shiny ? 's/' : ''}${name}.png` };
    s.img.onload = () => { s.ready = true; };
    s.img.onerror = () => { s.failed = true; s.retryAt = performance.now() + 1000 * Math.min(8, 2 ** s.tries++); };
    s.img.src = s.src;
    sheets.set(k, s);
    return s;
  }

  const ANIMS = ['Idle', 'Walk', 'Attack', 'Shoot', 'Charge', 'Hurt', 'Faint'];

  /** Precarga todas (o un subconjunto) de las animaciones de esos Pokémon. */
  function preload(dexes, timeout = 8000, shiny = false, anims = ANIMS) {
    const hs = [];
    for (const d of dexes) for (const a of anims) { const s = sheet(d, a, shiny); if (s) hs.push(s); }
    return new Promise(res => {
      const t0 = performance.now();
      (function check() {
        if (hs.every(h => h.ready || h.failed) || performance.now() - t0 > timeout) return res();
        setTimeout(check, 50);
      })();
    });
  }

  /** Ángulo de pantalla (atan2(dy,dx)) -> fila de dirección 0..7. */
  function dirFromAngle(a) {
    return ((Math.round((Math.PI / 2 - a) / (Math.PI / 4)) % 8) + 8) % 8;
  }

  /** Radio de colisión aproximado a partir del tamaño del sprite. */
  function bodyRadius(dex, scale = 1) {
    const m = animMeta(dex, 'Idle');
    const w = m ? m.w : 32;
    return G.U.clamp(w * 0.22, 5, 26) * PX * scale;
  }

  /** Alto visual aproximado (para barras de vida y números de daño). */
  function bodyHeight(dex, scale = 1) {
    const m = animMeta(dex, 'Idle');
    return (m ? m.ay : 24) * PX * scale;
  }

  /** Sombra elíptica bajo los pies, tamaño según el ShadowSize de PMD. */
  function drawShadow(ctx, dex, x, y, scale = 1) {
    const m = meta(dex);
    const s = m ? m.s : 1;
    const rx = [5, 8, 12][G.U.clamp(s, 0, 2)] * PX * scale;
    ctx.fillStyle = 'rgba(0,0,0,.34)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.42, 0, 0, 6.2832);
    ctx.fill();
  }

  // ---------------- Animator ----------------

  /**
   * Reproduce las animaciones de un Pokémon.
   *   loop(anim)        animación de fondo (Idle / Walk); no reinicia si ya suena
   *   play(anim, opts)  animación de una vez (Attack, Shoot, Hurt...) que tapa
   *                     a la de fondo hasta que termina
   */
  class Animator {
    constructor(dex, scale = 1, shiny = false) {
      this.dex = dex;
      this.shiny = shiny && hasShiny(dex);
      this.scale = scale;
      this.base = 'Idle';
      this.cur = 'Idle';
      this.frame = 0;
      this.t = 0;              // tiempo dentro del fotograma, en 1/60 s
      this.speed = 1;
      this.once = false;
      this.hold = false;       // se queda en el último fotograma (Faint)
      this.done = false;
      this.dir = 0;
      // Las hojas se cargan al dibujarse por primera vez; la run las precarga
      // todas con preload() para que no parpadeen al primer ataque.
    }

    loop(anim, speed = 1) {
      this.base = anim;
      if (!this.once && this.cur !== anim) this._start(anim, false);
      if (!this.once) this.speed = speed;
    }

    /** opts: { speed, hold } */
    play(anim, opts = {}) {
      this._start(anim, true);
      this.speed = opts.speed || 1;
      this.hold = !!opts.hold;
    }

    /** ¿Está sonando una animación de una vez sin terminar? */
    busy() { return this.once && !this.done; }

    /** Progreso 0..1 de la animación actual. */
    progress() {
      const m = animMeta(this.dex, this.cur, this.shiny);
      if (!m) return 1;
      let total = 0, before = 0;
      for (let i = 0; i < m.n; i++) { if (i < this.frame) before += m.d[i]; total += m.d[i]; }
      return total ? (before + this.t) / total : 1;
    }

    _start(anim, once) {
      this.cur = animName(this.dex, anim, this.shiny) || 'Idle';
      this.frame = 0; this.t = 0;
      this.once = once; this.done = false;
    }

    update(dt) {
      const m = animMeta(this.dex, this.cur, this.shiny);
      if (!m || this.done) return;
      this.t += dt * 60 * this.speed;
      while (this.t >= m.d[this.frame]) {
        this.t -= m.d[this.frame];
        this.frame++;
        if (this.frame >= m.n) {
          if (this.once) {
            if (this.hold) { this.frame = m.n - 1; this.done = true; return; }
            // Vuelve a la animación de fondo.
            this._start(this.base, false);
            this.speed = 1;
            return;
          }
          this.frame = 0;
        }
      }
    }

    /** Dibuja con los pies en (x, y). opts: { flash, softFlash, alpha, gray, black, color } */
    draw(ctx, x, y, opts = {}) {
      let m = animMeta(this.dex, this.cur, this.shiny);
      const curSheet = sheet(this.dex, this.cur, this.shiny);
      let s = curSheet;
      const k = PX * this.scale;
      if (s && !s.ready) {
        // Mientras carga esta animación, enseña Idle si ya está.
        const idle = sheet(this.dex, 'Idle', this.shiny);
        if (idle && idle.ready) { s = idle; m = animMeta(this.dex, 'Idle', this.shiny); }
      }
      const frame = s === curSheet ? this.frame : 0;
      if (!m || !s || !s.ready) {
        // Respaldo: bolita, por si falta el fichero.
        ctx.fillStyle = opts.color || '#6b7a94';
        ctx.beginPath(); ctx.arc(x, y - 12 * k, 8 * k, 0, 6.2832); ctx.fill();
        return;
      }
      const row = Math.min(this.dir, m.r - 1);
      const alpha = opts.alpha == null ? 1 : opts.alpha;
      if (alpha <= 0) return;
      const sx = Math.min(frame, m.n - 1) * m.w, sy = row * m.h;
      const dx = Math.round(x - m.ax * k), dy = Math.round(y - m.ay * k);
      const prev = ctx.globalAlpha;
      if (alpha < 1) ctx.globalAlpha = prev * alpha;
      const src = opts.black ? black(s.img) : opts.gray ? gray(s.img) : s.img;
      // Destello: blanco entero (enemigos) o medio blanco encima (tu Pokémon).
      if (!opts.flash || opts.softFlash) ctx.drawImage(src, sx, sy, m.w, m.h, dx, dy, m.w * k, m.h * k);
      if (opts.flash) {
        if (opts.softFlash) ctx.globalAlpha = prev * alpha * 0.55;
        ctx.drawImage(white(s.img), sx, sy, m.w, m.h, dx, dy, m.w * k, m.h * k);
      }
      ctx.globalAlpha = prev;
    }
  }

  return { PX, meta, themeColors, hasShiny, hovers, white, black, gray, animMeta, sheet, preload, trim, dirFromAngle, bodyRadius, bodyHeight,
           drawShadow, Animator, ANIMS, get sheetCount() { return sheets.size; } };
})();
