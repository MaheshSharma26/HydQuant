import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, HelpCircle, Minus } from 'lucide-react';
import type { PriceForecastSummary } from '../shared/types';
import { formatCurrency, formatPercent } from '../utils/format';

interface PriceForecastCardProps {
  forecast: PriceForecastSummary;
  livePrice?: number;
  currency: 'USD' | 'INR';
  paperCashBalance: number;
  market: string;
}

export function PriceForecastCard({
  forecast,
  livePrice,
  currency,
  paperCashBalance,
  market,
}: PriceForecastCardProps) {
  const [showPaperGuide, setShowPaperGuide] = useState(false);

  const displayCurrent = livePrice ?? forecast.current_price;
  const movePct =
    displayCurrent > 0
      ? ((forecast.estimated_target_price - displayCurrent) / displayCurrent) * 100
      : forecast.expected_move_pct;

  const isUp = movePct >= 0.35;
  const isDown = movePct <= -0.35;

  const verdictTone =
    forecast.plain_verdict === 'BUY_SETUP'
      ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-300'
      : forecast.plain_verdict === 'AVOID'
        ? 'border-rose-500/40 bg-rose-950/35 text-rose-300'
        : 'border-[#E5C27D]/40 bg-[#1B1710] text-[#E5C27D]';

  // Range bar positioning from bearFloorPrice (0%) to bullCasePrice (100%)
  const span = Math.max(0.01, forecast.bull_case_price - forecast.bear_floor_price);
  const clampPct = (v: number) => Math.min(98, Math.max(2, v));
  const currentPos = clampPct(((displayCurrent - forecast.bear_floor_price) / span) * 100);
  const targetPos = clampPct(
    ((forecast.estimated_target_price - forecast.bear_floor_price) / span) * 100
  );

  return (
    <section
      aria-labelledby="price-forecast-heading"
      className="relative overflow-hidden rounded-[2px] border border-[#E5C27D]/35 bg-[#121212] p-5 sm:p-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E5C27D]/70 to-transparent"
      />

      {/* Top Row: Title + Plain Verdict + Paper Trading Explainer Toggle */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E5C27D]">
            AI Price Prediction · {forecast.horizon_label}
          </p>
          <h1
            id="price-forecast-heading"
            className="mt-1 font-editorial text-2xl font-bold tracking-tight text-white sm:text-3xl"
          >
            {forecast.ticker} estimated target price
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center rounded-[2px] border px-3 py-1.5 font-mono text-xs font-bold uppercase tracking-[0.1em] ${verdictTone}`}
          >
            {forecast.verdict_label}
          </span>
          <button
            type="button"
            onClick={() => setShowPaperGuide((v) => !v)}
            aria-expanded={showPaperGuide}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] border border-white/15 bg-[#0A0A0A] px-3 py-1 text-xs font-medium text-neutral-300 hover:border-white/40 hover:text-white transition-colors"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#E5C27D]" aria-hidden="true" />
            <span>What is Paper Trading?</span>
          </button>
        </div>
      </div>

      {/* Collapsible Plain-English Paper Trading Guide */}
      {showPaperGuide && (
        <div className="mt-4 rounded-[2px] border border-white/10 bg-[#0A0A0A] p-4 text-xs leading-relaxed text-neutral-300">
          <p>
            <strong className="text-white">Paper trading</strong> lets you practice buying and
            selling stocks using{' '}
            <strong className="text-[#E5C27D]">
              virtual money ({formatCurrency(paperCashBalance, currency)} currently available on your{' '}
              {market} desk)
            </strong>{' '}
            at real live market prices. Use this prediction card to see the estimated target price
            and stop-loss, then place a simulated order below to test the idea with{' '}
            <strong className="text-white">₹0 / $0 real money at risk</strong>.
          </p>
        </div>
      )}

      {/* 4 Core Price Forecast Numbers */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-[2px] border border-white/10 bg-[#0A0A0A] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
            Current Price
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-neutral-100 sm:text-2xl">
            {formatCurrency(displayCurrent, currency)}
          </div>
          <div className="mt-1 text-[11px] text-neutral-500">Live market price now</div>
        </div>

        <div className="rounded-[2px] border border-[#E5C27D]/40 bg-[#17140E] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E5C27D]">
            Estimated Target
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-2 font-mono">
            <span className="text-xl font-bold text-white sm:text-2xl">
              {formatCurrency(forecast.estimated_target_price, currency)}
            </span>
          </div>
          <div
            className={`mt-1 inline-flex items-center gap-1 font-mono text-xs font-semibold ${
              isUp ? 'text-emerald-400' : isDown ? 'text-rose-400' : 'text-neutral-300'
            }`}
          >
            {isUp ? (
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : isDown ? (
              <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{formatPercent(movePct, 2, true)} projected</span>
          </div>
        </div>

        <div className="rounded-[2px] border border-white/10 bg-[#0A0A0A] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
            Safe Stop-Loss Floor
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-rose-400 sm:text-2xl">
            {formatCurrency(forecast.bear_floor_price, currency)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-neutral-500">
            {formatPercent(forecast.bear_downside_pct, 1, true)} exit limit
          </div>
        </div>

        <div className="rounded-[2px] border border-white/10 bg-[#0A0A0A] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
            Chance of Going Up
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-emerald-400 sm:text-2xl">
            {forecast.up_probability_pct.toFixed(1)}%
          </div>
          <div className="mt-1 font-mono text-[11px] text-neutral-500">
            Bull ceiling {formatCurrency(forecast.bull_case_price, currency)}
          </div>
        </div>
      </div>

      {/* Visual Price Target Corridor */}
      <div className="mt-5 rounded-[2px] border border-white/10 bg-[#0A0A0A] p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-mono text-rose-400">
            Stop-Loss {formatCurrency(forecast.bear_floor_price, currency)}
          </span>
          <span className="text-neutral-400">
            Estimated Move Range ({forecast.horizon_label})
          </span>
          <span className="font-mono text-emerald-400">
            Bull Target {formatCurrency(forecast.bull_case_price, currency)}
          </span>
        </div>

        <div className="relative h-2 w-full bg-white/10">
          <div
            className={`absolute top-0 h-full ${isDown ? 'bg-rose-500/70' : 'bg-emerald-500/70'}`}
            style={{
              left: `${Math.min(currentPos, targetPos)}%`,
              width: `${Math.max(2, Math.abs(targetPos - currentPos))}%`,
            }}
          />
          <div
            title={`Current: ${formatCurrency(displayCurrent, currency)}`}
            className="absolute top-1/2 h-3.5 w-1 -translate-y-1/2 bg-white"
            style={{ left: `${currentPos}%` }}
          />
          <div
            title={`Estimated Target: ${formatCurrency(forecast.estimated_target_price, currency)}`}
            className="absolute top-1/2 h-4 w-1.5 -translate-y-1/2 bg-[#E5C27D]"
            style={{ left: `${targetPos}%` }}
          />
        </div>

        <p className="mt-3 text-xs leading-relaxed text-neutral-300">
          {forecast.plain_explanation}
        </p>
      </div>
    </section>
  );
}
