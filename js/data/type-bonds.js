/* Attribute bonds (Sheet2 A1:E19). Thresholds: 3 / 6 species. Anchors: bond stacks 0 / 400 / 800 (25% avg slope after 800). */
G.TypeBondDefs = (() => {
  const META = {
    mark:       { unit: '%', label: ['Marca', 'Mark vuln.', '标记易伤'] },
    hp:         { unit: '%', label: ['Vida máx.', 'Max HP', '最大生命'] },
    blast:      { unit: '%', label: ['Explosión', 'Burst', '爆炸伤害'] },
    critDmg:    { unit: '%', label: ['Daño crítico', 'Crit DMG', '暴击伤害'] },
    slow:       { unit: '%', label: ['Ralentización', 'Slow', '减速比例'], max: 0.95 },
    regen:      { unit: '%', label: ['Regen. PS perdidos', 'Missing HP/s', '已损生命回复/秒'] },
    thorn:      { unit: '%', label: ['Explosión de espinas', 'Thorn burst', '荆棘爆发'] },
    def:        { unit: '%', label: ['Defensas', 'Def & Sp.Def', '双防提升'] },
    chain:      { unit: '%', label: ['Cadena eléctrica', 'Chain DMG', '闪电链伤害'] },
    agility:    { unit: '%', label: ['Agilidad', 'Agility', '敏捷提升'] },
    freeze:     { unit: 's', label: ['Congelación', 'Freeze', '冻结时长'] },
    controlExt: { unit: '%', label: ['Duración control', 'Control duration', '控制时长延长'] },
    stun:       { unit: 's', label: ['Aturdimiento', 'Stun', '眩晕时长'] },
    stamina:    { unit: '%', label: ['Resistencia', 'Stamina', '耐力提升'] },
    dot:        { unit: '%', label: ['Daño veneno/s', 'Poison/s', '每秒剧毒伤害'] },
    freq:       { unit: '%', label: ['Frecuencia DoT', 'DoT rate', '持续伤害频率'] },
    reduction:  { unit: '%', label: ['Reducción daño', 'DR bonus', '伤害减免'], max: 1 },
    meleeVuln:  { unit: '%', label: ['Daño cuerpo a cuerpo', 'Melee vuln.', '近战易伤'] },
    projSize:   { unit: '%', label: ['Tamaño proyectil', 'Projectile size', '弹丸大小'] },
    vuln:       { unit: '%', label: ['Daño por marca', 'Vuln./mark', '每层易伤'] },
    cluster:    { unit: '%', label: ['Herencia/capa', 'Stats/stack', '每层继承比例'] },
    inherit:    { unit: '%', label: ['Herencia final', 'Sacrifice inherit', '献祭继承比例'] },
    rockAtk:    { unit: '%', label: ['Ataque al romper roca', 'Rock-break ATK', '破岩攻击提升'] },
    drain:      { unit: '%', label: ['Drenaje PS/s', 'HP drain/s', '每秒流失当前生命'] },
    allStats:   { unit: '%', label: ['Ataque/Def/Vida', 'ATK/DEF/HP', '双攻双防生命'] },
    burst:      { unit: '%', label: ['Explosión oscura', 'Dark pull burst', '暗黑聚怪伤害'] },
    atk:        { unit: '%', label: ['Ataques', 'Atk & Sp.Atk', '双攻提升'] },
    shield:     { unit: '%', label: ['Escudo', 'Shield', '护盾倍率'] },
    pp:         { unit: '',  label: ['PP máx.', 'Max PP', '最大PP'], floor: true, min: 1 },
    heal:       { unit: '%', label: ['Curación', 'KO heal', '击败回血'] },
    revives:    { unit: '',  label: ['Resurrecciones', 'Revives/battle', '每战复活次数'], floor: true, min: 1 }
  };

  function interpolate(nodes, level) {
    const l = Math.max(0, Number(level) || 0);
    if (l <= 400) return nodes[0] + (nodes[1] - nodes[0]) * l / 400;
    if (l <= 800) return nodes[1] + (nodes[2] - nodes[1]) * (l - 400) / 400;
    return nodes[2] + ((nodes[2] - nodes[0]) / 800) * 0.25 * (l - 800);
  }

  function evalKey(key, nodes, level) {
    const m = META[key] || { unit: '%' };
    let v = interpolate(nodes, level);
    if (m.floor) v = Math.floor(v);
    if (m.min != null) v = Math.max(m.min, v);
    if (m.max != null) v = Math.min(m.max, v);
    return v;
  }

  function formatKey(key, valOrNodes, level) {
    const m = META[key] || { unit: '%' };
    const v = Array.isArray(valOrNodes) ? evalKey(key, valOrNodes, level) : Number(valOrNodes);
    const num = m.unit === '%' ? Number((v * 100).toFixed(1)) : Number(v.toFixed(2));
    return num + (m.unit || '');
  }

  const rows = [
    ['normal',
      { mark: [0.8, 2.0, 3.0], hp: [0.4, 0.8, 1.5] },
      ['造成伤害20%标记敌人，被标记的敌人受到下次一般系伤害提高{mark}',
       '20% on hit to mark enemies; marked enemies take {mark} more damage from the next Normal hit',
       '20% al golpear de marcar enemigos; el siguiente golpe Normal inflige {mark} más daño'],
      ['一般系宝可梦的最大生命提高{hp}（层数>240时对所有队员生效）',
       'Normal Pokémon gain {hp} Max HP (applies to all allies above 240 stacks)',
       'Los Pokémon Normal ganan {hp} de PS máx. (se aplica a todo el equipo con >240 capas)'],
      { tier2Keys: ['hp'], over100: true }
    ],
    ['fire',
      { blast: [3.5, 8.0, 15.0], critDmg: [0.4, 0.8, 1.5] },
      ['造成伤害10%施加火种，被重复施加火种时敌人会爆炸并造成{blast}伤害',
       '10% on hit to apply Ember; re-applying Ember detonates the enemy for {blast} damage',
       '10% al golpear de aplicar chispa; al repetirla explota e inflige {blast} de daño'],
      ['火系宝可梦的暴击伤害提高{critDmg}（层数>240时对所有队员生效）',
       'Fire Pokémon gain {critDmg} Crit Damage (applies to all allies above 240 stacks)',
       'Los Pokémon Fuego ganan {critDmg} de daño crítico (todo el equipo con >240 capas)'],
      { tier2Keys: ['critDmg'], over100: true }
    ],
    ['water',
      { slow: [0.1, 0.3, 0.5], regen: [0.02, 0.04, 0.1] },
      ['造成伤害20%施加潮湿，减速{slow}；对潮湿敌人造成伤害时，5%几率返还PP',
       '20% on hit to soak enemies, slowing them by {slow}; hitting soaked enemies has a 5% chance to refund PP',
       '20% al golpear de empapar y frenar un {slow}; golpear empapados tiene 5% de devolver PP'],
      ['水系宝可梦每秒回复已损生命的{regen}（层数>240时对所有队员生效）',
       'Water Pokémon restore {regen} of missing HP per second (applies to all allies above 240 stacks)',
       'Los Pokémon Agua recuperan {regen} de PS perdidos/s (todo el equipo con >240 capas)'],
      { tier2Keys: ['regen'], over100: true }
    ],
    ['grass',
      { thorn: [1.5, 3.0, 6.0], def: [0.4, 0.8, 1.5] },
      ['造成伤害20%施加可叠加的寄生；寄生结束时，向周围爆发一次荆棘造成{thorn}+[50%*层数]伤害并造成定身',
       '20% on hit to stack Parasite; when it expires, thorns burst around for {thorn}+[50%*stacks] damage and root enemies',
       '20% al golpear de acumular Parásito; al terminar, estallan espinas por {thorn}+[50%*capas] e inmovilizan'],
      ['草系宝可梦的双防提高{def}（层数>240时对所有队员生效）',
       'Grass Pokémon gain {def} Defense and Sp. Defense (applies to all allies above 240 stacks)',
       'Los Pokémon Planta ganan {def} de Def. y Def. Esp. (todo el equipo con >240 capas)'],
      { tier2Keys: ['def'], over100: true }
    ],
    ['electric',
      { chain: [0.5, 0.8, 1.2], agility: [0.2, 0.4, 1.0] },
      ['造成伤害20%施加感电；感电目标受到伤害时释放5次弹跳闪电链，造成{chain}伤害并有30%几率麻痹',
       '20% on hit to shock enemies; damaged shocked enemies release a 5-jump lightning chain dealing {chain} damage with 30% chance to paralyze',
       '20% al golpear de electrocutar; al recibir daño salta un rayo 5 veces por {chain} de daño con 30% de parálisis'],
      ['电系宝可梦的敏捷提高{agility}（层数>240时对所有队员生效）',
       'Electric Pokémon gain {agility} Agility (applies to all allies above 240 stacks)',
       'Los Pokémon Eléctrico ganan {agility} de Agilidad (todo el equipo con >240 capas)'],
      { tier2Keys: ['agility'], over100: true }
    ],
    ['ice',
      { freeze: [1, 2, 3], critDmg: [0.5, 2.0, 3.0], controlExt: [0.5, 1.0, 1.5] },
      ['造成伤害20%施加冰霜，叠满3层冻结{freeze}；攻击冻结目标必暴且暴击伤害提高{critDmg}',
       '20% on hit to apply Frost; 3 stacks freeze for {freeze}. Hits on frozen enemies always crit with {critDmg} bonus Crit Damage',
       '20% al golpear de aplicar Escarcha; 3 capas congelan {freeze}. Golpear congelados siempre es crítico con {critDmg} daño crítico extra'],
      ['冻结的控制时间延长{controlExt}（层数>240时对所有控制效果生效）',
       'Freeze duration is extended by {controlExt} (applies to all crowd-control effects above 240 stacks)',
       'La duración de congelación aumenta {controlExt} (todo efecto de control con >240 capas)'],
      { tier2Keys: ['controlExt'], over100: true }
    ],
    ['fighting',
      { stun: [2, 3, 5], stamina: [0.2, 0.4, 1.0] },
      ['造成伤害20%施加击晕，叠满5层眩晕{stun}；攻击眩晕目标时基础敏捷提高100%',
       '20% on hit to apply Daze; 5 stacks stun for {stun}. Hitting stunned enemies boosts Agility by 100%',
       '20% al golpear de aplicar Aturdir; 5 capas aturden {stun}. Golpear aturdidos aumenta la Agilidad 100%'],
      ['格斗系宝可梦的耐力提高{stamina}（层数>240时对所有队员生效）',
       'Fighting Pokémon gain {stamina} Stamina (applies to all allies above 240 stacks)',
       'Los Pokémon Lucha ganan {stamina} de Aguante (todo el equipo con >240 capas)'],
      { tier2Keys: ['stamina'], over100: true }
    ],
    ['poison',
      { dot: [0.03, 0.06, 0.10], freq: [0.5, 1.0, 1.5] },
      ['造成伤害20%施加永久存在的剧毒（上限20层），每秒每层造成{dot}伤害，叠满时剧毒效果提高50%',
       '20% on hit to stack permanent Toxic (up to 20 stacks), dealing {dot} damage per stack every second (+50% at full stacks)',
       '20% al golpear de acumular Veneno permanente (máx. 20 capas), infligiendo {dot} de daño por capa cada segundo (+50% al máximo)'],
      ['中毒的触发频率提高{freq}（层数>240时对所有持续伤害生效）',
       'Poison triggers {freq} faster (applies to all damage-over-time effects above 240 stacks)',
       'El veneno se activa {freq} más rápido (todo daño continuo con >240 capas)'],
      { tier2Keys: ['freq'], over100: true }
    ],
    ['ground',
      { reduction: [0.2, 0.4, 0.6], def: [0.4, 0.8, 1.5] },
      ['释放技能20%为小队叠加岩屑（基础上限5层）；存在岩屑时全队获得{reduction}伤害减免，受击失去1层',
       '20% on cast to stack Debris (base cap 5); while Debris remains, the squad gains {reduction} damage reduction (loses 1 stack when hit)',
       '20% al lanzar de acumular Escombros (límite base 5); mientras haya capas el equipo gana {reduction} de reducción (pierde 1 al recibir golpe)'],
      ['地面系宝可梦的双防提高{def}（层数>240时对所有队员生效）',
       'Ground Pokémon gain {def} Defense and Sp. Defense (applies to all allies above 240 stacks)',
       'Los Pokémon Tierra ganan {def} de Def. y Def. Esp. (todo el equipo con >240 capas)'],
      { tier2Keys: ['def'], over100: true }
    ],
    ['flying',
      { meleeVuln: [0.4, 0.8, 1.2], projSize: [0.4, 0.8, 1.5] },
      ['造成伤害20%施加失重，失重目标受到的近战伤害提高{meleeVuln}且被击退更远',
       '20% on hit to apply Weightless; affected enemies take {meleeVuln} more melee damage and stronger knockback',
       '20% al golpear de aplicar Ingravidez; reciben {meleeVuln} más daño cuerpo a cuerpo y mayor empuje'],
      ['飞行系宝可梦的技能弹丸大小提高{projSize}（层数>240时对所有队员生效）',
       'Flying Pokémon projectiles grow {projSize} larger (applies to all allies above 240 stacks)',
       'Los proyectiles de Pokémon Volador crecen un {projSize} (todo el equipo con >240 capas)'],
      { tier2Keys: ['projSize'], over100: true }
    ],
    ['psychic',
      { vuln: [0.008, 0.015, 0.02] },
      ['造成伤害附加1层超能印记，每层使目标受到的超能系伤害提高{vuln}',
       'Hits add 1 Psychic mark; each stack increases Psychic damage taken by {vuln}',
       'Al golpear añade 1 marca Psíquica; cada capa aumenta el daño Psíquico recibido un {vuln}'],
      ['造成伤害额外附加1层超能印记（层数>240时对所有属性伤害生效）',
       'Hits add 1 extra Psychic mark (boosts all elemental damage above 240 stacks)',
       'Añade 1 marca Psíquica adicional por golpe (potencia todos los tipos con >240 capas)'],
      { tier2Keys: [], over100: true }
    ],
    ['bug',
      { cluster: [0.008, 0.015, 0.02], inherit: [1.0, 2.0, 3.3] },
      ['释放技能叠加集群，每层使队长继承所有虫系宝可梦{cluster}的基础属性',
       'Casts stack Swarm; each stack grants the captain {cluster} of all Bug allies’ base stats',
       'Lanzar acumula Enjambre; cada capa otorga al capitán {cluster} de las estadísticas base Bicho'],
      ['集群超过90层时献祭所有虫系队员，队长继承其{inherit}基础属性并每秒回复15%最大生命',
       'Above 90 Swarm, sacrifices all Bug allies so the captain inherits {inherit} of their base stats and restores 15% Max HP/s',
       'Con >90 de Enjambre sacrifica a los aliados Bicho; el capitán hereda {inherit} de sus stats base y recupera 15% PS/s'],
      { tier2Keys: ['inherit'], over100: false }
    ],
    ['rock',
      { rockAtk: [0.5, 1.0, 1.5] },
      ['我方宝可梦经过场景岩石时将其直接破坏移除',
       'Allies automatically shatter and remove map rocks when passing near them',
       'Los aliados destruyen y eliminan las rocas del terreno al pasar cerca'],
      ['破坏岩石时岩石系宝可梦的攻击提高{rockAtk}，持续3秒',
       'Breaking a rock boosts Rock Pokémon Attack and Sp. Attack by {rockAtk} for 3s',
       'Al romper una roca, los Pokémon Roca ganan {rockAtk} de ataque durante 3 s'],
      { tier2Keys: ['rockAtk'], over100: false }
    ],
    ['ghost',
      { drain: [0.02, 0.04, 0.05] },
      ['造成伤害20%施加噩梦，叠满5层触发5秒恐惧：无法移动并每秒流失{drain}当前生命（BOSS仅生效15%）',
       '20% on hit to apply Nightmare; 5 stacks inflict 5s Fear, rooting enemies and draining {drain} current HP/s (15% effectiveness vs Bosses)',
       '20% al golpear de aplicar Pesadilla; 5 capas aterran 5 s: inmoviliza y drena {drain} PS actuales/s (15% de eficacia en Jefes)'],
      ['幽灵系技能不会受到障碍物阻挡（层数>240时对所有队员生效）',
       'Ghost moves pass freely through obstacles (applies to all allies above 240 stacks)',
       'Los movimientos Fantasma atraviesan obstáculos (todo el equipo con >240 capas)'],
      { tier2Keys: [], over100: true }
    ],
    ['dragon',
      { allStats: [0.15, 0.3, 0.5] },
      ['击败敌人为小队叠加龙吟（战斗后保留），每50层使全队获得1%无视双防',
       'Defeating enemies stacks Dragon Roar (persists across battles); every 50 stacks grants the squad 1% Defense & Sp. Defense penetration',
       'Derrotar enemigos acumula Rugido (se conserva entre batallas); cada 50 capas el equipo gana 1% de penetración'],
      ['龙系宝可梦的双攻、双防与最大生命提高{allStats}（层数>240时对所有队员生效）',
       'Dragon Pokémon gain {allStats} Attack, Sp. Attack, Defense, Sp. Defense, and Max HP (applies to all allies above 240 stacks)',
       'Los Pokémon Dragón ganan {allStats} en ataques, defensas y PS máx. (todo el equipo con >240 capas)'],
      { tier2Keys: ['allStats'], over100: true }
    ],
    ['dark',
      { burst: [1.0, 2.0, 3.5], atk: [0.6, 1.2, 2.0] },
      ['造成伤害20%施加暗黑，叠满3层重置并将周围大范围敌人拖拽至身旁，造成{burst}伤害',
       '20% on hit to apply Dark; 3 stacks reset, pull nearby enemies inward, and deal {burst} damage',
       '20% al golpear de aplicar Oscuridad; 3 capas atraen a los enemigos cercanos e infligen {burst} de daño'],
      ['恶系宝可梦的双攻提高{atk}（层数>240时对所有队员生效）',
       'Dark Pokémon gain {atk} Attack and Sp. Attack (applies to all allies above 240 stacks)',
       'Los Pokémon Siniestro ganan {atk} de Ataque y At. Esp. (todo el equipo con >240 capas)'],
      { tier2Keys: ['atk'], over100: true }
    ],
    ['steel',
      { shield: [1.5, 3.0, 6.0], pp: [2, 4, 6] },
      ['释放技能20%为小队全体队员施加{shield}平均防御的护盾',
       '20% on cast to grant the whole squad a shield equal to {shield} average Defense',
       '20% al lanzar de otorgar a todo el equipo un escudo del {shield} de la Defensa media'],
      ['钢系宝可梦的最大PP提高{pp}点（层数>240时对所有队员生效）',
       'Steel Pokémon gain {pp} Max PP (applies to all allies above 240 stacks)',
       'Los Pokémon Acero ganan {pp} de PP máx. (todo el equipo con >240 capas)'],
      { tier2Keys: ['pp'], over100: true }
    ],
    ['fairy',
      { heal: [0.01, 0.02, 0.05], revives: [1, 2, 3] },
      ['击败敌人后恢复小队血量比例最低角色{heal}最大生命',
       'Defeating enemies heals the ally with the lowest HP ratio for {heal} of their Max HP',
       'Al derrotar enemigos, cura al aliado con menos porcentaje de PS un {heal} de sus PS máx.'],
      ['妖精系宝可梦阵亡时以50%生命复活，每场战斗最多{revives}次（层数>240时对所有队员生效）',
       'Fairy Pokémon revive at 50% HP upon fainting, up to {revives} time(s) per battle (applies to all allies above 240 stacks)',
       'Los Pokémon Hada reviven con 50% de PS al caer, hasta {revives} vez/veces por combate (todo el equipo con >240 capas)'],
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
