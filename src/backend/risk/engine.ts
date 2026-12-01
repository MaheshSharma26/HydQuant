import type {
  AccountState,
  MLSignalOutput,
  PositionRecord,
  RiskEvaluationOutput,
  TradeSide,
} from '../../shared/types.ts';
import { LOWER_ATR_MULT, MIN_LOWER_PCT, MIN_UPPER_PCT, UPPER_ATR_MULT } from '../ml/engine.ts';

export interface DeterministicRiskInput {
  account: AccountState;
  positions: PositionRecord[];
  positionMarkPrices: Record<string, number>;
  todayRealizedPnl: number;
  ticker: string;
  currentPrice: number;
  mlSignal: MLSignalOutput;
  side?: TradeSide;
  requestedShares?: number;
}

/**
 * Deterministic Capital & Risk Engine.
 * Executes strictly BEFORE any LLM synthesis to compute exact stop-loss/take-profit,
 * max risk per trade sizing, open portfolio exposure caps, daily drawdown limits,
 * realistic brokerage fees, and slippage costs.
 */
export function evaluateTradeRisk(input: DeterministicRiskInput): RiskEvaluationOutput {
  const {
    account,
    positions,
    positionMarkPrices,
    todayRealizedPnl,
    ticker,
    currentPrice,
    mlSignal,
    side = 'BUY',
    requestedShares,
  } = input;

  const safePrice = Math.max(0.01, currentPrice);
  const slipFrac = account.slippage_bps / 10000;
  const estimatedFillPrice =
    side === 'BUY'
      ? round4(safePrice * (1 + slipFrac))
      : round4(safePrice * (1 - slipFrac));

  // Mark-to-market open portfolio exposure & total equity
  let openExposure = 0;
  for (const pos of positions) {
    const mark = positionMarkPrices[pos.ticker] ?? pos.avg_entry_price;
    openExposure += pos.quantity * mark;
  }
  const totalEquity = Math.max(1, account.cash_balance + openExposure);
  const currentExposurePct = round2((openExposure / totalEquity) * 100);

  // Volatility-scaled ATR barriers aligned with Triple-Barrier horizon
  const atr = Math.max(mlSignal.atr_14, safePrice * 0.005);
  const stopDistance = Math.max(LOWER_ATR_MULT * atr, MIN_LOWER_PCT * safePrice);
  const targetDistance = Math.max(UPPER_ATR_MULT * atr, MIN_UPPER_PCT * safePrice);

  const stopLoss = round2(Math.max(0.01, estimatedFillPrice - stopDistance));
  const takeProfit = round2(estimatedFillPrice + targetDistance);
  const riskPerShare = round4(Math.max(0.01, estimatedFillPrice - stopLoss));
  const rewardPerShare = round4(Math.max(0.01, takeProfit - estimatedFillPrice));
  const riskRewardRatio = round2(rewardPerShare / riskPerShare);

  // Daily realized loss check
  const dailyLossPct =
    todayRealizedPnl < 0
      ? round2((Math.abs(todayRealizedPnl) / Math.max(1, account.initial_capital)) * 100)
      : 0;

  const rejectionReasons: string[] = [];
  const warnings: string[] = [];

  if (side === 'SELL') {
    const existing = positions.find((p) => p.ticker === ticker);
    const heldQty = existing ? existing.quantity : 0;
    const sharesToSell =
      typeof requestedShares === 'number' && Number.isFinite(requestedShares) && requestedShares > 0
        ? Math.floor(requestedShares)
        : Math.floor(heldQty);

    if (heldQty <= 0) {
      rejectionReasons.push(`No open paper position in ${ticker} available to sell.`);
    } else if (sharesToSell > heldQty) {
      rejectionReasons.push(
        `Requested sell quantity (${sharesToSell}) exceeds open holding (${heldQty} shares).`
      );
    }

    const posValue = round2(sharesToSell * estimatedFillPrice);
    const slipCost = round2(Math.abs(safePrice - estimatedFillPrice) * sharesToSell);
    const nextExposure = Math.max(0, openExposure - posValue);
    const postTradeExposurePct = round2((nextExposure / totalEquity) * 100);

    return {
      ticker,
      side: 'SELL',
      current_price: round2(safePrice),
      estimated_fill_price: round2(estimatedFillPrice),
      stop_loss: existing ? existing.stop_loss : stopLoss,
      take_profit: existing ? existing.take_profit : takeProfit,
      risk_per_share: riskPerShare,
      reward_per_share: rewardPerShare,
      risk_reward_ratio: riskRewardRatio,
      recommended_shares: Math.floor(heldQty),
      requested_shares: sharesToSell,
      max_shares_by_risk: Math.floor(heldQty),
      max_shares_by_exposure: Math.floor(heldQty),
      max_shares_by_cash: Math.floor(heldQty),
      position_value: posValue,
      trade_risk_dollars: 0,
      trade_risk_pct: 0,
      estimated_slippage_cost: slipCost,
      estimated_fees: round2(account.brokerage_fee),
      total_cost_with_fees: round2(Math.max(0, posValue - account.brokerage_fee)),
      current_exposure_pct: currentExposurePct,
      post_trade_exposure_pct: postTradeExposurePct,
      daily_loss_pct: dailyLossPct,
      risk_approved: rejectionReasons.length === 0 && sharesToSell > 0,
      rejection_reasons: rejectionReasons,
      warnings,
      currency: account.currency,
    };
  }

  // BUY side deterministic constraints
  const maxRiskDollars = totalEquity * (account.max_risk_per_trade_pct / 100);
  const maxExposureDollars = Math.max(
    0,
    totalEquity * (account.max_open_exposure_pct / 100) - openExposure
  );
  const deployableCash = Math.max(0, account.cash_balance - account.brokerage_fee);

  const maxSharesByRisk = Math.floor(maxRiskDollars / riskPerShare);
  const maxSharesByExposure = Math.floor(maxExposureDollars / estimatedFillPrice);
  const maxSharesByCash = Math.floor(deployableCash / estimatedFillPrice);

  const recommendedShares = Math.max(
    0,
    Math.min(maxSharesByRisk, maxSharesByExposure, maxSharesByCash)
  );

  const effectiveShares =
    typeof requestedShares === 'number' && Number.isFinite(requestedShares) && requestedShares > 0
      ? Math.floor(requestedShares)
      : recommendedShares;

  const positionValue = round2(effectiveShares * estimatedFillPrice);
  const estimatedSlippageCost = round2(Math.abs(estimatedFillPrice - safePrice) * effectiveShares);
  const estimatedFees = round2(account.brokerage_fee);
  const totalCostWithFees = round2(positionValue + estimatedFees);
  const tradeRiskDollars = round2(effectiveShares * riskPerShare);
  const tradeRiskPct = round2((tradeRiskDollars / totalEquity) * 100);
  const postTradeExposurePct = round2(((openExposure + positionValue) / totalEquity) * 100);

  // Hard deterministic guardrails
  if (dailyLossPct >= account.max_daily_loss_pct) {
    rejectionReasons.push(
      `Daily realized loss (${dailyLossPct.toFixed(2)}%) reached max daily loss cap (${account.max_daily_loss_pct.toFixed(2)}%).`
    );
  }
  if (effectiveShares <= 0) {
    rejectionReasons.push(
      `Computed share size is 0 under current risk (${account.max_risk_per_trade_pct}%), exposure (${account.max_open_exposure_pct}%), and cash limits.`
    );
  }
  if (tradeRiskPct > account.max_risk_per_trade_pct + 0.05) {
    rejectionReasons.push(
      `Trade risk (${tradeRiskPct.toFixed(2)}% of equity) exceeds maximum risk per trade (${account.max_risk_per_trade_pct.toFixed(2)}%).`
    );
  }
  if (postTradeExposurePct > account.max_open_exposure_pct + 0.05) {
    rejectionReasons.push(
      `Post-trade portfolio exposure (${postTradeExposurePct.toFixed(2)}%) exceeds the ${account.max_open_exposure_pct.toFixed(2)}% portfolio cap.`
    );
  }
  if (totalCostWithFees > account.cash_balance + 1e-6) {
    rejectionReasons.push(
      `Order cost (${totalCostWithFees.toFixed(2)}) exceeds available paper cash (${account.cash_balance.toFixed(2)}).`
    );
  }

  // Soft quantitative warnings (do not override deterministic risk math)
  if (mlSignal.up_probability < 0.5) {
    warnings.push(
      `ML calibrated up-probability (${(mlSignal.up_probability * 100).toFixed(1)}%) is below 50%; signal bias is ${mlSignal.signal_bias}.`
    );
  }
  if (mlSignal.volatility_regime === 'elevated') {
    warnings.push(
      `Elevated volatility regime detected (ATR ${(mlSignal.atr_pct * 100).toFixed(2)}% of price); share size auto-scaled down by ATR stop.`
    );
  }
  if (riskRewardRatio < 1.2) {
    warnings.push(`Reward-to-risk ratio (${riskRewardRatio.toFixed(2)}x) is modest relative to slippage and fees.`);
  }

  return {
    ticker,
    side: 'BUY',
    current_price: round2(safePrice),
    estimated_fill_price: round2(estimatedFillPrice),
    stop_loss: stopLoss,
    take_profit: takeProfit,
    risk_per_share: riskPerShare,
    reward_per_share: rewardPerShare,
    risk_reward_ratio: riskRewardRatio,
    recommended_shares: recommendedShares,
    requested_shares: effectiveShares,
    max_shares_by_risk: maxSharesByRisk,
    max_shares_by_exposure: maxSharesByExposure,
    max_shares_by_cash: maxSharesByCash,
    position_value: positionValue,
    trade_risk_dollars: tradeRiskDollars,
    trade_risk_pct: tradeRiskPct,
    estimated_slippage_cost: estimatedSlippageCost,
    estimated_fees: estimatedFees,
    total_cost_with_fees: totalCostWithFees,
    current_exposure_pct: currentExposurePct,
    post_trade_exposure_pct: postTradeExposurePct,
    daily_loss_pct: dailyLossPct,
    risk_approved: rejectionReasons.length === 0,
    rejection_reasons: rejectionReasons,
    warnings,
    currency: account.currency,
  };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}
