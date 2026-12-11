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
  BULLISH: { label: 'Bullish Impact', className: 'text-emerald-400' },
  BEARISH: { label: 'Bearish Impact', className: 'text-rose-400' },
  NEUTRAL: { label: 'Neutral', className: 'text-neutral-400' },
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
      className="rounded-[2px] border border-white/10 bg-[#121212] p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="rag-feed-heading"
            className="font-display text-sm font-semibold text-white"
          >
            Market-Moving News &amp; Impact
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            {ragContext.matched_count} stories within {maxAgeHours}h ·{' '}
            {ragContext.sources_checked.length > 0
              ? ragContext.sources_checked.join(', ')
              : 'Yahoo Finance, Google News, CNBC'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="News recency window"
            className="inline-flex border border-white/15 bg-[#0A0A0A] p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeWindow(72)}
              className={`min-h-[30px] rounded-[2px] px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                maxAgeHours === 72
                  ? 'bg-white text-[#0A0A0A]'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Last 72h
            </button>
            <button
              type="button"
              onClick={() => onChangeWindow(168)}
              className={`min-h-[30px] rounded-[2px] px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                maxAgeHours === 168
                  ? 'bg-white text-[#0A0A0A]'
                  : 'text-neutral-400 hover:text-white'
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
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[2px] border border-white/15 bg-[#171717] px-2.5 py-1 text-xs font-semibold text-neutral-200 hover:border-white/40 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Aggregate Sentiment & Scope Filter Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-y border-white/10 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-neutral-500">
          <span className={`font-semibold ${netMeta.className}`}>{netMeta.label}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-emerald-400">
            {sentiment.bullish_count} Bullish
          </span>
          <span aria-hidden="true">/</span>
          <span className="font-mono text-[11px] text-rose-400">
            {sentiment.bearish_count} Bearish
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-neutral-300">
            {sentiment.high_impact_count} High Impact
          </span>
        </div>

        <div
          role="group"
          aria-label="Filter news catalysts by scope"
          className="inline-flex border border-white/15 bg-[#0A0A0A] p-0.5"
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
              className={`min-h-[26px] rounded-[2px] px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-[#0A0A0A]'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filteredDocs.length === 0 ? (
        <div className="rounded-[2px] border border-dashed border-white/15 py-8 text-center text-xs text-neutral-500">
          No news stories match this filter inside the last {maxAgeHours} hours for {ragContext.ticker}. Try switching to All, expanding to 7 days, or clicking Sync.
        </div>
      ) : (
        <div className="divide-y divide-white/10">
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
                    className="group inline-flex items-start gap-1.5 text-xs font-medium text-neutral-100 hover:text-[#E5C27D] sm:text-sm"
                  >
                    <span>{doc.title}</span>
                    <ExternalLink
                      className="mt-0.5 h-3 w-3 shrink-0 opacity-50 group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </a>
                  {typeof doc.combined_score === 'number' && (
                    <span className="shrink-0 font-mono text-[11px] text-neutral-500">
                      {(doc.combined_score * 100).toFixed(0)}%
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-500">
                  <span className={`font-semibold ${docSent.className}`}>{docSent.label}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-neutral-300">{catLabel}</span>
                  {doc.impact_level === 'HIGH' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#E5C27D]">High Impact</span>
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

                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-neutral-400">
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
