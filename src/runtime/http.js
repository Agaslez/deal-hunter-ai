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
export async function route(request,env){
 const {pathname,search}=new URL(request.url);
 if(pathname==='/health'&&request.method==='GET')return json({status:'ok',mode:'fixture',live:false});
 if(search||!await authorized(request,env.AGENT_TOKEN))return json({error:'unauthorized'},401);
 const method=({'/api/status':'GET','/api/offers':'GET','/api/run':'POST','/api/enable':'POST','/api/disable':'POST'})[pathname];
 if(!Object.hasOwn({'/api/status':1,'/api/offers':1,'/api/run':1,'/api/enable':1,'/api/disable':1},pathname))return json({error:'not_found'},404);
 if(request.method!==method)return json({error:'method_not_allowed'},405);
 try{return await env.DEAL_AGENT.getByName('owner').fetch(new Request('https://internal'+pathname,{method}));}catch{return json({error:'runtime_unavailable'},503);}
}
