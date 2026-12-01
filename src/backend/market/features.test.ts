import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTechnicalFeatures, featureRowToVector, FEATURE_NAMES } from './features';
import { generateDeterministicOHLCV } from './providers';

test('computeTechnicalFeatures produces finite values across all 15 indicators', () => {
  const bars = generateDeterministicOHLCV('AAPL', 'SWING');
  const features = computeTechnicalFeatures(bars);

  assert.equal(features.length, bars.length);
  const latest = features[features.length - 1];
  const vec = featureRowToVector(latest);
  assert.equal(vec.length, FEATURE_NAMES.length);
  for (const val of vec) {
    assert.equal(Number.isFinite(val), true, `Expected finite feature value, got ${val}`);
  }
  assert.ok(latest.rsi_14 >= 0 && latest.rsi_14 <= 100, 'RSI must stay within [0, 100]');
  assert.ok(latest.atr_14 > 0, 'ATR-14 must be positive');
  assert.ok(latest.realized_vol_20d > 0, 'Realized volatility must be positive');
});

test('computeTechnicalFeatures has zero future-bar lookahead leakage', () => {
  const bars = generateDeterministicOHLCV('NVDA', 'SWING');
  const original = computeTechnicalFeatures(bars);

  // Mutate the final 25 bars drastically and verify bar index 120 is bit-for-bit unchanged
  const mutatedBars = bars.map((b, idx) =>
    idx > 120
      ? {
          ...b,
          open: b.open * 4.5,
          high: b.high * 5.0,
          low: b.low * 0.25,
          close: b.close * 3.8,
          volume: b.volume * 15,
        }
      : b
  );
  const afterMutation = computeTechnicalFeatures(mutatedBars);

  assert.deepEqual(afterMutation[120], original[120]);
  assert.deepEqual(afterMutation[60], original[60]);
});
