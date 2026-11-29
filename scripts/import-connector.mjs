import {readFile} from 'node:fs/promises';
import {createPrivateKey,sign,randomUUID} from 'node:crypto';
import {ingestMessage} from '../src/runtime/alert-bridge.js';
// Local credential file only; never print private material, listings or auth headers.
const [keyPath,inputPath]=process.argv.slice(2);
if(!keyPath||!inputPath)throw Error('Usage: node scripts/import-connector.mjs PRIVATE_KEY_FILE INPUT_JSON');
const key=createPrivateKey(await readFile(keyPath));
const input=JSON.parse(await readFile(inputPath,'utf8'));
const batch=Array.isArray(input)?{schemaVersion:1,batchId:randomUUID(),observedAt:new Date().toISOString(),records:input}:input;
const body=JSON.stringify(batch),timestamp=String(Date.now());
const signature=sign(null,Buffer.from(ingestMessage(timestamp,batch.batchId,body)),key).toString('base64url');
let last;
for(let attempt=0;attempt<3;attempt++){
 try{
  const r=await fetch('https://deal-hunter-ai-gpt.stt-pitek.workers.dev/api/bridge/alerts',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{'content-type':'application/json','x-ingest-timestamp':timestamp,'x-ingest-nonce':batch.batchId,'x-ingest-signature':signature},body});
  const result=await r.json();
  if(!r.ok){if(r.status<500&&r.status!==429){console.error(JSON.stringify({httpStatus:r.status,error:result.error}));process.exit(1);}throw Error('temporary_import_failure');}
  console.log(JSON.stringify({httpStatus:r.status,...result}));process.exit(0);
 }catch{last='import_unavailable';if(attempt<2)await new Promise(r=>setTimeout(r,1000*(attempt+1)));}
}
console.error(last);process.exit(1);
