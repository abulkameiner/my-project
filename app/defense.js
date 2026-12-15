'use strict';

const {spawn} = require('node:child_process');
const {createServer} = require('./server');

async function prepareDemo() {
  const server = createServer({dataPath: ':memory:'});
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const base = 'http://127.0.0.1:' + server.address().port;
    async function request(url, options) {
      const response = await fetch(url, options);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      return data;
    }
    const {tournaments} = await request(base + '/api/tournaments');
    const cup = tournaments.find(item => item.name === 'Кубок кампуса');
    if (!cup) throw new Error('В примерах отсутствует Кубок кампуса.');
    const url = base + '/api/tournaments/' + encodeURIComponent(cup.id);
    let state = await request(url);
    for (const [match, scoreB] of [[5, 1], [6, 0], [7, 2]]) {
      state = await request(url + '/matches/' + match, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'finish', revision: state.revision, scoreA: 3, scoreB}),
      });
    }
    if (!state.champion) throw new Error('Не удалось подготовить финал.');
    return {server, address: base + '/?id=' + encodeURIComponent(cup.id)};
  } catch (error) {
    server.close();
    throw error;
  }
}

if (require.main === module) {
  prepareDemo().then(({server, address}) => {
    console.log('Показ ПЗ №16 · ' + address);
    console.log('Данные хранятся в памяти до остановки сервера. Для выхода нажмите Ctrl+C.');
    for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => server.close());
    if (process.platform === 'win32' && process.argv.includes('--open')) {
      const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', address], {windowsHide:true,stdio:'ignore'});
      child.on('error', () => console.log('Откройте ссылку из первой строки в браузере.'));
      child.unref();
    }
  }).catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = {prepareDemo};
