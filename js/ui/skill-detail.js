/* Interactive skill detail modal used by squad details, backpack pause view and Pokédex. */
G.SkillDetail = (() => {
  const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;
  const T = s => G.T ? G.T(s) : s;
  const fmt = (n, d = 1) => d===0 ? String(Math.round(n)) : G.Moves.displayNumber(n);

  const MECH_LABEL = {
    punch: ['Puño', 'Punch', '拳击'],
    sound: ['Sonido', 'Sound', '声音'],
    whip: ['Látigo', 'Whip', '鞭打'],
    kick: ['Patada', 'Kick', '踢击'],
    bite: ['Mordisco', 'Bite', '啃咬'],
    club: ['Garrote', 'Club', '棍棒'],
    'recoil-dash': ['Retroceso', 'Recoil dash', '反冲突进'],
    'vortex-mine': ['Vórtice', 'Vortex trap', '漩涡陷阱'],
    'weather-ball': ['Meteorobola', 'Weather ball', '气象球'],
    'contrary-leaf-storm': ['Respondón', 'Contrary scaling', '唱反调叠层'],
    shuriken: ['Shuriken', 'Shuriken', '手里剑'],
    'sound-boomerang': ['Sonido', 'Sound', '声波回刃'],
    'sound-melee': ['Sonido', 'Sound', '声波近战'],
    'sound-cone': ['Sonido', 'Sound', '声波扇形'],
    'sound-buff': ['Sonido', 'Sound', '声波增益'],
    'kick-projectile': ['Patada', 'Kick', '踢击投射'],
    'heal-on-hit-buff': ['Sostén', 'Support pulse', '鼓舞脉冲']
  };

  const PREF_LABEL = {
    damage: ['Daño', 'Damage', '伤害'],
    count: ['Cantidad', 'Count', '数量'],
    capacity: ['Capacidad', 'Capacity', '上限'],
    pierce: ['Perforación', 'Pierce', '穿透'],
    cd: ['Recarga', 'Cooldown', '冷却'],
    tick: ['Intervalo', 'Tick interval', '跳频间隔'],
    size: ['Tamaño', 'Size', '尺寸'],
    reach: ['Alcance', 'Reach', '射程'],
    radius: ['Radio', 'Radius', '范围'],
    angle: ['Ángulo', 'Arc', '扇角'],
    arc: ['Ángulo', 'Arc', '扇角'],
    width: ['Ancho', 'Width', '宽度'],
    search: ['Búsqueda', 'Search range', '索敌范围'],
    blastBonus: ['Radio explosivo','Blast radius','爆炸半径'],
    duration: ['Duración', 'Duration', '持续时间'],
    dur: ['Duración', 'Duration', '持续时间'],
    spin: ['Giro', 'Spin speed', '转速'],
    speed: ['Velocidad', 'Speed', '转速'],
    rate: ['Cadencia', 'Fire rate', '射速'],
    stacks: ['Acumulaciones', 'Max stacks', '最大层数'],
    amount: ['Potencia', 'Effect', '每层效果']
  };

  const STAT_LABEL = {
    atk: ['Ataques', 'Attacks', '双攻'],
    spd: ['Velocidad', 'Speed', '移速'],
    def: ['Defensas', 'Defenses', '双防'],
    regen: ['Regeneración', 'Missing HP regen/s', '已损生命回复/秒']
  };

  function node(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function prefName(key) {
    const row = PREF_LABEL[key];
    return row ? L(...row) : key;
  }

  function kindDesc(kind) {
    return ({
      projectile: L('Dispara proyectiles hacia el enemigo cercano.', 'Fires projectiles toward nearby foes.', '向最近敌人发射投射物。'),
      melee: L('Corte o golpe en arco frontal.', 'Strikes in an arc around the user.', '以自身为圆心挥出扇形近战斩击/重击。'),
      beam: L('Rayo penetrante en línea recta.', 'Fires a piercing beam.', '沿方向射出贯穿直线的能量柱。'),
      orbit: L('Orbes defensivos que giran alrededor.', 'Orbiting projectiles circle the user.', '召唤环绕自身旋转的护体弹体。'),
      nova: L('Libera ondas compactas bajo varios enemigos cercanos y añade 1 Marca de Floración a todos los enemigos en el área (máx. 4 por onda; a 10 capas explota por 300% de At.+At.Esp. del capitán).', 'Blooms compact waves under nearby foes, adding 1 Bloom Mark to all enemies in range (up to 4 per wave; explodes at 10 stacks for 300% captain Atk+Sp.Atk).', '选择周围若干名敌人并在脚下绽放轻量波环，范围内所有敌人均叠加1层绽放标记（每环最多4名；满10层按队长物攻+特攻的300%盛开爆炸）。'),
      aura: L('Expande una gran onda desde el usuario y añade 1 Marca de Floración a todos los enemigos en el área (máx. 6; a 10 capas explota por 300% de At.+At.Esp. del capitán).', 'Expands a huge wave from the caster, adding 1 Bloom Mark to all enemies in range (up to 6; explodes at 10 stacks for 300% captain Atk+Sp.Atk).', '以自身为中心向外推进超大范围波环，范围内所有敌人均叠加1层绽放标记（最多6名；满10层按队长物攻+特攻的300%盛开爆炸）。'),
      buff: L('Mejora temporal acumulable de combate.', 'Stacking temporary combat buff.', '周期性为自身叠加持续战斗增益（辅助效果）。'),
      boomerang: L('Proyectil que va y regresa golpeando ambos trayectos.', 'Throws and returns, hitting twice.', '投出并折返，去程与回程均可命中。'),
      chain: L('Salta entre enemigos cercanos.', 'Chains between nearby enemies.', '命中后在附近敌人之间连续弹跳。'),
      mine: L('Trampas que explotan al pisarlas.', 'Explosive mines placed on the field.', '在地面布设地雷，敌人踩中或超时引爆。'),
      meteor: L('Impactos retardados desde lo alto con daño de área.', 'Delayed area strikes onto foes.', '锁定敌人位置落下带延迟的区域打击。'),
      turret: L('Al empezar se despliegan todas las torretas permanentes. Cada uso añade una salva explosiva (500% por bala al impactar o agotar el alcance) y recoloca las que superan media arena.', 'Start at full permanent turret capacity. Each cast queues one explosive volley (500% per shot on contact or at max travel) and recalls turrets beyond half the arena length.', '开战时按上限部署永久炮台。每次施法为每座炮台累积一轮爆破弹，命中敌人或飞至极限距离时爆炸，每发造成普通子弹500%的范围伤害。施法时距主人超过半个场地长度的炮台重新部署至屏幕内。'),
      dash: L('Arremetida lineal que atraviesa enemigos.', 'Linear dash through enemies.', '向目标方向高速突进并冲击路径敌人。'),
      trail: L('Deja zonas persistentes a tu paso.', 'Leaves damaging zones as you move.', '在移动或目标轨迹留下持续伤害区域。'),
      cone: L('Descarga múltiple en abanico corto.', 'Short-range cone volley.', '向前方扇形区域倾泻多段短程弹幕。')
    })[kind] || '';
  }

  function formatParamsList(p, kind) {
    const items = [];
    if(kind==='turret')items.push([L('Duración','Duration','持续时间'),'∞'],[L('Radio explosivo','Blast radius','爆炸半径'),String(80+(p.blastBonus||0))]);
    if (p.cd != null) items.push([L('Recarga', 'CD', '冷却'), G.Moves.cooldownText(p.cd)]);
    if (kind === 'buff') {
      if (p.stat) items.push([L('Atributo', 'Stat', '增益项'), L(...(STAT_LABEL[p.stat] || [p.stat, p.stat, p.stat]))]);
      if (p.amount != null) items.push([L('Por capa', 'Per stack', '每层效果'), fmt(p.amount * 100) + '%']);
      if (p.stacks != null) items.push([L('Máx. capas', 'Max stacks', '最大层数'), String(Math.round(p.stacks))]);
      if (p.dur != null) items.push([L('Duración', 'Duration', '持续'), fmt(p.dur) + ' s']);
      return items;
    }
    if (p.dmg != null) items.push([L('Multiplicador', 'Multiplier', '伤害倍率'), '×' + G.Moves.displayNumber(p.dmg)]);
    if (p.count != null) items.push([kind === 'nova' ? L('Objetivos', 'Targets', '索敌数量') : L('Cantidad', 'Count', '数量'), String(Math.round(p.count))]);
    if (p.pierce != null && p.pierce > 0) items.push([L('Perforación', 'Pierce', '穿透'), String(Math.round(p.pierce))]);
    if (p.radius != null) items.push([kind === 'beam' || kind === 'dash' || kind === 'boomerang' ? L('Alcance', 'Reach', '射程/冲程') : L('Radio', 'Radius', '范围/半径'), fmt(p.radius, 1)]);
    if (p.arc != null) items.push([L('Ángulo', 'Arc', '扇角'), Math.min(360, Math.round(p.arc * 180 / Math.PI)) + '°']);
    if (p.width != null) items.push([L('Ancho', 'Width', '宽度'), fmt(p.width, 1)]);
    if (p.life != null && (kind === 'cone' || kind === 'projectile' || kind === 'nova')) items.push([L('Vida útil', 'Lifetime', '弹道寿命'), fmt(p.life) + ' s']);
    if (kind!=='turret'&&p.dur != null) items.push([L('Duración', 'Duration', '持续'), fmt(p.dur) + ' s']);
    if (p.rate != null) items.push([L('Intervalo disparo', 'Fire interval', '射击间隔'), fmt(p.rate) + ' s']);
    if (p.speed != null) items.push([kind === 'orbit' ? L('Giro', 'Spin', '转速') : L('Velocidad', 'Speed', '速度'), fmt(p.speed)]);
    if (p.size != null && (kind === 'projectile' || kind === 'boomerang' || kind === 'nova' || kind === 'cone' || kind === 'orbit')) items.push([L('Tamaño', 'Size', '尺寸'), fmt(p.size, 1)]);
    if (p.knock > 0) items.push([L('Empuje', 'Knockback', '击退'), fmt(p.knock, 0)]);
    if (p.slow > 0) items.push([L('Ralentiza', 'Slow', '减速'), Math.round(p.slow * 100) + '%']);
    if (p.burn > 0) items.push([L('Quemadura', 'Burn', '灼伤'), '+' + p.burn]);
    if (p.poison > 0) items.push([L('Veneno', 'Poison', '中毒'), '+' + p.poison]);
    return items;
  }

  function close() {
    const dialog = document.getElementById('squad-skill-dialog');
    if (!dialog) return false;
    const focusBack = dialog._returnFocus;
    dialog.remove();
    if (focusBack && typeof focusBack.focus === 'function' && focusBack.isConnected) {
      focusBack.focus({ preventScroll: true });
    }
    return true;
  }

  function open(moveOrId, opts = {}) {
    const live = typeof moveOrId === 'string' ? null : moveOrId;
    const id = typeof moveOrId === 'string' ? moveOrId : moveOrId?.id;
    const def = G.Moves?.BY_ID?.[id];
    if (!def) return null;

    close();

    const mount = opts.mount || document.getElementById('scr-squad') || document.body;
    const modal = node('div', 'squad-modal skill-detail-modal');
    modal.id = 'squad-skill-dialog';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', T(live?.name || def.name));
    modal._returnFocus = opts.returnFocus || document.activeElement;

    const card = node('article', 'squad-detail skill-detail-card');
    const closeBar = node('div', 'squad-detail-closebar');
    const titleHint = node('span', 'skill-modal-eyebrow', def.innate ? L('Habilidad innata', 'Innate Skill', '生得技能 · 详情') : L('Habilidad pública', 'Public Skill', '公有技能 · 详情'));
    const dismiss = node('button', 'btn small', '×');
    dismiss.type = 'button';
    dismiss.id = 'squad-skill-close';
    dismiss.setAttribute('aria-label', L('Cerrar detalles de habilidad', 'Close skill details', '关闭技能详情'));
    dismiss.onclick = close;
    closeBar.append(titleHint, dismiss);
    card.append(closeBar);

    const mc = G.U?.TYPE_COLOR?.[def.type] || '#67cfff';
    const hero = node('div', 'skill-detail-hero');
    const icoRing = node('div', 'skill-detail-ico');
    icoRing.style.setProperty('--mc', mc);
    icoRing.innerHTML = G.Icons?.html ? G.Icons.html('move:' + def.id, 38) : '';

    const headText = node('div', 'skill-detail-heading');
    const statusLabel = live
      ? (live.evolved ? L('Definitivo', 'Ultimate', '超武') : 'Lv.' + (live.lvl || 1)) +
        (live.talentExtraLevels ? ' (+' + live.talentExtraLevels + ')' : '') +
        (live.overclock ? ' · ' + L('Sobrecarga', 'Overclock', '超限') + '+' + live.overclock : '')
      : L('Lv.1 Base', 'Lv.1 Base', 'Lv.1 基础');
    headText.append(
      node('span', 'skill-origin-badge ' + (def.innate ? 'is-innate' : 'is-public'),
        def.innate ? L('Habilidad innata', 'Innate Skill', '生得技能') : L('Habilidad pública', 'Public Skill', '公有技能')),
      node('h3', '', T(live?.name || def.name) + ' · ' + statusLabel)
    );
    hero.append(icoRing, headText);
    card.append(hero);

    const tags = node('div', 'journey-tags skill-detail-tags');
    const kindName = G.Moves?.kindLabel ? G.Moves.kindLabel(def) : def.kind;
    const bondGroup = G.SquadBonds?.group ? G.SquadBonds.group(def.kind) : def.kind;
    const bondName = G.SquadBonds?.label ? G.SquadBonds.label(def.kind) : def.kind;
    tags.append(
      node('span', '', T(G.U?.TYPE_NAME?.[def.type] || def.type)),
      node('span', 'skill-kind-tag', L('Tipo: ', 'Skill type: ', '技能类型：') + kindName)
    );
    if (bondName) {
      tags.append(node('span', 'skill-bond-tag', L('Vínculo: ', 'Class bond: ', '职业羁绊：') + bondName));
    }
    tags.append(node('span', '', G.Moves.classLabel(def)));
    if (Array.isArray(def.tags)) {
      for (const tg of def.tags) {
        const lbl = MECH_LABEL[tg] ? L(...MECH_LABEL[tg]) : tg;
        if (lbl) tags.append(node('span', 'skill-mech-tag', lbl));
      }
    }
    card.append(tags);

    const descBox = node('section', 'skill-detail-box');
    descBox.append(node('p', 'skill-detail-desc', T(def.desc) || kindDesc(def.kind)));
    const kNote = kindDesc(def.kind);
    if (kNote && kNote !== T(def.desc)) descBox.append(node('small', 'skill-detail-kind-note', kNote));
    if (def.kind === 'buff') {
      descBox.append(node('small', 'skill-detail-kind-note', L(
        'En equipo, también apoya a los compañeros adyacentes al 30% del efecto.',
        'In Squad mode, also shares 30% of its buff with adjacent formation allies.',
        '小队模式下同时为编队前、后各一位队友提供 30% 的增益效果；辅助不设独立 Z 招式。'
      )));
    }
    if (def.innate && def.zMeta?.description) {
      const zBox = node('div', 'skill-z-preview');
      zBox.append(
        node('b', '', L('Vista previa Z (diseño)', 'Z-Move Design Preview', 'Z 招式设计预览')),
        node('p', '', def.zMeta.description),
        def.zMeta.guard ? node('small', '', def.zMeta.guard) : null
      );
      for (const ch of [...zBox.children]) if (!ch) ch.remove();
      descBox.append(zBox);
    }
    card.append(descBox);

    if (live && opts.owner && G.PlayerStats?.move) {
      const info = G.PlayerStats.move(opts.owner, live);
      const sec = node('section', 'skill-detail-section');
      sec.append(node('h4', 'squad-section-title', L('Valores actuales en combate', 'Current Combat Stats', '当前实战结算')));
      const grid = node('div', 'skill-stat-grid');
      const liveItems = [
        [L('Recarga efectiva', 'Effective CD', '实际冷却'), G.Moves.cooldownText(info.cd)],
        def.kind === 'buff'
          ? [L('Efecto actual/capa', 'Current/stack', '当前每层效果'), fmt((info.view.amount || 0) * 100) + '% × ' + Math.round(info.view.stacks || 1)]
          : [L('Multiplicador', 'Power', '技能倍率'), '×' + G.Moves.displayNumber(info.power)],
        [L('PP', 'PP', 'PP'), fmt(info.pp.current) + ' / ' + info.pp.max]
      ];
      for (const [k, v] of formatParamsList(info.view, def.kind)) {
        if (k === L('Recarga', 'CD', '冷却') || k === L('Multiplicador', 'Multiplier', '伤害倍率')) continue;
        liveItems.push([k, v]);
      }
      for (const [k, v] of liveItems) {
        const cell = node('div', 'skill-stat-pill');
        cell.append(node('span', '', k), node('b', '', v));
        grid.append(cell);
      }
      sec.append(grid);
      const specIds = G.Specialization?.ids?.(live) || [];
      if (specIds.length) {
        const spList = node('div', 'skill-spec-list');
        spList.append(node('b', '', L('Especializaciones', 'Specializations', '已装备专精') + '：'));
        for (const sid of specIds) {
          const sp = G.Specialization.BY[sid];
          if (sp) spList.append(node('p', '', T(sp.name) + ' · ' + T(sp.desc)));
        }
        sec.append(spList);
      }
      card.append(sec);
    }

    const baseSec = node('section', 'skill-detail-section');
    baseSec.append(node('h4', 'squad-section-title', L('Parámetros base (Lv.1)', 'Base Parameters (Lv.1)', 'Lv.1 基础信息')));
    const baseGrid = node('div', 'skill-stat-grid');
    for (const [k, v] of formatParamsList(def, def.kind)) {
      const cell = node('div', 'skill-stat-pill');
      cell.append(node('span', '', k), node('b', '', v));
      baseGrid.append(cell);
    }
    baseSec.append(baseGrid);
    card.append(baseSec);

    const rows = G.Moves.levelsFor(def.id);
    if (rows.length) {
      const upSec = node('section', 'skill-detail-section');
      upSec.append(node('h4', 'squad-section-title', L('Progresión de niveles y evolución', 'Level Progression & Evolution', '升级与超武成长信息')));
      if (def.innate && Array.isArray(def.prefs)) {
        upSec.append(node('p', 'skill-pref-line', L(
          `Orden de crecimiento: m1 ${prefName(def.prefs[0])} · c1 ${prefName(def.prefs[1])} · c2 ${prefName(def.prefs[2])} (Lv2 m1 / Lv3 m1+c1 / Lv4 m1 / Lv5 m1+c1+c2 / Definitivo 2m1+c1+c2)`,
          `Growth priority: m1 ${prefName(def.prefs[0])} · c1 ${prefName(def.prefs[1])} · c2 ${prefName(def.prefs[2])} (Lv2 m1 / Lv3 m1+c1 / Lv4 m1 / Lv5 m1+c1+c2 / Ult 2m1+c1+c2)`,
          `成长偏好：主成长(m1) ${prefName(def.prefs[0])} · 次成长1(c1) ${prefName(def.prefs[1])} · 次成长2(c2) ${prefName(def.prefs[2])}\n节奏：Lv2 +m1 · Lv3 +m1+c1 · Lv4 +m1 · Lv5 +m1+c1+c2 · 超武 +2m1+c1+c2`
        )));
      }
      const list = node('div', 'skill-levels-list');
      for (const r of rows) {
        const isCurrent = !!live && (r.isEvo ? !!live.evolved : !live.evolved && r.lvl === (live.lvl || 1));
        const row = node('div', 'skill-level-row' + (r.isEvo ? ' is-evo' : '') + (isCurrent ? ' is-current' : ''));
        const top = node('div', 'skill-level-top');
        const stName = r.isEvo ? L('Definitivo', 'Ultimate', '超武') : r.stage;
        top.append(node('strong', '', stName));
        if (isCurrent) top.append(node('span', 'skill-current-tag', L('Actual', 'Current', '当前')));
        if (r.delta) top.append(node('span', 'skill-level-delta', T(r.delta)));
        else top.append(node('span', 'skill-level-delta', L('Parámetros iniciales', 'Initial baseline', '初始面板')));
        row.append(top);
        if (r.isEvo && r.needName) {
          row.append(node('small', 'skill-evo-need', L('Requisito en Supervivencia: ', 'Survival requirement: ', '生存模式进化前置：满级 + ') + T(r.needName)));
        }
        const metrics = node('div', 'skill-level-metrics');
        for (const [k, v] of formatParamsList(r.params, def.kind)) {
          const pill = node('span', '', `${k} `);
          pill.append(node('b', '', v));
          metrics.append(pill);
        }
        row.append(metrics);
        list.append(row);
      }
      upSec.append(list);
      card.append(upSec);
    }

    modal.append(card);
    modal.onclick = e => { if (e.target === modal) close(); };
    mount.append(modal);
    dismiss.focus({ preventScroll: true });
    return modal;
  }

  addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.getElementById('squad-skill-dialog')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    }
  }, true);

  return { open, close };
})();
