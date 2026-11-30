/* Exercise grouped reselection without changing the user's selection or game files. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {ROOT}=require('./audit_icons.cjs');
const {resolveSelection}=require('./icon_semantics.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||path.join(__dirname,'cache/browser-qa/node_modules/playwright'));
(async()=>{
  const out=path.join(ROOT,'new_texture/pixel-search'),read=name=>JSON.parse(fs.readFileSync(path.join(out,name),'utf8'));
  const review=read('semantic-review.json'),manifest=read('manifest.json');
  const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{
    const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));await page.goto(pathToFileURL(path.join(out,'reselect.html')).href);
    await page.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0));
    assert.equal(await page.locator('section').count(),14);assert.equal(await page.locator('input:checked').count(),0);
    assert.ok(await page.locator('#export').isDisabled());assert.equal(await page.locator('#progress').textContent(),'0 / 14 组');
    await page.locator('#filter').fill('磁铁');assert.equal(await page.locator('section:visible').count(),1);
    const cache=path.join(ROOT,'tools/cache');await page.screenshot({path:path.join(cache,'icon-semantic-desktop.png')});
    await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:path.join(cache,'icon-semantic-mobile.png')});await page.setViewportSize({width:1440,height:1000});
    await page.locator('#filter').fill('');
    for(const group of review.groups){const section=page.locator('[data-group="'+group.id+'"]');if(group.id==='health-growth')await section.locator('.keep input').check();else await section.locator('.candidate input').first().check();}
    assert.equal(await page.locator('#progress').textContent(),'14 / 14 组');assert.ok(await page.locator('#export').isEnabled());
    await page.reload();assert.equal(await page.locator('#progress').textContent(),'14 / 14 组');
    const pending=page.waitForEvent('download');await page.locator('#export').click();const download=await pending;
    assert.equal(download.suggestedFilename(),'icon-selection-merged.json');const resultPath=path.join(cache,'icon-selection-merged-qa.json');await download.saveAs(resultPath);
    const merged=JSON.parse(fs.readFileSync(resultPath,'utf8')),result=resolveSelection(manifest,merged);
    assert.equal(Object.keys(merged.selections).length,146);assert.equal(result.semanticGroups.length,13);
    for(const e of review.preserved)assert.equal(merged.selections[e.id],review.baseSelection[e.id]);
    for(const g of review.groups)for(const member of g.members)assert.equal(merged.selections[member.id],g.id==='health-growth'?review.baseSelection[member.id]:g.candidates[0].sprite);
    assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,...review.summary,initiallyUnselected:true,pooledImagesDecode:true,filter:true,reloadRestores:true,fullExport:true,preservedSelections:true,pageErrors:0},null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
