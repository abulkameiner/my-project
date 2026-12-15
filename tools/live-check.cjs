'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { createServer } = require('../app/server');

async function run() {
  const server = createServer({ dataPath: ':memory:' });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 1366, height: 870 } });
    page.setDefaultTimeout(5800);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (!r.ok() || !r.url().startsWith(base + '/')) errors.push(r.url()); });
    const fit = async width => {
      await page.setViewportSize({ width, height: 820 });
      const overflow = await page.evaluate(() => {
        const areas = 'html, .nav, .pairing, .feature, .lineup, dialog[open], .counter, .catalog-tools, .sheet, .tv-match';
        return [...document.querySelectorAll(areas)].filter(el => el.scrollWidth > el.clientWidth + 1)
          .map(el => [el.className || el.nodeName, el.scrollWidth, el.clientWidth]);
      });
      assert.deepEqual(overflow, [], 'Выход за границы ' + width + ' ' + JSON.stringify(overflow));
    };
    fs.mkdirSync('tmp/qa', { recursive: true });
    const shot = async name => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(img => img.decode()));
      });
      await page.screenshot({path:'tmp/qa/'+name+'.png', animations:'disabled'});
    };
    await page.goto(base + '/tournaments.html');
    await page.waitForSelector('.pairing');
    const games = page.locator('[data-live]');
    assert.equal(await games.count(), 4);
    await games.filter({hasText:'Вектор'}).click();
    assert.match(await page.locator('.pairing').innerText(),/Вектор[\s\S]*1 : 2[\s\S]*Зенит/);
    await page.mouse.move(0,0);
    await shot('match-centre');
    for (const w of [1200,1151,1100,901,900,768,761,760,690,430,390,360,320]) await fit(w);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await games.filter({hasText:'Тайфун'}).click();
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.fill('#query','Кубок кампуса');
    await page.waitForSelector('.feature:only-child');
    await page.locator('.feature .btn').click();
    await page.waitForSelector('#editor[data-id="5"]');
    await fit(320);
    await shot('match-mobile');
    await page.locator('[data-act="incA"]').click();
    assert.equal(await page.inputValue('#scoreA'), '2');
    await page.locator('[data-act="score"]').click();
    await page.locator('dialog').waitFor({ state: 'hidden' });
    const cup = new URL(page.url()).searchParams.get('id');
    const api = base + '/api/tournaments/' + cup;
    await page.goto(base + '/tournaments.html');
    await page.fill('#query','Кубок кампуса');
    const score = page.locator('.pairing b');
    assert.equal(await score.innerText(),'2 : 2');
    const change = async action => {
      const current = await (await page.request.get(api)).json();
      const response = await page.request.post(api + '/matches/5',
        { data:{action, revision:current.revision, scoreA:999, scoreB:998} });
      assert.ok(response.ok());
    };
    await change('score');
    await page.getByText('999 : 998',{exact:true}).waitFor();
    await fit(320);
    await change('finish');
    await page.locator('#live-panel').waitFor({state:'hidden'});
    assert.equal(await page.inputValue('#query'), 'Кубок кампуса');
    for (const path of ['teams.html','team.html','new.html']) {
      await page.goto(base + '/' + path);
      await page.waitForSelector('.sheet,.team-card');
      for (const w of [320,360,761,841,1024,1366]) await fit(w);
    }
    assert.deepEqual(errors,[]);
    console.log('Матч-центр, быстрый ввод, обновление, завершение, фильтры, отключение движения и ширины 320–1366 px проверены.');
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
  }
}
run().catch(e=>{ console.error(e); process.exitCode=1; });
