'use strict';

const { randomBytes } = require('node:crypto');
const { inTransaction } = require('./database');
const demoTournaments = require('./demo');
const { RequestError, allowedFields, expectRevision, fixedText } = require('./validation');

const DEMO_ROSTERS = [
  ['Минск', ['Стриж', 'Лис', 'Блик', 'Ритм', 'Вольт', 'Оникс']],
  ['Витебск', ['Иней', 'Фьорд', 'Полюс', 'Горн', 'Арктик']],
  ['Гродно', ['Кремень', 'Спарк', 'Салют', 'Рубин']],
  ['Брест', ['Топаз', 'Сокол', 'Пик', 'Рассвет', 'Ровер', 'Ястреб']],
  ['Гомель', ['Комета', 'Болид', 'Спектр', 'Фотон']],
  ['Могилёв', ['Шквал', 'Бриз', 'Гром', 'Гроза', 'Барс']],
  ['Борисов', ['Тактик', 'Контур', 'Тонус', 'Синкопа']],
  ['Пинск', ['Космос', 'Вега', 'Луна', 'Пилот', 'Люмен', 'Эхо']],
];

const GAME_ROSTERS = {
  'Counter-Strike 2': [
    'Kite Arc Bolt Sign Haze', 'Nero Sonar Light Ten Rem', 'Такт Кречет Беркут Призма Лайт', 'Иней Омут Вихрь Штиль Ирис',
    'Лисёнок Дым Луч Рассвет Алмаз', 'Azure Fly Reef Walt Coral', 'Drop Shift Echo Scan Mir', 'Омега Волна Пламя Час Диез'
  ],
  'Dota 2': [
    'Арка Горн Поток День Луна', 'Vega Clip Sky Vento Red', 'Ион Вальс Лирик След Чайка', 'Река Янтарь Символ Лифт Пик',
    'Сфера Звезда Риф Атолл Лотос', 'Flare Ice Wave Noon Top', 'Лёд Рой Лис Сенс Маяк', 'Вектор Один Круг Аккорд Исток'
  ],
  'Rocket League': ['Flash Air Turbo','Борт Пилот Газ','Икс Разгон Искра','Drift Zoom Nova']
};

function nameKey(value) {
  return value.toLocaleLowerCase('ru-RU').normalize('NFC');
}

function validatedTeam(input, editing = false) {
  const keys = ['name', 'city', 'sport', 'players'];
  if (editing) keys.push('revision');
  allowedFields(input, ...keys);
  const name = fixedText(input.name, 'Название команды', 80);
  const city = fixedText(input.city === undefined ? '' : input.city, 'Город', 80, true);
  const sport = fixedText(input.sport === undefined ? '' : input.sport, 'Дисциплина', 80, true);
  if (!Array.isArray(input.players) || input.players.length > 40) {
    throw new RequestError(400, 'Укажите состав списком до 40 игроков.');
  }
  const players = input.players.map((player) => fixedText(player, 'Имя или ник игрока', 80));
  if (new Set(players.map(nameKey)).size !== players.length) {
    throw new RequestError(400, 'Имена игроков в одной команде должны различаться.');
  }
  if (editing) expectRevision(input.revision);
  return { name, nameKey: nameKey(name), city, sport, players, revision: input.revision };
}

function serializeTeam({ id, name, city, sport, players, revision }) {
  return { id, name, city, sport, players: JSON.parse(players), revision };
}

function createTeamStore(db, seedDemo) {
  const list = db.prepare('SELECT * FROM teams ORDER BY rowid');
  const find = db.prepare('SELECT * FROM teams WHERE id = ?');
  const byName = db.prepare('SELECT id FROM teams WHERE name_key = ?');
  const insert = db.prepare('INSERT INTO teams (id, name, name_key, city, sport, players, revision) VALUES (?, ?, ?, ?, ?, ?, 1)');
  const update = db.prepare('UPDATE teams SET name = ?, name_key = ?, city = ?, sport = ?, players = ?, revision = revision + 1 WHERE id = ?');

  function ensureUniqueName(key, id) {
    const existing = byName.get(key);
    if (existing && existing.id !== id) {
      throw new RequestError(409, 'Команда с таким названием уже есть.');
    }
  }

  function insertTeam(input) {
    const { name, nameKey: key, city, sport, players } = validatedTeam(input);
    ensureUniqueName(key);
    let id;
    do {
      id = randomBytes(6).toString('base64url');
    } while (find.get(id));
    insert.run(id, name, key, city, sport, JSON.stringify(players));
    return serializeTeam(find.get(id));
  }

  if (db.prepare('PRAGMA user_version').get().user_version < 2) {
    inTransaction(db, () => {
      if (db.prepare('PRAGMA user_version').get().user_version >= 2) return;
      if (seedDemo && !db.prepare('SELECT 1 FROM teams LIMIT 1').get()) {
        const { participants, sport } = demoTournaments[0];
        for (const [index, name] of participants.entries()) {
          const [city, players] = DEMO_ROSTERS[index];
          insertTeam({ name, city, sport, players });
        }
        for(const game of demoTournaments) {
          const squads=GAME_ROSTERS[game.sport];
          if (!squads) continue;
          for(const [index,name] of game.participants.entries()) {
            insertTeam({name,city:DEMO_ROSTERS[index][0],sport:game.sport,players:squads[index].split(' ')});
          }
        }
      }
      db.exec('PRAGMA user_version = 2');
    }, true);
  }

  return {
    list() {
      return list.all().map(serializeTeam);
    },
    create(input) {
      return inTransaction(db, () => insertTeam(input), true);
    },
    update(id, input) {
      const { name, nameKey: key, city, sport, players, revision } = validatedTeam(input, true);
      return inTransaction(db, () => {
        const current = find.get(id);
        if (!current) throw new RequestError(404, 'Команда не найдена.');
        if (current.revision !== revision) {
          throw new RequestError(409, 'Команда уже изменилась. Обновите список команд и повторите действие.');
        }
        ensureUniqueName(key, id);
        update.run(name, key, city, sport, JSON.stringify(players), id);
        return serializeTeam(find.get(id));
      }, true);
    },
  };
}

module.exports = { createTeamStore };
