import {runnerKey} from './runner-key.js';
import {authorizeBridge,verifySigned,authorizeSignedBridge,canonicalBatch} from './alert-bridge.js';
import {connectorBatch} from '../providers/kleinanzeigen.js';
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
export const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
async function readAlert(request){
  const length=request.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>65536))throw new RangeError('too large');
  if(!request.body)return '';
  const reader=request.body.getReader();const decoder=new TextDecoder('utf-8',{fatal:true});let bytes=0,text='';
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>65536){await reader.cancel();throw new RangeError('too large');}text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}finally{reader.releaseLock();}
}
export async function route(request,env){
 const {pathname,search}=new URL(request.url);
 if(pathname==='/health'&&request.method==='GET')return json({status:'ok',mode:'fixture',live:false,commit:env.BUILD_COMMIT??null,workflow:env.BUILD_WORKFLOW??null});
 if(pathname==='/api/progress'&&request.method==='GET'&&!search){
  try{const r=await env.DEAL_AGENT.getByName('owner').fetch(new Request('https://internal/internal/telemetry'));const m=await r.json();return json({...m,serverTime:new Date().toISOString(),deployedCommit:env.BUILD_COMMIT??null,deployedWorkflow:env.BUILD_WORKFLOW??null});}catch{return json({error:'telemetry_unavailable'},503);}
 }
 if(['/api/guide/runner/context','/api/guide/runner/answer'].includes(pathname)){
   if(search||request.method!=='POST'||new URL(request.url).protocol!=='https:')return json({error:'unauthorized'},401);
   const action=pathname.split('/').at(-1);
   let body;try{body=await readAlert(request);}catch{return json({error:'invalid_body'},413);}
   const valid=await verifySigned(request,env.GUIDE_RUNNER_KEY??runnerKey,body,Date.now(),(t,n,b)=>['deal-guide-v1',action,t,n,b].join('\n'));
   if(!valid)return json({error:'unauthorized'},401);
   return env.DEAL_AGENT.getByName('owner').fetch(new Request('https://internal/internal/guide/'+action,{method:'POST',body}));
 }
 if(pathname==='/api/bridge/alerts'){
   const u=new URL(request.url),localTest=env.ALLOW_INSECURE_LOCAL_TESTS==='true'&&['127.0.0.1','localhost'].includes(u.hostname);
   if(search||(u.protocol!=='https:'&&!localTest))return json({error:'unauthorized'},401);
   const signed=request.headers.has('x-ingest-signature');
   if(!signed&&!await authorizeBridge(request,env))return json({error:'unauthorized'},401);
   if(request.method!=='POST')return json({error:'method_not_allowed'},405);
   if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'unsupported_media_type'},415);
   let text;try{text=await readAlert(request);}catch{return json({error:'invalid_or_oversize_alert'},413);}
   if(signed&&!await authorizeSignedBridge(request,env,text))return json({error:'unauthorized'},401);
   if(text.trimStart().startsWith('{')){
    let batch;try{batch=connectorBatch(text);if(signed&&request.headers.get('x-ingest-nonce')!==batch.batchId)throw RangeError('nonce mismatch');}catch{return json({error:'invalid_batch'},400);}
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
    try{return await env.DEAL_AGENT.getByName('owner').fetch(new Request('https://internal/internal/connector/import',{method:'POST',body:JSON.stringify({batch,hash})}));}catch{return json({error:'runtime_unavailable'},503);}
   }
   if(signed)return json({error:'structured_batch_required'},400);
   let links;try{links=canonicalBatch(text);}catch{return json({error:'invalid_batch'},400);}
   try{return await env.DEAL_AGENT.getByName('owner').fetch(new Request('https://internal/api/alerts/import',{method:'POST',body:links,headers:{'content-type':'text/plain','x-import-bridge':'1'}}));}catch{return json({error:'runtime_unavailable'},503);}
 }
 const credential=request.headers.get('authorization');
 if(search||!credential?.startsWith('Bearer ')||credential.length>519||typeof env.AGENT_TOKEN!=='string'||env.AGENT_TOKEN.length<12||env.AGENT_TOKEN.length>512)return json({error:'unauthorized'},401);
 let agent;
 try{
  agent=env.DEAL_AGENT.getByName('owner');
  const access=await agent.fetch(new Request('https://internal/internal/auth',{method:'POST',headers:{authorization:credential}}));
  if(access.status===429)return new Response(JSON.stringify({error:'too_many_attempts'}),{status:429,headers:{...headers,'retry-after':'60'}});
  if(access.status!==204)return json({error:'unauthorized'},401);
 }catch{return json({error:'runtime_unavailable'},503);}
 const routes={'/api/push/key':'GET','/api/push/enable':'POST','/api/push/disable':'POST','/api/guide':'GET','/api/guide/profile':'POST','/api/guide/question':'POST','/api/status':'GET','/api/offers':'GET','/api/run':'POST','/api/enable':'POST','/api/disable':'POST','/api/alerts':'GET','/api/alerts/import':'POST','/api/alerts/clear':'POST','/api/search-tasks':'GET','/api/search-tasks/add':'POST','/api/search-tasks/remove':'POST','/api/listings/saved':'GET','/api/listings/save':'POST','/api/listings/history':'GET','/api/settings':'GET','/api/settings/update':'POST'};
 const method=routes[pathname];
 if(!Object.hasOwn(routes,pathname))return json({error:'not_found'},404);
 if(request.method!==method)return json({error:'method_not_allowed'},405);
 let body;
 if(['/api/push/enable','/api/guide/profile','/api/guide/question','/api/alerts/import','/api/search-tasks/add','/api/search-tasks/remove','/api/listings/save','/api/settings/update'].includes(pathname)){
   if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='text/plain')return json({error:'unsupported_media_type'},415);
   try{body=await readAlert(request);}catch{return json({error:'invalid_or_oversize_alert'},413);}
 }
 try{return await agent.fetch(new Request('https://internal'+pathname,{method,...(body!==undefined?{body,headers:{'content-type':'text/plain'}}:{})}));}catch{return json({error:'runtime_unavailable'},503);}
}
