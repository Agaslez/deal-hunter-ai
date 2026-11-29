import {normalize,DOMAINS} from './normalize.js';
import {rankOffers} from '../core.js';

export class MemoryObservationStore {
  #records = new Map();
  async observe(offer) {
    const key=JSON.stringify([offer.source,offer.id]);
    const signature=JSON.stringify([offer.price,offer.currency,offer.active,offer.saleType,offer.condition]);
    const previous=this.#records.get(key);
    this.#records.set(key,signature);
    return previous===undefined?'new':previous===signature?'unchanged':'changed';
  }
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fetchBounded(provider,{attempts,timeoutMs,backoffMs}) {
  for(let i=0;i<attempts;i++){
    const controller=new AbortController();
    let timer;
    try{
      const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('timeout'));},timeoutMs);});
      const result=await Promise.race([Promise.resolve().then(()=>provider.search({signal:controller.signal})),timeout]);
      if(!Array.isArray(result)) throw new Error('invalid response');
      if(result.length>1000) throw new Error('provider result exceeds cap');
      return result;
    }catch{if(i+1===attempts) throw new Error('provider failed');}
    finally{clearTimeout(timer);controller.abort();}
    await sleep(backoffMs*(i+1));
  }
}
export async function ingest(providers,{store=new MemoryObservationStore(),now=Date.now(),attempts=2,timeoutMs=3000,backoffMs=100,allowLive=false}={}){
  if(!Number.isInteger(attempts)||attempts<1||attempts>3||!Number.isFinite(timeoutMs)||timeoutMs<1||timeoutMs>30000||!Number.isFinite(backoffMs)||backoffMs<0||backoffMs>10000)throw new RangeError('invalid retry budget');
  const reports=[],events=[],offers=[],seen=new Set();
  for(const p of providers){
    if(!p||!Object.hasOwn(DOMAINS,p.source)||seen.has(p.source))continue;
    seen.add(p.source);
    if(p.mode!=='fixture'&&!(allowLive&&p.mode==='live')){reports.push({source:p.source,status:'disabled'});continue;}
    let rows;try{rows=await fetchBounded(p,{attempts,timeoutMs,backoffMs});}catch{reports.push({source:p.source,status:'failed'});continue;}
    let invalid=0;const batch=new Map();
    for(const row of rows){const o=normalize(p.source,row,now);if(!o){invalid++;continue;}batch.set(o.id,o);}
    let accepted=0;
    for(const o of batch.values()){
      try{const type=await store.observe(o);if(!['new','changed','unchanged'].includes(type))throw new Error('bad store response');events.push({source:o.source,id:o.id,type});offers.push(o);accepted++;}
      catch{reports.push({source:p.source,status:'storage_failed'});break;}
    }
    reports.push({source:p.source,status:accepted===batch.size?'ok':'partial',accepted,invalid});
  }
  return {reports,events,offers,ranked:rankOffers(offers,{now})};
}
