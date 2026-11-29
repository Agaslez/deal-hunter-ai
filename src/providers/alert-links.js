// Extract only canonical direct listing links from owner-authorized plain text.
// No redirects, remote fetch, full email retention, or inferred price/availability.
import {evidence} from './deal-evidence.js';
export const MAX_ALERT_BYTES=65536;
export function listingLink(input){
  if(typeof input!=='string'||input.length>2048)return null;
  let u;try{u=new URL(input);}catch{return null;}
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const path=u.pathname;
  let source,id;
  if(['www.kleinanzeigen.de','kleinanzeigen.de'].includes(u.hostname)){
    const m=path.match(/^\/s-anzeige\/[^/]+\/(\d+)(?:-\d+-\d+)?\/?$/);
    if(!m)return null;source='kleinanzeigen';id=m[1];
  }else if(['www.ricardo.ch','ricardo.ch'].includes(u.hostname)){
    const m=path.match(/^\/(?:de|fr|it|en)\/a\/[^/]+-(\d+)\/?$/);
    if(!m)return null;source='ricardo';id=m[1];
  }else return null;
  u.search='';u.hash='';return {source,id,url:u.href};
}
export function extractAlertLinks(text){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_ALERT_BYTES)throw new RangeError('invalid alert size');
  const result=new Map();
  for(const match of text.matchAll(/https:\/\/[^\s<>"']+/g)){
    const link=listingLink(match[0].replace(/[),.;!?]+$/,''));
    if(link)result.set(link.source+':'+link.id,link);
    if(result.size>=100)break;
  }
  return [...result.values()];
}
export class AlertInbox{
  constructor(port){
    this.db=port;
    port.exec('CREATE TABLE IF NOT EXISTS alert_candidate (source TEXT NOT NULL,id TEXT NOT NULL,url TEXT NOT NULL,first_seen INTEGER NOT NULL,last_seen INTEGER NOT NULL,PRIMARY KEY(source,id))');
    port.exec('CREATE TABLE IF NOT EXISTS alert_evidence (source TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(source,id))');
  }
  importStructured(text,now=Date.now()){
    const rows=JSON.parse(text);if(!Array.isArray(rows)||rows.length<1||rows.length>100)throw RangeError('expected 1-100 listings');
    const mapped=[];for(const row of rows){if(!row||typeof row!=='object')throw RangeError('invalid listing');const link=listingLink(row.url);const details=link&&evidence(row,link);if(!details)throw RangeError('invalid listing');mapped.push({link,details});}
    const result=this.import(mapped.map(x=>x.link.url).join('\n'),now);
    this.db.transaction(()=>{for(const {link,details} of mapped)this.db.exec('INSERT INTO alert_evidence(source,id,payload) VALUES(?,?,?) ON CONFLICT(source,id) DO UPDATE SET payload=excluded.payload',link.source,link.id,JSON.stringify(details));this.pruneEvidence();});return result;
  }
  pruneEvidence(){this.db.exec('DELETE FROM alert_evidence WHERE NOT EXISTS (SELECT 1 FROM alert_candidate c WHERE c.source=alert_evidence.source AND c.id=alert_evidence.id)');}
  import(text,now=Date.now()){
    const links=extractAlertLinks(text);
    return this.db.transaction(()=>{
      let added=0;
      // Remove old entries and cap the inbox; never retain raw input.
      this.db.exec("DELETE FROM alert_candidate WHERE last_seen < ? AND NOT EXISTS (SELECT 1 FROM alert_evidence e WHERE e.source=alert_candidate.source AND e.id=alert_candidate.id AND json_extract(e.payload,'$.origin')='kleinanzeigen_connector')",now-7*86400000);
      for(const link of links){
        const exists=Array.from(this.db.exec('SELECT id FROM alert_candidate WHERE source=? AND id=?',link.source,link.id)).length>0;
        this.db.exec('INSERT INTO alert_candidate(source,id,url,first_seen,last_seen) VALUES(?,?,?,?,?) ON CONFLICT(source,id) DO UPDATE SET url=excluded.url,last_seen=excluded.last_seen',link.source,link.id,link.url,now,now);
        if(!exists)added++;
      }
      this.db.exec("DELETE FROM alert_candidate WHERE rowid IN (SELECT c.rowid FROM alert_candidate c LEFT JOIN alert_evidence e ON c.source=e.source AND c.id=e.id WHERE COALESCE(json_extract(e.payload,'$.origin'),'')!='kleinanzeigen_connector' ORDER BY c.last_seen DESC,c.rowid DESC LIMIT -1 OFFSET 1000)");
      this.pruneEvidence();return {accepted:links.length,added};
    });
  }
  list(now=Date.now()){
    return Array.from(this.db.exec("SELECT c.source,c.id,c.url,c.first_seen,c.last_seen,e.payload FROM alert_candidate c LEFT JOIN alert_evidence e ON c.source=e.source AND c.id=e.id WHERE c.last_seen >= ? OR json_extract(e.payload,'$.origin')='kleinanzeigen_connector' ORDER BY c.last_seen DESC,c.rowid DESC LIMIT 500",now-7*86400000)).map(({payload,...x})=>({...x,details:payload?JSON.parse(payload):null,firstSeenAt:new Date(x.first_seen).toISOString(),lastSeenAt:new Date(x.last_seen).toISOString(),verification:'unverified',priceCHF:null,active:null,publishedAt:null}));
  }
  clear(){this.db.transaction(()=>{this.db.exec('DELETE FROM alert_candidate');this.db.exec('DELETE FROM alert_evidence');});}
}
