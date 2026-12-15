'use strict';
const fs=require('node:fs');
const {chromium}=require('playwright');
const {createServer}=require('../app/server');
const assert=require('node:assert/strict');
(async()=>{
 const server=createServer({dataPath:':memory:'});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({channel:'chrome',headless:true});
  const base='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage({viewport:{width:1440,height:975}});
  const failures=[];
  page.on('pageerror',e=>failures.push(e.message));
  page.on('response',x=>{if(x.status()>=400||!x.url().startsWith(base+'/'))failures.push(x.url());});
  page.setDefaultTimeout(5000);
  fs.mkdirSync('tmp/qa',{recursive:true});
  const shot=async label=>{
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(x=>x.decode()));});
   await page.screenshot({path:`tmp/qa/${label}.png`,fullPage:true,animations:'disabled'});
  };
  const theme=async expected=>assert.equal(await page.locator('html').getAttribute('data-theme'),expected);
  const select=async name=>{
   await page.locator('.palette-button:visible').click();
   await page.locator(`[data-palette="${name}"]`).click();
  };
  const act=key=>page.click(`[data-act="${key}"]`);
  for(const [key,expected] of [['rocketleague','violet'],['dota2','wine'],['cs2','ember']]){
   await page.goto(base+'/tournaments.html');
   await page.locator(`[data-discipline="${key}"]`).click();
   await page.waitForSelector('.match');
   await theme(expected);
   await page.mouse.move(3,3);
   await shot(key);
   await page.locator('.match').first().hover();
   assert.equal(await page.locator('.wires .route').count(),await page.locator('.round:not(.last)').count());
   if(key==='dota2'){
    await act('board');assert.equal(await page.locator('.tv-match').count(),2);
    await page.selectOption('#display-match','4');
    assert.equal(await page.locator('.tv-match').count(),1);
    assert.match(await page.locator('.tv-caption').innerText(),/№4/);
    await page.setViewportSize({width:360,height:800});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    await page.selectOption('#display-match','');
    await page.setViewportSize({width:1366,height:768});await shot('multi');
    await page.setViewportSize({width:1440,height:975});await act('closeBoard');
    await page.locator('.palette-button').click();await shot('palette');await page.keyboard.press('Escape');
   }
  }
  await select('violet');
  await page.reload();await page.waitForSelector('.match');await theme('violet');await shot('cs-violet');
  await act('board');await theme('violet');await shot('cs-tv');
  await select('wine');await theme('wine');
  await page.setViewportSize({width:360,height:800});
  await select('auto');await theme('ember');await shot('cs-tv-mobile');
  await act('closeBoard');await theme('ember');
  await page.setViewportSize({width:320,height:680});await shot('cs-mobile');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.deepEqual(failures,[]);
  console.log('Проверены три автоматические темы, ручной выбор, сохранение, табло, подсветка пути и запросы только к локальному серверу.');
 }finally{await browser?.close();server.closeAllConnections();server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

