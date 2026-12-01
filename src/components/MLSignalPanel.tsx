import type { MLSignalOutput } from '../shared/types';
import { formatCurrency } from '../utils/format';

interface MLSignalPanelProps {
  signal: MLSignalOutput;
  currency: 'USD' | 'INR';
  onOpenModelLab: () => void;
}

export function MLSignalPanel({ signal, currency, onOpenModelLab }: MLSignalPanelProps) {
  const upPct = signal.up_probability * 100;
  const maxAbsImpact = Math.max(
    0.02,
    ...signal.top_shap_drivers.map((d) => Math.abs(d.impact))
  );

  const biasColor =
    signal.signal_bias === 'BULLISH'
      ? 'text-emerald-700 dark:text-emerald-400'
      : signal.signal_bias === 'BEARISH'
        ? 'text-rose-700 dark:text-rose-400'
        : 'text-slate-700 dark:text-slate-300';

  const volColor =
    signal.volatility_regime === 'elevated'
      ? 'text-amber-700 dark:text-amber-400'
      : signal.volatility_regime === 'low'
        ? 'text-blue-700 dark:text-blue-400'
        : 'text-slate-700 dark:text-slate-300';

  return (
    <section
      aria-labelledby="ml-signal-heading"
      className="rounded-lg border border-amber-200/90 bg-white p-4 sm:p-5 dark:border-blue-900/60 dark:bg-[#111B33]"
    >
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <div>
          <h2
            id="ml-signal-heading"
            className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Quantitative ML Signal
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Calibrated Triple-Barrier ({signal.triple_barrier.horizon_bars}-bar horizon) · Walk-Forward GBDT
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenModelLab}
          className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400 whitespace-nowrap shrink-0"
        >
          Inspect Folds
        </button>
      </div>

      {/* Calibrated Probability Headline & Bar */}
      <div className="mb-5 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Calibrated Upper-Barrier Probability
            </div>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-mono text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                {upPct.toFixed(1)}%
              </span>
              <span className={`text-xs font-semibold ${biasColor}`}>
                {signal.signal_bias}
              </span>
            </div>
          </div>
          <div className="text-right font-mono text-xs text-slate-600 dark:text-slate-300">
            <div>
              ATR(14): <span className="font-medium text-slate-900 dark:text-white">{formatCurrency(signal.atr_14, currency)}</span>
            </div>
            <div className="mt-0.5 text-slate-500 dark:text-slate-400">
              {(signal.atr_pct * 100).toFixed(2)}% of price ·{' '}
              <span className={`font-sans font-medium capitalize ${volColor}`}>
                {signal.volatility_regime} vol
              </span>
            </div>
          </div>
        </div>

        {/* Probability meter */}
        <div className="mt-3">
          <div className="relative h-2 w-full overflow-hidden rounded-sm bg-slate-100 dark:bg-slate-800">
            <div
              className="absolute inset-y-0 left-1/2 w-px bg-slate-400 dark:bg-slate-600"
              aria-hidden="true"
            />
            <div
              className={`h-full transition-all duration-300 ${
                signal.signal_bias === 'BULLISH'
                  ? 'bg-emerald-600 dark:bg-emerald-500'
                  : signal.signal_bias === 'BEARISH'
                    ? 'bg-rose-600 dark:bg-rose-500'
                    : 'bg-slate-500 dark:bg-slate-400'
              }`}
              style={{ width: `${Math.max(4, Math.min(100, upPct))}%` }}
            />
          </div>
          <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-400 dark:text-slate-500">
            <span>0% Bearish</span>
            <span>50% Neutral</span>
            <span>100% Bullish</span>
          </div>
        </div>
      </div>

      {/* Top SHAP Feature Drivers */}
      <div className="mb-4">
        <div className="mb-2.5 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-200">
            Top SHAP Feature Drivers
          </span>
          <span className="text-slate-400 dark:text-slate-500">Marginal Prob. Impact</span>
        </div>
        <div className="space-y-2.5">
          {signal.top_shap_drivers.map((driver) => {
            const positive = driver.impact >= 0;
            const widthPct = Math.min(100, (Math.abs(driver.impact) / maxAbsImpact) * 100);
            return (
              <div key={driver.feature} className="grid grid-cols-12 items-center gap-2 text-xs">
                <div className="col-span-5 truncate" title={`${driver.label} (${driver.feature})`}>
                  <div className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {driver.label}
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                    {driver.feature} = {driver.featureValue.toFixed(3)}
                  </div>
                </div>
                <div className="col-span-5 flex items-center">
                  <div className="relative flex h-2 w-full items-center bg-slate-100 dark:bg-slate-800">
                    <div className="absolute left-1/2 h-3 w-px bg-slate-300 dark:bg-slate-600" />
                    {positive ? (
                      <div
                        className="absolute left-1/2 h-2 bg-emerald-600 dark:bg-emerald-500"
                        style={{ width: `${widthPct / 2}%` }}
                      />
                    ) : (
                      <div
                        className="absolute right-1/2 h-2 bg-rose-600 dark:bg-rose-500"
                        style={{ width: `${widthPct / 2}%` }}
                      />
                    )}
                  </div>
                </div>
                <div
                  className={`col-span-2 text-right font-mono text-xs font-medium ${
                    positive
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {driver.impactFormatted}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Out-of-Sample Walk-Forward Validation Strip */}
      <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3.5 text-xs dark:border-slate-800">
        <div>
          <div className="text-slate-500 dark:text-slate-400">OOS Brier</div>
          <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
            {signal.validation_metrics.brierScore.toFixed(3)}
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-slate-400">OOS ROC-AUC</div>
          <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
            {signal.validation_metrics.rocAuc.toFixed(3)}
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-slate-400">Precision ≥0.60</div>
          <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
            {signal.validation_metrics.precisionAt60 !== null
              ? `${(signal.validation_metrics.precisionAt60 * 100).toFixed(1)}%`
              : 'N/A'}
          </div>
        </div>
      </div>
    </section>
  );
}
