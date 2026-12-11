import { useState } from 'react';
import type { PortfolioSnapshot } from '../shared/types';
import {
  formatCurrency,
  formatPercent,
  formatSignedCurrency,
  formatUtcTimestamp,
} from '../utils/format';

interface PortfolioViewProps {
  portfolio: PortfolioSnapshot;
  onClosePosition: (ticker: string, quantity: number) => Promise<void>;
  onSelectTickerAndOpenDesk: (ticker: string) => void;
}

export function PortfolioView({
  portfolio,
  onClosePosition,
  onSelectTickerAndOpenDesk,
}: PortfolioViewProps) {
  const [closingTicker, setClosingTicker] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const currency = portfolio.account.currency;

  const handleClose = async (ticker: string, quantity: number) => {
    setClosingTicker(ticker);
    setStatusMessage(null);
    try {
      await onClosePosition(ticker, quantity);
      setStatusMessage(
        `Closed ${quantity} virtual shares of ${ticker} at live market price (minus simulated slippage & fee).`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to close position.');
    } finally {
      setClosingTicker(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E5C27D]">
          Virtual Practice Account · Zero Real Money Risked
        </p>
        <h1 className="mt-1 font-editorial text-2xl font-bold text-white sm:text-3xl">
          paper portfolio &amp; trade history
        </h1>
        <p className="mt-1 text-xs text-neutral-400">
          Tracks your virtual trades using real live market prices · Simulated {portfolio.account.slippage_bps} bps slippage and {formatCurrency(portfolio.account.brokerage_fee, currency)} brokerage fee per fill
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[2px] border border-white/10 bg-[#121212] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
            Total Paper Equity
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-white">
            {formatCurrency(portfolio.total_equity, currency)}
          </div>
          <div
            className={`mt-1 font-mono text-xs ${
              portfolio.total_return_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatPercent(portfolio.total_return_pct, 2, true)} vs{' '}
            {formatCurrency(portfolio.account.initial_capital, currency)} start
          </div>
        </div>

        <div className="rounded-[2px] border border-white/10 bg-[#121212] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
            Available Virtual Cash
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#E5C27D]">
            {formatCurrency(portfolio.account.cash_balance, currency)}
          </div>
          <div className="mt-1 font-mono text-xs text-neutral-500">
            Invested: {formatCurrency(portfolio.open_exposure, currency)}
          </div>
        </div>

        <div className="rounded-[2px] border border-white/10 bg-[#121212] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
            Unrealized / Realized P&amp;L
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-semibold ${
              portfolio.total_unrealized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatSignedCurrency(portfolio.total_unrealized_pnl, currency)}
          </div>
          <div className="mt-1 font-mono text-xs text-neutral-500">
            Realized: {formatSignedCurrency(portfolio.total_realized_pnl, currency)}
          </div>
        </div>

        <div className="rounded-[2px] border border-white/10 bg-[#121212] p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.12em] text-neutral-500">
            <span>Open Exposure</span>
            <span className="font-mono">Cap {portfolio.account.max_open_exposure_pct}%</span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-white">
            {portfolio.open_exposure_pct.toFixed(1)}%
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden bg-white/10">
            <div
              className={`h-full ${
                portfolio.open_exposure_pct > portfolio.account.max_open_exposure_pct * 0.9
                  ? 'bg-rose-500'
                  : 'bg-[#E5C27D]'
              }`}
              style={{
                width: `${Math.min(
                  100,
                  (portfolio.open_exposure_pct / Math.max(1, portfolio.account.max_open_exposure_pct)) * 100
                )}%`,
              }}
            />
          </div>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-[2px] border border-white/15 bg-[#161616] px-4 py-2.5 text-xs text-neutral-200"
        >
          {statusMessage}
        </div>
      )}

      {/* Open Positions Table */}
      <section
        aria-labelledby="open-positions-heading"
        className="rounded-[2px] border border-white/10 bg-[#121212]"
      >
        <div className="border-b border-white/10 px-5 py-3.5">
          <h2
            id="open-positions-heading"
            className="font-display text-sm font-semibold text-white"
          >
            Open Paper Positions ({portfolio.positions.length})
          </h2>
        </div>

        {portfolio.positions.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-neutral-500">
            No open virtual positions yet. Pick a stock on the Desk, check its Estimated Target Price, and place a Paper Buy to start practicing.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-neutral-500">
                  <th scope="col" className="px-5 py-2.5 font-medium">Ticker</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Qty</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Avg Entry</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Live Price</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Stop / Target</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Market Value</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Unrealized P&amp;L</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {portfolio.positions.map((pos) => {
                  const pnl = pos.unrealized_pnl ?? 0;
                  const pnlPct = pos.unrealized_pnl_pct ?? 0;
                  return (
                    <tr key={pos.ticker} className="hover:bg-white/[0.03]">
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          onClick={() => onSelectTickerAndOpenDesk(pos.ticker)}
                          className="font-mono font-semibold text-[#E5C27D] hover:underline"
                        >
                          {pos.ticker}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-white">
                        {pos.quantity}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-neutral-300">
                        {formatCurrency(pos.avg_entry_price, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-white">
                        {formatCurrency(pos.current_price ?? pos.avg_entry_price, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px]">
                        <span className="text-rose-400">
                          {formatCurrency(pos.stop_loss, currency)}
                        </span>
                        <span className="mx-1 text-neutral-600">/</span>
                        <span className="text-emerald-400">
                          {formatCurrency(pos.take_profit, currency)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-white">
                        {formatCurrency(pos.market_value ?? 0, currency)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-medium ${
                          pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatSignedCurrency(pnl, currency)} ({formatPercent(pnlPct, 2, true)})
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          disabled={closingTicker === pos.ticker}
                          onClick={() => void handleClose(pos.ticker, pos.quantity)}
                          className="rounded-[2px] border border-rose-500/40 bg-rose-950/25 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-950/50 disabled:opacity-50 whitespace-nowrap"
                        >
                          {closingTicker === pos.ticker ? 'Closing...' : `Close ${pos.ticker}`}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Executed Trades Ledger */}
      <section
        aria-labelledby="trade-ledger-heading"
        className="rounded-[2px] border border-white/10 bg-[#121212]"
      >
        <div className="border-b border-white/10 px-5 py-3.5">
          <h2
            id="trade-ledger-heading"
            className="font-display text-sm font-semibold text-white"
          >
            Executed Paper Trade Ledger ({portfolio.trades.length})
          </h2>
        </div>

        {portfolio.trades.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-neutral-500">
            No simulated executions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-neutral-500">
                  <th scope="col" className="px-5 py-2.5 font-medium">Timestamp (UTC)</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Ticker</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Side</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Qty</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Fill Price</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Slippage</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Fees</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">Realized P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {portfolio.trades.map((trade) => (
                  <tr key={trade.id} className="hover:bg-white/[0.03]">
                    <td className="px-5 py-2.5 font-mono text-[11px] text-neutral-500">
                      {formatUtcTimestamp(trade.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-white">
                      {trade.ticker}
                    </td>
                    <td
                      className={`px-4 py-2.5 font-mono font-semibold ${
                        trade.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {trade.side}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-white">
                      {trade.quantity}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-white">
                      {formatCurrency(trade.fill_price, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-neutral-400">
                      {formatCurrency(trade.slippage, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-neutral-400">
                      {formatCurrency(trade.fees, currency)}
                    </td>
                    <td
                      className={`px-5 py-2.5 text-right font-mono font-medium ${
                        trade.side === 'BUY'
                          ? 'text-neutral-600'
                          : trade.realized_pnl >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {trade.side === 'BUY' ? '—' : formatSignedCurrency(trade.realized_pnl, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
