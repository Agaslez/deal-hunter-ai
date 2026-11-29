import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AgentController} from '../src/runtime/controller.js';
import {route} from '../src/runtime/http.js';
const makeStorage=()=>{let state,alarm=null;return {async get(){return state&&structuredClone(state);},async put(_,x){state=structuredClone(x);},async setAlarm(x){alarm=x;},async deleteAlarm(){alarm=null;},get alarm(){return alarm;}};};
const result={offers:[],ranked:[],reports:[]};
test('scheduler disabled by default and preserves enabled state on restart',async()=>{
 const storage=makeStorage(),now=Date.parse('2026-11-29T00:00:00Z');let calls=0;
 const create=()=>new AgentController({storage,clock:()=>now,run:async()=>{calls++;return result;}});
 let c=create();assert.equal((await c.execute({scheduled:true})).status,'disabled');await c.enable();assert.equal(storage.alarm,now+3600000);c=create();assert.equal((await c.execute({scheduled:true})).status,'ok');assert.equal(calls,1);await c.disable();assert.equal(storage.alarm,null);assert.equal((await c.execute({scheduled:true})).status,'disabled');
});
test('daily budget, cooldown and reset across UTC days',async()=>{
 const storage=makeStorage();let now=Date.parse('2026-11-29T00:00:00Z');const c=new AgentController({storage,clock:()=>now,run:async()=>result});
 assert.equal((await c.execute()).status,'ok');assert.equal((await c.execute()).status,'cooldown');
 for(let i=1;i<24;i++){now+=60000;assert.equal((await c.execute()).status,'ok');}now+=60000;assert.equal((await c.execute()).status,'budget_exhausted');now+=86400000;assert.equal((await c.execute()).status,'ok');
});
test('failure and overlap are contained',async()=>{
 const storage=makeStorage();let finish;const run=()=>new Promise((_,reject)=>{finish=()=>reject(Error('private'));});
 const c=new AgentController({storage,run});const first=c.execute();await new Promise(resolve=>setImmediate(resolve));assert.equal((await c.execute()).status,'busy');assert.equal((await c.disable()).status,'busy');finish();assert.equal((await first).status,'failed');assert.equal((await c.status()).lastStatus,'failed');
});
test('HTTP fails closed; only authenticated fixed routes can reach single agent',async()=>{
 const secret='synthetic-12';let calls=0;
 const env={AGENT_TOKEN:secret,DEAL_AGENT:{getByName(name){assert.equal(name,'owner');return {async fetch(req){if(new URL(req.url).pathname==='/internal/auth'){return new Response(null,{status:req.headers.get('authorization')==='Bearer '+secret?204:401});}calls++;assert.equal(new URL(req.url).hostname,'internal');assert.equal(req.headers.has('authorization'),false);return new Response('ok');}};}}};
 const req=(path,method='GET',token)=>new Request('https://example.test'+path,{method,headers:token?{authorization:'Bearer '+token}:{}});
 assert.equal((await route(req('/health'),{})).status,200);
 assert.equal((await route(req('/api/status'),env)).status,401);
 assert.equal((await route(req('/api/status','GET',secret),{...env,AGENT_TOKEN:''})).status,401);
 assert.equal((await route(req('/api/run','GET',secret),env)).status,405);
 assert.equal((await route(req('/agents/DealAgent/other','GET',secret),env)).status,404);
 assert.equal((await route(req('/api/status?token=x','GET',secret),env)).status,401);
 assert.equal((await route(req('/api/status','GET',secret),env)).status,200);
 assert.equal(calls,1);
});
