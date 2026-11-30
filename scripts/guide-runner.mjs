import {readFile} from 'node:fs/promises';
import {randomUUID, sign} from 'node:crypto';
import {postToWorker} from './worker-transport.mjs';

const [keyPath, responseFile] = process.argv.slice(2);
if (!keyPath) throw Error('Usage: guide-runner.mjs PRIVATE_KEY_FILE [--check | RESPONSE_JSON]');
const check = responseFile === '--check';
const action = responseFile && !check ? 'answer' : 'context';
const body = action === 'answer' ? await readFile(responseFile, 'utf8') : '{}';
const timestamp = String(Date.now());
const nonce = randomUUID();
const message = ['deal-guide-v1', action, timestamp, nonce, body].join('\n');
const signature = sign(null, Buffer.from(message), await readFile(keyPath)).toString('base64url');

const response = await postToWorker('/api/guide/runner/' + action, {
  'content-type': 'application/json',
  'x-ingest-timestamp': timestamp,
  'x-ingest-nonce': nonce,
  'x-ingest-signature': signature
}, body, 12000);
if (!response.ok) throw Error('Guide HTTP ' + response.status);
const result = await response.json();
if (action === 'context' && (!result || !Object.hasOwn(result, 'profile') ||
    !Object.hasOwn(result, 'pending') || !Array.isArray(result.history))) {
  throw Error('invalid_guide_context');
}
console.log(JSON.stringify(check ? {httpStatus:response.status, contextReadable:true} : result));
