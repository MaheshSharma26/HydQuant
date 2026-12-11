import test from 'node:test';
import assert from 'node:assert/strict';
import { computePriceForecast, computeQuickForecastFromBars } from './priceForecast';
import type { OHLCVBar } from './types';

test('computePriceForecast projects bullish target above current price when upProbability > 0.56', () => {
  const forecast = computePriceForecast({
    ticker: 'RELIANCE.NS',
    currentPrice: 1300,
    atr14: 30,
    upProbability: 0.68,
    stopLoss: 1270,
    takeProfit: 1345,
    horizon: 'SWING',
    currency: 'INR',
    riskApproved: true,
  });

  assert.equal(forecast.direction, 'UP');
  assert.equal(forecast.plain_verdict, 'BUY_SETUP');
  assert.ok(forecast.estimated_target_price > forecast.current_price);
  assert.ok(forecast.estimated_target_price <= forecast.bull_case_price);
  assert.ok(forecast.expected_move_pct > 0);
  assert.match(forecast.plain_explanation, /₹/);
});

test('computePriceForecast projects bearish drift and AVOID verdict when upProbability < 0.44', () => {
  const forecast = computePriceForecast({
    ticker: 'AAPL',
    currentPrice: 220,
    atr14: 5,
    upProbability: 0.34,
    stopLoss: 215,
    takeProfit: 227.5,
    horizon: 'INTRADAY',
    currency: 'USD',
    riskApproved: true,
  });

  assert.equal(forecast.direction, 'DOWN');
  assert.equal(forecast.plain_verdict, 'AVOID');
  assert.ok(forecast.estimated_target_price < forecast.current_price);
  assert.ok(forecast.estimated_target_price >= forecast.bear_floor_price);
  assert.equal(forecast.horizon_label, 'Today / Next Session');
});

test('computePriceForecast marks WAIT when risk engine blocks a bullish trade', () => {
  const forecast = computePriceForecast({
    ticker: 'NVDA',
    currentPrice: 140,
    atr14: 6,
    upProbability: 0.72,
    stopLoss: 134,
    takeProfit: 149,
    horizon: 'SWING',
    currency: 'USD',
    riskApproved: false,
  });

  assert.equal(forecast.plain_verdict, 'WAIT');
  assert.match(forecast.verdict_label, /Wait/i);
});

test('computeQuickForecastFromBars returns consistent rising target on an uptrending series', () => {
  const bars: OHLCVBar[] = Array.from({ length: 24 }, (_, idx) => {
    const close = 100 + idx * 1.4;
    return {
      time: 1700000000 + idx * 86400,
      date: new Date((1700000000 + idx * 86400) * 1000).toISOString(),
      open: close - 0.8,
      high: close + 1.5,
      low: close - 1.2,
      close,
      volume: 1_000_000,
    };
  });

  const latestClose = bars[bars.length - 1].close;
  const forecast = computeQuickForecastFromBars('TCS.NS', latestClose, bars, 'INR');

  assert.equal(forecast.direction, 'UP');
  assert.ok(forecast.estimated_target_price > latestClose);
  assert.ok(forecast.up_probability_pct > 55);
  assert.ok(forecast.bear_floor_price < latestClose);
});
