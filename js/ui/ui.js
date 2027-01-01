/* ============ ui.js — utilidades comunes de la interfaz ============
 * - Mostrar / ocultar pantallas.
 * - Sprites animados de PMD dentro de <canvas> del DOM (menú, colección,
 *   gacha...). Se registran aquí y el bucle principal los anima con tick().
 * - Sonidos de interfaz (por delegación: cualquier botón suena solo).
 * - Panel de sonido, avisos (toast), monedas, chips de tipo, estrellas.
 */
G.UI = (() => {
  const $ = id => document.getElementById(id);
  const SCREENS = ['scr-login', 'scr-test', 'scr-result', 'scr-starters', 'scr-menu',
                   'scr-dex', 'scr-upgrades', 'scr-gacha', 'scr-levelup', 'scr-pause', 'scr-over',
                   'scr-nick', 'scr-friends', 'scr-lobby', 'scr-rank', 'scr-item', 'scr-goals', 'scr-bond', 'scr-mod', 'scr-offline','scr-victory','scr-nursery','scr-homestead','scr-nobility','scr-mail','scr-specialization','scr-journey','scr-squad','scr-exchange'];

  function show(id, keepMenu = false) {
    for (const s of SCREENS) if (s !== id && !(keepMenu && s === 'scr-menu')) $(s).classList.add('hidden');
    $(id).classList.remove('hidden');
    if (id !== 'scr-journey') document.body?.classList?.remove('journey-prep-active');
  }
  function hide(id) { $(id).classList.add('hidden'); if (id === 'scr-journey') document.body?.classList?.remove('journey-prep-active'); }
  function hideAll() { for (const s of SCREENS) $(s).classList.add('hidden'); document.body?.classList?.remove('journey-prep-active'); }
  function isOpen(id) { return !$(id).classList.contains('hidden'); }

  /** Barra superior (monedas, usuario, sonido) sólo fuera de las runs. */
  function chrome(on) {
    $('topbar').classList.toggle('hidden', !on);
    $('credits-line').classList.toggle('hidden', !on);
    if (!on) $('sound-panel').classList.add('hidden');
    if (on) refreshCoins();
  }

  function refreshCoins() {
    const s = G.DB.save;
    $('coins').textContent = s ? s.coins.toLocaleString('es') : '0';
    if ($('league-coins')) $('league-coins').textContent = s ? (s.leagueCoins || 0).toLocaleString('es') : '0';
    const t = (s && s.tickets) || { t1: 0, t10: 0 };
    $('tickets-pill').innerHTML = `${G.Icons.html('ticket', 18)} ${t.t1} &nbsp;${G.Icons.html('ticket10', 18)} ${t.t10} &nbsp;${G.Icons.html('gem', 18)} ${(s && s.abilityGems) || 0}`;
    // Punto de sincronización: verde = guardado en la nube, amarillo = guardando,
    // rojo = sin conexión (se guarda en local y se sube al volver).
    const st = G.DB.guest ? 'guest' : G.DB.syncState;
    const TIP = { ok: 'Guardado en la nube', syncing: 'Guardando…', pending: 'Guardando…',
                  offline: 'Sin conexión: se subirá al volver', local: 'Guardado sólo en este navegador', guest: 'Invitado: no se guarda' };
    $('user-pill').innerHTML = G.Icons.html(G.DB.guest ? 'user' : 'crown', 18) + ' <span translate="no">' + (G.DB.guest ? G.T('Invitado') : (G.DB.user || '')) + '</span>' +
      `<i class="sync ${st}" title="${TIP[st] || ''}"></i>`;
    $('user-pill').title = (TIP[st] ? TIP[st] + ' · ' : '') + G.T('Personaliza tu tarjeta');
    $('user-pill').classList.add('nc-clickable');
    $('user-pill').onclick = () => { if (G.DB.save && G.NamecardUI) G.NamecardUI.open(); };
  }

  let toastEl = null, toastT = 0;
  function toast(msg, ms = 2200) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg;
    toastEl.style.display = 'block';
    clearTimeout(toastT);
    toastT = setTimeout(() => { toastEl.style.display = 'none'; }, ms);
  }

  function typeChips(types) {
    return types.map(t => `<span class="type" style="background:${G.U.TYPE_COLOR[t]}">${G.U.TYPE_NAME[t]}</span>`).join('');
  }

  /** Rareza: la Poké Ball que le corresponde (ver G.Icons.rarity). */
  function stars(n, size = 12) { return G.Icons.rarity(n, size > 16 ? 24 : 12); }

  // ---------------- sonido de la interfaz ----------------

  const CLICKABLE = 'button, summary, input[type=button], input[type=submit], [role=button], .btn, .menu-item, .tab, .chip, .card, .cell:not(.locked), .answer, .gen-tab';
  let lastHover = null;

  function wireSounds() {
    document.addEventListener('pointerover', e => {
      const el = e.target.closest(CLICKABLE);
      if (el && el !== lastHover && !el.disabled) G.Audio.sfx('hover');
      lastHover = el;
    });
    document.addEventListener('click', e => {
      const el = e.target.closest(CLICKABLE);
      if (!el) return;
      if (el.disabled) { G.Audio.sfx('error'); return; }
      // Los botones con su propio sonido (comprar, tirar, elegir...) lo ponen ellos.
      if (el.dataset.sfx === 'none') return;
      G.Audio.sfx(el.matches('[data-back]') ? 'back' : el.dataset.sfx || 'click');
    }, true);
  }

  /** Controles de volumen (se usan en la barra superior y en la pausa). */
  function soundControls(box) {
    const st = G.Audio.settings;
    box.innerHTML = `
      <div class="snd-row">${G.Icons.html('sound', 18)}<span>Música</span>
        <input type="range" min="0" max="100" value="${Math.round(st.music * 100)}" data-k="music"></div>
      <div class="snd-row">${G.Icons.html('sound', 18)}<span>Efectos</span>
        <input type="range" min="0" max="100" value="${Math.round(st.sfx * 100)}" data-k="sfx"></div>
      <button class="btn small ${st.muted ? 'gold' : ''}" data-mute>${st.muted ? 'Activar sonido' : 'Silenciar todo'}</button>`;
    box.querySelectorAll('input[type=range]').forEach(r => {
      r.oninput = () => G.Audio.setVolume(r.dataset.k, r.value / 100);
      r.onchange = () => G.Audio.sfx('click');
    });
    box.querySelector('[data-mute]').onclick = () => { G.Audio.toggleMute(); soundControls(box); refreshSoundIcon(); };
  }

  function refreshSoundIcon() {
    $('btn-sound').innerHTML = G.Icons.html(G.Audio.settings.muted ? 'mute' : 'sound', 20);
  }

  // ---------------- aviso legal ----------------

  const CONTACT = 'jpieratorregrosa@gmail.com';
  const REPO = 'https://github.com/JPTER78/pokesurvivor';
  let legalBack = null;

  function openLegal() {
    legalBack = SCREENS.find(s => isOpen(s)) || null;
    $('legal-mail').textContent = CONTACT;
    $('legal-mail').href = 'mailto:' + CONTACT + '?subject=Pok%C3%A9Survivor';
    $('legal-repo').textContent = REPO.replace('https://', '');
    $('legal-repo').href = REPO;
    const canDelete = G.DB.loggedIn && !G.DB.guest;
    $('legal-delete').disabled = !canDelete;
    $('legal-del-msg').textContent = canDelete ? '' : 'Inicia sesión para poder borrar tu cuenta.';
    $('scr-legal').classList.remove('hidden');
  }

  /**
   * "¿Seguro que quieres borrar la cuenta?". Las cuentas de nombre y
   * contraseña escriben su contraseña (Firebase pide confirmar quién eres);
   * las de Google la confirman en la ventana de Google al seguir.
   * Devuelve { pass } o null si se cancela.
   */
  function confirmDelete() {
    if (!G.DB.nameAccount) return Promise.resolve(confirm(G.T('Se borrarán tu cuenta y toda tu partida, para siempre. ¿Seguro?')) ? { pass: '' } : null);
    return new Promise(done => {
      const el = document.createElement('section');
      el.className = 'scr dim';
      el.style.zIndex = 70;
      el.innerHTML = `<div class="box center" style="max-width:380px">
        <h3>Borrar cuenta</h3>
        <p class="sub">Se borrarán tu cuenta y toda tu partida, para siempre. Para confirmarlo, escribe tu contraseña.</p>
        <input class="field" type="password" maxlength="128" autocomplete="current-password" style="width:100%">
        <div style="display:flex;gap:8px;margin-top:12px;justify-content:center;flex-wrap:wrap">
          <button class="btn ghost" data-a="no">Cancelar</button>
          <button class="btn danger" data-a="yes">Borrar para siempre</button>
        </div></div>`;
      document.body.appendChild(el);
      const inp = el.querySelector('input');
      const end = v => { el.remove(); done(v); };
      el.querySelector('[data-a=no]').onclick = () => end(null);
      el.querySelector('[data-a=yes]').onclick = () => { if (inp.value) end({ pass: inp.value }); else inp.focus(); };
      inp.onkeydown = e => { if (e.key === 'Enter' && inp.value) end({ pass: inp.value }); if (e.key === 'Escape') end(null); };
      setTimeout(() => inp.focus(), 50);
    });
  }

  function closeLegal() { $('scr-legal').classList.add('hidden'); }

  function wireLegal() {
    document.addEventListener('click', e => {
      if (e.target.closest('[data-legal]')) { e.preventDefault(); openLegal(); }
    });
    $('legal-close').onclick = closeLegal;
    $('legal-delete').onclick = async () => {
      const ok = await confirmDelete();
      if (!ok) return;
      $('legal-delete').disabled = true;
      const r = await G.DB.deleteAccount(ok.pass);
      if (!r.ok) { $('legal-del-msg').textContent = r.error; $('legal-delete').disabled = false; return; }
      closeLegal();
      toast('Cuenta borrada');
      G.Audio.music(null);
      G.Flow.toLogin();
    };
  }

  function initChrome() {
    G.Icons.installCss();
    wireLegal();
    G.DB.onSync(() => { if (!$('topbar').classList.contains('hidden')) refreshCoins(); });
    wireSounds();
    refreshSoundIcon();
    $('btn-sound').onclick = () => {
      const p = $('sound-panel');
      p.classList.toggle('hidden');
      if (!p.classList.contains('hidden')) soundControls(p);
    };
  }

  // ---------------- sprites en canvas del DOM ----------------

  const live = new Set();
  const portraitBoxes = new Map();
  let animAcc = 0, pendingFirstDraw = false;
  // Sólo se animan los canvas que están a la vista (la colección tiene cientos).
  const seen = new WeakMap();
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver(es => es.forEach(e => seen.set(e.target, e.isIntersecting)), { rootMargin: '80px' })
    : null;

  function sprite(cv, dex, opts = {}) {
    for (const s of live) if (s.cv === cv) live.delete(s);
    const a = new G.Sprites.Animator(dex, 1, !!opts.shiny);
    a.dir = opts.dir || 0;
    a.loop(opts.anim || 'Idle');
    const s = { cv, ctx: cv.getContext('2d'), a, dex, opts, t: opts.portrait ? 0 : Math.random() * 3, spinT: 0, sparkT: 0, drawKey: '' };
    live.add(s);
    pendingFirstDraw = true;
    if (io) io.observe(cv);
    return s;
  }

  function tick(dt) {
    if (!live.size) return;
    animAcc += dt;
    const stepAnim = animAcc >= 0.048;
    if (!stepAnim && !pendingFirstDraw) return;
    const stepDt = stepAnim ? animAcc : 0;
    if (stepAnim) animAcc = 0;
    pendingFirstDraw = false;
    const dragActive = document.body?.classList?.contains('squad-drag-active');
    for (const s of live) {
      if (!s.cv.isConnected) { live.delete(s); if (io) io.unobserve(s.cv); continue; }
      if (!stepAnim && s.drawKey) continue;
      if (io && seen.get(s.cv) === false) continue;         // fuera de la vista
      if (s.cv.offsetParent === null) continue;            // pantalla oculta
      if (dragActive && s.drawKey) continue;
      if (stepDt > 0 && !s.opts.static) s.a.update(stepDt);

      if (stepDt > 0 && !s.opts.static && s.opts.lively) {
        s.t -= stepDt;
        if (s.t <= 0) {
          s.t = G.U.rand(2.6, 4.8);
          if (Math.random() < 0.48) {
            s.a.dir = 0; // Look directly at the player and hop happily
            s.hopT = 0.72;
          } else {
            s.a.play(G.U.pick(['Attack', 'Shoot', 'Charge']));
          }
        }
      }
      if (stepDt > 0 && s.hopT > 0) s.hopT = Math.max(0, s.hopT - stepDt);
      if (stepDt > 0 && !s.opts.static && s.opts.spin) {
        s.spinT += stepDt;
        if (s.spinT > 1.4) { s.spinT = 0; s.a.dir = (s.a.dir + 7) % 8; }
      }

      const { cv, ctx } = s;
      const anim = s.opts.portrait ? 'Idle' : s.a.cur;
      const sheet = G.Sprites.sheet(s.dex, anim, !!s.opts.shiny);
      const ready = !!(sheet && sheet.ready);
      const frameIdx = s.opts.static ? 0 : s.a.frame;
      const hopBucket = s.hopT > 0 ? Math.round(s.hopT * 60) : 0;
      const nextKey = (s.opts.portrait ? 'P:' : 'S:') + s.a.cur + ':' + frameIdx + ':' + s.a.dir + ':' + hopBucket + ':' + (s.opts.silhouette ? 1 : 0) + ':' + (s.opts.shadow !== false ? 1 : 0) + ':' + (ready ? 1 : 0) + ':' + cv.width + ':' + cv.height;
      // Non-shiny canvases only repaint when animation frame, direction, sheet readiness, or size actually changes.
      if ((!s.opts.shiny || s.opts.silhouette) && s.drawKey === nextKey) {
        if (s.opts.static && ready) { live.delete(s); if (io) io.unobserve(cv); }
        continue;
      }
      s.drawKey = nextKey;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.imageSmoothingEnabled = false;

      // Compact portraits trim transparent frame padding and favor the upper body.
      // Cache bounds globally per species/shiny/row to avoid repeated GPU-stalling getImageData calls.
      if(s.opts.portrait){
        const m=G.Sprites.animMeta(s.dex,'Idle',!!s.opts.shiny);
        if(m&&ready){
          const row=Math.min(s.a.dir,m.r-1),cacheKey=s.dex+':'+(s.opts.shiny?1:0)+':'+row;
          let b=portraitBoxes.get(cacheKey);
          if(b===undefined){
            const tmp=document.createElement('canvas');tmp.width=m.w;tmp.height=m.h;const c=tmp.getContext('2d',{willReadFrequently:true});c.drawImage(sheet.img,0,row*m.h,m.w,m.h,0,0,m.w,m.h);
            const pixels=c.getImageData(0,0,m.w,m.h).data;let x0=m.w,y0=m.h,x1=-1,y1=-1;
            for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++)if(pixels[(y*m.w+x)*4+3]>8){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
            b=x1>=x0?{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1}:null;
            portraitBoxes.set(cacheKey,b);
          }
          if(b){const h=Math.min(b.h,b.w*1.1),k=.92*Math.min(cv.width/b.w,cv.height/h),frame=s.opts.static?0:Math.min(s.a.frame,m.n-1);ctx.drawImage(sheet.img,frame*m.w+b.x,row*m.h+b.y,b.w,h,(cv.width-b.w*k)/2,(cv.height-h*k)/2,b.w*k,h*k);if(s.opts.static&&ready&&!s.opts.shiny){live.delete(s);if(io)io.unobserve(cv);}continue;}
        }
      }

      // Escala entera para que los píxeles queden nítidos.
      const m = G.Sprites.animMeta(s.dex, 'Idle');
      const ay = m ? m.ay : 24;
      let k = s.opts.scale || 2;
      if (s.opts.hero) k = Math.max(1, Math.min(k, Math.floor(cv.height * 0.8 / ay)));
      s.a.scale = k / G.Sprites.PX;
      // Si no cabe de pie, se centra el cuerpo en el recuadro.
      const big = ay * k > cv.height * 0.8;
      const fx = cv.width / 2, fy = big ? cv.height / 2 + ay * k * 0.45 : cv.height * 0.88;
      const hopPhase = s.hopT > 0 ? 1 - s.hopT / 0.72 : 0;
      const hopY = s.hopT > 0 ? Math.abs(Math.sin(hopPhase * Math.PI * 2)) * (6 * k) * (1 - hopPhase * 0.25) : 0;
      const shadowScale = s.hopT > 0 ? 1 - Math.sin(hopPhase * Math.PI) * 0.26 : 1;

      if (s.opts.shadow !== false && !s.opts.silhouette) {
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.beginPath(); ctx.ellipse(fx, fy, 9 * k * shadowScale, 3.4 * k * shadowScale, 0, 0, 6.2832); ctx.fill();
      }
      if (s.opts.silhouette) {
        s.a.draw(ctx, fx, fy - hopY, { black: true, alpha: 0.55 });
      } else {
        s.a.draw(ctx, fx, fy - hopY);
      }
      if (s.hopT > 0 && !s.opts.silhouette) {
        ctx.save();
        ctx.globalAlpha = Math.sin(hopPhase * Math.PI);
        ctx.font = `800 ${Math.max(12, 6 * k)}px "Segoe UI", sans-serif`;
        ctx.fillStyle = '#ffe57f';
        ctx.strokeStyle = 'rgba(12, 24, 52, 0.9)';
        ctx.lineWidth = 3;
        const markX = fx + 8 * k, markY = Math.max(16, fy - ay * k - hopY - 2 * k);
        ctx.strokeText('♪', markX, markY);
        ctx.fillText('♪', markX, markY);
        ctx.restore();
      }

      // Centelleos alrededor de los shiny: cada uno nace en un sitio al azar.
      if (s.opts.shiny && !s.opts.silhouette && stepDt > 0) {
        s.tw = s.tw || [];
        s.sparkT -= stepDt;
        if (s.sparkT <= 0 && s.tw.length < 4) {
          s.sparkT = G.U.rand(0.18, 0.45);
          s.tw.push({ x: fx + G.U.rand(-0.32, 0.32) * cv.width, y: G.U.rand(0.12, 0.7) * cv.height, t: 0, life: G.U.rand(0.5, 0.8) });
        }
        for (let i = s.tw.length - 1; i >= 0; i--) {
          const w = s.tw[i];
          w.t += stepDt;
          if (w.t >= w.life) { s.tw.splice(i, 1); continue; }
          G.Icons.twinkle(ctx, w.x, w.y, w.t / w.life, Math.max(2, k));
        }
        ctx.globalAlpha = 1;
      }
      if (s.opts.static && ready && !s.opts.shiny) { live.delete(s); if (io) io.unobserve(cv); }
    }
  }

  /** Crea un <canvas> con un sprite animado (para rejillas). */
  function spriteCanvas(dex, w, h, opts) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    sprite(cv, dex, opts);
    return cv;
  }

  return { $, show, hide, hideAll, isOpen, chrome, refreshCoins, toast, typeChips, stars, confirmDelete,
           sprite, spriteCanvas, tick, initChrome, soundControls };
})();
