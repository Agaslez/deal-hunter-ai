import test from 'node:test';
import assert from 'node:assert/strict';
import {validateProfile,queueQuestion,answerQuestion} from '../src/runtime/guide.js';
test('profile validates budget and local radius',()=>{
 const p={goal:'resale',maxPrice:0,place:'Test town',radius:30};
 assert.equal(validateProfile(p).maxPrice,0);
 for(const delta of [{place:''},{radius:-1},{maxPrice:null},{goal:'other'}])assert.throws(()=>validateProfile({...p,...delta}));
});
test('pending reply is idempotent and does not overwrite a previous answer',()=>{
 const data=new Map(),store={get:(k,d)=>data.get(k)??d,put:(k,v)=>data.set(k,v)};
 assert.ok(queueQuestion(store,'Pytanie'));assert.equal(queueQuestion(store,'Następne'),false);
 const id=data.get('guideMessages')[0].id;
 assert.ok(answerQuestion(store,id,'Odpowiedź'));assert.ok(answerQuestion(store,id,'Odpowiedź'));assert.equal(answerQuestion(store,id,'Inna'),false);assert.ok(queueQuestion(store,'Następne'));
});
