'use strict';

const { mkdirSync } = require('node:fs');
const { dirname } = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function openDatabase(filename) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);

  try {
    db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 3000;
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS tournaments (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        sport TEXT NOT NULL,
        venue TEXT NOT NULL,
        date TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('active', 'finished')),
        revision INTEGER NOT NULL CHECK (revision >= 1),
        public INTEGER NOT NULL CHECK (public IN (0, 1)),
        judge_key TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL
      ) STRICT;

      CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
        name_key TEXT NOT NULL UNIQUE,
        city TEXT NOT NULL DEFAULT '' CHECK (length(city) <= 80),
        sport TEXT NOT NULL DEFAULT '' CHECK (length(sport) <= 80),
        players TEXT NOT NULL CHECK (CASE WHEN json_valid(players) THEN json_type(players) = 'array' AND json_array_length(players) <= 40 ELSE 0 END),
        revision INTEGER NOT NULL CHECK (revision >= 1)
      ) STRICT;

      CREATE TABLE IF NOT EXISTS participants (
        tournament_id TEXT NOT NULL REFERENCES tournaments(id),
        id INTEGER NOT NULL CHECK (id BETWEEN 1 AND 64),
        name TEXT NOT NULL,
        seed INTEGER NOT NULL CHECK (seed BETWEEN 1 AND 64),
        PRIMARY KEY (tournament_id, id),
        UNIQUE (tournament_id, seed),
        UNIQUE (tournament_id, name)
      ) STRICT;

      CREATE TABLE IF NOT EXISTS matches (
        tournament_id TEXT NOT NULL REFERENCES tournaments(id),
        id INTEGER NOT NULL CHECK (id BETWEEN 1 AND 63),
        round INTEGER NOT NULL CHECK (round BETWEEN 1 AND 6),
        position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 32),
        a INTEGER,
        b INTEGER,
        score_a INTEGER CHECK (score_a BETWEEN 0 AND 999),
        score_b INTEGER CHECK (score_b BETWEEN 0 AND 999),
        winner INTEGER,
        status TEXT NOT NULL CHECK (status IN ('waiting', 'ready', 'live', 'finished', 'bye')),
        court TEXT NOT NULL DEFAULT '',
        time TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (tournament_id, id),
        UNIQUE (tournament_id, round, position),
        FOREIGN KEY (tournament_id, a) REFERENCES participants(tournament_id, id),
        FOREIGN KEY (tournament_id, b) REFERENCES participants(tournament_id, id),
        FOREIGN KEY (tournament_id, winner) REFERENCES participants(tournament_id, id),
        CHECK (a IS NULL OR b IS NULL OR a <> b),
        CHECK ((status = 'waiting' AND (a IS NULL OR b IS NULL) AND winner IS NULL AND score_a IS NULL AND score_b IS NULL)
          OR (status = 'ready' AND a IS NOT NULL AND b IS NOT NULL AND winner IS NULL AND score_a IS NULL AND score_b IS NULL)
          OR (status = 'live' AND a IS NOT NULL AND b IS NOT NULL AND winner IS NULL AND score_a IS NOT NULL AND score_b IS NOT NULL)
          OR (status = 'finished' AND a IS NOT NULL AND b IS NOT NULL AND winner IS NOT NULL AND score_a IS NOT NULL AND score_b IS NOT NULL
            AND ((winner = a AND score_a > score_b) OR (winner = b AND score_b > score_a)))
          OR (status = 'bye' AND round = 1 AND winner IS NOT NULL AND score_a IS NULL AND score_b IS NULL
            AND ((a IS NOT NULL AND b IS NULL AND winner = a) OR (b IS NOT NULL AND a IS NULL AND winner = b))))
      ) STRICT;

      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY,
        tournament_id TEXT NOT NULL REFERENCES tournaments(id),
        at TEXT NOT NULL,
        actor TEXT NOT NULL CHECK (actor IN ('admin', 'judge')),
        action TEXT NOT NULL CHECK (action IN ('create', 'schedule', 'score', 'finish', 'correct', 'settings')),
        detail TEXT NOT NULL
      ) STRICT;

      CREATE INDEX IF NOT EXISTS events_by_tournament ON events(tournament_id, id DESC);
    `);
  } catch (error) {
    db.close();
    throw error;
  }

  return db;
}

function inTransaction(db, work, write = false) {
  db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

module.exports = { openDatabase, inTransaction };
