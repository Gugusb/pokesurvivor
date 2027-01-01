/* ============ settings.js — ajustes de este dispositivo ============
 * Se guardan en el navegador (no en la cuenta): cada PC o móvil tiene los
 * suyos. El volumen lo guarda audio.js aparte.
 *
 *   quality     'auto' | 'high' | 'mid' | 'low'   efectos y partículas
 *   dmgNumbers  true/false                        números de daño
 *   calm        true/false                        menos sacudidas y destellos
 *   fps         true/false                        contador de FPS
 *   stick       0.8 | 1 | 1.25                    tamaño del joystick táctil
 *
 *   G.Settings.get('quality')  ·  G.Settings.set('fps', true)  ·  G.Settings.on(fn)
 *   G.Settings.fx   nivel efectivo 0 (bajo) .. 2 (alto), ya resuelto el 'auto'
 */
G.Settings = (() => {
  const KEY = 'ps.settings';
  const DEF = { quality: 'auto', dmgNumbers: true, calm: false, fps: false, stick: 1, zoom: 1, castMode: 'auto', manualAim: false, autoMode: false, hostileRed:false, koFx: true, dimSkillFx: false, reduceEnvFx: false, runSpeed:1, activeItem: 'superpotion' };
  let s = Object.assign({}, DEF);
  try { Object.assign(s, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* nada */ }
  const zoomValue = v => typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(0.5, Math.min(1.5, v)) * 20) / 20 : 1;
  s.zoom = zoomValue(s.zoom);
  s.manualAim=s.manualAim===true;s.autoMode=s.autoMode===true;s.hostileRed=s.hostileRed===true;s.koFx=s.koFx!==false;s.dimSkillFx=s.dimSkillFx===true;s.reduceEnvFx=s.reduceEnvFx===true;s.runSpeed=[1,1.5,2,3].includes(s.runSpeed)?s.runSpeed:1;
  if(!['auto','toggle','click'].includes(s.castMode))s.castMode='auto';
  if(!['superpotion','none'].includes(s.activeItem))s.activeItem='superpotion';
  const fns = new Set();

  // Calidad automática: empieza alta (media en móvil) y baja si va a tirones.
  const touchy = matchMedia('(pointer: coarse)').matches;
  let autoLevel = touchy ? 1 : 2;
  let acc = 0, frames = 0, slowT = 0, fastT = 0;

  function save() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* nada */ } }
  function get(k) { return s[k]; }
  function set(k, v) { if(k==='runSpeed'&&![1,1.5,2,3].includes(v))return; if(['manualAim','autoMode','hostileRed','koFx','dimSkillFx','reduceEnvFx'].includes(k)&&typeof v!=='boolean')return; if(k==='castMode'&&!['auto','toggle','click'].includes(v))return;if(k==='activeItem'&&!['superpotion','none'].includes(v))return;if (k === 'zoom') v = zoomValue(v); s[k] = v; save(); fns.forEach(fn => { try { fn(k, v); } catch (e) { /* nada */ } }); }

  /** Lo llama el bucle del juego en cada fotograma (sólo durante la partida). */
  function sample(dt) {
    if (s.quality !== 'auto' || dt <= 0) return;
    acc += dt; frames++;
    if (acc < 1) return;
    const fps = frames / acc;
    acc = 0; frames = 0;
    // 3 s seguidos por debajo de 45 FPS: baja un nivel; 8 s por encima de 57: sube.
    if (fps < 45) { slowT++; fastT = 0; } else if (fps > 57) { fastT++; slowT = 0; } else { slowT = fastT = 0; }
    if (slowT >= 3 && autoLevel > 0) { autoLevel--; slowT = 0; }
    if (fastT >= 8 && autoLevel < (touchy ? 1 : 2)) { autoLevel++; fastT = 0; }
  }

  return {
    get, set, sample, DEF,
    on(fn) { fns.add(fn); },
    get all() { return Object.assign({}, s); },
    get fx() { return s.quality === 'auto' ? autoLevel : s.quality === 'high' ? 2 : s.quality === 'mid' ? 1 : 0; },
    get autoLevel() { return autoLevel; },
    get touch() { return touchy; }
  };
})();
