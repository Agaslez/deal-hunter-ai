import {test} from 'node:test';
import assert from 'node:assert/strict';
import {receiveAlertEmail} from '../src/runtime/email.js';
const url='https://www.ricardo.ch/de/a/synthetic-1234567890/';
const raw=['From: Alerts <alerts@market.example>','To: inbox@owner.example','Subject: synthetic alert','MIME-Version: 1.0','Content-Type: text/plain; charset=utf-8','','Private fixture '+url+'?tracking=secret '+url].join('\r\n');
function fixture({content=raw,auth='mx.cloudflare.net; spf=pass; dmarc=pass header.from=market.example',to='inbox@owner.example',size,enabled='true'}={}){
 const bytes=new TextEncoder().encode(content);const calls=[],rejects=[];
 const message={to,rawSize:size??bytes.length,headers:new Headers({'authentication-results':auth}),raw:new Blob([bytes]).stream(),setReject:x=>rejects.push(x)};
 const env={ALERT_EMAIL_ENABLED:enabled,ALERT_RECIPIENT:'inbox@owner.example',ALERT_SENDER_DOMAINS:'market.example',DEAL_AGENT:{getByName(name){assert.equal(name,'owner');return {async fetch(req){calls.push(await req.text());return new Response('{}');}};}}};
 return {message,env,calls,rejects};
}
test('authenticated dedicated email imports canonical links only',async()=>{const f=fixture();await receiveAlertEmail(f.message,f.env);assert.deepEqual(f.calls,[url]);assert.deepEqual(f.rejects,[]);});
test('default disabled, recipient mismatch, spoof and oversized fail closed',async()=>{for(const opts of [{enabled:'false'},{to:'other@owner.example'},{auth:'attacker.example; dmarc=pass header.from=market.example'},{auth:'mx.cloudflare.net; dmarc=fail header.from=market.example, mx.cloudflare.net; dmarc=pass header.from=market.example'},{auth:'mx.cloudflare.net; dmarc=pass header.from=evil.example'},{size:300000},{content:raw.replace('alerts@market.example','alerts@evil.example')}]){const f=fixture(opts);await receiveAlertEmail(f.message,f.env);assert.equal(f.calls.length,0);assert.equal(f.rejects.length,1);}});
test('quoted printable email is decoded using upstream MIME parser',async()=>{const content=raw.replace('Content-Type: text/plain; charset=utf-8','Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable').replace('Private fixture '+url+'?tracking=secret '+url,'Fixture '+url.slice(0,40)+'=\r\n'+url.slice(40));const f=fixture({content});await receiveAlertEmail(f.message,f.env);assert.deepEqual(f.calls,[url]);});
test('message without direct listing does not create candidates',async()=>{const f=fixture({content:raw.replace('Private fixture '+url+'?tracking=secret '+url,'No direct link here')});await receiveAlertEmail(f.message,f.env);assert.equal(f.calls.length,0);assert.equal(f.rejects.length,0);});
