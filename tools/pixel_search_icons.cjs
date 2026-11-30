/* Fetch the SAME search index/pixel pages as Pixel Search. Node >=24; no npm deps.
 * Outputs are review materials only. This script never edits game sources/assets.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {pathToFileURL}=require('node:url');
const {ROOT,esc,hash,loadGame}=require('./audit_icons.cjs');
const {resolveSelection,writeReview}=require('./icon_semantics.cjs');
const REV='9687c39d60881ba80208e671ba12ac216019b1d0';
const SPACE='https://huggingface.co/spaces/cfahlgren1/pixel-search';
const BASE=SPACE+'/resolve/'+REV+'/';
const ENGINE_SHA='8ef6247b353f69d2f633491ffc1ca79b640e7e2a5b30e5d95a22287e5a652126';
const DEFAULT_OUT=path.join(ROOT,'new_texture','pixel-search');
const DEFAULT_CACHE=path.join(ROOT,'tools','cache','pixel-search-data',REV);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function writeJson(file,obj){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(obj,null,2)+'\n');}
function readJson(file){return JSON.parse(fs.readFileSync(file,'utf8'));}
function filename(id){return id.replace(/[^a-zA-Z0-9_-]/g,'_');}
function safeFile(base,relative){
  if(typeof relative!=='string'||path.isAbsolute(relative)||relative.split(/[\\/]/).includes('..'))throw Error('Unsafe relative path: '+relative);
  const full=path.resolve(base,relative);if(!full.startsWith(path.resolve(base)+path.sep))throw Error('Path escapes output: '+relative);return full;
}
function parseArgs(args){
  const o={command:args.shift()||'help',out:DEFAULT_OUT,cache:DEFAULT_CACHE,top:4,limit:Infinity,offline:false};
  while(args.length){const k=args.shift();if(k==='--offline'){o.offline=true;continue;}
    const keys={'--out':'out','--cache':'cache','--top':'top','--limit':'limit','--only':'only','--query':'query','--selection':'selection'};
    if(!keys[k]||!args.length||args[0].startsWith('--'))throw Error('Unknown/missing option: '+k);
    o[keys[k]]=args.shift();
  }
  for(const key of ['top','limit']){o[key]=Number(o[key]);if(!(o[key]>0)||(!Number.isSafeInteger(o[key])&&o[key]!==Infinity))throw Error('Invalid '+key);}
  if(o.top>16)throw Error('--top must be 1..16');
  for(const key of ['out','cache'])o[key]=path.resolve(o[key]);
  return o;
}
async function download(relative,o,expectedHash){
  const target=safeFile(o.cache,relative),metadata=target+'.sha256';
  if(fs.existsSync(target)){
    const bytes=fs.readFileSync(target),digest=hash(bytes);
    if(expectedHash?digest===expectedHash:fs.existsSync(metadata)&&fs.readFileSync(metadata,'utf8').trim()===digest)return bytes;
    if(o.offline)throw Error('Cache checksum mismatch: '+relative);
  }
  if(o.offline)throw Error('Offline cache missing: '+relative);
  let failure;
  for(let retry=0;retry<3;retry++){
    try{
      const res=await fetch(BASE+relative,{signal:AbortSignal.timeout(30000)});
      if(!res.ok)throw Error('HTTP '+res.status);
      const bytes=Buffer.from(await res.arrayBuffer());
      if(bytes.length>64*1024*1024)throw Error('File exceeds 64 MiB');
      const digest=hash(bytes);if(expectedHash&&digest!==expectedHash)throw Error('Pinned source checksum mismatch');
      fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes);fs.writeFileSync(metadata,digest+'\n');return bytes;
    }catch(e){failure=e;if(retry<2)await sleep(750*(retry+1));}
  }
  throw Error(relative+': '+failure.message);
}
async function openIndex(o){
  if(Number(process.versions.node.split('.')[0])<24)throw Error('Requires Node.js 24+ for native TypeScript stripping');
  console.log('Loading pinned Pixel Search index (cached after first run)...');
  await download('src/lib/search/engine.ts',o,ENGINE_SHA);
  const {SearchEngine}=await import(pathToFileURL(safeFile(o.cache,'src/lib/search/engine.ts')).href);
  const names=['manifest.json','subjects.txt.z','terms-a.txt.z','freq-a.bin.z','vec-s.bin','vec-a.bin','catalog-subjects.bin.z','catalog-captions.bin.z','terms-b.txt.z','vec-b.bin','palette.bin.z'];
  const entries=await Promise.all(names.map(async name=>{
    const bytes=await download('static/data/'+name,o);
    return [name,name.endsWith('.z')?zlib.gunzipSync(bytes):bytes];
  }));
  const data=Object.fromEntries(entries),manifest=JSON.parse(data['manifest.json']);
  if(manifest.dims!==96||manifest.page_sprites!==256||manifest.catalog_sprites!==1409404)throw Error('Unsupported data format');
  const lines=name=>data[name].toString('utf8').split('\n');
  const i8=name=>new Int8Array(Uint8Array.from(data[name]).buffer);
  const u32=name=>{const b=data[name];return Uint32Array.from({length:b.length/4},(_,i)=>b.readUInt32LE(i*4));};
  const engine=new SearchEngine({dims:manifest.dims,subjects:lines('subjects.txt.z'),termsA:lines('terms-a.txt.z'),freqA:Uint8Array.from(data['freq-a.bin.z']),vecA:i8('vec-a.bin'),vecS:i8('vec-s.bin')});
  engine.setCatalog(u32('catalog-subjects.bin.z'));engine.setCaptions(Uint8Array.from(data['catalog-captions.bin.z']));
  engine.setGeneralVocabulary(lines('terms-b.txt.z'),i8('vec-b.bin'));
  const palette=data['palette.bin.z'],pageCache=new Map();
  async function rgba(sprite){
    if(!Number.isSafeInteger(sprite)||sprite<0||sprite>=manifest.catalog_sprites)throw Error('Invalid sprite ID');
    const page=Math.floor(sprite/manifest.page_sprites),count=Math.min(manifest.page_sprites,manifest.catalog_sprites-page*manifest.page_sprites),local=sprite%manifest.page_sprites;
    if(!pageCache.has(page)){
      const bytes=zlib.gunzipSync(await download('static/data/pages/'+page+'.bin.z',o)),starts=[count];
      for(let i=0;i<count;i++)starts.push(starts[i]+bytes[i]*2);
      if(bytes.length!==starts[count]+count*256)throw Error('Invalid sprite page length');
      pageCache.set(page,{bytes,starts});if(pageCache.size>64)pageCache.delete(pageCache.keys().next().value);
    }
    const {bytes,starts}=pageCache.get(page),out=Buffer.alloc(1024);
    for(let i=0;i<256;i++){
      const color=bytes[starts[count]+local*256+i],token=bytes.readUInt16LE(starts[local]+color*2);
      if(!token)continue;if(token*3+2>=palette.length)throw Error('Invalid palette token');
      out[i*4]=palette[token*3];out[i*4+1]=palette[token*3+1];out[i*4+2]=palette[token*3+2];out[i*4+3]=255;
    }
    if(!out.some((v,i)=>i%4===3&&v))throw Error('Empty sprite');return out;
  }
  return {engine,rgba,manifest};
}
function crc32(b){let c=0xffffffff;for(const n of b){c^=n;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(name,data){const tag=Buffer.from(name),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([tag,data])));return Buffer.concat([size,tag,data,crc]);}
function png(rgba){
  if(rgba.length!==1024)throw Error('Expected 16x16 RGBA');
  const header=Buffer.alloc(13);header.writeUInt32BE(16,0);header.writeUInt32BE(16,4);header[8]=8;header[9]=6;
  const rows=Buffer.alloc(16*65);for(let y=0;y<16;y++)rgba.copy(rows,y*65+1,y*64,(y+1)*64);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
function rowsOf(rgba){
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,-/:;<=>?@[]^_`{|}~';
  const colors=new Map(),pal={},rows=[];
  for(let y=0;y<16;y++){let row='';for(let x=0;x<16;x++){
    const i=(y*16+x)*4;if(!rgba[i+3]){row+='.';continue;}
    const color='#'+rgba.subarray(i,i+3).toString('hex');
    if(!colors.has(color)){const c=alphabet[colors.size];if(!c)throw Error('Too many colors for row export');colors.set(color,c);pal[c]=color;}
    row+=colors.get(color);
  }rows.push(row);}return {pal,rows};
}
function plan(o){
  const report=readJson(path.join(ROOT,'docs','ICON_AUDIT.json'));
  const groups=new Set(report.reused.map(g=>g.icon));
  const targets=report.inventory.filter(e=>e.dedicated===false||!e.supported||(e.category!=='item'&&e.category!=='active-item'&&groups.has(e.icon)));
  const config=readJson(path.join(ROOT,'config','icon-search-queries.json'));
  const requests=targets.map(e=>({id:e.id,name:e.name,en:e.en,currentIcon:e.icon,reason:!e.supported?'undefined-icon':e.dedicated===false?'no-dedicated-item-icon':'shared-choice-icon',query:config[e.id]||defaultQuery(e)}));
  const file=path.join(o.out,'requests.json');
  if(fs.existsSync(file)){
    const previous=readJson(file),old=new Map(previous.requests.map(e=>[e.id,e]));
    // Preserve query edits made in the generated request file.
    for(const r of requests)if(old.has(r.id))r.query=old.get(r.id).query;
  }
  writeJson(file,{schema:1,source:SPACE,revision:REV,requests});
  console.log(`Planned ${requests.length} semantic targets -> ${file}`);return requests;
}
function defaultQuery(e){
  let q=e.en;
  if(e.id.startsWith('card:fruit:slot:'))return 'number '+e.id.split(':').at(-1)+' badge icon';
  if(e.id.startsWith('card:fruit:type:'))return e.id.split(':').at(-1)+' fruit';
  if(e.id.startsWith('card:fruit:skill:'))return e.id.split(':').at(-1)+' fruit';
  if(e.id.startsWith('card:speed:'))return 'fast forward icon';
  if(e.id.startsWith('card:expedition:reserve:'))return 'storage box';
  return q.replace(/\bLegacy\b/gi,'').replace(/\b(?:Unlock|Upgrade|Pack)\b/gi,'').trim();
}
function validateManifest(m){
  if(m.schema!==1||m.revision!==REV||!Array.isArray(m.entries))throw Error('Incompatible manifest');
  const ids=new Set();for(const e of m.entries){if(typeof e.id!=='string'||ids.has(e.id)||!Array.isArray(e.candidates))throw Error('Invalid/duplicate manifest entry');ids.add(e.id);}
}
function gallery(o,m){
  validateManifest(m);
  const {G}=loadGame(),sections=m.entries.map(e=>{
    const old=G.Icons.UI[e.currentIcon]?G.Icons.url(e.currentIcon):null;
    return `<section data-id="${esc(e.id)}"><h2>${esc(e.name)} <small>${esc(e.id)}</small></h2><p>原图 ${old?`<img class="old" src="${esc(old)}">`:''}<code>${esc(e.currentIcon)}</code> → ${esc(e.query)} · ${esc(e.reason||'search')}</p><div class="choices">${e.candidates.map((c,i)=>{
      safeFile(o.out,c.file);
      return `<label><input type="radio" name="${esc(e.id)}" value="${c.sprite}" ${c.sprite===e.proposed?'checked':''}><img src="${esc(c.file)}" alt="${esc(c.subject)}"><b>#${c.sprite} ${esc(c.subject)}</b><span>${esc(c.caption)}</span><a target="_blank" rel="noreferrer" href="${esc(SPACE+'?q='+encodeURIComponent(c.subject))}">网站搜索</a></label>`;
    }).join('')}</div>${e.error?`<p class="error">${esc(e.error)}</p>`:''}</section>`;
  }).join('\n');
  const duplicates=m.entries.filter(e=>e.proposed===null).length;
  const data=JSON.stringify(m).replaceAll('<','\\u003c');
  const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>图标补齐候选预览</title><style>
  body{margin:24px;background:#151c2e;color:#dce7ff;font:15px system-ui}header{position:sticky;top:0;background:#151c2ef5;padding:16px;border:1px solid #3d527a;z-index:1}input[type=search]{padding:10px;width:40%;background:#25334d;color:white;border:1px solid #789}button{padding:10px;margin:6px;background:#a9ddec;color:#142036;border:0;border-radius:5px}section{border-bottom:1px solid #35435e;padding:20px 0}h2{font-size:18px}small,span{color:#99b0d1}small{font-size:12px}.choices{display:flex;gap:12px;flex-wrap:wrap}label{background:#24314a;padding:12px;display:grid;gap:8px;width:200px;border:2px solid transparent;border-radius:8px;cursor:pointer}label:has(input:checked){border-color:#8ae6e0}label img{width:80px;height:80px;image-rendering:pixelated;background:repeating-conic-gradient(#172033 0% 25%,#33405a 0% 50%) 0/16px 16px}label span{font-size:12px}a{color:#96daff}.old{width:36px;height:36px;vertical-align:middle;image-rendering:pixelated}.error{color:#ffb3ab}[hidden]{display:none}</style>
  <header><h1>图标补齐 · 候选贴图</h1><p>${m.entries.length} 项 · ${duplicates} 项暂未取得独立候选。所有默认勾选只是建议，尚未接入游戏。</p><p>来自 Pixel Search 的同一搜索引擎与 16×16 数据。生成素材，保留游戏画面；文字标签与图像可能不符，请按外观确认。</p><input id="filter" type="search" placeholder="按中文、ID、关键词筛选"><button id="export">导出选择 JSON</button><output id="count"></output></header>${sections}
  <script>const manifest=${data};document.getElementById('filter').oninput=e=>{let n=0;for(const s of document.querySelectorAll('section')){s.hidden=!s.textContent.toLowerCase().includes(e.target.value.toLowerCase());if(!s.hidden)n++;}document.getElementById('count').textContent=n+' 项';};document.getElementById('export').onclick=()=>{const selected={schema:1,revision:manifest.revision,selections:{}};for(const s of document.querySelectorAll('section')){const r=s.querySelector('input:checked');if(r)selected.selections[s.dataset.id]=Number(r.value);}const u=URL.createObjectURL(new Blob([JSON.stringify(selected,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='icon-selection.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};</script></html>`;
  fs.writeFileSync(path.join(o.out,'preview.html'),html);
}
async function fetchTargets(o,searchOnly=false){
  let requests;
  if(searchOnly){if(!o.query)throw Error('search requires --query');requests=[{id:'search:'+o.query,name:o.query,query:o.query,currentIcon:'',reason:'manual-search'}];}
  else requests=fs.existsSync(path.join(o.out,'requests.json'))?readJson(path.join(o.out,'requests.json')).requests:plan(o);
  requests=requests.filter(e=>!o.only||e.id===o.only).slice(0,o.limit);if(!requests.length)throw Error('No matching targets');
  const target=path.join(o.out,'manifest.json'),m=fs.existsSync(target)?readJson(target):{schema:1,source:SPACE,dataset:'Angais/pixel-art-atlas-1.4m',license:'CC0-1.0 (see NOTICE.md)',revision:REV,entries:[]};
  validateManifest(m);const {engine,rgba}=await openIndex(o);
  const wanted=new Set(requests.map(r=>r.id));
  const used=new Set(m.entries.filter(e=>!wanted.has(e.id)).flatMap(e=>e.candidates.filter(c=>c.sprite===e.proposed).map(c=>c.rgbaSha256)));
  let failures=0;
  for(let n=0;n<requests.length;n++){
    const r=requests[n],entry={...r,proposed:null,status:'proposed-unreviewed',candidates:[]};
    try{
      const result=engine.search(r.query,Math.max(128,o.top),false),seen=new Set();
      for(const sprite of result.sprites){
        const pixels=await rgba(sprite),digest=hash(pixels);if(seen.has(digest))continue;seen.add(digest);
        // Ensure the first/default candidate is visually different from all other proposed icons.
        if(entry.candidates.length===0&&used.has(digest))continue;
        const file='candidates/'+filename(r.id)+'/'+sprite+'.png',bytes=png(pixels),destination=safeFile(o.out,file);
        fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,bytes);
        entry.candidates.push({sprite,subject:engine.subjectOf(sprite),caption:engine.caption(sprite),file,sha256:hash(bytes),rgbaSha256:digest,
          pixelPage:BASE+'static/data/pages/'+Math.floor(sprite/256)+'.bin.z',searchUrl:SPACE+'?q='+encodeURIComponent(r.query)});
        if(entry.candidates.length>=o.top)break;
      }
      if(!entry.candidates.length)throw Error('No distinct, nonempty candidate among top 128 results; refine query');
      entry.proposed=entry.candidates[0].sprite;used.add(entry.candidates[0].rgbaSha256);
    }catch(e){entry.error=e.message;entry.status='failed';failures++;}
    const i=m.entries.findIndex(e=>e.id===r.id);if(i<0)m.entries.push(entry);else m.entries[i]=entry;
    writeJson(target,m);console.log(`[${n+1}/${requests.length}] ${r.id}: ${entry.error||entry.candidates.length+' candidates; #'+entry.proposed}`);
  }
  await download('LICENSES/NOTICE.md',o);
  fs.copyFileSync(safeFile(o.cache,'LICENSES/NOTICE.md'),path.join(o.out,'NOTICE.md'));
  gallery(o,m);writeJson(path.join(o.out,'proposed-selection.json'),{schema:1,revision:REV,status:'proposed-unreviewed',selections:Object.fromEntries(m.entries.filter(e=>e.proposed!==null).map(e=>[e.id,e.proposed]))});
  console.log(`Preview: ${path.join(o.out,'preview.html')} (${failures} failures)`);if(failures)process.exitCode=1;
}
async function exportSelected(o){
  if(!o.selection)throw Error('export requires --selection PATH (preview can export this file)');
  const m=readJson(path.join(o.out,'manifest.json'));validateManifest(m);
  const selected=readJson(path.resolve(o.selection)),{resolved,semanticGroups}=resolveSelection(m,selected);
  const {rgba}=await openIndex(o),pack={schema:selected.schema,revision:REV,status:selected.status||'reviewed-selection',semanticGroups,entries:[]},used=new Map();
  for(const {entry,candidate:c,semanticId}of resolved){
    const id=entry.id,sprite=c.sprite;
    const source=safeFile(o.out,c.file);if(hash(fs.readFileSync(source))!==c.sha256)throw Error('Candidate file checksum mismatch: '+id);
    const pixels=await rgba(sprite),digest=hash(pixels);if(digest!==c.rgbaSha256)throw Error('Decoded pixel checksum mismatch');
    if(!used.has(digest))used.set(digest,[]);used.get(digest).push({id,semanticId});
    pack.entries.push({id,name:entry.name,currentIcon:entry.currentIcon,semanticId,sprite,file:c.file,sha256:c.sha256,rgbaSha256:digest,subject:c.subject,caption:c.caption,definition:rowsOf(pixels)});
  }
  pack.imageReuse=[...used.values()].filter(entries=>entries.length>1).map(entries=>({entries,acrossMeanings:new Set(entries.map(e=>e.semanticId)).size>1}));
  const ambiguous=pack.imageReuse.filter(g=>g.acrossMeanings).length;
  if(ambiguous)console.warn(`Review note: ${ambiguous} images are shared by different meanings; preserved as selected.`);
  // Export definitions for later integration, never execute them or modify G.Icons.
  writeJson(path.join(o.out,'icon-pack.json'),pack);console.log(`Exported ${pack.entries.length} icons to icon-pack.json; game unchanged.`);
}
async function main(){
  const o=parseArgs(process.argv.slice(2));
  if(o.command==='plan')plan(o);
  else if(o.command==='fetch')await fetchTargets(o);
  else if(o.command==='search')await fetchTargets(o,true);
  else if(o.command==='export')await exportSelected(o);
  else if(o.command==='reselect'){
    if(!o.selection)throw Error('reselect requires --selection PATH');
    const m=readJson(path.join(o.out,'manifest.json'));validateManifest(m);
    const review=writeReview(o.out,m,readJson(path.resolve(o.selection)));
    console.log(JSON.stringify(review.summary));console.log('Review: '+path.join(o.out,'reselect.html'));
  }
  else if(o.command==='preview')gallery(o,readJson(path.join(o.out,'manifest.json')));
  else if(o.command==='help')console.log('node tools/pixel_search_icons.cjs plan|fetch|search|preview|reselect|export\nOptions: --out DIR --cache DIR --top 1..16 --limit N --only ID --query TEXT --selection JSON --offline\nSee docs/ICON_TEXTURES.md. Game sources are never edited.');
  else throw Error('Unknown command: '+o.command);
}
if(require.main===module)main().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
module.exports={REV,parseArgs,safeFile,png,crc32,rowsOf,validateManifest,defaultQuery};
