import {listingLink} from './alert-links.js';
import {parsePrice,conditionClaim} from './deal-evidence.js';
import {coordinates} from '../../public/match-candidate.js';
import {repairHint} from '../../public/repair-triage.js';
import {coffeeCategory,symptomReview} from '../../public/listing-analysis.js';

const clean=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const decode=s=>s.replace(/&#(?:x([0-9a-f]+)|(\d+));/gi,(_,hex,dec)=>{const n=parseInt(hex??dec,hex?16:10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}).replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
function date(value,now){if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT/.test(value))return null;const n=Date.parse(value);return Number.isFinite(n)&&n<=now?new Date(n).toISOString():null;}
function image(value){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='img.kleinanzeigen.de'&&!u.username&&!u.password&&!u.port&&u.pathname.startsWith('/api/v1/prod-ads/images/')?u.href:null;}catch{return null;}}

// No remote requests. Connector data and seller claims are untrusted evidence.
export function kleinanzeigenListing(raw,observedAt,now=Date.now()){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const link=listingLink(raw.canonicalUrl??raw.url);
 if(!link||link.source!=='kleinanzeigen')return null;
 const externalId=String(raw.externalId??raw.id??link.id);
 if(externalId!==link.id||!/^\d{1,20}$/.test(externalId))return null;
 const title=decode(clean(raw.title,512)),description=decode(clean(raw.description??raw.descriptionSnippet,4000));
 const seen=date(observedAt,now);if(!title||!seen)return null;
 const numeric=typeof raw.priceAmount==='number'?raw.priceAmount:typeof raw.priceEuros==='number'?raw.priceEuros:null;
 let priceAmount=numeric===null?parsePrice(raw.price):parsePrice(numeric);
 const priceText=clean(raw.price,120);
 const explicitFree=/^(zu verschenken|gratis|kostenlos|free)$/i.test(priceText);
 const contradictory=explicitFree&&numeric!==null&&numeric!==0;
 if(contradictory)priceAmount=null;
 const swap=/\b(?:tausch\w*|spende\w*|symbolisch\w*|platzhalter\w*|vb|verhandlungsbasis|gegen\s+(?:süß|suess|schokolade|kaffee|bier))\b/i.test(title+' '+description+' '+priceText);
 const currency=raw.currency===undefined?'EUR':['EUR','CHF','PLN'].includes(raw.currency)?raw.currency:null;
 if(currency!=='EUR')return null;
 const point=coordinates(raw.latitude??raw.lat,raw.longitude??raw.lon);
 const claim=conditionClaim(title,description);
 const repair=repairHint(title,description),category=coffeeCategory(title,description);
 const priceKind=contradictory?'contradictory':swap?'exchange_or_symbolic':explicitFree&&priceAmount===0?'gift':priceAmount===1?'symbolic_possible':priceAmount===null?'unknown':'advertised';
 return {source:'kleinanzeigen',externalId,title,description,canonicalUrl:link.url,imageUrl:image(raw.imageUrl??raw.image),priceAmount,currency,priceKind,priceText,condition:claim,location:clean(raw.location,120)||null,latitude:point?.lat??null,longitude:point?.lon??null,observedAt:seen,sourcePublishedAt:date(raw.sourcePublishedAt??raw.publishedAt,now),availabilityStatus:'unknown',verificationStatus:'source_observed',defectDescription:symptomReview(title,description).symptom,category,analysis:{repairHint:repair,...symptomReview(title,description),valuationStatus:'requires_valuation',profit:null},
 // Compatibility with the existing candidate renderer and matching engine.
 price:priceAmount,free:priceAmount===0&&priceKind==='gift',saleType:priceKind==='gift'?'gift':'unknown',claim,repairHint:repair,coordinates:point,origin:'kleinanzeigen_connector',active:null};
}

export function connectorBatch(text,now=Date.now()){
 const batch=JSON.parse(text);
 if(!batch||Array.isArray(batch)||batch.schemaVersion!==1||typeof batch.batchId!=='string'||!/^[a-zA-Z0-9_-]{16,100}$/.test(batch.batchId)||!Array.isArray(batch.records)||batch.records.length>100||!['ok','failed'].includes(batch.sourceStatus??'ok'))throw RangeError('invalid envelope');
 const observedAt=date(batch.observedAt,now);
 if(!observedAt||now-Date.parse(observedAt)>86400000||batch.sourceStatus==='failed'&&batch.records.length)throw RangeError('invalid observation');
 const rows=[],rejected=[];const unique=new Map();
 for(const raw of batch.records){const row=kleinanzeigenListing(raw,observedAt,now);if(!row||row.category!=='automatic_coffee'){rejected.push('invalid_or_wrong_category');continue;}unique.set(row.source+':'+row.externalId,row);}
 rows.push(...unique.values());
 return {batchId:batch.batchId,observedAt,sourceStatus:batch.sourceStatus??'ok',rows,rejected:rejected.length,received:batch.records.length};
}
