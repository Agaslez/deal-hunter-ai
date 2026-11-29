// Owner-defined searches; user navigation only, never server-side scraping.
export function searchTask(raw){
 if(!raw||typeof raw!=='object')return null;
 const term=typeof raw.term==='string'?raw.term.trim().normalize('NFKC'):'';
 const provider=raw.provider;
 if(!term||term.length>100||!/[\p{L}\p{N}]/u.test(term)||!['ricardo','kleinanzeigen'].includes(provider))return null;
 const slug=term.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'');
 if(!slug)return null;
 const place=typeof raw.place==='string'?raw.place.trim().slice(0,100):'';
 const maxPrice=raw.maxPrice===null?null:raw.maxPrice;
 const radiusKm=raw.radiusKm===null?null:raw.radiusKm;
 if(maxPrice!==null&&(typeof maxPrice!=='number'||!Number.isFinite(maxPrice)||maxPrice<0||maxPrice>1000000))return null;
 if(radiusKm!==null&&(!Number.isInteger(radiusKm)||radiusKm<1||radiusKm>500))return null;
 const url=provider==='ricardo'?'https://www.ricardo.ch/de/s/'+encodeURIComponent(slug)+'/':'https://www.kleinanzeigen.de/s-'+encodeURIComponent(slug)+'/k0';
 return {provider,term,place,maxPrice,radiusKm,currency:provider==='ricardo'?'CHF':'EUR',url,mode:'manual_navigation',filtersApplied:false};
}
export class SearchTaskStore{
 constructor(port){this.db=port;port.exec('CREATE TABLE IF NOT EXISTS search_task (id TEXT PRIMARY KEY,payload TEXT NOT NULL,created INTEGER NOT NULL)');}
 list(){return Array.from(this.db.exec('SELECT id,payload FROM search_task ORDER BY created DESC,rowid DESC')).map(r=>({id:r.id,...JSON.parse(r.payload)}));}
 add(raw,now=Date.now()){
  const task=searchTask(raw);if(!task)return {status:'invalid'};
  return this.db.transaction(()=>{
   const existing=this.list();
   const match=existing.find(x=>x.provider===task.provider&&x.term.toLowerCase()===task.term.toLowerCase()&&x.place===task.place&&x.radiusKm===task.radiusKm&&x.maxPrice===task.maxPrice);
   if(match)return {status:'exists',task:match};
   if(existing.length>=20)return {status:'limit'};
   const id=crypto.randomUUID();this.db.exec('INSERT INTO search_task(id,payload,created) VALUES(?,?,?)',id,JSON.stringify(task),now);
   return {status:'created',task:{id,...task}};
  });
 }
 remove(id){if(typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return false;this.db.exec('DELETE FROM search_task WHERE id=?',id);return true;}
}
