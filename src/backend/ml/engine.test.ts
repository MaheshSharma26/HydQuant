import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBrierScore,
  computeRocAuc,
  createWalkForwardSplits,
  generateMLSignal,
  generateTripleBarrierDataset,
  TRIPLE_BARRIER_HORIZON,
} from './engine';
import { computeTechnicalFeatures } from '../market/features';
import { generateDeterministicOHLCV } from '../market/providers';
import type { OHLCVBar } from '../../shared/types';

test('Triple-Barrier labeling classifies upper barrier hit as 1 and lower barrier hit as 0', () => {
  const baseBars: OHLCVBar[] = [];
  for (let i = 0; i < 65; i++) {
    baseBars.push({
      time: 1700000000 + i * 86400,
      date: new Date((1700000000 + i * 86400) * 1000).toISOString(),
      open: 100,
      high: 100.5,
      low: 99.5,
      close: 100,
      volume: 1000000,
    });
  }
  // Bar 51 surges +5% -> bar 50 should label 1 (UPPER_HIT)
  baseBars[51].high = 105;
  baseBars[51].close = 104;
  // Bar 53 crashes -5% -> bar 52 should label 0 (LOWER_HIT)
  baseBars[53].low = 94;
  baseBars[53].close = 95;

  const feats = computeTechnicalFeatures(baseBars);
  const dataset = generateTripleBarrierDataset(baseBars, feats, 5);

  const sample50 = dataset.find((d) => d.barIndex === 50);
  const sample52 = dataset.find((d) => d.barIndex === 52);
  assert.ok(sample50, 'Expected sample at bar 50');
  assert.equal(sample50.label, 1);
  assert.equal(sample50.outcome, 'UPPER_HIT');
  assert.ok(sample52, 'Expected sample at bar 52');
  assert.equal(sample52.label, 0);
  assert.equal(sample52.outcome, 'LOWER_HIT');
});

test('Walk-Forward TimeSeriesSplit enforces strict expanding chronological order with purge gap', () => {
  const splits = createWalkForwardSplits(260, 4, TRIPLE_BARRIER_HORIZON);
  assert.equal(splits.length, 4);
  for (let i = 0; i < splits.length; i++) {
    const s = splits[i];
    assert.ok(s.trainEnd + TRIPLE_BARRIER_HORIZON <= s.testStart, 'Purge gap violated');
    assert.ok(s.testStart < s.testEnd, 'Empty test window');
    if (i > 0) {
      assert.ok(s.trainEnd > splits[i - 1].trainEnd, 'Training window must expand');
      assert.ok(s.testStart >= splits[i - 1].testStart, 'Test windows must advance chronologically');
    }
  }
});

test('generateMLSignal returns calibrated probability, SHAP drivers, and valid walk-forward metrics', () => {
  const bars = generateDeterministicOHLCV('AAPL', 'SWING');
  const { signal } = generateMLSignal('AAPL', bars, true);

  assert.equal(signal.ticker, 'AAPL');
  assert.ok(signal.up_probability >= 0.05 && signal.up_probability <= 0.95);
  assert.ok(['BULLISH', 'NEUTRAL', 'BEARISH'].includes(signal.signal_bias));
  assert.ok(['low', 'normal', 'elevated'].includes(signal.volatility_regime));
  assert.ok(signal.top_shap_drivers.length >= 4);
  assert.ok(signal.validation_metrics.folds.length >= 3);
  assert.ok(signal.validation_metrics.brierScore >= 0 && signal.validation_metrics.brierScore <= 1);
  assert.ok(signal.validation_metrics.rocAuc >= 0 && signal.validation_metrics.rocAuc <= 1);
  assert.ok(signal.triple_barrier.upper_price > signal.latest_features.close);
  assert.ok(signal.triple_barrier.lower_price < signal.latest_features.close);
});

test('Brier score and ROC-AUC match exact analytical values', () => {
  assert.equal(computeBrierScore([0.9, 0.1], [1, 0]), 0.01);
  assert.equal(computeRocAuc([0.9, 0.8, 0.2, 0.1], [1, 1, 0, 0]), 1);
  assert.equal(computeRocAuc([0.1, 0.2, 0.8, 0.9], [1, 1, 0, 0]), 0);
});
