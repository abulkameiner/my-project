'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { marked } = require('marked');
const { chromium } = require('playwright');
const { PDFDocument, PDFName } = require('pdf-lib');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.resolve(root,file),'utf8').replace(/\r\n/g,'\n').trim();
const md = name => read(`materials/${name}.md`);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const figTitles = {context:'Системный контекст',containers:'Контейнеры системы',components:'Компоненты сервера',er:'Модель данных',desktop:'Экран организатора'};
function figure(key, caption) {
  if (!Object.hasOwn(figTitles, key)) throw new Error(`Неизвестный рисунок ${key}`);
  const file = key==='desktop' ? 'tmp/qa/desktop.png' : `materials/diagrams/${key}.svg`;
  const src = fs.readFileSync(path.resolve(root,file)).toString('base64');
  return `<figure><img alt="${esc(figTitles[key])}" src="data:image/${key==='desktop'?'png':'svg+xml'};base64,${src}">${caption?`<figcaption>${esc(caption)}</figcaption>`:''}</figure>`;
}
function render(source) {
  const clean = source.replace(/\r\n/g,'\n')
    .replace(/\{\{fig:(\w+)\}\}\s*\n\s*(Рисунок(?: \d+ — |\.\s+)[^\n.]+)\.?(?=\s|$)/g, (_, key, label) => `${figure(key,label)}\n\n`)
    .replace(/\{\{fig:(\w+)\}\}/g, (_,key) => figure(key))
    .replace(/№\s*(?=\d)/g,'№\u00a0')
    .replace(/(ПЗ) №/g,'$1\u00a0№');
  return marked.parse(clean, {gfm:true,breaks:false});
}
function titlePage(title,subtitle='') {
  return `<div class="cover">
    <div class="course">Дисциплина «Проектная деятельность»<br>Группа ЭФБО-16-25</div>
    <div><div class="title">${esc(title)}</div>
      <div class="subject">2much competition</div>
      ${subtitle?`<div class="topic">${esc(subtitle)}</div>`:''}</div>
    <div class="people"><b>Разработчики группы ЭФБО-16-25</b><br>
      Рахманов Абубакр Абдуалиевич<br>Каемов Егор Владиславович<br>Макиев Марат</div>
    <div class="edition">Версия 1.0<br>14 декабря 2026 года</div>
  </div>`;
}
function documentHtml(title,html) {
  return `<!doctype html>\n<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<style>${read('tools/print.css')}</style></head>\n<body>${html}</body></html>`;
}

// For each table reserve space for the longest words and distribute the rest
// according to its content. Widths are persisted in the offline HTML.
function sizeTables() {
  const ctx = document.createElement('canvas').getContext('2d');
  const limits = 165 * 96 / 25.4;
  const widths = new Map();
  function measure(word, bold) {
    const key = `${bold}:${word}`;
    if (!widths.has(key)) {
      ctx.font = `${bold?'bold ':''}16px "Times New Roman"`;
      widths.set(key,ctx.measureText(word).width);
    }
    return widths.get(key);
  }
  for(const table of document.querySelectorAll('table')) {
    if (table.querySelector('colgroup') || !table.tHead || table.querySelector('[colspan]')) continue;
    const rows = [...table.rows];
    const cols = [...rows[0].cells].map((cell,i) => {
      const col = rows.map((r,j) => {
        const val = r.cells[i]?.textContent.trim() || '';
        const words = val.split(/[\s/\-]+/).map(x=>measure(x,!j));
        return {width:measure(val,!j),maxWord:Math.max(...words)};
      });
      const longest = Math.max(...col.map(x=>x.width)) + 15;
      const weight = Math.sqrt((col.slice(1).reduce((sum,c)=>sum+c.width,0)+col[0].width) / col.length);
      return {min:Math.min(Math.max(...col.map(x=>x.maxWord))+15,limits*.35),max:longest,weight};
    });
    let total = cols.reduce((sum,c)=>sum+c.min,0);
    for(const c of cols) c.width = c.min;
    while(total < limits-1) {
      const available = cols.filter(c=>c.width<c.max-.1);
      const weights = available.reduce((sum,c)=>sum+c.weight,0);
      if(!weights) break;
      const free = limits-total;
      for(const c of available){
        const add = Math.min(free*c.weight/weights,c.max-c.width);
        c.width += add;
        total += add;
      }
    }
    const group = document.createElement('colgroup');
    for (const c of cols) {
      const col = document.createElement('col');
      col.style.width = `${(100*c.width/total).toFixed(3)}%`;
      group.append(col);
    }
    table.prepend(group);
    table.style.tableLayout='fixed';
  }
}
async function pdfBookmarks(buffer){
  const pdf = await PDFDocument.load(buffer,{updateMetadata:false});
  const pages = new Map(pdf.getPages().map((p,i)=>[String(p.ref),i+1]));
  const get = (obj,key) => obj?.lookup(PDFName.of(key));
  const outlines = get(pdf.catalog, 'Outlines');
  const result = [];
  for(let entry = get(outlines,'First'); entry; entry = get(entry,'Next')){
    const title = get(entry,'Title').decodeText();
    const dest = get(entry,'Dest') ?? get(get(entry,'A'),'D');
    const page = pages.get(String(dest?.get?.(0)));
    result.push({title, page});
  }
  return result;
}
async function toPDF(browser, html, outputPath) {
  const page = await browser.newPage({viewport:{width:1280,height:960}});
  try {
    await page.emulateMedia({media:'print'});
    await page.setContent(html,{waitUntil:'load'});
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(img=>img.decode()));
      if(document.body.textContent.includes('{{')) throw new Error('В тексте остались маркеры вставки');
      for(const a of document.querySelectorAll('a[href^="#"]')){
        if(!document.getElementById(decodeURIComponent(a.hash.slice(1)))) throw new Error(`Неверная ссылка ${a.hash}`);
      }
    });
    await page.evaluate(sizeTables);
    const opts = {format:'A4', preferCSSPageSize:true,printBackground:true,outline:true,tagged:true};
    const toc = await page.locator('.toc [data-page-title]').count();
    if (toc) {
      const bookmarks = await pdfBookmarks(await page.pdf(opts));
      await page.evaluate(items=>{
        for (const tag of document.querySelectorAll('.toc [data-page-title]')) {
          const ref = items.find(v=>v.title===tag.dataset.pageTitle);
          if (!ref?.page) throw new Error(`Раздел отсутствует в закладках PDF. ${tag.dataset.pageTitle}`);
          tag.textContent = ref.page;
        }
      },bookmarks);
    }
    const offline = await page.content();
    const bytes = await page.pdf({...opts,path:outputPath});
    return {html:offline,bytes};
  } finally { await page.close(); }
}

function cut(s,first,last) {
  const a = s.indexOf(first), b = s.indexOf(last,a+first.length);
  if(a<0 || b<0) throw new Error(`Не найден фрагмент ${first} — ${last}`);
  return s.slice(a,b).trim();
}
function material(name) {
  return cut(md(name),'## Бланк 1.', '<!-- review -->')
    .replace(/^## Бланк \d+\.\s+/gm,'## ')
    .replace('из бланка 6','из раздела «Альтернативные и исключительные потоки»')
    .replace('в бланке 5','в разделе «Решение и последствия»')
    .replace('в бланке.','в этом приложении.');
}
const noTitle = key => md(key).replace(/^# .+\n+/,'');
function reportParts(){
  const p10 = md('p10'), p8 = material('p08');
  const intro = md('introduction').replace('{{registry}}',md('registry')).replace('{{versions}}',md('versions'));
  const ch4 = cut(p10,'### 4. Требования и ограничения','### Каркас раздела 8').replace(/^### /,'# ');
  const ch56 = cut(p10,'## Бланк 3.', '## Бланк 5.').replace(/^## Бланк \d\. Раздел (\d) «(.+)»$/gm,'# $1. $2').replace(/^### /gm,'## ');
  const ch789 = '# 7. Обеспечение требований и согласованность\n\n'+md('outcomes')
    .replace(/^## ([89]\.)/gm,'# $1').replace(/^### /gm,'## ')
    .replace('{{iso}}',md('iso'))
    .replace('Условия их проведения приведены в приложении 10.', 'Условия их проведения приведены в разделе 9.');
  const sample = '{{fig:desktop}}\n\nРисунок 3 — Экран организатора с сеткой турнира на восемь команд.';
  const ver = md('verification').replace(/^(#+) /gm,'#$1 ');
  const chapters = [intro,ch4,ch56,ch789,sample,ver].join('\n\n')
    .split(/(?=^# )/m)
    .map((chunk,i)=>({id:i?`section-${i}`:'info', title:chunk.split('\n')[0].slice(2), body:chunk.slice(chunk.indexOf('\n')).trim()}));
  if(chapters.length!==10) throw new Error('Число основных разделов отличается от девяти');
  const physical = cut(p8,'### Часть Б. Физическая модель','### Часть В.');
  const titles = [...md('registry').matchAll(/^\| (—|\d+) \| ([^|]+?) \|/gm)].map(m=>m[2]);
  const criteria = md('p09').split('\n').filter(row=>/^\| Т\d ·/.test(row))
    .map(row=>{const cells = row.split('|').map(c=>c.trim());return `| ${cells[1].split(' ')[0]} | ${cells[2]} | ${cells[3]} |`;}).join('\n');
  const adr = noTitle('a08')+'\n\n## Критерии ADR-001\n\nОбязательные условия Т1–Т3 имеют приоритет. Если они соблюдены, сначала оцениваем Т4, затем Т5.\n\n| Код | Критерий | Основание |\n|---|---|---|\n'+criteria;
  const findings = cut(md('p11'),'| Находка и вид','### 7.1.');
  const trace = noTitle('a10')+'\n\n## Пробелы и результаты сверки\n\n'+findings;
  const checks = cut(md('p12'),'| Не-риск |','| Тема |');
  const risks = noTitle('a11')+'\n\n## Условия отсутствия риска и точки чувствительности\n\n'+checks+
    '\n\nОбщие причины сведены к трём темам. Р1, Р2 и Р9 связаны с доступом к единственному локальному ресурсу. Р3–Р5 и Р8 требуют проверки каждого нового пути записи. Для Р6 и Р7 важны условия работы браузера и доступная ширина экрана.';
  const parts = [
    material('p02'),material('p03'),
    material('p04').replace('Рисунок. ','Рисунок 4 — '),
    material('p05').replace('Рисунок. ','Рисунок 5 — '),
    noTitle('a05').replace('{{fig:components}}','').replace('## Сверка контрольной версии',
      '{{fig:components}}\n\nРисунок 6 — Компоненты контейнера C2, уровень 3 модели C4.\n\n## Сверка контрольной версии'),
    noTitle('a06').replace('{{fig:er}}','{{fig:er}}\n\nРисунок 7 — Модель данных системы.')+'\n\n'+physical.replace('### Часть Б.','##'),
    p8.replace(physical,'### Часть Б. Физическая модель\n\nТаблицы, их ключи и ограничения приведены в конце приложения 6.'),
    adr,'#'+md('sources-product')+'\n\n#'+md('sources-tech'),
    trace,risks,md('glossary')
  ];
  if(titles.length!==13) throw new Error('Ведомость должна включать записку и 12 приложений');
  return chapters.concat(parts.map((body,i)=>({id:`appendix-${i+1}`,title:`Приложение ${i+1}. ${titles[i+1]}`,body})));
}
function defenseParts(){
  const parts=reportParts();
  const part=id=>parts.find(p=>p.id===id);
  const info=part('info');
  info.body=info.body.replace('Версия 1.0 от 14.12.2026 подготовлена для предзащиты','Версия 1.1 от 15.12.2026 подготовлена для защиты')
    .replace('Все 13 позиций включены в редакцию 1.0 от 14.12.2026','Все 13 позиций включены в редакцию 1.1 от 15.12.2026')
    .replace(/После фиксации сохраняем исходный снимок\.[^\n]*/,md('changes15')+'\n\nНовая редакция подготовлена на основе собственных находок. Зафиксированная версия 1.0 сохранена отдельно. Независимая сверка участниками и передача преподавателю пока не подтверждены.');
  for(const [key,reason] of [['—','З2–З6, условия пилота и новые проверки'],['2','З5, последствия смены победителя'],['10','З4, измерение простоя']]){
    info.body=info.body.replace(new RegExp('^(\\| '+key+' \\| [^|]+\\| )1\\.0 \\| [^|]+','m'),'$11.1 | ПЗ №15. '+reason+' ');
  }
  part('section-6').body=part('section-6').body.replace('Испытания двух клиентов, ошибка перед COMMIT и задержка табло требуют протокола','Конфликт, откат и задержка проверены локально. См. раздел 9, прогоны 14 и 15 декабря')
    .replace('Другой формат выбывания, несколько писателей либо измеренное нарушение НФТ1 из-за конкуренции','П5 сохраняет общий номер даже для разных матчей. При 409 ввод повторяют. Пересмотр при нескольких серверах записи, смене формата либо измеренном нарушении НФТ1 из-за очереди');
  part('section-7').body+='\n\nДля НФТ5 считаем суммарную длительность объединения интервалов недоступности записи или табло в окне 240 минут. Пересечение учитываем один раз. До четырёхчасовой пробы результат не подтверждён. Независимый носитель также не проверен. Иных расхождений при сверке редакции 1.1 не выявлено.';
  part('section-8').body=part('section-8').body.replace('## 8.4.', 'До ответа организатора о допустимой потере и проверки независимой копии используем только тестовые данные. Вопрос В2 остаётся открытым.\n\n## 8.4.');
  part('section-9').body+='\n\n'+md('revision');
  part('appendix-2').body+='\n\n## Пример UC5/3а, редакция 1.1\n\nПри смене победителя №1 до подтверждения организатор видит номер ревизии, нового участника первой позиции №5, сброс №5 и №7 и сообщение о повторном определении чемпиона. №6 сохраняется. Если исправлен сам финал, в предпросмотре назван новый чемпион. При сохранении победителя зависимые результаты остаются в силе.';
  part('appendix-10').body=part('appendix-10').body.replace('4 ч наблюдать чтение/запись и суммировать простои','за 240 минут объединить интервалы отказов записи и табло. Порог 12 минут').replace('Внутренние тесты: 19/19','Прогон 14.12.2026 — 19/19').concat('\n\nДля НФТ5 открываем интервал при отказе операции и закрываем после успешного повтора. Отсекаем время вне окна, объединяем пересечения и считаем длину объединения. Пример 20–26 и 24–29 даёт 9 минут. Это расчётный пример. Новые результаты испытаний см. в разделе 9.');
  return parts;
}
async function generate(){
  const output = path.join(root,'К сдаче','Защита 1.1');
  fs.mkdirSync(output,{recursive:true});
  const file = path.join(output,'Аналитическая записка');
  const parts = defenseParts();
  const toc = `<nav id="contents" class="toc" aria-label="Содержание"><h1>Содержание</h1>${parts.map(o=>
    `<a href="#${o.id}"><span>${esc(o.title)}</span><span class="leader"></span><span class="folio" data-page-title="${esc(o.title)}"></span></a>`).join('\n')}</nav>`;
  const body = titlePage('Аналитическая записка','Система проведения турниров на выбывание с интерактивной сеткой и пересчётом результатов')+
    parts.map((o,i)=> `${i===1?toc:''}<section id="${o.id}"><h1>${esc(o.title)}</h1>\n${render(o.body)}</section>`).join('\n')+
    '<a class="return" href="#contents">К содержанию</a>';
  const html = documentHtml('Аналитическая записка. 2much competition',body.replace('Версия 1.0<br>14 декабря','Версия 1.1 для защиты<br>15 декабря'));
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const result = await toPDF(browser,html, file+'.pdf');
    fs.writeFileSync(file+'.html',result.html);
    const bookmarks = await pdfBookmarks(result.bytes);
    console.log(bookmarks.map(b=>`${b.page}  ${b.title}`).join('\n'));
  } finally {await browser.close();}
}
module.exports = {render, titlePage, documentHtml, toPDF, pdfBookmarks, reportParts, defenseParts};
if (require.main===module) generate().catch(error=>{console.error(error);process.exitCode=1;});

