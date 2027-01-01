/* Read-only game icon inventory. No browser, account or save is opened. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'..');
const hash=b=>createHash('sha256').update(b).digest('hex');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function files(dir){return fs.existsSync(dir)?fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):[path.join(dir,e.name)]):[];}
const relative=(root,file)=>path.relative(root,file).replaceAll('\\','/');
function loadGame(root=ROOT){
  const dictionaries={en:{},zh:{}};
  const G={I18n:{lang:'zh',add:d=>Object.assign(dictionaries.en,d),addChinese:d=>Object.assign(dictionaries.zh,d)}};
  const ctx=vm.createContext({G,window:{G},console,Math,Map,Set});
  // Only definitions are evaluated; callbacks referring to combat are never called.
  for(const file of ['js/core/util.js','js/data/lang-en.js','js/data/lang-zh.js','js/data/moves.js',
    'js/data/upgrades.js','js/data/items.js','js/data/starter-items.js','js/data/breakthrough-items.js',
    'js/data/expedition-cards.js','js/systems/card-packs.js','js/systems/levelup.js','js/ui/icons.js'])
    vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file,timeout:10000});
  return {G,dictionaries};
}
function pixels(def){
  const pad=def.outline?1:0,w=Math.max(...def.rows.map(r=>r.length))+pad*2,h=def.rows.length+pad*2;
  const pal={k:'#1b1528',...def.pal},data=Array.from({length:w*h},()=>null);
  if(pad)def.rows.forEach((row,y)=>[...row].forEach((c,x)=>{if(c!=='.'&&c!==' ')for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]])data[(y+pad+dy)*w+x+pad+dx]=pal.k;}));
  def.rows.forEach((row,y)=>[...row].forEach((c,x)=>{if(c!=='.'&&c!==' '&&pal[c])data[(y+pad)*w+x+pad]=pal[c].toLowerCase();}));
  return {w,h,data};
}
function groups(entries,key){
  const map=new Map();for(const e of entries){const k=key(e);if(k!==null){if(!map.has(k))map.set(k,[]);map.get(k).push(e);}}
  return [...map].filter(([,v])=>v.length>1).map(([key,members])=>({key,members}));
}
function audit(root=ROOT){
  const {G,dictionaries}=loadGame(root),inventory=[];
  const add=(id,category,def,source,icon)=>{
    const name=def.name||def.title||id;
    const en=typeof name==='object'?name.en:(def.en||dictionaries.en[name]||name);
    const zh=typeof name==='object'?name.zh:(def.zh||dictionaries.zh[name]||name);
    icon??=def.icon||def.id;
    const supported=!!G.Icons.UI[icon]||(icon.startsWith('type:')&&!!G.Icons.TYPE_GLYPH[icon.slice(5)])||(icon.startsWith('move:')&&!!G.Moves.BY_ID[icon.slice(5)]);
    const dedicated=category==='item'||category==='active-item'?icon===def.id&&supported:null;
    inventory.push({id,category,name:String(zh||en),en:String(en),icon,supported,dedicated,source});
  };
  for(const item of G.Items.LIST)add('item:'+item.id,'item',item,'G.Items.LIST',G.Items.icon(item.id));
  for(const item of Object.values(G.Items.ACTIVE))add('active:'+item.id,'active-item',item,'G.Items.ACTIVE');
  for(const s of G.LevelUp.STATS)add('levelup:'+s.id,'levelup',s,'G.LevelUp.STATS');
  for(const s of G.Upgrades.LIST)add('upgrade:'+s.id,'upgrade',s,'G.Upgrades.LIST');
  const menuSource=fs.readFileSync(path.join(root,'js/ui/menu.js'),'utf8');
  const menuMap=menuSource.match(/const ICON\s*=\s*(\{[^;]+\});/);
  if(!menuMap)throw Error('Menu icon map was not found; update inventory extractor');
  const menuIcons=vm.runInNewContext('('+menuMap[1]+')',{}, {timeout:1000});
  const html=fs.readFileSync(path.join(root,'dev.html'),'utf8');
  for(const [id,icon]of Object.entries(menuIcons)){
    const label=html.match(new RegExp('data-go="'+id+'"[^>]*>([^<]+)'))?.[1]?.trim()||id;
    add('menu:'+id,'menu',{id,name:label,icon},'js/ui/menu.js ICON');
  }
  // The same unlock in multiple packs is one semantic choice, not a duplicate icon bug.
  for(const card of G.CardPacks.cards){
    if(card.kind==='item'||card.kind==='stat')continue;
    add('card:'+card.id,'card-'+card.kind,card,'G.CardPacks.cards');
  }
  const references=[],customGlyphReferences=[];
  // NamecardUI.badgeIconGlyph renders these keys as emoji, not G.Icons images.
  const customGlyphKeys=new Set(['ruby','medal','dex','runs','kills']);
  for(const file of files(path.join(root,'js')).filter(f=>f.endsWith('.js')&&!f.endsWith('app.min.js')&&!f.endsWith(path.join('ui','icons.js')))){
    const source=fs.readFileSync(file,'utf8');
    // Literal calls/properties only. Dynamic names are checked via inventories above.
    const re=/(?:G\.Icons\.(?:html|url|canvas)\(\s*|G\.Icons\.draw\(\s*[^,\r\n]+,\s*|\bicon\s*:\s*)['"]([^'"\r\n]+)['"]/g;
    for(const match of source.matchAll(re)){
      const icon=match[1];if(icon.endsWith(':'))continue;
      // A prefix such as html('medal' + tier) is not a reference to "medal".
      if(/^\s*\+/.test(source.slice(match.index+match[0].length)))continue;
      if(match[0].startsWith('icon')&&customGlyphKeys.has(icon)&&['js/systems/namecard.js','js/ui/goals-ui.js'].includes(relative(root,file))){
        customGlyphReferences.push({icon,file:relative(root,file),line:source.slice(0,match.index).split('\n').length});continue;
      }
      const supported=!!G.Icons.UI[icon]||(icon.startsWith('type:')&&!!G.Icons.TYPE_GLYPH[icon.slice(5)])||(icon.startsWith('move:')&&!!G.Moves.BY_ID[icon.slice(5)]);
      references.push({icon,supported,file:relative(root,file),line:source.slice(0,match.index).split('\n').length});
    }
  }
  const ui=Object.entries(G.Icons.UI).map(([id,def])=>({id,pixels:pixels(def)}));
  const sameImage=groups(ui,e=>JSON.stringify(e.pixels)).map(g=>({icons:g.members.map(m=>m.id)}));
  const sameShape=groups(ui,e=>JSON.stringify({...e.pixels,data:e.pixels.data.map(p=>!!p)})).map(g=>({icons:g.members.map(m=>m.id)}));
  const missing=new Map();
  for(const e of inventory.filter(e=>!e.supported)){if(!missing.has(e.icon))missing.set(e.icon,{icon:e.icon,entries:[],references:[]});missing.get(e.icon).entries.push(e.id);}
  for(const ref of references.filter(r=>!r.supported)){if(!missing.has(ref.icon))missing.set(ref.icon,{icon:ref.icon,entries:[],references:[]});missing.get(ref.icon).references.push(ref);}
  const reused=groups(inventory,e=>e.icon).map(({key,members})=>({icon:key,entries:members.map(e=>e.id)}));
  const images=files(path.join(root,'assets')).filter(f=>/\.(png|gif|webp|jpe?g|svg|ico)$/i.test(f));
  const fileDuplicates=groups(images.map(file=>({file:relative(root,file),hash:hash(fs.readFileSync(file))})),e=>e.hash).map(g=>({sha256:g.key,files:g.members.map(e=>e.file)}));
  const settingSource=fs.readFileSync(path.join(root,'js/ui/settings-ui.js'),'utf8');
  const textOnlySettings=[...settingSource.matchAll(/\b(toggle|choice)\(\s*['"]([^'"]+)['"]/g)].map(m=>({kind:m[1],key:m[2]}));
  return {schema:1,scope:'Items, active items, level-up choices, upgrades, main menu, unique non-item/stat pack unlocks; literal icon references in unbundled JS; assets image bytes. Text-only settings are intentional, not missing images.',
    summary:{entries:inventory.length,uiDefinitions:ui.length,missingIconNames:missing.size,missingInventoryEntries:inventory.filter(e=>!e.supported).length,
      items:G.Items.LIST.length,activeItems:Object.keys(G.Items.ACTIVE).length,itemsWithoutDedicated:inventory.filter(e=>e.dedicated===false).length,
      explicitStarEntries:inventory.filter(e=>e.icon==='star').length,reusedIconGroups:reused.length,reusedEntries:reused.reduce((n,g)=>n+g.entries.length,0),
      identicalUiImageGroups:sameImage.length,sameShapeGroups:sameShape.length,imageFiles:images.length,identicalFileGroups:fileDuplicates.length,textOnlySettings:textOnlySettings.length},
    missing:[...missing.values()],inventory,reused,sameImage,sameShape,fileDuplicates,textOnlySettings,customGlyphReferences};
}
function markdown(report){
  const s=report.summary,lines=['# 图标盘点','',`统计范围：道具、主动道具、升级选择、永久强化、主菜单及去重后的非道具/属性卡包选项；扫描未压缩 JS 中的字面量引用，以及 assets 图像文件。`,
    '',`- 共 ${s.entries} 个语义条目，${s.uiDefinitions} 个原生 UI 图标定义。`,
    `- 未定义图标名称 ${s.missingIconNames} 个，涉及 ${s.missingInventoryEntries} 个清单条目。运行时会回退为星星。`,
    `- 道具 ${s.items} 个、主动道具 ${s.activeItems} 个；其中 ${s.itemsWithoutDedicated} 个没有按道具 ID 定义的专属图（含有意使用的属性徽章，不等同于加载失败）。`,
    `- 明确使用 star 的条目 ${s.explicitStarEntries} 个；${s.reusedIconGroups} 组共用图标，涉及 ${s.reusedEntries} 个条目。`,
    `- UI 像素完全相同 ${s.identicalUiImageGroups} 组；轮廓相同 ${s.sameShapeGroups} 组（包含设计上的换色版本）。`,
    `- assets 下 ${s.imageFiles} 个图像文件，按文件 SHA-256 完全重复 ${s.identicalFileGroups} 组。`,
    `- 设置中 ${s.textOnlySettings} 个 toggle/choice 控件本来只使用文字，不判定为图片缺失。`,'',
    '技能图标由属性与技能类别组合生成；同类技能共享徽章属于既有设计，本工具不把它们全部当成需补齐项。名片中的 dex / medal / ruby / runs / kills 由 badgeIconGlyph 转成 emoji，不是缺失的 G.Icons 图。完全重复文件按字节统计，不包含解码后相同但压缩不同的图片。','',
    '## 未定义引用','',...report.missing.map(g=>`- \`${g.icon}\`：${g.entries.join('、')}${g.references.length?'；'+g.references.map(r=>`${r.file}:${r.line}`).join('、'):''}`),
    '', '## 没有专属图的道具','', '| ID | 名称 | 当前图标 |','|---|---|---|',
    ...report.inventory.filter(e=>e.dedicated===false).map(e=>`| ${e.id} | ${e.name} | ${e.icon} |`),
    '', '## 共用图标（需要按含义审阅）','', '| 图标 | 条目数 | 条目 |','|---|---:|---|',
    ...report.reused.map(g=>`| ${g.icon} | ${g.entries.length} | ${g.entries.join('、')} |`),
    '', '## 相同像素 / 相同轮廓','',`完全相同：${report.sameImage.length?report.sameImage.map(g=>g.icons.join('、')).join('；'):'无'}`, '',
    ...report.sameShape.map(g=>`- ${g.icons.join('、')}`), '', '## 完全重复文件','',
    ...report.fileDuplicates.map(g=>`- ${g.files.join('、')}`),'', '完整来源与条目见同目录 ICON_AUDIT.json。',''];
  return lines.join('\n');
}
function writeReport(root=ROOT,out=path.join(root,'docs')){
  const report=audit(root);fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'ICON_AUDIT.json'),JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(out,'ICON_AUDIT.md'),markdown(report));return report;
}
if(require.main===module){try{
  const args=process.argv.slice(2);let out=path.join(ROOT,'docs');
  if(args.length){if(args.length!==2||args[0]!=='--out')throw Error('Usage: node tools/audit_icons.cjs [--out DIRECTORY]');out=path.resolve(args[1]);}
  console.log(JSON.stringify(writeReport(ROOT,out).summary,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}}
module.exports={ROOT,audit,loadGame,pixels,writeReport,esc,hash};
