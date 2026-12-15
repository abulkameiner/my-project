'use strict';
const fs=require('node:fs');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {prepareDemo}=require('../app/defense');
async function run(){
 const {server,address}=await prepareDemo();
 let browser;
 try {
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({channel:'chrome',headless:true});
  const p=await browser.newPage({viewport:{width:1366,height:860}});
  p.setDefaultTimeout(5000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const card=n=>p.locator('.match[data-id="'+n+'"]').click();
  const act=n=>p.locator('[data-act="'+n+'"]').first().click();
  const shot=async n=>{
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(x=>x.decode()))});
   await p.screenshot({path:'tmp/qa/show'+n+'.png',animations:'disabled'});
  };
  fs.mkdirSync('tmp/qa',{recursive:true});
  await p.goto(address);
  await p.waitForSelector('.podium');
  const url=base+'/api/tournaments/'+new URL(address).searchParams.get('id');
  const state=async()=>await (await p.request.get(url)).json();
  const finish=async (n,a,b)=>{
   await card(n);await p.fill('#scoreA',String(a));await p.fill('#scoreB',String(b));
   await act('finish');await p.locator('dialog[open]').waitFor({state:'hidden'});
  };
  assert.equal(await p.locator('.match.finished').count(),7);
  const before=await state();
  assert.ok(before.champion);await shot(1);
  const preview=async(n,a,b)=>{
   await card(n);await act('edit');await p.fill('#scoreA',String(a));await p.fill('#scoreB',String(b));
   await p.fill('#reason','В протоколе перепутаны стороны');await act('preview');
   await p.waitForSelector('[data-act="correct"]');return p.locator('#impact').innerText();
  };
  assert.match(await preview(7,2,3),/Чемпион после подтверждения/);await p.keyboard.press('Escape');
  assert.match(await preview(1,3,1),/Чемпион сохранится/);await p.keyboard.press('Escape');
  const info=await preview(1,0,3);
  assert.match(info,/первое место в паре матча №5/);assert.match(info,/после повторного финала/);
  assert.match(info,/№5, №7/);assert.deepEqual(await state(),before);await shot(2);
  await p.setViewportSize({width:360,height:800});
  assert.ok(await p.locator('dialog[open]').evaluate(x=>x.scrollWidth<=x.clientWidth+1));
  await p.setViewportSize({width:1366,height:860});await act('correct');
  await p.waitForSelector('.match.waiting');
  const changed=await state();
  assert.equal(changed.champion,null);assert.equal(changed.revision,before.revision+1);
  assert.deepEqual(changed.matches[5],before.matches[5]);
  assert.equal(changed.matches[4].a,before.matches[0].b);
  assert.equal(changed.matches[4].status,'ready');assert.equal(changed.matches[6].status,'waiting');
  await shot(3);
  await p.locator('[data-tab="events"]').click();await p.getByText(/В протоколе перепутаны стороны/).first().waitFor();await shot(4);
  await p.locator('[data-tab="bracket"]').click();await finish(5,3,1);await finish(7,3,0);
  const end=await state();assert.equal(end.champion,before.matches[0].b);
  assert.deepEqual(end.matches[5],before.matches[5]);await shot(5);
  const csv=await (await p.request.get(url+'/export.csv')).text();
  const lines=csv.trim().split(/\r?\n/);assert.equal(lines.length,8);
  const who=id=>end.participants.find(x=>x.id===id).name;
  for(const [i,m] of end.matches.entries()){
   const fields=lines[i+1].split(';').map(s=>s.replace(/^"|"$/g,''));
   assert.deepEqual(fields.slice(5,11),[String(m.id),who(m.a),who(m.b),String(m.scoreA),String(m.scoreB),who(m.winner)]);
  }
  assert.deepEqual(errors,[]);
  console.log(info,lines[1],lines[6],lines[7]);
 } finally {await browser?.close();server.closeAllConnections();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
