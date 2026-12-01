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
        message: `Executed paper ${side} for ${parsedQty} ${ticker} (slippage & fees deducted in SQLite).`,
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
      className="rounded-lg border border-amber-200/90 bg-white p-4 sm:p-5"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2
            id="risk-ticket-heading"
            className="font-display text-sm font-semibold text-slate-900"
          >
            Deterministic Risk Engine &amp; Order Ticket
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Pre-LLM sizing · {maxRiskPct}% max risk · {maxExposurePct}% cap
          </p>
        </div>
        <div
          className={`flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
            riskState.risk_approved ? 'text-emerald-700' : 'text-rose-700'
          }`}
        >
          {riskState.risk_approved ? (
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{riskState.risk_approved ? 'Risk Approved' : 'Risk Blocked'}</span>
        </div>
      </div>

      {/* Buy / Sell Segmented Control */}
      <div
        role="group"
        aria-label="Order side"
        className="mb-4 grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1"
      >
        <button
          type="button"
          onClick={() => void handleSideSwitch('BUY')}
          className={`rounded py-1.5 text-xs font-semibold transition-colors ${
            side === 'BUY'
              ? 'bg-white text-emerald-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Paper Buy
        </button>
        <button
          type="button"
          onClick={() => void handleSideSwitch('SELL')}
          className={`rounded py-1.5 text-xs font-semibold transition-colors ${
            side === 'SELL'
              ? 'bg-white text-rose-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Paper Sell {openPosition ? `(${openPosition.quantity})` : ''}
        </button>
      </div>

      {/* Deterministic Price Levels */}
      <div className="mb-4 grid grid-cols-3 gap-3 border-b border-slate-100 pb-4 text-xs">
        <div>
          <div className="text-slate-500">Est. Fill ({slippageBps} bps)</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
            {formatCurrency(riskState.estimated_fill_price, currency)}
          </div>
        </div>
        <div>
          <div className="text-slate-500">ATR Stop-Loss</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-rose-700">
            {formatCurrency(riskState.stop_loss, currency)}
          </div>
        </div>
        <div>
          <div className="text-slate-500">ATR Take-Profit</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-700">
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
              className="text-xs font-medium text-slate-700"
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
              className="font-mono text-[11px] text-blue-700 hover:underline"
            >
              Use Max Safe: {riskState.recommended_shares} sh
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
              className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleSharesBlurOrRecalc(Number(sharesInput))}
              disabled={isEvaluating}
              className="rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {isEvaluating ? 'Checking...' : 'Check Risk'}
            </button>
          </div>
        </div>

        {/* Deterministic Accounting Breakdown */}
        <dl className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <dt className="text-slate-500">Order Notional</dt>
            <dd className="font-mono font-medium text-slate-900">
              {formatCurrency(riskState.position_value, currency)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Est. Slippage + Brokerage Fee</dt>
            <dd className="font-mono text-slate-700">
              {formatCurrency(riskState.estimated_slippage_cost, currency)} +{' '}
              {formatCurrency(riskState.estimated_fees, currency)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Capital at Risk (to Stop)</dt>
            <dd
              className={`font-mono font-medium ${
                riskState.trade_risk_pct > maxRiskPct + 0.05
                  ? 'text-rose-700'
                  : 'text-slate-900'
              }`}
            >
              {formatCurrency(riskState.trade_risk_dollars, currency)} ({riskState.trade_risk_pct.toFixed(2)}% / {maxRiskPct}%)
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Post-Trade Exposure</dt>
            <dd
              className={`font-mono font-medium ${
                riskState.post_trade_exposure_pct > maxExposurePct + 0.05
                  ? 'text-rose-700'
                  : 'text-slate-900'
              }`}
            >
              {riskState.post_trade_exposure_pct.toFixed(1)}% / {maxExposurePct}% · R:R {riskState.risk_reward_ratio.toFixed(2)}x
            </dd>
          </div>
        </dl>

        {/* Rejection Reasons */}
        {riskState.rejection_reasons.length > 0 && (
          <div
            role="alert"
            className="rounded-md border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-800"
          >
            <div className="mb-1 font-semibold">Risk Guardrail Rejection</div>
            <ul className="list-disc space-y-1 pl-4">
              {riskState.rejection_reasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Quantitative Warnings */}
        {riskState.warnings.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
            <div className="mb-1 flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Quant Caution</span>
            </div>
            <ul className="list-disc space-y-1 pl-4">
              {riskState.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`rounded-md border p-3 text-xs ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {feedback.message}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || !riskState.risk_approved}
          className={`w-full rounded-md px-4 py-2.5 text-xs font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
            side === 'BUY'
              ? 'bg-emerald-700 hover:bg-emerald-800'
              : 'bg-rose-700 hover:bg-rose-800'
          }`}
        >
          {isSubmitting
            ? 'Recording Paper Fill...'
            : side === 'BUY'
              ? `Execute Paper Buy · ${ticker}`
              : `Execute Paper Sell · ${ticker}`}
        </button>
      </form>
    </section>
  );
}
