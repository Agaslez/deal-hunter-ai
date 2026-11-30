// Price cap strategy adapted from KleinFind (MIT), kleinfind/filter.py,
// commit 778c299c570ec317df986e3efa167e68dccc960b.
// See third_party/KleinFind-LICENSE.txt. Other rules are local adaptations.
import {repairHint} from '../../public/repair-triage.js';
import {coordinates,listingImage,priceReviewReason} from '../../public/match-candidate.js';
export function isWithinPriceCap(price,maxPrice){
 if(maxPrice===null)return true;
 if(price===null)return false;
 return price<=maxPrice;
}
export function parsePrice(value){
 if(typeof value==='number')return Number.isFinite(value)&&value>=0?value:null;
 if(typeof value!=='string')return null;
 const s=value.trim().toLowerCase();
 if(/^(zu verschenken|gratis|kostenlos|gratuit|free)$/.test(s))return 0;
 const m=s.match(/^(?:(?:chf|eur|€)\s*)?(\d+(?:[.,]\d{1,2})?)(?:\s*(?:chf|eur|€))?$/i);
 if(!m)return null;
 const n=Number(m[1].replace(',','.'));return Number.isFinite(n)&&n>=0?n:null;
}
export function conditionClaim(title,description){
 const s=(title+' '+description).normalize('NFKC').toLowerCase();
 // Negative evidence takes precedence; ambiguous/negated statements go to review.
 if(/\b(?:defekt\w*|kaputt|bastler\w*|ersatzteile\w*|beschädigt\w*|reparatur\w*|teildefekt\w*)\b|funktioniert\s+nicht|nicht\s+funktionsfähig|ohne\s+funktion|für\s+teile|fehlende\s+teile|display\s*bruch/.test(s))return 'damage_or_ambiguous';
 if(/ungetestet|nicht\s+getestet|funktion\s+unbekannt|keine\s+funktionsgarantie|keine\s+angaben\s+zur\s+funktion/.test(s))return 'unknown';
 if(/voll\s+funktionsfähig|funktioniert\s+einwandfrei|einwandfrei\s+funktionsfähig|voll\s+funktionstüchtig|fonctionne\s+parfaitement|fully\s+functional/.test(s))return 'seller_claim_working';
 if(/sehr\s+gut\w*\s+zustand|gut\w*\s+zustand|gut\s+erhalten|neuwertig|wie\s+neu/.test(s))return 'seller_claim_good';
 return 'unknown';
}
export function evidence(raw,link){
 const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
 const title=clean(raw.title,200);if(!title)return null;
 const price=parsePrice(raw.price),currency=link.source==='ricardo'?'CHF':'EUR';
 const claim=conditionClaim(title,clean(raw.description,4000));
 const saleType=raw.saleType==='auction'?'auction':raw.saleType==='fixed'?'fixed':price===0&&typeof raw.price==='string'&&/^(zu verschenken|gratis|kostenlos|gratuit|free)$/i.test(raw.price.trim())?'gift':'unknown';
 const free=price===0&&saleType!=='auction';
 const reviewReason=priceReviewReason({title,price,currency,saleType,description:clean(raw.description,4000),priceText:clean(raw.price,120)});
 return {title,price,currency,reviewReason,imageUrl:listingImage(raw.imageUrl??raw.image,link.source),location:clean(raw.location,120),claim,repairHint:repairHint(title,clean(raw.description,4000)),free,saleType,coordinates:coordinates(raw.lat,raw.lon),withinFreeCap:free&&isWithinPriceCap(price,0),origin:'owner_supplied',active:null};
}
