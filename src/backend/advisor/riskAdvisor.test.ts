import test from 'node:test';
import assert from 'node:assert/strict';
import { generateInvestmentRiskGuidance } from './riskAdvisor.ts';
import type {
  MLSignalOutput,
  RAGRetrievalResult,
  RiskEvaluationOutput,
} from '../../shared/types.ts';

function makeBaseInputs() {
  const mlSignal: MLSignalOutput = {
    ticker: 'BAJFINANCE.NS',
    up_probability: 0.67,
    raw_probability: 0.68,
    volatility_regime: 'low',
    atr_14: 110,
    atr_pct: 0.015,
    signal_bias: 'BULLISH',
    top_shap_drivers: [],
    validation_metrics: {
      brierScore: 0.21,
      rocAuc: 0.63,
      precisionAt60: 0.68,
      highConfidenceCount: 15,
      totalTestSamples: 60,
      positiveLabelRate: 0.52,
      purgeGapBars: 5,
      horizonBars: 5,
      folds: [],
    },
    triple_barrier: {
      horizon_bars: 5,
      upper_atr_mult: 1.5,
      lower_atr_mult: 1.0,
      upper_price: 7345,
      lower_price: 7070,
    },
    latest_features: {
      time: 1700000000,
      date: '2026-11-29T00:00:00.000Z',
      close: 7180,
      log_ret_1d: 0.01,
      log_ret_3d: 0.02,
      log_ret_5d: 0.03,
      log_ret_10d: 0.04,
      log_ret_20d: 0.06,
      rsi_14: 58,
      atr_14: 110,
      atr_pct: 0.015,
      macd: 20,
      macd_signal: 15,
      macd_hist: 5,
      ema_20: 7050,
      ema_50: 6920,
      dist_ema_20: 0.018,
      dist_ema_50: 0.037,
      bb_pos: 0.65,
      volume_zscore_20: 1.1,
      realized_vol_10d: 0.18,
      realized_vol_20d: 0.2,
    },
    trained_at: '2026-11-29T00:00:00.000Z',
    model_artifact_path: 'data/models/BAJFINANCE.NS.json',
  };

  const riskEvaluation: RiskEvaluationOutput = {
    ticker: 'BAJFINANCE.NS',
    side: 'BUY',
    current_price: 7180,
    estimated_fill_price: 7183.59,
    stop_loss: 7070,
    take_profit: 7345,
    risk_per_share: 113.59,
    reward_per_share: 161.41,
    risk_reward_ratio: 1.42,
    recommended_shares: 8,
    requested_shares: 8,
    max_shares_by_risk: 13,
    max_shares_by_exposure: 8,
    max_shares_by_cash: 13,
    position_value: 57468.72,
    trade_risk_dollars: 908.72,
    trade_risk_pct: 0.91,
    estimated_slippage_cost: 28.72,
    estimated_fees: 20,
    total_cost_with_fees: 57488.72,
    current_exposure_pct: 0,
    post_trade_exposure_pct: 57.5,
    daily_loss_pct: 0,
    risk_approved: true,
    rejection_reasons: [],
    warnings: [],
    currency: 'INR',
  };

  const ragContext: RAGRetrievalResult = {
    ticker: 'BAJFINANCE.NS',
    max_age_hours: 72,
    total_indexed_for_ticker: 4,
    matched_count: 4,
    documents: [
      {
        id: '1',
        ticker: 'BAJFINANCE.NS',
        title: 'Bajaj Finance beats quarterly profit estimates with strong AUM growth',
        content: 'Strong earnings beat and broker upgrade.',
        published_at: '2026-11-29T08:00:00.000Z',
        source: 'Yahoo Finance RSS',
        url: 'https://finance.yahoo.com',
        impact_sentiment: 'BULLISH',
        impact_level: 'HIGH',
      },
    ],
    sentiment_summary: {
      bullish_count: 3,
      bearish_count: 0,
      neutral_count: 1,
      high_impact_count: 2,
      net_score: 0.75,
      label: 'BULLISH',
    },
    sources_checked: ['Yahoo Finance RSS', 'Google News RSS', 'CNBC Markets RSS'],
    last_ingested_at: '2026-11-29T10:00:00.000Z',
  };

  return { mlSignal, riskEvaluation, ragContext };
}

test('High conviction ML + low vol + bullish news recommends High-Risk Growth allocation split', () => {
  const base = makeBaseInputs();
  const guidance = generateInvestmentRiskGuidance({
    ticker: 'BAJFINANCE.NS',
    currency: 'INR',
    ...base,
  });

  assert.equal(guidance.recommended_tier, 'HIGH_RISK_AGGRESSIVE');
  assert.ok(guidance.high_risk_allocation_pct >= 55 && guidance.high_risk_allocation_pct <= 75);
  assert.equal(guidance.high_risk_allocation_pct + guidance.low_risk_allocation_pct, 100);
  assert.equal(guidance.factors.length, 3);
});

test('Bearish ML + bearish high-impact news + elevated volatility recommends Hold Cash / 100% Low-Risk', () => {
  const base = makeBaseInputs();
  base.mlSignal.up_probability = 0.36;
  base.mlSignal.signal_bias = 'BEARISH';
  base.mlSignal.volatility_regime = 'elevated';
  base.mlSignal.atr_pct = 0.042;
  base.mlSignal.latest_features.dist_ema_20 = -0.04;
  base.mlSignal.latest_features.dist_ema_50 = -0.06;
  base.ragContext.sentiment_summary = {
    bullish_count: 0,
    bearish_count: 4,
    neutral_count: 0,
    high_impact_count: 3,
    net_score: -0.9,
    label: 'BEARISH',
  };

  const guidance = generateInvestmentRiskGuidance({
    ticker: 'BAJFINANCE.NS',
    currency: 'INR',
    ...base,
  });

  assert.equal(guidance.recommended_tier, 'HOLD_CASH');
  assert.equal(guidance.high_risk_allocation_pct, 0);
  assert.equal(guidance.low_risk_allocation_pct, 100);
  assert.ok(guidance.stock_risk_score >= 70);
});

test('Blocked Risk Engine overrides bullish ML and keeps 100% in Low-Risk Cash', () => {
  const base = makeBaseInputs();
  base.riskEvaluation.risk_approved = false;
  base.riskEvaluation.rejection_reasons = ['Max open portfolio exposure cap (60%) reached.'];

  const guidance = generateInvestmentRiskGuidance({
    ticker: 'BAJFINANCE.NS',
    currency: 'INR',
    ...base,
  });

  assert.equal(guidance.recommended_tier, 'HOLD_CASH');
  assert.equal(guidance.high_risk_allocation_pct, 0);
  assert.equal(guidance.low_risk_allocation_pct, 100);
});
