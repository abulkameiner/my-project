'use strict';
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL,fileURLToPath}=require('node:url');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'Старт.html');
const titles=['Карточка проекта и показатели','Структура работ и риски','Сценарии использования','Контекст C4','Контейнеры C4','Компоненты C4','Модель данных','Выбор технологий','Архитектурное решение','Структура записки','Трассируемость','Архитектурные риски','Подготовка проекта','Предзащита','Уточнение решений','Защита проекта'];
const samples=[['match-centre','Матч-центр'],['cs2','CS2'],['dota2','Dota 2'],['cs-violet','Фиолетовая тема'],['multi','Табло'],['sports-catalog','Каталог'],['counter','Судья'],['match-mobile','Телефон']];
const sampleLinks=samples.map(([file,label],i)=>`<button data-photo="${file}" aria-pressed="${i===0}">${label}</button>`).join('');
const tasks=titles.map((title,i)=>{const n=String(i+1).padStart(2,'0');return `<a class="item" href="К сдаче/Практические/ПЗ ${n}.pdf"><b>${n}</b>${title}<small>PDF</small></a>`;}).join('');
const html=`<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>2much competition · ЭФБО-16-25</title>
<style>
@font-face{font-family:Oswald;src:url('app/public/Oswald.ttf') format('truetype');font-weight:200 700}
*{box-sizing:border-box}html{background:#0d0e10;color-scheme:dark;color:#f5f6fb;font:16px/1.5 "Segoe UI",sans-serif}body{max-width:1410px;padding:0 4vw;margin:auto}a{color:inherit;text-underline-offset:.2em;text-decoration-color:#75819a}a:hover{color:#ff9157;text-decoration-color:currentColor}header,footer,.tablist,.action,.item{display:flex;flex-wrap:wrap;gap:14px;align-items:center}header,footer{justify-content:space-between;padding:18px 0;color:#afb7ca;font-size:14px;border-bottom:1px solid #2f3440}header strong{font:bold italic 22px Arial;color:#fff;letter-spacing:-.7px}em{color:#ff782f}
main{display:grid;grid-template-columns:42fr 58fr;align-items:center;gap:5%;padding:42px 0 34px}h1,h2,h3,p{margin:0}h1,h2{font:600 clamp(38px,4vw,62px)/1.13 Oswald,sans-serif;text-transform:uppercase;letter-spacing:-.02em}h2{font-size:clamp(23px,2.1vw,32px);letter-spacing:0;margin:0 0 14px}h3{font-size:20px;line-height:1.35}p{margin:15px 0;color:#bdc4d2}small,code{font:inherit;color:#b9bfd2}code{color:#fff;font-weight:600;white-space:nowrap}article{min-width:0}.step{color:#ff9157;text-transform:uppercase;letter-spacing:1.6px;font-size:12px;font-weight:700;margin-bottom:12px}.action{margin:22px 0;gap:18px}.primary{background:#ff762c;color:#160d06;font-weight:700;text-decoration:none;padding:11px 18px;border-radius:6px}.primary:hover{color:#160d06;background:#ff924c}
.hint{font-size:14px;line-height:1.65;color:#b9c3d6}.hint a{color:#e1e3ff}figure{margin:0;min-width:0}.img{display:block;background:#10131a;aspect-ratio:1.48;border-radius:8px;overflow:hidden;border:1px solid #393d49}.img img{width:100%;height:100%;object-fit:contain;display:block}.tablist{margin-top:11px;gap:6px;justify-content:center}button{font:600 13px "Segoe UI",sans-serif;color:#b8c2d4;background:none;border:0;border-radius:6px;padding:7px 10px;cursor:pointer}button[aria-pressed=true],button:hover{background:#33231d;color:#ff985c}
.grid,.practices{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.box{background:#191a1d;border:1px solid #323745;border-radius:10px;padding:22px;display:flex;flex-direction:column;justify-content:start}.box p{font-size:15px;margin-bottom:22px}.box .action{margin:auto 0 0;font-size:14px;gap:15px}.box .action a:first-child{color:#ff9157;font-weight:600}.section{margin:36px 0}.practices{grid-template-columns:1fr 1fr;gap:0 26px}.item{border-top:1px solid #323745;padding:12px 0;text-decoration:none;font-size:15px;flex-wrap:nowrap}.item b{font:500 16px Oswald;color:#ff9157}.item small{font-size:12px;margin-left:auto}footer{border-top:1px solid #323745;border-bottom:0;font-size:13px}
@media(max-width:910px){main{grid-template-columns:1fr;gap:25px;padding-top:24px}.grid{grid-template-columns:1fr}.box{padding:16px}.box p{margin:8px 0 13px}.tablist{gap:2px}.tablist button{font-size:12px;padding:7px}.practices{grid-template-columns:1fr}header{gap:5px}.action{font-size:14px;gap:12px}body{padding:0 5vw}}
@media(prefers-reduced-motion:no-preference){button,.primary,.item{transition:transform .14s,background .16s,color .16s}button:active,.primary:active{transform:scale(.97)}.item:hover{transform:translateX(4px)}}
</style></head>
<body><header><strong><em>2</em>much competition</strong><span>ЭФБО-16-25 &nbsp; / &nbsp; Проектная деятельность &nbsp; / &nbsp; Приложение 1.2</span></header>
<main><article><div class="step">Киберспорт и спорт</div><h1>Турнирная сетка<br>и живой счёт</h1>
<p>Организатор формирует пары, судья ведёт счёт, зрители следят за табло. При исправлении результата организатор заранее видит, какие матчи придётся переиграть.</p>
<div class="action"><a class="primary" href="К сдаче/Практические занятия 1–16.html">Практические №1–16</a><a href="К сдаче/Защита 1.1/Защита.html">Показать слайды</a></div>
<div class="hint">Для запуска приложения откройте <code>app/start.cmd</code> в Проводнике Windows. Нужен Node.js 24 или новее. Когда сервер запустится, откроется <a href="http://127.0.0.1:3210/tournaments.html">список турниров</a>.</div></article>
<figure><a id="zoom" class="img" href="К сдаче/Экраны/match-centre.png"><img alt="Матч-центр и выбор текущей игры" id="shot" src="К сдаче/Экраны/match-centre.png"></a><div class="tablist">${sampleLinks}</div></figure></main>
<div class="grid">
<section class="box"><h3>Практические занятия</h3><p>16 решений, 114 бланков. В Excel указаны участники, обязанности, сроки и оценки рисков.</p><div class="action"><a href="К сдаче/Практические занятия 1–16.pdf">Сборник PDF</a><a href="К сдаче/Практические/Команда и риски.xlsx">Excel</a><a href="К сдаче/Практические/ПР 1.1 и 1.2.zip">ПР 1.1 и 1.2</a><a href="К сдаче/Протоколы.html">Протоколы</a></div></section>
<section class="box"><h3>Аналитическая записка 1.1</h3><p>Девять разделов и 12 приложений. Внутри схемы, матрица требований, риски и протокол проверки.</p><div class="action"><a href="К сдаче/Защита 1.1/Аналитическая записка.html">Читать</a><a href="К сдаче/Защита 1.1/Аналитическая записка.pdf">PDF</a><a href="К сдаче/Вопросы комиссии.pdf">Вопросы комиссии</a></div></section>
<section class="box"><h3>Защита проекта</h3><p>Семь слайдов на пять минут. Стрелки переключают слайды, F открывает полный экран, N показывает заметки.</p><div class="action"><a href="К сдаче/Защита 1.1/Защита.html">Слайды</a><a href="К сдаче/Защита 1.1/Защита.pdf">PDF</a><a href="К сдаче/Защита 1.1/Доклад.pdf">Доклад</a></div></section>
<section class="box"><h3>Техническое задание</h3><p>14 разделов, 12 требований с проверками и семь приложений. Внутри схемы процесса, данных и экранов.</p><div class="action"><a href="К сдаче/Техническое задание.html">Читать</a><a href="К сдаче/Техническое задание.pdf">PDF</a></div></section>
<section class="box"><h3>Показ прототипа</h3><p>Запустите <code>app/defense.cmd</code> в Проводнике. В матче №1 поменяйте 3∶0 на 0∶3. Проверьте, что №6 сохраняется.</p><div class="action"><a href="К сдаче/Защита 1.1/Показ прототипа.pdf">Пять экранов</a><a href="К сдаче/Практические/ПЗ 16.pdf">Сценарий</a></div></section>
<section class="box"><h3>Пояснительные записки</h3><p>Материалы курса, пояснения команды и предыдущие версии аналитической записки.</p><div class="action"><a href="Пояснительные записки/">Папка</a><a href="К сдаче/Практические/ПЗ 10 — Записка 0.1.pdf">0.1</a><a href="К сдаче/Аналитическая записка.pdf">1.0</a><a href="К сдаче/Защита 1.1/Комплект 1.1.zip">Архив 1.1</a></div></section>
</div>
<section class="section"><h2>Занятия по отдельности</h2><div class="practices">${tasks}</div></section>
<footer><span>Рахманов Абубакр Абдуалиевич &nbsp; · &nbsp; Каемов Егор Владиславович &nbsp; · &nbsp; Макиев Марат</span><span>15 декабря 2026 г.</span></footer>
<script>
for(const button of document.querySelectorAll('[data-photo]'))button.onclick=()=>{
 const link=document.querySelector('#zoom'),img=document.querySelector('#shot');
 link.href=img.src='К сдаче/Экраны/'+button.dataset.photo+'.png';img.alt=button.textContent;
 for(const el of document.querySelectorAll('[data-photo]'))el.setAttribute('aria-pressed',el===button?'true':'false');
};
</script></body></html>`;
async function run(){
 fs.mkdirSync(path.join(root,'К сдаче/Экраны'),{recursive:true});
 if(process.argv.includes('--refresh'))for(const [name] of samples)fs.copyFileSync(path.join(root,'tmp/qa',name+'.png'),path.join(root,'К сдаче/Экраны',name+'.png'));
 fs.writeFileSync(output,html,'utf8');
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const p=await browser.newPage();
  const fail=[];p.on('pageerror',e=>fail.push(e.message));
  await p.goto(pathToFileURL(output).href);
  for(const href of await p.locator('a').evaluateAll(as=>as.map(a=>a.href))){
   if(href.startsWith('file:'))assert.ok(fs.existsSync(fileURLToPath(href)),href);
  }
  for(const [file] of samples){
   await p.locator(`[data-photo="${file}"]`).click();
   await p.locator('#shot').evaluate(el=>el.decode());
   assert.equal(await p.locator('#shot').getAttribute('src'),`К сдаче/Экраны/${file}.png`);
  }
  await p.locator('[data-photo="match-centre"]').click();
  for(const w of [360,768,1366]){
   await p.setViewportSize({width:w,height:920});
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
  }
  await p.screenshot({path:'tmp/qa/hub.png'});
  assert.deepEqual(fail,[]);
  console.log('Проверены восемь снимков, все локальные ссылки и три ширины страницы.');
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

