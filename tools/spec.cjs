'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {titlePage, documentHtml, render, toPDF, pdfBookmarks} = require('./report.cjs');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'docs/Техническое задание.md'), 'utf8').replace(/\r/g,'');
const parts = source.split(/^# /m).slice(2);
assert.equal(parts.length,21);
const entries = [], sections = [];
for (const [i, part] of parts.entries()) {
  const title = part.split('\n')[0];
  const id = 'spec-'+(i+1);
  const body = part.slice(title.length).trim().replace(/!\[([^\]]+)\]\(([^)]+)\)/g, (_,alt,link)=>{
    const file = path.resolve(root, 'docs', decodeURIComponent(link));
    assert.ok(file.startsWith(root+path.sep));
    const mime = file.endsWith('.svg') ? 'svg+xml' : 'png';
    return '<figure><img alt="'+alt+'" src="data:image/'+mime+';base64,'+fs.readFileSync(file).toString('base64')+'"><figcaption>'+alt+'</figcaption></figure>';
  });
  entries.push('<a href="#'+id+'"><span>'+title+'</span><span class="leader"></span><span class="folio" data-page-title="'+title+'"></span></a>');
  sections.push('<section id="'+id+'"><h1>'+title+'</h1>'+render(body)+'</section>');
}
const cover = titlePage('Техническое задание', 'На разработку MVP проекта. Команда 2much competition')
  .replace('14 декабря','15 декабря').replace('Проектная деятельность','Основы проектной деятельности');
const toc = '<nav class="toc" id="contents"><h1>Содержание</h1>'+entries.join('')+'</nav>';
const styles = '<style>section{line-height:1.32}section :is(h2,h3){margin:9pt 0 4pt}section table{font-size:11.5pt;line-height:1.12}#spec-20 h2{break-before:page}#spec-20 figure img{max-height:97mm}#spec-21 table{font-size:11pt}#spec-4 h1,#spec-12 h1,#spec-14 h1{break-before:auto;margin-top:18pt}#spec-6 h2:nth-of-type(3){break-before:page}</style>';
const html = documentHtml('Техническое задание · 2much competition',cover+toc+sections.join('')+'<a class="return" href="#contents">К содержанию</a>').replace('</head>',styles+'</head>');
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  const base=path.join(root,'К сдаче/Техническое задание');
  const result=await toPDF(browser,html,base+'.pdf');
  fs.writeFileSync(base+'.html',result.html);
  const bookmarks=await pdfBookmarks(result.bytes);
  for (const [i,v] of parts.entries()) {
   const title=v.split('\n')[0];
   const item=bookmarks.find(x=>x.title===title);
   assert.ok(item?.page && result.html.includes('data-page-title="'+title+'">'+item.page+'<'),title);
  }
  console.log('Проверены 14 разделов, 7 приложений и содержание ТЗ.');
 } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
