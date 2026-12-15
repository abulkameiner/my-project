'use strict';
const fs=require('node:fs');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {render,documentHtml}=require('./report.cjs');
const md=i=>fs.readFileSync(`materials/p${String(i).padStart(2,'0')}.md`,'utf8').replace(/\r/g,'');
const topics=['Интервью','Аналоги','Сценарии','Контекст','Контейнеры','Компоненты','Модель данных','Выбор технологий','Архитектурное решение','Аналитическая записка','Трассируемость','Риски','Проверка комплекта','Предзащита'];
const special={4:['Назовите продукт и его границу.','Кто исправляет результат, а кто только смотрит табло?','С какими внешними программными системами связан продукт?'],5:['Проведите UC5 от организатора до хранилища.','Где проверяется факт публикации для UC8?','Какая подпись или связь осталась непонятной?']};
const field=(label,cls='')=>`<span contenteditable="plaintext-only" class="field ${cls}" role="textbox" aria-label="${label}"></span>`;
function chapter(i){
 const head=`<section id="p${i}"><h1>ПЗ №${i}. ${topics[i-1]}</h1><p>2much competition · ЭФБО-16-25</p><p>Дата ${field('Дата','short')} ${i===1?'Роль собеседника':i===14?'Секретарь':'Команда-читатель'} ${field('Участники','short')}</p>`;
 if(i===14)return head+render(md(14).slice(md(14).indexOf('Целевой хронометраж')).replace('Заполняется по фактическому протоколу. Пока приведены плановые места ответов и порядок разбора замечаний.','Заполните по фактическому протоколу.')).replace(/_{3,}/g,m=>field('Данные протокола',m.length<=5?'tiny':'inline'))+'</section>';
 const text=i===1?md(1).slice(md(1).indexOf('| Нейтральный вопрос')):md(i).split('<!-- review -->')[1];
 const items=special[i]||text.slice(text.indexOf('|')).split('\n\n')[0].split('\n').filter(l=>l.startsWith('|')).slice(2).map(l=>l.split('|')[1].trim());
 assert.ok(items.length>1,i);
 const rows=items.map((q,j)=>`<tr><td>${q}</td><td>${field('Ответ '+(j+1))}</td><td>${field('Уточнение '+(j+1))}</td></tr>`).join('');
 return head+`<table><thead><tr><th style="width:39%">Вопрос</th><th style="width:32%">Ответ</th><th>${i===1?'Наблюдение':'Сверка и правка авторов'}</th></tr></thead><tbody>${rows}</tbody></table><h3>${i===1?'Что подтверждает или опровергает гипотезу':'Что изменили, где и кто проверил'}</h3>${field('Выводы')}</section>`;
}
function events(){
 const select=document.querySelector('select');
 const show=()=>{for(const section of document.querySelectorAll('section'))section.hidden=section.id!==select.value;};
 select.onchange=()=>{show();window.scrollTo(0,0);};show();
 let dirty=false;
 document.addEventListener('input',e=>{if(e.target.matches('.field'))dirty=true;});
 window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true;}};
 document.querySelector('#print').onclick=()=>window.print();
 document.querySelector('#save').onclick=()=>{
  const copy=document.documentElement.cloneNode(true);
  for(const opt of copy.querySelectorAll('option'))opt.toggleAttribute('selected',opt.value===select.value);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['<!doctype html>\n',copy.outerHTML],{type:'text/html;charset=utf-8'}));
  a.download='Протоколы 2much competition.html';a.click();dirty=false;
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
 };
}
const nav=`<nav class="screen-only"><select aria-label="Занятие">${topics.map((x,i)=>`<option value="p${i+1}">ПЗ №${i+1}. ${x}</option>`).join('')}</select><button id="save">Сохранить копию</button><button id="print">Печать занятия</button><div>Заполняйте подсвеченные поля по факту. Чтобы продолжить в другой день, сохраните копию со всеми ответами и откройте её. Данные не отправляются на сервер.</div></nav>`;
const style=`<style>nav{font:14px/1.5 "Segoe UI",sans-serif;position:sticky;top:0;background:#191c24;color:white;z-index:2;padding:14px;border-radius:6px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}select,button{padding:9px;font:inherit;border:0;border-radius:4px;max-width:100%}button{background:#ff762c;color:#160d06;cursor:pointer;font-weight:600}select{flex:1;background:#363d4a;color:white}.field{display:block;min-height:36pt;min-width:2em;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.35;text-indent:0;text-align:left;border-bottom:1px dotted #777}.short,.tiny,.inline{display:inline-block;min-height:1.4em;vertical-align:middle;min-width:9em;max-width:100%}.tiny{min-width:2em}td .field{min-height:42pt;min-width:0;width:100%;border:0}table{table-layout:fixed}p{text-indent:0;text-align:left}@media screen{.field{background:#fff2df}.field:focus{outline:2px solid #cc550a}body{padding-top:2em}section:not(.cover){margin-top:16px;padding-top:12px}}@media print{h1{break-before:auto}}</style>`;
const body=nav+topics.map((_,i)=>chapter(i+1)).join('')+`<script>(${events.toString()})();</script>`;
const dest='К сдаче/Протоколы.html';
fs.writeFileSync(dest,documentHtml('Протоколы проверок и предзащиты',body).replace('</head>',style+'</head>'));
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const p=await browser.newPage();
  await p.goto(pathToFileURL(dest).href);
  assert.equal(await p.locator('section').count(),14);
  await p.locator('section:visible .field').first().fill('14.12.2026');
  await p.selectOption('select','p14');
  await p.locator('section:visible .field').last().fill('Проверка <сохранения>');
  const pending=p.waitForEvent('download');await p.click('#save');
  const copy=await pending;await copy.saveAs('tmp/qa/check-forms.html');
  await p.goto(pathToFileURL('tmp/qa/check-forms.html').href);
  assert.equal(await p.locator('section:visible').getAttribute('id'),'p14');
  assert.equal(await p.locator('section:visible .field').last().innerText(),'Проверка <сохранения>');
  assert.equal(await p.locator('#p1 .field').first().textContent(),'14.12.2026');
  console.log('Выбор занятия и сохранение ответов в автономную копию проверены.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

