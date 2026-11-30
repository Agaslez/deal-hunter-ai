import {test} from 'node:test';import assert from 'node:assert/strict';import {coordinates,distanceKm,matchCandidate} from '../public/match-candidate.js';import {evidence} from '../src/providers/deal-evidence.js';
const center={lat:0,lon:0},d={price:0,free:true,claim:'seller_claim_working',saleType:'gift',coordinates:{lat:0,lon:0.2}};const options={freeOnly:true,workingOnly:true,center,radius:50};const c=details=>({details});
test('known free working claim within radius passes; unknown never treated as free or working',()=>{assert.equal(matchCandidate(c(d),options).included,true);for(const changes of [{price:null},{claim:'unknown'},{claim:'seller_claim_good'},{claim:'damage_or_ambiguous'},{price:1},{saleType:'auction'},{coordinates:null},{coordinates:{lat:0,lon:1}}])assert.equal(matchCandidate(c({...d,...changes}),options).included,false);assert.equal(matchCandidate({},options).included,false);});
test('geography validates coordinates, distance and inclusive exact boundary',()=>{assert.equal(coordinates(null,0),null);assert.equal(coordinates(91,0),null);assert.equal(distanceKm(center,center),0);assert.equal(distanceKm(center,null),null);assert.ok(Math.abs(distanceKm(center,{lat:0,lon:1})-111.195)<0.01);const dist=distanceKm(center,d.coordinates);assert.equal(matchCandidate(c(d),{...options,radius:dist}).included,true);assert.equal(matchCandidate(c(d),{...options,radius:dist-0.001}).included,false);});
test('evidence retains valid coordinates and does not mark zero bid as free',()=>{const raw={title:'TV',price:'0 CHF',saleType:'auction',lat:0,lon:0,description:'Voll funktionsfähig'};const x=evidence(raw,{source:'ricardo'});assert.equal(x.free,false);assert.deepEqual(x.coordinates,center);assert.equal(x.active,null);assert.equal(evidence({...raw,lat:999},{source:'ricardo'}).coordinates,null);});

test('price review works for historic CHF records, auctions, price conflicts and current asking prices',async()=>{
 const {priceReviewReason,listingImage}=await import('../public/match-candidate.js');
 for(const d of [{price:1,currency:'CHF'},{price:1,currency:'EUR'},{price:70,saleType:'auction'},
   {price:null,priceText:'ab CHF 8'},{price:8,currency:'CHF',description:'Verkaufspreis: CHF 140'},
   {price:0,currency:'EUR',description:'Preis: 250 EUR'},{priceKind:'contradictory'}])assert.ok(priceReviewReason(d));
 assert.equal(priceReviewReason({price:0,currency:'CHF',description:'Neupreis: 500 CHF, zu verschenken'}),null);
 assert.equal(listingImage('https://img.kleinanzeigen.de.invalid/api/v1/prod-ads/images/test','kleinanzeigen'),null);
});
