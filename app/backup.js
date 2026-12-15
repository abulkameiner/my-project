'use strict';

const { constants } = require('node:fs');
const { copyFile, lstat, mkdtemp, rmdir, stat, unlink } = require('node:fs/promises');
const { dirname, join, resolve } = require('node:path');
const { DatabaseSync, backup } = require('node:sqlite');

const LIVE_DATABASE = join(__dirname, 'data', 'competition.sqlite');
const TOURNAMENT_TABLES = ['tournaments', 'participants', 'matches', 'events'];
const COPY_FILES = ['', '-wal', '-shm', '-journal'];

async function ensureNewPath(filename) {
  for (const suffix of COPY_FILES) {
    const candidate = filename + suffix;
    try {
      await lstat(candidate);
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    throw new Error(`Путь назначения уже занят: ${candidate}`);
  }
}

async function withStagingDirectory(parent, work) {
  const directory = await mkdtemp(join(parent, '.competition-backup-'));
  const stagedFile = join(directory, 'snapshot.sqlite');
  try {
    return await work(stagedFile);
  } finally {
    for (const suffix of COPY_FILES) {
      try {
        await unlink(stagedFile + suffix);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
    await rmdir(directory);
  }
}

function verifySnapshot(filename) {
  const db = new DatabaseSync(filename, { readOnly: true });
  try {
    const integrity = db.prepare('PRAGMA integrity_check').all();
    if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok') {
      throw new Error('Проверка целостности SQLite обнаружила ошибки.');
    }
    const tableNames = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all().map(({ name }) => name));
    const { user_version: version } = db.prepare('PRAGMA user_version').get();
    if (TOURNAMENT_TABLES.some((table) => !tableNames.has(table)) || (version >= 2 && !tableNames.has('teams'))) {
      throw new Error('В источнике отсутствуют таблицы 2much competition.');
    }
    if (db.prepare('PRAGMA foreign_key_check').get()) {
      throw new Error('Проверка связей SQLite обнаружила ошибки.');
    }
    const counts = Object.fromEntries(TOURNAMENT_TABLES.map((table) => [table, db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count]));
    counts.teams = tableNames.has('teams') ? db.prepare('SELECT COUNT(*) AS count FROM teams').get().count : 0;
    return counts;
  } finally {
    db.close();
  }
}

function makeStandalone(filename) {
  const db = new DatabaseSync(filename);
  try {
    if (db.prepare('PRAGMA journal_mode = DELETE').get().journal_mode !== 'delete') {
      throw new Error('Не удалось подготовить копию SQLite для хранения в одном файле.');
    }
  } finally {
    db.close();
  }
}

async function copySnapshot(sourceFilename, destinationFilename) {
  const sourcePath = resolve(sourceFilename);
  const destinationPath = resolve(destinationFilename);
  await ensureNewPath(destinationPath);
  const sourceInfo = await stat(sourcePath);
  if (!sourceInfo.isFile()) throw new Error('Укажите файл базы SQLite.');

  return withStagingDirectory(dirname(destinationPath), async (stagedFile) => {
    const source = new DatabaseSync(sourcePath, { readOnly: true });
    try {
      source.exec('PRAGMA busy_timeout = 3000');
      await backup(source, stagedFile, { rate: 128 });
    } finally {
      source.close();
    }

    makeStandalone(stagedFile);
    verifySnapshot(stagedFile);
    await ensureNewPath(destinationPath);
    await copyFile(stagedFile, destinationPath, constants.COPYFILE_EXCL);
    return { destinationPath, counts: verifySnapshot(destinationPath) };
  });
}

async function main(args) {
  const [command, first, second] = args;
  let source;
  let destination;
  let completed;
  if (command === 'create' && first && args.length <= 3) {
    source = second ?? LIVE_DATABASE;
    destination = first;
    completed = 'Создана резервная копия';
  } else if (command === 'restore-check' && first && second && args.length === 3) {
    source = first;
    destination = second;
    completed = 'Создан проверочный экземпляр';
  } else {
    throw new Error([
      'Команды резервного копирования:',
      '  node backup.js create <новая-копия.sqlite> [исходная-база.sqlite]',
      '  node backup.js restore-check <копия.sqlite> <новый-проверочный-файл.sqlite>',
    ].join('\n'));
  }

  const { destinationPath, counts } = await copySnapshot(source, destination);
  console.log(`${completed} · ${destinationPath}`);
  console.log('Проверки SQLite · integrity_check = ok, foreign_key_check = ok');
  console.log(`Турниры — ${counts.tournaments}, участники — ${counts.participants}, матчи — ${counts.matches}, события — ${counts.events}, команды каталога — ${counts.teams}`);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`Ошибка. ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { copySnapshot };
