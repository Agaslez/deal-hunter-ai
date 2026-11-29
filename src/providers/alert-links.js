// Extract only canonical direct listing links from owner-authorized plain text.
// No redirects, remote fetch, full email retention, or inferred price/availability.
export const MAX_ALERT_BYTES=65536;
export function listingLink(input){
  if(typeof input!=='string'||input.length>2048)return null;
  let u;try{u=new URL(input);}catch{return null;}
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const path=u.pathname;
  let source,id;
  if(['www.kleinanzeigen.de','kleinanzeigen.de'].includes(u.hostname)){
    const m=path.match(/^\/s-anzeige\/[^/]+\/(\d+)-\d+-\d+\/?$/);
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
  }
  import(text,now=Date.now()){
    const links=extractAlertLinks(text);
    return this.db.transaction(()=>{
      let added=0;
      // Remove old entries and cap the inbox; never retain raw input.
      this.db.exec('DELETE FROM alert_candidate WHERE last_seen < ?',now-7*86400000);
      for(const link of links){
        const exists=Array.from(this.db.exec('SELECT id FROM alert_candidate WHERE source=? AND id=?',link.source,link.id)).length>0;
        this.db.exec('INSERT INTO alert_candidate(source,id,url,first_seen,last_seen) VALUES(?,?,?,?,?) ON CONFLICT(source,id) DO UPDATE SET url=excluded.url,last_seen=excluded.last_seen',link.source,link.id,link.url,now,now);
        if(!exists)added++;
      }
      this.db.exec('DELETE FROM alert_candidate WHERE rowid IN (SELECT rowid FROM alert_candidate ORDER BY last_seen DESC,rowid DESC LIMIT -1 OFFSET 1000)');
      return {accepted:links.length,added};
    });
  }
  list(now=Date.now()){
    return Array.from(this.db.exec('SELECT source,id,url,first_seen,last_seen FROM alert_candidate WHERE last_seen >= ? ORDER BY last_seen DESC,rowid DESC LIMIT 100',now-7*86400000)).map(x=>({...x,verification:'unverified',priceCHF:null,active:null,publishedAt:null}));
  }
  clear(){this.db.exec('DELETE FROM alert_candidate');}
}
