import type {
  InvestmentRiskGuidance,
  MLSignalOutput,
  RAGRetrievalResult,
  RiskEvaluationOutput,
  RiskProfileTier,
  RiskSignalFactor,
} from '../../shared/types.ts';

export interface RiskAdvisorInput {
  ticker: string;
  currency: 'USD' | 'INR';
  mlSignal: MLSignalOutput;
  riskEvaluation: RiskEvaluationOutput;
  ragContext: RAGRetrievalResult;
}

/**
 * Deterministic Predictive Investment Decision & High-Risk vs. Low-Risk Allocation Engine.
 * Combines calibrated Walk-Forward ML probability, realized volatility & ATR regime,
 * and 72-hour multi-source news impact/sentiment into a clear high-risk vs. low-risk
 * capital split without using an LLM for numeric math.
 */
export function generateInvestmentRiskGuidance(
  input: RiskAdvisorInput
): InvestmentRiskGuidance {
  const { ticker, currency, mlSignal, riskEvaluation, ragContext } = input;
  const f = mlSignal.latest_features;
  const sentiment = ragContext.sentiment_summary;

  // 1. ML Signal Factor (-100 to +100)
  // 0.50 -> 0, 0.70 -> +80, 0.30 -> -80
  const mlRawScore = clamp(Math.round((mlSignal.up_probability - 0.5) * 400), -100, 100);
  const mlStatus: RiskSignalFactor['status'] =
    mlSignal.up_probability >= 0.58
      ? 'FAVORABLE'
      : mlSignal.up_probability <= 0.44
        ? 'RISK_ALERT'
        : 'NEUTRAL';
  const mlFactor: RiskSignalFactor = {
    id: 'ML_SIGNAL',
    label: 'ML Probability Forecast',
    score: mlRawScore,
    status: mlStatus,
    summary: `Walk-forward model assigns ${(mlSignal.up_probability * 100).toFixed(1)}% probability of hitting +1.5 ATR take-profit before -1.0 ATR stop (${mlSignal.signal_bias} bias).`,
  };

  // 2. Volatility & Trend Risk Factor
  // Computes inherent stock risk from ATR%, realized volatility, and moving-average trend
  const annualizedVolPct = Math.round(f.realized_vol_20d * 1000) / 10;
  const atrPctDisplay = Math.round(mlSignal.atr_pct * 10000) / 100;
  const inUptrend = f.dist_ema_20 > 0 && f.dist_ema_50 > 0;
  const inDowntrend = f.dist_ema_20 < 0 && f.dist_ema_50 < 0;

  let volTrendScore = 0;
  if (inUptrend) volTrendScore += 35;
  else if (inDowntrend) volTrendScore -= 40;

  if (mlSignal.volatility_regime === 'low') volTrendScore += 25;
  else if (mlSignal.volatility_regime === 'elevated') volTrendScore -= 35;

  if (f.rsi_14 >= 72) volTrendScore -= 20;
  else if (f.rsi_14 <= 32) volTrendScore += 10;

  volTrendScore = clamp(volTrendScore, -100, 100);
  const volStatus: RiskSignalFactor['status'] =
    mlSignal.volatility_regime === 'elevated' || inDowntrend
      ? 'RISK_ALERT'
      : inUptrend
        ? 'FAVORABLE'
        : 'CAUTION';

  const volFactor: RiskSignalFactor = {
    id: 'VOLATILITY_TREND',
    label: 'Volatility & Trend Risk',
    score: volTrendScore,
    status: volStatus,
    summary: `${capitalize(mlSignal.volatility_regime)} volatility (ATR ${atrPctDisplay}% of price, ~${annualizedVolPct}% 20d vol); price sits ${inUptrend ? 'above' : inDowntrend ? 'below' : 'between'} 20-EMA & 50-EMA (RSI ${f.rsi_14.toFixed(0)}).`,
  };

  // 3. Multi-Source 72h News Impact Factor
  // Bearish high-impact news strongly increases stock risk and pushes capital toward low-risk reserve
  let newsScore = Math.round(sentiment.net_score * 80);
  if (sentiment.high_impact_count > 0 && sentiment.label === 'BEARISH') {
    newsScore -= Math.min(35, sentiment.high_impact_count * 15);
  } else if (sentiment.high_impact_count > 0 && sentiment.label === 'BULLISH') {
    newsScore += Math.min(20, sentiment.high_impact_count * 10);
  }
  newsScore = clamp(newsScore, -100, 100);

  const newsStatus: RiskSignalFactor['status'] =
    sentiment.label === 'BEARISH'
      ? 'RISK_ALERT'
      : sentiment.label === 'BULLISH'
        ? 'FAVORABLE'
        : sentiment.high_impact_count >= 2
          ? 'CAUTION'
          : 'NEUTRAL';

  const newsFactor: RiskSignalFactor = {
    id: 'NEWS_CATALYST',
    label: '72h Market News Impact',
    score: newsScore,
    status: newsStatus,
    summary:
      ragContext.documents.length > 0
        ? `Scanned ${ragContext.documents.length} headlines across ${ragContext.sources_checked.length || 1} sources: ${sentiment.bullish_count} bullish, ${sentiment.bearish_count} bearish (${sentiment.high_impact_count} high-impact).`
        : 'No major market-moving headlines detected in the past 72h; technicals and volatility lead risk scoring.',
  };

  // Aggregate Opportunity Score (0–100) and Stock Risk Score (0–100)
  const weightedSignal =
    mlRawScore * 0.48 +
    volTrendScore * 0.26 +
    newsScore * 0.26;
  const compositeOpportunity = clamp(Math.round(50 + weightedSignal * 0.5), 5, 95);

  let stockRisk = 40;
  if (mlSignal.volatility_regime === 'elevated') stockRisk += 24;
  else if (mlSignal.volatility_regime === 'low') stockRisk -= 14;
  if (mlSignal.atr_pct > 0.03) stockRisk += 10;
  if (sentiment.label === 'BEARISH') stockRisk += 16;
  if (sentiment.high_impact_count >= 2) stockRisk += 10;
  if (inDowntrend) stockRisk += 10;
  if (!riskEvaluation.risk_approved) stockRisk += 15;
  const stockRiskScore = clamp(Math.round(stockRisk), 10, 95);

  // Determine Recommended Tier & Exact High-Risk vs. Low-Risk Allocation Split
  let recommendedTier: RiskProfileTier;
  let tierLabel: string;
  let decisionHeadline: string;
  let actionSummary: string;
  let highRiskPct: number;

  if (
    !riskEvaluation.risk_approved ||
    compositeOpportunity <= 40 ||
    (mlSignal.up_probability <= 0.44 && sentiment.label === 'BEARISH')
  ) {
    recommendedTier = 'HOLD_CASH';
    tierLabel = 'Hold Cash / Low-Risk Reserve';
    highRiskPct = 0;
    decisionHeadline = !riskEvaluation.risk_approved
      ? `Keep 100% in Low-Risk Cash — Risk Engine Guardrail Active on ${ticker}`
      : `Avoid High-Risk Entry on ${ticker} — Keep Capital in Low-Risk / Cash Reserve`;
    actionSummary =
      !riskEvaluation.risk_approved
        ? `${riskEvaluation.rejection_reasons[0] || 'Portfolio risk limits are currently reached.'} Preserve capital in low-risk cash/fixed-income until exposure drops.`
        : `Predictive ML odds (${(mlSignal.up_probability * 100).toFixed(1)}%), news sentiment (${sentiment.label.toLowerCase()}), and risk score (${stockRiskScore}/100) do not reward taking high-risk equity exposure right now.`;
  } else if (
    compositeOpportunity >= 66 &&
    stockRiskScore <= 58 &&
    sentiment.label !== 'BEARISH'
  ) {
    recommendedTier = 'HIGH_RISK_AGGRESSIVE';
    tierLabel = 'High-Risk Growth Allocation';
    highRiskPct = clamp(Math.round(55 + (compositeOpportunity - 65) * 0.7), 55, 75);
    decisionHeadline = `Data Favors High-Risk Equity Sleeve (${highRiskPct}% Growth / ${100 - highRiskPct}% Low-Risk Reserve)`;
    actionSummary = `ML conviction (${(mlSignal.up_probability * 100).toFixed(1)}%), constructive trend, and supportive 72h news flow justify allocating up to ${highRiskPct}% of your planned ticket to ${ticker} while keeping ${100 - highRiskPct}% in low-risk cash reserve with a hard ATR stop-loss.`;
  } else if (compositeOpportunity >= 54 && stockRiskScore <= 72) {
    recommendedTier = 'MODERATE_BALANCED';
    tierLabel = 'Moderate Balanced Split';
    highRiskPct = clamp(Math.round(35 + (compositeOpportunity - 54) * 1.2 - Math.max(0, stockRiskScore - 55) * 0.5), 30, 50);
    decisionHeadline = `Use a Balanced Split on ${ticker} (${highRiskPct}% High-Risk Equity / ${100 - highRiskPct}% Low-Risk Safe Reserve)`;
    actionSummary = `${ticker} shows selective upside edge, but ${mlSignal.volatility_regime} volatility (${atrPctDisplay}% ATR) or mixed catalysts warrant splitting capital — deploy ${highRiskPct}% into equity and protect ${100 - highRiskPct}% in low-risk reserve.`;
  } else {
    recommendedTier = 'LOW_RISK_DEFENSIVE';
    tierLabel = 'Low-Risk Defensive Priority';
    highRiskPct = clamp(Math.round(15 + Math.max(0, compositeOpportunity - 42) * 0.6), 10, 25);
    decisionHeadline = `Favor Low-Risk Allocation (${100 - highRiskPct}% Low-Risk Reserve / Max ${highRiskPct}% Starter in ${ticker})`;
    actionSummary = `Elevated risk score (${stockRiskScore}/100) from ${sentiment.label === 'BEARISH' ? 'bearish headlines' : `${mlSignal.volatility_regime} volatility & mixed signals`} favors keeping ${100 - highRiskPct}% in low-risk instruments and limiting ${ticker} to a small ${highRiskPct}% starter position.`;
  }

  const lowRiskPct = 100 - highRiskPct;

  const suitability = {
    for_high_risk_investor:
      recommendedTier === 'HOLD_CASH'
        ? `Even aggressive traders should stay patient on ${ticker} until ML probability climbs above 55% or bearish news clears.`
        : `Acceptable up to ${highRiskPct}% of your planned allocation with strict ATR stop-loss at ${currency === 'INR' ? '₹' : '$'}${riskEvaluation.stop_loss.toFixed(2)} and max ${riskEvaluation.recommended_shares} paper shares.`,
    for_low_risk_investor:
      recommendedTier === 'HIGH_RISK_AGGRESSIVE' && stockRiskScore <= 48
        ? `Volatility is contained (${atrPctDisplay}% ATR); conservative investors can stage a smaller 25%–35% starter tranche and keep the rest in low-risk cash/index funds.`
        : `Prioritize capital preservation: keep at least ${Math.max(lowRiskPct, 75)}% in low-risk cash, treasury/liquid funds, or broad index ETFs until volatility and headline risk cool.`,
  };

  return {
    ticker,
    currency,
    recommended_tier: recommendedTier,
    tier_label: tierLabel,
    decision_headline: decisionHeadline,
    action_summary: actionSummary,
    composite_opportunity_score: compositeOpportunity,
    stock_risk_score: stockRiskScore,
    high_risk_allocation_pct: highRiskPct,
    low_risk_allocation_pct: lowRiskPct,
    suitability,
    factors: [mlFactor, volFactor, newsFactor],
    disclaimer:
      'Deterministic quantitative risk-allocation model for paper-trading research — combines walk-forward ML, ATR volatility, and 72h RSS news. Not licensed investment advice.',
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
