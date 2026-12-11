import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { PositionRecord, RiskEvaluationOutput, TradeSide } from '../shared/types';
import { formatCurrency } from '../utils/format';

interface RiskOrderTicketProps {
  ticker: string;
  initialRisk: RiskEvaluationOutput;
  openPosition?: PositionRecord;
  maxRiskPct: number;
  maxExposurePct: number;
  slippageBps: number;
  onExecuteTrade: (side: TradeSide, quantity: number) => Promise<void>;
  onPreviewRisk: (side: TradeSide, quantity: number) => Promise<RiskEvaluationOutput | null>;
}

export function RiskOrderTicket({
  ticker,
  initialRisk,
  openPosition,
  maxRiskPct,
  maxExposurePct,
  slippageBps,
  onExecuteTrade,
  onPreviewRisk,
}: RiskOrderTicketProps) {
  const [side, setSide] = useState<TradeSide>('BUY');
  const [sharesInput, setSharesInput] = useState<string>(
    String(Math.max(1, initialRisk.recommended_shares))
  );
  const [riskState, setRiskState] = useState<RiskEvaluationOutput>(initialRisk);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    setSide('BUY');
    setFeedback(null);
  }, [ticker]);

  useEffect(() => {
    setRiskState(initialRisk);
    setSharesInput(String(Math.max(0, initialRisk.recommended_shares)));
  }, [initialRisk]);

  const handleSideSwitch = async (nextSide: TradeSide) => {
    setSide(nextSide);
    setFeedback(null);
    const defaultQty =
      nextSide === 'SELL'
        ? Math.floor(openPosition?.quantity ?? 0)
        : Math.max(0, initialRisk.recommended_shares);
    setSharesInput(String(defaultQty));
    setIsEvaluating(true);
    try {
      const updated = await onPreviewRisk(nextSide, defaultQty);
      if (updated) setRiskState(updated);
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleSharesBlurOrRecalc = async (qtyVal: number) => {
    if (!Number.isFinite(qtyVal) || qtyVal < 0) return;
    setIsEvaluating(true);
    try {
      const updated = await onPreviewRisk(side, Math.floor(qtyVal));
      if (updated) setRiskState(updated);
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsedQty = Math.floor(Number(sharesInput));
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setFeedback({ type: 'error', message: 'Enter a positive whole number of shares.' });
      return;
    }

    setIsSubmitting(true);
    try {
      await onExecuteTrade(side, parsedQty);
      setFeedback({
        type: 'success',
        message: `Virtual paper ${side} recorded for ${parsedQty} ${ticker} (no real money spent).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Order execution rejected by Risk Engine.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const currency = riskState.currency;

  return (
    <section
      aria-labelledby="risk-ticket-heading"
      className="rounded-[2px] border border-white/10 bg-[#121212] p-4 sm:p-5"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2
            id="risk-ticket-heading"
            className="font-display text-sm font-semibold text-white"
          >
            Practice Paper Trade Ticket
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            Virtual money only · Max {maxRiskPct}% risk · {maxExposurePct}% portfolio cap
          </p>
        </div>
        <div
          className={`flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
            riskState.risk_approved ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {riskState.risk_approved ? (
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{riskState.risk_approved ? 'Safe Size' : 'Risk Blocked'}</span>
        </div>
      </div>

      {/* Buy / Sell Segmented Control */}
      <div
        role="group"
        aria-label="Order side"
        className="mb-4 grid grid-cols-2 gap-1 border border-white/15 bg-[#0A0A0A] p-1"
      >
        <button
          type="button"
          onClick={() => void handleSideSwitch('BUY')}
          className={`rounded-[2px] py-1.5 text-xs font-bold uppercase tracking-[0.08em] transition-colors ${
            side === 'BUY'
              ? 'bg-emerald-500 text-[#0A0A0A]'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          Paper Buy
        </button>
        <button
          type="button"
          onClick={() => void handleSideSwitch('SELL')}
          className={`rounded-[2px] py-1.5 text-xs font-bold uppercase tracking-[0.08em] transition-colors ${
            side === 'SELL'
              ? 'bg-rose-500 text-white'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          Paper Sell {openPosition ? `(${openPosition.quantity})` : ''}
        </button>
      </div>

      {/* Deterministic Price Levels */}
      <div className="mb-4 grid grid-cols-3 gap-3 border-b border-white/10 pb-4 text-xs">
        <div>
          <div className="text-neutral-500">Est. Fill ({slippageBps} bps)</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-white">
            {formatCurrency(riskState.estimated_fill_price, currency)}
          </div>
        </div>
        <div>
          <div className="text-neutral-500">Stop-Loss</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-rose-400">
            {formatCurrency(riskState.stop_loss, currency)}
          </div>
        </div>
        <div>
          <div className="text-neutral-500">Bull Target</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-400">
            {formatCurrency(riskState.take_profit, currency)}
          </div>
        </div>
      </div>

      {/* Share Sizing Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="order-shares-input"
              className="text-xs font-medium text-neutral-300"
            >
              Quantity (Shares)
            </label>
            <button
              type="button"
              onClick={() => {
                const rec = riskState.recommended_shares;
                setSharesInput(String(rec));
                void handleSharesBlurOrRecalc(rec);
              }}
              className="font-mono text-[11px] font-semibold text-[#E5C27D] hover:underline"
            >
              Use Safe Size: {riskState.recommended_shares} sh
            </button>
          </div>
          <div className="flex gap-2">
            <input
              id="order-shares-input"
              type="number"
              min={0}
              step={1}
              value={sharesInput}
              onChange={(e) => setSharesInput(e.target.value)}
              onBlur={() => void handleSharesBlurOrRecalc(Number(sharesInput))}
              className="w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] px-3 py-2 font-mono text-sm text-white focus:border-[#E5C27D] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleSharesBlurOrRecalc(Number(sharesInput))}
              disabled={isEvaluating}
              className="rounded-[2px] border border-white/15 bg-[#171717] px-3 py-2 text-xs font-semibold text-neutral-200 hover:border-white/40 hover:text-white whitespace-nowrap shrink-0"
            >
              {isEvaluating ? 'Checking...' : 'Check Risk'}
            </button>
          </div>
        </div>

        {/* Accounting Breakdown */}
        <dl className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <dt className="text-neutral-500">Order Value (Virtual)</dt>
            <dd className="font-mono font-medium text-white">
              {formatCurrency(riskState.position_value, currency)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-neutral-500">Simulated Slippage + Fee</dt>
            <dd className="font-mono text-neutral-400">
              {formatCurrency(riskState.estimated_slippage_cost, currency)} +{' '}
              {formatCurrency(riskState.estimated_fees, currency)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-neutral-500">Max Loss to Stop-Loss</dt>
            <dd
              className={`font-mono font-medium ${
                riskState.trade_risk_pct > maxRiskPct + 0.05
                  ? 'text-rose-400'
                  : 'text-white'
              }`}
            >
              {formatCurrency(riskState.trade_risk_dollars, currency)} ({riskState.trade_risk_pct.toFixed(2)}% / {maxRiskPct}%)
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-neutral-500">Portfolio Used · Reward/Risk</dt>
            <dd
              className={`font-mono font-medium ${
                riskState.post_trade_exposure_pct > maxExposurePct + 0.05
                  ? 'text-rose-400'
                  : 'text-white'
              }`}
            >
              {riskState.post_trade_exposure_pct.toFixed(1)}% / {maxExposurePct}% · {riskState.risk_reward_ratio.toFixed(2)}x
            </dd>
          </div>
        </dl>

        {riskState.rejection_reasons.length > 0 && (
          <div
            role="alert"
            className="rounded-[2px] border border-rose-500/40 bg-rose-950/35 p-3 text-xs text-rose-200"
          >
            <div className="mb-1 font-semibold text-rose-300">Risk Guardrail Blocked Order</div>
            <ul className="list-disc space-y-1 pl-4">
              {riskState.rejection_reasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </div>
        )}

        {riskState.warnings.length > 0 && (
          <div className="rounded-[2px] border border-[#E5C27D]/35 bg-[#1B1710] p-3 text-xs text-[#E5C27D]">
            <div className="mb-1 flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Trade Caution</span>
            </div>
            <ul className="list-disc space-y-1 pl-4 text-neutral-300">
              {riskState.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`rounded-[2px] border p-3 text-xs ${
              feedback.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                : 'border-rose-500/40 bg-rose-950/35 text-rose-200'
            }`}
          >
            {feedback.message}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || !riskState.risk_approved}
          className={`min-h-[44px] w-full rounded-[2px] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.12em] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
            side === 'BUY'
              ? 'cred-btn-primary'
              : 'border border-rose-500 bg-rose-600 text-white hover:bg-rose-500'
          }`}
        >
          {isSubmitting
            ? 'Recording Paper Fill...'
            : side === 'BUY'
              ? `Place Paper Buy · ${ticker}`
              : `Place Paper Sell · ${ticker}`}
        </button>
      </form>
    </section>
  );
}
