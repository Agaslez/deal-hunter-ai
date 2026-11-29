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
