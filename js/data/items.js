/* Run-long, stackable special items; carried potions share a slot with Mega and Z. */
G.Items = (() => {
  const EXTRA_TAGS = Object.freeze({
    economy: { zh: '经济', en: 'Economy', es: 'Economía', group: 'utility' },
    growth:  { zh: '成长', en: 'Growth',  es: 'Progreso', group: 'utility' },
    utility: { zh: '功能', en: 'Utility', es: 'Utilidad', group: 'utility' }
  });
  const LIST=[
    {id:'leftovers',name:'Restos',desc:'Recupera un poco de vida de forma continua.',tags:['survival']},
    {id:'quickclaw',name:'Garra Rápida',desc:'Aumenta la agilidad en +5 por acumulación.',tags:['agility']},
    {id:'focussash',name:'Banda Focus',desc:'Evita un golpe mortal. Se consume al activarse.',tags:['survival']},
    {id:'shellbell',name:'Cascabel Concha',desc:'El daño causado recupera un poco de vida.',tags:['survival','attack']},
    {id:'amuletcoin',name:'Moneda Amuleto',desc:'Consigue más monedas al terminar la aventura.',tags:['economy']},
    {id:'luckyegg',name:'Huevo Suerte',desc:'Aumenta la experiencia obtenida.',tags:['growth']},
    {id:'choicescarf',name:'Pañuelo Elección',desc:'Aumenta la velocidad de movimiento.',tags:['speed']},
    {id:'rockyhelmet',name:'Casco Dentado',desc:'Devuelve parte del daño al recibir contacto.',tags:['survival','attack']},
    {id:'assaultvest',name:'Chaleco Asalto',desc:'Aumenta el multiplicador de reducción de daño.',tags:['survival']},
    {id:'masterytm',name:'MT de Especialización',desc:'Permite especializar un movimiento que haya alcanzado su nivel máximo.',boss:true,icon:'pixel:1162358',tags:['growth','utility']},
    {id:'linker',name:'Enlazador',desc:'Concede una oportunidad de unir movimientos.',boss:true,icon:'pixel:213770',tags:['utility']},
    {id:'luckymedal',name:'Medalla Fortuna',desc:'Añade una opción al subir de nivel.',boss:true,icon:'pixel:768207',tags:['growth','utility']},
    {id:'candyjar',name:'Tarro de Caramelos',desc:'Permite guardar PP por encima del máximo; esa reserva se recupera más despacio.',boss:true,icon:'pixel:655071',tags:['pp']},
    {id:'couragemedal',name:'Medalla Coraje',desc:'Los movimientos cuerpo a cuerpo pueden recuperar PP de todo su hueco.',boss:true,icon:'pixel:768226',tags:['melee','pp']},
    {id:'flamethrower',name:'Lanzallamas portátil',desc:'Los impactos a distancia pueden quemar al enemigo.',boss:true,icon:'pixel:460691',tags:['attack','control']},
    {id:'bugnet',name:'Red de Captura',desc:'Aumenta un poco la probabilidad de capturar Pokémon.',boss:true,icon:'pixel:170551',tags:['utility']}
  ];
  const BY=Object.assign(Object.create(null),Object.fromEntries(LIST.map(i=>[i.id,i])));
  const count=(p,id)=>G.LeaderAbilities?.active()&&p===G.Expedition.run.captain&&G.LeaderAbilities.profile().noItems?0:BY[id]?Math.max(0,p?.specialItems?.[id]||0):0;
  const icon=id=>BY[id]?.icon||id;
  function gain(p,id){
    if(!p||!BY[id])return false;
    if(BY[id].infinite===false&&count(p,id)>=1)return false;
    if(G.ExpeditionSupplies&&!G.ExpeditionSupplies.canGain(p,id))return false;
    if(BY[id].unlock&&!p.remote&&G.CardPacks&&!G.CardPacks.enabled(G.DB.save,id))return false;
    p.specialItems ||= {};
    if(id==='masterytm')p.specTokens=(p.specTokens||0)+1;
    else if(id==='linker')p.bonds=(p.bonds||0)+1;
    else p.specialItems[id]=count(p,id)+1;
    G.ExpeditionSupplies?.gained(p,id);G.UniqueItems?.onItemGained?.(p,id);return true;
  }
  function remove(p,id){if(!count(p,id))return false;if(--p.specialItems[id]===0)delete p.specialItems[id];return true;}
  const ownerOf=()=>G.Expedition?.active?G.Expedition.run?.captain:G.Game?.player;
  const permitted=i=>{
    if(!i)return false;
    if(i.expeditionOnly&&!G.Expedition?.active)return false;
    if(i.infinite===false){
      const owner=ownerOf();
      if(owner&&count(owner,i.id)>=1)return false;
      if(G.ExpeditionSupplies&&!G.ExpeditionSupplies.canGain(owner,i.id))return false;
    }
    if(i.unlock&&!(G.DB?.save&&G.CardPacks?.enabled(G.DB.save,i.id)))return false;
    return true;
  };
  function roll(owner,rng=Math.random){
    const pool=LIST.filter(i=>!i.boss&&permitted(i));
    if(!pool.length)return null;
    const picked=G.RunLuck?.pickItem?.(pool,G.Expedition?.run,rng)||pool[Math.min(pool.length-1,Math.floor(rng()*pool.length))];
    return picked.id;
  }
  function rewardChoices(rng=Math.random,rift=true,bonus=0){
    const out=[];
    for(let i=0;i<3;i++){
      const boss=rng()<Math.min(1,(rift?.5:.2)*(1+Math.max(0,Math.min(.8,Number(bonus)||0))));
      const available=LIST.filter(it=>permitted(it)&&(!it.boss||rift||it.unlock||['linker','masterytm'].includes(it.id)));
      let pool=available.filter(it=>!!it.boss===boss&&!out.includes(it.id));
      if(!pool.length)pool=available.filter(it=>!out.includes(it.id));
      const picked=G.RunLuck?.pickItem?.(pool,G.Expedition?.run,rng)||pool[Math.min(pool.length-1,Math.floor(rng()*pool.length))];
      out.push(picked.id);
    }
    return out;
  }
  const cooldownSpeedFactor=p=>count(p,'metronomeitem')?1.05:1;
  const cooldownFactor=p=>1/cooldownSpeedFactor(p);
  const agilityBonus=p=>5*count(p,'quickclaw');
  const ranged=m=>['projectile','beam','boomerang','chain','meteor','nova','cone','turret'].includes(m?.kind);
  function onCast(p,m){
    G.BreakItems?.onCast(p,m);
    G.UniqueItems?.onCast?.(p,m);
    const n=count(p,'couragemedal');
    if(m.kind==='melee'&&n&&Math.random()<Math.min(1,.05*n)){
      const group=p.slots.find(g=>g.includes(m));if(group&&G.MovePP)G.MovePP.add(p,group,1);
    }
  }
  function onHit(p,e,m){
    G.BreakItems?.onHit(p,e,m);
    const n=count(p,'flamethrower');
    if(n&&ranged(m)&&!G.Abilities.suppressEffects(p)&&Math.random()<Math.min(1,.03*n))e.applyBurn(1,p);
  }
  const ACTIVE={
    superpotion:{id:'superpotion',name:'Superpoción',icon:'superpotion',cooldown:30,heal:.30},
    pppotion:{id:'pppotion',name:'Poción PP',icon:'pppotion',cooldown:90},
    spiritspray:{id:'spiritspray',name:'Bruma Mental',icon:'spiritspray',cooldown:90}
  };
  function useActive(p){
    const item=ACTIVE[p?.activeItem];
    if(!item||p.dead||p.remote||(p.activeItemCd||0)>0||G.Game?.state!=='playing')return false;
    if(item.heal){if(p.hp>=p.maxHp)return false;if(G.LeaderKalos?.has(p))G.LeaderKalos.itemHeal(p,p.maxHp*item.heal,true);else p.heal(p.maxHp*item.heal);}
    else if(item.id==='pppotion'){if(p.ppPotionReady)return false;p.ppPotionReady=20;}
    else if(item.id==='spiritspray')p.tempPP=(p.tempPP||0)+15;
    G.BreakItems?.active(p);
    p.activeItemCd=item.cooldown;G.Audio.sfx('heal');return true;
  }
  const typeBonus=(p,m)=>G.STARTER_ITEMS?.reduce((n,i)=>n+(i.type&&i.type===m.type?.toLowerCase()||i.effect&&i.effect===m.damageClass?.toLowerCase()?count(p,i.id)*(i.value||.05):0),0)||0;
  const critBonus=p=>.03*count(p,'scopelens'),critDamage=p=>.1*count(p,'zoomlens');
  const tagsOf=id=>BY[id]?.tags||[];
  const tagLabel=tag=>{
    const core=G.Items?.TAGS?.[tag]||G.UNIQUE_ITEM_TAGS?.[tag]||EXTRA_TAGS[tag];
    if(core)return core[G.I18n?.lang]||core.zh||core.en||tag;
    if(G.U?.TYPE_NAME?.[tag])return G.T?G.T(G.U.TYPE_NAME[tag]):G.U.TYPE_NAME[tag];
    return tag;
  };
  return {EXTRA_TAGS,tagsOf,tagLabel,permitted,typeBonus,critBonus,critDamage,LIST,BY,ACTIVE,count,icon,gain,remove,roll,rewardChoices,cooldownSpeedFactor,cooldownFactor,agilityBonus,ranged,onCast,onHit,useActive};
})();
