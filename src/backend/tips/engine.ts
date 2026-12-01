import type {
  ActionableTipItem,
  MLSignalOutput,
  RAGRetrievalResult,
  RiskEvaluationOutput,
  TradingTipsSummary,
} from '../../shared/types.ts';

export interface TipsEngineInput {
  ticker: string;
  currency: 'USD' | 'INR';
  mlSignal: MLSignalOutput;
  riskEvaluation: RiskEvaluationOutput;
  ragContext: RAGRetrievalResult;
}

/**
 * Deterministic Trading Tips & Pre-Trade Checklist Engine.
 * Synthesizes ML calibrated probability, technical structure, multi-source news
 * impact, and deterministic risk limits into concrete paper-trading action tips
 * without asking the LLM to do financial math.
 */
export function generateTradingTips(input: TipsEngineInput): TradingTipsSummary {
  const { ticker, currency, mlSignal, riskEvaluation, ragContext } = input;
  const sym = currency === 'INR' ? '₹' : '$';
  const f = mlSignal.latest_features;
  const sentiment = ragContext.sentiment_summary;
  const tips: ActionableTipItem[] = [];

  // 1. Entry Timing & ML Conviction
  const probPct = (mlSignal.up_probability * 100).toFixed(1);
  if (!riskEvaluation.risk_approved) {
    tips.push({
      id: 'risk-block',
      category: 'RISK_MANAGEMENT',
      severity: 'ALERT',
      headline: 'Respect Risk Guardrail — Do Not Force Entry',
      detail:
        riskEvaluation.rejection_reasons[0] ||
        'Order violates max risk per trade or open portfolio exposure limit. Trim an existing position or wait before adding exposure.',
    });
  } else if (mlSignal.up_probability >= 0.58 && f.rsi_14 < 70) {
    tips.push({
      id: 'entry-aligned',
      category: 'ENTRY_TIMING',
      severity: 'POSITIVE',
      headline: `Constructive Long Setup (${probPct}% ML Upper-Barrier Prob)`,
      detail: `Size at or below ${riskEvaluation.recommended_shares} shares (~${sym}${riskEvaluation.estimated_fill_price.toFixed(2)} est. fill) with hard stop at ${sym}${riskEvaluation.stop_loss.toFixed(2)} and target ${sym}${riskEvaluation.take_profit.toFixed(2)} (${riskEvaluation.risk_reward_ratio.toFixed(2)}x R:R).`,
    });
  } else if (mlSignal.up_probability >= 0.56 && f.rsi_14 >= 70) {
    tips.push({
      id: 'entry-pullback',
      category: 'ENTRY_TIMING',
      severity: 'CAUTION',
      headline: 'Bullish Model Bias, But Stretched RSI — Scale on Pullback',
      detail: `RSI(14) is elevated at ${f.rsi_14.toFixed(1)} and price sits ${(f.dist_ema_20 * 100).toFixed(2)}% above its 20-EMA (${sym}${f.ema_20.toFixed(2)}). Consider waiting for a retest toward the 20-EMA rather than chasing.`,
    });
  } else if (mlSignal.up_probability <= 0.44) {
    tips.push({
      id: 'entry-bearish',
      category: 'ENTRY_TIMING',
      severity: 'ALERT',
      headline: `Defensive Bias (${probPct}% Up-Probability) — Avoid New Longs`,
      detail: `Calibrated Triple-Barrier odds favor lower-barrier or timeout outcomes over the next ${mlSignal.triple_barrier.horizon_bars} bars. Stay in cash or tighten trailing stops on open longs.`,
    });
  } else {
    tips.push({
      id: 'entry-neutral',
      category: 'ENTRY_TIMING',
      severity: 'CAUTION',
      headline: `Neutral Edge (${probPct}% Up-Probability) — Wait for Confirmation`,
      detail: `Model conviction sits in the neutral zone (44%–56%). Wait for a volume breakout (Vol Z-Score > 1.2) or cleaner 20-EMA reclaim before deploying paper capital.`,
    });
  }

  // 2. Technical Regime & Volatility Tip
  if (mlSignal.volatility_regime === 'elevated') {
    tips.push({
      id: 'tech-vol',
      category: 'TECHNICAL',
      severity: 'CAUTION',
      headline: `Elevated Volatility Regime (ATR ${(mlSignal.atr_pct * 100).toFixed(2)}% of Price)`,
      detail: `Wider daily swings increase whipsaw risk. The Risk Engine automatically reduced share sizing to ${riskEvaluation.recommended_shares} sh to cap stop-loss risk at ${riskEvaluation.trade_risk_pct.toFixed(2)}% of equity.`,
    });
  } else if (f.dist_ema_20 > 0 && f.dist_ema_50 > 0) {
    tips.push({
      id: 'tech-trend',
      category: 'TECHNICAL',
      severity: 'POSITIVE',
      headline: 'Price Trading Above Both 20-EMA and 50-EMA',
      detail: `Trend alignment is intact (+${(f.dist_ema_20 * 100).toFixed(2)}% vs 20-EMA, +${(f.dist_ema_50 * 100).toFixed(2)}% vs 50-EMA). Use the 20-EMA (${sym}${f.ema_20.toFixed(2)}) as a dynamic reference support.`,
    });
  } else if (f.dist_ema_20 < 0 && f.dist_ema_50 < 0) {
    tips.push({
      id: 'tech-downtrend',
      category: 'TECHNICAL',
      severity: 'CAUTION',
      headline: 'Below 20-EMA and 50-EMA Trend Resistance',
      detail: `Price is ${(f.dist_ema_20 * 100).toFixed(2)}% below 20-EMA and ${(f.dist_ema_50 * 100).toFixed(2)}% below 50-EMA. Counter-trend rebounds carry higher stop-out probability.`,
    });
  } else {
    tips.push({
      id: 'tech-mixed',
      category: 'TECHNICAL',
      severity: 'CAUTION',
      headline: `Mixed Moving-Average Structure (RSI ${f.rsi_14.toFixed(1)})`,
      detail: `Price is straddling intermediate averages (20-EMA ${sym}${f.ema_20.toFixed(2)} / 50-EMA ${sym}${f.ema_50.toFixed(2)}) with volume z-score at ${f.volume_zscore_20.toFixed(2)}.`,
    });
  }

  // 3. Multi-Source Market-Moving News Tip
  if (sentiment.high_impact_count > 0 && sentiment.label === 'BEARISH') {
    tips.push({
      id: 'news-bearish',
      category: 'NEWS_CATALYST',
      severity: 'ALERT',
      headline: `${sentiment.high_impact_count} High-Impact Headlines Skew Bearish (${sentiment.bearish_count} Bearish / ${sentiment.bullish_count} Bullish)`,
      detail: `Negative regulatory, macro, or earnings headlines detected within 72h. Avoid oversized entries until headline volatility settles and verify catalysts in the RAG feed.`,
    });
  } else if (sentiment.label === 'BULLISH' && ragContext.documents.length > 0) {
    tips.push({
      id: 'news-bullish',
      category: 'NEWS_CATALYST',
      severity: 'POSITIVE',
      headline: `Constructive 72h News Flow (${sentiment.bullish_count} Bullish vs ${sentiment.bearish_count} Bearish)`,
      detail: `Recent multi-source coverage across ${ragContext.sources_checked.length || 1} news sources leans supportive. Watch for follow-through volume above recent averages.`,
    });
  } else {
    tips.push({
      id: 'news-neutral',
      category: 'NEWS_CATALYST',
      severity: 'CAUTION',
      headline: `Balanced 72h News Tape (${ragContext.documents.length} Active Catalysts Scanned)`,
      detail: `Stock-specific and macro/sector RSS headlines show mixed or neutral sentiment (${sentiment.high_impact_count} high-impact items). Let quantitative price/volume signals lead.`,
    });
  }

  // Overall Verdict
  let verdict: TradingTipsSummary['verdict'] = 'HOLD_MONITOR';
  let verdictLabel = 'Monitor / Wait for Cleaner Edge';
  let summary = `${ticker} shows mixed quantitative and catalyst alignment; keep capital patient and respect ATR risk boundaries.`;

  if (!riskEvaluation.risk_approved || mlSignal.up_probability <= 0.44) {
    verdict = 'AVOID_OR_BLOCKED';
    verdictLabel = !riskEvaluation.risk_approved
      ? 'Pass — Blocked by Risk Engine'
      : 'Defensive — Bearish Model Bias';
    summary = !riskEvaluation.risk_approved
      ? `Capital guardrails currently block new ${ticker} long exposure.`
      : `ML upper-barrier probability (${probPct}%) is bearish; preserve paper capital or manage existing stops.`;
  } else if (mlSignal.up_probability >= 0.58 && sentiment.label !== 'BEARISH' && f.rsi_14 < 70) {
    verdict = 'ACTIONABLE_LONG';
    verdictLabel = 'Actionable Paper Long Setup';
    summary = `ML signal (${probPct}%), risk sizing (${riskEvaluation.recommended_shares} sh, ${riskEvaluation.risk_reward_ratio.toFixed(2)}x R:R), and 72h news flow align constructively.`;
  } else if (mlSignal.up_probability >= 0.56) {
    verdict = 'WAIT_PULLBACK';
    verdictLabel = 'Bullish Bias — Wait for Pullback / Catalyst Clarity';
    summary = `Quantitative model leans bullish (${probPct}%), but stretched RSI or mixed headlines favor patient limit staging.`;
  }

  return {
    ticker,
    verdict,
    verdict_label: verdictLabel,
    summary,
    tips,
    disclaimer:
      'Paper-trading decision-support checklist generated deterministically from ML probabilities, ATR risk rules, and 72h RSS news — not personalized financial advice.',
  };
}
