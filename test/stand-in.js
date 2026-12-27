'use strict';

const { createServer } = require('node:http');

const ARTICLE = {
  title: 'A test article: "quotes" and colons',
  author: 'Test Author',
  siteName: 'Example',
  date: '2026-01-02T03:04:05.000Z',
  description: 'Made-up text for tests.',
  markdown: 'First paragraph.\n\n## Second\n\nMore text.',
};

const REPLIES = {
  '/ok': [200, ARTICLE],
  '/empty': [200, { ...ARTICLE, markdown: '' }],
  '/objects': [200, { ...ARTICLE, markdown: '[object Object]\n[object Object]' }],
  '/blocked': [403, { error: { code: 'upstream_blocked', msg: 'Target site blocked the request' } }],
  '/quota': [429, { message: 'Quota exceeded' }],
  '/moved': [302, {}],
};

function replyFor(key, url) {
  if (key !== 'good-key') return [400, { message: 'Invalid x-api-market-key or x-magicapi-key defined in headers' }];
  return REPLIES[new URL(url).pathname.replace(/\d+$/, '')] ?? REPLIES['/ok'];
}

function startStandIn() {
  const calls = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const { url } = JSON.parse(body);
      calls.push(url);
      const [status, reply] = replyFor(request.headers['x-api-market-key'], url);
      response.writeHead(status, { 'content-type': 'application/json', location: '/elsewhere' });
      response.end(JSON.stringify(reply));
    });
  });
  return new Promise((resolve) => {
    server.listen(Number(process.env.STAND_IN_PORT ?? 0), '127.0.0.1', () => {
      resolve({ calls, server, url: `http://127.0.0.1:${server.address().port}/extract` });
    });
  });
}

module.exports = { startStandIn };

if (require.main === module) startStandIn().then(({ url }) => console.log(url));
