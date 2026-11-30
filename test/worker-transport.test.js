import test from 'node:test';
import assert from 'node:assert/strict';
import {postToWorker} from '../scripts/worker-transport.mjs';

test('signed runner POST uses a fixed HTTPS destination and forbids redirects', async t => {
  const body = '{"id":"synthetic"}';
  const headers = {'x-ingest-nonce':'synthetic'};
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url.href, 'https://deal-hunter-ai-gpt.stt-pitek.workers.dev/api/guide/runner/answer');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'error');
    assert.equal(init.body, body);
    assert.deepEqual(init.headers, headers);
    return new Response(null, {status:401});
  });
  assert.equal((await postToWorker('/api/guide/runner/answer', headers, body, 2000)).status, 401);
  await assert.rejects(postToWorker('https://example.org', headers, body, 2000), /unknown_worker_route/);
  assert.equal(fetch.mock.callCount(), 1);
});
