import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {ingestMessage} from '../src/runtime/alert-bridge.js';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
const dir=await mkdtemp(join(tmpdir(),'deal-agent-workerd-'));
const port=8792;
const url='http://127.0.0.1:'+port;
const token='synthetic-12';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const publicVerifier=publicKey.export({format:'jwk'}).x;
let processHandle, exited;
function start(){
  processHandle=spawn('npm',['exec','--','wrangler','dev','--local','--ip','127.0.0.1','--port',String(port),'--persist-to',dir,'--var','AGENT_TOKEN:'+token,'--var','ALERT_INGEST_TOKEN:'+'a'.repeat(64),'--var','INGEST_PUBLIC_KEY:'+publicVerifier,'--var','ALLOW_INSECURE_LOCAL_TESTS:true'],{stdio:'inherit',detached:true,env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false'}});
  exited=new Promise(resolve=>{processHandle.once('exit',resolve);processHandle.once('error',resolve);});
}
async function stop(){
  if(!processHandle)return;
  try{process.kill(-processHandle.pid,'SIGTERM');}catch{}
  await Promise.race([exited,delay(5000)]);
  try{process.kill(-processHandle.pid,'SIGKILL');}catch{}
  processHandle=null;
}
async function request(path,{method='GET',auth=true}={}){
  const r=await fetch(url+path,{method,headers:auth?{authorization:'Bearer '+token}:{},signal:AbortSignal.timeout(5000)});
  return {status:r.status,body:await r.json()};
}
async function ready(){
  for(let n=0;n<120;n++){
    try{const r=await request('/health',{auth:false});if(r.status===200&&r.body.mode==='fixture')return;}catch{}
    if(processHandle.exitCode!==null)throw Error('Wrangler exited before ready');
    await delay(500);
  }
  throw Error('local workerd did not become ready');
}
try{
  start();await ready();
  const progress=await fetch(url+'/progress/');assert.equal(progress.status,200);assert.match(await progress.text(),/Postęp projektu/);
  const report=await fetch(url+'/progress/report.json');assert.equal(report.status,200);assert.equal((await report.json()).items.length,15);
  const progressManifest=await fetch(url+'/progress/manifest.webmanifest');assert.equal((await progressManifest.json()).start_url,'/progress/');
  const shell=await fetch(url+'/');assert.equal(shell.status,200);assert.match(await shell.text(),/DEAL HUNTER/);
  const manifest=await fetch(url+'/manifest.webmanifest');assert.equal(manifest.status,200);assert.equal((await manifest.json()).display,'standalone');
  for(const path of ['/app.js','/app.css','/sw.js','/icon.svg'])assert.equal((await fetch(url+path)).status,200);
  assert.equal((await fetch(url+'/api/status')).status,401);
  assert.equal((await request('/api/status',{auth:false})).status,401);
  const taskResponse=await fetch(url+'/api/search-tasks/add',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'text/plain'},body:JSON.stringify({provider:'ricardo',term:'Synthetic TV',place:'Test town',radiusKm:50,maxPrice:0})});
  assert.equal(taskResponse.status,200);const task=(await taskResponse.json()).task;
  assert.equal(task.filtersApplied,false);assert.equal((await request('/api/search-tasks',{auth:false})).status,401);
  const fixtureLink='https://www.ricardo.ch/de/a/synthetic-1234567890/';
  const imported=await fetch(url+'/api/alerts/import',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'text/plain'},body:'fixture '+fixtureLink+'?tracking=private'});
  assert.equal(imported.status,200);assert.equal((await imported.json()).added,1);
  assert.equal((await request('/api/alerts',{auth:false})).status,401);
  const bridge=await fetch(url+'/api/bridge/alerts',{method:'POST',headers:{authorization:'Bearer '+'a'.repeat(64),'content-type':'application/json'},body:JSON.stringify([fixtureLink])});
  assert.equal(bridge.status,200);assert.equal((await bridge.json()).added,0);
  assert.equal((await fetch(url+'/api/bridge/alerts',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify([fixtureLink])})).status,401);
  const candidates=(await request('/api/alerts')).body.candidates;
  assert.equal(candidates.length,1);assert.equal(candidates[0].url,fixtureLink);assert.equal(candidates[0].active,null);
  assert.equal((await request('/api/run')).status,405);
  assert.equal((await request('/api/status')).body.enabled,false);
  const run=await request('/api/run',{method:'POST'});
  assert.equal(run.body.status,'ok');assert.equal(run.body.counts.offers,2);
  assert.equal((await request('/api/offers')).body.offers.length,2);
  assert.equal((await request('/api/run',{method:'POST'})).body.status,'cooldown');
  assert.equal((await request('/api/enable',{method:'POST'})).body.status,'enabled');
  const connectorRecord={schemaVersion:1,batchId:'synthetic-workerd-batch-01',observedAt:new Date().toISOString(),records:[{id:1234567891,url:'https://www.kleinanzeigen.de/s-anzeige/synthetic/1234567891',title:'Synthetic Saeco Incanto',price:'Zu verschenken'}]};
  const signedBody=JSON.stringify(connectorRecord),timestamp=String(Date.now()),nonce=connectorRecord.batchId;
  const signature=sign(null,Buffer.from(ingestMessage(timestamp,nonce,signedBody)),privateKey).toString('base64url');
  const importConnector=()=>fetch(url+'/api/bridge/alerts',{method:'POST',headers:{'content-type':'application/json','x-ingest-timestamp':timestamp,'x-ingest-nonce':nonce,'x-ingest-signature':signature},body:signedBody});
  const first=await importConnector();assert.equal(first.status,200);assert.equal((await first.json()).added,1);assert.equal((await (await importConnector()).json()).replayed,true);
  await stop();start();await ready();
  assert.equal((await (await importConnector()).json()).replayed,true);
  assert.equal((await (await fetch(url+'/api/progress')).json()).imported,1);
  assert.equal((await request('/api/listings/history')).body.history.length,1);
  const status=(await request('/api/status')).body;
  assert.equal((await request('/api/search-tasks')).body.tasks[0].id,task.id);
  const removeTask=await fetch(url+'/api/search-tasks/remove',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'text/plain'},body:task.id});
  assert.equal(removeTask.status,200);assert.equal((await request('/api/search-tasks')).body.tasks.length,0);
  assert.equal((await request('/api/alerts')).body.candidates.length,2);
  assert.equal((await request('/api/alerts/clear',{method:'POST'})).body.status,'cleared');
  assert.equal((await request('/api/alerts')).body.candidates.length,0);
  assert.equal(status.enabled,true);assert.equal(status.runs,1);
  assert.equal((await request('/api/offers')).body.offers.length,2);
  assert.equal((await request('/api/disable',{method:'POST'})).body.status,'disabled');
  assert.equal((await request('/api/status')).body.enabled,false);
  assert.equal((await request('/api/push/key',{auth:false})).status,401);
  const serverKey=(await request('/api/push/key')).body;
  assert.deepEqual(Object.keys(serverKey),['publicKey']);
  assert.equal(serverKey.publicKey.length,87);
  const registration=await fetch(url+'/api/push/enable',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'text/plain'},body:JSON.stringify({endpoint:'https://web.push.apple.com/synthetic-test',keys:{p256dh:serverKey.publicKey,auth:Buffer.alloc(16,7).toString('base64url')}})});
  assert.equal(registration.status,200);
  assert.equal((await request('/api/status')).body.push.enabled,true);
  assert.equal((await request('/api/push/disable',{method:'POST'})).status,200);
  assert.equal((await request('/api/status')).body.push.enabled,false);
  for(let i=0;i<10;i++)assert.equal((await fetch(url+'/api/status',{headers:{authorization:'Bearer wrong'}})).status,401);
  assert.equal((await request('/api/status')).status,429);
  console.log('PLATFORM_SMOKE_PASS: real local workerd, auth, SQLite persistence across restart, alarm enable/disable and run controls. Synthetic listings only.');
}finally{await stop();await rm(dir,{recursive:true,force:true});}
