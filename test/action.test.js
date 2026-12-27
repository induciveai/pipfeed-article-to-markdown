'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync, readdirSync, readFileSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { startStandIn } = require('./stand-in');
const { parseUrlList, isWebAddress, fileName } = require('../src/article');

const MAIN = path.join(__dirname, '..', 'src', 'index.js');
let standIn;

before(async () => (standIn = await startStandIn()));
after(() => standIn.server.close());

const newWorkspace = () => mkdtempSync(path.join(tmpdir(), 'action-'));
const markdownFiles = (workspace, folder = 'articles') => readdirSync(path.join(workspace, folder));

function runAction(inputs, workspace = newWorkspace()) {
  const outputFile = path.join(workspace, 'github-output');
  writeFileSync(outputFile, '');
  const env = { PATH: process.env.PATH, GITHUB_OUTPUT: outputFile, PIPFEED_STAND_IN_URL: standIn.url };
  for (const [name, value] of Object.entries({ 'api-key': 'good-key', ...inputs })) {
    env[`INPUT_${name.toUpperCase()}`] = value;
  }
  standIn.calls.length = 0;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [MAIN], { cwd: workspace, env });
    let log = '';
    child.stdout.on('data', (chunk) => (log += chunk));
    child.stderr.on('data', (chunk) => (log += chunk));
    child.on('close', (status) => {
      const output = readFileSync(outputFile, 'utf8');
      const read = (name) => output.match(new RegExp(`${name}<<(\\S+)\\n([\\s\\S]*?)\\n\\1\\n`))?.[2];
      resolve({ status, log, workspace, read, calls: [...standIn.calls] });
    });
  });
}

test('one URL becomes one Markdown file with front matter', async () => {
  const run = await runAction({ urls: 'https://example.com/ok' });
  assert.equal(run.status, 0, run.log);
  const [name] = markdownFiles(run.workspace);
  assert.match(name, /^example-com-ok-[0-9a-f]{8}\.md$/);
  assert.equal(
    readFileSync(path.join(run.workspace, 'articles', name), 'utf8'),
    [
      '---',
      'title: "A test article: \\"quotes\\" and colons"',
      'url: "https://example.com/ok"',
      'author: "Test Author"',
      'site: "Example"',
      'date: "2026-01-02T03:04:05.000Z"',
      'description: "Made-up text for tests."',
      '---',
      '',
      '# A test article: "quotes" and colons',
      '',
      'First paragraph.',
      '',
      '## Second',
      '',
      'More text.',
      '',
    ].join('\n'),
  );
  assert.equal(run.read('files'), path.join('articles', name));
  assert.equal(run.read('saved'), '1');
});

test('a list from the input and a file is read once per link', async () => {
  const workspace = newWorkspace();
  writeFileSync(path.join(workspace, 'links.txt'), '# list\r\n- https://example.com/ok1\r\n\r\nhttps://example.com/ok2\r\n');
  const inputs = { urls: 'https://example.com/ok1', 'urls-file': 'links.txt', 'output-dir': 'notes' };
  const run = await runAction(inputs, workspace);
  assert.equal(run.status, 0, run.log);
  assert.deepEqual(run.calls, ['https://example.com/ok1', 'https://example.com/ok2']);
  assert.equal(markdownFiles(workspace, 'notes').length, 2);
});

test('a saved link costs no second call unless overwrite is on', async () => {
  const first = await runAction({ urls: 'https://example.com/ok' });
  const again = await runAction({ urls: 'https://example.com/ok' }, first.workspace);
  assert.equal(again.status, 0, again.log);
  assert.deepEqual(again.calls, []);
  assert.equal(again.read('skipped'), '1');
  const forced = await runAction({ urls: 'https://example.com/ok', overwrite: 'true' }, first.workspace);
  assert.equal(forced.calls.length, 1);
});

test('a bad link does not lose the others', async () => {
  const names = ['ok', 'empty', 'objects', 'blocked', 'moved'];
  const urls = [...names.map((name) => `https://example.com/${name}`), 'ftp://example.com/x'];
  const run = await runAction({ urls: urls.join('\n') });
  assert.equal(run.status, 0, run.log);
  assert.equal(run.read('saved'), '1');
  assert.equal(run.read('failed'), '5');
  assert.equal(markdownFiles(run.workspace).length, 1);
  assert.match(run.log, /::warning::https:\/\/example\.com\/empty: no article text/);
  assert.match(run.log, /upstream_blocked/);
  assert.match(run.log, /HTTP 302/);
});

test('fail-on-error fails the step and keeps the saved files', async () => {
  const run = await runAction({ urls: 'https://example.com/ok\nhttps://example.com/empty', 'fail-on-error': 'true' });
  assert.equal(run.status, 1);
  assert.equal(markdownFiles(run.workspace).length, 1);
});

test('the step fails when no link succeeds', async () => {
  const run = await runAction({ urls: 'https://example.com/empty' });
  assert.equal(run.status, 1);
});

for (const [name, inputs] of [
  ['a wrong key', { 'api-key': 'secret-wrong-key' }],
  ['a used-up plan', {}],
]) {
  test(`${name} stops after one call and never prints the key`, async () => {
    const run = await runAction({ urls: 'https://example.com/quota\nhttps://example.com/ok', ...inputs });
    assert.equal(run.status, 1);
    assert.equal(run.calls.length, 1);
    assert.doesNotMatch(run.log, /secret-wrong-key|good-key/);
    assert.match(run.log, /api\.market rejected the request/);
  });
}

test('a successful run never prints the key', async () => {
  const run = await runAction({ urls: 'https://example.com/ok' });
  assert.doesNotMatch(run.log, /good-key/);
});

test('a key with a line break fails before any call and is never printed', async () => {
  const run = await runAction({ 'api-key': 'fake-first\nfake-second', urls: 'https://example.com/ok' });
  assert.equal(run.status, 1);
  assert.deepEqual(run.calls, []);
  assert.doesNotMatch(run.log, /fake-first|fake-second/);
  assert.match(run.log, /api-key has spaces or line breaks/);
});

test('missing key or URLs fail with a plain message', async () => {
  assert.match((await runAction({ 'api-key': '', urls: 'https://example.com/ok' })).log, /api-key is empty/);
  assert.match((await runAction({})).log, /No URLs/);
});

test('a link cannot inject a workflow command', async () => {
  const run = await runAction({ urls: '::add-mask::x\nhttps://example.com/ok' });
  assert.doesNotMatch(run.log, /^::add-mask/m);
});

test('list parsing and file names', () => {
  assert.deepEqual(parseUrlList(' \n# no\n* https://a.example/x \n'), ['https://a.example/x']);
  assert.equal(isWebAddress('https://a.example/x y'), false);
  assert.notEqual(fileName('https://a.example/?p=1'), fileName('https://a.example/?p=2'));
  assert.match(fileName('https://www.a.example/../../etc/passwd'), /^a-example-etc-passwd-[0-9a-f]{8}\.md$/);
});
