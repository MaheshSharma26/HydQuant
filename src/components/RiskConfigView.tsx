import { useEffect, useState, type FormEvent } from 'react';
import type {
  AccountState,
  DataProviderPreference,
  MarketRegion,
  TradingHorizon,
} from '../shared/types';
import { formatCurrency } from '../utils/format';

interface HealthStatus {
  market_provider: string;
  alpaca_configured: boolean;
  gemini_configured: boolean;
}

interface RiskConfigViewProps {
  account: AccountState;
  health: HealthStatus | null;
  onSaveConfig: (updates: {
    market: MarketRegion;
    horizon: TradingHorizon;
    data_provider: DataProviderPreference;
    max_risk_per_trade_pct: number;
    max_open_exposure_pct: number;
    max_daily_loss_pct: number;
    slippage_bps: number;
    brokerage_fee: number;
  }) => Promise<void>;
  onResetAccount: (market: MarketRegion) => Promise<void>;
}

export function RiskConfigView({
  account,
  health,
  onSaveConfig,
  onResetAccount,
}: RiskConfigViewProps) {
  const [market, setMarket] = useState<MarketRegion>(account.market);
  const [horizon, setHorizon] = useState<TradingHorizon>(account.horizon);
  const [dataProvider, setDataProvider] = useState<DataProviderPreference>(
    account.data_provider || 'NASDAQ'
  );
  const [maxRiskPct, setMaxRiskPct] = useState<string>(String(account.max_risk_per_trade_pct));
  const [maxExposurePct, setMaxExposurePct] = useState<string>(String(account.max_open_exposure_pct));
  const [maxDailyLossPct, setMaxDailyLossPct] = useState<string>(String(account.max_daily_loss_pct));
  const [slippageBps, setSlippageBps] = useState<string>(String(account.slippage_bps));
  const [brokerageFee, setBrokerageFee] = useState<string>(String(account.brokerage_fee));
  const [isSaving, setIsSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setMarket(account.market);
    setHorizon(account.horizon);
    setDataProvider(account.data_provider || 'NASDAQ');
    setMaxRiskPct(String(account.max_risk_per_trade_pct));
    setMaxExposurePct(String(account.max_open_exposure_pct));
    setMaxDailyLossPct(String(account.max_daily_loss_pct));
    setSlippageBps(String(account.slippage_bps));
    setBrokerageFee(String(account.brokerage_fee));
  }, [account]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setIsSaving(true);
    try {
      await onSaveConfig({
        market,
        horizon,
        data_provider: dataProvider,
        max_risk_per_trade_pct: Number(maxRiskPct),
        max_open_exposure_pct: Number(maxExposurePct),
        max_daily_loss_pct: Number(maxDailyLossPct),
        slippage_bps: Number(slippageBps),
        brokerage_fee: Number(brokerageFee),
      });
      setMessage({
        type: 'success',
        text: 'Risk rules and market data provider preference saved to SQLite.',
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save risk configuration.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    setIsResetting(true);
    setMessage(null);
    try {
      await onResetAccount(market);
      setConfirmReset(false);
      setMessage({
        type: 'success',
        text: `Paper account reset to ${market === 'NSE' || market === 'BSE' ? '₹1,00,000' : '$10,000'} with cleared positions and trade history.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to reset paper account.',
      });
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold text-blue-950 dark:text-white">
          Deterministic Risk Rules &amp; Data Providers
        </h1>
        <p className="mt-1 text-xs text-slate-600 dark:text-blue-200/75">
          Configure position-sizing caps, execution slippage, and choose between Nasdaq Public API (Yahoo Finance alternative), Yahoo Finance, or Alpaca across NSE, BSE, and Foreign US equities
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-lg border border-amber-200/90 bg-white p-4 sm:p-6 dark:border-blue-900/60 dark:bg-[#111B33]"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="config-provider"
              className="block text-xs font-medium text-blue-950 dark:text-blue-100"
            >
              Market Data Feed Provider
            </label>
            <select
              id="config-provider"
              value={dataProvider}
              onChange={(e) => setDataProvider(e.target.value as DataProviderPreference)}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-amber-300/80 bg-[#FFFDF4] px-3 py-2 text-xs text-blue-950 focus:border-blue-700 focus:bg-white focus:outline-none dark:border-blue-800 dark:bg-[#0B1324] dark:text-slate-100"
            >
              <option value="NASDAQ">Nasdaq Public API (Zero-Key Yahoo Alternative)</option>
              <option value="YFINANCE">Yahoo Finance v8 API (US + NSE/BSE Fallback)</option>
              <option value="ALPACA">Alpaca Paper API (Requires Server Keys)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="config-market"
              className="block text-xs font-medium text-blue-950 dark:text-blue-100"
            >
              Target Market &amp; Currency
            </label>
            <select
              id="config-market"
              value={market}
              onChange={(e) => setMarket(e.target.value as MarketRegion)}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-amber-300/80 bg-[#FFFDF4] px-3 py-2 text-xs text-blue-950 focus:border-blue-700 focus:bg-white focus:outline-none dark:border-blue-800 dark:bg-[#0B1324] dark:text-slate-100"
            >
              <option value="US">Foreign US Stocks (NASDAQ/NYSE · $10,000 USD)</option>
              <option value="NSE">Indian Stocks — NSE (.NS · ₹1,00,000 INR)</option>
              <option value="BSE">Indian Stocks — BSE (.BO · ₹1,00,000 INR)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="config-horizon"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Default Trading Horizon
            </label>
            <select
              id="config-horizon"
              value={horizon}
              onChange={(e) => setHorizon(e.target.value as TradingHorizon)}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="SWING">Swing (1–5 Days · Daily OHLCV + Live WS)</option>
              <option value="INTRADAY">Intraday (15m Bars + Live WS)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="config-max-risk"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Max Risk Per Trade (% of Total Equity)
            </label>
            <input
              id="config-max-risk"
              type="number"
              step="0.1"
              min="0.25"
              max="10"
              value={maxRiskPct}
              onChange={(e) => setMaxRiskPct(e.target.value)}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="config-max-exposure"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Max Open Portfolio Exposure (% of Equity)
            </label>
            <input
              id="config-max-exposure"
              type="number"
              step="1"
              min="10"
              max="100"
              value={maxExposurePct}
              onChange={(e) => setMaxExposurePct(e.target.value)}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="config-daily-loss"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Max Daily Realized Loss Kill-Switch (%)
            </label>
            <input
              id="config-daily-loss"
              type="number"
              step="0.5"
              min="0.5"
              max="25"
              value={maxDailyLossPct}
              onChange={(e) => setMaxDailyLossPct(e.target.value)}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="config-slippage"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Simulated Execution Slippage (bps · 5 bps = 0.05%)
            </label>
            <input
              id="config-slippage"
              type="number"
              step="1"
              min="0"
              max="100"
              value={slippageBps}
              onChange={(e) => setSlippageBps(e.target.value)}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="config-fee"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Flat Brokerage Fee per Fill ({account.currency})
            </label>
            <input
              id="config-fee"
              type="number"
              step="0.5"
              min="0"
              max="500"
              value={brokerageFee}
              onChange={(e) => setBrokerageFee(e.target.value)}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        {message && (
          <div
            role="status"
            className={`rounded-md border p-3 text-xs ${
              message.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
            }`}
          >
            {message.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Starting Capital: {formatCurrency(account.initial_capital, account.currency)}
          </span>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[42px] rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {isSaving ? 'Saving...' : 'Save Risk Rules'}
          </button>
        </div>
      </form>

      {/* Server Provider Architecture Summary (read-only, no API key inputs) */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Connected Data Adapters &amp; Paper Account Reset
        </h2>
        <dl className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <dt className="text-slate-500 dark:text-slate-400">Selected Market Feed</dt>
            <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
              {account.data_provider === 'NASDAQ'
                ? 'NasdaqProvider (Yahoo Alternative)'
                : account.data_provider === 'ALPACA'
                  ? health?.alpaca_configured
                    ? 'AlpacaPaperProvider'
                    : 'Alpaca Standby → NasdaqProvider'
                  : 'YFinanceProvider'}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <dt className="text-slate-500 dark:text-slate-400">News &amp; Macro RSS Ingestion</dt>
            <dd className="font-mono text-slate-700 dark:text-slate-300">
              Yahoo Finance · Google News · CNBC Markets
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <dt className="text-slate-500 dark:text-slate-400">Gemini Copilot Synthesizer</dt>
            <dd className="font-mono text-slate-700 dark:text-slate-300">
              {health?.gemini_configured
                ? 'Connected (server-side)'
                : 'Awaiting server GEMINI_API_KEY secret'}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            Clear all paper positions and ledger trades and restore initial capital.
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[40px] rounded-md border border-rose-200 px-3.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40 whitespace-nowrap"
            >
              Reset Paper Account
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isResetting}
                onClick={() => void handleReset()}
                className="min-h-[40px] rounded-md bg-rose-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-800 disabled:opacity-60"
              >
                {isResetting ? 'Resetting...' : 'Confirm Reset'}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
