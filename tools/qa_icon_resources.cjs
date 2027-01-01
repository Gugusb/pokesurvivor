'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');const {ROOT}=require('./audit_icons.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||path.join(__dirname,'cache/browser-qa/node_modules/playwright'));
(async()=>{
  const out=path.join(ROOT,'new_texture/selected'),index=JSON.parse(fs.readFileSync(path.join(out,'index.json'),'utf8'));
  const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{
    const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(out,'preview.html')).href);await page.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0));
    assert.equal(await page.locator('article').count(),index.summary.resources);
    const sizes=await page.locator('article>img').evaluateAll(images=>images.map(i=>({file:i.getAttribute('src'),w:i.naturalWidth,h:i.naturalHeight})));
    for(const r of Object.values(index.resources)){const img=sizes.find(i=>i.file===r.file);assert.equal(img.w,r.width);assert.equal(img.h,r.height);}
    await page.locator('#filter').fill('coin-269975');assert.equal(await page.locator('article:visible').count(),1);assert.equal(await page.locator('article:visible li').count(),2);
    await page.screenshot({path:path.join(ROOT,'tools/cache/icon-resources-desktop.png')});await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(ROOT,'tools/cache/icon-resources-mobile.png')});
    await page.locator('#filter').fill('item:metronomeitem');assert.equal(await page.locator('article:visible').count(),1);
    assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,...index.summary,allImagesDecode:true,dimensions:true,coinMapping:true,entrySearch:true,mobile:true,pageErrors:0},null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
