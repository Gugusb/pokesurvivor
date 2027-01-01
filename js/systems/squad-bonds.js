/* Run-only class counts and stacks. Physical kinds retain their original cast logic. */
G.SquadBonds=(()=>{
  const GROUPS={projectile:'projectile',boomerang:'projectile',cone:'projectile',melee:'melee',dash:'melee',beam:'beam',chain:'chain',meteor:'area',trail:'area',area:'area',buff:'buff',nova:'bloom',aura:'bloom',bloom:'bloom',orbit:'orbit',mine:'summon',turret:'summon',summon:'summon'};
  const KINDS=['projectile','melee','beam','chain','area','bloom','orbit','summon','buff'],ALL_KINDS=[...KINDS];
  const group=id=>GROUPS[id]||id,cfg=()=>G.EconomyConfig.classBonds;
  const L=(es,en,zh)=>G.I18n.lang==='zh'?zh:G.I18n.lang==='en'?en:es;
  function label(id){return ({projectile:L('Proyectil','Projectile','投射物'),melee:L('Cuerpo a cuerpo','Melee','近战'),beam:L('Rayo','Beam','能量柱'),chain:L('Cadena','Chain','连锁'),area:L('Ataque de área','Area strike','区域打击'),bloom:L('Floración','Bloom','绽放'),orbit:L('Órbita','Orbit','环绕'),summon:L('Invocación','Summon','召唤'),buff:L('Apoyo','Support','辅助')})[group(id)]||id;}
  let layers=Object.create(null),signature='',counts=new Map(),revision=0;
  const key=(category,id)=>category+':'+(category==='skill'?group(id):id);
  function reset(){layers=Object.create(null);signature='';counts=new Map();revision++;}
  function refresh(){
    const emblems=G.Expedition?.run?.emblems||{},team=G.Squad?.active?G.Squad.actors():[],next=String(G.LeagueRank?.rules().tier||0)+JSON.stringify(emblems)+String(G.TrainerTalents?.sum('captainOmniTag')||0)+team.map(p=>p.mon.name+':'+p.mon.types.join(',')+':'+(G.EGG_GROUPS[p.dex]||[15]).join(',')+':'+p.moves.map(m=>group(m.kind)).join(',')).join('|');
    if(next===signature)return;signature=next;revision++;const names=new Map();
    for(const p of team){const tags={types:p.mon.types,eggs:G.EGG_GROUPS[p.dex]||[15],skill:p.moves.map(m=>group(m.kind))};
      for(const category of Object.keys(tags).filter(c=>G.LeagueRank?.allows(c)??true))for(const id of new Set(tags[category])){const k=key(category,id);if(!names.has(k))names.set(k,new Set());names.get(k).add(p.mon.name);}
    }
    counts=new Map([...names].map(([k,n])=>[k,n.size]));
    for(const [id,n]of Object.entries(emblems)){const k=key('types',id);counts.set(k,(counts.get(k)||0)+n);}
    const omni=G.TrainerTalents?.sum('captainOmniTag')||0;if(omni)for(const [k,n]of counts)if(n>0)counts.set(k,n+omni);
  }
  function count(category,id){if(!(G.LeagueRank?.allows(category)??true))return 0;return counts.get(key(category,id))||0;}
  function layer(category,id){if(!(G.LeagueRank?.allows(category)??true))return 0;return layers[key(category,id)]??(category==='eggs'?1:0);}
  function setLayer(category,id,n){
    if(!(G.LeagueRank?.allows(category)??true))return false;
    const valid=category==='types'?Object.hasOwn(G.U.TYPE_NAME,id):category==='eggs'?Number.isInteger(+id)&&+id>=1&&+id<=15:category==='skill'&&ALL_KINDS.includes(group(id));
    if(!G.Squad?.active||!valid||!Number.isFinite(n)||n<0||n>10000)return false;
    n=Math.round(n*1e6)/1e6;if(layers[key(category,id)]!==n)revision++;layers[key(category,id)]=n;return true;
  }
  function addLayer(category,id,amount){return Number.isFinite(amount)&&amount>0&&setLayer(category,id,Math.min(10000,layer(category,id)+amount));}
  const scale=n=>1+.25*Math.log2(Math.max(1,n));
  function value(id,stat,n=layer('skill',id)){
    const v=cfg()[group(id)]?.[stat]??cfg()[stat];if(!Array.isArray(v))return v||0;const [a,b,c]=cfg().layerNodes;
    return n<=b?v[0]+(v[1]-v[0])*(n-a)/(b-a):n<=c?v[1]+(v[2]-v[1])*(n-b)/(c-b):v[2]+(v[2]-v[0])/(c-a)*(n-c)*cfg().after500SlopeFactor;
  }
  function thresholds(kind){kind=group(kind);const t=cfg()[kind]?.thresholds||cfg().thresholds||[3,7];return [t[0]??3,t[1]??7];}
  function state(kind){kind=group(kind);const n=count('skill',kind),l=layer('skill',kind),[t1,t2]=thresholds(kind);return {kind,count:n,layers:l,tier:!KINDS.includes(kind)?0:n>=t2?t2:n>=t1?t1:0,scale:scale(l)};}
  const applies=(p,m)=>!!p?.isSquadMember&&G.Squad?.active&&G.Squad.deployed().includes(p)&&!m?.zMove;
  function stats(p,m){return applies(p,m)?state(m?.kind):{count:0,layers:0,tier:0,scale:0};}
  const isTier2=b=>!!(b?.tier&&b.tier>=thresholds(b.kind)[1]);
  function tier1ClassKind(p,m){
    if(!G.Squad?.active||!p||!m||m.zMove||m.typeBondDirect||m.typeBondSecondary||m.talentPulse)return null;
    if(m.statusKind&&!m.bloomDetonate)return null;
    if(!G.Squad.actors().includes(p))return null;
    const k=group(m.kind);
    if(!k||k==='buff'||!KINDS.includes(k))return null;
    return state(k).tier>0?k:null;
  }
  function finalDamageFactor(p,m){
    const k=tier1ClassKind(p,m);
    return k?1+value(k,'tier1FinalDamage'):1;
  }
  function resistIgnore(p,m){
    const k=tier1ClassKind(p,m);
    return k?Math.max(0,Math.min(1,Number(cfg().tier1ResistIgnore??0.4))):0;
  }
  function bloomMarkRatio(){const c=cfg().bloom||{};if(G.Squad?.active&&state('bloom').tier>=thresholds('bloom')[0])return value('bloom','markDamage');return c.baseMarkDamage??3;}
  function bloomTier2(){return !!(G.Squad?.active&&isTier2(state('bloom')));}
  function bloomMaxMarks(){return cfg().bloom?.maxStacks||10;}
  function crowd(p){const c=cfg().melee;return Math.min(c.maxCrowd,G.EnemyMgr.queryCircle(p.x,p.y,c.crowdRadius).filter(e=>!e.dead).length);}
  function agilityPct(p,m){const b=stats(p,m),full=isTier2(b);if(!b.tier)return 0;return b.kind==='projectile'||b.kind==='area'?value(b.kind,'agility'):b.kind==='chain'&&full?.3*b.scale:b.kind==='melee'&&full?crowd(p)*cfg().melee.agilityPerEnemy:0;}
  function agility(p,m){return 1+agilityPct(p,m);}
  function stamina(p,m){const b=stats(p,m);return 1+(b.tier&&(b.kind==='projectile'||b.kind==='area')?value(b.kind,'stamina'):0);}
  const sustain=()=>1;
  function damage(v,kind,k){v.dmg*=k;v.bondDamageContributions=[...(v.bondDamageContributions||[]),[kind,k]];}
  function move(p,m){
    if(m.bondApplied||!applies(p,m))return m;const b=stats(p,m);if(!b.tier||b.kind==='buff')return m;
    const full=isTier2(b),v={...m,bondApplied:true,bondScale:b.scale,bondTier:b.tier,bondKind:b.kind};
    if(full){v.bondPalette='class:'+b.kind;v.bondColor=cfg().visuals[b.kind][2];}
    if(b.kind==='projectile'&&full){v.bondRecall=true;v.pierce=(m.pierce||0)+(cfg().projectile.pierceBonus??3);v.bondCritFactor=(m.bondCritFactor||1)*(cfg().projectile.critDamageMultiplier??1.5);}
    if(b.kind==='melee'){const k=1+value('melee','range');if(m.kind==='dash')v.width=(m.width||34)*k;else v.radius=m.radius*k;}
    if(b.kind==='beam'){v.radius=m.radius*(1+.35*b.scale);v.bondSustain=full;}
    if(b.kind==='chain'){v.count=(m.count||1)+Math.max(1,Math.floor(2*b.scale));v.bondChain=full;}
    if(b.kind==='area'&&full){v.bondArea=true;v.bondPlacement=cfg().area.placementMultiplier;}
    if(b.kind==='bloom'){v.bondBloomMarkDmg=value('bloom','markDamage');if(full){v.bondBloomTier2=true;}}
    if(b.kind==='orbit'){v.radius=m.radius*(1+cfg().orbit.radiusBonus);damage(v,b.kind,1+value('orbit','damage'));v.bondLaunch=full;}
    if(b.kind==='summon'){
      v.bondTargetRange=1+value('summon','targetRange');
      if(m.kind==='turret')v.range=(m.range||300)*v.bondTargetRange;
      v.bondQuantity=1+value('summon','quantity');
      if(full){if(m.kind==='turret'){v.bondTargets=1+cfg().summon.turretTargetsBonus;Object.assign(v,G.Moves.turretTiming(m,0,cfg().summon.fireRateMultiplier));damage(v,b.kind,1+value('summon','turretDamage'));}
        else{v.radius=m.radius*(1+cfg().summon.mineRadiusBonus);damage(v,b.kind,1+value('summon','mineDamage'));v.bondStun=cfg().summon.mineStunSeconds;v.bondStunChance=1;}}
    }
    return v;
  }
  function afterHit(p,e,m,dealt){
    if(!(dealt>0)||!applies(p,m))return;
    if(group(m.kind)==='melee'&&isTier2(stats(p,m)))p.heal(dealt*crowd(p)*cfg().melee.lifestealPerEnemy);
    if(m.bondStun&&!e.dead&&Math.random()<(m.bondStunChance??1)){const baseStun=m.bondStun*(e.boss?cfg().bossStunFactor:1),adjStun=G.TypeBonds?.controlDuration?.('stun',baseStun)??baseStun;G.Enemy.control(e,'stun',adjStun);G.FX.ring(e.x,e.y,e.r,e.r+8,m.bondColor||'#fff',.18,2);}
    if(m.bondSlow&&!e.dead)e.applySlow(m.bondSlow,2.5);
  }
  function onPierce(p){
    if(!(p.pierce>0)||!p.bondPierceGrowth||p.zMove)return;
    const k=1+p.bondPierceGrowth,c=cfg().projectile;
    p.bondBaseR??=p.r;p.bondBaseScale??=p.visualScale||(p.r>=8?1.5:1);
    p.bondSizeGrowth=Math.min(c.maxSizeMultiplier,(p.bondSizeGrowth||1)*k);
    p.r=Math.min(c.maxRadius,p.bondBaseR*p.bondSizeGrowth);p.visualScale=p.bondBaseScale*p.r/p.bondBaseR;
    // Keep damage growing independently of the size cap; leave headroom for later multipliers.
    const before=p.dmg;p.dmg=Math.min(Number.MAX_VALUE/1e12,p.dmg*k);const damageK=before>0?p.dmg/before:1;
    const factors=[...(p.bondDamageContributions||[])],i=factors.findIndex(([id])=>id==='projectile');
    if(i>=0)factors[i]=['projectile',factors[i][1]*damageK];else factors.push(['projectile',damageK]);p.bondDamageContributions=factors;
  }
  function describeAt(kind,n=0,tier){
    const k=group(kind),[t1,t2]=thresholds(k),c=cfg(),sep=G.I18n.lang==='zh'?'。':'. ',pct=n=>Number((n*100).toFixed(2))+'%',num=n=>Number(n.toFixed(2)),val=(id,stat)=>value(id,stat,n),sc=scale(n);
    if(tier===undefined)tier=t2;
    if(k==='buff')return L('3 aliados: multiplicador de reducción de daño del equipo +','3 allies: squad damage reduction multiplier +','3人激活：全队减伤倍率提高 ')+pct(val('buff','reduction'))+sep+L('5 aliados: cada apoyo gana una venda cada 5s; cura al aliado con menos del 50% de vida por el 10% de la vida máxima total de apoyos.','5 allies: each support gains a bandage every 5s; heal an ally below half HP for 10% of support total max HP.','5人激活：辅助队员每5秒获得绷带；友方生命低于50%时，消耗绷带治疗辅助队员最大生命总和的10%。');
    if(!KINDS.includes(k))return L('Sin efecto activo todavía.','No active effect yet.','暂不激活羁绊效果。');
    if(!tier)return L('Se activa con '+t1+' especies.','Activates with '+t1+' species.',t1+'名不同宝可梦激活。')+(k==='bloom'?L(' Las habilidades de Floración rompen Escudo Innato +150% más rápido.',' Bloom moves break Innate Shield 150% faster.',' 绽放类技能削弱生得护盾效率+150%。'):'');
    const cname=label(k),t1Extra=L('; daño final '+cname+' +','; '+cname+' final DMG +','；'+cname+'技能最终伤害+')+pct(val(k,'tier1FinalDamage'))+L(' (multiplicador de vínculo), ignora ',' (bond multiplier), ignore ','（独立羁绊乘区），无视')+pct(c.tier1ResistIgnore??0.4)+L(' de resistencia de tipo',' type resistance','属性抵抗');
    const base={
      projectile:()=>L('Agilidad base +','Base agility +','基础敏捷+')+pct(val(k,'agility'))+L(', aguante +',', stamina +','，结算耐力+')+pct(val(k,'stamina')),
      melee:()=>L('Alcance de impacto +','Splash range +','溅射范围+')+pct(val(k,'range')),
      beam:()=>L('Longitud del rayo +','Beam length +','能量柱长度+')+pct(.35*sc),
      chain:()=>L('Saltos adicionales +','Additional jumps +','连锁数量+')+Math.max(1,Math.floor(2*sc)),
      area:()=>L('Agilidad +','Agility +','结算敏捷+')+pct(val(k,'agility'))+L(', aguante +',', stamina +','，结算耐力+')+pct(val(k,'stamina')),
      bloom:()=>L('Multiplicador de explosión de Marca de Floración (10 capas, escala con At.+At.Esp. del capitán) aumentado a ','Bloom Mark (10-stack, scales with captain Atk+Sp.Atk) explosion multiplier raised to ','满层绽放标记爆炸倍率提高至 ')+pct(val(k,'markDamage'))+L(', ruptura de Escudo Innato +150%',', Innate Shield break +150%','（按队长物攻+特攻结算），削弱生得护盾效率+150%'),
      orbit:()=>L('Radio +','Orbit radius +','环绕半径+')+pct(c.orbit.radiusBonus)+L(', daño +',', damage +','，伤害+')+pct(val(k,'damage')),
      summon:()=>L('Alcance de detección +','Targeting range +','索敌范围+')+pct(val(k,'targetRange'))+L(', límite +',', capacity +','，数量上限+')+pct(val(k,'quantity'))
    }[k]()+t1Extra;
    if(tier<t2)return base+sep+L('El segundo efecto requiere '+t2+' especies.','The second effect requires '+t2+' species.',t2+'名不同宝可梦解锁二级效果。');
    const extra={
      projectile:()=>L('Penetración +'+c.projectile.pierceBonus+', los golpes críticos infligen ×'+c.projectile.critDamageMultiplier+' de daño crítico; al alcanzar su distancia o duración máxima, si el proyectil conserva penetración, regresa al lanzador y desaparece al agotarla.','Pierce +'+c.projectile.pierceBonus+', critical hits deal '+c.projectile.critDamageMultiplier+'× crit damage; upon reaching maximum distance or lifetime, projectiles with remaining pierce return to the caster and vanish once pierce is spent.','穿透+'+c.projectile.pierceBonus+'，造成'+c.projectile.critDamageMultiplier+'倍的暴击伤害；投射物飞行至极限距离或极限寿命后若仍有穿透次数，则折返召回至发射者身边，穿透次数耗尽后消失。'),
      melee:()=>L('Cada enemigo cercano: agilidad +','Per nearby enemy: agility +','周围每名敌人：敏捷+')+pct(c.melee.agilityPerEnemy)+L(', robo de vida +',', lifesteal +','，吸血率+')+pct(c.melee.lifestealPerEnemy)+L('; máximo ','; up to ','；最多')+c.melee.maxCrowd+L(' enemigos.',' enemies.','名敌人。'),
      beam:()=>L('Mantén el rayo gastando PP.','Sustain the beam by spending PP.','持续消耗PP维持光柱。'),
      chain:()=>L('Agilidad +','Agility +','敏捷+')+pct(.3*sc)+L('; saltos retardados que detienen al blanco brevemente.','; delayed jumps briefly stagger targets.','；延迟连锁使目标短暂停顿，可同时释放新连锁。'),
      area:()=>L('Aviso ×','Windup ×','陨石前摇×')+c.area.windupMultiplier+L(', crecimiento hasta ×',', splash grows to ×','，溅射范围成长至×')+c.area.maxRadiusMultiplier+L(', colocación ×',', placement ×','，落点范围×')+c.area.placementMultiplier,
      bloom:()=>L('Al explotar una Marca de Floración, aturde al objetivo principal '+(c.bloom.tier2StunSeconds||2)+' s (Jefes '+num((c.bloom.tier2StunSeconds||2)*c.bossStunFactor)+' s) y reparte al azar '+(c.bloom.tier2SpreadStacks||6)+' capas de Marca de Floración entre enemigos cercanos.','When a Bloom Mark explodes, stuns the main target for '+(c.bloom.tier2StunSeconds||2)+'s (Bosses '+num((c.bloom.tier2StunSeconds||2)*c.bossStunFactor)+'s) and randomly distributes '+(c.bloom.tier2SpreadStacks||6)+' Bloom Mark stacks to nearby enemies.','绽放印记爆炸时，眩晕主目标'+(c.bloom.tier2StunSeconds||2)+'秒（BOSS '+num((c.bloom.tier2StunSeconds||2)*c.bossStunFactor)+'秒），并向附近敌人随机分配'+(c.bloom.tier2SpreadStacks||6)+'层绽放印记。'),
      orbit:()=>L('Repone un anillo por recarga; busca al ','Refills a full ring each cooldown; searches within ','每次冷却补满一圈，索敌半径为环绕半径的')+pct(c.orbit.launchRangeMultiplier)+L('; vuelo curvo sin colisión con terreno, penetración +2; daño ×','; curved flight through terrain, +2 pierce; damage ×','；沿渐直弧线飞出，无视地形，穿透+2，伤害×')+c.orbit.launchDamage,
      summon:()=>L('Torreta: blancos +','Turret: targets +','炮台：目标+')+c.summon.turretTargetsBonus+L(', cadencia ×',', fire rate ×','，射速×')+c.summon.fireRateMultiplier+L(', daño +',', damage +','，伤害+')+pct(val(k,'turretDamage'))+L('; mina: radio +','; mine: radius +','；地雷：范围+')+pct(c.summon.mineRadiusBonus)+L(', daño +',', damage +','，伤害+')+pct(val(k,'mineDamage'))+L(', aturde ',', stun ','，眩晕')+c.summon.mineStunSeconds+L(' s (jefes ',' s (Bosses ','秒（BOSS ')+num(c.summon.mineStunSeconds*c.bossStunFactor)+L(' s).',' s).','秒）。')
    }[k]();
    return base+'。'+extra;
  }
  function tiersFor(kind, nOverride){
    const k=group(kind),n=nOverride==null?layer('skill',k):nOverride,cnt=count('skill',k),[t1,t2]=thresholds(k),c=cfg(),pct=v=>Number((v*100).toFixed(2))+'%',val=(id,stat)=>value(id,stat,n),sc=scale(n);
    const T=text=>({text:String(text),scaled:false}),S=text=>({text:String(text),scaled:true}),mk=(threshold,active,parts)=>({threshold,active,parts,text:parts.map(p=>p.text).join('')});
    if(k==='buff')return [
      mk(t1,cnt>=t1,[T(L('Reducción de daño del equipo +','Team DR multiplier +','全队减伤倍率 +')),S(pct(val('buff','reduction')))]),
      mk(t2,cnt>=t2,[T(L('Venda cada 5s: cura al aliado <50% PS un 10% del PS máx. de apoyos','Bandage every 5s heals <50% HP ally for 10% support max HP','每5秒获绷带，半血以下队友回血 10% 辅助总上限'))])
    ];
    if(!KINDS.includes(k))return [];
    const p1={
      projectile:()=>[T(L('Agilidad +','Agility +','敏捷 +')),S(pct(val(k,'agility'))),T(L(' · Aguante +',' · Stamina +',' · 耐力 +')),S(pct(val(k,'stamina')))],
      melee:()=>[T(L('Alcance +','Splash range +','溅射范围 +')),S(pct(val(k,'range')))],
      beam:()=>[T(L('Longitud +','Beam length +','能量柱长度 +')),S(pct(.35*sc))],
      chain:()=>[T(L('Saltos +','Chain jumps +','连锁目标 +')),S(Math.max(1,Math.floor(2*sc)))],
      area:()=>[T(L('Agilidad +','Agility +','敏捷 +')),S(pct(val(k,'agility'))),T(L(' · Aguante +',' · Stamina +',' · 耐力 +')),S(pct(val(k,'stamina')))],
      bloom:()=>[T(L('Explosión 10 capas → ','10-stack burst → ','满层爆炸倍率 → ')),S(pct(val(k,'markDamage'))),T(L(' · Ruptura escudo +150%',' · Shield break +150%',' · 破盾 +150%'))],
      orbit:()=>[T(L('Radio +','Radius +','半径 +')+pct(c.orbit.radiusBonus)+L(' · Daño +',' · Damage +',' · 伤害 +')),S(pct(val(k,'damage')))],
      summon:()=>[T(L('Alcance de detección +','Targeting range +','索敌范围 +')),S(pct(val(k,'targetRange'))),T(L(' · Límite +',' · Cap +',' · 上限 +')),S(pct(val(k,'quantity')))]
    }[k]();
    const p2={
      projectile:()=>[T(L('Penetración +'+c.projectile.pierceBonus+' · Crít. ×'+c.projectile.critDamageMultiplier+' · Regresa al límite con penetración','Pierce +'+c.projectile.pierceBonus+' · Crit ×'+c.projectile.critDamageMultiplier+' · Recall at max dist/life','穿透 +'+c.projectile.pierceBonus+' · 暴伤 ×'+c.projectile.critDamageMultiplier+' · 极限距离或寿命后折返'))],
      melee:()=>[T(L('Por enemigo cerca: Agi +'+pct(c.melee.agilityPerEnemy)+' · Robo +'+pct(c.melee.lifestealPerEnemy)+' (máx. '+c.melee.maxCrowd+')','Per nearby foe: Agi +'+pct(c.melee.agilityPerEnemy)+', Lifesteal +'+pct(c.melee.lifestealPerEnemy)+' (max '+c.melee.maxCrowd+')','周围每敌：敏捷 +'+pct(c.melee.agilityPerEnemy)+' · 吸血 +'+pct(c.melee.lifestealPerEnemy)+'（上限'+c.melee.maxCrowd+'）'))],
      beam:()=>[T(L('Mantiene el rayo gastando PP','Spend PP to sustain beam continuously','消耗 PP 持续维持光柱'))],
      chain:()=>[T(L('Agilidad +','Agility +','敏捷 +')),S(pct(.3*sc)),T(L(' · Cadenas retardadas aturden brevemente',' · Delayed chains stagger targets',' · 延迟连锁并短暂停顿'))],
      area:()=>[T(L('Aviso ×'+c.area.windupMultiplier+' · Crece ×'+c.area.maxRadiusMultiplier+' · Zona ×'+c.area.placementMultiplier,'Windup ×'+c.area.windupMultiplier+' · Splash ×'+c.area.maxRadiusMultiplier+' · Spread ×'+c.area.placementMultiplier,'前摇 ×'+c.area.windupMultiplier+' · 溅射 ×'+c.area.maxRadiusMultiplier+' · 落点 ×'+c.area.placementMultiplier))],
      bloom:()=>[T(L('Aturde al objetivo '+(c.bloom.tier2StunSeconds||2)+'s y reparte '+(c.bloom.tier2SpreadStacks||6)+' capas','Burst stuns main target '+(c.bloom.tier2StunSeconds||2)+'s & spreads '+(c.bloom.tier2SpreadStacks||6)+' stacks','爆炸眩晕主目标 '+(c.bloom.tier2StunSeconds||2)+'s 并散射 '+(c.bloom.tier2SpreadStacks||6)+' 层印记'))],
      orbit:()=>[T(L('Repone aro y dispara en arco · Pen. +2 · Daño ×'+c.orbit.launchDamage,'Refills ring & launches curved shots (+2 pierce, ×'+c.orbit.launchDamage+' dmg)','冷却补满并飞出 · 穿透 +2 · 伤害 ×'+c.orbit.launchDamage))],
      summon:()=>[T(L('Torreta: +'+c.summon.turretTargetsBonus+' obj. / ×'+c.summon.fireRateMultiplier+' cad. / +','Turret +'+c.summon.turretTargetsBonus+' targets/×'+c.summon.fireRateMultiplier+' rate/+','炮台：目标+'+c.summon.turretTargetsBonus+' 射速×'+c.summon.fireRateMultiplier+' 伤+')),S(pct(val(k,'turretDamage'))),T(L('; Mina: +'+pct(c.summon.mineRadiusBonus)+' rad. / +','; Mine +'+pct(c.summon.mineRadiusBonus)+' size/+','；地雷：范围+'+pct(c.summon.mineRadiusBonus)+' 伤+')),S(pct(val(k,'mineDamage'))),T(L(' / '+c.summon.mineStunSeconds+'s',' / stun '+c.summon.mineStunSeconds+'s',' 晕'+c.summon.mineStunSeconds+'s'))]
    }[k]();
    const cname=label(k),t1Common=[
      T(L(' · Daño final '+cname+' +',' · '+cname+' final DMG +',' · '+cname+'技能最终伤害 +')),
      S(pct(val(k,'tier1FinalDamage'))),
      T(L(' · Ignora '+pct(c.tier1ResistIgnore??0.4)+' resist. de tipo',' · Ignore '+pct(c.tier1ResistIgnore??0.4)+' type resist',' · 无视 '+pct(c.tier1ResistIgnore??0.4)+' 属性抵抗'))
    ];
    return [mk(t1,cnt>=t1,[...p1,...t1Common]),mk(t2,cnt>=t2,p2)];
  }
  function description(kind){const b=state(kind);return describeAt(b.kind,b.layers,b.tier);}
  function restore(saved){reset();for(const [k,n]of Object.entries(saved||{})){const i=k.indexOf(':');setLayer(k.slice(0,i),k.slice(i+1),n);}refresh();}
  return {snapshot:()=>({...layers}),restore,GROUPS,KINDS,ALL_KINDS,group,label,thresholds,reset,refresh,count,layer,setLayer,addLayer,state,stats,scale,value,crowd,agility,agilityPct,stamina,sustain,move,afterHit,onPierce,finalDamageFactor,resistIgnore,bloomMarkRatio,bloomTier2,bloomMaxMarks,describeAt,tiersFor,description,palette:id=>cfg().visuals[id.replace('class:','')],get revision(){return revision;}};
})();
