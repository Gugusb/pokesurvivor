/* Reconcile a completed icon selection by explicit visual meaning, never by placeholder. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {ROOT,esc,hash}=require('./audit_icons.cjs');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
function contextName(id){
  for(const [prefix,label]of [['item:','道具'],['levelup:','局内升级'],['upgrade:','永久强化'],['menu:','主菜单'],['card:skill:','成长卡'],['card:training:','修炼权限'],['card:speed:','倍速权限'],['card:fruit:','果实权限'],['card:expedition:','远征增益']])if(id.startsWith(prefix))return label;
  return '卡包奖励';
}
function readGroups(manifest){
  const config=read(path.join(ROOT,'config/icon-semantic-groups.json'));
  if(!manifest)return config;
  const ids=new Set(manifest.entries.map(e=>e.id));
  return {...config,groups:config.groups.filter(g=>g.members.every(id=>ids.has(id)))};
}
function validateGroups(config,manifest){
  if(config.schema!==1||!Array.isArray(config.groups))throw Error('Invalid semantic group configuration');
  const entries=new Map(manifest.entries.map(e=>[e.id,e])),ids=new Set(),members=new Set();
  for(const g of config.groups){
    if(!/^[a-z0-9-]+$/.test(g.id)||ids.has(g.id)||!g.name||!Array.isArray(g.members)||g.members.length<2)throw Error('Invalid semantic group: '+g.id);
    ids.add(g.id);for(const id of g.members){if(!entries.has(id)||members.has(id))throw Error('Missing/overlapping semantic member: '+id);members.add(id);}
  }
  return {entries,members};
}
function resolveSelection(manifest,selection,config=readGroups(manifest)){
  if(![1,2].includes(selection.schema)||selection.revision!==manifest.revision||!selection.selections||typeof selection.selections!=='object'||Array.isArray(selection.selections))throw Error('Incompatible selection');
  const {entries}=validateGroups(config,manifest),groupById=new Map(config.groups.map(g=>[g.id,g])),membership=new Map(),keptMembership=new Map(),approved=[];
  if(selection.schema===2){
    if(!Array.isArray(selection.semanticGroups)||!Array.isArray(selection.keptSeparate))throw Error('Semantic decisions are missing');
    const decisions=new Set();
    for(const chosen of selection.semanticGroups){
      const rule=groupById.get(chosen.id);
      if(!rule||decisions.has(chosen.id)||!Number.isSafeInteger(chosen.sprite)||!Array.isArray(chosen.members)||chosen.members.length!==rule.members.length||!rule.members.every(id=>chosen.members.includes(id)))throw Error('Invalid semantic decision: '+chosen.id);
      decisions.add(chosen.id);
      for(const id of rule.members){if(selection.selections[id]!==chosen.sprite)throw Error('Semantic group has inconsistent choices: '+id);membership.set(id,rule);}
      approved.push({...chosen,members:[...rule.members]});
    }
    for(const id of selection.keptSeparate){if(!groupById.has(id)||decisions.has(id))throw Error('Invalid separate decision: '+id);decisions.add(id);for(const member of groupById.get(id).members)keptMembership.set(member,groupById.get(id));}
    if(decisions.size!==config.groups.length)throw Error('Semantic review is incomplete');
  }
  const resolved=[];
  for(const [id,sprite]of Object.entries(selection.selections)){
    const entry=entries.get(id);if(!entry||!Number.isSafeInteger(sprite))throw Error('Unknown/invalid selected entry: '+id);
    const rule=membership.get(id),allowedRule=rule||keptMembership.get(id),pool=allowedRule?allowedRule.members.flatMap(member=>entries.get(member).candidates):entry.candidates;
    const candidate=pool.find(c=>c.sprite===sprite);if(!candidate)throw Error('Selection is not an allowed candidate: '+id+' #'+sprite);
    resolved.push({entry,candidate,semanticId:rule?.id||id});
  }
  // A reconciliation must not silently fill gaps or lose completed choices.
  if(selection.schema===2&&resolved.length!==manifest.entries.length)throw Error('Selection must include all '+manifest.entries.length+' entries');
  return {resolved,semanticGroups:approved};
}
function prepareReview(manifest,selection,config=readGroups(manifest)){
  const {resolved}=resolveSelection(manifest,selection,config),chosen=new Map(resolved.map(r=>[r.entry.id,r.candidate]));
  if(resolved.length!==manifest.entries.length)throw Error('Semantic review requires the complete prior selection');
  const {entries,members}=validateGroups(config,manifest);
  const groups=config.groups.map(g=>{
    const seen=new Set(),pool=g.members.flatMap(id=>entries.get(id).candidates),prior=g.members.map(id=>chosen.get(id));
    // Previously selected images come first; all remaining alternatives are still available.
    const candidates=[...prior,...pool].filter(c=>{const digest=c.rgbaSha256||c.sha256||String(c.sprite);if(seen.has(digest))return false;seen.add(digest);return true;});
    return {...g,members:g.members.map(id=>({id,name:entries.get(id).name,context:contextName(id),selected:selection.selections[id]})),candidates,
      previousSprites:[...new Set(prior.map(c=>c.sprite))]};
  });
  const preserved=resolved.filter(r=>!members.has(r.entry.id)).map(r=>({id:r.entry.id,name:r.entry.name,sprite:r.candidate.sprite,file:r.candidate.file}));
  const byPixels=new Map();for(const r of resolved){const digest=r.candidate.rgbaSha256;if(!byPixels.has(digest))byPixels.set(digest,[]);byPixels.get(digest).push({id:r.entry.id,name:r.entry.name,sprite:r.candidate.sprite});}
  const configIdentity=hash(JSON.stringify(config));
  return {schema:1,revision:manifest.revision,configIdentity,sourceSelectionSha256:hash(JSON.stringify(selection)),
    baseSelection:selection.selections,groups,preserved,
    summary:{entries:resolved.length,groups:groups.length,affected:members.size,preserved:preserved.length},
    originalImageReuse:[...byPixels.values()].filter(es=>es.length>1)};
}
function buildMerged(review,decisions){
  const result={schema:2,revision:review.revision,selections:{...review.baseSelection},semanticGroups:[],keptSeparate:[]};
  for(const g of review.groups){
    const decision=decisions[g.id];if(decision==='keep'){result.keptSeparate.push(g.id);continue;}
    if(!Number.isSafeInteger(decision)||!g.candidates.some(c=>c.sprite===decision))throw Error('Choose a candidate for '+g.id);
    const members=g.members.map(m=>m.id);for(const id of members)result.selections[id]=decision;
    result.semanticGroups.push({id:g.id,sprite:decision,members});
  }
  return result;
}
function renderReview(review){
  const cards=(g,candidates)=>candidates.map(c=>{
    const previous=g.members.filter(m=>m.selected===c.sprite).map(m=>m.context+' · '+m.name);
    return `<label class="candidate"><input type="radio" name="${esc(g.id)}" value="${c.sprite}"><img src="${esc(c.file)}" alt="${esc(c.subject)}"><b>#${c.sprite} ${esc(c.subject)}</b>${previous.length?`<span class="prior">之前选择：${esc(previous.join('、'))}</span>`:''}<span>${esc(c.caption)}</span></label>`;
  }).join('');
  const sections=review.groups.map((g,i)=>{
    const selected=new Set(g.previousSprites),primary=g.candidates.filter(c=>selected.has(c.sprite)),more=g.candidates.filter(c=>!selected.has(c.sprite));
    return `<section data-group="${esc(g.id)}"><div class="group-heading"><h2>${i+1}. ${esc(g.name)}</h2><span class="state" data-state>待选择</span></div><p>${esc(g.reason)}</p><div class="members">${g.members.map(m=>`<span>${esc(m.name)} <small>${esc(m.context)}</small></span>`).join('')}</div><h3>你之前选过的图</h3><div class="choices">${cards(g,primary)}</div><details><summary>展开其他 ${more.length} 张候选</summary><div class="choices">${cards(g,more)}</div></details><label class="keep"><input type="radio" name="${esc(g.id)}" value="keep">这一组保留各条目原来的选择</label></section>`;
  }).join('\n');
  const json=JSON.stringify(review).replaceAll('<','\\u003c');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>相同含义图标 · 合并重选</title><style>
  *{box-sizing:border-box}body{margin:0;background:#151c2e;color:#dce7ff;font:15px/1.55 system-ui}main{max-width:1300px;padding:24px;margin:auto}header{position:sticky;top:0;background:#151c2ef5;padding:16px 22px;border-bottom:1px solid #476084;z-index:2}header>div{max-width:1252px;margin:auto}h1{font-size:25px;margin:0 0 6px}h2{font-size:20px;margin:0}h3{font-size:15px;color:#b5cae9}p{margin:8px 0}button,input[type=search]{font:inherit;border-radius:6px;padding:10px}button{background:#a9ddec;border:0;color:#142036;cursor:pointer}button:disabled{opacity:.45;cursor:default}input[type=search]{background:#25334d;color:white;border:1px solid #789;min-width:0;width:min(430px,100%)}.toolbar{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:12px}section{border-bottom:1px solid #35435e;padding:24px 0;scroll-margin-top:220px}.group-heading{display:flex;justify-content:space-between;gap:12px;align-items:center}.state,.prior{color:#95e5d6}.state{white-space:nowrap}.members{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}.members>span{padding:6px 9px;background:#25334d;border-radius:5px}small{color:#9ab0cf;font-size:12px;overflow-wrap:anywhere}.choices{display:flex;gap:12px;flex-wrap:wrap}.candidate{background:#24314a;padding:12px;display:grid;align-content:start;gap:7px;width:218px;max-width:100%;border:2px solid transparent;border-radius:8px;cursor:pointer}.candidate:has(input:checked){border-color:#8ae6e0}.candidate img{width:80px;height:80px;image-rendering:pixelated;background:repeating-conic-gradient(#172033 0% 25%,#33405a 0% 50%) 0/16px 16px}.candidate>span{font-size:13px;overflow-wrap:anywhere}.candidate>b{font-size:14px;overflow-wrap:anywhere}input[type=radio]{accent-color:#8ae6e0;width:17px;height:17px}.keep{display:block;margin-top:16px;padding:10px;background:#1f2a40;border-radius:6px}.keep input{vertical-align:middle;margin-right:7px}details{margin-top:16px}summary{cursor:pointer;padding:8px 0;color:#a6dfff}.preserved-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:8px}.preserved-list>div{background:#25334d;padding:10px;display:flex;align-items:center;gap:10px}.preserved-list img{width:48px;height:48px;image-rendering:pixelated}.muted{color:#a9bdda}[hidden]{display:none!important}@media(max-width:600px){header{position:static;padding:16px}main{padding:16px}h1{font-size:23px}.candidate{width:calc(50% - 6px);padding:9px}.candidate img{width:64px;height:64px}.members>span{max-width:100%;overflow-wrap:anywhere}.group-heading{align-items:start}.toolbar>button{flex:1}.toolbar input{width:100%}}
  </style><header><div><h1>相同含义的图标，统一选一次</h1><p>已保留 ${review.summary.preserved} 项选择；下面 ${review.summary.groups} 组涉及 ${review.summary.affected} 个位置。每组选一张，导出时自动同步到该组所有位置。</p><p class="muted">先展示你之前选过的图，其他候选可展开。若一组需要保持不同造型，可明确保留原选择。游戏画面仍保持原样。</p><div class="toolbar"><input id="filter" type="search" placeholder="查找含义或使用位置" aria-label="筛选合并组"><output id="progress" aria-live="polite"></output><button id="next">定位下一组</button><button id="export" disabled>导出完整选择</button></div></div></header><main>${sections}<details id="preserved"><summary>查看已保留的 ${review.summary.preserved} 项</summary><div class="preserved-list">${review.preserved.map(e=>`<div><img src="${esc(e.file)}" alt=""><span>${esc(e.name)}<br><small>${esc(e.id)} · #${e.sprite}</small></span></div>`).join('')}</div></details></main><script>
  const review=${json};
  const storageKey='icon-semantic-review:'+review.sourceSelectionSha256+':'+review.configIdentity;
  let decisions={};try{decisions=JSON.parse(localStorage.getItem(storageKey)||'{}');}catch{}
  for(const g of review.groups){const value=decisions[g.id];if(value!=='keep'&&!g.candidates.some(c=>c.sprite===value)){delete decisions[g.id];continue;}const input=[...document.querySelectorAll('input[type=radio]')].find(e=>e.name===g.id&&e.value===String(value));if(input)input.checked=true;}
  function update(){let completed=0;for(const g of review.groups){const d=decisions[g.id],done=d==='keep'||g.candidates.some(c=>c.sprite===d);if(done)completed++;const section=document.querySelector('[data-group="'+g.id+'"]');section.querySelector('[data-state]').textContent=done?(d==='keep'?'保留原选择':'已选 #'+d):'待选择';}document.getElementById('progress').textContent=completed+' / '+review.groups.length+' 组';document.getElementById('export').disabled=completed!==review.groups.length;try{localStorage.setItem(storageKey,JSON.stringify(decisions));}catch{}}
  document.addEventListener('change',e=>{if(e.target.matches('input[type=radio]')){decisions[e.target.name]=e.target.value==='keep'?'keep':Number(e.target.value);update();}});
  document.getElementById('filter').oninput=e=>{for(const s of document.querySelectorAll('section'))s.hidden=!s.textContent.toLowerCase().includes(e.target.value.toLowerCase());};
  document.getElementById('next').onclick=()=>{const g=review.groups.find(g=>decisions[g.id]===undefined);if(g){document.getElementById('filter').value='';for(const s of document.querySelectorAll('section'))s.hidden=false;document.querySelector('[data-group="'+g.id+'"]').scrollIntoView({behavior:'smooth'});}};
  document.getElementById('export').onclick=()=>{if(document.getElementById('export').disabled)return;const result=(${buildMerged.toString()})(review,decisions);const u=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='icon-selection-merged.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};update();
  </script></html>`;
}
function writeReview(out,manifest,selection){
  const review=prepareReview(manifest,selection);fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'semantic-review.json'),JSON.stringify(review,null,2)+'\n');
  fs.writeFileSync(path.join(out,'reselect.html'),renderReview(review));
  return review;
}
module.exports={readGroups,validateGroups,resolveSelection,prepareReview,buildMerged,renderReview,writeReview};
