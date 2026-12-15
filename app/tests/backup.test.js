'use strict';

const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { mkdtemp, readFile, readdir, rm, stat, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const { promisify } = require('node:util');
const { copySnapshot } = require('../backup');
const { openDatabase } = require('../lib/database');
const { createTournamentStore } = require('../lib/tournaments');
const { createTeamStore } = require('../lib/teams');

const runCommand = promisify(execFile);
const backupScript = join(__dirname, '..', 'backup.js');
const admin = { role: 'admin' };

async function temporaryDirectory(t) {
  const directory = await mkdtemp(join(tmpdir(), '2much-backup-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('резервная копия действующей WAL-базы восстанавливает турнир, финал и журнал в новый файл', async (t) => {
  const directory = await temporaryDirectory(t);
  const livePath = join(directory, 'турнир на площадке.sqlite');
  const copyPath = join(directory, 'резервная копия.sqlite');
  const restorePath = join(directory, 'проверочное восстановление.sqlite');
  const active = openDatabase(livePath);

  try {
    const store = createTournamentStore(active, false);
    const teams = createTeamStore(active, false);
    const team = teams.create({ name: 'Искра', city: 'Минск', sport: 'Бадминтон', players: ['Луч', 'Свет'] });
    let tournament = store.create({
      name: 'Пробный кубок', sport: 'Бадминтон', venue: 'Зал 2', date: '2026-12-17',
      participants: ['Искра', 'Метеор', 'Темп', 'Пульс'], public: true,
    }, admin);
    const change = (current, id, fields) => store.update(current.id, id, { revision: current.revision, ...fields }, admin);
    tournament = change(tournament, 3, { action: 'schedule', court: 'Корт 2', time: '17:40' });
    tournament = change(tournament, 1, { action: 'finish', scoreA: 3, scoreB: 1 });
    tournament = change(tournament, 2, { action: 'finish', scoreA: 1, scoreB: 3 });
    tournament = change(tournament, 3, { action: 'finish', scoreA: 2, scoreB: 3 });
    assert.equal(tournament.revision, 5);
    assert.equal(tournament.champion, 3);
    assert.ok((await stat(livePath + '-wal')).size > 0);

    const copied = await runCommand(process.execPath, [backupScript, 'create', copyPath, livePath], { windowsHide: true });
    assert.match(copied.stdout, /integrity_check = ok, foreign_key_check = ok/);
    assert.match(copied.stdout, /Турниры — 1, участники — 4, матчи — 3, события — 5, команды каталога — 1/);
    await assert.rejects(stat(copyPath + '-wal'), { code: 'ENOENT' });
    await assert.rejects(stat(copyPath + '-shm'), { code: 'ENOENT' });
    const copyBeforeRestore = await readFile(copyPath);

    const changed = change(tournament, 3, { action: 'correct', scoreA: 3, scoreB: 0, reason: 'Записано после снимка' });
    assert.deepEqual([changed.revision, changed.champion], [6, 1]);

    const restored = await runCommand(process.execPath, [backupScript, 'restore-check', copyPath, restorePath], { windowsHide: true });
    assert.match(restored.stdout, /integrity_check = ok, foreign_key_check = ok/);
    assert.match(restored.stdout, /Турниры — 1, участники — 4, матчи — 3, события — 5, команды каталога — 1/);
    await assert.rejects(stat(restorePath + '-wal'), { code: 'ENOENT' });
    await assert.rejects(stat(restorePath + '-shm'), { code: 'ENOENT' });
    assert.deepEqual(await readFile(copyPath), copyBeforeRestore);

    const restoredDb = openDatabase(restorePath);
    try {
      const restoredStore = createTournamentStore(restoredDb, false);
      assert.deepEqual(restoredStore.get(tournament.id, admin), tournament);
      assert.equal(restoredStore.get(tournament.id, admin).participants.find(({ id }) => id === tournament.champion).name, 'Темп');
      assert.deepEqual(createTeamStore(restoredDb, false).list(), [team]);
    } finally {
      restoredDb.close();
    }
    assert.deepEqual(store.get(tournament.id, admin), changed);
    assert.ok((await readdir(directory)).every((name) => !name.startsWith('.competition-backup-')));
  } finally {
    active.close();
  }
});

test('копирование сохраняет существующие назначения, исходный файл и SQLite sidecar', async (t) => {
  const directory = await temporaryDirectory(t);
  const livePath = join(directory, 'live.sqlite');
  const existingPath = join(directory, 'already-exists.sqlite');
  const newPath = join(directory, 'new.sqlite');
  const marker = 'файл под защитой';
  const active = openDatabase(livePath);
  try {
    await writeFile(existingPath, marker);
    await writeFile(newPath + '-wal', marker);
    await assert.rejects(copySnapshot(livePath, existingPath), /Путь назначения уже занят/);
    await assert.rejects(copySnapshot(livePath, livePath), /Путь назначения уже занят/);
    await assert.rejects(copySnapshot(livePath, newPath), /Путь назначения уже занят/);
    assert.equal(await readFile(existingPath, 'utf8'), marker);
    assert.equal(await readFile(newPath + '-wal', 'utf8'), marker);
    await assert.rejects(stat(newPath), { code: 'ENOENT' });
    assert.equal(active.prepare('SELECT COUNT(*) AS count FROM tournaments').get().count, 0);
  } finally {
    active.close();
  }
});

test('копирование отклоняет постороннюю SQLite и не оставляет итогового файла', async (t) => {
  const directory = await temporaryDirectory(t);
  const source = join(directory, 'other.sqlite');
  const restore = join(directory, 'unverified.sqlite');
  const db = new DatabaseSync(source);
  try {
    db.exec('CREATE TABLE other (id INTEGER PRIMARY KEY) STRICT');
  } finally {
    db.close();
  }
  await assert.rejects(copySnapshot(source, restore), /отсутствуют таблицы 2much competition/);
  assert.deepEqual(await readdir(directory), ['other.sqlite']);
});
