export type Source = 'kleinanzeigen' | 'ricardo' | 'tutti' | 'willhaben' | 'anibis' | 'ebay';
export type Capability = 'disabled' | 'fixture' | 'live';
export type Currency = 'CHF' | 'EUR';
export interface Offer {
  source: Source; id: string; title: string; url: string;
  price: number | null; currency: Currency | null;
  priceCHF: number | null; fx: {rate: number; asOf: string; source: string} | null;
  publishedAt: string | null; observedAt: string;
  saleType: 'fixed' | 'auction' | 'unknown';
  condition: 'working' | 'broken' | 'unknown';
  active: boolean | null; distanceKm: number | null; extraCostsCHF: number | null;
  marketValueCHF: number | null; valuationVerified: boolean;
  benchmark: {source: string; asOf: string} | null;
}
export interface Provider {
  source: Source; mode: Capability;
  search(context: {signal: AbortSignal}): Promise<unknown[]>;
}
export interface ObservationStore {
  observe(offer: Offer): Promise<'new' | 'changed' | 'unchanged'>;
}
