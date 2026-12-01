import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTradingTips } from './engine';
import { classifyNewsImpact } from '../rag/store';
import { generateMLSignal } from '../ml/engine';
import { generateDeterministicOHLCV } from '../market/providers';
import { evaluateTradeRisk } from '../risk/engine';
import type { AccountState, RAGRetrievalResult } from '../../shared/types';

test('classifyNewsImpact detects bullish earnings vs bearish regulatory high-impact headlines', () => {
  const bull = classifyNewsImpact(
    'Apple beats quarterly earnings and raises revenue guidance',
    'Strong iPhone and services profit jump drives analyst upgrade.',
    'STOCK'
  );
  assert.equal(bull.category, 'EARNINGS');
  assert.equal(bull.impact_sentiment, 'BULLISH');
  assert.equal(bull.impact_level, 'HIGH');

  const bear = classifyNewsImpact(
    'Regulator files antitrust lawsuit and tariff probe against tech supplier',
    'Investigation warns of major fine and shipment delay.',
    'STOCK'
  );
  assert.equal(bear.category, 'REGULATORY');
  assert.equal(bear.impact_sentiment, 'BEARISH');
  assert.equal(bear.impact_level, 'HIGH');
});

test('generateTradingTips produces risk-blocked verdict when deterministic risk rejects order', () => {
  const bars = generateDeterministicOHLCV('AAPL', 'SWING');
  const { signal } = generateMLSignal('AAPL', bars, false);
  const account: AccountState = {
    id: 1,
    user_id: 1,
    cash_balance: 10000,
    initial_capital: 10000,
    max_risk_per_trade_pct: 1.5,
    max_open_exposure_pct: 60,
    max_daily_loss_pct: 3,
    slippage_bps: 5,
    brokerage_fee: 1,
    market: 'US',
    horizon: 'SWING',
    data_provider: 'NASDAQ',
    currency: 'USD',
    updated_at: new Date().toISOString(),
  };

  const blockedRisk = evaluateTradeRisk({
    account,
    positions: [],
    positionMarkPrices: {},
    todayRealizedPnl: -400, // exceeds 3% daily loss cap
    ticker: 'AAPL',
    currentPrice: bars[bars.length - 1].close,
    mlSignal: signal,
    side: 'BUY',
  });

  const rag: RAGRetrievalResult = {
    ticker: 'AAPL',
    max_age_hours: 72,
    total_indexed_for_ticker: 1,
    matched_count: 1,
    documents: [],
    sentiment_summary: {
      bullish_count: 0,
      bearish_count: 1,
      neutral_count: 0,
      high_impact_count: 1,
      net_score: -0.6,
      label: 'BEARISH',
    },
    sources_checked: ['Yahoo Finance RSS'],
    last_ingested_at: new Date().toISOString(),
  };

  const result = generateTradingTips({
    ticker: 'AAPL',
    currency: 'USD',
    mlSignal: signal,
    riskEvaluation: blockedRisk,
    ragContext: rag,
  });

  assert.equal(result.verdict, 'AVOID_OR_BLOCKED');
  assert.ok(result.tips.some((t) => t.category === 'RISK_MANAGEMENT'));
  assert.ok(result.tips.some((t) => t.category === 'NEWS_CATALYST'));
});
