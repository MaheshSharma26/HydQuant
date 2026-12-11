import { RefreshCw } from 'lucide-react';
import type { MLSignalOutput, SignalLogRecord } from '../shared/types';
import { formatCurrency, formatUtcTimestamp } from '../utils/format';

interface ModelLabViewProps {
  signal: MLSignalOutput;
  signalLogs: SignalLogRecord[];
  currency: 'USD' | 'INR';
  isRetraining: boolean;
  onRetrainModel: () => Promise<void>;
}

export function ModelLabView({
  signal,
  signalLogs,
  currency,
  isRetraining,
  onRetrainModel,
}: ModelLabViewProps) {
  const vm = signal.validation_metrics;
  const lf = signal.latest_features;

  const featureRows: Array<{ key: string; label: string; value: string; note: string }> = [
    { key: 'log_ret_1d', label: '1-Bar Log Return', value: `${(lf.log_ret_1d * 100).toFixed(2)}%`, note: 'Short-term momentum' },
    { key: 'log_ret_3d', label: '3-Bar Log Return', value: `${(lf.log_ret_3d * 100).toFixed(2)}%`, note: 'Swing impulse' },
    { key: 'log_ret_5d', label: '5-Bar Log Return', value: `${(lf.log_ret_5d * 100).toFixed(2)}%`, note: 'Horizon return' },
    { key: 'log_ret_10d', label: '10-Bar Log Return', value: `${(lf.log_ret_10d * 100).toFixed(2)}%`, note: '2-week trend' },
    { key: 'log_ret_20d', label: '20-Bar Log Return', value: `${(lf.log_ret_20d * 100).toFixed(2)}%`, note: '1-month trend' },
    { key: 'rsi_14', label: 'RSI (14)', value: lf.rsi_14.toFixed(2), note: 'Wilder oscillator [0–100]' },
    { key: 'atr_14', label: 'ATR (14) / ATR %', value: `${formatCurrency(lf.atr_14, currency)} (${(lf.atr_pct * 100).toFixed(2)}%)`, note: 'Volatility scale' },
    { key: 'macd_hist', label: 'MACD / Histogram', value: `${(lf.macd * 100).toFixed(3)}% / ${(lf.macd_hist * 100).toFixed(3)}%`, note: 'Price-normalized (12,26,9)' },
    { key: 'dist_ema_20', label: 'Distance from 20-EMA', value: `${(lf.dist_ema_20 * 100).toFixed(2)}%`, note: `EMA20: ${formatCurrency(lf.ema_20, currency)}` },
    { key: 'dist_ema_50', label: 'Distance from 50-EMA', value: `${(lf.dist_ema_50 * 100).toFixed(2)}%`, note: `EMA50: ${formatCurrency(lf.ema_50, currency)}` },
    { key: 'bb_pos', label: 'Bollinger %B (20,2)', value: lf.bb_pos.toFixed(3), note: '0 = Lower Band, 1 = Upper' },
    { key: 'volume_zscore_20', label: 'Volume Z-Score (20)', value: lf.volume_zscore_20.toFixed(2), note: 'Relative volume spike' },
    { key: 'realized_vol_10d', label: 'Realized Vol (10d / 20d)', value: `${(lf.realized_vol_10d * 100).toFixed(1)}% / ${(lf.realized_vol_20d * 100).toFixed(1)}%`, note: 'Annualized volatility' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E5C27D]">
            Transparent Model Audit · {signal.ticker}
          </p>
          <h1 className="mt-1 font-editorial text-2xl font-bold text-white sm:text-3xl">
            prediction model accuracy lab
          </h1>
          <p className="mt-1 text-xs text-neutral-400">
            Zero-leakage Walk-Forward Validation · Target (+{signal.triple_barrier.upper_atr_mult} ATR / -{signal.triple_barrier.lower_atr_mult} ATR, {signal.triple_barrier.horizon_bars}-bar horizon)
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRetrainModel()}
          disabled={isRetraining}
          className="cred-btn-primary inline-flex items-center gap-2 rounded-[2px] px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRetraining ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{isRetraining ? 'Retraining...' : 'Retrain Model'}</span>
        </button>
      </div>

      {/* Out-of-Sample Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-[2px] border border-white/10 bg-[#121212] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">OOS Brier Score</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-white">
            {vm.brierScore.toFixed(4)}
          </div>
          <div className="mt-0.5 text-[11px] text-neutral-500">Lower is better (&lt;0.25)</div>
        </div>

        <div className="rounded-[2px] border border-white/10 bg-[#121212] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">OOS ROC-AUC</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-white">
            {vm.rocAuc.toFixed(4)}
          </div>
          <div className="mt-0.5 text-[11px] text-neutral-500">Across {vm.totalTestSamples} test bars</div>
        </div>

        <div className="rounded-[2px] border border-white/10 bg-[#121212] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">Precision (&gt;60%)</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-[#E5C27D]">
            {vm.precisionAt60 !== null ? `${(vm.precisionAt60 * 100).toFixed(1)}%` : 'N/A'}
          </div>
          <div className="mt-0.5 text-[11px] text-neutral-500">
            {vm.highConfidenceCount} high-conviction calls
          </div>
        </div>

        <div className="rounded-[2px] border border-white/10 bg-[#121212] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">Base Hit Rate</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-white">
            {(vm.positiveLabelRate * 100).toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] text-neutral-500">Historical target hit rate</div>
        </div>

        <div className="rounded-[2px] border border-white/10 bg-[#121212] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">Purge Gap</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-white">
            {vm.purgeGapBars} bars
          </div>
          <div className="mt-0.5 text-[11px] text-neutral-500">Prevents data leakage</div>
        </div>
      </div>

      {/* Walk-Forward Fold Audit Table */}
      <section
        aria-labelledby="wf-folds-heading"
        className="rounded-[2px] border border-white/10 bg-[#121212]"
      >
        <div className="border-b border-white/10 px-5 py-3.5">
          <h2 id="wf-folds-heading" className="font-display text-sm font-semibold text-white">
            Expanding-Window Walk-Forward Folds
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-neutral-500">
                <th scope="col" className="px-5 py-2.5 font-medium">Fold</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Train Window</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Test Window</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Train / Test N</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Brier</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">ROC-AUC</th>
                <th scope="col" className="px-5 py-2.5 text-right font-medium">Precision ≥60%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {vm.folds.map((f) => (
                <tr key={f.fold} className="hover:bg-white/[0.03]">
                  <td className="px-5 py-2.5 font-mono font-semibold text-[#E5C27D]">
                    Fold {f.fold}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-neutral-400">
                    {f.trainStart} → {f.trainEnd}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-white">
                    {f.testStart} → {f.testEnd}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-neutral-400">
                    {f.trainSamples} / {f.testSamples}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-white">
                    {f.brierScore.toFixed(4)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-white">
                    {f.rocAuc.toFixed(4)}
                  </td>
                  <td className="px-5 py-2.5 text-right font-mono text-white">
                    {f.precisionAt60 !== null ? `${(f.precisionAt60 * 100).toFixed(1)}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Column Split: Feature Inspector & Signal Logs */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section
          aria-labelledby="features-table-heading"
          className="rounded-[2px] border border-white/10 bg-[#121212]"
        >
          <div className="border-b border-white/10 px-5 py-3.5">
            <h2 id="features-table-heading" className="font-display text-sm font-semibold text-white">
              Latest Technical Indicators ({signal.ticker})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-neutral-500">
                  <th scope="col" className="px-5 py-2 font-medium">Indicator</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Value</th>
                  <th scope="col" className="px-5 py-2 font-medium">Meaning</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {featureRows.map((row) => (
                  <tr key={row.key}>
                    <td className="px-5 py-2 font-medium text-neutral-200">{row.label}</td>
                    <td className="px-4 py-2 text-right font-mono text-white">{row.value}</td>
                    <td className="px-5 py-2 text-[11px] text-neutral-500">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section
          aria-labelledby="signal-logs-heading"
          className="rounded-[2px] border border-white/10 bg-[#121212]"
        >
          <div className="border-b border-white/10 px-5 py-3.5">
            <h2 id="signal-logs-heading" className="font-display text-sm font-semibold text-white">
              Past Forecast History Log
            </h2>
          </div>
          {signalLogs.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-neutral-500">
              No logged forecasts yet. Click Refresh Forecast or Retrain Model to append a snapshot.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-neutral-500">
                    <th scope="col" className="px-4 py-2 font-medium">Time (UTC)</th>
                    <th scope="col" className="px-3 py-2 font-medium">Ticker</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Up Odds</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Safe Sh</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">News</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {signalLogs.slice(0, 15).map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2 font-mono text-[11px] text-neutral-500">
                        {formatUtcTimestamp(log.created_at)}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-white">
                        {log.ticker}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-white">
                        {(log.ml_up_prob * 100).toFixed(1)}%
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-neutral-300">
                        {log.recommended_shares}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-neutral-400">
                        {log.rag_doc_count}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-medium ${
                          log.risk_approved ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {log.risk_approved ? 'Safe' : 'Blocked'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
