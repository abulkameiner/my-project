const {chromium}=require('playwright');
const {createServer}=require('../app/server');
const assert=require('node:assert/strict');
(async()=>{
 const server=createServer({dataPath:':memory:'});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try {
  const base='http://127.0.0.1:'+server.address().port;
  const response=await fetch(base+'/api/tournaments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Сетка на 64',sport:'Волейбол',venue:'Зал',date:'2026-12-15',public:true,participants:Array.from({length:64},(_,i)=>'Команда '+(i+1))})});
  assert.equal(response.status,201);
  const {id}=await response.json();
  browser=await chromium.launch({channel:'chrome',headless:true});
  console.log(browser.version(),process.version);
  for(const [url,selector,total] of [['/tournaments.html','.tournament-card',7],['/?id='+id,'.match[data-id]',63]]){
   const times=[];
   for(let i=0;i<3;i++){
    const p=await browser.newPage({viewport:{width:1366,height:860}});
    await p.goto(base+url,{waitUntil:'domcontentloaded'});
    await p.waitForFunction(([s,t])=>document.querySelectorAll(s).length===t,[selector,total],{timeout:5000});
    const ms=await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(el=>el.loading!=='lazy').map(img=>img.decode()));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return Math.ceil(performance.now())});
    times.push(ms);
    await p.close();
   }
   console.log(selector,times);
   assert.ok(Math.max(...times)<=3000);
  }
 }finally{await browser?.close();server.closeAllConnections();server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
