// Pure, deterministic matching of imported seller claims. No live availability implied.
const numeric=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function coordinates(lat,lon){return numeric(lat,-90,90)&&numeric(lon,-180,180)?{lat,lon}:null;}
export function distanceKm(a,b){
 if(!a||!b||!coordinates(a.lat,a.lon)||!coordinates(b.lat,b.lon))return null;
 const rad=x=>x*Math.PI/180,dlat=rad(b.lat-a.lat),dlon=rad(b.lon-a.lon);
 const h=Math.sin(dlat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dlon/2)**2;
 return 6371.0088*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
export function matchCandidate(candidate,{freeOnly=false,workingOnly=false,repairOnly=false,center=null,radius=null}={}){
 const d=candidate.details??null;
 if(freeOnly&&!(d?.price===0&&d?.free===true&&d?.saleType!=='auction'))return {included:false,reason:'free_not_confirmed',distance:null};
 if(workingOnly&&d?.claim!=='seller_claim_working')return {included:false,reason:'working_not_claimed',distance:null};
 if(repairOnly&&d?.repairHint!=='coffee_symptom_review')return {included:false,reason:'repair_candidate_not_identified',distance:null};
 const distance=distanceKm(center,d?.coordinates);
 if(radius!==null&&(!numeric(radius,1,500)||distance===null||distance>radius))return {included:false,reason:'outside_or_unknown',distance};
 return {included:true,reason:'candidate_only',distance};
}

// Apply at read time too: old records may predate priceKind or retain only a numeric price.
export function priceReviewReason(details){
 if(!details)return null;
 if(details.reviewReason)return details.reviewReason;
 const text=[details.priceText,details.title,details.description].filter(Boolean).join(' ').normalize('NFKC');
 if(details.saleType==='auction'||/\b(?:startpreis|startgebot|mindestgebot|prix de départ|prezzo di partenza)\b/i.test(text))return 'Cena wywoławcza aukcji';
 if(details.priceKind==='contradictory')return 'Sprzeczne dane o cenie';
 if(details.priceKind==='exchange_or_symbolic'||/\b(?:platzhalter|symbolpreis|preis auf anfrage|gegen gebot|gebote erwünscht|symbolisch|tausch|verhandlungsbasis)\b/i.test(text))return 'Cena symboliczna, wymiana lub negocjacja';
 if(/\b(?:ab|od|dès|a partire da)\s*(?:chf\s*|eur\s*|€\s*)?\d+(?:[.,]\d+)?\s*(?:chf|fr\.|eur|€)/i.test(text)||/\bab\s+(?:chf|eur|€)\s*\d/i.test(text))return 'Podana kwota jest ceną od';
 const advertised=details.price;
 if(!Number.isFinite(advertised))return null;
 const asking=/(?:\b(?:verkaufspreis|preis:|festpreis|sofortkauf(?:preis)?|abholpreis|ich möchte|verkaufe (?:ich )?(?:für|fuer)|prix de vente|cena sprzedaży)\s*[:=]?\s*)(?:(CHF|EUR|€)\s*)?(\d+(?:[.,]\d{1,2})?)(?:\s*(CHF|EUR|€|Fr\.))?/gi;
 for(const match of text.matchAll(asking)){
   const currency=(match[1]||match[3]||details.currency)?.toUpperCase();
   if(currency!==(details.currency)&&!(currency==='€'&&details.currency==='EUR')&&!(currency==='FR.'&&details.currency==='CHF'))continue;
   if(Number(match[2].replace(',','.'))>advertised)return 'W opisie podano wyższą cenę sprzedaży';
 }
 if(advertised===1||details.priceKind==='symbolic_possible')return 'Cena 1 wymaga potwierdzenia u sprzedawcy';
 return null;
}

export function listingImage(value,source){
 try{
   const u=new URL(value);
   if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
   if(source==='kleinanzeigen'&&u.hostname==='img.kleinanzeigen.de'&&u.pathname.startsWith('/api/v1/prod-ads/images/'))return u.href;
   if(source==='ricardo'&&u.hostname==='images.ricardostatic.ch'&&u.pathname.length>1)return u.href;
 }catch{}
 return null;
}
