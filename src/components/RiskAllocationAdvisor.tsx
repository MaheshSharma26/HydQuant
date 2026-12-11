import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Newspaper,
  Scale,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type {
  InvestmentRiskGuidance,
  RiskEvaluationOutput,
  RiskSignalFactor,
} from '../shared/types';
import { formatCurrency } from '../utils/format';

interface RiskAllocationAdvisorProps {
  guidance: InvestmentRiskGuidance;
  riskEvaluation: RiskEvaluationOutput;
  availableCash: number;
}

function factorIcon(id: RiskSignalFactor['id']) {
  switch (id) {
    case 'ML_SIGNAL':
      return TrendingUp;
    case 'VOLATILITY_TREND':
      return Activity;
    case 'NEWS_CATALYST':
      return Newspaper;
  }
}

function statusLabel(status: RiskSignalFactor['status']): { text: string; className: string } {
  switch (status) {
    case 'FAVORABLE':
      return { text: 'Favorable', className: 'text-emerald-400' };
    case 'RISK_ALERT':
      return { text: 'Risk Alert', className: 'text-rose-400' };
    case 'CAUTION':
      return { text: 'Caution', className: 'text-[#E5C27D]' };
    default:
      return { text: 'Neutral', className: 'text-neutral-400' };
  }
}

export function RiskAllocationAdvisor({
  guidance,
  riskEvaluation,
  availableCash,
}: RiskAllocationAdvisorProps) {
  const defaultBudget =
    guidance.currency === 'INR'
      ? Math.min(Math.max(10000, Math.round(availableCash)), 25000)
      : Math.min(Math.max(500, Math.round(availableCash)), 2000);

  const [plannedInput, setPlannedInput] = useState<string>(String(defaultBudget));

  useEffect(() => {
    const nextDefault =
      guidance.currency === 'INR'
        ? Math.min(Math.max(10000, Math.round(availableCash)), 25000)
        : Math.min(Math.max(500, Math.round(availableCash)), 2000);
    setPlannedInput(String(nextDefault));
  }, [guidance.currency, guidance.ticker, availableCash]);

  const parsedBudget = Math.max(0, Number(plannedInput) || 0);
  const highRiskAmount = Math.round((parsedBudget * guidance.high_risk_allocation_pct) / 100);
  const lowRiskAmount = Math.max(0, parsedBudget - highRiskAmount);
  const estShares =
    riskEvaluation.estimated_fill_price > 0 && highRiskAmount > 0
      ? Math.floor(highRiskAmount / riskEvaluation.estimated_fill_price)
      : 0;

  const TierIcon =
    guidance.recommended_tier === 'HIGH_RISK_AGGRESSIVE'
      ? TrendingUp
      : guidance.recommended_tier === 'MODERATE_BALANCED'
        ? Scale
        : guidance.recommended_tier === 'LOW_RISK_DEFENSIVE'
          ? AlertTriangle
          : ShieldAlert;

  return (
    <section
      aria-labelledby="risk-advisor-heading"
      className="overflow-hidden rounded-[2px] border border-white/10 bg-[#121212]"
    >
      {/* Top Verdict Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 bg-[#161616] px-4 py-4 sm:px-5">
        <div className="min-w-0 max-w-3xl">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E5C27D]">
            <TierIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>How Much to Invest · High Risk vs. Safe Reserve</span>
          </div>
          <h2
            id="risk-advisor-heading"
            className="mt-1.5 font-display text-base font-bold text-white sm:text-lg"
          >
            {guidance.decision_headline}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-neutral-400 sm:text-sm">
            {guidance.action_summary}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-5 font-mono">
          <div>
            <div className="text-[10px] uppercase tracking-[0.12em] text-neutral-500">
              Opportunity
            </div>
            <div className="text-lg font-bold text-white">
              {guidance.composite_opportunity_score}
              <span className="text-xs font-normal text-neutral-500">/100</span>
            </div>
          </div>
          <div className="h-8 w-px bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-[10px] uppercase tracking-[0.12em] text-neutral-500">
              Risk Score
            </div>
            <div
              className={`text-lg font-bold ${
                guidance.stock_risk_score >= 65
                  ? 'text-rose-400'
                  : guidance.stock_risk_score >= 45
                    ? 'text-[#E5C27D]'
                    : 'text-emerald-400'
              }`}
            >
              {guidance.stock_risk_score}
              <span className="text-xs font-normal text-neutral-500">/100</span>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
              <span className="text-[#E5C27D]">
                Invest in {guidance.ticker}:{' '}
                <span className="font-mono">{guidance.high_risk_allocation_pct}%</span>
              </span>
              <span className="text-emerald-400">
                Keep Safe in Cash:{' '}
                <span className="font-mono">{guidance.low_risk_allocation_pct}%</span>
              </span>
            </div>

            <div
              className="flex h-2.5 w-full overflow-hidden bg-white/10"
              role="img"
              aria-label={`Recommended split: ${guidance.high_risk_allocation_pct} percent high-risk equity and ${guidance.low_risk_allocation_pct} percent low-risk reserve`}
            >
              {guidance.high_risk_allocation_pct > 0 && (
                <div
                  className="bg-[#E5C27D] transition-all duration-300"
                  style={{ width: `${guidance.high_risk_allocation_pct}%` }}
                />
              )}
              {guidance.low_risk_allocation_pct > 0 && (
                <div
                  className="bg-emerald-500 transition-all duration-300"
                  style={{ width: `${guidance.low_risk_allocation_pct}%` }}
                />
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-[2px] border border-white/10 bg-[#0A0A0A] p-3.5">
                <div className="text-xs font-semibold text-white">
                  If You Take Higher Risk
                </div>
                <p className="mt-1 text-xs leading-relaxed text-neutral-400">
                  {guidance.suitability.for_high_risk_investor}
                </p>
              </div>
              <div className="rounded-[2px] border border-white/10 bg-[#0A0A0A] p-3.5">
                <div className="text-xs font-semibold text-emerald-400">
                  If You Prefer Low Risk
                </div>
                <p className="mt-1 text-xs leading-relaxed text-neutral-400">
                  {guidance.suitability.for_low_risk_investor}
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Budget Split Calculator */}
          <div className="rounded-[2px] border border-white/15 bg-[#0A0A0A] p-4 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="planned-investment-input"
                className="text-xs font-semibold text-white"
              >
                Test Your Budget Split
              </label>
              <button
                type="button"
                onClick={() => setPlannedInput(String(Math.round(availableCash)))}
                className="text-[11px] font-semibold text-[#E5C27D] hover:underline"
              >
                Use Paper Cash
              </button>
            </div>

            <div className="relative mt-2">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs font-semibold text-neutral-500">
                {guidance.currency === 'INR' ? '₹' : '$'}
              </span>
              <input
                id="planned-investment-input"
                type="number"
                min={0}
                step={guidance.currency === 'INR' ? 1000 : 100}
                value={plannedInput}
                onChange={(e) => setPlannedInput(e.target.value)}
                className="min-h-[40px] w-full rounded-[2px] border border-white/15 bg-[#121212] py-1.5 pr-3 pl-7 font-mono text-sm font-semibold text-white focus:border-[#E5C27D] focus:outline-none"
              />
            </div>

            <div className="mt-3 space-y-1.5 border-t border-white/10 pt-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-neutral-400">Put in {guidance.ticker}</span>
                <span className="font-mono font-bold text-white">
                  {formatCurrency(highRiskAmount, guidance.currency)}
                  {estShares > 0 ? ` (~${estShares} sh)` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-neutral-400">Keep in Safe Cash</span>
                <span className="font-mono font-bold text-emerald-400">
                  {formatCurrency(lowRiskAmount, guidance.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-neutral-500">
                <span>Auto Stop-Loss Floor</span>
                <span className="font-mono text-rose-400">
                  {formatCurrency(riskEvaluation.stop_loss, guidance.currency)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 3 Transparent Evidence Factors */}
        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/10 pt-4 md:grid-cols-3">
          {guidance.factors.map((factor) => {
            const Icon = factorIcon(factor.id);
            const st = statusLabel(factor.status);
            return (
              <div
                key={factor.id}
                className="rounded-[2px] border border-white/10 bg-[#0A0A0A] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Icon className="h-3.5 w-3.5 text-[#E5C27D]" aria-hidden="true" />
                    <span>{factor.label}</span>
                  </div>
                  <span className={`font-mono text-[11px] font-semibold ${st.className}`}>
                    {st.text}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-400">
                  {factor.summary}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex items-center gap-1.5 text-[11px] text-neutral-500">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#E5C27D]" aria-hidden="true" />
          <span>{guidance.disclaimer}</span>
        </div>
      </div>
    </section>
  );
}
