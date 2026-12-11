import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type { ActionableTipItem, TradingTipsSummary } from '../shared/types';

interface TradingTipsPanelProps {
  tipsSummary: TradingTipsSummary;
}

const VERDICT_META: Record<
  TradingTipsSummary['verdict'],
  { labelClass: string; icon: 'positive' | 'caution' | 'alert' }
> = {
  ACTIONABLE_LONG: { labelClass: 'text-emerald-400', icon: 'positive' },
  WAIT_PULLBACK: { labelClass: 'text-[#E5C27D]', icon: 'caution' },
  HOLD_MONITOR: { labelClass: 'text-neutral-300', icon: 'caution' },
  AVOID_OR_BLOCKED: { labelClass: 'text-rose-400', icon: 'alert' },
};

const CATEGORY_LABELS: Record<ActionableTipItem['category'], string> = {
  ENTRY_TIMING: 'Entry Timing',
  RISK_MANAGEMENT: 'Risk Guardrail',
  NEWS_CATALYST: 'News Impact',
  TECHNICAL: 'Price Trend',
};

const SEVERITY_META: Record<
  ActionableTipItem['severity'],
  { label: string; textClass: string }
> = {
  POSITIVE: { label: 'Constructive', textClass: 'text-emerald-400' },
  CAUTION: { label: 'Caution', textClass: 'text-[#E5C27D]' },
  ALERT: { label: 'Alert', textClass: 'text-rose-400' },
};

export function TradingTipsPanel({ tipsSummary }: TradingTipsPanelProps) {
  const verdictMeta = VERDICT_META[tipsSummary.verdict];

  return (
    <section
      aria-labelledby="trading-tips-heading"
      className="rounded-[2px] border border-white/10 bg-[#121212] p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3.5">
        <div>
          <h2
            id="trading-tips-heading"
            className="font-display text-sm font-semibold text-white"
          >
            Pre-Trade Checklist &amp; Plain Tips · {tipsSummary.ticker}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-neutral-400">
            {tipsSummary.summary}
          </p>
        </div>

        <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${verdictMeta.labelClass}`}>
          {verdictMeta.icon === 'positive' && (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          {verdictMeta.icon === 'caution' && (
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          {verdictMeta.icon === 'alert' && (
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{tipsSummary.verdict_label}</span>
        </div>
      </div>

      <ul className="divide-y divide-white/10">
        {tipsSummary.tips.map((tip) => {
          const sev = SEVERITY_META[tip.severity];
          return (
            <li key={tip.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px]">
                <div className="flex items-center gap-2 text-neutral-500">
                  <span className="font-medium text-neutral-300">
                    {CATEGORY_LABELS[tip.category]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`inline-flex items-center gap-1 font-semibold ${sev.textClass}`}>
                    {tip.severity === 'ALERT' && (
                      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    {sev.label}
                  </span>
                </div>
              </div>
              <h3 className="mt-1 text-xs font-semibold text-white sm:text-sm">
                {tip.headline}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-neutral-400">
                {tip.detail}
              </p>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-neutral-500">
        {tipsSummary.disclaimer}
      </p>
    </section>
  );
}
