import PostalMime from 'postal-mime';
import {extractAlertLinks} from '../providers/alert-links.js';
const LIMIT=256*1024;
const domainOf=address=>typeof address==='string'&&/^[^\s@<>]+@[a-z0-9.-]+$/i.test(address)?address.split('@').at(-1).toLowerCase():null;
function dmarcDomain(header){
 // The trusted platform prepends its own Authentication-Results. Ignore later headers.
 const first=String(header??'').split(',')[0];
 const segments=first.split(';').map(s=>s.trim());
 if(segments.shift()?.toLowerCase()!=='mx.cloudflare.net')return null;
 const results=segments.filter(s=>/^dmarc\s*=/i.test(s));
 if(results.length!==1)return null;
 const m=results[0].match(/^dmarc\s*=\s*pass\b[^;]*\bheader\.from\s*=\s*([a-z0-9.-]+)(?:\s|$)/i);
 return m?m[1].toLowerCase():null;
}
async function readBounded(stream){
 const reader=stream.getReader();let size=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMIT){await reader.cancel();throw Error('oversize');}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let pos=0;for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.byteLength;}return bytes;
}
export async function receiveAlertEmail(message,env){
 const reject=reason=>{message.setReject(reason);return undefined;};
 const recipient=String(env.ALERT_RECIPIENT??'').trim().toLowerCase();
 const domains=new Set(String(env.ALERT_SENDER_DOMAINS??'').split(',').map(x=>x.trim().toLowerCase()).filter(x=>/^[a-z0-9.-]+$/.test(x)));
 if(env.ALERT_EMAIL_ENABLED!=='true'||!recipient||!domains.size)return reject('Alert receiver disabled');
 if(String(message.to??'').toLowerCase()!==recipient)return reject('Recipient not allowed');
 const authenticated=dmarcDomain(message.headers.get('authentication-results'));
 if(!authenticated||!domains.has(authenticated))return reject('Sender authentication required');
 if(!Number.isFinite(message.rawSize)||message.rawSize<1||message.rawSize>LIMIT)return reject('Message too large');
 let links;
 try{
  const mail=await PostalMime.parse(await readBounded(message.raw),{maxNestingDepth:16,maxPartCount:64,maxHeadersSize:32768,maxRfc822NestingDepth:0,forceRfc822Attachments:true,maxForwardedAddresses:64});
  const fromHeaders=mail.headers.filter(h=>h.key.toLowerCase()==='from');
  if(fromHeaders.length!==1||domainOf(mail.from?.address)!==authenticated)return reject('Sender mismatch');
  const text=(mail.text??'')+' '+(mail.html??'').replaceAll('&amp;','&');
  // The import parser enforces a separate 64 KiB limit. Never render HTML or fetch links.
  links=extractAlertLinks(text);
 }catch{return reject('Invalid alert content');}
 if(!links.length)return; // Valid sender but no direct canonical listing URL.
 const response=await env.DEAL_AGENT.getByName('owner').fetch(new Request('https://internal/api/alerts/import',{method:'POST',headers:{'content-type':'text/plain'},body:links.map(x=>x.url).join('\n')}));
 if(!response.ok)throw Error('Alert storage failed');
}
