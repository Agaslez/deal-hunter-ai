export const DOMAINS = Object.freeze({kleinanzeigen:'kleinanzeigen.de',ricardo:'ricardo.ch',tutti:'tutti.ch',willhaben:'willhaben.at',anibis:'anibis.ch',ebay:'ebay.de'});
const amount = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null;
const label = (v,max) => typeof v === 'string' && v.trim() ? v.trim().slice(0,max) : null;
export function normalize(source, raw, now = Date.now()) {
  if (!Object.hasOwn(DOMAINS,source) || !raw || typeof raw !== 'object' || Array.isArray(raw) || !Number.isFinite(now)) return null;
  const id = label(raw.id,256), title = label(raw.title,512);
  if (!id || !title || typeof raw.url !== 'string' || raw.url.length > 2048) return null;
  let u; try { u = new URL(raw.url); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || !(u.hostname===DOMAINS[source] || u.hostname.endsWith('.'+DOMAINS[source]))) return null;
  u.hash='';
  const price = amount(raw.price), currency = ['CHF','EUR'].includes(raw.currency) ? raw.currency : null;
  const fxRate=amount(raw.fx?.rate), fxDate=date(raw.fx?.asOf), fxSource=label(raw.fx?.source,200);
  const fx = currency==='EUR' && fxRate>0 && fxDate && Date.parse(fxDate)<=now && now-Date.parse(fxDate)<=7*86400000 && fxSource ? {rate:fxRate,asOf:fxDate,source:fxSource} : null;
  const converted = price===null ? null : currency==='CHF' ? price : fx ? Math.round(price*fx.rate*100)/100 : null;
  const priceCHF=amount(converted);
  const published=date(raw.publishedAt), publishedAt=published && Date.parse(published)<=now ? published : null;
  const benchmarkSource=label(raw.benchmark?.source,200), benchmarkDate=date(raw.benchmark?.asOf);
  const benchmark=benchmarkSource && benchmarkDate && Date.parse(benchmarkDate)<=now ? {source:benchmarkSource,asOf:benchmarkDate}:null;
  const marketValueCHF=amount(raw.marketValueCHF);
  return {source,id,title,url:u.href,price,currency,priceCHF,fx,publishedAt,observedAt:new Date(now).toISOString(),saleType:['fixed','auction'].includes(raw.saleType)?raw.saleType:'unknown',condition:['working','broken'].includes(raw.condition)?raw.condition:'unknown',active:typeof raw.active==='boolean'?raw.active:null,distanceKm:amount(raw.distanceKm),extraCostsCHF:amount(raw.extraCostsCHF),marketValueCHF,valuationVerified:raw.valuationVerified===true && !!benchmark && marketValueCHF>0,benchmark};
}
