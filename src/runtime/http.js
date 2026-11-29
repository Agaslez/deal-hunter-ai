import {uiAsset} from '../ui/assets.js';
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
export const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
async function digest(value){return new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));}
export async function authorized(request,secret){
 if(typeof secret!=='string'||secret.length<32||secret.length>512)return false;
 const value=request.headers.get('authorization');
 if(!value?.startsWith('Bearer ')||value.length>519)return false;
 const [a,b]=await Promise.all([digest(value.slice(7)),digest(secret)]);
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
async function readAlert(request){
  const length=request.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>65536))throw new RangeError('too large');
  if(!request.body)return '';
  const reader=request.body.getReader();const decoder=new TextDecoder('utf-8',{fatal:true});let bytes=0,text='';
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>65536){await reader.cancel();throw new RangeError('too large');}text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}finally{reader.releaseLock();}
}
export async function route(request,env){
 const {pathname,search}=new URL(request.url);
 if(!search&&request.method==='GET'){const asset=uiAsset(pathname);if(asset)return asset;}
 if(pathname==='/health'&&request.method==='GET')return json({status:'ok',mode:'fixture',live:false});
 if(search||!await authorized(request,env.AGENT_TOKEN))return json({error:'unauthorized'},401);
 const routes={'/api/status':'GET','/api/offers':'GET','/api/run':'POST','/api/enable':'POST','/api/disable':'POST','/api/alerts':'GET','/api/alerts/import':'POST','/api/alerts/clear':'POST'};
 const method=routes[pathname];
 if(!Object.hasOwn(routes,pathname))return json({error:'not_found'},404);
 if(request.method!==method)return json({error:'method_not_allowed'},405);
 let body;
 if(pathname==='/api/alerts/import'){
   if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='text/plain')return json({error:'unsupported_media_type'},415);
   try{body=await readAlert(request);}catch{return json({error:'invalid_or_oversize_alert'},413);}
 }
 try{return await env.DEAL_AGENT.getByName('owner').fetch(new Request('https://internal'+pathname,{method,...(body!==undefined?{body,headers:{'content-type':'text/plain'}}:{})}));}catch{return json({error:'runtime_unavailable'},503);}
}
