'use strict';

const { appendFileSync } = require('node:fs');
const { randomUUID } = require('node:crypto');

function input(name) {
  return (process.env[`INPUT_${name.toUpperCase()}`] ?? '').trim();
}

function escapeCommandData(text) {
  return String(text).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function log(text) {
  process.stdout.write(`${String(text).replace(/[\r\n]+/g, ' ').replace(/::/g, ': :')}\n`);
}

function warning(text) {
  process.stdout.write(`::warning::${escapeCommandData(text)}\n`);
}

function fail(text) {
  process.stdout.write(`::error::${escapeCommandData(text)}\n`);
  process.exitCode = 1;
}

function setOutput(name, value) {
  const file = process.env.GITHUB_OUTPUT;
  if (!file) return;
  const delimiter = `end_${randomUUID()}`;
  appendFileSync(file, `${name}<<${delimiter}\n${value}\n${delimiter}\n`);
}

module.exports = { input, log, warning, fail, setOutput };
