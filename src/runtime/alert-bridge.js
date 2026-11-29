// Separate write-only credential; no access to owner APIs or raw email retention.
import {credentialMatches} from './auth.js';
import {listingLink} from '../providers/alert-links.js';
import {ingestPublicKey} from './ingest-key.js';
export const ingestMessage=(timestamp,nonce,body)=>'deal-hunter-ingest-v1\nPOST\n/api/bridge/alerts\n'+timestamp+'\n'+nonce+'\n'+body;
export async function authorizeSignedBridge(request,env,body,now=Date.now()){
 return verifySigned(request,env.INGEST_PUBLIC_KEY??ingestPublicKey,body,now,ingestMessage);
}
export async function verifySigned(request,key,body,now,message){
 const timestamp=request.headers.get('x-ingest-timestamp'),nonce=request.headers.get('x-ingest-nonce'),signature=request.headers.get('x-ingest-signature');
 if(typeof key!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(key)||!/^\d{13}$/.test(timestamp??'')||Math.abs(now-Number(timestamp))>300000||!/^[a-zA-Z0-9_-]{16,100}$/.test(nonce??'')||!/^[A-Za-z0-9_-]{86}$/.test(signature??''))return false;
 try{
  const binary=atob(signature.replace(/-/g,'+').replace(/_/g,'/')+'==');
  const publicKey=await crypto.subtle.importKey('jwk',{kty:'OKP',crv:'Ed25519',x:key},{name:'Ed25519'},false,['verify']);
  return await crypto.subtle.verify('Ed25519',publicKey,Uint8Array.from(binary,c=>c.charCodeAt(0)),new TextEncoder().encode(message(timestamp,nonce,body)));
 }catch{return false;}
}
export async function authorizeBridge(request,env){
 const secret=env.ALERT_INGEST_TOKEN;
 return typeof secret==='string'&&/^[a-f0-9]{64}$/i.test(secret)&&secret!==env.AGENT_TOKEN&&await credentialMatches(request.headers.get('authorization'),secret);
}
export function canonicalBatch(text){
 const rows=JSON.parse(text);
 if(!Array.isArray(rows)||rows.length<1||rows.length>100)throw RangeError('invalid batch');
 const unique=new Map();
 for(const row of rows){const link=listingLink(row);if(!link)throw RangeError('invalid link');unique.set(link.source+':'+link.id,link.url);}
 return [...unique.values()].join('\n');
}
