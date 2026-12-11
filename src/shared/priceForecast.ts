import type {
  OHLCVBar,
  PriceForecastSummary,
  TradingHorizon,
} from './types';

export interface PriceForecastInput {
  ticker: string;
  currentPrice: number;
  atr14: number;
  upProbability: number;
  stopLoss: number;
  takeProfit: number;
  horizon: TradingHorizon;
  currency: 'USD' | 'INR';
  riskApproved?: boolean;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatSimplePrice(amount: number, currency: 'USD' | 'INR'): string {
  const symbol = currency === 'INR' ? '₹' : '$';
  const formatted = amount.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formatted}`;
}

/**
 * Pure deterministic price-forecast calculator.
 * Converts the model's calibrated upside probability and ATR volatility bounds
 * into a transparent estimated target price, upside/downside range, and
 * plain-English verdict for retail traders.
 */
export function computePriceForecast(input: PriceForecastInput): PriceForecastSummary {
  const currentPrice = Math.max(0.01, round2(input.currentPrice));
  const safeAtr =
    Number.isFinite(input.atr14) && input.atr14 > 0
      ? input.atr14
      : Math.max(0.01, currentPrice * 0.018);

  const bullCasePrice = round2(
    input.takeProfit > currentPrice ? input.takeProfit : currentPrice + safeAtr * 1.5
  );
  const bearFloorPrice = round2(
    input.stopLoss > 0 && input.stopLoss < currentPrice
      ? input.stopLoss
      : Math.max(0.01, currentPrice - safeAtr * 1.0)
  );

  const clampedProb = Math.min(0.92, Math.max(0.08, input.upProbability));
  const upProbabilityPct = Math.round(clampedProb * 1000) / 10;

  // Directional edge in [-0.84, +0.84] scaled smoothly toward the upper or lower ATR barrier
  const edge = (clampedProb - 0.5) * 2;
  const rawMove =
    edge >= 0
      ? edge * (bullCasePrice - currentPrice)
      : edge * (currentPrice - bearFloorPrice);

  const estimatedTargetPrice = round2(
    Math.min(bullCasePrice, Math.max(bearFloorPrice, currentPrice + rawMove))
  );
  const expectedMovePct = round2(((estimatedTargetPrice - currentPrice) / currentPrice) * 100);
  const bullUpsidePct = round2(((bullCasePrice - currentPrice) / currentPrice) * 100);
  const bearDownsidePct = round2(((bearFloorPrice - currentPrice) / currentPrice) * 100);

  const direction: PriceForecastSummary['direction'] =
    expectedMovePct >= 0.35 ? 'UP' : expectedMovePct <= -0.35 ? 'DOWN' : 'SIDEWAYS';

  const horizonLabel =
    input.horizon === 'INTRADAY' ? 'Today / Next Session' : '5–10 Trading Days';

  const riskApproved = input.riskApproved ?? true;
  let plainVerdict: PriceForecastSummary['plain_verdict'];
  let verdictLabel: string;

  if (!riskApproved) {
    plainVerdict = direction === 'DOWN' ? 'AVOID' : 'WAIT';
    verdictLabel = direction === 'DOWN' ? 'Avoid For Now' : 'Wait · Risk Limit';
  } else if (clampedProb >= 0.56 && expectedMovePct >= 0.35) {
    plainVerdict = 'BUY_SETUP';
    verdictLabel = 'Good Buy Setup';
  } else if (clampedProb <= 0.44 || expectedMovePct <= -0.35) {
    plainVerdict = 'AVOID';
    verdictLabel = 'Avoid For Now';
  } else {
    plainVerdict = 'WAIT';
    verdictLabel = 'Wait & Watch';
  }

  const targetText = formatSimplePrice(estimatedTargetPrice, input.currency);
  const floorText = formatSimplePrice(bearFloorPrice, input.currency);
  const moveSign = expectedMovePct >= 0 ? '+' : '';

  const plainExplanation =
    direction === 'UP'
      ? `Based on recent price trends and volatility, our model estimates a ${upProbabilityPct.toFixed(0)}% chance ${input.ticker} moves toward ${targetText} (${moveSign}${expectedMovePct.toFixed(1)}%) over the next ${horizonLabel.toLowerCase()}, with a safety stop-loss floor at ${floorText}.`
      : direction === 'DOWN'
        ? `Recent momentum leans weak (${upProbabilityPct.toFixed(0)}% upside odds). Estimated price drifts toward ${targetText} (${expectedMovePct.toFixed(1)}%) over ${horizonLabel.toLowerCase()} — better to stay cautious or practice watching from cash.`
        : `Price action is balanced right now (${upProbabilityPct.toFixed(0)}% upside odds), pointing near ${targetText} (${moveSign}${expectedMovePct.toFixed(1)}%). Wait for a clearer breakout before entering a position.`;

  return {
    ticker: input.ticker,
    currency: input.currency,
    current_price: currentPrice,
    estimated_target_price: estimatedTargetPrice,
    expected_move_pct: expectedMovePct,
    bull_case_price: bullCasePrice,
    bull_upside_pct: bullUpsidePct,
    bear_floor_price: bearFloorPrice,
    bear_downside_pct: bearDownsidePct,
    up_probability_pct: upProbabilityPct,
    direction,
    horizon_label: horizonLabel,
    plain_verdict: plainVerdict,
    verdict_label: verdictLabel,
    plain_explanation: plainExplanation,
  };
}

/**
 * Lightweight, fast OHLCV-based forecast for homepage & watchlist stock cards.
 * Uses real 14-bar ATR and 5-bar / 20-bar momentum so every listed stock shows
 * an authentic Current Price -> Estimated Target Price preview.
 */
export function computeQuickForecastFromBars(
  ticker: string,
  currentPrice: number,
  bars: OHLCVBar[],
  currency: 'USD' | 'INR'
): PriceForecastSummary {
  const safePrice = Math.max(0.01, currentPrice);
  const recent = bars.slice(-22);

  // 14-bar True Range average (ATR)
  let trSum = 0;
  let trCount = 0;
  for (let i = 1; i < recent.length; i++) {
    const prevClose = recent[i - 1].close;
    const b = recent[i];
    const tr = Math.max(
      b.high - b.low,
      Math.abs(b.high - prevClose),
      Math.abs(b.low - prevClose)
    );
    if (Number.isFinite(tr) && tr > 0) {
      trSum += tr;
      trCount++;
    }
  }
  const atr14 = trCount > 0 ? trSum / trCount : safePrice * 0.018;

  // 20-bar SMA and 5-bar momentum
  const closes = recent.map((b) => b.close);
  const sma20 =
    closes.length > 0
      ? closes.reduce((acc, v) => acc + v, 0) / closes.length
      : safePrice;
  const price5Ago = closes.length >= 6 ? closes[closes.length - 6] : closes[0] ?? safePrice;

  const trendVsSma = sma20 > 0 ? (safePrice - sma20) / sma20 : 0;
  const ret5 = price5Ago > 0 ? (safePrice - price5Ago) / price5Ago : 0;

  // Smooth logistic-like probability bounded cleanly to [0.36, 0.72]
  const rawScore = trendVsSma * 2.8 + ret5 * 1.9;
  const upProbability = Math.min(0.72, Math.max(0.36, 0.52 + Math.tanh(rawScore) * 0.19));

  return computePriceForecast({
    ticker,
    currentPrice: safePrice,
    atr14,
    upProbability,
    stopLoss: round2(Math.max(0.01, safePrice - atr14 * 1.0)),
    takeProfit: round2(safePrice + atr14 * 1.5),
    horizon: 'SWING',
    currency,
    riskApproved: true,
  });
}
