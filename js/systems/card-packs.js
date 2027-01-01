/* Finite, account-wide packs. Server runs this same rule set atomically. */
G.CardPacks=(()=>{
 const PRICE=800;
 const themes=[['sprout','Primer brote','First Sprout','初芽', '#8bd5a5'],['ocean','Brisa marina','Sea Breeze','海风','#82d4ee'],['sunset','Atardecer','Sunset','落日','#ffa785'],['stars','Cielo estrellado','Starry Sky','星夜','#b6a4f5'],['snow','Nieve suave','Soft Snow','初雪','#bce8ed'],['forest','Bosque','Forest','林间','#71c5a4'],['flame','Chispa','Spark','火花','#f88a8d'],['thunder','Relámpago','Lightning','雷光','#f2d86b'],['sakura','Pétalos','Petals','樱雨','#f4a9cf'],['journey','Nuevo viaje','New Journey','启程','#cba77d']].map(([id,es,en,zh,color])=>({id,name:{es,en,zh},color}));
 const local=v=>v?.[G.I18n.lang]||v?.en||v;
 const skills=[
  {key:'agility',icon:'pixel:1380748',name:{es:'Agilidad',en:'Agility',zh:'敏捷成长'},desc:{es:'+5% de agilidad base',en:'+5% base agility',zh:'+5%基础敏捷'}},
  {key:'stamina',icon:'pixel:955607',name:{es:'Aguante',en:'Stamina',zh:'耐力成长'},desc:{es:'+5% de aguante base',en:'+5% base stamina',zh:'+5%基础耐力'}},
  {key:'retention',icon:'pixel:513345',name:{es:'Conservación PP',en:'PP Retention',zh:'PP留存率'},desc:{es:'+3% de no gastar PP',en:'+3% chance to spend no PP',zh:'施放时不消耗PP的概率 +3个百分点'}}
 ].map(u=>({...u,id:'skill:'+u.key,kind:'skill',max:6}));
 const items=[...G.STARTER_ITEMS,...(G.BREAKTHROUGH_ITEMS||[]),...(G.ExpeditionCards?.ITEMS||[])];
 const itemCard=u=>({id:'item:'+u.id,kind:'item',key:u.id,max:1,name:u.name,desc:u.desc,icon:u.icon,boss:!!u.boss});
 const legacy={id:'stat:cd',kind:'stat',key:'cd',max:8,name:G.Upgrades.BY.cd.name,desc:G.Upgrades.BY.cd.unit,icon:'pixel:1380748',retired:true};
 const legacyMaxPp={id:'skill:maxpp',kind:'skill',key:'maxpp',max:6,name:{es:'Reserva PP',en:'PP Capacity',zh:'PP上限'},desc:{es:'+1 PP máximo',en:'+1 maximum PP',zh:'所有技能最大PP +1'},icon:'pixel:955843',retired:true};
 const packs=[
  {id:'beginner',price:800,name:{es:'Primeros pasos',en:'Beginner Pack',zh:'初心者包'},cards:[...G.Upgrades.LIST.filter(u=>u.id!=='cd').map(u=>({id:'stat:'+u.id,kind:'stat',key:u.id,max:u.max,name:u.name,desc:u.unit,icon:u.icon})),...G.STARTER_ITEMS.map(itemCard),...skills,...(G.BREAKTHROUGH_ITEMS||[]).map(itemCard),{id:'tickets',kind:'tickets',max:10,name:{es:'100 vales',en:'100 Draw Tickets',zh:'抽奖券 ×100'},icon:'ticket'},{id:'gems',kind:'gems',max:10,name:{es:'20 gemas',en:'20 Ability Gems',zh:'特性宝石 ×20'},icon:'pixel:513338'},...themes.map(u=>({id:'theme:'+u.id,kind:'theme',key:u.id,max:1,name:u.name,icon:{"sprout":"pixel:1077348","ocean":"pixel:838072","sunset":"pixel:1231071","stars":"pixel:1197696","snow":"pixel:1143076","forest":"pixel:915791","flame":"pixel:448773","thunder":"pixel:718108","sakura":"pixel:227053","journey":"pixel:755643"}[u.id]}))]}
 ];
 packs.push({id:'long-march',price:5000,name:{es:'La larga marcha',en:'Long March Pack',zh:'长征之路卡包'},cards:[
  ['specialize','Especialización','Skill specialization','技能专精'],['link','Vínculo','Skill link','技能联结'],['breakthrough','Superación','Skill breakthrough','技能突破'],['pokemon-breakthrough','Ascenso Pokémon','Pokémon breakthrough','宝可梦突破']
 ].map(([key,es,en,zh])=>({id:'training:'+key,kind:'training',key,max:1,name:{es,en,zh},desc:key==='pokemon-breakthrough'?{es:'Desbloquea ascensos con dos compañeros del mismo rango en la sala Pokémon.',en:'Unlock Pokémon training-room breakthroughs using two same-star companions.',zh:'永久解锁宝可梦训练室中的突破：消耗两名同星、分别匹配蛋组与技能标签的队员。'}:{es:'Permiso permanente para la opción correspondiente del dojo de expedición.',en:'Permanently unlock the corresponding expedition skill-training option.',zh:'永久解锁技能修炼中的对应选项。'},icon:{"specialize":"pixel:1162358","link":"pixel:213770","breakthrough":"pixel:1240488","pokemon-breakthrough":"pixel:313588"}[key]}))});
 const legacyFruits=['type','skill','slot'].map(key=>({id:'fruit:'+key,kind:'expedition',key,max:1,name:{en:'Legacy '+key+' fruits',zh:'旧果实权限'},desc:{en:'Preserved category permission',zh:'保留原整类权限'},icon:'berry'}));
 const legacyMaxHp={id:'expedition:maxHp',kind:'expedition',key:'maxHp',max:10,name:{es:'Vitalidad de entrenador',en:'Squad Vitality',zh:'生命扩容'},desc:{es:'Retirado',en:'Retired',zh:'已移除'},icon:'pixel:590654',retired:true};
 const legacyStartShield={id:'expedition:startShield',kind:'expedition',key:'startShield',max:10,name:{es:'Escudo de corazón',en:'Squad Shield',zh:'护心护盾'},desc:{es:'Retirado',en:'Retired',zh:'已移除'},icon:'pixel:1090654',retired:true};
 const legacyInviteChance={id:'expedition:inviteChance',kind:'expedition',key:'inviteChance',max:10,name:{es:'Afinidad de compañeros',en:'Companion Affinity',zh:'伙伴亲和'},desc:{es:'Retirado',en:'Retired',zh:'已移除'},icon:'pixel:590645',retired:true};
 const legacyClearHeal={id:'expedition:clearHeal',kind:'expedition',key:'clearHeal',max:1,name:{es:'Raciones de victoria',en:'Victory Rations',zh:'凯旋补给'},desc:{es:'Retirado',en:'Retired',zh:'已移除'},icon:'pixel:990355',retired:true};
 packs.find(p=>p.id==='long-march').cards.push(...(G.ExpeditionCards?.FRUITS||[]),...(G.ExpeditionCards?.PERKS||[]),...(G.ExpeditionCards?.RESERVES||[]),...(G.ExpeditionCards?.EVENTS||[]),...(G.ExpeditionCards?.ITEMS||[]).map(itemCard));
 const speedCards=[1.5,2,3].map(value=>({id:'speed:'+value,kind:'speed',key:value,max:1,name:{es:'Velocidad '+value+'×',en:value+'× Speed',zh:value+'倍速权限'},desc:{es:'Desbloquea esta velocidad de juego',en:'Unlocks this game speed',zh:'解锁此游戏速度，可在操作设置中选择'},icon:{"2":"pixel:431515","3":"pixel:431515","1.5":"pixel:431511"}[String(value)]}));
 packs[0].cards.push(...speedCards);
 const cards=packs.flatMap(p=>p.cards),legacyCards=[legacy,legacyMaxPp,legacyMaxHp,legacyStartShield,legacyInviteChance,legacyClearHeal],BY=Object.assign(Object.create(null),Object.fromEntries([...cards,...legacyCards,...legacyFruits].map(c=>[c.id,c])));
 const packBy=Object.assign(Object.create(null),Object.fromEntries(packs.map(p=>[p.id,p])));
 const available=(s,p,c)=>c.retired?0:Math.max(0,c.max-(p.taken[c.id]||0))*(c.kind==='z'&&G.ZAccess?.allowed(s,c.key)?0:1);
 const clone=x=>JSON.parse(JSON.stringify(x));
 const offerId=o=>o&&(o.id||('legacy-'+o.pack+'-'+o.seq+'-'+o.options?.join('_')));
 function normalize(s){
   if(!s.cardPack||s.cardPack.v!==1){
     let refund=0;const records=Object.values(s.pupg||{});if(!records.length)records.push(s.upgrades||{});
     for(const record of records)for(const u of G.Upgrades.LIST){const n=Math.max(0,Math.min(u.max,Math.floor(+record?.[u.id]||0)));for(let i=0;i<n;i++)refund+=G.Upgrades.cost(u.id,i);}
     s.cardPack={v:1,refund,refundDue:refund,taken:{},disabled:{},theme:'',seq:0,pending:null};
   }
   s.pupg={};s.upgrades={};s.pupgDone=true;const p=s.cardPack;
   p.refundDue=Math.max(0,Number(p.refundDue)||0);const credit=Math.min(p.refundDue,Math.max(0,1e8-(s.coins||0)));s.coins=(s.coins||0)+credit;p.refundDue-=credit;
   const sourceTaken={...p.taken};for(const c of G.ExpeditionCards?.FRUITS||[])for(const kind of ['type','skill','slot'])if(sourceTaken['fruit:'+kind]&&c.id.startsWith('fruit:'+kind+':'))sourceTaken[c.id]=1;
   const taken={};for(const c of [...cards,...legacyCards,...legacyFruits])taken[c.id]=Math.max(0,Math.min(c.max,Math.floor(+sourceTaken?.[c.id]||0)));p.taken=taken;
   const legacyTokens=Math.max(0,Math.floor(+p.tokens?.breakthrough||0));
   p.tokens=Object.fromEntries(packs.map(pack=>[pack.id,Math.max(0,Math.min(1e6,Math.floor(+p.tokens?.[pack.id]||0)))]));
   if(legacyTokens)p.tokens.beginner=Math.min(1e6,(p.tokens.beginner||0)+legacyTokens);
   if(p.skillMigrated!==1){const bonus=taken['stat:cd']*.03,levels=Math.min(6,Math.floor((bonus+1e-9)/.05));taken['skill:agility']=levels;p.skillMigrated=1;}
   p.legacyAgility=0;
   p.disabled=Object.fromEntries(items.filter(i=>p.disabled?.[i.id]===true).map(i=>[i.id,true]));
   if(!themes.some(t=>t.id===p.theme&&taken['theme:'+t.id]))p.theme='';
   p.seq=Math.max(0,Math.min(1e9,Math.floor(+p.seq||0)));
   p.closed=Object.fromEntries(Object.entries(p.closed||{}).filter(([id,v])=>id.length<250&&(v===true||v&&BY[v.card]&&packBy[v.pack])).slice(-10000).map(([id,v])=>[id,v===true?true:{card:v.card,pack:v.pack,token:!!v.token,...(v.bulk?{bulk:true}:{}),...(v.refunded?{refunded:true}:{})}]));
   p.waiting=Array.isArray(p.waiting)?p.waiting.filter(o=>o&&packBy[o.pack]&&Number.isSafeInteger(o.seq)&&Array.isArray(o.options)&&o.options.length>0&&o.options.length<=3&&!p.closed[offerId(o)]).slice(0,1000):[];
   const offer=p.pending;
   if(offer){
    offer.pack ||= 'beginner';offer.id ||= offerId(offer);const pack=packBy[offer.pack];
    if(!pack||!Number.isSafeInteger(offer.seq)||offer.seq<1||offer.seq>p.seq||!Array.isArray(offer.options)||!offer.options.length||offer.options.length>3||offer.options.some(id=>!BY[id]||!(pack.cards.includes(BY[id])||offer.pack==='long-march'&&(legacyFruits.includes(BY[id])||BY[id]===legacyMaxHp||BY[id]===legacyStartShield||BY[id]===legacyInviteChance||BY[id]===legacyClearHeal)||offer.pack==='beginner'&&legacyCards.includes(BY[id]))))p.pending=null;
    else if(p.closed[offerId(offer)])p.pending=null;
    else if(offer.options.some(id=>!available(s,p,BY[id]))){
     // A duplicate acquisition may unlock a paid offer between drawing and claiming.
     const replacement=pack.cards.filter(c=>available(s,p,c)&&!offer.options.includes(c.id));
     offer.options=offer.options.flatMap(id=>!available(s,p,BY[id])?(replacement.length?[replacement.shift().id]:[]):[id]);
     if(!offer.options.length){p.closed[offerId(offer)]=true;if(offer.token)p.tokens[pack.id]++;else p.refundDue+=pack.price;p.pending=null;}
    }
    if(p.pending?.batch){const b=p.pending.batch;if(!Number.isInteger(b.total)||b.total<1||b.total>10||!Number.isInteger(b.left)||b.left<1||b.left>b.total)delete p.pending.batch;}
   }
   return p;
 }
 const levels=s=>{const p=normalize(s);return {...Object.fromEntries(G.Upgrades.LIST.map(u=>[u.id,u.id==='cd'?0:p.taken['stat:'+u.id]||0])),...Object.fromEntries(skills.map(c=>[c.key,p.taken[c.id]||0])),legacyAgility:0};};
 const remaining=(s,id='beginner')=>{const p=normalize(s);return (packBy[id]?.cards||[]).reduce((n,c)=>n+available(s,p,c),0);};
 function draw(s,rng=Math.random,id='beginner',token=false){const p=normalize(s);if(p.pending)return p.pending;const pack=packBy[id];if(!pack)throw Error('Invalid pack');if(!remaining(s,id))throw Error('Pack empty');if(token?!p.tokens[id]:s.coins<pack.price)throw Error(token?'No pack owned':'Not enough coins');
   const bag=[];for(const c of pack.cards)for(let n=0;n<available(s,p,c);n++)bag.push(c.id);const options=[];for(let i=0;i<3&&bag.length;i++){const k=Math.max(0,Math.min(bag.length-1,Math.floor(rng()*bag.length)));options.push(bag.splice(k,1)[0]);}
   if(token)p.tokens[id]--;else s.coins-=pack.price;p.pending={id:globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),seq:++p.seq,pack:id,options,...(token?{token:true}:{})};return p.pending;
 }
 function drawMany(s,rng=Math.random,id='beginner',token=false,count=10){const p=normalize(s);if(p.pending)return p.pending;const total=Math.min(10,Math.max(1,count|0),remaining(s,id)),pack=packBy[id];if(!pack)throw Error('Invalid pack');if(!total)throw Error('Pack empty');if(token?p.tokens[id]<total:s.coins<pack.price*total)throw Error(token?'No pack owned':'Not enough coins');const offer=draw(s,rng,id,token);offer.batch={total,left:total};return offer;}
 function drawBulk(s,rng=Math.random,id='beginner',count=100){const p=normalize(s);if(p.pending)return p.pending;const pack=packBy[id];if(!pack)throw Error('Invalid pack');const bag=[];for(const c of pack.cards)for(let n=0;n<available(s,p,c);n++)bag.push(c.id);const total=Math.min(100,Math.max(1,count|0),bag.length);if(!total)throw Error('Pack empty');const cost=Math.floor(pack.price*total*.9);if(s.coins<cost)throw Error('Not enough coins');const picks=[];let addT=0,addG=0;for(let i=0;i<total;i++){const k=Math.max(0,Math.min(bag.length-1,Math.floor(rng()*bag.length)));const c=BY[bag.splice(k,1)[0]];if(c.kind==='tickets')addT+=100;if(c.kind==='gems')addG+=20;picks.push(c);}if(s.tickets.t1+addT>1e7||s.abilityGems+addG>1e8)throw Error('Wallet limit reached');s.coins-=cost;for(const c of picks){const seq=++p.seq;p.taken[c.id]++;p.closed['bulk-'+id+'-'+seq]={card:c.id,pack:id,token:false,bulk:true};if(c.kind==='z')G.ZAccess.unlock(s,c.key,'cardpack');}if(addT)s.tickets.t1+=addT;if(addG)s.abilityGems+=addG;return {pack:id,count:total,cost,cards:picks.map(c=>c.id)};}
 function choose(s,seq,index,rng=Math.random){const p=normalize(s),offer=p.pending;if(!offer||seq!==offer.seq||!Number.isInteger(index)||index<0||index>=offer.options.length)throw Error('Invalid pack choice');const c=BY[offer.options[index]];if(c.kind==='tickets'&&s.tickets.t1+100>1e7||c.kind==='gems'&&s.abilityGems+20>1e8)throw Error('Wallet limit reached');p.taken[c.id]++;p.closed[offerId(offer)]={card:c.id,pack:offer.pack,token:!!offer.token};p.pending=null;if(c.kind==='tickets')s.tickets.t1+=100;if(c.kind==='gems')s.abilityGems+=20;if(c.kind==='z')G.ZAccess.unlock(s,c.key,'cardpack');
   if(offer.batch?.left>1&&remaining(s,offer.pack)){try{const next=draw(s,rng,offer.pack,!!offer.token);next.batch={total:offer.batch.total,left:offer.batch.left-1};}catch(e){if(!['Not enough coins','No pack owned','Pack empty'].includes(e.message))throw e;}}
   if(!p.pending&&p.waiting.length)p.pending=p.waiting.shift();return c.id;}
 function apply(s,data){switch(data.action){case 'draw':return data.count===100?drawBulk(s,Math.random,data.pack||'beginner',100):data.count===10?drawMany(s,Math.random,data.pack||'beginner',data.token===true):draw(s,Math.random,data.pack||'beginner',data.token===true);case 'choose':if(data.offerId&&data.offerId!==s.cardPack?.pending?.id)throw Error('Invalid pack choice');return choose(s,data.seq,data.index);case 'toggle':return toggle(s,data.id);case 'theme':return equip(s,data.id);default:throw Error('Invalid pack action');}}
 function settlement(current={},base={},next={}){
   const offers=p=>new Map([...(Object.entries(p.closed||{}).filter(([,m])=>m&&m.pack)),...[p.pending,...p.waiting||[]].filter(Boolean).map(o=>[offerId(o),o])]);
   const known=offers(current),prior=offers(base),correction={coins:0,gems:0,tickets:0,tokens:{}},duplicates={},overflow=new Set(),room=Object.fromEntries([...cards,...legacyCards,...legacyFruits].map(c=>[c.id,Math.max(0,c.max-(current.taken?.[c.id]||0))]));
   const refund=m=>{if(m.token)correction.tokens[m.pack]=(correction.tokens[m.pack]||0)+1;else{const price=packBy[m.pack]?.price||0;correction.coins+=m.bulk?Math.floor(price*.9):price;}};
   const unaward=m=>{if(BY[m.card]?.kind==='tickets')correction.tickets-=100;if(BY[m.card]?.kind==='gems')correction.gems-=20;};
   for(const [id,m]of offers(next))if(!prior.has(id)&&known.has(id))refund(m);
   for(const [id,m]of Object.entries(next.closed||{}))if(m?.card&&!base.closed?.[id]){
    if(current.closed?.[id]){duplicates[m.card]=(duplicates[m.card]||0)+1;unaward(m);}
    else if(room[m.card]>0)room[m.card]--;else{overflow.add(id);refund(m);unaward(m);}
   }
   return {correction,duplicates,overflow};
 }
 function reconcile(current={},base={},next={}){
   const out=clone(current),equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b),{correction,duplicates,overflow}=settlement(current,base,next);out.taken||={};out.tokens||={};out.disabled||={};
   for(const c of [...cards,...legacyCards,...legacyFruits])out.taken[c.id]=Math.max(0,Math.min(c.max,(current.taken?.[c.id]||0)+Math.max(0,(next.taken?.[c.id]||0)-(base.taken?.[c.id]||0)-(duplicates[c.id]||0))));
   out.legacyAgility=0;
   for(const pack of packs)out.tokens[pack.id]=Math.max(0,Math.min(1e6,(current.tokens?.[pack.id]||0)+(next.tokens?.[pack.id]||0)-(base.tokens?.[pack.id]||0)+(correction.tokens[pack.id]||0)));
   for(const item of items)if(next.disabled?.[item.id]!==base.disabled?.[item.id])out.disabled[item.id]=!!next.disabled?.[item.id];
   if(next.theme!==base.theme)out.theme=next.theme;
   out.closed={...(next.closed||{}),...(current.closed||{})};for(const id of overflow)out.closed[id]={...out.closed[id],refunded:true};out.seq=Math.max(current.seq||0,next.seq||0);
   const prefer=!equal(base.pending,next.pending)?next.pending:current.pending,offers=new Map();
   for(const o of [prefer,current.pending,...current.waiting||[],next.pending,...next.waiting||[]])if(o&&!out.closed[offerId(o)]&&!offers.has(offerId(o)))offers.set(offerId(o),clone(o));
   const list=[...offers.values()];out.pending=list.shift()||null;out.waiting=list;
   return out;
 }
 function resume(s){const p=normalize(s);while(!p.pending&&p.waiting.length){p.pending=p.waiting.shift();normalize(s);}return normalize(s);}
 function toggle(s,id){const p=normalize(s);if(!items.some(i=>i.id===id)||!p.taken['item:'+id])throw Error('Item locked');p.disabled[id]=!p.disabled[id];}
 function equip(s,id){const p=normalize(s);if(id&&!themes.some(t=>t.id===id&&p.taken['theme:'+id]))throw Error('Theme locked');p.theme=id;}
 const enabled=(s,id)=>{const p=normalize(s);return !!p.taken['item:'+id]&&!p.disabled[id];};
 const speedAllowed=(s,value)=>value===1||speedCards.some(c=>c.key===value&&normalize(s).taken[c.id]>0);
 const allowedSpeeds=s=>[1,...speedCards.filter(c=>normalize(s).taken[c.id]>0).map(c=>c.key)];
 function grantToken(s,id,n=1){const p=normalize(s);if(!packBy[id]||!Number.isSafeInteger(n)||n<1)return false;p.tokens[id]=Math.min(1e6,p.tokens[id]+n);return true;}
 function rollBoss(rift=false,rng=Math.random){return rng()<(rift?.2:.1)?'beginner':null;}
 return {settlement,resume,apply,reconcile,drawMany,drawBulk,speedAllowed,allowedSpeeds,grantToken,rollBoss,legacyFruits,PRICE,packs,packBy,skills,items,cards,BY,themes,local,normalize,levels,remaining,draw,choose,toggle,equip,enabled};
})();
