const {chromium}=require('playwright');
const {createServer}=require('../app/server');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const out='tmp/qa';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const server=createServer({dataPath:':memory:'});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({channel:'chrome',headless:true});
  const base='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage({viewport:{width:1440,height:940}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
  const ui=async(a,p=page)=>p.locator('[data-act="'+a+'"]').first().click({timeout:3000});
  const card=async(n,p=page)=>p.locator('.match[data-id="'+n+'"]').click({timeout:3000});
  const shot=async(n,p=page)=>{await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(x=>x.decode()));});await p.screenshot({path:out+'/'+n+'.png',fullPage:true,animations:'disabled'});};
  await page.goto(base);await page.waitForSelector('h1',{timeout:3500});
  await shot('desktop');
  for(const width of [360,768,1280]){
    await page.setViewportSize({width,height:800});await page.waitForTimeout(140);await shot('grid'+width);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Горизонтальный выход страницы '+width);
  }
  await card(5);await shot('counter');await ui('incA');await ui('score');
  await page.waitForSelector('dialog:not([open])',{state:'attached',timeout:3000});
  await ui('share');const links=await page.locator('#tv,#judge').evaluateAll(xs=>xs.map(el=>el.value));await ui('close');
  const tv=await browser.newPage(),judge=await browser.newPage();
  await Promise.all([tv.goto(links[0]),judge.goto(links[1])]);
  await tv.waitForSelector('.tv-pair');await shot('board',tv);
  await card(5,judge);await ui('incB',judge);const before=Date.now();await ui('score',judge);
  await tv.locator('.tv-pair b').getByText('2 : 3').or(tv.locator('.tv-pair b').filter({hasText:'2 : 3'})).first().waitFor({timeout:5500});
  console.log('Табло увидело счёт судьи за',Date.now()-before,'мс');
  await page.reload();await card(5);await ui('finish');await card(6);await ui('incB');await ui('finish');await card(7);await ui('incA');await ui('finish');
  await page.waitForSelector('.tag.won',{timeout:3000});await shot('winner');
  await card(1);await ui('edit');await page.fill('#scoreB','4');await page.fill('#reason','Итог из протокола');await ui('preview');
  const warn=await page.locator('.warn').innerText({timeout:3000});assert.match(warn,/№5, №7/);
  assert.match(warn,/первое место в паре матча №5/);
  assert.match(warn,/после повторного финала/);
  await shot('correction');await ui('correct');
  await page.waitForSelector('.tag:not(.won)',{timeout:3000});assert.equal(await page.locator('.match.finished').count(),5);
  await shot('replayed');
  await page.locator('[data-tab="events"]').click();await shot('history');
  await page.locator('a[href="/new.html"]').click();await page.fill('[name="name"]','Проверка сетки');await page.fill('[name="sport"]','Шахматы');await page.fill('[name="venue"]','Клуб');
  await page.fill('#entries',['Один','Два','Три','Четыре','Пять'].join('\n'));await shot('create');await page.locator('[type="submit"]').click();await page.waitForSelector('.match.bye',{timeout:3000});
  assert.equal(await page.locator('.match.bye').count(),3);
  await page.locator('[data-tab="matches"]').click();await page.fill('#search','Один');assert.ok(await page.locator('.match-row').count()>0);await shot('filter');
  const dl=page.waitForEvent('download',{timeout:3000});await ui('csv');assert.ok((await dl).suggestedFilename().endsWith('.csv'));
  await page.locator('[data-tab="people"]').click();await page.locator('.people[data-id="1"]').click();
  assert.equal(await page.inputValue('#search'),'Один');
  await page.locator('.page-links a[href="/tournaments.html"]').click();await page.locator('.tournament-card').first().click();await page.waitForSelector('.arena');
  await ui('fit');await ui('expand');await page.keyboard.press('Escape');
  assert.deepEqual(errors,[]);console.log('Браузерные проверки пройдены');
 } finally{await browser?.close();server.closeAllConnections();server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

