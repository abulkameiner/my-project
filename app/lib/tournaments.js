'use strict';

const { randomBytes, timingSafeEqual } = require('node:crypto');
const { inTransaction } = require('./database');
const { createBracket, advanceWinner } = require('./bracket');
const { requireAdmin } = require('./access');
const demoTournaments = require('./demo');
const {
  RequestError, allowedFields, fixedText, newTournament, expectRevision, validateScores, validateSchedule,
} = require('./validation');

const MATCH_ACTIONS = ['score', 'finish', 'preview', 'correct', 'schedule'];

function prepareQueries(db) {
  return {
    list: db.prepare(`
      SELECT id, name, sport, venue, date, status, revision, public, judge_key,
        (SELECT COUNT(*) FROM participants p WHERE p.tournament_id = t.id) AS participantCount,
        (SELECT COUNT(*) FROM matches m WHERE m.tournament_id = t.id AND m.status = 'finished') AS completedCount,
        (SELECT COUNT(*) FROM matches m WHERE m.tournament_id = t.id AND m.status <> 'bye') AS matchCount,
        (SELECT winner FROM matches m WHERE m.tournament_id = t.id ORDER BY m.id DESC LIMIT 1) AS champion,
        (SELECT json_group_array(json_object(
            'id', m.id, 'round', m.round, 'court', m.court, 'time', m.time,
            'a', a.name, 'b', b.name, 'seedA', a.seed, 'seedB', b.seed,
            'scoreA', m.score_a, 'scoreB', m.score_b
          ) ORDER BY m.id)
          FROM matches m
          JOIN participants a ON a.tournament_id = m.tournament_id AND a.id = m.a
          JOIN participants b ON b.tournament_id = m.tournament_id AND b.id = m.b
          WHERE m.tournament_id = t.id AND m.status = 'live') AS live
      FROM tournaments t
      WHERE ? = 'admin' OR (? = 'viewer' AND public = 1) OR (? = 'judge' AND judge_key = ?)
      ORDER BY rowid
    `),
    tournament: db.prepare('SELECT * FROM tournaments WHERE id = ?'),
    participants: db.prepare('SELECT id, name, seed FROM participants WHERE tournament_id = ? ORDER BY seed'),
    matches: db.prepare(`
      SELECT id, round, position, a, b, score_a AS scoreA, score_b AS scoreB, winner, status, court, time
      FROM matches WHERE tournament_id = ? ORDER BY id
    `),
    events: db.prepare('SELECT id, at, actor, action, detail FROM events WHERE tournament_id = ? ORDER BY id DESC'),
    insertTournament: db.prepare(`
      INSERT INTO tournaments (id, name, sport, venue, date, status, revision, public, judge_key, created_at)
      VALUES (?, ?, ?, ?, ?, 'active', 1, ?, ?, ?)
    `),
    insertParticipant: db.prepare('INSERT INTO participants (tournament_id, id, name, seed) VALUES (?, ?, ?, ?)'),
    insertMatch: db.prepare(`
      INSERT INTO matches (tournament_id, id, round, position, a, b, winner, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `),
    updateMatch: db.prepare(`
      UPDATE matches SET a = ?, b = ?, score_a = ?, score_b = ?, winner = ?, status = ?, court = ?, time = ?
      WHERE tournament_id = ? AND id = ?
    `),
    updateStatus: db.prepare('UPDATE tournaments SET status = ?, revision = revision + 1 WHERE id = ?'),
    updateSettings: db.prepare('UPDATE tournaments SET public = ?, judge_key = ?, revision = revision + 1 WHERE id = ?'),
    insertEvent: db.prepare('INSERT INTO events (tournament_id, at, actor, action, detail) VALUES (?, ?, ?, ?, ?)'),
  };
}

function tournamentInfo(row, access) {
  const { id, name, sport, venue, date, status, revision } = row;
  const info = { id, name, sport, venue, date, status, revision, public: Boolean(row.public) };
  if (access.role === 'admin') info.judgeKey = row.judge_key;
  return info;
}

function checkRevision(tournament, revision) {
  expectRevision(revision);
  if (tournament.revision !== revision) {
    throw new RequestError(409, 'Турнир уже изменился. Обновите сетку и повторите действие.');
  }
}

function judgeKey() {
  return randomBytes(24).toString('base64url');
}

function createTournamentStore(db, seedDemo) {
  const queries = prepareQueries(db);

  function findTournament(id, access) {
    const row = queries.tournament.get(id);
    if (!row || (access.role === 'viewer' && !row.public)) {
      throw new RequestError(404, 'Турнир не найден.');
    }
    if (access.role === 'judge' && !timingSafeEqual(Buffer.from(row.judge_key), Buffer.from(access.key))) {
      throw new RequestError(403, 'Ключ судьи для этого турнира недействителен.');
    }
    return row;
  }

  function details(row, access, matches = queries.matches.all(row.id)) {
    const tournament = {
      ...tournamentInfo(row, access),
      role: access.role,
      participants: queries.participants.all(row.id),
      matches,
      champion: matches.at(-1).winner,
    };
    if (access.role === 'admin') tournament.events = queries.events.all(row.id);
    return tournament;
  }

  function record(id, role, action, detail) {
    queries.insertEvent.run(id, new Date().toISOString(), role, action, detail);
  }

  function insertTournament(input) {
    const tournament = newTournament(input);
    let id;
    do {
      id = randomBytes(6).toString('base64url');
    } while (queries.tournament.get(id));

    queries.insertTournament.run(
      id, tournament.name, tournament.sport, tournament.venue, tournament.date,
      Number(tournament.public), judgeKey(), new Date().toISOString(),
    );
    for (const [index, name] of tournament.participants.entries()) {
      queries.insertParticipant.run(id, index + 1, name, index + 1);
    }
    for (const match of createBracket(tournament.participants.length)) {
      queries.insertMatch.run(id, match.id, match.round, match.position, match.a, match.b, match.winner, match.status);
    }
    record(id, 'admin', 'create', `Создан турнир «${tournament.name}». Участников — ${tournament.participants.length}.`);
    return id;
  }

  function saveMatch(id, match) {
    queries.updateMatch.run(
      match.a, match.b, match.scoreA, match.scoreB, match.winner, match.status, match.court, match.time, id, match.id,
    );
  }

  function changeMatch(row, matchId, input, access) {
    allowedFields(input, 'revision', 'action', 'scoreA', 'scoreB', 'court', 'time', 'reason');
    const { action, scoreA, scoreB } = input;
    if (!MATCH_ACTIONS.includes(action)) throw new RequestError(400, 'Неизвестное действие с матчем.');
    if (access.role === 'viewer') throw new RequestError(403, 'Зрителю доступен просмотр табло.');
    if (action === 'correct' || action === 'preview') requireAdmin(access);
    checkRevision(row, input.revision);

    const matches = queries.matches.all(row.id);
    const match = matches[matchId - 1];
    if (!match) throw new RequestError(404, 'Матч не найден.');
    const label = `Матч №${match.id}`;

    if (action === 'schedule') {
      const { court, time } = validateSchedule(input);
      if (match.status === 'bye') throw new RequestError(400, 'Для автоматического прохода расписание не требуется.');
      match.court = court;
      match.time = time;
      const slots = [court, time].filter(Boolean).join(', ');
      saveMatch(row.id, match);
      queries.updateStatus.run(row.status, row.id);
      record(row.id, access.role, action, slots ? `${label} назначен на ${slots}.` : `Расписание матча №${match.id} очищено.`);
      return details(queries.tournament.get(row.id), access, matches);
    }

    const correction = action === 'correct' || action === 'preview';
    if (correction && match.status !== 'finished') {
      throw new RequestError(400, 'Исправлять можно только завершённый матч.');
    }
    if (!correction && match.status !== 'ready' && match.status !== 'live') {
      throw new RequestError(400, 'Счёт доступен для готового или текущего матча.');
    }
    validateScores(scoreA, scoreB, action === 'score');
    const reason = action === 'correct' ? fixedText(input.reason, 'Причина исправления', 500) : null;
    const previousScore = `${match.scoreA}:${match.scoreB}`;
    const previousWinner = match.winner;
    match.scoreA = scoreA;
    match.scoreB = scoreB;
    match.status = action === 'score' ? 'live' : 'finished';
    if (action !== 'score') match.winner = scoreA > scoreB ? match.a : match.b;

    const winnerChanged = previousWinner !== match.winner;
    const { updated, affected } = winnerChanged ? advanceWinner(matches, match) : { updated: [], affected: [] };
    if (action === 'preview') return { affected, winnerChanged };

    saveMatch(row.id, match);
    for (const dependent of updated) saveMatch(row.id, dependent);
    queries.updateStatus.run(matches.at(-1).status === 'finished' ? 'finished' : 'active', row.id);

    let detail = `${label} · ${scoreA}:${scoreB}.`;
    if (action === 'correct') {
      detail = `${label} · ${previousScore} → ${scoreA}:${scoreB}. Причина исправления — ${reason}.`;
      if (winnerChanged) detail += ' Победитель изменён.';
      if (affected.length) detail += ` Сброшен счёт матчей ${affected.map((id) => `№${id}`).join(', ')}.`;
    }
    record(row.id, access.role, action, detail);
    return details(queries.tournament.get(row.id), access, matches);
  }

  if (db.prepare('PRAGMA user_version').get().user_version === 0) {
    inTransaction(db, () => {
      if (db.prepare('PRAGMA user_version').get().user_version !== 0) return;
      if (seedDemo && !db.prepare('SELECT 1 FROM tournaments LIMIT 1').get()) {
        const admin = { role: 'admin' };
        const judge = { role: 'judge' };
        for (const { schedule, scores, ...data } of demoTournaments) {
          const id = insertTournament(data);
          for (const [matchId, court, time] of schedule) {
            const row = queries.tournament.get(id);
            changeMatch(row, matchId, { action: 'schedule', revision: row.revision, court, time }, admin);
          }
          for (const [matchId, scoreA, scoreB, action] of scores) {
            const row = queries.tournament.get(id);
            changeMatch(row, matchId, { action, revision: row.revision, scoreA, scoreB }, judge);
          }
        }
      }
      db.exec('PRAGMA user_version = 1');
    }, true);
  }

  return {
    list(access) {
      const rows = queries.list.all(access.role, access.role, access.role, access.key ?? '');
      return rows.map((row) => ({
        ...tournamentInfo(row, access),
        participantCount: row.participantCount,
        completedCount: row.completedCount,
        matchCount: row.matchCount,
        champion: row.champion,
        live: JSON.parse(row.live),
      }));
    },
    get(id, access) {
      return inTransaction(db, () => details(findTournament(id, access), access));
    },
    create(input, access) {
      requireAdmin(access);
      return inTransaction(db, () => details(queries.tournament.get(insertTournament(input)), access), true);
    },
    update(id, matchId, input, access) {
      const preview = input?.action === 'preview';
      return inTransaction(db, () => changeMatch(findTournament(id, access), matchId, input, access), !preview);
    },
    settings(id, input, access) {
      requireAdmin(access);
      allowedFields(input, 'revision', 'public', 'rotateJudge');
      if (typeof input.public !== 'boolean' || (input.rotateJudge !== undefined && typeof input.rotateJudge !== 'boolean')) {
        throw new RequestError(400, 'Укажите настройки табло и ключа судьи.');
      }
      return inTransaction(db, () => {
        const row = findTournament(id, access);
        checkRevision(row, input.revision);
        queries.updateSettings.run(Number(input.public), input.rotateJudge ? judgeKey() : row.judge_key, id);
        const detail = input.public ? 'Табло открыто для зрителей.' : 'Табло закрыто для зрителей.';
        record(id, access.role, 'settings', detail + (input.rotateJudge ? ' Ключ судьи обновлён.' : ''));
        return details(queries.tournament.get(id), access);
      }, true);
    },
    exportData(id, access) {
      requireAdmin(access);
      return inTransaction(db, () => {
        const row = findTournament(id, access);
        return { row, participants: queries.participants.all(id), matches: queries.matches.all(id) };
      });
    },
  };
}

module.exports = { createTournamentStore };
