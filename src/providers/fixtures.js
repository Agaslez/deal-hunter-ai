const sample = (source, now) => ({id:'fixture-1',title:'SYNTHETIC fixture only',url:source==='ricardo'?'https://www.ricardo.ch/':'https://www.kleinanzeigen.de/',price:25,currency:'CHF',publishedAt:new Date(now-3600000).toISOString(),saleType:'fixed',condition:'working',active:true,distanceKm:5,extraCostsCHF:0,marketValueCHF:100,valuationVerified:true,benchmark:{source:'synthetic',asOf:new Date(now-3600000).toISOString()}});
export function fixtureProviders(now=Date.now()) {
  return ['kleinanzeigen','ricardo'].map(source=>({source,mode:'fixture',async search({signal}){signal.throwIfAborted();return [sample(source,now)];}}));
}
export const providerStatus = Object.freeze({kleinanzeigen:'fixture',ricardo:'fixture',tutti:'disabled',willhaben:'disabled',anibis:'disabled',ebay:'disabled'});
