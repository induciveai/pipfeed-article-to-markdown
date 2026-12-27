'use strict';

const { createHash } = require('node:crypto');

const LIST_MARKER = /^[-*]\s+/;
const EMPTY_TEXT = /^(\s*\[object Object\])*\s*$/;

function parseUrlList(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(LIST_MARKER, ''))
    .filter((line) => line && !line.startsWith('#'));
}

function isWebAddress(value) {
  try {
    return !/\s/.test(value) && ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function fileName(url) {
  const { hostname, pathname } = new URL(url);
  const slug = `${hostname.replace(/^www\./, '')}${pathname}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-+|-+$/g, '');
  const digest = createHash('sha256').update(url).digest('hex').slice(0, 8);
  return `${slug}-${digest}.md`;
}

function hasText(markdown) {
  return typeof markdown === 'string' && !EMPTY_TEXT.test(markdown);
}

function toMarkdownFile(url, article) {
  const fields = {
    title: article.title,
    url,
    author: article.author,
    site: article.siteName,
    date: article.date,
    description: article.description,
  };
  const frontMatter = Object.entries(fields)
    .filter(([, value]) => typeof value === 'string' && value.trim())
    .map(([name, value]) => `${name}: ${JSON.stringify(value.trim())}`);
  const heading = String(article.title || url).replace(/\s+/g, ' ').trim();
  return ['---', ...frontMatter, '---', '', `# ${heading}`, '', article.markdown.trim(), ''].join('\n');
}

module.exports = { parseUrlList, isWebAddress, fileName, hasText, toMarkdownFile };
