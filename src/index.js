'use strict';

const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { parseUrlList, isWebAddress, fileName, hasText, toMarkdownFile } = require('./article');
const { extract, KeyRejected } = require('./pipfeed');
const { input, log, warning, fail, setOutput } = require('./runner');

function requestedUrls() {
  const listFile = input('urls-file');
  const fromFile = listFile ? readFileSync(listFile, 'utf8') : '';
  return [...new Set(parseUrlList(`${input('urls')}\n${fromFile}`))];
}

async function save(url, target, apiKey) {
  const article = await extract(url, apiKey);
  if (!hasText(article.markdown)) throw new Error('no article text on this page');
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, toMarkdownFile(url, article));
}

async function run() {
  const apiKey = input('api-key');
  if (!apiKey) return fail('api-key is empty. Pass your api.market key from a secret.');
  if (!/^[\x21-\x7e]+$/.test(apiKey)) return fail('api-key has spaces or line breaks. Store only the key in the secret.');

  const urls = requestedUrls();
  if (!urls.length) return fail('No URLs. Set urls or urls-file.');

  const outputDir = input('output-dir') || 'articles';
  const overwrite = input('overwrite') === 'true';
  const saved = [];
  let skipped = 0;
  let failed = 0;
  let rejection;

  for (const url of urls) {
    try {
      if (!isWebAddress(url)) throw new Error('not an http or https address');
      const target = path.join(outputDir, fileName(url));
      if (!overwrite && existsSync(target)) {
        skipped += 1;
        log(`Already saved: ${url}`);
        continue;
      }
      await save(url, target, apiKey);
      saved.push(target);
      log(`Saved ${target}`);
    } catch (error) {
      failed += 1;
      if (error instanceof KeyRejected) {
        rejection = error.message;
        break;
      }
      warning(`${url}: ${error.message}`);
    }
  }

  setOutput('files', saved.join('\n'));
  setOutput('saved', saved.length);
  setOutput('skipped', skipped);
  setOutput('failed', failed);
  log(`Saved ${saved.length}, already saved ${skipped}, failed ${failed}.`);

  if (rejection) return fail(rejection);
  if (failed && (input('fail-on-error') === 'true' || !(saved.length + skipped))) {
    fail(`${failed} of ${urls.length} links could not be saved.`);
  }
}

run().catch((error) => fail(error.message));
