// Pure domain layer; no network, paid AI, or provider-specific assumptions.
const finite = x => typeof x === 'number' && Number.isFinite(x);
const nonnegative = x => finite(x) && x >= 0;
export function scoreOffer(o, { now = Date.now(), maxDistanceKm = 50, maxAgeHours = 24, transportCHFPerKm = 0.5 } = {}) {
  if (!o || !['kleinanzeigen','ricardo','tutti','willhaben','anibis','ebay'].includes(o.source) || typeof o.id !== 'string' || !o.id || typeof o.title !== 'string' || !o.title) return {status:'invalid'};
  let url; try { url = new URL(o.url); } catch { return {status:'invalid'}; }
  const domains = {kleinanzeigen:'kleinanzeigen.de',ricardo:'ricardo.ch',tutti:'tutti.ch',willhaben:'willhaben.at',anibis:'anibis.ch',ebay:'ebay.de'};
  if (url.protocol !== 'https:' || url.username || url.password || !(url.hostname === domains[o.source] || url.hostname.endsWith('.'+domains[o.source]))) return {status:'invalid'};
  if (o.active !== true || o.saleType !== 'fixed' || o.condition !== 'working') return {status:'review',reason:'availability, sale type or condition unverified'};
  if (![o.priceCHF,o.distanceKm,o.extraCostsCHF,transportCHFPerKm,maxDistanceKm,maxAgeHours].every(nonnegative) || !finite(now) || !finite(o.marketValueCHF) || o.marketValueCHF <= 0 || o.valuationVerified !== true) return {status:'review',reason:'cost or valuation missing'};
  const age = (now-Date.parse(o.publishedAt))/3600000;
  if (!finite(age) || age < 0) return {status:'review',reason:'publication date unverified'};
  if (age > maxAgeHours || o.distanceKm > maxDistanceKm) return {status:'excluded'};
  const total = o.priceCHF+o.distanceKm*2*transportCHFPerKm+o.extraCostsCHF;
  const savings = (o.marketValueCHF-total)/o.marketValueCHF;
  const score = Math.max(0,Math.min(100,Math.round(100*savings)));
  return {status:'scored',key:`${o.source}:${o.id}`,title:o.title,url:o.url,totalCHF:Math.round(total*100)/100,estimatedMarginCHF:Math.round((o.marketValueCHF-total)*100)/100,score};
}
export function rankOffers(offers,options) {
  const seen = new Set(); const ranked = [];
  for(const offer of offers) { const result = scoreOffer(offer,options); if(result.status !== 'scored' || seen.has(result.key)) continue; seen.add(result.key); ranked.push(result); }
  return ranked.sort((a,b)=>b.score-a.score || b.estimatedMarginCHF-a.estimatedMarginCHF || a.key.localeCompare(b.key));
}
