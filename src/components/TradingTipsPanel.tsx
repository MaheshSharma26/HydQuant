import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type { ActionableTipItem, TradingTipsSummary } from '../shared/types';

interface TradingTipsPanelProps {
  tipsSummary: TradingTipsSummary;
}

const VERDICT_META: Record<
  TradingTipsSummary['verdict'],
  { labelClass: string; icon: 'positive' | 'caution' | 'alert' }
> = {
  ACTIONABLE_LONG: {
    labelClass: 'text-emerald-700 dark:text-emerald-400',
    icon: 'positive',
  },
  WAIT_PULLBACK: {
    labelClass: 'text-amber-700 dark:text-amber-400',
    icon: 'caution',
  },
  HOLD_MONITOR: {
    labelClass: 'text-slate-700 dark:text-slate-300',
    icon: 'caution',
  },
  AVOID_OR_BLOCKED: {
    labelClass: 'text-rose-700 dark:text-rose-400',
    icon: 'alert',
  },
};

const CATEGORY_LABELS: Record<ActionableTipItem['category'], string> = {
  ENTRY_TIMING: 'Entry Timing',
  RISK_MANAGEMENT: 'Risk Guardrail',
  NEWS_CATALYST: 'News Impact',
  TECHNICAL: 'Technical Regime',
};

const SEVERITY_META: Record<
  ActionableTipItem['severity'],
  { label: string; textClass: string }
> = {
  POSITIVE: {
    label: 'Constructive',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
  CAUTION: {
    label: 'Caution',
    textClass: 'text-amber-700 dark:text-amber-400',
  },
  ALERT: {
    label: 'Alert',
    textClass: 'text-rose-700 dark:text-rose-400',
  },
};

export function TradingTipsPanel({ tipsSummary }: TradingTipsPanelProps) {
  const verdictMeta = VERDICT_META[tipsSummary.verdict];

  return (
    <section
      aria-labelledby="trading-tips-heading"
      className="rounded-lg border border-amber-200/90 bg-white p-4 sm:p-5 dark:border-blue-900/60 dark:bg-[#111B33]"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
        <div>
          <h2
            id="trading-tips-heading"
            className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Actionable Trading Tips &amp; Checklist · {tipsSummary.ticker}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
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

      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {tipsSummary.tips.map((tip) => {
          const sev = SEVERITY_META[tip.severity];
          return (
            <li key={tip.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px]">
                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {CATEGORY_LABELS[tip.category]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`inline-flex items-center gap-1 font-medium ${sev.textClass}`}>
                    {tip.severity === 'ALERT' && (
                      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    {sev.label}
                  </span>
                </div>
              </div>
              <h3 className="mt-1 text-xs font-semibold text-slate-900 sm:text-sm dark:text-slate-100">
                {tip.headline}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {tip.detail}
              </p>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
        {tipsSummary.disclaimer}
      </p>
    </section>
  );
}
