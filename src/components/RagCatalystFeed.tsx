import { useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import type { NewsCategory, NewsImpactSentiment, RAGRetrievalResult } from '../shared/types';
import { formatUtcTimestamp, safeHref } from '../utils/format';

interface RagCatalystFeedProps {
  ragContext: RAGRetrievalResult;
  maxAgeHours: number;
  onChangeWindow: (hours: number) => void;
  onRefreshFeeds: () => void;
  isRefreshing: boolean;
}

type NewsFilter = 'ALL' | 'STOCK' | 'MACRO' | 'HIGH';

const CATEGORY_LABELS: Record<NewsCategory, string> = {
  EARNINGS: 'Earnings',
  MACRO_RATES: 'Macro & Rates',
  REGULATORY: 'Regulatory',
  PRODUCT_AI: 'Product / AI',
  ANALYST: 'Analyst',
  GENERAL: 'General',
};

const SENTIMENT_STYLES: Record<NewsImpactSentiment, { label: string; className: string }> = {
  BULLISH: {
    label: 'Bullish Impact',
    className: 'text-emerald-700 dark:text-emerald-400',
  },
  BEARISH: {
    label: 'Bearish Impact',
    className: 'text-rose-700 dark:text-rose-400',
  },
  NEUTRAL: {
    label: 'Neutral',
    className: 'text-slate-500 dark:text-slate-400',
  },
};

export function RagCatalystFeed({
  ragContext,
  maxAgeHours,
  onChangeWindow,
  onRefreshFeeds,
  isRefreshing,
}: RagCatalystFeedProps) {
  const [filter, setFilter] = useState<NewsFilter>('ALL');

  const sentiment = ragContext.sentiment_summary;
  const netMeta = SENTIMENT_STYLES[sentiment.label];

  const filteredDocs = ragContext.documents.filter((doc) => {
    if (filter === 'STOCK') return (doc.scope ?? 'STOCK') === 'STOCK';
    if (filter === 'MACRO') return doc.scope === 'MACRO_SECTOR';
    if (filter === 'HIGH') return doc.impact_level === 'HIGH';
    return true;
  });

  return (
    <section
      aria-labelledby="rag-feed-heading"
      className="rounded-lg border border-amber-200/90 bg-white p-4 sm:p-5 dark:border-blue-900/60 dark:bg-[#111B33]"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="rag-feed-heading"
            className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Market-Moving News &amp; RAG Catalysts
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {ragContext.matched_count} chunks within {maxAgeHours}h ·{' '}
            {ragContext.sources_checked.length > 0
              ? ragContext.sources_checked.join(', ')
              : 'Yahoo Finance, Google News, CNBC RSS'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="RAG recency window"
            className="inline-flex rounded-md bg-slate-100 p-0.5 dark:bg-slate-800"
          >
            <button
              type="button"
              onClick={() => onChangeWindow(72)}
              className={`min-h-[32px] rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                maxAgeHours === 72
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Last 72h
            </button>
            <button
              type="button"
              onClick={() => onChangeWindow(168)}
              className={`min-h-[32px] rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                maxAgeHours === 168
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Last 7d
            </button>
          </div>

          <button
            type="button"
            onClick={onRefreshFeeds}
            disabled={isRefreshing}
            aria-label="Refresh multi-source news feeds"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Sync News</span>
          </button>
        </div>
      </div>

      {/* Aggregate Sentiment & Scope Filter Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-y border-slate-100 py-2.5 text-xs dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-500 dark:text-slate-400">
          <span className={`font-semibold ${netMeta.className}`}>{netMeta.label}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
            {sentiment.bullish_count} Bullish
          </span>
          <span aria-hidden="true">/</span>
          <span className="font-mono text-[11px] text-rose-700 dark:text-rose-400">
            {sentiment.bearish_count} Bearish
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
            {sentiment.high_impact_count} High Impact
          </span>
        </div>

        <div
          role="group"
          aria-label="Filter news catalysts by scope"
          className="inline-flex rounded-md bg-slate-100 p-0.5 dark:bg-slate-800"
        >
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'STOCK', label: 'Stock' },
              { id: 'MACRO', label: 'Macro' },
              { id: 'HIGH', label: 'High Impact' },
            ] as Array<{ id: NewsFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[28px] rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filteredDocs.length === 0 ? (
        <div className="rounded-md border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          No news catalysts match this filter inside the last {maxAgeHours} hours for {ragContext.ticker}. Try switching to All, expanding to 7 days, or clicking Sync News.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredDocs.map((doc) => {
            const docSent = SENTIMENT_STYLES[doc.impact_sentiment ?? 'NEUTRAL'];
            const catLabel = doc.category ? CATEGORY_LABELS[doc.category] : 'General';
            return (
              <article key={doc.id} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <a
                    href={safeHref(doc.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-start gap-1.5 text-xs font-medium text-slate-900 hover:text-blue-700 sm:text-sm dark:text-slate-100 dark:hover:text-blue-400"
                  >
                    <span>{doc.title}</span>
                    <ExternalLink
                      className="mt-0.5 h-3 w-3 shrink-0 opacity-50 group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </a>
                  {typeof doc.combined_score === 'number' && (
                    <span className="shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {(doc.combined_score * 100).toFixed(0)}%
                    </span>
                  )}
                </div>

                {/* Unboxed metadata line: impact sentiment, category, scope, source, timestamp */}
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className={`font-semibold ${docSent.className}`}>{docSent.label}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">{catLabel}</span>
                  {doc.impact_level === 'HIGH' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        High Impact
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{doc.scope === 'MACRO_SECTOR' ? 'Macro / Sector' : ragContext.ticker}</span>
                  <span aria-hidden="true">·</span>
                  <span>{doc.source}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={doc.published_at} className="font-mono">
                    {formatUtcTimestamp(doc.published_at)}
                  </time>
                </div>

                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {doc.content}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
