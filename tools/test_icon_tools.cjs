'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const {loadGame,pixels}=require('./audit_icons.cjs');
const {parseArgs,safeFile,png,crc32,rowsOf,validateManifest,REV}=require('./pixel_search_icons.cjs');
test('inventory uses real registered item definitions, including expedition items',()=>{
  const {G}=loadGame();
  assert.equal(G.Items.icon('metronomeitem'),'pixel:778643');
  assert.equal(G.Items.icon('elitescout'),'pixel:1263597');
  assert.ok(G.Icons.UI['pixel:778643']&&G.Icons.UI['pixel:1263597']);
  assert.ok(!G.Icons.UI.lens);
  assert.equal(new Set(G.Items.LIST.map(i=>i.id)).size,G.Items.LIST.length);
  assert.ok(G.Items.BY.interestbond&&G.Items.ACTIVE.superpotion);
  assert.ok(G.CardPacks.cards.some(c=>c.id==='fruit:type:fire'));
});
test('PNG encoding preserves every source pixel, transparency, and chunk CRC',()=>{
  const rgba=Buffer.alloc(1024);for(let i=0;i<256;i++){rgba[i*4]=i;rgba[i*4+1]=255-i;rgba[i*4+2]=17;rgba[i*4+3]=i%3?255:0;}
  const b=png(rgba),idat=[];assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  for(let p=8;p<b.length;){const n=b.readUInt32BE(p),type=b.toString('ascii',p+4,p+8),data=b.subarray(p+8,p+8+n);
    assert.equal(crc32(b.subarray(p+4,p+8+n)),b.readUInt32BE(p+8+n));
    if(type==='IHDR'){assert.equal(data.readUInt32BE(0),16);assert.equal(data.readUInt32BE(4),16);assert.equal(data[9],6);}
    if(type==='IDAT')idat.push(data);p+=n+12;
  }
  const raw=zlib.inflateSync(Buffer.concat(idat));for(let y=0;y<16;y++){assert.equal(raw[y*65],0);assert.deepEqual(raw.subarray(y*65+1,y*65+65),rgba.subarray(y*64,y*64+64));}
});
test('row export retains colors and transparent pixels without game mutations',()=>{
  const rgba=Buffer.alloc(1024);for(let i=0;i<256;i++)if(i%5){rgba[i*4]=12;rgba[i*4+1]=34;rgba[i*4+2]=56;rgba[i*4+3]=255;}
  const def=rowsOf(rgba),p=pixels(def);assert.equal(p.w,16);assert.equal(p.h,16);
  p.data.forEach((v,i)=>assert.equal(v,i%5?'#0c2238':null));
  assert.throws(()=>png(Buffer.alloc(4)),/16x16/);
});
test('CLI rejects missing values, impossible counts, and output path traversal',()=>{
  assert.equal(parseArgs(['fetch','--top','3','--offline']).top,3);
  for(const args of [['fetch','--top','0'],['fetch','--top','17'],['fetch','--limit','-1'],['fetch','--out'],['fetch','--wat']])assert.throws(()=>parseArgs(args));
  assert.throws(()=>safeFile('C:/task','../secret'));assert.throws(()=>safeFile('C:/task','x/../../secret'));
});
test('manifest validation rejects mixed dataset revisions and duplicate targets',()=>{
  assert.doesNotThrow(()=>validateManifest({schema:1,revision:REV,entries:[{id:'item:a',candidates:[]}]}));
  assert.throws(()=>validateManifest({schema:1,revision:'main',entries:[]}));
  assert.throws(()=>validateManifest({schema:1,revision:REV,entries:[{id:'a',candidates:[]},{id:'a',candidates:[]}]}));
});
