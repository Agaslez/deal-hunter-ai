import {priceReviewReason} from '../../public/match-candidate.js';
// Extends the existing inbox tables. All batch writes and their receipts are atomic.
export class ConnectorStore {
 constructor(port){
  this.db=port;
  port.exec('CREATE TABLE IF NOT EXISTS push_queue (id TEXT PRIMARY KEY, listing TEXT, due INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0)');
  port.exec('CREATE TABLE IF NOT EXISTS ingest_receipt (id TEXT PRIMARY KEY,hash TEXT NOT NULL,payload TEXT NOT NULL,created INTEGER NOT NULL)');
  port.exec('CREATE TABLE IF NOT EXISTS listing_history (source TEXT NOT NULL,id TEXT NOT NULL,revision INTEGER NOT NULL,payload TEXT NOT NULL,changed INTEGER NOT NULL,PRIMARY KEY(source,id,revision))');
  port.exec('CREATE TABLE IF NOT EXISTS bridge_control (key TEXT PRIMARY KEY,payload TEXT NOT NULL)');
  port.exec('CREATE TABLE IF NOT EXISTS listing_saved (source TEXT NOT NULL,id TEXT NOT NULL,PRIMARY KEY(source,id))');
  port.exec('CREATE TABLE IF NOT EXISTS schema_migration (version INTEGER PRIMARY KEY,applied INTEGER NOT NULL)');
  port.exec('INSERT OR IGNORE INTO schema_migration(version,applied) VALUES(2,?)',Date.now());
 }
 get(key,fallback=null){const [r]=Array.from(this.db.exec('SELECT payload FROM bridge_control WHERE key=?',key));return r?JSON.parse(r.payload):fallback;}
 put(key,value){this.db.exec('INSERT INTO bridge_control(key,payload) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload',key,JSON.stringify(value));}
 metrics(){return this.get('metrics',{lastSuccessfulFetchAt:null,lastImportAt:null,imported:0,rejected:0,sourceStatus:'UNVERIFIED',automationStatus:'UNVERIFIED'});}
 takeRate(now=Date.now()){
  const window=Math.floor(now/3600000),rate=this.get('rate',{window,count:0});
  if(rate.window===window&&rate.count>=30)return false;
  this.put('rate',{window,count:rate.window===window?rate.count+1:1});return true;
 }
 legacyPermit(now=Date.now()){return this.db.transaction(()=>this.takeRate(now));}
 import(batch,hash,now=Date.now()){
  return this.db.transaction(()=>{
   const [prior]=Array.from(this.db.exec('SELECT hash,payload FROM ingest_receipt WHERE id=?',batch.batchId));
   if(prior)return prior.hash===hash?{...JSON.parse(prior.payload),replayed:true,notifyCount:0}:{error:'batch_conflict',httpStatus:409};
   if(!this.takeRate(now))return {error:'rate_limited',httpStatus:429};
   const applePush=Boolean(this.get('appleSubscription'));
   let added=0,changed=0,unchanged=0,eligibleAdded=0;
   for(const row of batch.rows){
    const [old]=Array.from(this.db.exec('SELECT c.first_seen,c.last_seen,e.payload FROM alert_candidate c LEFT JOIN alert_evidence e ON c.source=e.source AND c.id=e.id WHERE c.source=? AND c.id=?',row.source,row.externalId));
    // An older observation must not roll back newer source evidence.
    if(old&&old.last_seen>Date.parse(row.observedAt)){unchanged++;continue;}
    const previous=old?.payload?JSON.parse(old.payload):null;
    const stable=r=>{if(!r)return null;const {observedAt,firstSeenAt,lastSeenAt,...rest}=r;return JSON.stringify(rest);};
    const different=stable(previous)!==stable(row);
    const eligibleNew=!old && Number.isFinite(row.price) && !priceReviewReason(row);
    if(eligibleNew)eligibleAdded++;
    if(eligibleNew && applePush)this.db.exec('INSERT INTO push_queue(id,listing,due) VALUES(?,?,?)',crypto.randomUUID().replaceAll('-',''),row.source+'-'+row.externalId,now);
    if(!old)added++;else if(different)changed++;else unchanged++;
    const seen=Date.parse(row.observedAt);
    this.db.exec('INSERT INTO alert_candidate(source,id,url,first_seen,last_seen) VALUES(?,?,?,?,?) ON CONFLICT(source,id) DO UPDATE SET url=excluded.url,last_seen=excluded.last_seen',row.source,row.externalId,row.canonicalUrl,old?.first_seen??seen,seen);
    this.db.exec('INSERT INTO alert_evidence(source,id,payload) VALUES(?,?,?) ON CONFLICT(source,id) DO UPDATE SET payload=excluded.payload',row.source,row.externalId,JSON.stringify(row));
    if(different){const [rev]=Array.from(this.db.exec('SELECT MAX(revision) AS revision FROM listing_history WHERE source=? AND id=?',row.source,row.externalId));this.db.exec('INSERT INTO listing_history(source,id,revision,payload,changed) VALUES(?,?,?,?,?)',row.source,row.externalId,(rev?.revision??0)+1,JSON.stringify(row),now);}
   }
   const result={accepted:batch.rows.length,added,changed,unchanged,rejected:batch.rejected,batchId:batch.batchId,replayed:false,notifyCount:applePush?0:eligibleAdded};
   this.db.exec('INSERT INTO ingest_receipt(id,hash,payload,created) VALUES(?,?,?,?)',batch.batchId,hash,JSON.stringify(result),now);
   // Replay window is five minutes; receipts persist a month. Current listings are not deleted.
   this.db.exec('DELETE FROM ingest_receipt WHERE created < ?',now-30*86400000);
   const m=this.metrics();
   this.put('metrics',{...m,lastAcceptedCount:batch.sourceStatus==='ok'?batch.rows.length:null,lastSuccessfulFetchAt:batch.sourceStatus==='ok'?[m.lastSuccessfulFetchAt,batch.observedAt].filter(Boolean).sort().at(-1):m.lastSuccessfulFetchAt,lastImportAt:batch.sourceStatus==='ok'&&batch.rows.length?new Date(now).toISOString():m.lastImportAt,lastAttemptAt:new Date(now).toISOString(),imported:m.imported+added,rejected:m.rejected+batch.rejected,sourceStatus:batch.sourceStatus==='ok'?'PASS':'FAIL'});
   return result;
  });
 }
 saved(){return Array.from(this.db.exec('SELECT source,id FROM listing_saved'));}
 save({source,id,saved}){if(!['kleinanzeigen','ricardo'].includes(source)||typeof id!=='string'||!/^\d{1,20}$/.test(id)||typeof saved!=='boolean')throw RangeError('invalid saved listing');if(saved)this.db.exec('INSERT OR IGNORE INTO listing_saved(source,id) VALUES(?,?)',source,id);else this.db.exec('DELETE FROM listing_saved WHERE source=? AND id=?',source,id);return {saved};}
 history(){return Array.from(this.db.exec('SELECT source,id,revision,payload,changed FROM listing_history ORDER BY changed DESC,rowid DESC LIMIT 100')).map(r=>({...r,payload:JSON.parse(r.payload)}));}
}
