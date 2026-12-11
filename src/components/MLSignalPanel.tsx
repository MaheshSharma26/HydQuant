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
      ? 'text-emerald-400'
      : signal.signal_bias === 'BEARISH'
        ? 'text-rose-400'
        : 'text-neutral-300';

  const volColor =
    signal.volatility_regime === 'elevated'
      ? 'text-[#E5C27D]'
      : signal.volatility_regime === 'low'
        ? 'text-emerald-400'
        : 'text-neutral-300';

  return (
    <section
      aria-labelledby="ml-signal-heading"
      className="rounded-[2px] border border-white/10 bg-[#121212] p-4 sm:p-5"
    >
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <div>
          <h2
            id="ml-signal-heading"
            className="font-display text-sm font-semibold text-white"
          >
            Why the Model Made This Prediction
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            Top signals driving the {signal.triple_barrier.horizon_bars}-bar price forecast
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenModelLab}
          className="text-xs font-semibold text-[#E5C27D] hover:underline whitespace-nowrap shrink-0"
        >
          View Model Accuracy
        </button>
      </div>

      {/* Calibrated Probability Headline & Bar */}
      <div className="mb-5 border-b border-white/10 pb-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
              Chance of Hitting Upper Target
            </div>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-mono text-3xl font-bold tracking-tight text-white">
                {upPct.toFixed(1)}%
              </span>
              <span className={`font-mono text-xs font-bold ${biasColor}`}>
                {signal.signal_bias}
              </span>
            </div>
          </div>
          <div className="text-right font-mono text-xs text-neutral-400">
            <div>
              Typical Swing (ATR):{' '}
              <span className="font-semibold text-white">
                {formatCurrency(signal.atr_14, currency)}
              </span>
            </div>
            <div className="mt-0.5 text-neutral-500">
              {(signal.atr_pct * 100).toFixed(2)}% daily move ·{' '}
              <span className={`font-sans font-medium capitalize ${volColor}`}>
                {signal.volatility_regime} volatility
              </span>
            </div>
          </div>
        </div>

        <div className="mt-3">
          <div className="relative h-2 w-full overflow-hidden bg-white/10">
            <div
              className="absolute inset-y-0 left-1/2 w-px bg-white/30"
              aria-hidden="true"
            />
            <div
              className={`h-full transition-all duration-300 ${
                signal.signal_bias === 'BULLISH'
                  ? 'bg-emerald-500'
                  : signal.signal_bias === 'BEARISH'
                    ? 'bg-rose-500'
                    : 'bg-neutral-400'
              }`}
              style={{ width: `${Math.max(4, Math.min(100, upPct))}%` }}
            />
          </div>
          <div className="mt-1 flex justify-between font-mono text-[11px] text-neutral-500">
            <span>0% Bearish</span>
            <span>50% Neutral</span>
            <span>100% Bullish</span>
          </div>
        </div>
      </div>

      {/* Top SHAP Feature Drivers */}
      <div className="mb-4">
        <div className="mb-2.5 flex items-center justify-between text-xs">
          <span className="font-semibold text-neutral-200">
            Key Drivers Behind the Forecast
          </span>
          <span className="text-neutral-500">Impact on Odds</span>
        </div>
        <div className="space-y-2.5">
          {signal.top_shap_drivers.map((driver) => {
            const positive = driver.impact >= 0;
            const widthPct = Math.min(100, (Math.abs(driver.impact) / maxAbsImpact) * 100);
            return (
              <div key={driver.feature} className="grid grid-cols-12 items-center gap-2 text-xs">
                <div className="col-span-5 truncate" title={`${driver.label} (${driver.feature})`}>
                  <div className="truncate font-medium text-neutral-200">{driver.label}</div>
                  <div className="font-mono text-[11px] text-neutral-500">
                    {driver.feature} = {driver.featureValue.toFixed(3)}
                  </div>
                </div>
                <div className="col-span-5 flex items-center">
                  <div className="relative flex h-2 w-full items-center bg-white/10">
                    <div className="absolute left-1/2 h-3 w-px bg-white/25" />
                    {positive ? (
                      <div
                        className="absolute left-1/2 h-2 bg-emerald-500"
                        style={{ width: `${widthPct / 2}%` }}
                      />
                    ) : (
                      <div
                        className="absolute right-1/2 h-2 bg-rose-500"
                        style={{ width: `${widthPct / 2}%` }}
                      />
                    )}
                  </div>
                </div>
                <div
                  className={`col-span-2 text-right font-mono text-xs font-medium ${
                    positive ? 'text-emerald-400' : 'text-rose-400'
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
      <div className="grid grid-cols-3 gap-3 border-t border-white/10 pt-3.5 text-xs">
        <div>
          <div className="text-neutral-500">OOS Brier</div>
          <div className="mt-0.5 font-mono font-semibold text-white">
            {signal.validation_metrics.brierScore.toFixed(3)}
          </div>
        </div>
        <div>
          <div className="text-neutral-500">OOS ROC-AUC</div>
          <div className="mt-0.5 font-mono font-semibold text-white">
            {signal.validation_metrics.rocAuc.toFixed(3)}
          </div>
        </div>
        <div>
          <div className="text-neutral-500">Precision ≥60%</div>
          <div className="mt-0.5 font-mono font-semibold text-white">
            {signal.validation_metrics.precisionAt60 !== null
              ? `${(signal.validation_metrics.precisionAt60 * 100).toFixed(1)}%`
              : 'N/A'}
          </div>
        </div>
      </div>
    </section>
  );
}
