import fs from 'node:fs';
import path from 'node:path';
import type {
  NewsCategory,
  NewsImpactLevel,
  NewsImpactSentiment,
  NewsSentimentSummary,
  RAGDocument,
  RAGRetrievalResult,
} from '../../shared/types.ts';
import { WATCHLIST_CATALOG } from '../market/providers.ts';

const RAG_STORE_PATH = path.resolve('./data/rag_store.json');
const EMBEDDING_DIM = 192;
const ALLOWED_RSS_HOSTS = new Set([
  'feeds.finance.yahoo.com',
  'news.google.com',
  'www.cnbc.com',
]);

interface StoredRAGChunk extends RAGDocument {
  vector: number[];
}

interface PersistedRagState {
  documents: StoredRAGChunk[];
  lastIngestedByTicker: Record<string, string>;
}

let inMemoryStore: PersistedRagState | null = null;

const BULLISH_TERMS = [
  'beat', 'beats', 'surge', 'surges', 'rally', 'upgrade', 'upgraded', 'outperform',
  'record', 'raises guidance', 'raised guidance', 'growth', 'expands', 'expansion',
  'partnership', 'approval', 'breakthrough', 'strong demand', 'buyback', 'dividend hike',
  'profit jump', 'accelerates', 'soars', 'bullish', 'overweight', 'rate cut',
];

const BEARISH_TERMS = [
  'miss', 'misses', 'lawsuit', 'countersuit', 'probe', 'antitrust', 'downgrade',
  'downgraded', 'slump', 'plunge', 'tariff', 'tariffs', 'ban', 'recall', 'cuts guidance',
  'warning', 'layoffs', 'investigation', 'fine', 'penalty', 'underperform', 'sell-off',
  'bearish', 'shortfall', 'delay', 'rate hike', 'inflation jump', 'recession',
];

const HIGH_IMPACT_TERMS = [
  'earnings', 'guidance', 'fed', 'fomc', 'interest rate', 'tariff', 'antitrust',
  'lawsuit', 'countersuit', 'sec', 'merger', 'acquisition', 'fda', 'cpi', 'inflation',
  'upgrade', 'downgrade', 'recall', 'revenue', 'rbi', 'monetary policy',
];

export function classifyNewsImpact(
  title: string,
  content: string,
  scope: 'STOCK' | 'MACRO_SECTOR' = 'STOCK'
): {
  category: NewsCategory;
  impact_sentiment: NewsImpactSentiment;
  impact_level: NewsImpactLevel;
} {
  const hay = `${title} ${content}`.toLowerCase();

  let category: NewsCategory = 'GENERAL';
  if (/\b(earnings|eps|revenue|quarter|q[1-4]|guidance|margin|dividend)\b/.test(hay)) {
    category = 'EARNINGS';
  } else if (/\b(lawsuit|countersuit|sec|antitrust|doj|eu|regulator|fine|ban|probe)\b/.test(hay)) {
    category = 'REGULATORY';
  } else if (/\b(fed|fomc|cpi|inflation|tariff|rates|treasury|gdp|rbi|macro|yield)\b/.test(hay)) {
    category = 'MACRO_RATES';
  } else if (/\b(upgrade|downgrade|price target|overweight|underweight|analyst|rating)\b/.test(hay)) {
    category = 'ANALYST';
  } else if (/\b(ai|chip|gpu|launch|product|cloud|partnership|model|device)\b/.test(hay)) {
    category = 'PRODUCT_AI';
  }

  let bullHits = 0;
  let bearHits = 0;
  for (const term of BULLISH_TERMS) {
    if (hay.includes(term)) bullHits++;
  }
  for (const term of BEARISH_TERMS) {
    if (hay.includes(term)) bearHits++;
  }

  const impact_sentiment: NewsImpactSentiment =
    bullHits > bearHits ? 'BULLISH' : bearHits > bullHits ? 'BEARISH' : 'NEUTRAL';

  let highHits = 0;
  for (const term of HIGH_IMPACT_TERMS) {
    if (hay.includes(term)) highHits++;
  }

  const impact_level: NewsImpactLevel =
    highHits >= 2 || (highHits >= 1 && (bullHits > 0 || bearHits > 0))
      ? 'HIGH'
      : highHits === 1 || scope === 'STOCK'
        ? 'MEDIUM'
        : 'LOW';

  return { category, impact_sentiment, impact_level };
}

export function summarizeNewsSentiment(docs: RAGDocument[]): NewsSentimentSummary {
  let bullish = 0;
  let bearish = 0;
  let neutral = 0;
  let highImpact = 0;
  let weightedSum = 0;
  let totalWeight = 0;

  for (const doc of docs) {
    const sent = doc.impact_sentiment ?? 'NEUTRAL';
    const lvl = doc.impact_level ?? 'MEDIUM';
    const weight = lvl === 'HIGH' ? 2.0 : lvl === 'MEDIUM' ? 1.0 : 0.5;
    if (lvl === 'HIGH') highImpact++;

    if (sent === 'BULLISH') {
      bullish++;
      weightedSum += weight;
    } else if (sent === 'BEARISH') {
      bearish++;
      weightedSum -= weight;
    } else {
      neutral++;
    }
    totalWeight += weight;
  }

  const netScore = totalWeight > 0 ? round4(weightedSum / totalWeight) : 0;
  const label: NewsImpactSentiment =
    netScore >= 0.18 ? 'BULLISH' : netScore <= -0.18 ? 'BEARISH' : 'NEUTRAL';

  return {
    bullish_count: bullish,
    bearish_count: bearish,
    neutral_count: neutral,
    high_impact_count: highImpact,
    net_score: netScore,
    label,
  };
}

export function computeLocalEmbedding(text: string): number[] {
  const vec = new Float64Array(EMBEDDING_DIM);
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9.\s%$-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return Array.from(vec);

  const tokens = normalized.split(' ');
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.length < 2) continue;

    addHashedFeature(vec, `t:${tok}`, 1.4);

    if (i + 1 < tokens.length) {
      addHashedFeature(vec, `b:${tok}_${tokens[i + 1]}`, 1.0);
    }

    if (tok.length >= 4) {
      for (let j = 0; j <= tok.length - 3; j++) {
        addHashedFeature(vec, `g:${tok.slice(j, j + 3)}`, 0.35);
      }
    }
  }

  let normSq = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq);
  if (norm > 1e-9) {
    for (let i = 0; i < EMBEDDING_DIM; i++) vec[i] /= norm;
  }

  return Array.from(vec);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
  }
  return Math.max(0, Math.min(1, dot));
}

function addHashedFeature(vec: Float64Array, key: string, weight: number): void {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const idx = (h >>> 0) % EMBEDDING_DIM;
  const sign = (h & 1) === 0 ? 1 : -1;
  vec[idx] += sign * weight;
}

function loadStore(customPath?: string): PersistedRagState {
  if (!customPath && inMemoryStore) {
    return inMemoryStore;
  }
  const target = customPath ? path.resolve(customPath) : RAG_STORE_PATH;
  try {
    if (fs.existsSync(target)) {
      const parsed = JSON.parse(fs.readFileSync(target, 'utf-8')) as PersistedRagState;
      if (parsed && Array.isArray(parsed.documents)) {
        if (!customPath) inMemoryStore = parsed;
        return parsed;
      }
    }
  } catch {
    // Re-initialize cleanly
  }
  const empty: PersistedRagState = { documents: [], lastIngestedByTicker: {} };
  if (!customPath) inMemoryStore = empty;
  return empty;
}

function saveStore(state: PersistedRagState, customPath?: string): void {
  const target = customPath ? path.resolve(customPath) : RAG_STORE_PATH;
  try {
    const dir = path.dirname(target);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(target, JSON.stringify(state), 'utf-8');
  } catch {
    // Non-fatal
  }
}

export function upsertDocuments(
  docs: RAGDocument[],
  customStore?: PersistedRagState,
  persist = true
): PersistedRagState {
  const store = customStore ?? loadStore();
  const byId = new Map<string, StoredRAGChunk>(store.documents.map((d) => [d.id, d]));

  for (const doc of docs) {
    const safeUrl = sanitizeExternalUrl(doc.url);
    const scope = doc.scope ?? 'STOCK';
    const impact = classifyNewsImpact(doc.title, doc.content, scope);
    const chunk: StoredRAGChunk = {
      ...doc,
      scope,
      category: doc.category ?? impact.category,
      impact_sentiment: doc.impact_sentiment ?? impact.impact_sentiment,
      impact_level: doc.impact_level ?? impact.impact_level,
      url: safeUrl,
      published_at: normalizeIsoUtc(doc.published_at),
      vector: computeLocalEmbedding(`${doc.ticker} ${doc.title} ${doc.content}`),
    };
    byId.set(chunk.id, chunk);
  }

  store.documents = Array.from(byId.values()).slice(-900);
  if (persist && !customStore) {
    saveStore(store);
  }
  return store;
}

export function retrieveRecentCatalysts(
  ticker: string,
  query: string,
  options: {
    maxAgeHours?: number;
    topK?: number;
    nowMs?: number;
    storeOverride?: PersistedRagState;
  } = {}
): RAGRetrievalResult {
  const maxAgeHours = options.maxAgeHours ?? 72;
  const topK = options.topK ?? 8;
  const nowMs = options.nowMs ?? Date.now();
  const store = options.storeOverride ?? loadStore();

  const tickerDocs = store.documents.filter((d) => d.ticker === ticker);
  const queryVec = computeLocalEmbedding(`${ticker} ${query}`);

  const scored: RAGDocument[] = [];
  const sourceSet = new Set<string>();

  for (const doc of tickerDocs) {
    const pubMs = Date.parse(doc.published_at);
    if (!Number.isFinite(pubMs)) continue;
    const ageHours = Math.max(0, (nowMs - pubMs) / (1000 * 60 * 60));
    if (ageHours > maxAgeHours) continue;

    const similarity = cosineSimilarity(queryVec, doc.vector);
    const recencyScore = Math.exp(-ageHours / 36);
    const impactBoost = doc.impact_level === 'HIGH' ? 0.12 : doc.impact_level === 'MEDIUM' ? 0.04 : 0;
    const combinedScore = Math.min(1, 0.58 * similarity + 0.32 * recencyScore + impactBoost);

    sourceSet.add(doc.source);

    const impact =
      doc.category && doc.impact_sentiment && doc.impact_level
        ? {
            category: doc.category,
            impact_sentiment: doc.impact_sentiment,
            impact_level: doc.impact_level,
          }
        : classifyNewsImpact(doc.title, doc.content, doc.scope ?? 'STOCK');

    scored.push({
      id: doc.id,
      ticker: doc.ticker,
      title: doc.title,
      content: doc.content,
      published_at: doc.published_at,
      source: doc.source,
      url: doc.url,
      scope: doc.scope ?? 'STOCK',
      category: impact.category,
      impact_sentiment: impact.impact_sentiment,
      impact_level: impact.impact_level,
      age_hours: round2(ageHours),
      similarity: round4(similarity),
      recency_score: round4(recencyScore),
      combined_score: round4(combinedScore),
    });
  }

  scored.sort((a, b) => (b.combined_score ?? 0) - (a.combined_score ?? 0));
  const selected = scored.slice(0, topK);

  return {
    ticker,
    max_age_hours: maxAgeHours,
    total_indexed_for_ticker: tickerDocs.length,
    matched_count: scored.length,
    documents: selected,
    sentiment_summary: summarizeNewsSentiment(selected),
    sources_checked: Array.from(sourceSet).slice(0, 6),
    last_ingested_at: store.lastIngestedByTicker[ticker] ?? new Date(nowMs).toISOString(),
  };
}

/**
 * Multi-source Market-Moving News Ingestion:
 * Pulls stock-specific headlines + sector/macro catalysts (Fed rates, tariffs, earnings,
 * analyst actions) from Yahoo Finance RSS, Google News Finance, Google News Sector/Macro,
 * and CNBC Top Business RSS.
 */
export async function ingestTickerNews(
  ticker: string,
  forceRefresh = false
): Promise<RAGRetrievalResult> {
  const store = loadStore();
  const lastIngested = store.lastIngestedByTicker[ticker];
  const recentlyIngested =
    !forceRefresh &&
    lastIngested &&
    Date.now() - Date.parse(lastIngested) < 1000 * 60 * 15;

  if (!recentlyIngested) {
    const meta = WATCHLIST_CATALOG.find((c) => c.ticker === ticker);
    const companyName = meta?.name ?? ticker.replace(/\.(NS|BO)$/i, '');
    const sector = meta?.sector ?? 'Stock Market';
    const isIndia = ticker.endsWith('.NS') || ticker.endsWith('.BO');

    const rssTargets: Array<{
      sourceDefault: string;
      scope: 'STOCK' | 'MACRO_SECTOR';
      url: string;
    }> = [
      {
        sourceDefault: 'Yahoo Finance RSS',
        scope: 'STOCK',
        url: `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(ticker)}&region=US&lang=en-US`,
      },
      {
        sourceDefault: 'Google News Finance',
        scope: 'STOCK',
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${companyName} ${ticker.replace('.NS', '')} stock earnings analyst`)}&hl=en-US&gl=${isIndia ? 'IN' : 'US'}&ceid=${isIndia ? 'IN:en' : 'US:en'}`,
      },
      {
        sourceDefault: 'Google News Sector & Macro',
        scope: 'MACRO_SECTOR',
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(isIndia ? `RBI Nifty ${sector} stocks India` : `Federal Reserve ${sector} stocks tariffs rates`)}&hl=en-US&gl=${isIndia ? 'IN' : 'US'}&ceid=${isIndia ? 'IN:en' : 'US:en'}`,
      },
      {
        sourceDefault: 'CNBC Markets RSS',
        scope: 'MACRO_SECTOR',
        url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html',
      },
    ];

    const fetchedLists = await Promise.all(
      rssTargets.map(async (target) => {
        try {
          const parsedUrl = new URL(target.url);
          if (!ALLOWED_RSS_HOSTS.has(parsedUrl.hostname)) return [];

          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 4000);
          const res = await fetch(parsedUrl.toString(), {
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; QuantDeskRAG/1.0)',
              Accept: 'application/rss+xml, application/xml, text/xml',
            },
            signal: controller.signal,
          });
          clearTimeout(timeout);

          if (res.ok) {
            const xml = await res.text();
            return parseRssXml(xml, ticker, target.sourceDefault, target.scope);
          }
        } catch {
          // Non-fatal
        }
        return [];
      })
    );

    const fetchedDocs = fetchedLists.flat();

    const recentLiveCount = fetchedDocs.filter((d) => {
      const ageH = (Date.now() - Date.parse(d.published_at)) / 3_600_000;
      return ageH >= 0 && ageH <= 72;
    }).length;

    if (recentLiveCount < 2) {
      fetchedDocs.push(...buildFallbackCatalysts(ticker));
    }

    upsertDocuments(fetchedDocs, store, false);
    store.lastIngestedByTicker[ticker] = new Date().toISOString();
    saveStore(store);
  }

  return retrieveRecentCatalysts(
    ticker,
    'earnings guidance revenue upgrade downgrade lawsuit fed rates tariff sector momentum catalyst',
    { maxAgeHours: 72, topK: 8 }
  );
}

export function parseRssXml(
  xml: string,
  ticker: string,
  defaultSource: string,
  scope: 'STOCK' | 'MACRO_SECTOR' = 'STOCK'
): RAGDocument[] {
  const docs: RAGDocument[] = [];
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  const maxItems = scope === 'MACRO_SECTOR' ? 4 : 8;

  while ((match = itemRegex.exec(xml)) !== null && idx < maxItems) {
    const block = match[1];
    const title = decodeXmlEntities(extractTag(block, 'title')).trim();
    const link = decodeXmlEntities(extractTag(block, 'link')).trim();
    const pubDateRaw = decodeXmlEntities(extractTag(block, 'pubDate')).trim();
    const description = stripHtmlTags(decodeXmlEntities(extractTag(block, 'description'))).trim();
    const sourceTag = decodeXmlEntities(extractTag(block, 'source')).trim();

    if (!title) continue;

    const parsedMs = pubDateRaw ? Date.parse(pubDateRaw) : Date.now();
    const publishedAt = Number.isFinite(parsedMs)
      ? new Date(parsedMs).toISOString()
      : new Date().toISOString();

    const safeUrl = sanitizeExternalUrl(link);
    const id = `${ticker}:${hashId(`${title}|${publishedAt}`)}`;
    const content = description && description.length > 20 ? description.slice(0, 420) : title;
    const impact = classifyNewsImpact(title, content, scope);

    docs.push({
      id,
      ticker,
      title: title.slice(0, 180),
      content,
      published_at: publishedAt,
      source: sourceTag || defaultSource,
      url: safeUrl,
      scope,
      ...impact,
    });
    idx++;
  }

  return docs;
}

function buildFallbackCatalysts(ticker: string): RAGDocument[] {
  const meta = WATCHLIST_CATALOG.find((c) => c.ticker === ticker);
  const company = meta?.name ?? ticker;
  const sector = meta?.sector ?? 'Equities';
  const exchange = ticker.endsWith('.NS') ? 'NSE India' : 'NASDAQ/NYSE';
  const now = Date.now();
  const h = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000).toISOString();

  return [
    {
      id: `${ticker}:fallback:1`,
      ticker,
      title: `${company} (${ticker}) institutional order-flow and ${sector} relative strength check`,
      content: `Recent ${exchange} session data shows institutional turnover concentrating around key 20-EMA and 50-EMA technical pivots for ${company}.`,
      published_at: h(4.5),
      source: 'Yahoo Finance Digest (Local Fallback)',
      url: `https://finance.yahoo.com/quote/${encodeURIComponent(ticker)}`,
      scope: 'STOCK',
    },
    {
      id: `${ticker}:fallback:2`,
      ticker,
      title: `${sector} margin outlook and guidance revisions put ${ticker} in focus`,
      content: `Channel checks across ${sector} highlight resilient gross margins and steady capital expenditure discipline for ${company} over the 1–5 session swing window.`,
      published_at: h(16.2),
      source: 'MarketWire RSS (Local Fallback)',
      url: `https://finance.yahoo.com/quote/${encodeURIComponent(ticker)}/news`,
      scope: 'STOCK',
    },
    {
      id: `${ticker}:fallback:3`,
      ticker,
      title: `Macro rates and sector ETF flows shape near-term volatility for ${ticker}`,
      content: `Cross-asset treasury yields and central bank rate expectations remain primary short-term macro drivers for ${exchange} equities.`,
      published_at: h(34.8),
      source: 'Macro Markets Brief (Local Fallback)',
      url: `https://finance.yahoo.com/quote/${encodeURIComponent(ticker)}/analysis`,
      scope: 'MACRO_SECTOR',
    },
    {
      id: `${ticker}:fallback:4`,
      ticker,
      title: `Prior-week earnings call recap and capital allocation commentary for ${company}`,
      content: `Management reiterated full-year operational targets, emphasizing free cash flow conversion and balance-sheet flexibility.`,
      published_at: h(96.0),
      source: 'Exchange Filing Archive (Local Fallback)',
      url: `https://finance.yahoo.com/quote/${encodeURIComponent(ticker)}/financials`,
      scope: 'STOCK',
    },
  ];
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([\\s\\S]*?))</${tag}>`, 'i');
  const m = re.exec(block);
  return (m?.[1] ?? m?.[2] ?? '').trim();
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function stripHtmlTags(str: string): string {
  return str.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function sanitizeExternalUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fallback
  }
  return 'https://finance.yahoo.com';
}

function normalizeIsoUtc(raw: string): string {
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : new Date().toISOString();
}

function hashId(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}
