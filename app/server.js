'use strict';

const http = require('node:http');
const { createReadStream } = require('node:fs');
const { realpath, stat } = require('node:fs/promises');
const { extname, isAbsolute, join, relative, resolve, sep } = require('node:path');
const { pipeline } = require('node:stream/promises');
const { openDatabase } = require('./lib/database');
const { createTournamentStore } = require('./lib/tournaments');
const { createTeamStore } = require('./lib/teams');
const { RequestError } = require('./lib/validation');
const { authorize, requireAdmin } = require('./lib/access');

const DATABASE_PATH = join(__dirname, 'data', 'competition.sqlite');
const PUBLIC_PATH = join(__dirname, 'public');
const MAX_BODY_BYTES = 64 * 1024;
const FILE_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

function sendJson(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

function readJson(request) {
  const contentType = request.headers['content-type'] ?? '';
  if (contentType.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestError(415, 'Отправьте данные в формате JSON.');
  }
  if (Number(request.headers['content-length']) > MAX_BODY_BYTES) {
    throw new RequestError(413, 'Запрос слишком большой.');
  }

  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    function invalidJson() {
      return new RequestError(400, 'Некорректный JSON.');
    }
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) {
        chunks.push(chunk);
      } else {
        chunks.length = 0;
        rejectBody(new RequestError(413, 'Запрос слишком большой.'));
      }
    });
    request.on('end', () => {
      if (size > MAX_BODY_BYTES) return;
      try {
        resolveBody(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))));
      } catch {
        rejectBody(invalidJson());
      }
    });
    request.on('error', () => rejectBody(invalidJson()));
  });
}

function methodNotAllowed(response, ...allowed) {
  response.setHeader('Allow', allowed.join(', '));
  throw new RequestError(405, 'Этот метод запроса недоступен.');
}

function csvCell(value) {
  let cell = String(value ?? '');
  if (/^[\s\uFEFF]*[=+@-]/u.test(cell)) cell = `'${cell}`;
  return `"${cell.replaceAll('"', '""')}"`;
}

function sendCsv(response, id, { row, participants, matches }) {
  const names = new Map(participants.map(({ id: participantId, name }) => [participantId, name]));
  const headings = [
    'Турнир', 'Дисциплина', 'Место проведения', 'Дата', 'Раунд', 'Матч', 'Сторона А', 'Сторона Б',
    'Счёт А', 'Счёт Б', 'Победитель', 'Статус', 'Площадка', 'Время',
  ];
  const statuses = {
    waiting: 'Ожидает участников', ready: 'Готов', live: 'Идёт', finished: 'Завершён', bye: 'Автоматический проход',
  };
  const rows = matches.map((match) => [
    row.name, row.sport, row.venue, row.date, match.round, match.id, names.get(match.a), names.get(match.b),
    match.scoreA, match.scoreB, names.get(match.winner), statuses[match.status], match.court, match.time,
  ]);
  const csv = '\uFEFF' + [headings, ...rows].map((line) => line.map(csvCell).join(';')).join('\r\n') + '\r\n';
  response.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="tournament-${id}.csv"`,
    'Cache-Control': 'no-store',
  });
  response.end(csv);
}

async function handleTeams(request, response, pathname, teams, access) {
  requireAdmin(access);
  if (pathname === '/api/teams') {
    if (request.method === 'GET') return sendJson(response, 200, { teams: teams.list() });
    if (request.method === 'POST') return sendJson(response, 201, teams.create(await readJson(request)));
    return methodNotAllowed(response, 'GET', 'POST');
  }
  const route = /^\/api\/teams\/([A-Za-z0-9_-]{8})$/.exec(pathname);
  if (!route) throw new RequestError(404, 'Запрошенный раздел не найден.');
  if (request.method !== 'POST') return methodNotAllowed(response, 'POST');
  return sendJson(response, 200, teams.update(route[1], await readJson(request)));
}

async function handleApi(request, response, pathname, store, teams) {
  const access = authorize(request);
  if (pathname === '/api/teams' || pathname.startsWith('/api/teams/')) {
    return handleTeams(request, response, pathname, teams, access);
  }
  if (pathname === '/api/tournaments') {
    if (request.method === 'GET') return sendJson(response, 200, { tournaments: store.list(access) });
    if (request.method === 'POST') return sendJson(response, 201, store.create(await readJson(request), access));
    return methodNotAllowed(response, 'GET', 'POST');
  }

  const route = /^\/api\/tournaments\/([A-Za-z0-9_-]{8})(?:\/(settings|export\.csv|matches\/([1-9]\d?)))?$/.exec(pathname);
  if (!route) throw new RequestError(404, 'Запрошенный раздел не найден.');
  const [, id, endpoint, matchId] = route;
  if (!endpoint || endpoint === 'export.csv') {
    if (request.method !== 'GET') return methodNotAllowed(response, 'GET');
    if (endpoint) return sendCsv(response, id, store.exportData(id, access));
    return sendJson(response, 200, store.get(id, access));
  }
  if (request.method !== 'POST') return methodNotAllowed(response, 'POST');
  const input = await readJson(request);
  const result = endpoint === 'settings' ? store.settings(id, input, access) : store.update(id, Number(matchId), input, access);
  return sendJson(response, 200, result);
}

function isWithin(directory, file) {
  const path = relative(directory, file);
  return path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

async function serveFile(request, response, pathname, publicPath) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return methodNotAllowed(response, 'GET', 'HEAD');
  const file = resolve(publicPath, `.${pathname === '/' ? '/index.html' : pathname}`);
  const mime = FILE_TYPES[extname(file).toLowerCase()];
  if (!mime || !isWithin(publicPath, file)) throw new RequestError(404, 'Страница не найдена.');

  let target;
  let info;
  try {
    const publicRoot = await realpath(publicPath);
    target = await realpath(file);
    if (!isWithin(publicRoot, target)) throw new RequestError(404, 'Страница не найдена.');
    info = await stat(target);
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
    throw new RequestError(404, 'Страница не найдена.');
  }
  if (!info.isFile()) throw new RequestError(404, 'Страница не найдена.');
  response.writeHead(200, { 'Content-Type': mime, 'Content-Length': info.size, 'Cache-Control': /^(image|font)\//.test(mime) ? 'public, max-age=86400' : 'no-cache' });
  if (request.method === 'HEAD') {
    response.end();
  } else {
    await pipeline(createReadStream(target), response);
  }
}

function createServer({ dataPath = DATABASE_PATH, publicPath = PUBLIC_PATH, seedDemo = true, onError = console.error } = {}) {
  const db = openDatabase(dataPath);
  let store;
  let teams;
  try {
    store = createTournamentStore(db, seedDemo);
    teams = createTeamStore(db, seedDemo);
  } catch (error) {
    db.close();
    throw error;
  }

  const server = http.createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    try {
      if (!request.url.startsWith('/') || request.url.startsWith('//')) {
        throw new RequestError(400, 'Некорректный адрес запроса.');
      }
      let pathname;
      try {
        pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      } catch {
        throw new RequestError(400, 'Некорректный адрес запроса.');
      }
      if (pathname.includes('\\') || pathname.includes('\0')) throw new RequestError(400, 'Некорректный путь запроса.');
      if (pathname === '/api' || pathname.startsWith('/api/')) {
        await handleApi(request, response, pathname, store, teams);
      } else {
        await serveFile(request, response, pathname, publicPath);
      }
    } catch (error) {
      if (response.destroyed || response.headersSent) return;
      if (error instanceof RequestError) {
        sendJson(response, error.status, { error: error.message });
      } else {
        onError(error);
        sendJson(response, 500, { error: 'Ошибка сервера. Повторите действие.' });
      }
      request.resume();
    }
  });

  server.once('close', () => db.close());
  return server;
}

if (require.main === module) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT ?? 3210);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT должен быть числом от 1 до 65535.');
  const server = createServer();
  server.listen(port, host, () => {
    const address = host.includes(':') ? `[${host}]` : host;
    console.log(`2much competition · http://${address}:${port}`);
    if(process.argv.includes('--open') && process.platform==='win32' && host==='127.0.0.1'){
      const child=require('node:child_process').spawn('rundll32.exe',['url.dll,FileProtocolHandler',`http://127.0.0.1:${port}/tournaments.html`],{windowsHide:true,stdio:'ignore'});
      child.on('error',()=>console.log('Откройте указанный адрес в браузере.'));
      child.unref();
    }
  });
  process.once('SIGINT', () => server.close());
  process.once('SIGTERM', () => server.close());
}

module.exports = { createServer };
