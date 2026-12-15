'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'materials', name), 'utf8').replace(/\r/g, '');
const escape = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const data = (file, type) => `data:image/${type};base64,${fs.readFileSync(path.join(root, file)).toString('base64')}`;
const deck = path.join(root, 'К сдаче','Защита 1.1');
const webFile = path.join(deck, 'Защита.html');
const pdfFile = path.join(deck, 'Защита.pdf');
const width = 1600, height = 900;
const plan = read('p16.md');
const talks = [...read('defense.md').matchAll(/^## Слайд (\d+)\. (.+)\n\n\*\*Участник:\*\* (.+?)\. \*\*Целевое время:\*\* (.+?)\.\n\n«([\s\S]*?)»\s*(?=## |$)/gm)];
assert.equal(talks.length, 7, 'Отсутствует текст одного из слайдов');
const headers = talks.map(([,index,title]) => {
  assert.ok(plan.includes(`| ${index}. ${title} |`), 'Заголовок не соответствует плану ПЗ №16');
  return escape(title);
});
const notes = talks.map(([,i,title,person,time,speech]) => `<article id="speech-${i}" hidden><h2>${escape(title)}</h2><p class="speaker">${escape(person)} · ${escape(time)} по плану</p><p>${escape(speech)}</p></article>`).join('');
const refs = [
 [['section-1','Разделы 1–2'],['section-9','Раздел 9, экран организатора']],
 [['section-5','Подраздел 5.3'],['appendix-4','Приложение 4']],
 [['section-6','Раздел 6'],['appendix-7','Приложение 7'],['appendix-8','Приложение 8, ADR-001']],
 [['section-7','Подраздел 7.1'],['appendix-10','Приложение 10, матрица требований']],
 [['section-8','Подразделы 8.1 и 8.4'],['appendix-11','Приложение 11, реестр рисков']],
 [['appendix-10','Приложение 10, анализ изменения предела счёта'],['section-6','Раздел 6']],
 [['section-7','Подраздел 7.4'],['section-8','Подраздел 8.4'],['appendix-2','Приложение 2, UC5/3а']]
];
const tabs = ['Локальный пилот','Архитектура','Выбор решений','Проверка требований','Риски пилота','Анализ изменений','Итоги сверки'];
const slides = [
 `<div class="opening"><div class="scope">
    <strong class="big">2–64</strong><p class="unit">участника в сетке на выбывание</p>
    <p>Судья вводит счёт. До исправления ошибки организатор видит, какие матчи изменятся. Зрители следят за результатом на табло.</p>
    <p class="dim">Пилот работает на одном компьютере без групповых этапов, платежей и онлайн-регистрации.</p>
   </div>
   <img id="screen" src="${data('tmp/qa/desktop.png','png')}" alt="Экран организатора. Турнирная сетка для восьми команд.">
  </div>
  <div class="credits"><b>Разработчики</b><span>Рахманов Абубакр Абдуалиевич</span><span>Каемов Егор Владиславович</span><span>Макиев Марат</span></div>`,
 `<div class="architecture">
    <img id="containers" src="${data('materials/diagrams/containers.svg','svg+xml')}" alt="Диаграмма контейнеров. Организатор, судья и зритель используют браузер. Сервер получает запросы по HTTP и работает с SQLite.">
    <div class="permissions">
      <h2>Права доступа</h2>
      <dl>
        <dt>Организатор</dt><dd>Управляет турниром на&nbsp;своём компьютере.</dd>
        <dt>Судья</dt><dd>Получает отдельную ссылку для ввода счёта.</dd>
        <dt>Зритель</dt><dd>Видит опубликованное табло только для чтения.</dd>
      </dl>
    </div>
   </div>
   <p class="summary">Сервер проверяет права и записывает изменения в SQLite. Внешних сервисов в пилоте нет.</p>`,
 `<table class="choices"><colgroup><col style="width:22%"><col style="width:30%"><col style="width:24%"><col style="width:24%"></colgroup>
   <thead><tr><th>Решение и статус</th><th>Почему выбрали</th><th>Чем платим</th><th>Когда пересмотрим</th></tr></thead>
   <tbody>
    <tr><th>РШ1 · SQLite<small>Принято для проектирования</small></th>
     <td>На одном ПК достаточно файла. PostgreSQL потребовал бы отдельной службы.</td>
     <td>Записи идут по очереди. Нужны копии файла.</td>
     <td>Понадобится второй сервер записи или обязательный резерв.</td></tr>
    <tr><th>РШ2 · HTTP в Node.js<small>Принято для проектирования</small></th>
     <td>Маршрутов мало. Express добавил бы внешнюю зависимость.</td>
     <td>Команда сама проверяет запросы, права и ошибки.</td>
     <td>С ростом числа маршрутов станет сложнее их проверять.</td></tr>
    <tr><th>РШ3 · ADR-001<small>Пересчёт в транзакции принят</small></th>
     <td>При расчёте на снимке пришлось бы отдельно сверять готовый пакет изменений.</td>
     <td>Даже правку другого матча иногда нужно повторить.</td>
     <td>Из-за очереди задержка табло превысит целевые 5&nbsp;секунд.</td></tr>
   </tbody>
  </table>
  <p class="summary"><b>Предпросмотр.</b> «Орбита» переходит в №5. Матчи №5 и №7 придётся переиграть. Счёт №6 сохранится.</p>`,
 `<div class="coverage">
   <div class="statuses">
     <h2>Статусы в матрице</h2>
     <dl><dt>Выполняется</dt><dd>22</dd><dt>Частично</dt><dd>1</dd><dt>Не выполняется</dt><dd>0</dd><dt>Ждёт ответа заказчика</dt><dd>0</dd><dt>Пустые строки</dt><dd>0</dd></dl>
   </div>
   <div class="availability">
     <h2>НФТ5 · Доступность</h2>
     <strong class="big">95%</strong>
     <p>Цель пилота допускает до <b>12 минут простоя за 4 часа</b>. За весь турнир время простоя ещё не измеряли.</p>
   </div>
  </div>
  <p class="summary"><b>НФТ1. Опрос каждые 3 с.</b> От нажатия до показа прошло до 2,492 с в четырёх пробах на 64 участниках.</p>
  <p class="caption">Статус «выполняется» означает, что в проекте обоснованы решение и способ проверки. Сверку провела команда проекта.</p>`,
 `<table class="risks"><colgroup><col style="width:27%"><col style="width:40%"><col style="width:14%"><col style="width:19%"></colgroup>
  <thead><tr><th>Риск</th><th>Как проверяем меру</th><th>Кто</th><th>Когда</th></tr></thead>
  <tbody>
    <tr><th>Р1 · Остановка ПК</th><td>Перезапустить и измерить простой</td><td>Макиев</td><td>В пилоте</td></tr>
    <tr><th>Р2 · Отказ диска</th><td>Восстановить базу с другого носителя</td><td>Макиев</td><td>До турнира</td></tr>
    <tr><th>Р3 · Сброс чужой ветви</th><td>Сравнить обе ветви после правки</td><td>Рахманов</td><td>После правок</td></tr>
    <tr><th>Р4 · Конфликт правок</th><td>Проверить конфликт и откат при сбое</td><td>Макиев</td><td>При правке кода</td></tr>
    <tr><th>Р5 · Чужой доступ</th><td>Проверить роли и замену ссылки</td><td>Макиев</td><td>При смене прав</td></tr>
    <tr><th>Р8 · Ошибка счёта</th><td>Проверить пределы и запрет ничьей</td><td>Макиев</td><td>При смене правил</td></tr>
  </tbody></table>
  <p class="caption">Команда оценила каждый из этих шести рисков в 6 баллов. Снижение до 3 баллов остаётся целью. Копию проверили на том же ПК.</p>
  <div class="questions"><h2>Вопросы организатору</h2><p>Какой простой допустим при одном сбое?<br>Сколько подтверждённых результатов допустимо потерять?</p></div>`,
 `<div class="impact">
   <div class="limit"><h2>П2 · Предел счёта</h2>
    <p class="big">999</p><p class="unit">действует сейчас</p>
    <p class="big">1999</p><p class="unit">гипотеза для разбора</p>
   </div>
   <dl class="paths">
    <dt>От правила к реализации</dt><dd>Для ввода, завершения и исправления счёта нужно изменить поле в браузере, серверную проверку и ограничение в базе SQLite.</dd>
    <dt>От данных к другим сценариям</dt><dd>Нужно проверить продвижение победителя, табло, историю и выгрузку CSV. Счёт из четырёх цифр должен помещаться на экране шириной 360 пикселей.</dd>
    <dt>Проверка перехода</dt><dd>Сверить старые матчи после переноса. Проверить откат.</dd>
   </dl>
  </div>
  <p class="summary"><b>Границы для проверки гипотезы</b> <span>Система должна принять 999, 1000 и 1999, а 2000 отклонить.</span></p>`,
 `<p class="summary"><b>Семь находок команды.</b> Пять приняли, одну отклонили, одну отложили.</p>
  <table class="responses"><colgroup><col style="width:28%"><col style="width:47%"><col style="width:25%"></colgroup>
  <thead><tr><th>Замечание</th><th>Ответ команды</th><th>Где проверить</th></tr></thead>
  <tbody>
   <tr><th>З3. Общая ревизия</th><td>Отклонили замену. Обе ветви сходятся в финале.</td><td>Раздел 6, РШ3</td></tr>
   <tr><th>З4. Два сбоя сразу</th><td>Приняли. Совпадающее время учитываем один раз.</td><td>Приложение 10, НФТ5</td></tr>
   <tr><th>З5. Последствия правки</th><td>Приняли. До подтверждения видны участник, позиция и судьба титула.</td><td>Приложение 2, UC5/3а</td></tr>
  </tbody></table>
  <p class="summary"><b>З2 отложено.</b> Организатор ещё не указал допустимую потерю результатов.</p>
  <p class="caption">По подразделу 7.4 остаются две проверки. Нужно измерить простой за четыре часа и восстановить данные с другого носителя. Других расхождений при сверке не нашли.</p>`
];

function section(content, i) {
  const links = refs[i].map(([id,label]) => `<a href="Аналитическая записка.html#${id}" target="_blank" rel="noopener">${label}</a>`).join('');
  return `<section id="slide-${i+1}" class="page p${i+1}" aria-labelledby="heading-${i+1}" aria-roledescription="слайд">
    <header><span class="brand"><b>2much</b> competition</span><span class="tab">${tabs[i]}</span><span class="version">ЭФБО-16-25 &nbsp; / &nbsp; Версия 1.1 &nbsp; / &nbsp; 15.12.2026</span></header>
    <h1 id="heading-${i+1}">${headers[i]}</h1>
    <div class="content">${content}</div>
    <footer><span>Аналитическая записка</span>${links}<strong>0${i+1} <span>/ 07</span></strong></footer>
   </section>`;
}
const css = `
:root {
 --bg:#111218; --ink:#f4f4f7; --muted:#b7bccd; --orange:#ff783d; --violet:#b09aff;
 --yellow:#ffcf55; --rule:#3b3d4c; --soft:#202129;
 color-scheme:dark; font-family:"Segoe UI",Arial,sans-serif;
 font-variant-numeric:tabular-nums; background:#090a0d; color:var(--ink);
}
*,*::before,*::after {box-sizing:border-box}
body,h1,h2,p,dl,dd {margin:0}
a {color:inherit;text-underline-offset:.2em;text-decoration-color:#69697c}
a:hover {color:var(--orange)}
[hidden] {display:none!important}
:focus-visible {outline:3px solid var(--orange);outline-offset:4px}
.page {width:${width}px;height:${height}px;padding:32px 64px 26px;background:var(--bg);display:grid;grid-template-rows:55px 116px 1fr 54px}
header,footer,.credits,.questions {display:flex;align-items:center}
header {border-bottom:1px solid var(--rule);padding-bottom:18px}
.brand {font-size:30px;font-weight:700;font-style:italic;letter-spacing:-1.3px}
.brand b {font-weight:900;color:var(--orange)}
.tab,.version,th,small,footer,button {font-weight:600}
.tab {border-left:1px solid #676879;padding-left:28px;margin-left:28px;color:var(--muted);font-size:18px;letter-spacing:1.75px;text-transform:uppercase}
.version {margin-left:auto;color:var(--muted);font-size:20px}
h1 {align-self:center;letter-spacing:-1.7px;font-size:56px;line-height:1.35;white-space:nowrap}
h2 {font-size:29px;font-weight:650;letter-spacing:-.4px;color:var(--violet)}
p,dd {font-size:30px;line-height:1.32}
b {font-weight:700}
.content {min-width:0;min-height:0}
footer {gap:36px;border-top:1px solid var(--rule);font-size:21px;padding-top:12px}
footer span,.dim,.caption {color:var(--muted)}
footer strong {margin-left:auto;font-size:25px;color:var(--orange)}
footer strong span {font-weight:400}
footer a {font-weight:500}
.big {font-size:135px;font-weight:750;color:var(--orange);letter-spacing:-8px;line-height:1.08}
.unit {font-size:27px;font-weight:600}
.opening {display:grid;grid-template-columns:37% 1fr;gap:46px;align-items:center;height:542px}
#screen {max-height:542px;max-width:100%;justify-self:end;outline:1px solid var(--rule)}
.scope {align-self:start}
.scope > p:nth-of-type(2) {margin:35px 0 23px;font-size:30px}
.scope .dim {font-size:25px}
.credits {font-size:24px;gap:35px;height:72px}
.credits b,.summary b {color:var(--violet)}
.credits span + span {border-left:1px solid var(--rule);padding-left:35px}
.architecture {display:grid;grid-template-columns:910px 1fr;gap:65px;align-items:center}
#containers {width:910px;height:auto;display:block}
.permissions {padding-right:36px}
.permissions h2 {margin-bottom:20px}
.permissions dt,.paths dt {font-size:32px;font-weight:670;letter-spacing:-.5px}
.permissions dd,.paths dd {margin:3px 0 24px;color:#d4d7e1}
.permissions dd:last-child,.paths dd:last-child {margin:0}
.summary {padding-top:18px;font-size:28px;line-height:1.25}
table {border-collapse:collapse;table-layout:fixed;width:100%;text-align:left}
thead {color:var(--violet)}
thead th {font-size:25px;padding:8px 18px 17px 0}
th,td {border-bottom:1px solid var(--rule);padding-right:23px}
tbody td,tbody th {font-size:27px;line-height:1.24;vertical-align:middle}
.choices tbody tr {height:158px}
.choices small {display:block;color:var(--muted);font-size:23px;line-height:1.24;margin-top:8px}
.choices tbody tr:last-child th,.choices tbody tr:last-child small,.risks tbody tr:nth-child(-n+2) th {color:var(--orange)}
.choices td {color:#e8e8ed}
.p3 .summary {font-size:26px;padding-top:22px}
.coverage {display:grid;grid-template-columns:48% 1fr;gap:80px;margin:17px 0 10px}
.statuses {padding-right:80px;border-right:1px solid var(--rule)}
.statuses dl {display:grid;grid-template-columns:1fr auto;margin-top:22px}
.statuses dd,.statuses dt {padding:10px 0;border-bottom:1px solid var(--rule);font-size:31px;line-height:1.42}
.statuses dd {text-align:right;font-weight:700}
.statuses dt:first-child + dd {color:var(--orange)}
.statuses dt:nth-of-type(2) + dd,.availability .big,.limit .big:nth-of-type(3) {color:var(--yellow)}
.availability .big {display:block;font-size:175px;margin:5px 0 21px}
.availability p {font-size:32px;max-width:625px}
.p4 .summary {margin-top:42px}
.caption {font-size:23px;line-height:1.32}
.p4 .caption {margin-top:20px}
.risks tbody tr {height:59px}
.risks td,.risks tbody th {font-size:26px}
.risks td:last-child,.risks th:last-child {padding-right:0}
.p5 .caption {margin:18px 0 31px}
.questions {gap:78px}
.questions p {font-size:28px;font-weight:550}
.questions h2 {font-size:27px;color:var(--yellow)}
.impact {display:grid;grid-template-columns:490px auto;gap:70px;margin-top:8px;height:508px}
.limit {border-right:1px solid var(--rule)}
.limit .big {margin:-5px 0 -12px;line-height:1.33}
.limit .big:nth-of-type(3) {margin-top:11px}
.paths dd {font-size:29px;margin:7px 0 27px}
.paths dt {color:var(--violet)}
.p6 .summary {margin-top:24px;display:flex;gap:32px;border-top:1px solid var(--rule);font-size:27px}
.p6 .summary b {white-space:nowrap}
.p7 .summary{padding:0 0 22px}.p7 .caption{margin-top:7px}.responses{margin:0 0 24px}.responses td,.responses th{height:92px;padding:12px 16px}.responses thead th{height:54px}.responses tbody th{color:var(--orange)}
@media screen {
 body {overflow:hidden;height:100dvh;display:flex;flex-direction:column}
 #stage {flex:1;position:relative;min-height:0}
 .page {display:none;transform-origin:top left;position:absolute;left:50%;top:50%;transform:scale(var(--scale,1)) translate(-50%,-50%)}
 .page.current {display:grid}
 nav {display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px;padding:7px 4px 10px}
 button {font:600 clamp(12px,1.15vw,16px)/1.2 "Segoe UI",Arial,sans-serif;cursor:pointer;background:var(--soft);border:0;border-radius:6px;min-height:34px;padding:7px clamp(7px,1vw,18px);color:var(--ink)}
 button:hover {background:#393a44}
 button:disabled {opacity:.4;cursor:default}
 button[aria-current] {background:var(--orange);color:var(--bg)}
 #indices {display:flex;gap:4px}
 #indices button {padding:7px;min-width:30px}
 #full {margin-left:8px}
 :fullscreen nav {position:absolute;bottom:0;inset-inline:0;z-index:2;opacity:0;background:#0b0c0ff7;transition:opacity .15s}
 :fullscreen nav:hover,:fullscreen nav:focus-within {opacity:1}
 dialog {width:min(760px,94vw);max-height:91dvh;background:var(--soft);color:var(--ink);border:1px solid var(--rule);border-radius:8px;padding:clamp(16px,3vw,30px)}
 dialog::backdrop {background:#08090ddd}
 dialog h2 {font-size:clamp(22px,2.4vw,27px);line-height:1.2;padding-right:2px}
 dialog p {line-height:1.55;font-size:clamp(17px,2vw,20px)}
 dialog .speaker {font-weight:600;color:var(--orange);margin:14px 0}
 dialog button {background:#454658;float:right;margin-left:15px}
 .page img[role=button] {cursor:zoom-in}
 #zoom {max-width:none;max-height:none;width:100vw;height:100dvh;border:0;border-radius:0;padding:0;background:#0a0a0def;cursor:zoom-out}
 #zoom[open] {display:grid;place-items:center}
 #zoom img {width:100%;height:100dvh;object-fit:contain}
 #zoom button {position:absolute;top:8px;right:10px}
 #counter {position:absolute;clip-path:inset(50%);white-space:nowrap}
 @media(max-width:540px){#indices {display:none} #full {margin-left:0}}
}
@page {size:${width}px ${height}px;margin:0}
@media print {
 html,body {print-color-adjust:exact;-webkit-print-color-adjust:exact}
 .page {break-after:page;break-inside:avoid}
 .page:last-child {break-after:auto}
 nav,dialog,#counter {display:none!important}
 footer a {text-decoration:none}
}
`;
function controls(){
  const pages=Array.from(document.querySelectorAll('.page'));
  const buttons=Array.from(document.querySelectorAll('[data-page]'));
  const area=document.getElementById('stage');
  const dialog=document.getElementById('notes');
  const full=document.getElementById('full');
  const zoom=document.getElementById('zoom');
  const enlarged=zoom.querySelector('img');
  function enlarge(img){
    enlarged.src=img.src;
    enlarged.alt=img.alt;
    zoom.showModal();
  }
  for(const image of area.querySelectorAll('img')){
    image.setAttribute('role','button');
    image.setAttribute('tabindex','0');
    image.title='Увеличить изображение';
    image.setAttribute('aria-label','Увеличить. '+image.alt);
    image.addEventListener('click',e=>{e.stopPropagation();enlarge(image)});
    image.addEventListener('keydown',e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();enlarge(image)}
    });
  }
  zoom.addEventListener('click',()=>zoom.close());
  const prev=document.getElementById('prev');
  const next=document.getElementById('next');
  const note=document.getElementById('speak');
  const counter=document.getElementById('counter');
  let i=0;
  function fit(){
    const active=pages[i];
    area.style.setProperty('--scale',Math.min(area.clientWidth/active.offsetWidth,area.clientHeight/active.offsetHeight));
  }
  function show(n){
    i=Math.max(0,Math.min(pages.length-1,n));
    pages.forEach((s,j)=>{
      s.classList.toggle('current',j===i);
      document.getElementById('speech-'+(j+1)).hidden=i!==j;
      if(j===i) buttons[j].setAttribute('aria-current','page');
      else buttons[j].removeAttribute('aria-current');
    });
    prev.disabled=i===0;next.disabled=i===pages.length-1;
    counter.textContent='Слайд '+(i+1)+' из '+pages.length+'. '+pages[i].querySelector('h1').textContent;
    document.title='2much competition · '+(i+1)+' / '+pages.length;
    if(location.hash!=='#'+(i+1))history.replaceState(null,'','#'+(i+1));
    fit();
  }
  function hash(){show((parseInt(location.hash.slice(1),10)||1)-1)}
  async function fullscreen(){
    try{
      if(document.fullscreenElement) await document.exitFullscreen();
      else {
        document.activeElement?.blur();
        await document.documentElement.requestFullscreen();
      }
    }catch{full.hidden=true}
  }
  if(!document.fullscreenEnabled)full.hidden=true;
  document.addEventListener('fullscreenchange',()=>{
    full.textContent=document.fullscreenElement?'Выйти из показа':'Во весь экран';
    fit();
  });
  buttons.forEach((b,j)=>b.onclick=()=>show(j));
  prev.onclick=()=>show(i-1);next.onclick=()=>show(i+1);
  full.onclick=fullscreen;
  note.onclick=()=>{dialog.showModal();dialog.scrollTop=0};
  document.getElementById('close').onclick=()=>dialog.close();
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||zoom.open)return;
    if(e.code==='KeyN'){dialog.open?dialog.close():note.click();e.preventDefault();return}
    if(dialog.open)return;
    if(e.key===' ' && e.target.closest('button,a'))return;
    if(e.code==='KeyF')fullscreen();
    else if(['ArrowRight','ArrowDown','PageDown',' '].includes(e.key))show(i+1);
    else if(['ArrowLeft','ArrowUp','PageUp'].includes(e.key))show(i-1);
    else if(e.key==='Home')show(0);
    else if(e.key==='End')show(pages.length-1);
    else if(/^[1-7]$/.test(e.key))show(Number(e.key)-1);
    else return;
    e.preventDefault();
  });
  area.onclick=e=>{
    if(e.target.closest('a,button')||window.getSelection().toString())return;
    show(i+(e.clientX<innerWidth*.3?-1:1));
  };
  window.addEventListener('hashchange',hash);
  new ResizeObserver(fit).observe(area);
  hash();
}

const html=`<!DOCTYPE html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>2much competition · Защита</title>
<style>${css}</style></head>
<body>
<main id="stage" aria-label="Доклад о проекте 2much competition">${slides.map(section).join('\n')}</main>
<nav aria-label="Управление докладом">
<button type="button" id="prev" title="Стрелка влево">Назад</button>
<div id="indices">${headers.map((title,i)=>`<button type="button" data-page="${i+1}" aria-label="Слайд ${i+1}. ${title}" title="${title}">${i+1}</button>`).join('')}</div>
<button type="button" id="next" title="Стрелка вправо">Далее</button>
<button type="button" id="full" title="Клавиша F">Во весь экран</button>
<button type="button" id="speak" title="Клавиша N" aria-haspopup="dialog">Текст доклада</button>
</nav>
<output id="counter" aria-live="polite"></output>
<dialog id="notes" aria-label="Текст доклада"><button type="button" id="close" autofocus>Закрыть</button>${notes}</dialog>
<dialog id="zoom" aria-label="Увеличенное изображение"><img alt=""><button type="button" autofocus>Закрыть</button></dialog>
<script>(${controls.toString()})();</script>
</body></html>`;

async function build(){
 fs.mkdirSync(deck,{recursive:true});
 const reportFile=path.join(deck,'Аналитическая записка.html');
 if(fs.existsSync(reportFile)){
   const report=fs.readFileSync(reportFile,'utf8');
   for(const [id] of refs.flat())assert.ok(report.includes('id="'+id+'"'),'В записке не найдена ссылка на '+id);
 }
 fs.writeFileSync(webFile,html,'utf8');
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
   const page=await browser.newPage({viewport:{width,height:height+51}});
   const errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
   await page.goto(pathToFileURL(webFile).href);
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll(".page img")].map(img=>img.decode()))});
   await page.locator('#next').click();
   await page.keyboard.press('n');
   assert.ok(await page.locator('dialog[open] #speech-2').isVisible());
   await page.keyboard.press('Escape');
   await page.keyboard.press('End');
   assert.ok(await page.locator('#slide-7').isVisible());
   if(await page.evaluate(()=>document.fullscreenEnabled)){
     await page.locator('#full').click();
     await page.waitForFunction(()=>!!document.fullscreenElement,null,{timeout:3500});
     await page.keyboard.press('f');
     await page.waitForFunction(()=>!document.fullscreenElement,null,{timeout:3500});
   }
   await page.keyboard.press('Home');
   await page.locator('#screen').click();
   assert.ok(await page.locator('#zoom[open] img').isVisible());
   await page.keyboard.press('Escape');
   await page.mouse.click(1150,150);
   assert.ok(await page.locator('#slide-2').isVisible());
   await page.locator('#containers').focus();
   await page.keyboard.press('Enter');
   assert.ok(await page.locator('#zoom[open] img').isVisible());
   await page.locator('#zoom button').click();
   await page.keyboard.press('Home');
   for(const size of [{width:1280,height:720},{width:360,height:800},{width:1920,height:1080}]){
     await page.setViewportSize(size);
     for(const i of [1,2,3,4,5,6,7]){
       await page.keyboard.press(String(i));
       const rect=await page.locator('.current').boundingBox();
       assert.ok(rect.x>=-1&&rect.y>=-1&&rect.x+rect.width<=size.width+1&&rect.y+rect.height<=size.height+1,JSON.stringify({rect,size,i}));
     }
   }
   await page.keyboard.press('Home');
   await page.setViewportSize({width,height});
   await page.emulateMedia({media:'print'});
   const info=await page.$$eval('.page',pages=>pages.map(el=>{
     const h=el.querySelector('h1');
     const c=el.querySelector('.content');
     const sel='header,footer,.content,div,h1,h2,table,td,th,dd,dt,p';
     const overflow=[...el.querySelectorAll(sel)].filter(e=>e.scrollWidth-e.clientWidth>1||e.scrollHeight-e.clientHeight>1).map(e=>[e.className||e.tagName,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]);
     const range=document.createRange();range.selectNodeContents(h);
     const gaps=[...c.children].map(e=>Math.round(c.getBoundingClientRect().bottom-e.getBoundingClientRect().bottom));
     return {id:el.id,heading:Math.ceil(range.getBoundingClientRect().width),gap:Math.min(...gaps),overflow,
         minFont:Math.min(...[...el.querySelectorAll('h2,dd,dt,footer,small,p,th,td')].map(e=>parseFloat(getComputedStyle(e).fontSize)))};
   }));
   console.log(JSON.stringify(info));
   assert.deepEqual(errors,[]);
   assert.ok(info.every(i=>i.overflow.length===0&&i.gap>=0&&i.minFont>=20),'Проверьте размеры слайдов');
   await page.evaluate(()=>{
     document.title='2much competition · Защита';
     document.querySelectorAll('.page img').forEach(el=>{el.removeAttribute('role');el.removeAttribute('aria-label')});
     document.querySelectorAll('footer a').forEach(el=>el.removeAttribute('href'));
   });
   await page.pdf({path:pdfFile,preferCSSPageSize:true,printBackground:true,tagged:true,outline:true});
   console.log('Готовы 7 слайдов. Навигация, заметки и масштабирование проверены.');
 }finally{await browser.close()}
}
build().catch(err=>{console.error(err);process.exitCode=1});
