import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SQLiteObservationStore} from '../src/storage/sqlite.js';
const sample={source:'ricardo',id:'fixture',price:20,currency:'CHF',active:true,saleType:'fixed',condition:'working'};
function port(db){return {exec(query,...params){const stmt=db.prepare(query);if(/^SELECT/i.test(query))return stmt.all(...params);stmt.run(...params);return [];},transaction(fn){db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}};}
test('observations and outbox survive reopen, deduplicate and retain ordered revisions',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'deal-hunter-'));let db;
 try{const path=join(dir,'test.db');db=new DatabaseSync(path);let store=new SQLiteObservationStore(port(db));assert.equal(await store.observe(sample),'new');db.close();db=new DatabaseSync(path);store=new SQLiteObservationStore(port(db));assert.equal(await store.observe(sample),'unchanged');assert.equal(await store.observe({...sample,price:10}),'changed');assert.deepEqual(store.pending().map(x=>[x.event_type,x.revision]),[['new',1],['changed',2]]);store.acknowledge('ricardo','fixture',1);assert.deepEqual(store.pending().map(x=>x.revision),[2]);assert.equal(await store.observe(sample),'changed');assert.deepEqual(store.pending().map(x=>x.revision),[2,3]);}
 finally{try{db?.close();}finally{rmSync(dir,{recursive:true,force:true});}}
});
test('failed outbox write rolls back observation',async()=>{
 const db=new DatabaseSync(':memory:');try{const p=port(db);const store=new SQLiteObservationStore(p);db.exec("CREATE TRIGGER fail_outbox BEFORE INSERT ON observation_outbox BEGIN SELECT RAISE(ABORT,'fail'); END");await assert.rejects(store.observe(sample));db.exec('DROP TRIGGER fail_outbox');assert.equal(await store.observe(sample),'new');assert.equal(store.pending().length,1);}finally{db.close();}
});
