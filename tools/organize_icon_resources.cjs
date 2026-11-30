/* Build a reviewed, bidirectional resource catalog. Does not edit game sources. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {ROOT,hash,esc,loadGame,pixels}=require('./audit_icons.cjs');
const {resolveSelection,readGroups}=require('./icon_semantics.cjs');
const {crc32,rowsOf,safeFile,REV}=require('./pixel_search_icons.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const rel=p=>path.relative(ROOT,p).replaceAll('\\','/');
function binding(id,game){
  const [kind,...parts]=id.split(':'),key=parts.join(':');let file,collection;
  if(kind==='item'){
    file='js/data/items.js';collection='G.Items.LIST';
    for(const [items,source,name]of [[game.STARTER_ITEMS,'starter-items','G.STARTER_ITEMS'],[game.BREAKTHROUGH_ITEMS,'breakthrough-items','G.BREAKTHROUGH_ITEMS'],[game.ExpeditionCards.ITEMS,'expedition-cards','G.ExpeditionCards.ITEMS']])if(items.some(i=>i.id===key)){file='js/data/'+source+'.js';collection=name;break;}
  }else if(kind==='active'){file='js/data/items.js';collection='G.Items.ACTIVE';}
  else if(kind==='levelup'){file='js/systems/levelup.js';collection='G.LevelUp.STATS';}
  else if(kind==='upgrade'){file='js/data/upgrades.js';collection='G.Upgrades.LIST';}
  else if(kind==='menu'){file='js/ui/menu.js';collection='ICON';}
  else if(kind==='card'){file=/^(fruit|expedition|event):/.test(key)?'js/data/expedition-cards.js':'js/systems/card-packs.js';collection='G.CardPacks.BY';}
  else throw Error('Unknown binding kind: '+kind);
  return {file,collection,key,property:'icon'};
}
function decodePng(b){
  if(b.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Not a PNG');
  const blocks=[];let width,height,ended=false;
  for(let p=8;p<b.length;){
    if(p+12>b.length)throw Error('Truncated PNG');const n=b.readUInt32BE(p);if(p+n+12>b.length)throw Error('Truncated PNG chunk');
    const type=b.toString('ascii',p+4,p+8),data=b.subarray(p+8,p+8+n);
    if(crc32(b.subarray(p+4,p+8+n))!==b.readUInt32BE(p+8+n))throw Error('PNG CRC mismatch');
    if(type==='IHDR'){
      width=data.readUInt32BE(0);height=data.readUInt32BE(4);
      if(width!==16||height!==16||data[8]!==8||data[9]!==6||data[10]||data[11]||data[12])throw Error('Expected non-interlaced 16x16 RGBA8 PNG');
    }
    if(type==='IDAT')blocks.push(data);if(type==='IEND'){ended=true;break;}p+=n+12;
  }
  if(!ended||!width||!blocks.length)throw Error('Incomplete PNG');
  const stride=width*4,raw=zlib.inflateSync(Buffer.concat(blocks));if(raw.length!==height*(stride+1))throw Error('PNG data length mismatch');
  const rgba=Buffer.alloc(width*height*4);
  const paeth=(a,b,c)=>{const p=a+b-c,da=Math.abs(p-a),db=Math.abs(p-b),dc=Math.abs(p-c);return da<=db&&da<=dc?a:db<=dc?b:c;};
  for(let y=0;y<height;y++){
    const filter=raw[y*(stride+1)];if(filter>4)throw Error('Unknown PNG filter');
    for(let x=0;x<stride;x++){
      const i=y*stride+x,a=x>=4?rgba[i-4]:0,b=y?rgba[i-stride]:0,c=y&&x>=4?rgba[i-stride-4]:0;
      const delta=[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter];rgba[i]=(raw[y*(stride+1)+x+1]+delta)&255;
    }
  }
  if(!rgba.some((v,i)=>i%4===3&&v))throw Error('Empty icon');
  for(let i=3;i<rgba.length;i+=4)if(rgba[i]!==0&&rgba[i]!==255)throw Error('Unsupported partial alpha in pixel definition');
  return {width,height,rgba};
}
function buildCatalog({manifest,selection,audit,coinBytes,coinSource='coin-269975-16px.png',readCandidate,game=loadGame().G}){
  const {resolved,semanticGroups}=resolveSelection(manifest,selection),goldRule=readGroups().groups.find(g=>g.id==='gold');
  if(!goldRule)throw Error('Gold semantic rule is missing');
  const coin=decodePng(coinBytes),coinDigest=hash(coin.rgba),targets=new Set(goldRule.members);
  const choices=new Map(),payloads=new Map();
  const add=(entry,candidate,bytes,origin,semanticId)=>{
    const decoded=decodePng(bytes),digest=hash(decoded.rgba);
    if(candidate.sha256&&hash(bytes)!==candidate.sha256)throw Error('Candidate file checksum mismatch: '+entry.id);
    if(candidate.rgbaSha256&&digest!==candidate.rgbaSha256)throw Error('Candidate pixel checksum mismatch: '+entry.id);
    // Canonical files are deduplicated by decoded RGBA, preserving all usage IDs.
    if(!payloads.has(digest)){
      const slug=candidate.subject.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,45)||'sprite';
      const filename=origin==='explicit-local-override'?'coin-269975-16px.png':`${slug}-${candidate.sprite}-16px.png`;
      payloads.set(digest,{id:'pixel:'+candidate.sprite,file:'icons/'+filename,format:'png',width:16,height:16,sha256:hash(bytes),rgbaSha256:digest,
        origin,sourceSprites:[],sources:[],definition:rowsOf(decoded.rgba),bytes});
    }
    const resource=payloads.get(digest);
    if(!resource.sourceSprites.includes(candidate.sprite))resource.sourceSprites.push(candidate.sprite);
    if(!resource.sources.some(s=>s.file===candidate.sourceFile))resource.sources.push({file:candidate.sourceFile,sprite:candidate.sprite,subject:candidate.subject,caption:candidate.caption||candidate.subject});
    choices.set(entry.id,{resourceId:resource.id,semanticId,origin});
  };
  // Register the explicit override first so its requested filename is canonical.
  const goldEntry=resolved.find(r=>targets.has(r.entry.id));if(!goldEntry)throw Error('No gold entries in completed selection');
  const localCoin={sprite:269975,subject:'coin',sourceFile:coinSource,sha256:hash(coinBytes),rgbaSha256:coinDigest};
  add(goldEntry.entry,localCoin,coinBytes,'explicit-local-override','gold');
  for(const {entry,candidate,semanticId}of resolved){
    if(targets.has(entry.id))add(entry,localCoin,coinBytes,'explicit-local-override','gold');
    else add(entry,{...candidate,sourceFile:'new_texture/pixel-search/'+candidate.file},readCandidate(candidate),'user-selected',semanticId);
  }
  const resources=Object.fromEntries([...payloads.values()].map(r=>{const {bytes,...record}=r;return [r.id,{...record,entries:[],aliases:[]}];}));
  const files=new Map([...payloads.values()].map(r=>[r.file,r.bytes])),definitions=Object.fromEntries([...payloads.values()].map(r=>[r.id,r.definition]));
  const entries={};
  for(const item of audit.inventory){
    let chosen=choices.get(item.id);
    if(!chosen){
      const def=game.Icons.UI[item.icon];if(!def)throw Error('Unselected item requires an unsupported native icon: '+item.id);
      const id='native:'+item.icon;
      if(!resources[id]){
        const p=pixels(def),uri=game.Icons.url(item.icon),bytes=Buffer.from(decodeURIComponent(uri.slice(uri.indexOf(',')+1)));
        const file='native/'+item.icon.replaceAll(':','-')+'.svg';
        resources[id]={id,file,format:'svg',width:p.w,height:p.h,sha256:hash(bytes),rgbaSha256:null,origin:'existing-native',
          sourceSprites:[],sources:[{file:'js/ui/icons.js',key:item.icon}],definition:def,entries:[],aliases:[]};
        files.set(file,bytes);definitions[id]=def;
      }
      chosen={resourceId:id,semanticId:item.id,origin:'existing-native'};
    }
    const resource=resources[chosen.resourceId];if(!resource)throw Error('Resource is missing: '+item.id);
    entries[item.id]={name:item.name,en:item.en,category:item.category,...chosen,file:resource.file,previousIcon:item.icon,dataSource:item.source,binding:binding(item.id,game)};
    resource.entries.push(item.id);
  }
  if(Object.keys(entries).length!==audit.inventory.length||resolved.some(r=>!entries[r.entry.id]))throw Error('Entry coverage mismatch');
  const coinId=payloads.get(coinDigest).id;
  const aliases={coin:{resourceId:coinId,file:resources[coinId].file,name:'金币',source:'G.Icons.UI.coin',binding:{file:'js/ui/icons.js',collection:'G.Icons.UI',key:'coin'},meaning:'通用金币货币图标'}};
  resources[coinId].aliases.push('coin');
  const meanings={};for(const [id,e]of Object.entries(entries)){
    if(!meanings[e.semanticId])meanings[e.semanticId]={entries:[],resourceIds:[]};
    const m=meanings[e.semanticId];m.entries.push(id);if(!m.resourceIds.includes(e.resourceId))m.resourceIds.push(e.resourceId);
  }
  const effectiveGroups=semanticGroups.filter(g=>g.id!=='gold').concat({...goldRule,sprite:269975});
  const index={schema:1,status:'selected-not-applied',revision:manifest.revision,sourceSelectionSha256:hash(JSON.stringify(selection)),
    summary:{entries:Object.keys(entries).length,reviewedEntries:resolved.length,nativeEntries:Object.values(entries).filter(e=>e.origin==='existing-native').length,
      resources:Object.keys(resources).length,selectedPngResources:Object.values(resources).filter(r=>r.format==='png').length,nativeSvgResources:Object.values(resources).filter(r=>r.format==='svg').length,
      sharedResources:Object.values(resources).filter(r=>r.entries.length>1||r.aliases.length).length},
    overrides:[{meaning:'gold',resourceId:coinId,sprite:269975,file:resources[coinId].file,entries:[...targets],aliases:['coin'],reason:'Explicit user-selected local coin texture'}],
    semanticGroups:effectiveGroups,keptSeparate:selection.keptSeparate.filter(g=>g!=='gold'),entries,resources,meanings,aliases,
    crossMeaningReuse:Object.values(resources).filter(r=>new Set(r.entries.map(id=>entries[id].semanticId)).size>1).map(r=>({resourceId:r.id,entries:r.entries}))};
  return {index,files,definitions};
}
function markdown(index){
  const s=index.summary;return ['# 图标资源—条目索引','',`共 ${s.entries} 个条目；${s.reviewedEntries} 项采用已确认选择，${s.nativeEntries} 项保留原生图标。整理为 ${s.resources} 份资源（${s.selectedPngResources} PNG + ${s.nativeSvgResources} SVG）。`,
    '', '金币统一使用 [coin-269975-16px.png](icons/coin-269975-16px.png)，覆盖金币增益、开局金币及通用 `coin` 图标别名。游戏尚未接入本资源包。',
    '', '## 资源 → 条目','', '| 资源 ID | 文件 | 关联条目 |','|---|---|---|',
    ...Object.values(index.resources).map(r=>`| ${r.id} | [${r.file}](${r.file}) | ${r.entries.map(id=>`${index.entries[id].name} (${id})`).concat(r.aliases.map(a=>`通用图标 ${a}`)).join('、')} |`),
    '', '## 条目 → 资源','', '| 条目 ID | 名称 | 资源 ID | 文件 |','|---|---|---|',
    ...Object.entries(index.entries).map(([id,e])=>`| ${id} | ${e.name} | ${e.resourceId} | [${e.file}](${e.file}) |`),
    '', '原始确认结果见 source-selection.json；金币单独覆盖记录见 index.json.overrides。完整程序索引见 index.json，像素绘制定义见 definitions.json。',
    '', '使用时优先按条目 ID 查找资源，通用货币 UI 按 aliases.coin 查找。previousIcon 仅用于追溯，不能作为全局替换规则。原候选目录保留用于追溯。',''].join('\n');
}
function preview(index){
  const sections=Object.values(index.resources).map(r=>`<article><img src="${esc(r.file)}" alt="${esc(r.id)}"><div><h2>${esc(r.id)}</h2><a href="${esc(r.file)}">${esc(r.file)}</a><p>${r.width} × ${r.height} · ${r.entries.length} 个条目${r.aliases.length?' · 通用 '+esc(r.aliases.join('、')):''}</p><ul>${r.entries.map(id=>`<li><b>${esc(index.entries[id].name)}</b><small>${esc(id)}</small></li>`).join('')}</ul></div></article>`).join('\n');
  const s=index.summary;return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>已整理图标资源索引</title><style>*{box-sizing:border-box}body{background:#151c2e;color:#dce7ff;font:15px/1.5 system-ui;margin:24px}header{position:sticky;top:0;background:#151c2ef5;padding:16px 0;z-index:1}h1{font-size:25px;margin:0 0 6px}h2{font-size:16px;margin:0}a{color:#a6dfff;overflow-wrap:anywhere}p{margin:8px 0}input{padding:10px;background:#25334d;color:white;border:1px solid #789;border-radius:5px;width:min(500px,100%);font:inherit}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px}article{padding:16px;background:#24314a;border-radius:8px;display:flex;gap:15px;align-items:start;min-width:0}article>img{width:64px;height:64px;image-rendering:pixelated;flex-shrink:0;background:repeating-conic-gradient(#172033 0% 25%,#33405a 0% 50%) 0/16px 16px}article>div{min-width:0}small{display:block;color:#a8bddb;overflow-wrap:anywhere}ul{padding-left:16px}li{margin:6px 0}[hidden]{display:none!important}@media(max-width:500px){body{margin:14px}header{position:static}main{display:block}article{margin-bottom:12px}}</style><header><h1>已整理的图标资源</h1><p>${s.entries} 个条目 ↔ ${s.resources} 份资源；${s.reviewedEntries} 项确认选择，${s.nativeEntries} 项沿用原生图标。游戏画面保持原样。</p><p>金币：coin-269975-16px.png · <a href="index.md">双向索引</a> · <a href="index.json">程序索引</a></p><input id="filter" type="search" placeholder="搜索条目名、ID、资源或文件名" aria-label="搜索资源索引"> <output id="count">${s.resources} 份资源</output></header><main>${sections}</main><script>document.getElementById('filter').oninput=e=>{let n=0;for(const a of document.querySelectorAll('article')){a.hidden=!a.textContent.toLowerCase().includes(e.target.value.toLowerCase());if(!a.hidden)n++;}document.getElementById('count').textContent=n+' 份资源';};</script></html>`;
}
function organize({selectionFile,coinFile,out=path.join(ROOT,'new_texture/selected'),candidateRoot=path.join(ROOT,'new_texture/pixel-search')}){
  const selection=read(selectionFile),manifest=read(path.join(candidateRoot,'manifest.json')),audit=read(path.join(ROOT,'docs/ICON_AUDIT.json'));
  if(manifest.revision!==REV)throw Error('Unexpected catalog revision');
  const coinBytes=fs.readFileSync(coinFile),sourceRel=rel(coinFile),coinSource=sourceRel.startsWith('../')?path.basename(coinFile):sourceRel;
  const result=buildCatalog({manifest,selection,audit,coinBytes,coinSource,readCandidate:c=>fs.readFileSync(safeFile(candidateRoot,c.file))});
  fs.mkdirSync(out,{recursive:true});
  for(const [name,bytes]of result.files){const target=safeFile(out,name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes);}
  write(path.join(out,'source-selection.json'),selection);write(path.join(out,'index.json'),result.index);write(path.join(out,'definitions.json'),{schema:1,resources:result.definitions});
  fs.writeFileSync(path.join(out,'index.md'),markdown(result.index));fs.writeFileSync(path.join(out,'preview.html'),preview(result.index));
  fs.copyFileSync(path.join(candidateRoot,'NOTICE.md'),path.join(out,'NOTICE.md'));return result.index;
}
if(require.main===module){try{
  const args=process.argv.slice(2),options={};while(args.length){const key=args.shift(),keys={'--selection':'selectionFile','--coin':'coinFile','--out':'out'};if(!keys[key]||!args.length)throw Error('Usage: node tools/organize_icon_resources.cjs --selection FILE --coin PNG [--out DIRECTORY]');options[keys[key]]=path.resolve(args.shift());}
  if(!options.selectionFile||!options.coinFile)throw Error('--selection and --coin are required');
  console.log(JSON.stringify(organize(options).summary,null,2));
}catch(e){console.error(e.stack||e.message);process.exitCode=1;}}
module.exports={decodePng,buildCatalog,organize};
