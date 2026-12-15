'use strict';

const assert = require('node:assert/strict');
const { mkdtemp, mkdir, writeFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const { createServer } = require('../server');
const { createBracket } = require('../lib/bracket');

const API = '/api/tournaments';
const TEAMS = '/api/teams';
const VIEWER = { 'X-Role': 'viewer' };
const DEFAULT_DATA = {
  name: 'Турнир на выбывание', sport: 'Бадминтон', venue: 'Спортзал', date: '2026-12-16',
  participants: ['Первый', 'Второй', 'Третий', 'Четвёртый', 'Пятый', 'Шестой', 'Седьмой', 'Восьмой'],
  public: true,
};

function judge(key) {
  return { 'X-Role': 'judge', 'X-Judge-Key': key };
}

async function fixture(t, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), '2much-competition-'));
  const dataPath = join(directory, 'test.sqlite');
  const errors = [];
  const publicPath = join(directory, 'public');
  let server;
  let origin;

  async function stop() {
    if (server?.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }

  t.after(async () => {
    await stop();
    await rm(directory, { recursive: true, force: true });
  });

  async function start() {
    server = createServer({ dataPath, publicPath, seedDemo: false, onError: (error) => errors.push(error), ...options });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    origin = `http://127.0.0.1:${server.address().port}`;
  }

  await start();

  async function request(path, { body, headers, method = body === undefined ? 'GET' : 'POST' } = {}) {
    const response = await fetch(origin + path, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const mime = response.headers.get('content-type') ?? '';
    return { status: response.status, headers: response.headers, value: mime.includes('application/json') ? await response.json() : await response.text() };
  }

  async function create(overrides) {
    const response = await request(API, { body: { ...DEFAULT_DATA, ...overrides } });
    assert.equal(response.status, 201, JSON.stringify(response.value));
    return response.value;
  }

  function change(tournament, matchId, action, fields, headers) {
    return request(`${API}/${tournament.id}/matches/${matchId}`, {
      body: { revision: tournament.revision, action, ...fields }, headers,
    });
  }

  async function match(tournament, matchId, action, fields, headers) {
    const response = await change(tournament, matchId, action, fields, headers);
    assert.equal(response.status, 200, JSON.stringify(response.value));
    return response.value;
  }

  async function finishAll(tournament) {
    for (const { id } of tournament.matches) {
      tournament = await match(tournament, id, 'finish', { scoreA: 3, scoreB: 1 });
    }
    return tournament;
  }

  return { request, create, match, change, finishAll, errors, dataPath, directory, publicPath, stop, start };
}

test('каталог показывает только текущие встречи в порядке номеров и убирает завершённые', async (t) => {
  const app = await fixture(t);
  let cup = await app.create();
  const live = async () => (await app.request(API)).value.tournaments[0].live;
  assert.deepEqual(await live(), []);
  cup = await app.match(cup, 2, 'score', { scoreA: 0, scoreB: 1 });
  cup = await app.match(cup, 1, 'score', { scoreA: 999, scoreB: 0 });
  const items = await live();
  assert.deepEqual(items.map(m => m.id), [1, 2]);
  assert.deepEqual(items[0], { id: 1, round: 1, a: 'Первый', b: 'Восьмой',
    seedA: 1, seedB: 8, scoreA: 999, scoreB: 0, time: '', court: '' });
  await app.match(cup, 1, 'finish', { scoreA: 999, scoreB: 0 });
  assert.deepEqual((await live()).map(m => m.id), [2]);
});

test('посев даёт свободные места первым номерам для любого состава от 2 до 64', () => {
  for (let count = 2; count <= 64; count += 1) {
    const matches = createBracket(count);
    const width = 2 ** Math.ceil(Math.log2(count));
    const opening = matches.filter(({ round }) => round === 1);
    const numbers = opening.flatMap(({ a, b }) => [a, b]).filter((id) => id !== null).sort((a, b) => a - b);
    assert.deepEqual(numbers, Array.from({ length: count }, (_, index) => index + 1));
    assert.equal(matches.length, width - 1);
    const byeWinners = opening.filter((match) => match.status === 'bye').map(({ winner }) => winner).sort((a, b) => a - b);
    assert.deepEqual(byeWinners, Array.from({ length: width - count }, (_, index) => index + 1));
    assert.equal(matches.filter((match) => match.status !== 'bye').length, count - 1);
    if (count > 2) {
      const final = matches.at(-1);
      assert.equal(final.position, 1);
      assert.equal(final.round, Math.log2(width));
      assert.equal(final.winner, null);
    }
  }
});

test('демо-турниры создаются при первом запуске и сохраняются при перезапуске', async (t) => {
  const app = await fixture(t, { seedDemo: true });
  const list = (await app.request(API)).value.tournaments;
  assert.deepEqual(list.map(({ name, status }) => [name, status]), [
    ['Кубок кампуса', 'active'], ['Кубок быстрой подачи', 'finished'], ['Зимняя лига 3×3', 'active'],
    ['Финал лиги 3 на 3', 'finished'], ['Студенческая лига', 'active'], ['Зимний кубок 5×5', 'active'],
  ]);
  assert.deepEqual(list.slice(3).map(({ sport }) => sport), ['Rocket League', 'Dota 2', 'Counter-Strike 2']);
  const cup = (await app.request(`${API}/${list[0].id}`)).value;
  assert.equal(cup.sport, 'Волейбол');
  assert.equal(cup.participants.length, 8);
  assert.deepEqual(cup.matches.map(({ status }) => status), ['finished', 'finished', 'finished', 'finished', 'live', 'ready', 'waiting']);
  assert.deepEqual([cup.matches[4].scoreA, cup.matches[4].scoreB], [1, 2]);
  assert.ok(cup.matches.every(({ court, time }) => /^Корт [12]$/.test(court) && /^\d{2}:\d{2}$/.test(time)));
  assert.deepEqual(list.map(({ completedCount }) => completedCount), [4, 3, 0, 3, 2, 4]);
  const teams = (await app.request(TEAMS)).value.teams;
  assert.equal(teams.length, 28);
  assert.deepEqual(teams.slice(0,8).map(({ name }) => name), cup.participants.map(({ name }) => name));
  for(const game of list.slice(3)) {
    const roster = teams.filter(team=>team.sport===game.sport);
    const detail = (await app.request(`${API}/${game.id}`)).value;
    assert.deepEqual(roster.map(x=>x.name),detail.participants.map(x=>x.name));
    assert.ok(roster.every(x=>x.players.length===(game.sport==='Rocket League'?3:5)));
  }
  assert.ok(teams.slice(0,8).every(({ city, sport, players, revision }) => city && sport === 'Волейбол' && players.length >= 3 && players.length <= 6 && revision === 1));
  const first = teams[0];
  const edited = await app.request(`${TEAMS}/${first.id}`, { body: { name: 'Вектор Плюс', city: first.city, sport: first.sport, players: ['Поколение'], revision: first.revision } });
  assert.equal(edited.status, 200);
  assert.equal(edited.value.revision, 2);
  await app.stop();
  await app.start();
  assert.deepEqual((await app.request(API)).value.tournaments, list);
  assert.deepEqual((await app.request(TEAMS)).value.teams, [edited.value, ...teams.slice(1)]);
  assert.deepEqual((await app.request(`${API}/${list[0].id}`)).value, cup);
});

test('организатор создаёт и обновляет отдельную команду без изменения снимка турнира', async (t) => {
  const app = await fixture(t);
  const data = { name: 'Команда «Весна»', city: 'Брест', sport: 'Пляжный волейбол', players: ['Люмен', 'Янтарь'] };
  const created = await app.request(TEAMS, { body: data });
  assert.equal(created.status, 201);
  assert.match(created.value.id, /^[A-Za-z0-9_-]{8}$/);
  assert.deepEqual(created.value, { id: created.value.id, ...data, revision: 1 });
  assert.deepEqual((await app.request(TEAMS)).value.teams, [created.value]);

  const tournament = await app.create({ participants: [created.value.name, 'Другая команда'] });
  const updated = await app.request(`${TEAMS}/${created.value.id}`, { body: { name: 'Весна 2', players: [], revision: 1 } });
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.value, { id: created.value.id, name: 'Весна 2', city: '', sport: '', players: [], revision: 2 });
  assert.deepEqual((await app.request(`${API}/${tournament.id}`)).value, tournament);
  assert.equal((await app.request(`${TEAMS}/${created.value.id}`, { body: { ...data, revision: 1 } })).status, 409);
  assert.equal((await app.request(`${TEAMS}/NoTeam00`, { body: { ...data, revision: 1 } })).status, 404);
});

test('каталог защищён от повторов имён, некорректного состава и записи другими ролями', async (t) => {
  const app = await fixture(t);
  const tournament = await app.create();
  const created = await app.request(TEAMS, { body: { name: 'СЕ́ВЕР', players: [], city: '', sport: '' } });
  assert.equal(created.status, 201);
  const destination = `${TEAMS}/${created.value.id}`;
  assert.equal((await app.request(TEAMS, { body: { name: '  се́вер  ', players: [] } })).status, 409);
  const another = await app.request(TEAMS, { body: { name: 'Аврора', players: ['Тайга'] } });
  assert.equal(another.status, 201);
  assert.equal((await app.request(destination, { body: { name: 'аврора', players: [], revision: 1 } })).status, 409);

  for (const body of [
    { name: '', players: [] }, { name: 'А'.repeat(81), players: [] }, { name: 'Рубеж', players: ['Ритм', ' ритм '] },
    { name: 'Рубеж', players: ['   '] }, { name: 'Рубеж', players: ['Я'.repeat(81)] },
    { name: 'Рубеж', players: Array.from({ length: 41 }, (_, index) => `Игрок ${index}`) },
    { name: 'Рубеж', players: 'Список' }, { name: 'Рубеж', players: [], city: null },
  ]) {
    const response = await app.request(TEAMS, { body });
    assert.equal(response.status, 400);
    assert.equal(typeof response.value.error, 'string');
  }

  for (const headers of [VIEWER, judge(tournament.judgeKey), { Origin: 'https://other.example' }]) {
    assert.equal((await app.request(TEAMS, { headers })).status, 403);
    assert.equal((await app.request(TEAMS, { headers, body: { name: 'Рубеж', players: [] } })).status, 403);
    assert.equal((await app.request(destination, { headers, body: { name: 'Рубеж', players: [], revision: 1 } })).status, 403);
  }
  assert.deepEqual((await app.request(TEAMS)).value.teams, [created.value, another.value]);
});

test('автоматический проход наполняет следующий раунд, а финал определяет чемпиона', async (t) => {
  const app = await fixture(t);
  let tournament = await app.create({ participants: DEFAULT_DATA.participants.slice(0, 3) });
  assert.deepEqual(tournament.matches.map(({ id, a, b, status }) => [id, a, b, status]), [
    [1, 1, null, 'bye'], [2, 2, 3, 'ready'], [3, 1, null, 'waiting'],
  ]);
  assert.equal((await app.change(tournament, 1, 'finish', { scoreA: 3, scoreB: 0 })).status, 400);
  tournament = await app.match(tournament, 2, 'finish', { scoreA: 0, scoreB: 1 });
  assert.deepEqual([tournament.matches[2].a, tournament.matches[2].b, tournament.matches[2].status], [1, 3, 'ready']);
  tournament = await app.match(tournament, 3, 'finish', { scoreA: 10, scoreB: 2 });
  assert.deepEqual([tournament.status, tournament.champion], ['finished', 1]);
  const [listItem] = (await app.request(API)).value.tournaments;
  assert.deepEqual([listItem.completedCount, listItem.matchCount, listItem.champion], [2, 2, 1]);
});

test('preview не меняет данные, смена победителя сбрасывает только зависимую цепочку', async (t) => {
  const app = await fixture(t);
  let tournament = await app.create();
  tournament = await app.match(tournament, 5, 'schedule', { court: 'Корт 2', time: '13:00' });
  tournament = await app.finishAll(tournament);
  assert.equal(tournament.champion, 1);
  const path = `${API}/${tournament.id}`;
  const preview = await app.match(tournament, 1, 'preview', { scoreA: 1, scoreB: 3 });
  assert.deepEqual(preview, { affected: [5, 7], winnerChanged: true });
  assert.deepEqual((await app.request(path)).value, tournament);

  const updated = await app.match(tournament, 1, 'correct', { scoreA: 1, scoreB: 3, reason: 'Сверка с протоколом судьи' });
  assert.equal(updated.revision, tournament.revision + 1);
  assert.equal(updated.champion, null);
  assert.equal(updated.status, 'active');
  assert.deepEqual(updated.matches[4], {
    id: 5, round: 2, position: 1, a: 8, b: 4, scoreA: null, scoreB: null, winner: null, status: 'ready', court: 'Корт 2', time: '13:00',
  });
  assert.deepEqual(updated.matches[5], tournament.matches[5]);
  assert.deepEqual([updated.matches[6].a, updated.matches[6].b, updated.matches[6].scoreA, updated.matches[6].status], [null, 2, null, 'waiting']);
  assert.equal(updated.events.length, tournament.events.length + 1);
  assert.equal(updated.events[0].action, 'correct');
  assert.match(updated.events[0].detail, /Сверка с протоколом судьи.+№5, №7/u);
});

test('исправление с тем же победителем сохраняет последующие результаты и чемпиона', async (t) => {
  const app = await fixture(t);
  const tournament = await app.finishAll(await app.create());
  assert.deepEqual(await app.match(tournament, 1, 'preview', { scoreA: 3, scoreB: 2 }), { affected: [], winnerChanged: false });
  const updated = await app.match(tournament, 1, 'correct', { scoreA: 3, scoreB: 2, reason: 'Уточнён счёт' });
  assert.deepEqual(updated.matches.slice(1), tournament.matches.slice(1));
  assert.equal(updated.matches[0].scoreB, 2);
  assert.equal(updated.champion, tournament.champion);
  assert.equal(updated.status, 'finished');
});

test('замена участника обнуляет текущий матч, а исправление финала меняет чемпиона', async (t) => {
  const app = await fixture(t);
  let tournament = await app.create({ participants: DEFAULT_DATA.participants.slice(0, 4) });
  tournament = await app.match(tournament, 1, 'finish', { scoreA: 3, scoreB: 1 });
  tournament = await app.match(tournament, 2, 'finish', { scoreA: 3, scoreB: 1 });
  tournament = await app.match(tournament, 3, 'score', { scoreA: 2, scoreB: 2 });
  const preview = await app.match(tournament, 1, 'preview', { scoreA: 1, scoreB: 3 });
  assert.deepEqual(preview, { affected: [3], winnerChanged: true });

  tournament = await app.match(tournament, 1, 'correct', { scoreA: 1, scoreB: 3, reason: 'Замена результата первого матча' });
  const final = tournament.matches[2];
  assert.deepEqual([final.a, final.b, final.status, final.scoreA, final.scoreB], [4, 2, 'ready', null, null]);

  tournament = await app.match(tournament, 3, 'finish', { scoreA: 3, scoreB: 2 });
  assert.equal(tournament.champion, 4);
  assert.deepEqual(await app.match(tournament, 3, 'preview', { scoreA: 2, scoreB: 3 }), { affected: [], winnerChanged: true });
  const corrected = await app.match(tournament, 3, 'correct', { scoreA: 2, scoreB: 3, reason: 'Уточнён результат финала' });
  assert.deepEqual([corrected.champion, corrected.status], [2, 'finished']);
  assert.deepEqual(corrected.matches.slice(0, 2), tournament.matches.slice(0, 2));
});

test('ошибка при записи журнала откатывает результат, сетку и ревизию', async (t) => {
  const app = await fixture(t);
  const tournament = await app.finishAll(await app.create());
  const db = new DatabaseSync(app.dataPath);
  try {
    db.exec(`
      CREATE TRIGGER reject_test_correction BEFORE INSERT ON events WHEN NEW.action = 'correct'
      BEGIN SELECT RAISE(ABORT, 'сбой записи журнала'); END;
    `);
  } finally {
    db.close();
  }
  const response = await app.change(tournament, 1, 'correct', { scoreA: 0, scoreB: 3, reason: 'Сверка счёта' });
  assert.deepEqual(response.value, { error: 'Ошибка сервера. Повторите действие.' });
  assert.equal(response.status, 500);
  assert.match(app.errors[0].message, /сбой записи журнала/);
  assert.deepEqual((await app.request(`${API}/${tournament.id}`)).value, tournament);
});

test('одновременные устаревающие записи не затирают первое обновление', async (t) => {
  const app = await fixture(t);
  const tournament = await app.create();
  const [first, second] = await Promise.all([
    app.change(tournament, 1, 'score', { scoreA: 3, scoreB: 1 }),
    app.change(tournament, 2, 'score', { scoreA: 1, scoreB: 2 }),
  ]);
  assert.deepEqual([first.status, second.status].sort(), [200, 409]);
  const accepted = first.status === 200 ? first.value : second.value;
  const saved = (await app.request(`${API}/${tournament.id}`)).value;
  assert.equal(saved.revision, tournament.revision + 1);
  assert.equal(saved.matches.filter(({ status }) => status === 'live').length, 1);
  assert.deepEqual(saved, accepted);
});

test('судейский ключ ограничен турниром и перестаёт действовать после обновления', async (t) => {
  const app = await fixture(t);
  let cup = await app.create({ public: false });
  const another = await app.create({ name: 'Другой турнир' });
  const access = judge(cup.judgeKey);
  const path = `${API}/${cup.id}`;

  const judgeList = (await app.request(API, { headers: access })).value.tournaments;
  assert.deepEqual(judgeList.map(({ id }) => id), [cup.id]);
  assert.equal(judgeList[0].judgeKey, undefined);
  assert.equal((await app.request(`${API}/${another.id}`, { headers: access })).status, 403);
  assert.equal((await app.request(path, { headers: { 'X-Role': 'judge' } })).status, 401);
  assert.equal((await app.request(`${path}/export.csv`, { headers: access })).status, 403);

  const updated = await app.match(cup, 1, 'score', { scoreA: 1, scoreB: 1 }, access);
  assert.equal(updated.role, 'judge');
  assert.equal(updated.events, undefined);
  assert.equal(updated.judgeKey, undefined);
  const scheduled = await app.match(updated, 1, 'schedule', { court: 'Корт 1', time: '13:30' }, access);
  const finished = await app.match(scheduled, 1, 'finish', { scoreA: 3, scoreB: 1 }, access);
  assert.equal((await app.change(finished, 1, 'preview', { scoreA: 1, scoreB: 3 }, access)).status, 403);
  assert.equal((await app.change(finished, 1, 'correct', { scoreA: 1, scoreB: 3, reason: 'Проверка' }, access)).status, 403);
  const changes = { revision: finished.revision, public: true, rotateJudge: true };
  assert.equal((await app.request(`${path}/settings`, { body: changes, headers: access })).status, 403);
  cup = (await app.request(`${path}/settings`, { body: changes })).value;
  assert.equal(cup.public, true);
  assert.equal(cup.revision, finished.revision + 1);
  assert.equal((await app.request(path, { headers: access })).status, 403);
  assert.equal((await app.request(path, { headers: judge(cup.judgeKey) })).status, 200);
});

test('зритель видит только опубликованное табло и не может менять данные', async (t) => {
  const app = await fixture(t);
  const visible = await app.create();
  const hidden = await app.create({ public: false });
  const list = (await app.request(API, { headers: VIEWER })).value.tournaments;
  assert.deepEqual(list.map(({ id }) => id), [visible.id]);
  assert.equal(list[0].judgeKey, undefined);
  const viewer = (await app.request(`${API}/${visible.id}`, { headers: VIEWER })).value;
  assert.equal(viewer.role, 'viewer');
  assert.equal(viewer.events, undefined);
  assert.equal(viewer.judgeKey, undefined);
  assert.equal((await app.request(`${API}/${hidden.id}`, { headers: VIEWER })).status, 404);
  assert.equal((await app.request(`${API}/${hidden.id}/export.csv`, { headers: VIEWER })).status, 403);
  assert.equal((await app.change(visible, 1, 'score', { scoreA: 3, scoreB: 1 }, VIEWER)).status, 403);
  assert.equal((await app.request(API, { headers: VIEWER, body: DEFAULT_DATA })).status, 403);
});

test('ввод, тайминг и ничья проверяются сервером', async (t) => {
  const app = await fixture(t);
  for (const overrides of [
    { date: '2026-02-31' }, { participants: ['   ', 'Второй'] }, { participants: [' Первый ', 'ПЕРВЫЙ'] },
    { participants: ['Один'] }, { participants: Array.from({ length: 65 }, (_, i) => `Игрок ${i}`) }, { public: 'true' },
  ]) {
    const response = await app.request(API, { body: { ...DEFAULT_DATA, ...overrides } });
    assert.equal(response.status, 400);
    assert.equal(typeof response.value.error, 'string');
  }
  assert.deepEqual((await app.request(API)).value, { tournaments: [] });
  const tournament = await app.create();
  const current = await app.match(tournament, 1, 'score', { scoreA: 999, scoreB: 999 });
  for (const [action, fields] of [
    ['finish', { scoreA: 1, scoreB: 1 }], ['score', { scoreA: '3', scoreB: 1 }], ['score', { scoreA: -1, scoreB: 2 }],
    ['finish', { scoreA: 1000, scoreB: 0 }], ['schedule', { court: 'Корт 1', time: '23:60' }],
    ['preview', { scoreA: 1, scoreB: 3 }],
  ]) {
    assert.equal((await app.change(current, 1, action, fields)).status, 400);
  }
  const finished = await app.match(current, 1, 'finish', { scoreA: 2, scoreB: 1 });
  assert.equal((await app.change(finished, 1, 'correct', { scoreA: 1, scoreB: 3, reason: '   ' })).status, 400);
  assert.deepEqual((await app.request(`${API}/${finished.id}`)).value, finished);
});

test('организаторский HTTP-интерфейс отклоняет операции из сторонней страницы', async (t) => {
  const app = await fixture(t);
  const tournament = await app.create();
  const badOrigin = { Origin: 'https://other.example' };
  assert.equal((await app.request(API, { headers: badOrigin })).status, 403);
  assert.equal((await app.change(tournament, 1, 'score', { scoreA: 2, scoreB: 0 }, badOrigin)).status, 403);
  assert.equal((await app.change(tournament, 1, 'score', { scoreA: 2, scoreB: 0 }, { ...judge(tournament.judgeKey), ...badOrigin })).status, 403);
  const formType = { 'Content-Type': 'application/x-www-form-urlencoded' };
  assert.equal((await app.request(API, { body: DEFAULT_DATA, headers: formType })).status, 415);
  assert.deepEqual((await app.request(`${API}/${tournament.id}`)).value, tournament);
});

test('CSV содержит протокол в UTF-8, русский текст, разделители и экранированные поля', async (t) => {
  const app = await fixture(t);
  let tournament = await app.create({ participants: ['=Вектор', 'Темп; «Спорт»'], name: 'Кубок "Команд"' });
  tournament = await app.match(tournament, 1, 'finish', { scoreA: 0, scoreB: 2 });
  const response = await app.request(`${API}/${tournament.id}/export.csv`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'text/csv; charset=utf-8');
  assert.match(response.headers.get('content-disposition'), /^attachment; filename="tournament-/);
  assert.match(response.value, /"Кубок ""Команд"""/u);
  assert.match(response.value, /"'=Вектор";"Темп; «Спорт»";"0";"2";"Темп; «Спорт»"/u);
  assert.equal(response.value.split('\r\n').length, 3);
});

test('сервер отдаёт файлы приложения из public и ограничивает типы ресурсов', async (t) => {
  const app = await fixture(t);
  await mkdir(app.publicPath);
  await writeFile(join(app.publicPath, 'index.html'), '<h1>2much competition</h1>');
  await writeFile(join(app.publicPath, 'cover.png'), Buffer.from([137, 80, 78, 71]));
  await writeFile(join(app.publicPath, 'icon.svg'), '<svg/>');
  await writeFile(join(app.publicPath, 'font.woff2'), 'wOF2');
  await writeFile(join(app.publicPath, 'notes.txt'), 'Материалы');
  await writeFile(join(app.directory, 'outside.js'), 'console.log(42)');

  const page = await app.request('/');
  assert.equal(page.status, 200);
  assert.match(page.value, /2much competition/);
  assert.equal((await app.request('/cover.png', { method: 'HEAD' })).headers.get('content-type'), 'image/png');
  assert.equal((await app.request('/icon.svg')).headers.get('content-type'), 'image/svg+xml');
  assert.equal((await app.request('/font.woff2')).headers.get('content-type'), 'font/woff2');
  assert.equal((await app.request('/notes.txt')).status, 404);
  assert.equal((await app.request('/outside.js')).status, 404);
  assert.equal((await app.request('/data/competition.sqlite')).status, 404);
});
