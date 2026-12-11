import { computeQuickForecastFromBars } from '../../shared/priceForecast.ts';
import type {
  DataProviderPreference,
  LiveQuote,
  MarketRegion,
  OHLCVBar,
  TickerWatchItem,
  TradingHorizon,
} from '../../shared/types.ts';

export interface MarketDataProvider {
  readonly providerName:
    | 'NasdaqProvider'
    | 'YFinanceProvider'
    | 'AlpacaPaperProvider'
    | 'LocalQuantFeed';
  getHistoricalOHLCV(ticker: string, horizon: TradingHorizon): Promise<OHLCVBar[]>;
  getLiveQuote(ticker: string): Promise<LiveQuote>;
}

export interface TickerMetadata {
  ticker: string;
  name: string;
  sector: string;
  market: MarketRegion;
  exchange: 'NASDAQ' | 'NYSE' | 'ETF' | 'NSE' | 'BSE';
  assetClass?: 'stocks' | 'etf';
  basePrice: number;
  annualVol: number;
  drift: number;
}

export const WATCHLIST_CATALOG: TickerMetadata[] = [
  // Foreign / US Stocks (NASDAQ / NYSE / ETF)
  { ticker: 'AAPL', name: 'Apple Inc.', sector: 'Technology', market: 'US', exchange: 'NASDAQ', assetClass: 'stocks', basePrice: 228.4, annualVol: 0.24, drift: 0.14 },
  { ticker: 'NVDA', name: 'NVIDIA Corp.', sector: 'Semiconductors', market: 'US', exchange: 'NASDAQ', assetClass: 'stocks', basePrice: 138.75, annualVol: 0.44, drift: 0.26 },
  { ticker: 'MSFT', name: 'Microsoft Corp.', sector: 'Software', market: 'US', exchange: 'NASDAQ', assetClass: 'stocks', basePrice: 426.2, annualVol: 0.22, drift: 0.15 },
  { ticker: 'SPY', name: 'SPDR S&P 500 ETF', sector: 'Index ETF', market: 'US', exchange: 'ETF', assetClass: 'etf', basePrice: 594.8, annualVol: 0.14, drift: 0.10 },
  { ticker: 'TSLA', name: 'Tesla Inc.', sector: 'Automotive', market: 'US', exchange: 'NASDAQ', assetClass: 'stocks', basePrice: 312.6, annualVol: 0.56, drift: 0.18 },
  { ticker: 'AMZN', name: 'Amazon.com Inc.', sector: 'Consumer & Cloud', market: 'US', exchange: 'NASDAQ', assetClass: 'stocks', basePrice: 207.9, annualVol: 0.29, drift: 0.16 },
  { ticker: 'META', name: 'Meta Platforms', sector: 'Communications', market: 'US', exchange: 'NASDAQ', assetClass: 'stocks', basePrice: 589.1, annualVol: 0.34, drift: 0.20 },
  { ticker: 'AMD', name: 'Advanced Micro Devices', sector: 'Semiconductors', market: 'US', exchange: 'NASDAQ', assetClass: 'stocks', basePrice: 146.3, annualVol: 0.42, drift: 0.12 },
  { ticker: 'GOOGL', name: 'Alphabet Inc.', sector: 'Technology', market: 'US', exchange: 'NASDAQ', assetClass: 'stocks', basePrice: 184.5, annualVol: 0.27, drift: 0.15 },
  { ticker: 'NFLX', name: 'Netflix Inc.', sector: 'Media & Streaming', market: 'US', exchange: 'NASDAQ', assetClass: 'stocks', basePrice: 882.4, annualVol: 0.35, drift: 0.19 },
  { ticker: 'PLTR', name: 'Palantir Technologies', sector: 'AI & Software', market: 'US', exchange: 'NASDAQ', assetClass: 'stocks', basePrice: 68.4, annualVol: 0.52, drift: 0.24 },
  { ticker: 'JPM', name: 'JPMorgan Chase & Co.', sector: 'Banking', market: 'US', exchange: 'NYSE', assetClass: 'stocks', basePrice: 244.8, annualVol: 0.21, drift: 0.12 },
  // Indian Stocks — NSE (.NS)
  { ticker: 'RELIANCE.NS', name: 'Reliance Industries', sector: 'Energy & Telecom', market: 'NSE', exchange: 'NSE', basePrice: 1294.5, annualVol: 0.23, drift: 0.13 },
  { ticker: 'TCS.NS', name: 'Tata Consultancy Svcs', sector: 'IT Services', market: 'NSE', exchange: 'NSE', basePrice: 4148.0, annualVol: 0.21, drift: 0.12 },
  { ticker: 'INFY.NS', name: 'Infosys Limited', sector: 'IT Services', market: 'NSE', exchange: 'NSE', basePrice: 1876.25, annualVol: 0.25, drift: 0.11 },
  { ticker: 'HDFCBANK.NS', name: 'HDFC Bank Ltd.', sector: 'Banking', market: 'NSE', exchange: 'NSE', basePrice: 1742.8, annualVol: 0.20, drift: 0.10 },
  { ticker: 'ICICIBANK.NS', name: 'ICICI Bank Ltd.', sector: 'Banking', market: 'NSE', exchange: 'NSE', basePrice: 1288.4, annualVol: 0.22, drift: 0.14 },
  { ticker: 'SBIN.NS', name: 'State Bank of India', sector: 'PSU Banking', market: 'NSE', exchange: 'NSE', basePrice: 842.6, annualVol: 0.27, drift: 0.15 },
  { ticker: 'BHARTIARTL.NS', name: 'Bharti Airtel Ltd.', sector: 'Telecom', market: 'NSE', exchange: 'NSE', basePrice: 1648.0, annualVol: 0.24, drift: 0.16 },
  { ticker: 'ITC.NS', name: 'ITC Limited', sector: 'FMCG', market: 'NSE', exchange: 'NSE', basePrice: 478.2, annualVol: 0.18, drift: 0.10 },
  { ticker: 'LT.NS', name: 'Larsen & Toubro', sector: 'Infrastructure', market: 'NSE', exchange: 'NSE', basePrice: 3624.0, annualVol: 0.26, drift: 0.15 },
  { ticker: 'BAJFINANCE.NS', name: 'Bajaj Finance Ltd.', sector: 'Financial Services', market: 'NSE', exchange: 'NSE', basePrice: 7180.0, annualVol: 0.29, drift: 0.14 },
  { ticker: 'TATAMOTORS.NS', name: 'Tata Motors Ltd.', sector: 'Automotive', market: 'NSE', exchange: 'NSE', basePrice: 918.5, annualVol: 0.34, drift: 0.17 },
  { ticker: 'SUNPHARMA.NS', name: 'Sun Pharmaceutical', sector: 'Pharmaceuticals', market: 'NSE', exchange: 'NSE', basePrice: 1812.4, annualVol: 0.22, drift: 0.14 },
  // Indian Stocks — BSE (.BO)
  { ticker: 'RELIANCE.BO', name: 'Reliance Industries (BSE)', sector: 'Energy & Telecom', market: 'BSE', exchange: 'BSE', basePrice: 1293.8, annualVol: 0.23, drift: 0.13 },
  { ticker: 'TCS.BO', name: 'Tata Consultancy (BSE)', sector: 'IT Services', market: 'BSE', exchange: 'BSE', basePrice: 4146.2, annualVol: 0.21, drift: 0.12 },
  { ticker: 'HDFCBANK.BO', name: 'HDFC Bank (BSE)', sector: 'Banking', market: 'BSE', exchange: 'BSE', basePrice: 1741.9, annualVol: 0.20, drift: 0.10 },
  { ticker: 'INFY.BO', name: 'Infosys Ltd (BSE)', sector: 'IT Services', market: 'BSE', exchange: 'BSE', basePrice: 1875.4, annualVol: 0.25, drift: 0.11 },
  { ticker: 'SBIN.BO', name: 'State Bank of India (BSE)', sector: 'PSU Banking', market: 'BSE', exchange: 'BSE', basePrice: 842.6, annualVol: 0.27, drift: 0.15 },
  { ticker: 'TATAMOTORS.BO', name: 'Tata Motors (BSE)', sector: 'Automotive', market: 'BSE', exchange: 'BSE', basePrice: 918.5, annualVol: 0.34, drift: 0.17 },
  { ticker: 'BAJFINANCE.BO', name: 'Bajaj Finance (BSE)', sector: 'Financial Services', market: 'BSE', exchange: 'BSE', basePrice: 7178.0, annualVol: 0.29, drift: 0.14 },
  { ticker: 'BHARTIARTL.BO', name: 'Bharti Airtel (BSE)', sector: 'Telecom', market: 'BSE', exchange: 'BSE', basePrice: 1647.5, annualVol: 0.24, drift: 0.16 },
  { ticker: 'ITC.BO', name: 'ITC Limited (BSE)', sector: 'FMCG', market: 'BSE', exchange: 'BSE', basePrice: 478.0, annualVol: 0.18, drift: 0.10 },
  { ticker: 'LT.BO', name: 'Larsen & Toubro (BSE)', sector: 'Infrastructure', market: 'BSE', exchange: 'BSE', basePrice: 3622.5, annualVol: 0.26, drift: 0.15 },
];

const TICKER_REGEX = /^[A-Z0-9^.-]{1,16}$/;
const ALLOWED_YF_HOSTS = new Set(['query1.finance.yahoo.com', 'query2.finance.yahoo.com']);
const ALLOWED_NASDAQ_HOSTS = new Set(['api.nasdaq.com']);
const ALLOWED_ALPACA_HOSTS = new Set(['data.alpaca.markets', 'paper-api.alpaca.markets']);

export function normalizeTicker(raw: string, defaultMarket: MarketRegion = 'US'): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9^.-]/g, '');
  if (!cleaned || !TICKER_REGEX.test(cleaned)) {
    throw new Error(`Invalid ticker symbol: "${raw}". Use symbols like AAPL, RELIANCE.NS, or TATAMOTORS.BO.`);
  }
  if ((defaultMarket === 'NSE' || defaultMarket === 'BSE') && !cleaned.includes('.') && !cleaned.startsWith('^')) {
    const knownUS = WATCHLIST_CATALOG.some((t) => t.market === 'US' && t.ticker === cleaned);
    if (!knownUS) {
      return `${cleaned}${defaultMarket === 'BSE' ? '.BO' : '.NS'}`;
    }
  }
  return cleaned;
}

export function inferCurrencyFromTicker(ticker: string): 'USD' | 'INR' {
  return ticker.endsWith('.NS') || ticker.endsWith('.BO') ? 'INR' : 'USD';
}

interface CachedBars {
  bars: OHLCVBar[];
  provider: 'NasdaqProvider' | 'YFinanceProvider' | 'AlpacaPaperProvider' | 'LocalQuantFeed';
  fetchedAt: number;
}

const barCache = new Map<string, CachedBars>();
const livePriceState = new Map<
  string,
  { price: number; dayHigh: number; dayLow: number; prevClose: number; volume: number; updatedAt: number }
>();

const CACHE_TTL_MS = 1000 * 60 * 5;

/**
 * Zero-key Alternative to Yahoo Finance: Official Nasdaq Public Market Data API.
 * Supports US Stocks & ETFs for daily OHLCV and live quotes. Automatically delegates
 * NSE (.NS/.BO) tickers and 15m intraday bars to YFinanceProvider.
 */
export class NasdaqProvider implements MarketDataProvider {
  readonly providerName = 'NasdaqProvider' as const;
  private readonly fallback = new YFinanceProvider();

  async getHistoricalOHLCV(ticker: string, horizon: TradingHorizon): Promise<OHLCVBar[]> {
    // Nasdaq public historical endpoint covers US daily bars; route NSE or 15m intraday to YFinance
    if (ticker.endsWith('.NS') || ticker.endsWith('.BO') || horizon === 'INTRADAY') {
      return this.fallback.getHistoricalOHLCV(ticker, horizon);
    }

    const cacheKey = `NASDAQ:${ticker}:${horizon}`;
    const cached = barCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return cached.bars;
    }

    const meta = WATCHLIST_CATALOG.find((c) => c.ticker === ticker);
    const assetClasses: Array<'stocks' | 'etf'> =
      meta?.assetClass === 'etf' ? ['etf', 'stocks'] : ['stocks', 'etf'];

    const toDate = new Date().toISOString().slice(0, 10);
    const fromDate = new Date(Date.now() - 560 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    for (const assetClass of assetClasses) {
      const url = new URL(
        `https://api.nasdaq.com/api/quote/${encodeURIComponent(ticker)}/historical`
      );
      url.searchParams.set('assetclass', assetClass);
      url.searchParams.set('fromdate', fromDate);
      url.searchParams.set('todate', toDate);
      url.searchParams.set('limit', '400');

      if (!ALLOWED_NASDAQ_HOSTS.has(url.hostname)) {
        throw new Error('Blocked non-allowlisted Nasdaq host.');
      }

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(url.toString(), {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            Accept: 'application/json',
          },
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (res.ok) {
          const json = (await res.json()) as {
            data?: {
              tradesTable?: {
                rows?: Array<{
                  date?: string;
                  close?: string;
                  volume?: string;
                  open?: string;
                  high?: string;
                  low?: string;
                }>;
              };
            };
          };

          const rows = json.data?.tradesTable?.rows ?? [];
          if (rows.length >= 90) {
            const bars: OHLCVBar[] = [];
            for (const r of rows) {
              const dtMs = parseUsDateToUtcMs(r.date ?? '');
              const o = parsePriceString(r.open);
              const h = parsePriceString(r.high);
              const l = parsePriceString(r.low);
              const c = parsePriceString(r.close);
              const v = parseVolumeString(r.volume);
              if (dtMs && o > 0 && h > 0 && l > 0 && c > 0) {
                bars.push({
                  time: Math.floor(dtMs / 1000),
                  date: new Date(dtMs).toISOString(),
                  open: round2(o),
                  high: round2(Math.max(h, o, c)),
                  low: round2(Math.min(l, o, c)),
                  close: round2(c),
                  volume: Math.max(100, v),
                });
              }
            }

            bars.sort((a, b) => a.time - b.time);
            if (bars.length >= 90) {
              barCache.set(cacheKey, {
                bars,
                provider: 'NasdaqProvider',
                fetchedAt: Date.now(),
              });
              seedLiveQuoteFromBars(ticker, bars);
              return bars;
            }
          }
        }
      } catch {
        // Try next asset class or fallback
      }
    }

    return this.fallback.getHistoricalOHLCV(ticker, horizon);
  }

  async getLiveQuote(ticker: string): Promise<LiveQuote> {
    const bars = await this.getHistoricalOHLCV(ticker, 'SWING');
    const cached = barCache.get(`NASDAQ:${ticker}:SWING`) ?? barCache.get(`YF:${ticker}:SWING`);
    return buildLiveQuoteTick(ticker, bars, cached?.provider ?? 'NasdaqProvider', false);
  }
}

export class YFinanceProvider implements MarketDataProvider {
  readonly providerName = 'YFinanceProvider' as const;

  async getHistoricalOHLCV(ticker: string, horizon: TradingHorizon): Promise<OHLCVBar[]> {
    const cacheKey = `YF:${ticker}:${horizon}`;
    const cached = barCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return cached.bars;
    }

    const range = horizon === 'INTRADAY' ? '1mo' : '2y';
    const interval = horizon === 'INTRADAY' ? '15m' : '1d';
    const url = new URL(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}`
    );
    url.searchParams.set('range', range);
    url.searchParams.set('interval', interval);
    url.searchParams.set('includePrePost', 'false');

    if (!ALLOWED_YF_HOSTS.has(url.hostname)) {
      throw new Error('Blocked non-allowlisted market data host.');
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url.toString(), {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; QuantDeskCopilot/1.0)',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const json = (await res.json()) as {
          chart?: {
            result?: Array<{
              timestamp?: number[];
              indicators?: {
                quote?: Array<{
                  open?: Array<number | null>;
                  high?: Array<number | null>;
                  low?: Array<number | null>;
                  close?: Array<number | null>;
                  volume?: Array<number | null>;
                }>;
              };
            }>;
          };
        };

        const result = json.chart?.result?.[0];
        const timestamps = result?.timestamp ?? [];
        const quote = result?.indicators?.quote?.[0];

        if (quote && timestamps.length >= 90) {
          const bars: OHLCVBar[] = [];
          for (let i = 0; i < timestamps.length; i++) {
            const o = quote.open?.[i];
            const h = quote.high?.[i];
            const l = quote.low?.[i];
            const c = quote.close?.[i];
            const v = quote.volume?.[i] ?? 0;
            if (
              typeof o === 'number' &&
              typeof h === 'number' &&
              typeof l === 'number' &&
              typeof c === 'number' &&
              Number.isFinite(c) &&
              c > 0
            ) {
              bars.push({
                time: timestamps[i],
                date: new Date(timestamps[i] * 1000).toISOString(),
                open: round2(o),
                high: round2(Math.max(h, o, c)),
                low: round2(Math.min(l, o, c)),
                close: round2(c),
                volume: Math.max(100, Math.round(v)),
              });
            }
          }

          if (bars.length >= 90) {
            barCache.set(cacheKey, {
              bars,
              provider: 'YFinanceProvider',
              fetchedAt: Date.now(),
            });
            seedLiveQuoteFromBars(ticker, bars);
            return bars;
          }
        }
      }
    } catch {
      // Fall through to deterministic local quantitative generator when network is unavailable
    }

    const fallbackBars = generateDeterministicOHLCV(ticker, horizon);
    barCache.set(cacheKey, {
      bars: fallbackBars,
      provider: 'LocalQuantFeed',
      fetchedAt: Date.now(),
    });
    seedLiveQuoteFromBars(ticker, fallbackBars);
    return fallbackBars;
  }

  async getLiveQuote(ticker: string): Promise<LiveQuote> {
    const bars = await this.getHistoricalOHLCV(ticker, 'SWING');
    const cached = barCache.get(`YF:${ticker}:SWING`);
    return buildLiveQuoteTick(ticker, bars, cached?.provider ?? 'YFinanceProvider', false);
  }
}

export class AlpacaPaperProvider implements MarketDataProvider {
  readonly providerName = 'AlpacaPaperProvider' as const;
  private readonly apiKey: string;
  private readonly secretKey: string;
  private readonly fallback = new NasdaqProvider();

  constructor(apiKey: string, secretKey: string) {
    this.apiKey = apiKey;
    this.secretKey = secretKey;
  }

  async getHistoricalOHLCV(ticker: string, horizon: TradingHorizon): Promise<OHLCVBar[]> {
    if (ticker.endsWith('.NS') || ticker.endsWith('.BO')) {
      return this.fallback.getHistoricalOHLCV(ticker, horizon);
    }

    const timeframe = horizon === 'INTRADAY' ? '15Min' : '1Day';
    const startDate = new Date(
      Date.now() - (horizon === 'INTRADAY' ? 25 : 620) * 24 * 60 * 60 * 1000
    ).toISOString();
    const url = new URL(`https://data.alpaca.markets/v2/stocks/${encodeURIComponent(ticker)}/bars`);
    url.searchParams.set('timeframe', timeframe);
    url.searchParams.set('start', startDate);
    url.searchParams.set('limit', '500');
    url.searchParams.set('adjustment', 'split');

    if (!ALLOWED_ALPACA_HOSTS.has(url.hostname)) {
      throw new Error('Blocked non-allowlisted Alpaca host.');
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url.toString(), {
        headers: {
          'APCA-API-KEY-ID': this.apiKey,
          'APCA-API-SECRET-KEY': this.secretKey,
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const json = (await res.json()) as {
          bars?: Array<{ t: string; o: number; h: number; l: number; c: number; v: number }>;
        };
        if (json.bars && json.bars.length >= 90) {
          const bars: OHLCVBar[] = json.bars.map((b) => ({
            time: Math.floor(new Date(b.t).getTime() / 1000),
            date: b.t,
            open: round2(b.o),
            high: round2(b.h),
            low: round2(b.l),
            close: round2(b.c),
            volume: Math.round(b.v),
          }));
          barCache.set(`ALPACA:${ticker}:${horizon}`, {
            bars,
            provider: 'AlpacaPaperProvider',
            fetchedAt: Date.now(),
          });
          seedLiveQuoteFromBars(ticker, bars);
          return bars;
        }
      }
    } catch {
      // Fallback gracefully
    }
    return this.fallback.getHistoricalOHLCV(ticker, horizon);
  }

  async getLiveQuote(ticker: string): Promise<LiveQuote> {
    const bars = await this.getHistoricalOHLCV(ticker, 'SWING');
    const cached =
      barCache.get(`ALPACA:${ticker}:SWING`) ??
      barCache.get(`NASDAQ:${ticker}:SWING`) ??
      barCache.get(`YF:${ticker}:SWING`);
    return buildLiveQuoteTick(ticker, bars, cached?.provider ?? 'AlpacaPaperProvider', false);
  }
}

export function getActiveMarketProvider(preference: DataProviderPreference = 'NASDAQ'): {
  provider: MarketDataProvider;
  alpacaConfigured: boolean;
} {
  const key = process.env.ALPACA_API_KEY?.trim();
  const secret = process.env.ALPACA_SECRET_KEY?.trim();
  const alpacaConfigured = Boolean(key && secret);

  if (preference === 'ALPACA' && key && secret) {
    return {
      provider: new AlpacaPaperProvider(key, secret),
      alpacaConfigured,
    };
  }
  if (preference === 'YFINANCE') {
    return {
      provider: new YFinanceProvider(),
      alpacaConfigured,
    };
  }
  // Default alternative to Yahoo Finance: Nasdaq Official Public API (auto-delegates NSE/15m to YFinance)
  return {
    provider: new NasdaqProvider(),
    alpacaConfigured,
  };
}

export async function getStreamingTick(
  ticker: string,
  preference: DataProviderPreference = 'NASDAQ'
): Promise<LiveQuote> {
  const { provider } = getActiveMarketProvider(preference);
  const bars = await provider.getHistoricalOHLCV(ticker, 'SWING');
  const cached =
    barCache.get(`NASDAQ:${ticker}:SWING`) ??
    barCache.get(`YF:${ticker}:SWING`) ??
    barCache.get(`ALPACA:${ticker}:SWING`);
  return buildLiveQuoteTick(ticker, bars, cached?.provider ?? provider.providerName, true);
}

export async function getWatchlistQuotes(
  market: MarketRegion,
  preference: DataProviderPreference = 'NASDAQ'
): Promise<TickerWatchItem[]> {
  const items = WATCHLIST_CATALOG.filter((item) => item.market === market);
  const { provider } = getActiveMarketProvider(preference);

  const results = await Promise.all(
    items.map(async (meta) => {
      const bars = await provider.getHistoricalOHLCV(meta.ticker, 'SWING');
      const last = bars[bars.length - 1];
      const prev = bars[bars.length - 2] ?? last;
      const state = livePriceState.get(meta.ticker);
      const price = state ? state.price : last.close;
      const changePct = prev.close > 0 ? ((price - prev.close) / prev.close) * 100 : 0;
      const currency = inferCurrencyFromTicker(meta.ticker);
      const quickForecast = computeQuickForecastFromBars(meta.ticker, price, bars, currency);
      return {
        ticker: meta.ticker,
        name: meta.name,
        sector: meta.sector,
        market: meta.market,
        exchange: meta.exchange,
        price: round2(price),
        changePct: round2(changePct),
        currency,
        estimatedTargetPrice: quickForecast.estimated_target_price,
        expectedMovePct: quickForecast.expected_move_pct,
        upProbabilityPct: quickForecast.up_probability_pct,
        forecastDirection: quickForecast.direction,
      };
    })
  );

  return results;
}

export async function getPublicMarketOverview(): Promise<{
  us: TickerWatchItem[];
  nse: TickerWatchItem[];
  bse: TickerWatchItem[];
  updated_at: string;
}> {
  const [us, nse, bse] = await Promise.all([
    getWatchlistQuotes('US', 'NASDAQ'),
    getWatchlistQuotes('NSE', 'NASDAQ'),
    getWatchlistQuotes('BSE', 'NASDAQ'),
  ]);
  return {
    us: us.slice(0, 6),
    nse: nse.slice(0, 6),
    bse: bse.slice(0, 6),
    updated_at: new Date().toISOString(),
  };
}

function parseUsDateToUtcMs(raw: string): number | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw.trim());
  if (!m) return null;
  const month = Number(m[1]) - 1;
  const day = Number(m[2]);
  const year = Number(m[3]);
  const ms = Date.UTC(year, month, day, 20, 0, 0);
  return Number.isFinite(ms) ? ms : null;
}

function parsePriceString(raw?: string): number {
  if (!raw) return 0;
  const n = Number(raw.replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function parseVolumeString(raw?: string): number {
  if (!raw) return 0;
  const n = Number(raw.replace(/[,\s]/g, ''));
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function seedLiveQuoteFromBars(ticker: string, bars: OHLCVBar[]): void {
  if (bars.length < 2) return;
  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2];
  if (!livePriceState.has(ticker)) {
    livePriceState.set(ticker, {
      price: last.close,
      dayHigh: last.high,
      dayLow: last.low,
      prevClose: prev.close,
      volume: last.volume,
      updatedAt: Date.now(),
    });
  }
}

function buildLiveQuoteTick(
  ticker: string,
  bars: OHLCVBar[],
  providerName: 'NasdaqProvider' | 'YFinanceProvider' | 'AlpacaPaperProvider' | 'LocalQuantFeed',
  advanceMicroTick: boolean
): LiveQuote {
  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2] ?? last;
  let state = livePriceState.get(ticker);
  if (!state) {
    state = {
      price: last.close,
      dayHigh: last.high,
      dayLow: last.low,
      prevClose: prev.close,
      volume: last.volume,
      updatedAt: Date.now(),
    };
    livePriceState.set(ticker, state);
  }

  if (advanceMicroTick) {
    const meanRevert = (last.close - state.price) * 0.08;
    const noise = (Math.random() - 0.5) * last.close * 0.0014;
    const nextPrice = round2(Math.max(0.01, state.price + meanRevert + noise));
    state.price = nextPrice;
    state.dayHigh = round2(Math.max(state.dayHigh, nextPrice));
    state.dayLow = round2(Math.min(state.dayLow, nextPrice));
    state.volume += Math.floor(Math.random() * 4500 + 800);
    state.updatedAt = Date.now();
  }

  const change = round2(state.price - state.prevClose);
  const changePct = state.prevClose > 0 ? round2((change / state.prevClose) * 100) : 0;

  return {
    ticker,
    price: state.price,
    previousClose: state.prevClose,
    change,
    changePct,
    dayHigh: state.dayHigh,
    dayLow: state.dayLow,
    volume: state.volume,
    currency: inferCurrencyFromTicker(ticker),
    provider: providerName,
    timestamp: new Date().toISOString(),
    marketOpen: true,
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function generateDeterministicOHLCV(
  ticker: string,
  horizon: TradingHorizon
): OHLCVBar[] {
  const catalogMatch = WATCHLIST_CATALOG.find((c) => c.ticker === ticker);
  const seed = hashString(`${ticker}:${horizon}:2026`);
  const rand = mulberry32(seed);

  const isNSE = ticker.endsWith('.NS') || ticker.endsWith('.BO');
  const targetEndPrice = catalogMatch?.basePrice ?? (isNSE ? 850 + (seed % 2200) : 45 + (seed % 320));
  const annualVol = catalogMatch?.annualVol ?? 0.28;
  const drift = catalogMatch?.drift ?? 0.11;

  const numBars = horizon === 'INTRADAY' ? 280 : 380;
  const dt = horizon === 'INTRADAY' ? 1 / (252 * 26) : 1 / 252;
  const stepSec = horizon === 'INTRADAY' ? 900 : 86400;

  const nowSec = Math.floor(Date.now() / 1000);
  const alignedEnd = nowSec - (nowSec % stepSec);
  const timestamps: number[] = [];
  let cursor = alignedEnd;
  while (timestamps.length < numBars) {
    const d = new Date(cursor * 1000);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) {
      timestamps.push(cursor);
    }
    cursor -= stepSec;
  }
  timestamps.reverse();

  const rawCloses: number[] = [100];
  let regimeVolMult = 1.0;
  let momentumState = 0;

  for (let i = 1; i < numBars; i++) {
    const u1 = Math.max(1e-7, rand());
    const u2 = rand();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);

    if (i % 35 === 0) {
      regimeVolMult = 0.72 + rand() * 0.75;
    }

    const shortReturn = i >= 5 ? Math.log(rawCloses[i - 1] / rawCloses[i - 5]) : 0;
    momentumState = 0.78 * momentumState + 0.22 * (z * 0.008) - shortReturn * 0.035;
    const stepVol = annualVol * regimeVolMult * Math.sqrt(dt);
    const ret = (drift - 0.5 * annualVol * annualVol) * dt + momentumState * 0.18 + stepVol * z;
    rawCloses.push(Math.max(1, rawCloses[i - 1] * Math.exp(ret)));
  }

  const scale = targetEndPrice / rawCloses[rawCloses.length - 1];
  const baseVol = isNSE ? 3_800_000 : 28_000_000;
  const bars: OHLCVBar[] = [];

  for (let i = 0; i < numBars; i++) {
    const close = rawCloses[i] * scale;
    const prevClose = i > 0 ? rawCloses[i - 1] * scale : close * (1 - 0.003);
    const gap = (rand() - 0.5) * close * 0.004;
    const open = i === 0 ? prevClose : prevClose + gap;
    const bodyMove = Math.abs(close - open);
    const intrabarRange = Math.max(
      bodyMove * 1.15,
      close * (annualVol / Math.sqrt(252)) * (0.45 + rand() * 0.9)
    );
    const high = Math.max(open, close) + intrabarRange * (0.25 + rand() * 0.45);
    const low = Math.max(0.05, Math.min(open, close) - intrabarRange * (0.25 + rand() * 0.45));

    const moveRatio = Math.abs(close - prevClose) / Math.max(0.01, prevClose);
    const volFactor = 0.65 + rand() * 0.7 + moveRatio * 28;
    const volume = Math.round(baseVol * (horizon === 'INTRADAY' ? 0.04 : 1) * volFactor);

    bars.push({
      time: timestamps[i],
      date: new Date(timestamps[i] * 1000).toISOString(),
      open: round2(open),
      high: round2(high),
      low: round2(low),
      close: round2(close),
      volume,
    });
  }

  return bars;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
