"""Проверка оформленных материалов и упаковка учебной копии без рабочих баз."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
import re
import sys
import pymupdf as pdf

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'К сдаче'
STAMP = '2026-12-14'
SNAP = OUT / f'ПЗ 13 — 1.0 — {STAMP}.zip'
BUNDLE = ROOT / '2much competition — ЭФБО-16-25 — 1.2 — 2026-12-15.zip'
COUNTS = [5,10,13,7,7,7,7,7,7,6,7,8,6,5,6,6]
PDFS = ['Аналитическая записка','Практические занятия 1–14','Вопросы комиссии','Защита','Доклад и разбор проекта','Практические/ПЗ 10 — Записка 0.1']
FORMS = {f'Практические/ПЗ {n:02d}': num for n,num in enumerate(COUNTS,1)}
PDFS += list(FORMS)
COMBINED = 'Практические занятия 1–16'
REPORT = 'Защита 1.1/Аналитическая записка'
SLIDES = 'Защита 1.1/Защита'
DEMO = 'Защита 1.1/Показ прототипа'
PDFS += [COMBINED, REPORT, SLIDES, DEMO, 'Защита 1.1/Доклад', 'Техническое задание']
FORMS[PDFS[1]] = sum(COUNTS[:14])
FORMS[COMBINED] = sum(COUNTS)
BOOK = OUT / 'Практические/Команда и риски.xlsx'
with ZipFile(BOOK) as book:
    assert book.testzip() is None
    data = book.read('xl/workbook.xml').decode('utf8')
    assert all(sheet in data for sheet in ('Команда','План','СРС-1','СРС-2'))
PAGES = {}
for name in PDFS:
    with pdf.open(OUT / (name+'.pdf')) as doc:
        pages = [p.get_text() for p in doc]
        PAGES[name] = len(pages)
        text = '\n'.join(pages)
        assert all(len(s.strip())>25 for s in pages), name
        assert not any(token in text for token in ('{{','undefined','<!--','�')), name
        if name not in ('Защита', SLIDES, DEMO):
            for p in doc:
                assert all(82 <= x0 and 555 >= x1 and y0 >= 53 and y1 <= 830
                           for x0,y0,x1,y1,*_ in p.get_text('words')), (name,p.number+1)
        if name in FORMS:
            expected = FORMS[name]
            forms = re.findall(r'Бланк\s+Д?\d+\.',text)
            assert len(forms) == expected, (name,len(forms),expected)
            assert all(x in pages[0] for x in ('Рахманов','Каемов','Макиев','ЭФБО-16-25')), name
        if name in (PDFS[0],REPORT):
            heads = [(title,page) for level,title,page in doc.get_toc() if level == 1]
            assert len(heads)==23 and sum(t.startswith('Приложение ') for t,n in heads)==12
            assert 'Бланк 1.' not in text
            assert sum(1 for p in doc for x in p.get_links() if x.get('kind')==pdf.LINK_GOTO or 'nameddest' in x)>=22
        if name == 'Техническое задание':
            heads = [title for level,title,page in doc.get_toc() if level == 1]
            assert len(heads)==22 and sum(t.startswith('Приложение ') for t in heads)==7
            assert all(text.count(f'FR-{i}') >= 2 for i in range(1,13))
        if name == DEMO:
            assert len(pages)==5 and all(p.get_images() for p in doc)
        if name in ('Защита',SLIDES):
            assert len(pages)==(7 if name==SLIDES else 6)
            assert all(abs(p.rect.width/p.rect.height-16/9)<.01 for p in doc)
print(len(PDFS),'PDF проверено,',sum(COUNTS),'бланков. Сборник',PAGES[COMBINED],'стр. Записка',PAGES[REPORT],'стр.')

def pack(target, pairs):
    pairs = list(pairs)
    assert len(pairs) == len(set(k for k,_ in pairs))
    if target.exists():
        with ZipFile(target) as old:
            if set(old.namelist()) == {k for k,_ in pairs} and all(old.read(k)==f.read_bytes() for k,f in pairs):
                print('Без изменений',target.name)
                return
        raise FileExistsError(f'Копия {target.name} уже зафиксирована. Для изменений выберите новое имя и версию.')
    with ZipFile(target,'x',compression=ZIP_DEFLATED,compresslevel=7) as z:
        for arc,file in pairs:
            assert file.is_file() and not file.is_symlink() and file.resolve().is_relative_to(ROOT)
            z.write(file,arc)
    with ZipFile(target) as z:
        assert z.testzip() is None
        assert all(z.read(k)==f.read_bytes() for k,f in pairs)
    print(target.name,len(pairs),'файлов',target.stat().st_size,'байт SHA-256',sha256(target.read_bytes()).hexdigest())

pack(SNAP,[(name+' — 1.0 — '+STAMP+'.pdf',OUT/(name+'.pdf')) for name in ('Аналитическая записка','Вопросы комиссии')])
DEFENSE = OUT / 'Защита 1.1/Комплект 1.1.zip'
FIRST = OUT / 'Практические/ПР 1.1 и 1.2.zip'
pack(DEFENSE, [('Аналитическая записка 1.1.pdf', OUT / (REPORT+'.pdf')),
               ('ПЗ 15 — Обоснование и лист ответов.pdf', OUT / 'Практические/ПЗ 15.pdf')])
pack(FIRST, [('ПР 1.1 — Карточка проекта.pdf', OUT / 'Практические/ПЗ 01.pdf'),
             ('ПР 1.2 — Структура работ и риски.pdf', OUT / 'Практические/ПЗ 02.pdf'),
             (BOOK.name, BOOK)])
if '--snapshots' in sys.argv:
    sys.exit(0)
files = [ROOT / f for f in ['Старт.html','README.md','ПЛАН.md']]
files += [OUT / (name+'.pdf') for name in PDFS]
files += [OUT / (x+'.html') for x in ['Аналитическая записка','Практические занятия 1–14','Защита','Протоколы', COMBINED, REPORT, SLIDES, 'Техническое задание']]
files += [OUT / 'Экраны' / (x+'.png') for x in ['dota2','cs2','cs-violet','multi','sports-catalog','match-centre','counter','match-mobile','preview']]
files += sorted((ROOT / 'practices').glob('*.md'))
files += sorted((ROOT / 'docs').glob('*.md'))
files += [SNAP, DEFENSE, FIRST, BOOK]
notes = ROOT / 'Пояснительные записки'
handouts = sorted(notes.glob('ПЗ ??.docx'))
assert len(handouts)==11
for handout in handouts:
    with ZipFile(handout) as word:
        assert word.testzip() is None and 'word/document.xml' in word.namelist()
files += handouts + sorted(notes.glob('*.md'))
for folder, exts in [('app','.md .txt .js .cmd .json .svg .html .css .ttf .jpg'),('materials','.md .svg'),('tools','.cjs .py .css .json')]:
    for f in sorted((ROOT / folder).rglob('*')):
        if f.is_file() and f.suffix in exts.split() and f.name not in ('compare.cjs','cs2.jpg','dota2.jpg','rocketleague.jpg'):
            if not any(k.startswith('.') or k in ('data','backups','node_modules','__pycache__') for k in f.relative_to(ROOT).parts):
                files.append(f)
if '--check' in sys.argv:
    assert len(files)==len(set(files)) and all(f.is_file() for f in files)
    print('Проверено содержимое будущего архива.',len(files),'файлов')
    sys.exit(0)
pack(BUNDLE,[(f.relative_to(ROOT).as_posix(),f) for f in files])

