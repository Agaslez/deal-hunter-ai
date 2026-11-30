import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {kleinanzeigenListing,connectorBatch} from '../src/providers/kleinanzeigen.js';
import {AlertInbox} from '../src/providers/alert-links.js';
import {ConnectorStore} from '../src/storage/connector.js';
import {authorizeSignedBridge,ingestMessage} from '../src/runtime/alert-bridge.js';
import {route} from '../src/runtime/http.js';
const now=Date.now(),seen=new Date(now).toISOString(),url='https://www.kleinanzeigen.de/s-anzeige/synthetic/1234567890';
const raw={id:1234567890,title:'Synthetic Saeco Incanto',url:url+'?utm_source=x',price:'Zu verschenken',description:'Kaffee kommt aus einer Düse nur tröpfchenweise',lat:0,lon:0.2};
const body=(records=[raw],batchId='synthetic-batch-0001',observedAt=seen)=>JSON.stringify({schemaVersion:1,batchId,observedAt,records});
function port(db){return {exec(q,...p){const s=db.prepare(q);return /^(SELECT|WITH)/i.test(q)?s.all(...p):(s.run(...p),[]);},transaction(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}};}
function setup(db){const p=port(db);return {inbox:new AlertInbox(p),store:new ConnectorStore(p)};}
test('connector shape preserves unknowns, seller symptoms, safe media, canonical short URL and explicit gift',()=>{
 const r=kleinanzeigenListing(raw,seen,now);assert.equal(r.canonicalUrl,url);assert.equal(r.priceAmount,0);assert.equal(r.free,true);assert.equal(r.latitude,0);assert.equal(r.sourcePublishedAt,null);assert.equal(r.availabilityStatus,'unknown');assert.equal(r.verificationStatus,'source_observed');assert.match(r.defectDescription,/wypływ/);assert.equal(r.analysis.profit,null);assert.equal(r.analysis.costRange,null);
 assert.equal(kleinanzeigenListing({...raw,image:'https://evil.test/a'},seen,now).imageUrl,null);
 assert.equal(kleinanzeigenListing({...raw,id:3},seen,now),null);
 assert.equal(kleinanzeigenListing({...raw,url:'https://kleinanzeigen.de.evil.test/s-anzeige/x/123'},seen,now),null);
 assert.equal(kleinanzeigenListing({...raw,title:'De&#x27;Longhi Magnifica S'},seen,now).title,"De'Longhi Magnifica S");
 assert.equal(kleinanzeigenListing({...raw,price:'Zu verschenken',priceEuros:10},seen,now).priceAmount,null);
 assert.equal(kleinanzeigenListing({...raw,description:'Gegen kleine Spende'},seen,now).free,false);
 assert.equal(kleinanzeigenListing({...raw,price:'1 €'},seen,now).priceKind,'symbolic_possible');
 assert.equal(kleinanzeigenListing({...raw,publishedAt:'next week'},seen,now).sourcePublishedAt,null);
});
test('actual connector product types: reject capsule, moka and accessories; retain complete damaged device',()=>{
 const titles=['Dolce Gusto Caffe Maschine','Philips Senseo HD7825 DEFEKT','Espressokocher Alu schwarz -im Tausch gegen Süßes','Milchaufschäumer zu verschenken','Ersatzteile Saeco Incanto','Nur Ersatzteile Jura','Krups Nespresso Kapselmaschine'];
 for(const title of titles)assert.equal(connectorBatch(body([{...raw,title}]),now).rows.length,0,title);
 const batch=connectorBatch(body([{...raw,title:'Nivona Café Romantica Kaffeevollautomat (defekt)',description:'Gerät für Bastler oder als Ersatzteilspender'},raw]),now);assert.equal(batch.rows.length,1);
 assert.throws(()=>connectorBatch(body(Array(101).fill(raw)),now));assert.throws(()=>connectorBatch(body([raw],'short'),now));
});
test('SQLite atomic UPSERT, immutable firstSeen, history, stale observation, restart and replay conflict',()=>{
 const dir=mkdtempSync(join(tmpdir(),'deal-connector-'));let db;
 try{
  const file=join(dir,'data.sqlite');db=new DatabaseSync(file);let {store,inbox}=setup(db);
  const b=connectorBatch(body(),now);assert.equal(store.import(b,'hash',now).notifyCount,1);assert.equal(store.import(b,'hash',now).replayed,true);assert.equal(store.import(b,'hash',now).notifyCount,0);assert.equal(store.import(b,'other',now).httpStatus,409);
  const b2=connectorBatch(body([raw],'synthetic-batch-0002',new Date(now+1000).toISOString()),now+1000);assert.equal(store.import(b2,'h2',now+1000).unchanged,1);
  const b3=connectorBatch(body([{...raw,price:'1 €'}],'synthetic-batch-0003',new Date(now+2000).toISOString()),now+2000);assert.equal(store.import(b3,'h3',now+2000).changed,1);assert.equal(store.history().length,2);
  const old=connectorBatch(body([raw],'synthetic-batch-0004'),now+3000);store.import(old,'h4',now+3000);assert.equal(inbox.list(now+3000)[0].details.priceAmount,1);assert.equal(inbox.list(now+3000)[0].firstSeenAt,seen);
  db.close();db=new DatabaseSync(file);({store,inbox}=setup(db));assert.equal(inbox.list(now+60*86400000).length,1);assert.equal(store.metrics().imported,1);assert.equal(store.history().length,2);
  store.save({source:'kleinanzeigen',id:'1234567890',saved:true});assert.equal(store.saved().length,1);assert.equal(store.import(b,'hash',now).added,1);assert.equal(inbox.list(now).length,1);
 }finally{db?.close();rmSync(dir,{recursive:true,force:true});}
});
test('empty and failed searches preserve the time of last actual record import',()=>{
 const db=new DatabaseSync(':memory:');try{const {store}=setup(db);store.import(connectorBatch(body(),now),'h',now);const previous=store.metrics();store.import(connectorBatch(body([],'synthetic-empty-batch'),now),'h2',now+1000);assert.equal(store.metrics().lastImportAt,previous.lastImportAt);const failed=connectorBatch(JSON.stringify({schemaVersion:1,batchId:'synthetic-failed-batch',observedAt:seen,sourceStatus:'failed',records:[]}),now);store.import(failed,'h3',now+2000);assert.equal(store.metrics().lastImportAt,previous.lastImportAt);assert.equal(store.metrics().lastSuccessfulFetchAt,previous.lastSuccessfulFetchAt);assert.equal(store.metrics().sourceStatus,'FAIL');}finally{db.close();}
});
test('failed history write rolls back the complete batch, including receipt and metrics',()=>{
 const db=new DatabaseSync(':memory:');try{const {store,inbox}=setup(db);db.exec("CREATE TRIGGER fail_history BEFORE INSERT ON listing_history BEGIN SELECT RAISE(ABORT,'test'); END");assert.throws(()=>store.import(connectorBatch(body(),now),'h',now));assert.equal(inbox.list(now).length,0);assert.equal(store.metrics().imported,0);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ingest_receipt').get().n,0);}finally{db.close();}
});
test('rate bound survives reopen and identical retries do not spend budget',()=>{
 const db=new DatabaseSync(':memory:');try{let {store}=setup(db);for(let n=0;n<30;n++)store.import(connectorBatch(body([],`synthetic-batch-${String(n).padStart(4,'0')}`),now),'h',now);store=setup(db).store;assert.equal(store.import(connectorBatch(body([],'synthetic-batch-1000'),now),'h',now).httpStatus,429);assert.equal(store.import(connectorBatch(body([],'synthetic-batch-0000'),now),'h',now).replayed,true);}finally{db.close();}
});
test('Ed25519 authorization binds body, nonce, route and freshness; revoked verifier fails closed',async()=>{
 const {publicKey,privateKey}=generateKeyPairSync('ed25519'),timestamp=String(now),nonce='synthetic-nonce-0001',text=body([raw],nonce),key=publicKey.export({format:'jwk'}).x;
 const signature=sign(null,Buffer.from(ingestMessage(timestamp,nonce,text)),privateKey).toString('base64url');
 const make=(change={})=>new Request('https://example.test/api/bridge/alerts',{method:'POST',headers:{'content-type':'application/json','x-ingest-timestamp':timestamp,'x-ingest-nonce':nonce,'x-ingest-signature':signature,...change},body:text});
 assert.equal(await authorizeSignedBridge(make(),{INGEST_PUBLIC_KEY:key},text,now),true);assert.equal(await authorizeSignedBridge(make(),{INGEST_PUBLIC_KEY:''},text,now),false);assert.equal(await authorizeSignedBridge(make(),{INGEST_PUBLIC_KEY:key},text+' ',now),false);assert.equal(await authorizeSignedBridge(make(),{INGEST_PUBLIC_KEY:key},text,now+300001),false);assert.equal(await authorizeSignedBridge(make({'x-ingest-nonce':'synthetic-different-01'}),{INGEST_PUBLIC_KEY:key},text,now),false);
 let calls=0;const env={INGEST_PUBLIC_KEY:key,AGENT_TOKEN:'synthetic-12',DEAL_AGENT:{getByName(){return {fetch:async r=>{calls++;assert.equal(new URL(r.url).pathname,'/internal/connector/import');return new Response('{}');}};}}};
 assert.equal((await route(make(),env)).status,200);assert.equal(calls,1);assert.equal((await route(make({'x-ingest-signature':'x'.repeat(86)}),env)).status,401);
 const oversized=new Request('https://example.test/api/bridge/alerts',{method:'POST',headers:{'content-type':'application/json','x-ingest-signature':signature},body:'x'.repeat(65537)});assert.equal((await route(oversized,env)).status,413);
});
test('public telemetry excludes records, location, settings and credentials',async()=>{
 const env={BUILD_COMMIT:'synthetic',DEAL_AGENT:{getByName(){return {fetch:async()=>new Response(JSON.stringify({imported:1,rejected:1,sourceStatus:'PASS'}))};}}};
 const result=await route(new Request('https://example.test/api/progress'),env);assert.equal(result.status,200);const text=await result.text();for(const term of ['location','records','privateKey','authorization'])assert.equal(text.includes(term),false);
});

test('structured imports reject wanted ads and branded cleaning supplies before ranking',()=>{
 const row = title => ({...raw,title});
 for(const title of ['Suche defekten Kaffeevollautomaten','Saeco Reinigungstabletten','Jura Coffee Oil Remover']){
   assert.equal(connectorBatch(body([row(title)]),now).rejected,1);
 }
 const [machine]=connectorBatch(body([row('Kaffeevollautomat mit Reinigungstabletten &amp; Zubeh&ouml;r')]),now).rows;
 assert.equal(machine.title,'Kaffeevollautomat mit Reinigungstabletten & Zubehör');
});

test('Apple queue survives replay and restart, uses encrypted Web Push and retries with the same topic',async()=>{
 const {validateSubscription,deliverPush,signingKeys}=await import('../src/runtime/apple-push.js');
 const db=new DatabaseSync(':memory:');
 try{
   const {store}=setup(db);
   const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
   const p256dh=Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url');
   const keys={p256dh,auth:Buffer.alloc(16,7).toString('base64url')};
   await assert.rejects(validateSubscription({endpoint:'https://example.org/test',keys}));
   const sub=await validateSubscription({endpoint:'https://web.push.apple.com/synthetic',keys});
   store.put('appleSubscription',sub);
   const batch=connectorBatch(body(),now);
   assert.equal(store.import(batch,'hash',now).notifyCount,0);
   assert.equal(store.import(batch,'hash',now).replayed,true);
   assert.equal(store.import({...batch,batchId:'synthetic-another-batch'},'another',now).added,0);
   const restarted=setup(db).store;
   assert.equal((await signingKeys(store)).publicKey,(await signingKeys(restarted)).publicKey);
   const topics=[];
   const send=async(endpoint,init)=>{
     assert.equal(endpoint,sub.endpoint);
     assert.equal(init.redirect,'error');
     assert.match(init.headers.get('authorization'),/^vapid /);
     assert.equal(init.headers.get('content-encoding'),'aes128gcm');
     assert.equal(init.body.byteLength,4096);
     topics.push(init.headers.get('topic'));
     return new Response(null,{status:topics.length===1?429:201,headers:{'retry-after':'600'}});
   };
   await deliverPush(restarted,send,now);
   await deliverPush(restarted,send,now+599999);
   assert.equal(topics.length,1);
   await deliverPush(restarted,send,now+600000);
   await deliverPush(restarted,send,now+700000);
   assert.equal(topics.length,2);
   assert.equal(topics[0],topics[1]);
   assert.equal(db.prepare('SELECT count(*) n FROM push_queue').get().n,0);
   assert.equal(restarted.get('pushLastAcceptedAt'),new Date(now+600000).toISOString());
 }finally{db.close();}
});

test('recognizes complete model titles while keeping named spare parts and requests out',()=>{
 for(const title of ['Miele Einbau-Kaffeemaschine CVA4085 gebraucht','Melitta Caffeo Barista T – defekt']){
   assert.equal(connectorBatch(body([{...raw,title,description:''}]),now).rows.length,1);
 }
 for(const title of ['Miele CVA 4085 Wassertank','Melitta Caffeo Barista T Bedienungsanleitung','Suche Melitta Caffeo Barista T']){
   assert.equal(connectorBatch(body([{...raw,title,description:''}]),now).rows.length,0);
 }
});

test('mixed batch keeps review prices for inspection and queues only ordinary new offers',()=>{
 const db=new DatabaseSync(':memory:');
 try{
   const {store}=setup(db);
   const records=[raw,{...raw,id:1234567891,url:url.replace('7890','7891'),price:'1 €'},
     {...raw,id:1234567892,url:url.replace('7890','7892'),price:'Zu verschenken',description:'Festpreis: 180 EUR'}];
   const batch=connectorBatch(body(records),now);
   const result=store.import(batch,'price-risk',now);
   assert.equal(result.added,3);
   assert.equal(result.notifyCount,1);
   assert.equal(store.import(batch,'price-risk',now).notifyCount,0);
 }finally{db.close();}
});
