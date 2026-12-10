/* ============ settings-ui.js — pantalla de Ajustes (PC y móvil) ============
 * Se abre por encima de lo que haya (menú o pausa) y al cerrar vuelve ahí.
 * Pestañas: Sonido · Gráficos · Controles · Cuenta · Acerca de.
 * Los ajustes son de este dispositivo (G.Settings / G.Audio en el navegador).
 */
G.SettingsUI = (() => {
  G.I18n.add({'Guardar expedición':'Expedition save','Velocidad preferida':'Preferred speed','Desbloquea velocidades en los paquetes.':'Unlock game speeds in card packs.','Unificar ataques enemigos':'Unify enemy attack colors','Muestra los proyectiles y avisos enemigos en rojo.':'Show enemy projectiles and warnings in red.','Botín de la aventura':'Adventure loot','Sin botín adicional':'No additional loot','Incubación acelerada':'Egg hatching accelerated','Tirar ×100 ·':'Pull ×100 ·','Speed not unlocked':'Speed not unlocked'});
  G.I18n.addChinese({'Guardar expedición':'远征存档','Velocidad preferida':'偏好游戏速度','Desbloquea velocidades en los paquetes.':'从卡包解锁更多游戏速度。','Unificar ataques enemigos':'统一敌方攻击颜色','Muestra los proyectiles y avisos enemigos en rojo.':'将敌方弹幕和攻击预警统一显示为红色。','Botín de la aventura':'本局战利品','Sin botín adicional':'本局没有额外战利品','Incubación acelerada':'孵蛋加速','Tirar ×100 ·':'抽取 ×100 ·','Speed not unlocked':'尚未解锁此游戏速度'});
  G.I18n.add({'Arrastra para moverte, toca un ataque para cambiarlo y usa el botón superior derecho para pausar. Puedes jugar en vertical u horizontal.':'Drag to move, tap an attack to switch, and use the top-right button to pause. Portrait and landscape are supported.'});
  G.I18n.addChinese({'Arrastra para moverte, toca un ataque para cambiarlo y usa el botón superior derecho para pausar. Puedes jugar en vertical u horizontal.':'拖动屏幕移动，点击技能切换攻击，右上角按钮暂停；支持竖屏与横屏游玩。'});
  G.I18n.add({'Apuntado manual':'Manual aiming','Controla la dirección con las flechas o la palanca derecha. Al soltar, conserva la última dirección.':'Aim with arrow keys or the right stick. Release to keep your last direction.','apuntar':'aim','Apuntar':'Aim','Izquierda: moverse · derecha: apuntar':'Left: move · right: aim','Arrastra para moverte · habilidades a la derecha':'Drag to move · skills on the right','Modo automático':'Auto mode','El capitán lanza automáticamente la habilidad seleccionada y esquiva peligros cada segundo. Sigue permitiendo Mega, Z y objetos manuales.':'Captain auto-casts the selected skill and steers to evade hazards every 1s. Mega, Z-Move, active items, and manual movement still work.','alternar modo automático':'toggle auto mode'});
  G.I18n.addChinese({'Apuntado manual':'手动索敌','Controla la dirección con las flechas o la palanca derecha. Al soltar, conserva la última dirección.':'用方向键或右侧轮盘控制攻击方向，松开后保持最后朝向。','apuntar':'控制攻击方向','Apuntar':'瞄准','Izquierda: moverse · derecha: apuntar':'左侧移动 · 右侧瞄准','Arrastra para moverte · habilidades a la derecha':'拖动移动 · 右侧切换技能','Modo automático':'自动模式','El capitán lanza automáticamente la habilidad seleccionada y esquiva peligros cada segundo. Sigue permitiendo Mega, Z y objetos manuales.':'开启后队长会自动释放选中的技能，并每秒决策一次避伤走位（75%最优/15%保持/10%随机）；仍可手动 Mega、Z 招式与主动道具。','alternar modo automático':'开关自动模式'});
  G.I18n.add({'Todos los huecos pueden actuar a la vez. El seleccionado es principal; los demás usan la mitad de agilidad y aguante.':'All slots can act together. The selected slot is primary; others use half agility and stamina.','Principal':'Primary','Secundario':'Secondary','Agilidad efectiva':'Effective agility','Aguante efectivo':'Effective stamina'});
  G.I18n.addChinese({'Todos los huecos pueden actuar a la vez. El seleccionado es principal; los demás usan la mitad de agilidad y aguante.':'所有技能槽可同时释放。选中槽为主要技能，其余技能按一半敏捷与耐力结算。','Principal':'主','Secundario':'副','Agilidad efectiva':'结算敏捷','Aguante efectivo':'结算耐力'});
  G.I18n.add({
    'Efectos visuales':'Visual effects',
    'Controla por separado los efectos de derrota, habilidades aliadas y entorno.':'Independently toggle defeat effects, ally skill visibility, and environment effects.',
    'Efectos de derrota':'Defeat (KO) effects',
    'Muestra partículas, destellos y ondas al derrotar enemigos.':'Show splash particles, rings, and impact cues when enemies are defeated.',
    'Atenuar efectos de habilidades aliadas':'Dim ally skill effects',
    'Reduce la opacidad y partículas de los ataques de tu equipo sin atenuar los ataques enemigos.':'Lower opacity and particle clutter for your team’s skills while keeping enemy attacks clear.',
    'Reducir efectos ambientales':'Reduce environment effects',
    'Reduce partículas y tinte de clima, brillos del agua/lava, balanceo de hierba y viñeta.':'Cut back weather particles/tint, water & lava shimmer, swaying grass, and screen vignette.'
  });
  G.I18n.addChinese({
    'Efectos visuales':'特效开关',
    'Controla por separado los efectos de derrota, habilidades aliadas y entorno.':'可按需分别开关击败特效、削弱我方技能特效与减少环境特效。',
    'Efectos de derrota':'开启击败特效',
    'Muestra partículas, destellos y ondas al derrotar enemigos.':'击败敌人时显示飞溅粒子、光环与击败震动特效；关闭后可提升团战清晰度。',
    'Atenuar efectos de habilidades aliadas':'削弱我方技能特效',
    'Reduce la opacidad y partículas de los ataques de tu equipo sin atenuar los ataques enemigos.':'降低我方弹幕、光柱、斩击、区域招式与连携特效的透明度与粒子密度，不影响敌方攻击显示。',
    'Reducir efectos ambientales':'减少环境特效',
    'Reduce partículas y tinte de clima, brillos del agua/lava, balanceo de hierba y viñeta.':'减少天气粒子与屏幕色调、水面/熔岩闪烁、草丛晃动、泉水星点与屏幕暗角。'
  });
  const $ = G.UI.$;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const VERSION = '0.43.0-alpha.88 · 2026-11-28';
  const REPO = 'https://github.com/Gugusb/pokesurvivor';
  let tab = 'sound';

  function init() {
    document.querySelectorAll('#set-tabs .gen-tab').forEach(b => { b.onclick = () => { tab = b.dataset.t; render(); }; });
    G.Settings.on((key) => { if (key === 'zoom' && G.Camera && !(G.Dev && G.Dev.canUse())) G.Camera.setViewMultiplier(1 / G.Settings.get('zoom')); });
    $('set-close').onclick = close;
    $('journey-settings').onclick=()=>open('expedition');
    $('btn-settings').innerHTML = G.Icons.html('gear', 20);
    $('btn-settings').onclick = () => open();
    $('btn-pause-settings').onclick = () => open('sound');
    // Pantalla completa (si el navegador la permite; en iPhone, cómo conseguirla).
    if (canFull() || iosTip()) {
      $('btn-full').classList.remove('hidden');
      $('btn-full').innerHTML = G.Icons.html('full', 20);
      $('btn-full').onclick = toggleFull;
    }
  }

  function open(t) {
    if (t) tab = t;
    $('scr-settings').classList.remove('hidden');
    render();
  }
  function close() { if($('scr-settings').contains(document.activeElement))document.activeElement.blur();$('scr-settings').classList.add('hidden'); }
  const isOpen = () => !$('scr-settings').classList.contains('hidden');

  // ---------------- pantalla completa ----------------
  function canFull() { return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled); }
  function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  // iPhone: Safari no deja poner una web a pantalla completa (por eso a veces
  // no salía la opción). Sí se puede abriéndola desde la pantalla de inicio.
  const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => !!navigator.standalone || (window.matchMedia && matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches);
  function iosTip() { return IOS && !canFull() && !standalone(); }
  const IOS_TIP = 'En iPhone, Safari no deja poner las webs a pantalla completa. Pulsa Compartir y luego "Añadir a pantalla de inicio": abriendo el juego desde ese icono se juega a pantalla completa.';
  function toggleFull() {
    if (!canFull()) { if (iosTip()) G.UI.toast(IOS_TIP, 9000); return; }
    if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else {
      const el = document.documentElement;
      const p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
      if (p && p.catch) p.catch(() => {});
    }
    setTimeout(() => { if (isOpen()) render(); }, 300);
  }

  // ---------------- piezas ----------------
  function section(title, sub) { return `<h3 class="set-h">${esc(title)}</h3>${sub ? `<p class="sub">${sub}</p>` : ''}`; }
  function toggle(key, label, desc) {
    const on = !!G.Settings.get(key);
    return `<div class="set-row"><div class="grow"><b>${esc(label)}</b><small>${esc(desc)}</small></div>
      <button class="btn small switch ${on ? 'gold' : ''}" data-k="${key}">${on ? 'Sí' : 'No'}</button></div>`;
  }
  function choice(key, opts) {
    const cur = G.Settings.get(key);
    return `<div class="chips set-chips">${opts.map(([v, l]) => `<button class="chip ${v === cur ? 'on' : ''}" data-k="${key}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
  }

  function render() {
    document.querySelectorAll('#set-tabs .gen-tab').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    const box = $('set-body');
    box.removeAttribute('translate');
    box.scrollTop = 0;
    if (tab === 'sound') {
      box.innerHTML = section('Sonido') + '<div id="set-sound" class="sound-inline"></div>';
      G.UI.soundControls($('set-sound'));
    } else if (tab === 'gfx') {
      const auto = ['baja', 'media', 'alta'][G.Settings.autoLevel];
      box.innerHTML = section('Idioma', 'El juego se recarga al cambiarlo.')
        + `<div class="chips set-chips" translate="no">${[['es', 'Español'], ['en', 'English'], ['zh', '简体中文']].map(([v, l]) =>
             `<button class="chip ${G.I18n.lang === v ? 'on' : ''}" data-lang="${v}">${l}</button>`).join('')}</div>`
        + section('Calidad', 'Cuántos efectos y partículas se dibujan. <b>Auto</b> la baja sola si el juego va a tirones (ahora: ' + auto + ').')
        + choice('quality', [['auto', 'Auto'], ['high', 'Alta'], ['mid', 'Media'], ['low', 'Baja']])
        + section('Efectos visuales', 'Controla por separado los efectos de derrota, habilidades aliadas y entorno.')
        + toggle('koFx', 'Efectos de derrota', 'Muestra partículas, destellos y ondas al derrotar enemigos.')
        + toggle('dimSkillFx', 'Atenuar efectos de habilidades aliadas', 'Reduce la opacidad y partículas de los ataques de tu equipo sin atenuar los ataques enemigos.')
        + toggle('reduceEnvFx', 'Reducir efectos ambientales', 'Reduce partículas y tinte de clima, brillos del agua/lava, balanceo de hierba y viñeta.')
        + section('Pantalla')
        + `<div class="set-row"><div class="grow"><label for="set-zoom"><b>${G.T('Zoom de cámara')}</b></label><small>${G.T('Aléjate para ver más del camino o acércate a tu Pokémon.')}</small></div><output id="set-zoom-value" for="set-zoom" translate="no">${Math.round(G.Settings.get('zoom') * 100)}%</output></div>
           <input id="set-zoom" type="range" min="0.5" max="1.5" step="0.05" value="${G.Settings.get('zoom')}" aria-label="${G.T('Zoom de cámara')}">
           <div class="row between"><span class="note">50%</span><button id="set-zoom-reset" class="btn small ghost">${G.T('Restablecer zoom')}</button><span class="note">150%</span></div>`
        + toggle('hostileRed','Unificar ataques enemigos','Muestra los proyectiles y avisos enemigos en rojo.')
        + toggle('dmgNumbers', 'Números de daño', 'Los números que salen al golpear y al recibir daño.')
        + toggle('calm', 'Menos sacudidas y destellos', 'La cámara tiembla menos y los fogonazos son suaves.')
        + toggle('fps', 'Mostrar FPS', 'Fotogramas por segundo, en la esquina de abajo.')
        + (canFull() ? `<div class="set-row"><div class="grow"><b>Pantalla completa</b><small>Sin barras del navegador.</small></div>
             <button class="btn small" id="set-full">${isFull() ? 'Salir' : 'Activar'}</button></div>`
           : iosTip() ? `<div class="set-row"><div class="grow"><b>Pantalla completa</b><small>${esc(IOS_TIP)}</small></div></div>` : '');
    } else if (tab === 'ctl') {
      box.innerHTML = section('Uso de movimientos','Todos los huecos pueden actuar a la vez. El seleccionado es principal; los demás usan la mitad de agilidad y aguante.')
        + choice('castMode',[['auto','Siempre activo'],['toggle','Activar o desactivar'],['click','Un lanzamiento por clic']])
        + section('Velocidad preferida','Desbloquea velocidades en los paquetes.')
        + choice('runSpeed',[[1,'1×'],[1.5,'1.5×'],[2,'2×'],[3,'3×']])
        + toggle('manualAim','Apuntado manual','Controla la dirección con las flechas o la palanca derecha. Al soltar, conserva la última dirección.')
        + toggle('autoMode','Modo automático','El capitán lanza automáticamente la habilidad seleccionada y esquiva peligros cada segundo. Sigue permitiendo Mega, Z y objetos manuales.')
        + section('En móvil o tablet')
        + `<p class="sub">Arrastra para moverte, toca un ataque para cambiarlo y usa el botón superior derecho para pausar. Puedes jugar en vertical u horizontal.</p>`
        + `<div class="set-row"><div class="grow"><b>Tamaño del joystick</b><small>Cuánto hay que arrastrar el dedo.</small></div></div>`
        + choice('stick', [[0.8, 'Pequeño'], [1, 'Normal'], [1.25, 'Grande']])
        + section('En PC')
        + `<div class="keys">
             <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>${G.Settings.get('manualAim')?'':' o flechas'}</div><span>moverse</span>
             ${G.Settings.get('manualAim')?'<div>↑ ↓ ← →</div><span>'+G.T('apuntar')+'</span>':''}
             <div><kbd>1</kbd>–<kbd>4</kbd> o clic en el icono</div><span>elegir ataque</span>
             <div><kbd>0</kbd></div><span>usar objeto activo</span>
             <div><kbd>H</kbd></div><span>${G.T('alternar modo automático')}</span>
             <div><kbd>Q</kbd> / <kbd>Tab</kbd></div><span>ataque anterior / siguiente</span><div><kbd>E</kbd></div><span>Mochila de combate</span>
             <div><kbd>Esc</kbd> o <kbd>P</kbd></div><span>pausa</span>
             <div><kbd>1</kbd>–<kbd>9</kbd></div><span>elegir carta al subir de nivel</span>
           </div>`;
    } else if(tab==='expedition'){G.ExpeditionSave.settings(box);
    } else if (tab === 'dev') {
      if (G.Dev) G.Dev.renderSettings(box);
      else box.textContent = '';
    } else if (tab === 'acc') {
      renderAccount(box);
    } else {
      box.innerHTML = `<div class="about-logo">PokéSurvivor</div><p class="sub center">Versión ${esc(VERSION)}</p>`
        + `<p class="sub">Juego de fans <b>gratuito y sin ánimo de lucro</b>: sin anuncios ni compras. Pokémon y sus personajes son propiedad de Nintendo, Creatures y GAME FREAK; este proyecto no está afiliado a ellos.</p>`
        + section('Créditos')
        + `<ul class="credits">
             <li><b>Sprites:</b> PMD SpriteCollab y sus artistas (CC BY-NC 4.0).</li>
             <li><b>Datos de los Pokémon:</b> PokéAPI.</li>
             <li><b>Música y sonidos:</b> originales, generados por el propio juego.</li>
             <li><b>Fuente:</b> Pixelify Sans (OFL).</li>
           </ul>`
        + `<div class="row wrap" style="justify-content:center;gap:8px">
             ${window.PS_PAGES ? `<a class="btn small" href="${G.I18n.lang === 'en' ? 'en/guide/' : 'guia/'}" target="_blank">Guía y preguntas</a>
             <a class="btn small" href="${G.I18n.lang === 'en' ? 'en/pokedex/' : 'pokedex/'}" target="_blank">Pokédex</a>` : ''}
             <button class="btn small" data-legal>Aviso legal y privacidad</button>
             <a class="btn small" href="contacto/" target="_blank" rel="noopener">Contacto</a>
             <a class="btn small" href="${REPO}" target="_blank" rel="noopener">Código (GitHub)</a>
           </div>`;
    }
    wire(box);
  }

  function renderAccount(box) {
    const st = G.DB.guest ? 'guest' : G.DB.syncState;
    const SYNC = { ok: 'Guardado en la nube', syncing: 'Guardando…', pending: 'Progreso guardado aquí; pendiente de sincronizar',
                   offline: 'Sin conexión: se subirá al volver', local: 'Guardado sólo en este navegador', guest: 'Invitado: no se guarda' };
    if (G.DB.guest) {
      box.innerHTML = section('Cuenta', 'Estás jugando como <b>invitado</b>: tu progreso no se guarda al salir.')
        + `<button class="btn gold" id="set-login">Crear cuenta o entrar</button>`;
      return;
    }
    const nick = G.Social.me ? G.Social.me.name : (G.DB.user || '');
    const kind = G.DB.mode === 'local' ? 'Cuenta de este navegador' : G.DB.nameAccount ? 'Nombre y contraseña' : 'Google';
    box.innerHTML = section('Cuenta')
      + `<div class="set-row"><div class="grow"><b>Apodo</b><small>Es único y no se puede cambiar.</small></div><span class="gold" translate="no">${esc(nick)}</span></div>`
      + `<div class="set-row"><div class="grow"><b>Tipo de cuenta</b></div><span>${esc(kind)}</span></div>`
      + `<div class="set-row"><div class="grow"><b>Partida</b></div><span>${esc(SYNC[st] || st)}</span></div>`
      + `<div class="row wrap" style="gap:8px;margin-top:12px">
           <button class="btn" id="set-logout">Cerrar sesión</button>
           <button class="btn danger" id="set-delete">Borrar cuenta</button>
         </div><p class="note" id="set-msg"></p>`;
  }

  function wire(box) {
    box.querySelectorAll('.switch[data-k]').forEach(b => { b.onclick = () => { G.Settings.set(b.dataset.k, !G.Settings.get(b.dataset.k)); render(); }; });
    box.querySelectorAll('.chip[data-k]').forEach(b => {
      if(b.dataset.k==='runSpeed'&&!G.CardPacks.speedAllowed(G.DB.save,+b.dataset.v)){b.disabled=true;b.textContent+=' · '+G.T('Bloqueado');}
      b.onclick = () => { const v = b.dataset.v; G.Settings.set(b.dataset.k, isNaN(+v) ? v : +v);if(b.dataset.k==='runSpeed')G.Game.setSpeed(+v);render(); };
    });
    const zoom = $('set-zoom');
    if (zoom) {
      zoom.oninput = () => { G.Settings.set('zoom', Number(zoom.value)); $('set-zoom-value').textContent = Math.round(G.Settings.get('zoom') * 100) + '%'; };
      $('set-zoom-reset').onclick = () => { zoom.value = 1; zoom.oninput(); };
    }
    const full = $('set-full'); if (full) full.onclick = toggleFull;
    box.querySelectorAll('[data-lang]').forEach(b => { b.onclick = () => { if (b.dataset.lang !== G.I18n.lang) G.I18n.set(b.dataset.lang); }; });
    const lo = $('set-login'); if (lo) lo.onclick = () => { close(); leave(); };
    const out = $('set-logout'); if (out) out.onclick = () => { close(); leave(); };
    const del = $('set-delete');
    if (del) del.onclick = async () => {
      const ok = await G.UI.confirmDelete();
      if (!ok) return;
      del.disabled = true;
      const r = await G.DB.deleteAccount(ok.pass);
      if (!r.ok) { $('set-msg').textContent = r.error; del.disabled = false; return; }
      close();
      G.UI.toast('Cuenta borrada');
      G.Audio.music(null);
      G.Flow.toLogin();
    };
  }

  /** Cerrar sesión (si estás en una partida, se abandona). */
  function leave() {
    if (G.DB.guest && !confirm('Eres invitado: se perderá todo el progreso. ¿Salir?')) return;
    if (G.Game.state !== 'ui' && G.Game.quit?.()===false)return;
    G.Audio.music(null);
    G.DB.logout().then(() => G.Flow.toLogin());
  }

  return { init, open, close, get version(){return VERSION.split(' · ')[0];}, get isOpen() { return isOpen(); } };
})();
