'use strict';

const { RequestError } = require('./validation');

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function authorize(request) {
  const { host, origin, 'sec-fetch-site': fetchSite, 'x-role': role, 'x-judge-key': key } = request.headers;
  const write = request.method !== 'GET' && request.method !== 'HEAD';
  const remoteAddress = request.socket.remoteAddress;
  const localAddress = request.socket.localAddress;
  const protocol = request.socket.encrypted ? 'https:' : 'http:';
  let url;
  try {
    // URL parses the port and handles bracketed IPv6 hosts.
    if (typeof host === 'string' && !/[\s/@?#\\]/.test(host)) url = new URL(`${protocol}//${host}`);
  } catch {
    throw new RequestError(400, 'Некорректный адрес сервера.');
  }
  if (!url) throw new RequestError(400, 'Не указан адрес сервера.');

  if (write || role === undefined) {
    if ((origin !== undefined && origin !== url.origin) || (fetchSite !== undefined && !['same-origin', 'none'].includes(fetchSite))) {
      throw new RequestError(403, 'Откройте приложение по его локальному адресу.');
    }
  }

  if (role === undefined) {
    if (!LOOPBACK_ADDRESSES.has(remoteAddress) || !LOOPBACK_ADDRESSES.has(localAddress) || !LOOPBACK_HOSTS.has(url.hostname)) {
      throw new RequestError(403, 'Панель организатора доступна на компьютере с сервером.');
    }
    return { role: 'admin' };
  }
  if (role === 'viewer') {
    if (write) throw new RequestError(403, 'Зрителю доступен просмотр табло.');
    return { role: 'viewer' };
  }
  if (role === 'judge') {
    if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(key)) {
      throw new RequestError(401, 'Для входа судьи откройте ссылку с действующим ключом.');
    }
    return { role: 'judge', key };
  }
  throw new RequestError(400, 'Неизвестная роль доступа.');
}

function requireAdmin(access) {
  if (access.role !== 'admin') {
    throw new RequestError(403, 'Это действие доступно организатору.');
  }
}

module.exports = { authorize, requireAdmin };
