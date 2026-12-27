'use strict';

const ENDPOINT = 'https://prod.api.market/api/v1/pipfeed/parse/extract';
const LOOPBACK = /^http:\/\/127\.0\.0\.1:\d+\//;
const TIMEOUT_MS = 40_000;

class KeyRejected extends Error {}

function endpoint() {
  const standIn = process.env.PIPFEED_STAND_IN_URL;
  return standIn && LOOPBACK.test(standIn) ? standIn : ENDPOINT;
}

function isKeyProblem(status, reply) {
  if (reply.error) return false;
  return [401, 403, 429].includes(status) || /api-market-key|magicapi-key/i.test(reply.message ?? '');
}

async function extract(url, apiKey) {
  const response = await fetch(endpoint(), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-market-key': apiKey },
    body: JSON.stringify({ url }),
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const reply = (await response.json().catch(() => null)) ?? {};
  if (response.status === 200) return reply;

  const detail = [reply.error?.code, reply.error?.msg ?? reply.message].filter(Boolean).join(': ');
  const reason = `HTTP ${response.status}${detail ? ` ${detail}` : ''}`;
  if (isKeyProblem(response.status, reply)) {
    throw new KeyRejected(`api.market rejected the request (${reason}). Check your key and PipFeed plan.`);
  }
  throw new Error(reason);
}

module.exports = { extract, KeyRejected };
