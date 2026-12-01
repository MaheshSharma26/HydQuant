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
      return { text: 'Favorable', className: 'text-emerald-700' };
    case 'RISK_ALERT':
      return { text: 'Risk Alert', className: 'text-rose-700' };
    case 'CAUTION':
      return { text: 'Caution', className: 'text-amber-700' };
    default:
      return { text: 'Neutral', className: 'text-slate-600' };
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

  const tierTone = (() => {
    switch (guidance.recommended_tier) {
      case 'HIGH_RISK_AGGRESSIVE':
        return {
          border: 'border-blue-300',
          headerBg: 'bg-blue-50/70',
          accentText: 'text-blue-800',
          Icon: TrendingUp,
        };
      case 'MODERATE_BALANCED':
        return {
          border: 'border-amber-300',
          headerBg: 'bg-amber-50/80',
          accentText: 'text-amber-800',
          Icon: Scale,
        };
      case 'LOW_RISK_DEFENSIVE':
        return {
          border: 'border-amber-300',
          headerBg: 'bg-amber-50/90',
          accentText: 'text-amber-900',
          Icon: AlertTriangle,
        };
      default:
        return {
          border: 'border-rose-200',
          headerBg: 'bg-rose-50/70',
          accentText: 'text-rose-800',
          Icon: ShieldAlert,
        };
    }
  })();

  const TierIcon = tierTone.Icon;

  return (
    <section
      aria-labelledby="risk-advisor-heading"
      className={`overflow-hidden rounded-lg border bg-white ${tierTone.border}`}
    >
      {/* Top Predictive Verdict Banner */}
      <div
        className={`flex flex-wrap items-start justify-between gap-4 border-b border-amber-200/80 px-4 py-4 sm:px-5 ${tierTone.headerBg}`}
      >
        <div className="min-w-0 max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-700">
            <TierIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Predictive Risk Allocation Advisor · High Risk vs. Low Risk</span>
          </div>
          <h2
            id="risk-advisor-heading"
            className="mt-1.5 font-display text-base font-bold text-blue-950 sm:text-lg"
          >
            {guidance.decision_headline}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-700 sm:text-sm">
            {guidance.action_summary}
          </p>
        </div>

        {/* Crisp Quantitative Scores */}
        <div className="flex shrink-0 items-center gap-5 font-mono">
          <div>
            <div className="text-[11px] text-slate-500">Opportunity</div>
            <div className="text-lg font-bold text-blue-950">
              {guidance.composite_opportunity_score}
              <span className="text-xs font-normal text-slate-500">/100</span>
            </div>
          </div>
          <div className="h-8 w-px bg-amber-200" aria-hidden="true" />
          <div>
            <div className="text-[11px] text-slate-500">Risk Index</div>
            <div
              className={`text-lg font-bold ${
                guidance.stock_risk_score >= 65
                  ? 'text-rose-700'
                  : guidance.stock_risk_score >= 45
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {guidance.stock_risk_score}
              <span className="text-xs font-normal text-slate-500">/100</span>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {/* Visual High-Risk vs. Low-Risk Allocation Split + Interactive Calculator */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
              <span className="text-blue-900">
                High-Risk Equity ({guidance.ticker}):{' '}
                <span className="font-mono">{guidance.high_risk_allocation_pct}%</span>
              </span>
              <span className="text-emerald-800">
                Low-Risk Reserve / Cash:{' '}
                <span className="font-mono">{guidance.low_risk_allocation_pct}%</span>
              </span>
            </div>

            <div
              className="flex h-3 w-full overflow-hidden rounded-md bg-slate-100"
              role="img"
              aria-label={`Recommended split: ${guidance.high_risk_allocation_pct} percent high-risk equity and ${guidance.low_risk_allocation_pct} percent low-risk reserve`}
            >
              {guidance.high_risk_allocation_pct > 0 && (
                <div
                  className="bg-blue-700 transition-all duration-300"
                  style={{ width: `${guidance.high_risk_allocation_pct}%` }}
                />
              )}
              {guidance.low_risk_allocation_pct > 0 && (
                <div
                  className="bg-emerald-600 transition-all duration-300"
                  style={{ width: `${guidance.low_risk_allocation_pct}%` }}
                />
              )}
            </div>

            {/* Dual Investor Profile Guidance */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-blue-200/80 bg-blue-50/40 p-3">
                <div className="text-xs font-semibold text-blue-950">
                  If You Prefer High Risk
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">
                  {guidance.suitability.for_high_risk_investor}
                </p>
              </div>
              <div className="rounded-md border border-emerald-200/80 bg-emerald-50/40 p-3">
                <div className="text-xs font-semibold text-emerald-900">
                  If You Prefer Low Risk
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">
                  {guidance.suitability.for_low_risk_investor}
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Allocation Calculator */}
          <div className="rounded-md border border-amber-200/90 bg-[#FFFDF4] p-3.5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="planned-investment-input"
                className="text-xs font-semibold text-blue-950"
              >
                Simulate Your Investment Split
              </label>
              <button
                type="button"
                onClick={() => setPlannedInput(String(Math.round(availableCash)))}
                className="text-[11px] font-semibold text-blue-700 hover:underline"
              >
                Use Paper Cash
              </button>
            </div>

            <div className="relative mt-2">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs font-semibold text-slate-500">
                {guidance.currency === 'INR' ? '₹' : '$'}
              </span>
              <input
                id="planned-investment-input"
                type="number"
                min={0}
                step={guidance.currency === 'INR' ? 1000 : 100}
                value={plannedInput}
                onChange={(e) => setPlannedInput(e.target.value)}
                className="min-h-[40px] w-full rounded-md border border-amber-300/90 bg-white py-1.5 pr-3 pl-7 font-mono text-sm font-semibold text-blue-950 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="mt-3 space-y-1.5 border-t border-amber-200/70 pt-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">
                  Deploy in {guidance.ticker} (High Risk)
                </span>
                <span className="font-mono font-bold text-blue-950">
                  {formatCurrency(highRiskAmount, guidance.currency)}
                  {estShares > 0 ? ` (~${estShares} sh)` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Keep in Low-Risk Safe Reserve</span>
                <span className="font-mono font-bold text-emerald-700">
                  {formatCurrency(lowRiskAmount, guidance.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Deterministic Stop-Loss Guardrail</span>
                <span className="font-mono">
                  {formatCurrency(riskEvaluation.stop_loss, guidance.currency)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 3 Transparent Predictive Evidence Factors */}
        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-amber-100 pt-4 md:grid-cols-3">
          {guidance.factors.map((factor) => {
            const Icon = factorIcon(factor.id);
            const st = statusLabel(factor.status);
            return (
              <div
                key={factor.id}
                className="rounded-md border border-amber-200/70 bg-white p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-950">
                    <Icon className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>{factor.label}</span>
                  </div>
                  <span className={`font-mono text-[11px] font-semibold ${st.className}`}>
                    {st.text}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  {factor.summary}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
          <span>{guidance.disclaimer}</span>
        </div>
      </div>
    </section>
  );
}
