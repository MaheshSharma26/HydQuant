import type { OHLCVBar, TechnicalFeatures } from '../../shared/types.ts';

export const FEATURE_NAMES = [
  'log_ret_1d',
  'log_ret_3d',
  'log_ret_5d',
  'log_ret_10d',
  'log_ret_20d',
  'rsi_14',
  'atr_pct',
  'macd',
  'macd_hist',
  'dist_ema_20',
  'dist_ema_50',
  'bb_pos',
  'volume_zscore_20',
  'realized_vol_10d',
  'realized_vol_20d',
] as const;

export type FeatureName = (typeof FEATURE_NAMES)[number];

export const FEATURE_LABELS: Record<FeatureName, string> = {
  log_ret_1d: '1-Bar Log Return',
  log_ret_3d: '3-Bar Log Return',
  log_ret_5d: '5-Bar Log Return',
  log_ret_10d: '10-Bar Log Return',
  log_ret_20d: '20-Bar Log Return',
  rsi_14: 'RSI (14)',
  atr_pct: 'ATR % of Price',
  macd: 'MACD Line (12,26)',
  macd_hist: 'MACD Histogram',
  dist_ema_20: 'Distance from 20-EMA',
  dist_ema_50: 'Distance from 50-EMA',
  bb_pos: 'Bollinger %B (20,2)',
  volume_zscore_20: 'Volume Z-Score (20)',
  realized_vol_10d: 'Realized Vol (10-Bar)',
  realized_vol_20d: 'Realized Vol (20-Bar)',
};

/**
 * Computes strictly causal (zero future lookahead) technical & regime features
 * for every OHLCV bar. Row t depends exclusively on bars[0..t].
 */
export function computeTechnicalFeatures(bars: OHLCVBar[]): TechnicalFeatures[] {
  const n = bars.length;
  if (n === 0) return [];

  const closes = bars.map((b) => b.close);
  const volumes = bars.map((b) => b.volume);

  const ema12 = computeEMA(closes, 12);
  const ema26 = computeEMA(closes, 26);
  const ema20 = computeEMA(closes, 20);
  const ema50 = computeEMA(closes, 50);

  const macdLine = closes.map((_, i) => ema12[i] - ema26[i]);
  const macdSignal = computeEMA(macdLine, 9);
  const macdHist = macdLine.map((m, i) => m - macdSignal[i]);

  const rsi14 = computeWilderRSI(closes, 14);
  const atr14 = computeWilderATR(bars, 14);

  const logRet1 = closes.map((c, i) =>
    i === 0 ? 0 : Math.log(Math.max(1e-9, c) / Math.max(1e-9, closes[i - 1]))
  );

  const features: TechnicalFeatures[] = [];

  for (let i = 0; i < n; i++) {
    const close = closes[i];
    const ret1 = logRet1[i];
    const ret3 = i >= 3 ? Math.log(close / Math.max(1e-9, closes[i - 3])) : ret1;
    const ret5 = i >= 5 ? Math.log(close / Math.max(1e-9, closes[i - 5])) : ret3;
    const ret10 = i >= 10 ? Math.log(close / Math.max(1e-9, closes[i - 10])) : ret5;
    const ret20 = i >= 20 ? Math.log(close / Math.max(1e-9, closes[i - 20])) : ret10;

    // Bollinger Band %B (20-period, 2 std dev) using strictly causal slice [max(0, i-19)..i]
    const bbWindow = closes.slice(Math.max(0, i - 19), i + 1);
    const bbMean = mean(bbWindow);
    const bbStd = stdDev(bbWindow, bbMean);
    const upperBand = bbMean + 2 * bbStd;
    const lowerBand = bbMean - 2 * bbStd;
    const bbPos = upperBand - lowerBand > 1e-9 ? (close - lowerBand) / (upperBand - lowerBand) : 0.5;

    // Volume Z-Score (20-period)
    const volWindow = volumes.slice(Math.max(0, i - 19), i + 1);
    const volMean = mean(volWindow);
    const volStd = stdDev(volWindow, volMean);
    const volZ = volStd > 1e-9 ? (volumes[i] - volMean) / volStd : 0;

    // Rolling realized volatility (annualized sqrt(252) * std of 1-bar log returns)
    const r10Window = logRet1.slice(Math.max(1, i - 9), i + 1);
    const r20Window = logRet1.slice(Math.max(1, i - 19), i + 1);
    const rv10 = r10Window.length >= 2 ? stdDev(r10Window, mean(r10Window)) * Math.sqrt(252) : 0.2;
    const rv20 = r20Window.length >= 2 ? stdDev(r20Window, mean(r20Window)) * Math.sqrt(252) : 0.2;

    const e20 = ema20[i];
    const e50 = ema50[i];
    const distEma20 = e20 > 1e-9 ? (close - e20) / e20 : 0;
    const distEma50 = e50 > 1e-9 ? (close - e50) / e50 : 0;
    const atr = atr14[i];
    const atrPct = close > 1e-9 ? atr / close : 0;

    features.push({
      time: bars[i].time,
      date: bars[i].date,
      close: round4(close),
      log_ret_1d: round6(ret1),
      log_ret_3d: round6(ret3),
      log_ret_5d: round6(ret5),
      log_ret_10d: round6(ret10),
      log_ret_20d: round6(ret20),
      rsi_14: round4(rsi14[i]),
      atr_14: round4(atr),
      atr_pct: round6(atrPct),
      macd: round6(macdLine[i] / Math.max(1e-9, close)), // normalized by price for cross-ticker stability
      macd_signal: round6(macdSignal[i] / Math.max(1e-9, close)),
      macd_hist: round6(macdHist[i] / Math.max(1e-9, close)),
      ema_20: round4(e20),
      ema_50: round4(e50),
      dist_ema_20: round6(distEma20),
      dist_ema_50: round6(distEma50),
      bb_pos: round4(bbPos),
      volume_zscore_20: round4(clamp(volZ, -5, 5)),
      realized_vol_10d: round6(rv10),
      realized_vol_20d: round6(rv20),
    });
  }

  return features;
}

export function featureRowToVector(row: TechnicalFeatures): number[] {
  return FEATURE_NAMES.map((name) => row[name]);
}

function computeEMA(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = new Array(values.length);
  if (values.length === 0) return out;
  out[0] = values[0];
  for (let i = 1; i < values.length; i++) {
    out[i] = values[i] * k + out[i - 1] * (1 - k);
  }
  return out;
}

function computeWilderRSI(closes: number[], period: number): number[] {
  const n = closes.length;
  const rsi: number[] = new Array(n).fill(50);
  if (n <= 1) return rsi;

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i < n; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    if (i <= period) {
      avgGain += gain / period;
      avgLoss += loss / period;
      if (i === period) {
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        rsi[i] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + rs);
      } else {
        const localGain = avgGain * (period / i);
        const localLoss = avgLoss * (period / i);
        rsi[i] =
          localLoss === 0
            ? localGain === 0
              ? 50
              : 100
            : 100 - 100 / (1 + localGain / localLoss);
      }
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      rsi[i] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);
    }
  }

  return rsi;
}

function computeWilderATR(bars: OHLCVBar[], period: number): number[] {
  const n = bars.length;
  const atr: number[] = new Array(n).fill(0);
  if (n === 0) return atr;

  const tr: number[] = new Array(n);
  tr[0] = bars[0].high - bars[0].low;
  for (let i = 1; i < n; i++) {
    const prevClose = bars[i - 1].close;
    tr[i] = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - prevClose),
      Math.abs(bars[i].low - prevClose)
    );
  }

  let running = 0;
  for (let i = 0; i < n; i++) {
    if (i < period) {
      running += tr[i];
      atr[i] = running / (i + 1);
    } else {
      atr[i] = (atr[i - 1] * (period - 1) + tr[i]) / period;
    }
  }

  return atr;
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s / arr.length;
}

function stdDev(arr: number[], avg: number): number {
  if (arr.length <= 1) return 0;
  let sumSq = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - avg;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / arr.length);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function round6(v: number): number {
  return Math.round(v * 1000000) / 1000000;
}
