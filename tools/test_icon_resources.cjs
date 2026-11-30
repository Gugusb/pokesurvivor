'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ROOT,hash,pixels}=require('./audit_icons.cjs');
const {png}=require('./pixel_search_icons.cjs');
const {decodePng,buildCatalog}=require('./organize_icon_resources.cjs');
const out=path.join(ROOT,'new_texture/selected'),read=n=>JSON.parse(fs.readFileSync(path.join(out,n),'utf8'));
const index=read('index.json'),selection=read('source-selection.json');
test('every entry has one resource and every reverse reference returns to that entry',()=>{
  assert.equal(Object.keys(index.entries).length,179);assert.equal(index.summary.reviewedEntries,146);assert.equal(index.summary.nativeEntries,33);
  const seen=new Set();for(const r of Object.values(index.resources)){
    assert.ok(fs.existsSync(path.join(out,r.file)));assert.equal(hash(fs.readFileSync(path.join(out,r.file))),r.sha256);
    for(const id of r.entries){assert.ok(!seen.has(id));seen.add(id);assert.equal(index.entries[id].resourceId,r.id);assert.equal(index.entries[id].file,r.file);}
    for(const a of r.aliases)assert.equal(index.aliases[a].resourceId,r.id);
  }
  assert.equal(seen.size,179);assert.equal(index.summary.resources,Object.keys(index.resources).length);
});
test('explicit coin overrides both money entries and generic currency alias',()=>{
  const r=index.resources[index.aliases.coin.resourceId];assert.equal(r.file,'icons/coin-269975-16px.png');assert.ok(r.sourceSprites.includes(269975));
  for(const id of ['upgrade:coins','card:expedition:startGold'])assert.equal(index.entries[id].resourceId,r.id);
  assert.equal(index.entries['item:amuletcoin'].origin,'existing-native');
  assert.notEqual(index.entries['item:shopstamp'].resourceId,r.id);
});
test('approved choices and semantic aliases are preserved, including separate speed choices',()=>{
  for(const [id,sprite]of Object.entries(selection.selections)){
    if(['upgrade:coins','card:expedition:startGold'].includes(id))continue;
    assert.ok(index.resources[index.entries[id].resourceId].sourceSprites.includes(sprite),id);
  }
  for(const group of index.semanticGroups)assert.equal(new Set(group.members.map(id=>index.entries[id].resourceId)).size,1,group.id);
  assert.deepEqual(index.keptSeparate,selection.keptSeparate);assert.ok(index.keptSeparate.includes('game-speed'));
});
test('PNG bytes, pixel hashes and exported row definitions describe the same picture',()=>{
  const definitions=read('definitions.json').resources,hashes=new Set();
  for(const r of Object.values(index.resources)){
    assert.deepEqual(definitions[r.id],r.definition);
    if(r.format!=='png')continue;
    const {rgba}=decodePng(fs.readFileSync(path.join(out,r.file)));assert.equal(hash(rgba),r.rgbaSha256);assert.ok(!hashes.has(r.rgbaSha256));hashes.add(r.rgbaSha256);
    const p=pixels(r.definition);assert.equal(p.w,16);assert.equal(p.h,16);
    for(let i=0;i<256;i++)assert.equal(p.data[i],rgba[i*4+3]?'#'+rgba.subarray(i*4,i*4+3).toString('hex'):null,r.id);
  }
});
test('source bindings resolve to files and native definitions remain exact',()=>{
  const {G}=require('./audit_icons.cjs').loadGame();
  for(const entry of Object.values(index.entries)){assert.ok(fs.existsSync(path.join(ROOT,entry.binding.file)));if(entry.origin==='existing-native')assert.deepEqual(index.resources[entry.resourceId].definition,JSON.parse(JSON.stringify(G.Icons.UI[entry.previousIcon])));}
  assert.equal(index.entries['item:metronomeitem'].binding.file,'js/data/starter-items.js');
  assert.equal(index.entries['item:elitescout'].binding.file,'js/data/expedition-cards.js');
});
test('corrupt PNGs and mismatched candidate bytes cannot enter the resource catalog',()=>{
  const b=png(Buffer.from(Array.from({length:1024},(_,i)=>i%4===3?255:17))),damaged=Buffer.from(b);damaged[32]^=1;assert.throws(()=>decodePng(damaged),/CRC/);
  assert.throws(()=>decodePng(Buffer.from('not png')),/Not a PNG/);
  const manifest=JSON.parse(fs.readFileSync(path.join(ROOT,'new_texture/pixel-search/manifest.json'),'utf8')),audit=JSON.parse(fs.readFileSync(path.join(ROOT,'docs/ICON_AUDIT.json'),'utf8'));
  assert.throws(()=>buildCatalog({manifest,selection,audit,coinBytes:fs.readFileSync(path.join(out,'icons/coin-269975-16px.png')),readCandidate:()=>b}),/checksum mismatch/);
});
