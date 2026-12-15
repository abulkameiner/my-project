'use strict';

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function allowedFields(input, ...keys) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new RequestError(400, 'Ожидается объект JSON.');
  }
  if (Object.keys(input).some((key) => !keys.includes(key))) {
    throw new RequestError(400, 'Запрос содержит поля, которые нельзя изменить этой командой.');
  }
}

function fixedText(value, label, maxLength, allowBlank = false) {
  if (typeof value !== 'string' || /[\p{Cc}\p{Cs}]/u.test(value)) {
    throw new RequestError(400, `Поле «${label}» должно содержать текст в одну строку.`);
  }
  const text = value.normalize('NFC').trim();
  if ((!allowBlank && !text) || [...text].length > maxLength) {
    throw new RequestError(400, `Поле «${label}» должно содержать от ${allowBlank ? 0 : 1} до ${maxLength} символов.`);
  }
  return text;
}

function newTournament(input) {
  allowedFields(input, 'name', 'sport', 'venue', 'date', 'participants', 'public');
  const name = fixedText(input.name, 'Название турнира', 100);
  const sport = fixedText(input.sport, 'Дисциплина', 80);
  const venue = fixedText(input.venue, 'Место проведения', 120);
  const date = input.date;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) {
    throw new RequestError(400, 'Укажите дату в формате ГГГГ-ММ-ДД.');
  }
  const calendarDate = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(calendarDate.valueOf()) || !calendarDate.toISOString().startsWith(date)) {
    throw new RequestError(400, 'Укажите существующую календарную дату.');
  }
  if (!Array.isArray(input.participants) || input.participants.length < 2 || input.participants.length > 64) {
    throw new RequestError(400, 'Добавьте от 2 до 64 участников.');
  }
  const participants = input.participants.map((participant) => fixedText(participant, 'Имя участника', 80));
  const comparableNames = participants.map((participant) => participant.toLocaleLowerCase('ru-RU'));
  if (new Set(comparableNames).size !== participants.length) {
    throw new RequestError(400, 'Имена участников должны различаться.');
  }
  if (typeof input.public !== 'boolean') {
    throw new RequestError(400, 'Укажите, открыто ли табло для зрителей.');
  }
  return { name, sport, venue, date, participants, public: input.public };
}

function expectRevision(value) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new RequestError(400, 'Укажите ревизию турнира целым числом.');
  }
}

function validateScores(scoreA, scoreB, allowDraw) {
  if (![scoreA, scoreB].every((score) => Number.isInteger(score) && score >= 0 && score <= 999)) {
    throw new RequestError(400, 'Введите целый счёт от 0 до 999 для каждой стороны.');
  }
  if (!allowDraw && scoreA === scoreB) {
    throw new RequestError(400, 'Завершённый матч должен иметь победителя.');
  }
}

function validateSchedule(input) {
  const court = fixedText(input.court, 'Площадка', 80, true);
  const time = fixedText(input.time, 'Время', 5, true);
  if (time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new RequestError(400, 'Укажите время в формате ЧЧ:ММ.');
  }
  return { court, time };
}

module.exports = { RequestError, allowedFields, fixedText, newTournament, expectRevision, validateScores, validateSchedule };
