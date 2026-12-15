'use strict';

const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require('playwright');
const { createServer } = require('../app/server');

const VIEWPORT = { width: 360, height: 800 };
const UPDATE_TARGET_MS = 5_000;
const MATCH_SELECTOR = '.match[data-id="1"]';

async function createTournament(base) {
  const participants = Array.from({ length: 64 }, (_, seed) => `Университетская сборная факультета №${seed + 1}`);
  const response = await fetch(`${base}/api/tournaments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Кубок факультетов · 64 команды', sport: 'Волейбол', venue: 'Спортивный комплекс университета',
      date: '2026-12-14', participants, public: true,
    }),
  });
  const data = await response.json();
  assert.equal(response.status, 201, JSON.stringify(data));
  assert.equal(data.participants.length, 64);
  assert.equal(data.matches.length, 63);
  assert.equal(data.matches[0].status, 'ready');
  return data;
}

function horizontalLayout(page, selectors) {
  return page.evaluate((targets) => {
    const sizes = (element) => {
      const { left, right } = element.getBoundingClientRect();
      return { left: Number(left.toFixed(2)), right: Number(right.toFixed(2)), clientWidth: element.clientWidth, scrollWidth: element.scrollWidth };
    };
    return {
      viewport: innerWidth,
      document: sizes(document.documentElement),
      body: sizes(document.body),
      regions: Object.fromEntries(targets.map((selector) => [selector, sizes(document.querySelector(selector))])),
    };
  }, selectors);
}

function assertFits(layout, label) {
  const regions = { document: layout.document, body: layout.body, ...layout.regions };
  assert.equal(layout.viewport, VIEWPORT.width);
  for (const [region, value] of Object.entries(regions)) {
    assert.ok(value.left >= 0 && value.right <= layout.viewport && value.scrollWidth <= value.clientWidth,
      `${label}, ${region}: ${JSON.stringify(value)}`);
  }
}

async function observeScore(tv, expected) {
  await tv.evaluate((score) => {
    window.observedScore = new Promise((resolve) => {
      let timeout;
      const observer = new MutationObserver(check);
      function check() {
        const match = [...document.querySelectorAll('.tv-match')].find((item) => /№1(?:\D|$)/.test(item.querySelector('.tv-caption').textContent));
        if (match?.querySelector('.tv-pair b')?.textContent.trim() === score) {
          observer.disconnect();
          clearTimeout(timeout);
          requestAnimationFrame(() => resolve(Date.now()));
        }
      }
      observer.observe(document.querySelector('#main'), { subtree: true, childList: true, characterData: true });
      timeout = setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, 7_000);
      check();
    });
  }, expected);
}

async function measureBoard(judge, tv, matchUrl) {
  const samples = [];
  const cases = [[1, 2, 0], [3, 2, 400], [5, 4, 850], [11, 9, 1_300]];
  for (const [scoreA, scoreB, pause] of cases) {
    await judge.locator(MATCH_SELECTOR).click();
    await judge.locator('#scoreA').fill(String(scoreA));
    await judge.locator('#scoreB').fill(String(scoreB));
    await tv.bringToFront();
    assert.equal(await tv.evaluate(() => document.visibilityState), 'visible');
    await delay(pause);
    const score = `${scoreA} : ${scoreB}`;
    await observeScore(tv, score);
    const posted = judge.waitForResponse((response) => response.url() === matchUrl && response.request().method() === 'POST', { timeout: 5_000 })
      .then((response) => ({ status: response.status(), at: Date.now() }));
    const started = Date.now();
    await judge.locator('[data-act="score"]').click();
    const response = await posted;
    assert.equal(response.status, 200);
    const visibleAt = await tv.evaluate(() => window.observedScore);
    assert.notEqual(visibleAt, null, `Не отобразился счёт ${score}`);
    samples.push({ score, fromSaveMs: visibleAt - started, fromResponseMs: visibleAt - response.at });
    await judge.locator('dialog').waitFor({ state: 'hidden' });
  }
  return samples;
}

async function main() {
  const server = createServer({ dataPath: ':memory:', seedDemo: false });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  let browser;
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const tournament = await createTournament(base);
    const tournamentUrl = `${base}/?id=${encodeURIComponent(tournament.id)}`;
    browser = await chromium.launch({ channel: 'chrome', headless: true });

    const [page, tv, judge] = await Promise.all([
      browser.newPage({ viewport: VIEWPORT }), browser.newPage({ viewport: VIEWPORT }), browser.newPage(),
    ]);
    const pageErrors = [];
    for (const tab of [page, tv, judge]) tab.on('pageerror', (error) => pageErrors.push(error.message));

    await Promise.all([
      page.goto(tournamentUrl), tv.goto(`${tournamentUrl}&view=board`), judge.goto(`${tournamentUrl}#judge=${tournament.judgeKey}`),
    ]);
    await page.locator(MATCH_SELECTOR).waitFor();
    await tv.locator('.tv-match').first().waitFor();
    await judge.locator(MATCH_SELECTOR).waitFor();
    assert.equal(await page.locator('.match').count(), 63);

    const bracket = await horizontalLayout(page, ['.arena']);
    const bracketScroll = await page.locator('.pan').evaluate((pan) => ({ clientWidth: pan.clientWidth, scrollWidth: pan.scrollWidth }));
    await page.locator(MATCH_SELECTOR).click();
    const card = await horizontalLayout(page, ['dialog', '.modal-body']);
    await page.locator('dialog [data-act="close"]').click();

    const samples = await measureBoard(judge, tv, `${base}/api/tournaments/${tournament.id}/matches/1`);
    const board = await horizontalLayout(tv, ['.tv', '.tv-match']);
    console.log(JSON.stringify({ chrome: browser.version(), participants: 64, matches: 63, bracket, bracketScroll, card, board, samples }, null, 2));

    assertFits(bracket, 'Сетка');
    assert.ok(bracketScroll.scrollWidth > bracketScroll.clientWidth, 'Сетка прокручивается в своей панели');
    assertFits(card, 'Карточка матча');
    assertFits(board, 'Табло');
    assert.ok(samples.every(({ fromSaveMs }) => fromSaveMs >= 0 && fromSaveMs <= UPDATE_TARGET_MS), 'Табло обновляется в пределах 5 с');
    assert.deepEqual(pageErrors, []);
  } finally {
    try {
      await browser?.close();
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
