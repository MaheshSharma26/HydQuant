import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseRssXml,
  retrieveRecentCatalysts,
  sanitizeExternalUrl,
  upsertDocuments,
} from './store';

test('Recency-aware RAG filters out documents older than 72 hours and prioritizes recent matches', () => {
  const now = Date.parse('2026-11-29T12:00:00.000Z');
  const store = upsertDocuments(
    [
      {
        id: 'doc-recent',
        ticker: 'AAPL',
        title: 'Apple beats Q4 earnings guidance with record services margin',
        content: 'Apple reported strong earnings and services margin expansion.',
        published_at: '2026-11-29T09:00:00.000Z', // 3h ago
        source: 'Reuters',
        url: 'https://finance.yahoo.com/news/aapl-q4',
      },
      {
        id: 'doc-older-valid',
        ticker: 'AAPL',
        title: 'Apple supply chain commentary ahead of holiday quarter',
        content: 'Suppliers note steady assembly volumes for flagship devices.',
        published_at: '2026-11-27T12:00:00.000Z', // 48h ago
        source: 'Bloomberg',
        url: 'https://finance.yahoo.com/news/aapl-supply',
      },
      {
        id: 'doc-stale',
        ticker: 'AAPL',
        title: 'Apple earnings preview from last week',
        content: 'Stale earnings preview outside the 72-hour window.',
        published_at: '2026-11-24T12:00:00.000Z', // 120h ago
        source: 'Archive',
        url: 'https://finance.yahoo.com/news/aapl-stale',
      },
    ],
    { documents: [], lastIngestedByTicker: {} },
    false
  );

  const res72 = retrieveRecentCatalysts('AAPL', 'earnings guidance margin', {
    maxAgeHours: 72,
    topK: 5,
    nowMs: now,
    storeOverride: store,
  });

  assert.equal(res72.total_indexed_for_ticker, 3);
  assert.equal(res72.matched_count, 2);
  assert.equal(res72.documents[0].id, 'doc-recent');
  assert.equal(res72.documents[0].age_hours, 3);

  const res168 = retrieveRecentCatalysts('AAPL', 'earnings guidance', {
    maxAgeHours: 168,
    topK: 5,
    nowMs: now,
    storeOverride: store,
  });
  assert.equal(res168.matched_count, 3);
});

test('parseRssXml extracts metadata and sanitizeExternalUrl blocks javascript: URLs', () => {
  const xml = `
    <rss version="2.0"><channel>
      <item>
        <title>NVIDIA Data Center Demand Accelerates</title>
        <link>https://finance.yahoo.com/news/nvda-dc</link>
        <pubDate>Sun, 29 Nov 2026 10:00:00 GMT</pubDate>
        <description><![CDATA[<p>Strong enterprise GPU orders.</p>]]></description>
        <source>Yahoo Finance</source>
      </item>
    </channel></rss>
  `;
  const parsed = parseRssXml(xml, 'NVDA', 'Yahoo Finance RSS');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].ticker, 'NVDA');
  assert.equal(parsed[0].source, 'Yahoo Finance');
  assert.equal(parsed[0].content, 'Strong enterprise GPU orders.');

  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), 'https://finance.yahoo.com');
  assert.equal(sanitizeExternalUrl('https://finance.yahoo.com/quote/AAPL'), 'https://finance.yahoo.com/quote/AAPL');
});
