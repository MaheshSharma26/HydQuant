export type MarketRegion = 'US' | 'NSE' | 'BSE';
export type TradingHorizon = 'SWING' | 'INTRADAY';
export type SignalBias = 'BULLISH' | 'NEUTRAL' | 'BEARISH';
export type VolatilityRegime = 'low' | 'normal' | 'elevated';
export type TradeSide = 'BUY' | 'SELL';
export type DataProviderPreference = 'NASDAQ' | 'YFINANCE' | 'ALPACA';
export type NewsImpactSentiment = 'BULLISH' | 'BEARISH' | 'NEUTRAL';
export type NewsImpactLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type NewsCategory =
  | 'EARNINGS'
  | 'MACRO_RATES'
  | 'REGULATORY'
  | 'PRODUCT_AI'
  | 'ANALYST'
  | 'GENERAL';

export interface AuthUser {
  id: number;
  email: string;
  display_name: string;
  totp_enabled: boolean;
  created_at: string;
}

export interface AuthSessionResponse {
  token: string;
  user: AuthUser;
}

export type HumanChallengeMode = 'cloudflare_turnstile' | 'local_shield';

export interface HumanChallengeResponse {
  mode: HumanChallengeMode;
  site_key?: string;
  using_test_keys?: boolean;
  challenge_token?: string;
  nonce?: string;
  issued_at: string;
}

export interface AuthLoginResult {
  requires_2fa?: boolean;
  mfa_challenge_token?: string;
  email_hint?: string;
  token?: string;
  user?: AuthUser;
}

export interface TotpSetupResponse {
  secret: string;
  otpauth_uri: string;
  qr_data_url: string;
  issuer: string;
  account_label: string;
}

export interface OHLCVBar {
  time: number; // Unix timestamp in seconds
  date: string; // ISO-8601 date/time string
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LiveQuote {
  ticker: string;
  price: number;
  previousClose: number;
  change: number;
  changePct: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  currency: 'USD' | 'INR';
  provider: 'NasdaqProvider' | 'YFinanceProvider' | 'AlpacaPaperProvider' | 'LocalQuantFeed';
  timestamp: string; // ISO-8601 UTC
  marketOpen: boolean;
}

export interface TechnicalFeatures {
  time: number;
  date: string;
  close: number;
  log_ret_1d: number;
  log_ret_3d: number;
  log_ret_5d: number;
  log_ret_10d: number;
  log_ret_20d: number;
  rsi_14: number;
  atr_14: number;
  atr_pct: number;
  macd: number;
  macd_signal: number;
  macd_hist: number;
  ema_20: number;
  ema_50: number;
  dist_ema_20: number;
  dist_ema_50: number;
  bb_pos: number;
  volume_zscore_20: number;
  realized_vol_10d: number;
  realized_vol_20d: number;
}

export interface ShapDriver {
  feature: string;
  label: string;
  featureValue: number;
  impact: number;
  impactFormatted: string;
}

export interface WalkForwardFoldMetric {
  fold: number;
  trainStart: string;
  trainEnd: string;
  testStart: string;
  testEnd: string;
  trainSamples: number;
  testSamples: number;
  brierScore: number;
  rocAuc: number;
  precisionAt60: number | null;
  positiveRate: number;
}

export interface MLValidationMetrics {
  brierScore: number;
  rocAuc: number;
  precisionAt60: number | null;
  highConfidenceCount: number;
  totalTestSamples: number;
  positiveLabelRate: number;
  purgeGapBars: number;
  horizonBars: number;
  folds: WalkForwardFoldMetric[];
}

export interface MLSignalOutput {
  ticker: string;
  up_probability: number;
  raw_probability: number;
  volatility_regime: VolatilityRegime;
  atr_14: number;
  atr_pct: number;
  signal_bias: SignalBias;
  top_shap_drivers: ShapDriver[];
  validation_metrics: MLValidationMetrics;
  triple_barrier: {
    horizon_bars: number;
    upper_atr_mult: number;
    lower_atr_mult: number;
    upper_price: number;
    lower_price: number;
  };
  latest_features: TechnicalFeatures;
  trained_at: string;
  model_artifact_path: string;
}

export interface AccountState {
  id: number;
  user_id: number;
  cash_balance: number;
  initial_capital: number;
  max_risk_per_trade_pct: number;
  max_open_exposure_pct: number;
  max_daily_loss_pct: number;
  slippage_bps: number;
  brokerage_fee: number;
  market: MarketRegion;
  horizon: TradingHorizon;
  data_provider: DataProviderPreference;
  currency: 'USD' | 'INR';
  updated_at: string;
}

export interface PositionRecord {
  ticker: string;
  quantity: number;
  avg_entry_price: number;
  stop_loss: number;
  take_profit: number;
  opened_at: string;
  current_price?: number;
  market_value?: number;
  unrealized_pnl?: number;
  unrealized_pnl_pct?: number;
}

export interface TradeRecord {
  id: number;
  ticker: string;
  side: TradeSide;
  quantity: number;
  fill_price: number;
  fees: number;
  slippage: number;
  realized_pnl: number;
  timestamp: string;
}

export interface SignalLogRecord {
  id: number;
  ticker: string;
  ml_up_prob: number;
  expected_vol: number;
  risk_approved: number;
  recommended_shares: number;
  rag_doc_count: number;
  signal_bias: SignalBias;
  price_at_signal: number;
  created_at: string;
}

export interface PortfolioSnapshot {
  account: AccountState;
  positions: PositionRecord[];
  trades: TradeRecord[];
  total_equity: number;
  open_exposure: number;
  open_exposure_pct: number;
  total_unrealized_pnl: number;
  total_realized_pnl: number;
  today_realized_pnl: number;
  total_return_pct: number;
}

export interface RiskEvaluationOutput {
  ticker: string;
  side: TradeSide;
  current_price: number;
  estimated_fill_price: number;
  stop_loss: number;
  take_profit: number;
  risk_per_share: number;
  reward_per_share: number;
  risk_reward_ratio: number;
  recommended_shares: number;
  requested_shares: number;
  max_shares_by_risk: number;
  max_shares_by_exposure: number;
  max_shares_by_cash: number;
  position_value: number;
  trade_risk_dollars: number;
  trade_risk_pct: number;
  estimated_slippage_cost: number;
  estimated_fees: number;
  total_cost_with_fees: number;
  current_exposure_pct: number;
  post_trade_exposure_pct: number;
  daily_loss_pct: number;
  risk_approved: boolean;
  rejection_reasons: string[];
  warnings: string[];
  currency: 'USD' | 'INR';
}

export interface RAGDocument {
  id: string;
  ticker: string;
  title: string;
  content: string;
  published_at: string; // ISO-8601 UTC
  source: string;
  url: string;
  scope?: 'STOCK' | 'MACRO_SECTOR';
  category?: NewsCategory;
  impact_sentiment?: NewsImpactSentiment;
  impact_level?: NewsImpactLevel;
  age_hours?: number;
  similarity?: number;
  recency_score?: number;
  combined_score?: number;
}

export interface NewsSentimentSummary {
  bullish_count: number;
  bearish_count: number;
  neutral_count: number;
  high_impact_count: number;
  net_score: number; // -1 to +1
  label: NewsImpactSentiment;
}

export interface RAGRetrievalResult {
  ticker: string;
  max_age_hours: number;
  total_indexed_for_ticker: number;
  matched_count: number;
  documents: RAGDocument[];
  sentiment_summary: NewsSentimentSummary;
  sources_checked: string[];
  last_ingested_at: string;
}

export interface ActionableTipItem {
  id: string;
  category: 'ENTRY_TIMING' | 'RISK_MANAGEMENT' | 'NEWS_CATALYST' | 'TECHNICAL';
  severity: 'POSITIVE' | 'CAUTION' | 'ALERT';
  headline: string;
  detail: string;
}

export interface TradingTipsSummary {
  ticker: string;
  verdict: 'ACTIONABLE_LONG' | 'WAIT_PULLBACK' | 'HOLD_MONITOR' | 'AVOID_OR_BLOCKED';
  verdict_label: string;
  summary: string;
  tips: ActionableTipItem[];
  disclaimer: string;
}

export interface CopilotCitation {
  source: string;
  published_at: string;
  title: string;
  url: string;
}

export interface CopilotSynthesisResponse {
  ticker: string;
  model: string;
  generated_at: string;
  executive_summary: string;
  quant_signal_analysis: string;
  catalyst_assessment: string;
  risk_execution_plan: string;
  stance: 'ALIGNED_BUY' | 'CAUTIOUS_WATCH' | 'PASS_RISK_BLOCKED' | 'DEFENSIVE_AVOID';
  citations: CopilotCitation[];
  answer?: string;
}

export interface PriceForecastSummary {
  ticker: string;
  currency: 'USD' | 'INR';
  current_price: number;
  estimated_target_price: number;
  expected_move_pct: number;
  bull_case_price: number;
  bull_upside_pct: number;
  bear_floor_price: number;
  bear_downside_pct: number;
  up_probability_pct: number;
  direction: 'UP' | 'SIDEWAYS' | 'DOWN';
  horizon_label: string;
  plain_verdict: 'BUY_SETUP' | 'WAIT' | 'AVOID';
  verdict_label: string;
  plain_explanation: string;
}

export interface TickerWatchItem {
  ticker: string;
  name: string;
  sector: string;
  market: MarketRegion;
  exchange?: 'NASDAQ' | 'NYSE' | 'ETF' | 'NSE' | 'BSE';
  price: number;
  changePct: number;
  currency: 'USD' | 'INR';
  estimatedTargetPrice?: number;
  expectedMovePct?: number;
  upProbabilityPct?: number;
  forecastDirection?: 'UP' | 'SIDEWAYS' | 'DOWN';
}

export interface PublicMarketOverview {
  us: TickerWatchItem[];
  nse: TickerWatchItem[];
  bse: TickerWatchItem[];
  updated_at: string;
}

export interface StockSearchResult {
  ticker: string;
  name: string;
  exchange: string;
  market: MarketRegion;
  sector: string;
  currency: 'USD' | 'INR';
  source: 'LIVE_SEARCH' | 'CATALOG';
}

export type RiskProfileTier =
  | 'HIGH_RISK_AGGRESSIVE'
  | 'MODERATE_BALANCED'
  | 'LOW_RISK_DEFENSIVE'
  | 'HOLD_CASH';

export interface RiskSignalFactor {
  id: 'ML_SIGNAL' | 'VOLATILITY_TREND' | 'NEWS_CATALYST';
  label: string;
  score: number; // -100 to +100
  status: 'FAVORABLE' | 'NEUTRAL' | 'CAUTION' | 'RISK_ALERT';
  summary: string;
}

export interface InvestmentRiskGuidance {
  ticker: string;
  currency: 'USD' | 'INR';
  recommended_tier: RiskProfileTier;
  tier_label: string;
  decision_headline: string;
  action_summary: string;
  composite_opportunity_score: number; // 0-100
  stock_risk_score: number; // 0-100 (higher = riskier)
  high_risk_allocation_pct: number; // 0-100
  low_risk_allocation_pct: number; // 0-100
  suitability: {
    for_high_risk_investor: string;
    for_low_risk_investor: string;
  };
  factors: RiskSignalFactor[];
  disclaimer: string;
}

export interface FullTickerAnalysis {
  ticker: string;
  horizon: TradingHorizon;
  quote: LiveQuote;
  bars: OHLCVBar[];
  ema20Series: Array<{ time: number; value: number }>;
  ema50Series: Array<{ time: number; value: number }>;
  ml_signal: MLSignalOutput;
  risk_evaluation: RiskEvaluationOutput;
  price_forecast: PriceForecastSummary;
  rag_context: RAGRetrievalResult;
  trading_tips: TradingTipsSummary;
  risk_guidance: InvestmentRiskGuidance;
  portfolio: PortfolioSnapshot;
}
