import {test} from 'node:test';
import assert from 'node:assert/strict';
import {route} from '../src/runtime/http.js';
test('UI shell is public but API stays private, secure headers and no credential storage',async()=>{
 const r=await route(new Request('https://example.test/'),{});assert.equal(r.status,200);assert.match(await r.text(),/DANE SYNTETYCZNE/);assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.equal(r.headers.get('cache-control'),'no-store');
 const js=await route(new Request('https://example.test/app.js'),{});const body=await js.text();assert.equal(js.status,200);assert.doesNotMatch(body,/localStorage|sessionStorage|innerHTML/);assert.match(body,/textContent/);assert.doesNotThrow(()=>new Function(body));
 assert.equal((await route(new Request('https://example.test/api/alerts'),{})).status,401);
 assert.equal((await route(new Request('https://example.test/?token=bad'),{})).status,401);
});
