/* Decode downloaded icons and exercise the local review page in an isolated browser. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {ROOT,hash}=require('./audit_icons.cjs');
const {validateManifest,safeFile}=require('./pixel_search_icons.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||path.join(__dirname,'cache/browser-qa/node_modules/playwright'));
(async()=>{
  const out=path.resolve(process.argv[2]||path.join(ROOT,'new_texture/pixel-search'));
  const manifest=JSON.parse(fs.readFileSync(path.join(out,'manifest.json'),'utf8'));validateManifest(manifest);
  const seen=new Set(),ids=new Set();let candidates=0;
  for(const e of manifest.entries){
    assert.ok(!ids.has(e.id));ids.add(e.id);assert.ok(!e.error,e.id+': '+e.error);
    const chosen=e.candidates.find(c=>c.sprite===e.proposed);assert.ok(chosen,e.id);assert.ok(!seen.has(chosen.rgbaSha256),'Duplicate proposed image '+e.id);seen.add(chosen.rgbaSha256);
    for(const c of e.candidates){assert.equal(hash(fs.readFileSync(safeFile(out,c.file))),c.sha256);candidates++;}
  }
  const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{
    const context=await browser.newContext({viewport:{width:1500,height:1000},acceptDownloads:true}),page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(out,'preview.html')).href);
    await page.waitForFunction(()=>[...document.querySelectorAll('label img')].every(i=>i.complete&&i.naturalWidth===16&&i.naturalHeight===16));
    assert.equal(await page.locator('section').count(),manifest.entries.length);
    assert.equal(await page.locator('label img').count(),candidates);
    await page.locator('#filter').fill('节拍器');assert.equal(await page.locator('section:visible').count(),1);
    const selected=page.locator('section:visible');await selected.locator('input').nth(1).check();
    const expected=Number(await selected.locator('input:checked').getAttribute('value'));
    const cache=path.join(ROOT,'tools/cache');fs.mkdirSync(cache,{recursive:true});
    await page.screenshot({path:path.join(cache,'icon-textures-desktop.png')});
    const pending=page.waitForEvent('download');await page.locator('#export').click();const download=await pending;
    const exportPath=path.join(cache,'icon-selection-qa.json');await download.saveAs(exportPath);
    const selection=JSON.parse(fs.readFileSync(exportPath,'utf8'));assert.equal(Object.keys(selection.selections).length,manifest.entries.length);
    assert.equal(selection.selections['item:metronomeitem'],expected);
    await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(cache,'icon-textures-mobile.png')});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile horizontal overflow');
    assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,entries:manifest.entries.length,candidates,uniqueProposed:seen.size,pngDecode:true,filter:true,selectionDownload:true,pageErrors:errors.length},null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
