/* Attribute bonds (Sheet2 A1:E19). Thresholds: 3 / 6 species. Anchors: bond stacks 0 / 100 / 300. */
G.TypeBondDefs = (() => {
  const META = {
    mark:       { unit: '%', sign: '+', label: ['Marca', 'Mark vuln.', '标记易伤'] },
    hp:         { unit: '%', sign: '+', label: ['Vida máx.', 'Max HP', '最大生命'] },
    blast:      { unit: '%', sign: '',  label: ['Explosión', 'Burst', '爆炸倍率'] },
    critDmg:    { unit: '%', sign: '+', label: ['Daño crítico', 'Crit DMG', '暴击伤害'] },
    slow:       { unit: '%', sign: '',  label: ['Ralentización', 'Slow', '减速比例'], max: 0.95 },
    regen:      { unit: '%', sign: '+', label: ['Regen. PS perdidos', 'Missing HP/s', '已损生命回复/秒'] },
    thorn:      { unit: '%', sign: '',  label: ['Explosión de espinas', 'Thorn burst', '荆棘爆发'] },
    def:        { unit: '%', sign: '+', label: ['Defensas', 'Def & Sp.Def', '双防加成'] },
    chain:      { unit: '%', sign: '',  label: ['Cadena eléctrica', 'Chain DMG', '闪电链倍率'] },
    agility:    { unit: '%', sign: '+', label: ['Agilidad', 'Agility', '敏捷加成'] },
    freeze:     { unit: 's', sign: '',  label: ['Congelación', 'Freeze', '冻结时长'] },
    controlExt: { unit: '%', sign: '+', label: ['Duración control', 'Control duration', '控制时长延长'] },
    stun:       { unit: 's', sign: '',  label: ['Aturdimiento', 'Stun', '眩晕时长'] },
    stamina:    { unit: '%', sign: '+', label: ['Resistencia', 'Stamina', '耐力加成'] },
    dot:        { unit: '%', sign: '',  label: ['Daño veneno/s', 'Poison/s', '每秒剧毒倍率'] },
    freq:       { unit: '%', sign: '+', label: ['Frecuencia DoT', 'DoT rate', '持续伤害频率'] },
    reduction:  { unit: '%', sign: '',  label: ['Reducción daño', 'DR bonus', '伤害减免'], max: 1 },
    meleeVuln:  { unit: '%', sign: '+', label: ['Daño cuerpo a cuerpo', 'Melee vuln.', '近战易伤'] },
    projSize:   { unit: '%', sign: '+', label: ['Tamaño proyectil', 'Projectile size', '弹丸大小'] },
    vuln:       { unit: '%', sign: '+', label: ['Daño por marca', 'Vuln./mark', '每层易伤'] },
    cluster:    { unit: '%', sign: '',  label: ['Herencia/capa', 'Stats/stack', '每层继承比例'] },
    inherit:    { unit: '%', sign: '',  label: ['Herencia final', 'Sacrifice inherit', '献祭继承比例'] },
    rockAtk:    { unit: '%', sign: '+', label: ['Ataque al romper roca', 'Rock-break ATK', '破岩攻击加成'] },
    drain:      { unit: '%', sign: '',  label: ['Drenaje PS/s', 'HP drain/s', '每秒流失当前生命'] },
    allStats:   { unit: '%', sign: '+', label: ['Ataque/Def/Vida', 'ATK/DEF/HP', '双攻双防生命'] },
    burst:      { unit: '%', sign: '',  label: ['Explosión oscura', 'Dark pull burst', '暗黑聚怪伤害'] },
    atk:        { unit: '%', sign: '+', label: ['Ataques', 'Atk & Sp.Atk', '双攻加成'] },
    shield:     { unit: '%', sign: '',  label: ['Escudo', 'Shield', '护盾倍率'] },
    pp:         { unit: '',  sign: '+', label: ['PP máx.', 'Max PP', 'PP上限'], floor: true, min: 1 },
    heal:       { unit: '%', sign: '',  label: ['Curación', 'KO heal', '击败回血'] },
    revives:    { unit: '',  sign: '',  label: ['Resurrecciones', 'Revives/battle', '每战复活次数'], floor: true, min: 1 }
  };

  function interpolate(nodes, level) {
    const l = Math.max(0, Number(level) || 0);
    return l <= 100
      ? nodes[0] + (nodes[1] - nodes[0]) * l / 100
      : nodes[1] + (nodes[2] - nodes[1]) * (l - 100) / 200;
  }

  function evalKey(key, nodes, level) {
    const m = META[key] || { unit: '%' };
    let v = interpolate(nodes, level);
    if (m.floor) v = Math.floor(v);
    if (m.min != null) v = Math.max(m.min, v);
    if (m.max != null) v = Math.min(m.max, v);
    return v;
  }

  function formatKey(key, nodes, level) {
    const m = META[key] || { unit: '%', sign: '' };
    const v = evalKey(key, nodes, level);
    const num = m.unit === '%' ? Number((v * 100).toFixed(1)) : Number(v.toFixed(2));
    return (m.sign || '') + num + (m.unit || '');
  }

  const rows = [
    ['normal',
      { mark: [0.8, 2.0, 3.0], hp: [0.4, 0.8, 1.5] },
      ['命中几率标记，下次一般系伤害 {mark} 易伤',
       'Hits may mark foes; next Normal hit deals {mark} dmg',
       'Puede marcar enemigos; siguiente golpe Normal {mark} daño'],
      ['一般系最大生命 {hp}（>100层全队生效）',
       'Normal max HP {hp} (>100 stacks: all allies)',
       'PS máx. Normal {hp} (>100 capas: todo el equipo)'],
      { tier2Keys: ['hp'], over100: true }
    ],
    ['fire',
      { blast: [3.5, 8.0, 15.0], critDmg: [0.4, 0.8, 1.5] },
      ['命中几率种火种，重复施加引爆造成 {blast} 平均攻击范围伤',
       'Hits may seed Ember; re-applying detonates for {blast} avg ATK AoE',
       'Puede plantar chispa; al repetir explota por {blast} At. medio'],
      ['火系暴击伤害 {critDmg}（>100层全队生效）',
       'Fire crit DMG {critDmg} (>100 stacks: all allies)',
       'Daño crítico Fuego {critDmg} (>100 capas: todo el equipo)'],
      { tier2Keys: ['critDmg'], over100: true }
    ],
    ['water',
      { slow: [0.1, 0.3, 0.5], regen: [0.02, 0.04, 0.1] },
      ['命中几率潮湿并减速 {slow}，击中潮湿目标几率返还 PP',
       'Hits may soak & slow {slow}; hitting soaked foes may refund PP',
       'Puede empapar y frenar {slow}; golpear empapados puede devolver PP'],
      ['水系每秒回复已损生命 {regen}（>100层全队生效）',
       'Water heals {regen} missing HP/s (>100 stacks: all allies)',
       'Agua cura {regen} de PS perdidos/s (>100 capas: todo el equipo)'],
      { tier2Keys: ['regen'], over100: true }
    ],
    ['grass',
      { thorn: [1.5, 3.0, 6.0], def: [0.4, 0.8, 1.5] },
      ['命中几率叠寄生，结束爆发 {thorn}+层数×50% 荆棘伤并定身',
       'Hits stack Parasite; expiry bursts {thorn}+50%/stack thorns & roots',
       'Acumula parásito; al expirar explota {thorn}+50%/capa e inmoviliza'],
      ['草系双防 {def}（>100层全队生效）',
       'Grass Def & Sp.Def {def} (>100 stacks: all allies)',
       'Defensas Planta {def} (>100 capas: todo el equipo)'],
      { tier2Keys: ['def'], over100: true }
    ],
    ['electric',
      { chain: [0.5, 0.8, 1.2], agility: [0.2, 0.4, 1.0] },
      ['命中几率感电，受击弹跳5次 {chain} 闪电链并几率麻痹',
       'Hits may shock; damaged foes arc 5× {chain} lightning & may paralyze',
       'Electrocuta; al dañarse salta 5× {chain} rayos y puede paralizar'],
      ['电系敏捷 {agility}（>100层全队生效）',
       'Electric Agility {agility} (>100 stacks: all allies)',
       'Agilidad Eléctrico {agility} (>100 capas: todo el equipo)'],
      { tier2Keys: ['agility'], over100: true }
    ],
    ['ice',
      { freeze: [1, 2, 3], critDmg: [0.5, 2.0, 3.0], controlExt: [0.5, 1.0, 1.5] },
      ['叠满3层冰霜冻结 {freeze}；击冻结敌必暴且暴伤 {critDmg}',
       '3 Frost stacks freeze {freeze}; vs frozen guaranteed crit {critDmg}',
       '3 escarchas congelan {freeze}; golpe crítico seguro {critDmg}'],
      ['冻结时间延长 {controlExt}（>100层对所有控制生效）',
       'Freeze duration {controlExt} (>100 stacks: all controls)',
       'Duración congelación {controlExt} (>100 capas: todo control)'],
      { tier2Keys: ['controlExt'], over100: true }
    ],
    ['fighting',
      { stun: [2, 3, 5], stamina: [0.2, 0.4, 1.0] },
      ['叠满5层击晕眩晕 {stun}；击中眩晕敌基础敏捷+100%',
       '5 Daze stacks stun {stun}; hitting stunned foes gives +100% Agility',
       '5 golpes aturden {stun}; atacar aturdidos da +100% agilidad'],
      ['格斗系耐力 {stamina}（>100层全队生效）',
       'Fighting Stamina {stamina} (>100 stacks: all allies)',
       'Resistencia Lucha {stamina} (>100 capas: todo el equipo)'],
      { tier2Keys: ['stamina'], over100: true }
    ],
    ['poison',
      { dot: [0.1, 0.2, 0.3], freq: [0.5, 1.0, 1.5] },
      ['命中几率叠剧毒（最高20层），每秒每层造成 {dot} 毒伤',
       'Hits stack Toxic (max 20) dealing {dot}/stack every second',
       'Acumula veneno (máx. 20) infligiendo {dot}/capa por segundo'],
      ['中毒触发频率 {freq}（>100层对所有持续伤害生效）',
       'Poison tick rate {freq} (>100 stacks: all DoTs)',
       'Frecuencia veneno {freq} (>100 capas: todo daño continuo)'],
      { tier2Keys: ['freq'], over100: true }
    ],
    ['ground',
      { reduction: [0.2, 0.4, 0.6], def: [0.4, 0.8, 1.5] },
      ['施法几率叠岩屑，存在时全队减伤 {reduction}（受击耗1层）',
       'Casts may stack Debris granting {reduction} team DR (loses 1 on hit)',
       'Lanzar acumula gravilla: {reduction} reducción al equipo (-1 al golpe)'],
      ['地面系双防 {def}（>100层全队生效）',
       'Ground Def & Sp.Def {def} (>100 stacks: all allies)',
       'Defensas Tierra {def} (>100 capas: todo el equipo)'],
      { tier2Keys: ['def'], over100: true }
    ],
    ['flying',
      { meleeVuln: [0.4, 0.8, 1.2], projSize: [0.4, 0.8, 1.5] },
      ['命中几率施加失重，受近战伤害 {meleeVuln} 且击退更远',
       'Hits may apply Weightless: {meleeVuln} melee dmg & stronger knockback',
       'Aplica ingravidez: {meleeVuln} daño cuerpo a cuerpo y mayor empuje'],
      ['飞行系技能弹丸大小 {projSize}（>100层全队生效）',
       'Flying projectile size {projSize} (>100 stacks: all allies)',
       'Tamaño proyectil Volador {projSize} (>100 capas: todo el equipo)'],
      { tier2Keys: ['projSize'], over100: true }
    ],
    ['psychic',
      { vuln: [0.008, 0.015, 0.02] },
      ['命中附加超能印记，每层受超能伤害 {vuln}',
       'Hits add Psychic mark: {vuln} Psychic dmg taken per stack',
       'Añade marca psíquica: {vuln} daño Psíquico por capa'],
      ['命中额外+1层印记（>100层增幅所有属性伤害）',
       '+1 extra mark per hit (>100 stacks: boosts all elemental dmg)',
       '+1 marca extra por golpe (>100 capas: potencia todos los tipos)'],
      { tier2Keys: [], over100: true }
    ],
    ['bug',
      { cluster: [0.008, 0.015, 0.02], inherit: [1.0, 2.0, 3.3] },
      ['施法叠集群，每层队长继承虫系 {cluster} 基础属性',
       'Casts stack Swarm; captain gains {cluster} Bug base stats/stack',
       'Acumula enjambre: el capitán hereda {cluster} stats base Bicho/capa'],
      ['集群>90献祭虫系队员，队长继承 {inherit} 基础属性并每秒回15%血',
       'Swarm >90 sacrifices Bug allies: captain gains {inherit} stats & 15% HP/s',
       'Enjambre >90 sacrifica aliados Bicho: {inherit} stats y 15% PS/s'],
      { tier2Keys: ['inherit'], over100: false }
    ],
    ['rock',
      { rockAtk: [0.5, 1.0, 1.5] },
      ['我方宝可梦经过场景岩石时直接将其破坏移除',
       'Allies automatically shatter map rocks when passing by',
       'Los aliados destruyen rocas del terreno al pasar cerca'],
      ['破坏岩石时岩石系攻击 {rockAtk}（持续3秒）',
       'Shattering rocks boosts Rock ATK {rockAtk} for 3s',
       'Romper rocas otorga {rockAtk} ataque Roca durante 3 s'],
      { tier2Keys: ['rockAtk'], over100: false }
    ],
    ['ghost',
      { drain: [0.02, 0.04, 0.05] },
      ['叠满5层噩梦触发恐惧5s：定身并每秒流失 {drain} 当前生命',
       '5 Nightmare stacks Fear 5s: rooted & drains {drain} current HP/s',
       '5 pesadillas aterran 5 s: inmoviliza y drena {drain} PS actuales/s'],
      ['幽灵系技能无视障碍物阻挡（>100层全队生效）',
       'Ghost moves pass through obstacles (>100 stacks: all allies)',
       'Habilidades Fantasma atraviesan muros (>100 capas: todo el equipo)'],
      { tier2Keys: [], over100: true }
    ],
    ['dragon',
      { allStats: [0.15, 0.3, 0.5] },
      ['击败叠龙吟（跨战保留），每50层全队获1%无视双防',
       'KOs stack Roar (persists); +1% Def/Sp.Def pen per 50 stacks',
       'Bajas acumulan Rugido (permanente): +1% penetración cada 50 capas'],
      ['龙系双攻、双防、生命 {allStats}（>100层全队生效）',
       'Dragon ATK/DEF/HP {allStats} (>100 stacks: all allies)',
       'Ataque, Def. y PS Dragón {allStats} (>100 capas: todo el equipo)'],
      { tier2Keys: ['allStats'], over100: true }
    ],
    ['dark',
      { burst: [1.0, 2.0, 3.5], atk: [0.6, 1.2, 2.0] },
      ['叠满3层暗黑重置并聚怪，造成 {burst} 平均攻击范围伤',
       '3 Dark stacks pull nearby foes in for {burst} avg ATK AoE',
       '3 marcas oscuras atraen enemigos e infligen {burst} At. medio'],
      ['恶系双攻 {atk}（>100层全队生效）',
       'Dark Atk & Sp.Atk {atk} (>100 stacks: all allies)',
       'Ataques Siniestro {atk} (>100 capas: todo el equipo)'],
      { tier2Keys: ['atk'], over100: true }
    ],
    ['steel',
      { shield: [1.5, 3.0, 6.0], pp: [2, 4, 6] },
      ['施法几率给全队施加 {shield} 平均防御护盾',
       'Casts may shield whole squad for {shield} avg DEF',
       'Lanzar puede escudar al equipo por {shield} Def. media'],
      ['钢系最大 PP {pp}（>100层全队生效）',
       'Steel max PP {pp} (>100 stacks: all allies)',
       'PP máx. Acero {pp} (>100 capas: todo el equipo)'],
      { tier2Keys: ['pp'], over100: true }
    ],
    ['fairy',
      { heal: [0.01, 0.02, 0.05], revives: [1, 2, 3] },
      ['击败敌人恢复小队血量最低者 {heal} 最大生命',
       'KOs heal lowest-HP ally for {heal} max HP',
       'Las bajas curan {heal} PS máx. al aliado más herido'],
      ['妖精系阵亡以50%生命复活，每战限 {revives} 次（>100层全队生效）',
       'Fairy revives at 50% HP, up to {revives}×/battle (>100: all allies)',
       'Hada revive al 50% PS, máx. {revives}×/combate (>100: todo el equipo)'],
      { tier2Keys: ['revives'], over100: true }
    ]
  ];

  function renderTokens(def, tpl, level) {
    const out = [];
    const re = /\{(\w+)\}/g;
    let last = 0, m;
    while ((m = re.exec(tpl)) !== null) {
      if (m.index > last) out.push({ text: tpl.slice(last, m.index), scaled: false });
      const key = m[1];
      const nodes = def.values[key];
      out.push({ text: nodes ? formatKey(key, nodes, level) : m[0], scaled: true, key });
      last = re.lastIndex;
    }
    if (last < tpl.length) out.push({ text: tpl.slice(last), scaled: false });
    return out;
  }

  function renderPlain(def, tpl, level) {
    return renderTokens(def, tpl, level).map(p => p.text).join('');
  }

  const LIST = rows.map(([id, values, t3, t6, opts]) => {
    const def = {
      id,
      values,
      tier2Keys: opts.tier2Keys || [],
      over100: !!opts.over100,
      thresholds: [3, 6],
      tiers: [
        { threshold: 3, tpl: { zh: t3[0], en: t3[1], es: t3[2] }, desc: { zh: '', en: '', es: '' } },
        { threshold: 6, tpl: { zh: t6[0], en: t6[1], es: t6[2] }, desc: { zh: '', en: '', es: '' } }
      ],
      description: { zh: '', en: '', es: '' }
    };
    for (const lang of ['zh', 'en', 'es']) {
      def.tiers[0].desc[lang] = renderPlain(def, def.tiers[0].tpl[lang], 0);
      def.tiers[1].desc[lang] = renderPlain(def, def.tiers[1].tpl[lang], 0);
      def.description[lang] = `3：${def.tiers[0].desc[lang]}  6：${def.tiers[1].desc[lang]}`;
    }
    return def;
  });

  const BY = Object.fromEntries(LIST.map(d => [d.id, d]));

  function tierParts(id, tierIndex, level = 0, lang = G.I18n?.lang || 'zh') {
    const def = BY[id];
    const t = def?.tiers?.[tierIndex];
    if (!t) return [];
    const tpl = t.tpl[lang] || t.tpl.en || t.tpl.zh;
    return renderTokens(def, tpl, level);
  }

  function describeAt(id, level = 0, lang = G.I18n?.lang || 'zh') {
    const def = BY[id];
    if (!def) return '';
    return def.tiers.map(t => `${t.threshold}：${renderPlain(def, t.tpl[lang] || t.tpl.en, level)}`).join(lang === 'zh' ? '；' : '; ');
  }

  return {
    LIST, BY, META, interpolate, evalKey, formatKey, tierParts, describeAt,
    source: { file: '羁绊设计文档.xlsx', sheet: 'Sheet2', range: 'A1:E19' }
  };
})();
