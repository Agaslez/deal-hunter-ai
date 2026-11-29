// A synchronous SQL port compatible with Durable Object SQLite and Node test adapters.
// Port: exec(query, ...bindings) -> iterable rows; transaction(fn) -> atomic result.
export class SQLiteObservationStore {
  constructor(port){
    this.db=port;
    port.exec('CREATE TABLE IF NOT EXISTS offer_observation (source TEXT NOT NULL, id TEXT NOT NULL, signature TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(source,id))');
    port.exec('CREATE TABLE IF NOT EXISTS observation_outbox (source TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL, event_type TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(source,id,revision))');
  }
  async observe(offer){
    const signature=JSON.stringify([offer.price,offer.currency,offer.active,offer.saleType,offer.condition]);
    return this.db.transaction(()=>{
      const [previous]=Array.from(this.db.exec('SELECT signature, revision FROM offer_observation WHERE source=? AND id=?',offer.source,offer.id));
      const type=!previous?'new':previous.signature===signature?'unchanged':'changed';
      const revision=previous?previous.revision+(type==='changed'?1:0):1;
      const payload=JSON.stringify(offer);
      this.db.exec('INSERT INTO offer_observation(source,id,signature,revision,payload) VALUES(?,?,?,?,?) ON CONFLICT(source,id) DO UPDATE SET signature=excluded.signature,revision=excluded.revision,payload=excluded.payload',offer.source,offer.id,signature,revision,payload);
      if(type!=='unchanged')this.db.exec('INSERT INTO observation_outbox(source,id,revision,event_type,payload) VALUES(?,?,?,?,?)',offer.source,offer.id,revision,type,payload);
      return type;
    });
  }
  pending(limit=100){
    if(!Number.isInteger(limit)||limit<1||limit>1000)throw new RangeError('invalid limit');
    return Array.from(this.db.exec('SELECT source,id,revision,event_type,payload FROM observation_outbox ORDER BY rowid LIMIT ?',limit)).map(row=>({...row,payload:JSON.parse(row.payload)}));
  }
  acknowledge(source,id,revision){
    this.db.exec('DELETE FROM observation_outbox WHERE source=? AND id=? AND revision=?',source,id,revision);
  }
}
export function durableObjectSqlPort(storage){
  return {exec:(query,...bindings)=>storage.sql.exec(query,...bindings),transaction:fn=>storage.transactionSync(fn)};
}
