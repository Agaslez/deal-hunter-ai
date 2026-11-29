import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {AuthGate,credentialMatches,AUTH_MAX_FAILURES,AUTH_WINDOW_MS} from '../src/runtime/auth.js';
const secret='synthetic-12';
test('12-character secret supported, 11 rejected, exact comparison',async()=>{assert.equal(secret.length,12);assert.equal(await credentialMatches('Bearer '+secret,secret),true);assert.equal(await credentialMatches('Bearer '+secret.slice(1),secret.slice(1)),false);assert.equal(await credentialMatches('Bearer wrong',secret),false);});
test('persisted failure budget blocks all attempts until window resets',async()=>{const db=new DatabaseSync(':memory:');try{const port={exec(q,...p){const stmt=db.prepare(q);return /^SELECT/i.test(q)?stmt.all(...p):(stmt.run(...p),[]);},transaction(fn){db.exec('BEGIN');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}}};let gate=new AuthGate(port);assert.equal(await gate.check('Bearer '+secret,secret,1000),204);for(let i=0;i<AUTH_MAX_FAILURES;i++)assert.equal(await gate.check('Bearer wrong',secret,1000),401);gate=new AuthGate(port);assert.equal(await gate.check('Bearer '+secret,secret,1001),429);assert.equal(await gate.check('Bearer wrong',secret,1001),429);assert.equal(await gate.check('Bearer '+secret,secret,1000+AUTH_WINDOW_MS),204);}finally{db.close();}});
