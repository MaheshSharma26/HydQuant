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
        text: 'Risk rules and market data preferences saved.',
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
        text: `Virtual paper account reset to ${market === 'NSE' || market === 'BSE' ? '₹1,00,000' : '$10,000'} with cleared positions and trade history.`,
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

  const inputClass =
    'mt-1.5 min-h-[42px] w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] px-3 py-2 text-xs text-white focus:border-[#E5C27D] focus:outline-none';

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E5C27D]">
          Safety Guardrails &amp; Market Feeds
        </p>
        <h1 className="mt-1 font-editorial text-2xl font-bold text-white sm:text-3xl">
          risk rules &amp; paper account settings
        </h1>
        <p className="mt-1 text-xs text-neutral-400">
          Set your max risk per trade, portfolio limit, simulated fees, and preferred market exchange.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-[2px] border border-white/10 bg-[#121212] p-4 sm:p-6"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="config-provider" className="block text-xs font-semibold text-neutral-300">
              Market Data Feed Provider
            </label>
            <select
              id="config-provider"
              value={dataProvider}
              onChange={(e) => setDataProvider(e.target.value as DataProviderPreference)}
              className={inputClass}
            >
              <option value="NASDAQ">Nasdaq Public API (Zero-Key)</option>
              <option value="YFINANCE">Yahoo Finance v8 API (US + NSE/BSE)</option>
              <option value="ALPACA">Alpaca Paper API (Server Keys)</option>
            </select>
          </div>

          <div>
            <label htmlFor="config-market" className="block text-xs font-semibold text-neutral-300">
              Target Market &amp; Virtual Cash
            </label>
            <select
              id="config-market"
              value={market}
              onChange={(e) => setMarket(e.target.value as MarketRegion)}
              className={inputClass}
            >
              <option value="US">Foreign US Stocks ($10,000 USD)</option>
              <option value="NSE">Indian Stocks — NSE (₹1,00,000 INR)</option>
              <option value="BSE">Indian Stocks — BSE (₹1,00,000 INR)</option>
            </select>
          </div>

          <div>
            <label htmlFor="config-horizon" className="block text-xs font-semibold text-neutral-300">
              Default Forecast Horizon
            </label>
            <select
              id="config-horizon"
              value={horizon}
              onChange={(e) => setHorizon(e.target.value as TradingHorizon)}
              className={inputClass}
            >
              <option value="SWING">Swing (5–10 Trading Days · Daily Bars)</option>
              <option value="INTRADAY">Intraday (Today · 15m Bars)</option>
            </select>
          </div>

          <div>
            <label htmlFor="config-max-risk" className="block text-xs font-semibold text-neutral-300">
              Max Risk Per Trade (% of Equity)
            </label>
            <input
              id="config-max-risk"
              type="number"
              step="0.1"
              min="0.25"
              max="10"
              value={maxRiskPct}
              onChange={(e) => setMaxRiskPct(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="config-max-exposure" className="block text-xs font-semibold text-neutral-300">
              Max Open Portfolio Exposure (%)
            </label>
            <input
              id="config-max-exposure"
              type="number"
              step="1"
              min="10"
              max="100"
              value={maxExposurePct}
              onChange={(e) => setMaxExposurePct(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="config-daily-loss" className="block text-xs font-semibold text-neutral-300">
              Max Daily Loss Kill-Switch (%)
            </label>
            <input
              id="config-daily-loss"
              type="number"
              step="0.5"
              min="0.5"
              max="25"
              value={maxDailyLossPct}
              onChange={(e) => setMaxDailyLossPct(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="config-slippage" className="block text-xs font-semibold text-neutral-300">
              Simulated Slippage (bps · 5 = 0.05%)
            </label>
            <input
              id="config-slippage"
              type="number"
              step="1"
              min="0"
              max="100"
              value={slippageBps}
              onChange={(e) => setSlippageBps(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="config-fee" className="block text-xs font-semibold text-neutral-300">
              Simulated Brokerage Fee ({account.currency})
            </label>
            <input
              id="config-fee"
              type="number"
              step="0.5"
              min="0"
              max="500"
              value={brokerageFee}
              onChange={(e) => setBrokerageFee(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>

        {message && (
          <div
            role="status"
            className={`rounded-[2px] border p-3 text-xs ${
              message.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                : 'border-rose-500/40 bg-rose-950/35 text-rose-200'
            }`}
          >
            {message.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <span className="text-xs text-neutral-400">
            Starting Virtual Capital:{' '}
            <strong className="font-mono text-white">
              {formatCurrency(account.initial_capital, account.currency)}
            </strong>
          </span>
          <button
            type="submit"
            disabled={isSaving}
            className="cred-btn-primary min-h-[42px] rounded-[2px] px-5 py-2 text-xs font-bold uppercase tracking-[0.12em] disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save Risk Rules'}
          </button>
        </div>
      </form>

      {/* Connected Feeds & Paper Reset */}
      <section className="rounded-[2px] border border-white/10 bg-[#121212] p-4 sm:p-6">
        <h2 className="font-display text-sm font-semibold text-white">
          Connected Data Sources &amp; Virtual Cash Reset
        </h2>
        <dl className="mt-3 divide-y divide-white/10 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <dt className="text-neutral-500">Selected Market Feed</dt>
            <dd className="font-mono font-medium text-white">
              {account.data_provider === 'NASDAQ'
                ? 'NasdaqProvider'
                : account.data_provider === 'ALPACA'
                  ? health?.alpaca_configured
                    ? 'AlpacaPaperProvider'
                    : 'Alpaca Standby → NasdaqProvider'
                  : 'YFinanceProvider'}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <dt className="text-neutral-500">News &amp; Macro Feeds</dt>
            <dd className="font-mono text-neutral-300">
              Yahoo Finance · Google News · CNBC Markets
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <dt className="text-neutral-500">AI Brief Synthesizer</dt>
            <dd className="font-mono text-neutral-300">
              {health?.gemini_configured
                ? 'Connected (server-side)'
                : 'Awaiting server GEMINI_API_KEY'}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="text-xs text-neutral-400">
            Clear all virtual positions and restore starting paper balance.
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[40px] rounded-[2px] border border-rose-500/40 bg-rose-950/25 px-3.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-950/50 whitespace-nowrap"
            >
              Reset Paper Account
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] rounded-[2px] border border-white/15 px-3 py-1.5 text-xs font-semibold text-neutral-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isResetting}
                onClick={() => void handleReset()}
                className="min-h-[40px] rounded-[2px] bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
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
