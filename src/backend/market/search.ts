import type { MarketRegion, StockSearchResult } from '../../shared/types.ts';
import { WATCHLIST_CATALOG, inferCurrencyFromTicker } from './providers.ts';

const ALLOWED_SEARCH_HOSTS = new Set(['query1.finance.yahoo.com', 'query2.finance.yahoo.com']);
const SEARCH_CACHE_TTL_MS = 1000 * 60 * 5;

const searchCache = new Map<string, { items: StockSearchResult[]; fetchedAt: number }>();

/**
 * Extended local directory of major Indian NSE (.NS), Indian BSE (.BO), and Foreign US
 * companies so instant search works immediately even before or alongside live Yahoo Finance
 * global directory lookup (which covers all 2,000+ NSE, 4,000+ BSE, and 6,000+ US companies).
 */
export const EXTENDED_COMPANY_DIRECTORY: StockSearchResult[] = [
  ...WATCHLIST_CATALOG.map((c) => ({
    ticker: c.ticker,
    name: c.name,
    exchange: c.exchange,
    market: c.market,
    sector: c.sector,
    currency: inferCurrencyFromTicker(c.ticker),
    source: 'CATALOG' as const,
  })),
  // Additional NIFTY 50, NIFTY Next 50 & popular Indian NSE stocks
  { ticker: 'SBIN.NS', name: 'State Bank of India', exchange: 'NSE', market: 'NSE', sector: 'Banking', currency: 'INR', source: 'CATALOG' },
  { ticker: 'BHARTIARTL.NS', name: 'Bharti Airtel Limited', exchange: 'NSE', market: 'NSE', sector: 'Telecom', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ITC.NS', name: 'ITC Limited', exchange: 'NSE', market: 'NSE', sector: 'FMCG', currency: 'INR', source: 'CATALOG' },
  { ticker: 'BAJFINANCE.NS', name: 'Bajaj Finance Limited', exchange: 'NSE', market: 'NSE', sector: 'NBFC / Financial Services', currency: 'INR', source: 'CATALOG' },
  { ticker: 'BAJAJFINSV.NS', name: 'Bajaj Finserv Limited', exchange: 'NSE', market: 'NSE', sector: 'Financial Services', currency: 'INR', source: 'CATALOG' },
  { ticker: 'BAJAJ-AUTO.NS', name: 'Bajaj Auto Limited', exchange: 'NSE', market: 'NSE', sector: 'Automotive', currency: 'INR', source: 'CATALOG' },
  { ticker: 'TATAMOTORS.NS', name: 'Tata Motors Limited', exchange: 'NSE', market: 'NSE', sector: 'Automotive', currency: 'INR', source: 'CATALOG' },
  { ticker: 'TATASTEEL.NS', name: 'Tata Steel Limited', exchange: 'NSE', market: 'NSE', sector: 'Metals & Mining', currency: 'INR', source: 'CATALOG' },
  { ticker: 'TATAPOWER.NS', name: 'Tata Power Company Ltd', exchange: 'NSE', market: 'NSE', sector: 'Utilities', currency: 'INR', source: 'CATALOG' },
  { ticker: 'TATACONSUM.NS', name: 'Tata Consumer Products', exchange: 'NSE', market: 'NSE', sector: 'FMCG', currency: 'INR', source: 'CATALOG' },
  { ticker: 'TITAN.NS', name: 'Titan Company Limited', exchange: 'NSE', market: 'NSE', sector: 'Consumer Discretionary', currency: 'INR', source: 'CATALOG' },
  { ticker: 'MARUTI.NS', name: 'Maruti Suzuki India Ltd', exchange: 'NSE', market: 'NSE', sector: 'Automotive', currency: 'INR', source: 'CATALOG' },
  { ticker: 'M&M.NS', name: 'Mahindra & Mahindra Ltd', exchange: 'NSE', market: 'NSE', sector: 'Automotive', currency: 'INR', source: 'CATALOG' },
  { ticker: 'SUNPHARMA.NS', name: 'Sun Pharmaceutical Industries', exchange: 'NSE', market: 'NSE', sector: 'Pharmaceuticals', currency: 'INR', source: 'CATALOG' },
  { ticker: 'DRREDDY.NS', name: "Dr. Reddy's Laboratories", exchange: 'NSE', market: 'NSE', sector: 'Pharmaceuticals', currency: 'INR', source: 'CATALOG' },
  { ticker: 'CIPLA.NS', name: 'Cipla Limited', exchange: 'NSE', market: 'NSE', sector: 'Pharmaceuticals', currency: 'INR', source: 'CATALOG' },
  { ticker: 'WIPRO.NS', name: 'Wipro Limited', exchange: 'NSE', market: 'NSE', sector: 'IT Services', currency: 'INR', source: 'CATALOG' },
  { ticker: 'HCLTECH.NS', name: 'HCL Technologies Limited', exchange: 'NSE', market: 'NSE', sector: 'IT Services', currency: 'INR', source: 'CATALOG' },
  { ticker: 'TECHM.NS', name: 'Tech Mahindra Limited', exchange: 'NSE', market: 'NSE', sector: 'IT Services', currency: 'INR', source: 'CATALOG' },
  { ticker: 'KOTAKBANK.NS', name: 'Kotak Mahindra Bank Ltd', exchange: 'NSE', market: 'NSE', sector: 'Banking', currency: 'INR', source: 'CATALOG' },
  { ticker: 'AXISBANK.NS', name: 'Axis Bank Limited', exchange: 'NSE', market: 'NSE', sector: 'Banking', currency: 'INR', source: 'CATALOG' },
  { ticker: 'INDUSINDBK.NS', name: 'IndusInd Bank Limited', exchange: 'NSE', market: 'NSE', sector: 'Banking', currency: 'INR', source: 'CATALOG' },
  { ticker: 'HINDUNILVR.NS', name: 'Hindustan Unilever Limited', exchange: 'NSE', market: 'NSE', sector: 'FMCG', currency: 'INR', source: 'CATALOG' },
  { ticker: 'NESTLEIND.NS', name: 'Nestle India Limited', exchange: 'NSE', market: 'NSE', sector: 'FMCG', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ASIANPAINT.NS', name: 'Asian Paints Limited', exchange: 'NSE', market: 'NSE', sector: 'Consumer Goods', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ULTRACEMCO.NS', name: 'UltraTech Cement Limited', exchange: 'NSE', market: 'NSE', sector: 'Materials', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ADANIENT.NS', name: 'Adani Enterprises Limited', exchange: 'NSE', market: 'NSE', sector: 'Conglomerate', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ADANIPORTS.NS', name: 'Adani Ports and SEZ Ltd', exchange: 'NSE', market: 'NSE', sector: 'Infrastructure', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ADANIGREEN.NS', name: 'Adani Green Energy Ltd', exchange: 'NSE', market: 'NSE', sector: 'Renewable Energy', currency: 'INR', source: 'CATALOG' },
  { ticker: 'NTPC.NS', name: 'NTPC Limited', exchange: 'NSE', market: 'NSE', sector: 'Power & Utilities', currency: 'INR', source: 'CATALOG' },
  { ticker: 'POWERGRID.NS', name: 'Power Grid Corp of India', exchange: 'NSE', market: 'NSE', sector: 'Power & Utilities', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ONGC.NS', name: 'Oil & Natural Gas Corp', exchange: 'NSE', market: 'NSE', sector: 'Energy', currency: 'INR', source: 'CATALOG' },
  { ticker: 'COALINDIA.NS', name: 'Coal India Limited', exchange: 'NSE', market: 'NSE', sector: 'Mining & Energy', currency: 'INR', source: 'CATALOG' },
  { ticker: 'JSWSTEEL.NS', name: 'JSW Steel Limited', exchange: 'NSE', market: 'NSE', sector: 'Metals & Mining', currency: 'INR', source: 'CATALOG' },
  { ticker: 'HINDALCO.NS', name: 'Hindalco Industries Ltd', exchange: 'NSE', market: 'NSE', sector: 'Metals & Mining', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ETERNAL.NS', name: 'Eternal Limited (Zomato)', exchange: 'NSE', market: 'NSE', sector: 'Consumer Tech', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ZOMATO.NS', name: 'Zomato / Eternal Limited', exchange: 'NSE', market: 'NSE', sector: 'Consumer Tech', currency: 'INR', source: 'CATALOG' },
  { ticker: 'JIOFIN.NS', name: 'Jio Financial Services Ltd', exchange: 'NSE', market: 'NSE', sector: 'Financial Services', currency: 'INR', source: 'CATALOG' },
  { ticker: 'TRENT.NS', name: 'Trent Limited', exchange: 'NSE', market: 'NSE', sector: 'Retail', currency: 'INR', source: 'CATALOG' },
  { ticker: 'HAL.NS', name: 'Hindustan Aeronautics Ltd', exchange: 'NSE', market: 'NSE', sector: 'Aerospace & Defense', currency: 'INR', source: 'CATALOG' },
  { ticker: 'BEL.NS', name: 'Bharat Electronics Limited', exchange: 'NSE', market: 'NSE', sector: 'Aerospace & Defense', currency: 'INR', source: 'CATALOG' },
  { ticker: 'IRCTC.NS', name: 'Indian Railway Catering (IRCTC)', exchange: 'NSE', market: 'NSE', sector: 'Travel & Services', currency: 'INR', source: 'CATALOG' },
  { ticker: 'DLF.NS', name: 'DLF Limited', exchange: 'NSE', market: 'NSE', sector: 'Real Estate', currency: 'INR', source: 'CATALOG' },
  { ticker: 'MRF.NS', name: 'MRF Limited', exchange: 'NSE', market: 'NSE', sector: 'Automotive Tyres', currency: 'INR', source: 'CATALOG' },
  { ticker: 'DMART.NS', name: 'Avenue Supermarts (DMart)', exchange: 'NSE', market: 'NSE', sector: 'Retail', currency: 'INR', source: 'CATALOG' },
  { ticker: 'PAYTM.NS', name: 'One97 Communications (Paytm)', exchange: 'NSE', market: 'NSE', sector: 'Fintech', currency: 'INR', source: 'CATALOG' },
  { ticker: 'NYKAA.NS', name: 'FSN E-Commerce (Nykaa)', exchange: 'NSE', market: 'NSE', sector: 'Consumer Tech', currency: 'INR', source: 'CATALOG' },
  { ticker: 'SUZLON.NS', name: 'Suzlon Energy Limited', exchange: 'NSE', market: 'NSE', sector: 'Renewable Energy', currency: 'INR', source: 'CATALOG' },
  { ticker: 'INDIGO.NS', name: 'InterGlobe Aviation (IndiGo)', exchange: 'NSE', market: 'NSE', sector: 'Aviation', currency: 'INR', source: 'CATALOG' },
  { ticker: 'PIDILITIND.NS', name: 'Pidilite Industries Limited', exchange: 'NSE', market: 'NSE', sector: 'Chemicals', currency: 'INR', source: 'CATALOG' },
  { ticker: 'LICI.NS', name: 'Life Insurance Corp of India', exchange: 'NSE', market: 'NSE', sector: 'Insurance', currency: 'INR', source: 'CATALOG' },
  { ticker: 'VEDL.NS', name: 'Vedanta Limited', exchange: 'NSE', market: 'NSE', sector: 'Metals & Mining', currency: 'INR', source: 'CATALOG' },
  // Additional BSE equivalents
  { ticker: 'BAJFINANCE.BO', name: 'Bajaj Finance (BSE)', exchange: 'BSE', market: 'BSE', sector: 'Financial Services', currency: 'INR', source: 'CATALOG' },
  { ticker: 'BHARTIARTL.BO', name: 'Bharti Airtel (BSE)', exchange: 'BSE', market: 'BSE', sector: 'Telecom', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ITC.BO', name: 'ITC Limited (BSE)', exchange: 'BSE', market: 'BSE', sector: 'FMCG', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ICICIBANK.BO', name: 'ICICI Bank (BSE)', exchange: 'BSE', market: 'BSE', sector: 'Banking', currency: 'INR', source: 'CATALOG' },
  { ticker: 'LT.BO', name: 'Larsen & Toubro (BSE)', exchange: 'BSE', market: 'BSE', sector: 'Infrastructure', currency: 'INR', source: 'CATALOG' },
  { ticker: 'WIPRO.BO', name: 'Wipro Limited (BSE)', exchange: 'BSE', market: 'BSE', sector: 'IT Services', currency: 'INR', source: 'CATALOG' },
  { ticker: 'MARUTI.BO', name: 'Maruti Suzuki (BSE)', exchange: 'BSE', market: 'BSE', sector: 'Automotive', currency: 'INR', source: 'CATALOG' },
  { ticker: 'ADANIENT.BO', name: 'Adani Enterprises (BSE)', exchange: 'BSE', market: 'BSE', sector: 'Conglomerate', currency: 'INR', source: 'CATALOG' },
  // Additional Foreign US Equities
  { ticker: 'GOOGL', name: 'Alphabet Inc. (Google)', exchange: 'NASDAQ', market: 'US', sector: 'Technology', currency: 'USD', source: 'CATALOG' },
  { ticker: 'NFLX', name: 'Netflix Inc.', exchange: 'NASDAQ', market: 'US', sector: 'Media & Streaming', currency: 'USD', source: 'CATALOG' },
  { ticker: 'PLTR', name: 'Palantir Technologies Inc.', exchange: 'NASDAQ', market: 'US', sector: 'AI & Software', currency: 'USD', source: 'CATALOG' },
  { ticker: 'AVGO', name: 'Broadcom Inc.', exchange: 'NASDAQ', market: 'US', sector: 'Semiconductors', currency: 'USD', source: 'CATALOG' },
  { ticker: 'JPM', name: 'JPMorgan Chase & Co.', exchange: 'NYSE', market: 'US', sector: 'Banking', currency: 'USD', source: 'CATALOG' },
  { ticker: 'V', name: 'Visa Inc.', exchange: 'NYSE', market: 'US', sector: 'Payments', currency: 'USD', source: 'CATALOG' },
  { ticker: 'BRK-B', name: 'Berkshire Hathaway Inc.', exchange: 'NYSE', market: 'US', sector: 'Conglomerate', currency: 'USD', source: 'CATALOG' },
  { ticker: 'QQQ', name: 'Invesco QQQ Trust (Nasdaq-100)', exchange: 'ETF', market: 'US', sector: 'Index ETF', currency: 'USD', source: 'CATALOG' },
  { ticker: 'COIN', name: 'Coinbase Global Inc.', exchange: 'NASDAQ', market: 'US', sector: 'Fintech & Crypto', currency: 'USD', source: 'CATALOG' },
  { ticker: 'INTC', name: 'Intel Corporation', exchange: 'NASDAQ', market: 'US', sector: 'Semiconductors', currency: 'USD', source: 'CATALOG' },
  { ticker: 'UBER', name: 'Uber Technologies Inc.', exchange: 'NYSE', market: 'US', sector: 'Mobility & Tech', currency: 'USD', source: 'CATALOG' },
  { ticker: 'DIS', name: 'The Walt Disney Company', exchange: 'NYSE', market: 'US', sector: 'Entertainment', currency: 'USD', source: 'CATALOG' },
];

export interface RawYahooQuote {
  symbol?: string;
  shortname?: string;
  longname?: string;
  exchange?: string;
  exchDisp?: string;
  quoteType?: string;
  sectorDisp?: string;
  sector?: string;
  industryDisp?: string;
}

const US_EXCHANGES = new Set(['NMS', 'NYQ', 'NGM', 'NCM', 'PCX', 'ASE', 'BTS', 'NAS', 'NYSE', 'NASDAQ']);

export function mapYahooQuoteToSearchResult(q: RawYahooQuote): StockSearchResult | null {
  const symbol = (q.symbol || '').trim().toUpperCase();
  if (!symbol || !/^[A-Z0-9^.-]{1,18}$/.test(symbol)) return null;

  const quoteType = (q.quoteType || '').toUpperCase();
  if (quoteType && quoteType !== 'EQUITY' && quoteType !== 'ETF') return null;

  const exchCode = (q.exchange || '').toUpperCase();
  const exchDisp = (q.exchDisp || '').toUpperCase();

  let market: MarketRegion | null = null;
  let exchange = q.exchDisp || q.exchange || '';

  if (symbol.endsWith('.NS') || exchCode === 'NSI' || exchDisp === 'NSE') {
    market = 'NSE';
    exchange = 'NSE';
  } else if (symbol.endsWith('.BO') || exchCode === 'BSE' || exchCode === 'BOM' || exchDisp === 'BSE' || exchDisp === 'BOMBAY') {
    market = 'BSE';
    exchange = 'BSE';
  } else if (!symbol.includes('.') && (US_EXCHANGES.has(exchCode) || exchDisp.includes('NASDAQ') || exchDisp.includes('NYSE'))) {
    market = 'US';
    exchange = quoteType === 'ETF' ? 'ETF' : exchDisp.includes('NYSE') ? 'NYSE' : 'NASDAQ';
  }

  if (!market) return null;

  const name = (q.longname || q.shortname || symbol).trim();
  const sector = (q.sectorDisp || q.sector || q.industryDisp || (quoteType === 'ETF' ? 'Index ETF' : 'Equity')).trim();

  return {
    ticker: symbol,
    name,
    exchange,
    market,
    sector,
    currency: inferCurrencyFromTicker(symbol),
    source: 'LIVE_SEARCH',
  };
}

export function searchLocalDirectory(
  query: string,
  marketFilter: MarketRegion | 'ALL' = 'ALL',
  limit = 15
): StockSearchResult[] {
  const q = query.trim().toLowerCase();
  const deduped = new Map<string, StockSearchResult>();
  for (const item of EXTENDED_COMPANY_DIRECTORY) {
    if (!deduped.has(item.ticker)) {
      deduped.set(item.ticker, item);
    }
  }
  const all = Array.from(deduped.values());

  const scored: Array<{ item: StockSearchResult; score: number }> = [];
  for (const item of all) {
    if (marketFilter !== 'ALL' && item.market !== marketFilter) continue;

    if (!q) {
      scored.push({ item, score: 1 });
      continue;
    }

    const tickerLower = item.ticker.toLowerCase();
    const baseTicker = tickerLower.replace(/\.(ns|bo)$/i, '');
    const nameLower = item.name.toLowerCase();
    const sectorLower = item.sector.toLowerCase();

    let score = 0;
    if (baseTicker === q || tickerLower === q) score = 100;
    else if (baseTicker.startsWith(q) || tickerLower.startsWith(q)) score = 80;
    else if (nameLower.startsWith(q)) score = 70;
    else if (nameLower.includes(q)) score = 50;
    else if (sectorLower.includes(q)) score = 25;

    if (score > 0) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.ticker.localeCompare(b.item.ticker));
  return scored.slice(0, limit).map((s) => s.item);
}

/**
 * Searches ALL listed companies across Indian NSE (.NS), Indian BSE (.BO), and Foreign US
 * (NASDAQ / NYSE) via Yahoo Finance's live equity search index, merged with our built-in
 * 80+ major company directory for instant offline-resilient autocomplete.
 */
export async function searchAllEquities(
  rawQuery: string,
  marketFilter: MarketRegion | 'ALL' = 'ALL',
  limit = 16
): Promise<StockSearchResult[]> {
  const query = rawQuery.trim();
  if (!query) {
    return searchLocalDirectory('', marketFilter, limit);
  }

  const cacheKey = `${marketFilter}:${query.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < SEARCH_CACHE_TTL_MS) {
    return cached.items.slice(0, limit);
  }

  const localMatches = searchLocalDirectory(query, marketFilter, limit);
  const liveMatches: StockSearchResult[] = [];

  // Run up to 2 Yahoo Finance search queries when filtering specifically for Indian NSE/BSE
  // so searching "Zomato" or "MRF" surfaces exact .NS/.BO symbols reliably.
  const searchQueries =
    marketFilter === 'NSE' && !query.toUpperCase().endsWith('.NS')
      ? [query, `${query}.NS`]
      : marketFilter === 'BSE' && !query.toUpperCase().endsWith('.BO')
        ? [query, `${query}.BO`]
        : [query];

  await Promise.all(
    searchQueries.map(async (qText) => {
      for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
        const url = new URL(`https://${host}/v1/finance/search`);
        url.searchParams.set('q', qText);
        url.searchParams.set('quotesCount', '20');
        url.searchParams.set('newsCount', '0');
        url.searchParams.set('enableFuzzyQuery', 'true');

        if (!ALLOWED_SEARCH_HOSTS.has(url.hostname)) continue;

        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 3500);
          const res = await fetch(url.toString(), {
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; HydQuant/1.0)',
              Accept: 'application/json',
            },
            signal: controller.signal,
          });
          clearTimeout(timeout);
          if (!res.ok) continue;

          const data = (await res.json()) as { quotes?: RawYahooQuote[] };
          const quotes = Array.isArray(data.quotes) ? data.quotes : [];
          for (const raw of quotes) {
            const mapped = mapYahooQuoteToSearchResult(raw);
            if (!mapped) continue;
            if (marketFilter !== 'ALL' && mapped.market !== marketFilter) continue;
            liveMatches.push(mapped);
          }
          break; // Success on primary host
        } catch {
          // Try secondary host
        }
      }
    })
  );

  // Merge live results first, then local directory matches, deduplicating by ticker
  const merged = new Map<string, StockSearchResult>();
  for (const item of [...liveMatches, ...localMatches]) {
    if (!merged.has(item.ticker)) {
      merged.set(item.ticker, item);
    }
  }

  // Sort so exact/prefix ticker matches and preferred exchange rank first
  const qLower = query.toLowerCase();
  const sorted = Array.from(merged.values()).sort((a, b) => {
    const aBase = a.ticker.toLowerCase().replace(/\.(ns|bo)$/i, '');
    const bBase = b.ticker.toLowerCase().replace(/\.(ns|bo)$/i, '');
    const aExact = aBase === qLower || a.ticker.toLowerCase() === qLower ? 2 : aBase.startsWith(qLower) ? 1 : 0;
    const bExact = bBase === qLower || b.ticker.toLowerCase() === qLower ? 2 : bBase.startsWith(qLower) ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    if (a.source !== b.source) return a.source === 'LIVE_SEARCH' ? -1 : 1;
    return a.ticker.localeCompare(b.ticker);
  });

  const finalItems = sorted.slice(0, limit);
  searchCache.set(cacheKey, { items: finalItems, fetchedAt: Date.now() });
  return finalItems;
}
