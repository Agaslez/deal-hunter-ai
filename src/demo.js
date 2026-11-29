import {rankOffers} from './core.js';
const demo = {source:'ricardo',id:'synthetic-1',title:'DEMO – ekspres do kawy',url:'https://www.ricardo.ch/',active:true,saleType:'fixed',condition:'working',priceCHF:20,distanceKm:10,extraCostsCHF:5,marketValueCHF:200,valuationVerified:true,publishedAt:new Date().toISOString()};
console.log('DANE SYNTETYCZNE – nie są aktualnymi ogłoszeniami');
console.log(JSON.stringify(rankOffers([demo,demo]),null,2));
