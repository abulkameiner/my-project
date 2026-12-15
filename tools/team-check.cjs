const {createServer}=require('../app/server');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const srv=createServer({dataPath:':memory:'});
 await new Promise(resolve=>srv.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({channel:'chrome',headless:true});
  const base='http://127.0.0.1:'+srv.address().port;
  const p=await browser.newPage({viewport:{width:1366,height:850}});
  const errors=[];p.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
  p.setDefaultTimeout(4500);fs.mkdirSync('tmp/qa',{recursive:true});
  const click=async selector=>p.locator(selector).first().click();
  const shot=async label=>{await p.evaluate(()=>Promise.all([...document.images].map(x=>x.decode())));await p.screenshot({path:'tmp/qa/'+label+'.png',fullPage:true,animations:'disabled'});};
  const fit=async()=>{
   await p.setViewportSize({width:360,height:800});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth===360),'Ширина '+p.url());
   await p.setViewportSize({width:1366,height:850});
  };
  await p.goto(base);await click('.page-links a[href="/teams.html"]');await p.waitForSelector('.team-card');await shot('teams');await fit();
  assert.equal(await p.locator('.team-card').count(),28);
  await click('a[href="/team.html"]');await p.fill('[name="name"]','Рекорд');
  await p.fill('[name="city"]','Москва');await p.fill('[name="sport"]','Волейбол');await p.fill('#players','Иван\nАртём\nРоман');await fit();await shot('team');
  await click('[type="submit"]');await p.fill('#query','Роман');await p.getByText('Рекорд',{exact:true}).click();
  const teamPage=p.url();await p.waitForSelector('#players');assert.match(await p.inputValue('#players'),/Артём/);
  await click('a[href="/new.html"]');await p.fill('[name="name"]','Кубок лиги');await p.fill('[name="sport"]','Волейбол');await p.fill('[name="venue"]','Дворец спорта');
  for(const name of ['Рекорд','Вектор','Искра','Север'])await p.locator('.choice').filter({hasText:name}).click();
  await shot('new');await fit();await click('[type="submit"]');await p.waitForSelector('.match');
  const tournament=p.url();await p.goto(teamPage);await p.fill('[name="name"]','Рекорд-2');await click('[type="submit"]');
  await p.getByText('Рекорд-2',{exact:true}).waitFor();await p.goto(tournament);await p.waitForSelector('.match');
  assert.match(await p.locator('.tree').innerText(),/Рекорд/);assert.doesNotMatch(await p.locator('.tree').innerText(),/Рекорд-2/);
  await click('a[href="/tournaments.html"]');await p.waitForSelector('.tournament-card');await fit();await shot('tournaments');
  assert.deepEqual(errors,[]);console.log('Каталог, поиск по составу, карточка, выбор, сохранение снимка и ширина 360 px проверены');
 }finally{await browser?.close();srv.closeAllConnections();srv.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

