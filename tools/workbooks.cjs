'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {render,titlePage,documentHtml,toPDF,pdfBookmarks,reportParts}=require('./report.cjs');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'К сдаче');
const pdfDir=path.join(output,'Практические');
fs.mkdirSync(pdfDir,{recursive:true});
const md=id=>fs.readFileSync(path.join(root,'materials',id+'.md'),'utf8').replace(/\r\n/g,'\n').trim();
const numbers=[5,10,10,7,7,7,7,7,7,6,7,8,6,5,6,6];
const part=(source,a,b)=>{if(!source.includes(a)||!source.includes(b))throw Error(a);return source.slice(source.indexOf(a)+a.length,source.indexOf(b)).trim();};
function tasks(){
 const summary=md('outcomes').split('## 9. Подготовка')[0].replace('## 8. Риски','### 8. Риски').replace('{{iso}}','Сопоставление приведено в части Б бланка 4.');
 return numbers.map((n,i)=>{
  const k=String(i+1).padStart(2,'0'),id='p'+k;
  const input=md(id).replace('{{summary13}}',summary).replace(/\{\{(registry|glossary|iso|versions|questions|changes15)\}\}/g,(_,name)=>md(name));
  const split=input.indexOf('\n'),title=input.slice(2,split);
  const forms=[...input.matchAll(/^## Бланк (\d+)\./gm)].map(x=>Number(x[1]));
  if(forms.length!==n||forms.some((v,j)=>v!==j+1))throw Error('Проверить нумерацию '+id+' '+forms);
  if(i===2 && !['Д1','Д2','Д3'].every(x=>input.includes('## Бланк '+x+'.')))throw Error('Проверить дополнительные бланки');
  const body=input.slice(split).replace('<!-- review -->','').trim();
  return {id,title,k,body};
 });
}
const contents=parts=>`<nav id="contents" class="toc"><h1>Содержание</h1>${parts.map(o=>`<a href="#${o.id}"><span>${o.title}</span><span class="leader"></span><span class="folio" data-page-title="${o.title}"></span></a>`).join('')}</nav>`;
function section({id,title,body}){
 return `<section id="${id}"><h1>${title}</h1>${render(body)}</section>`;
}
function draft(){
 const raw=md('p10');
 const sec=reportParts().filter(o=>/^(section-[456]|appendix-[1-9])$/.test(o.id));
 if(sec.length!==12)throw new Error('Проверьте состав версии 0.1');
 const start=[
  {id:'info', title:'Сведения о документе',body:part(raw,'### 0. Сведения о документе','### 4. Требования')+'\n\n## Опись документов\n\n'+part(raw,'## Бланк 1. Опись документов проекта','## Бланк 2.').split('Наблюдения из документации')[0]},
  {id:'outline',title:'План работы над разделами',body:part(raw,'### Оглавление версии 0.1','### 0. Сведения')},
 ];
 const questions={id:'questions',title:'8. Предварительные вопросы',body:part(raw,'### Каркас раздела 8','## Бланк 3.')};
 const parts=start.concat(sec.slice(0,3),questions,sec.slice(3));
 const cover=titlePage('Аналитическая записка','Рабочая редакция к практическому занятию №10').replace('Версия 1.0','Версия 0.1');
 return cover+contents(parts)+parts.map(section).join('');
}
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const save=async(name,body,offline=false)=>{
  const dest=path.join(output,name);
  const html=documentHtml(path.basename(name)+' · 2much competition',body);
  const r=await toPDF(browser,html,dest+'.pdf');
  if(offline)fs.writeFileSync(dest+'.html',r.html);
  const links=await pdfBookmarks(r.bytes);
  const refs=[...r.html.matchAll(/data-page-title="([^"]+)">(\d+)/g)];
  for(const [,title,n] of refs)if(links.find(x=>x.title===title)?.page!==Number(n))throw Error('Страница изменилась '+title);
  console.log(name,refs.length,links.length);
 };
 try{
  const parts=tasks();
  const back='<a class="return" href="#contents">К содержанию</a>';
  const all='Практические занятия 1–16';
  if(!process.argv.includes('--draft')){
   const current=(title,topic)=>titlePage(title,topic).replace('Версия 1.0<br>14 декабря','Комплект 1.2<br>15 декабря');
   const cover=current('Практические занятия №1–16','Организация турниров на выбывание, ведение счёта и пересчёт результатов');
   await save(all,cover+contents(parts)+parts.map(section).join('')+back,true);
   for(const p of parts.filter(p=>['01','02','15','16'].includes(p.k))){
    const first=Number(p.k)<3;
    const title=first?'Практическая работа №1.'+Number(p.k):'Практическое занятие №'+p.k;
    const page=current(title,p.title.split('. ').slice(1).join('. '));
    await save('Практические/ПЗ '+p.k,(first?page.replace('«Проектная деятельность»','«Основы проектной деятельности»'):page)+section(p));
   }
   await save('Защита 1.1/Доклад',render(md('defense')));
   const captions=['Начальное состояние. Финал сыгран, победил «Вектор». Открываем матч №1.',
    'Шаги 2–3а. «Орбита» занимает место в матче №5. Результаты №5 и №7 придётся сбросить.',
    'Шаги 4–5. После подтверждения №5 готов к игре, №7 ожидает победителя. №6 сохранил результат 3:0.',
    'UC6. В истории есть причина исправления, прежний и новый счёт и номера сброшенных матчей.',
    'После повторных №5 и №7 победила «Орбита». Этот показ не подтверждает доступность за четыре часа.'];
   const demo=captions.map((text,i)=>`<section><h1>${i+1}. ${text}</h1><img alt="Кубок кампуса" src="data:image/png;base64,${fs.readFileSync(path.join(root,'tmp/qa/show'+(i+1)+'.png')).toString('base64')}"></section>`).join('');
   await save('Защита 1.1/Показ прототипа','<style>@page{size:A4 landscape;margin:12mm}h1{font-size:15pt}section{text-align:center}section img{width:100%;height:151mm;object-fit:contain}</style>'+demo);
  }
  if(process.argv.includes('--draft'))await save('Практические/ПЗ 10 — Записка 0.1',draft()+back);
 }finally{await browser.close();}
}
module.exports={tasks};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});

