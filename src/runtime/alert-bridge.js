// Separate write-only credential; no access to owner APIs or raw email retention.
import {credentialMatches} from './auth.js';
import {listingLink} from '../providers/alert-links.js';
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
