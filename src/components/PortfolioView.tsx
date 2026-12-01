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
      setStatusMessage(`Closed ${quantity} shares of ${ticker} at live market price (minus slippage & fee).`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to close position.');
    } finally {
      setClosingTicker(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Paper Portfolio &amp; Execution Ledger
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Persisted locally in SQLite · Every execution deducts {portfolio.account.slippage_bps} bps slippage and {formatCurrency(portfolio.account.brokerage_fee, currency)} brokerage fee
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Equity</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-white">
            {formatCurrency(portfolio.total_equity, currency)}
          </div>
          <div
            className={`mt-1 font-mono text-xs ${
              portfolio.total_return_pct >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {formatPercent(portfolio.total_return_pct, 2, true)} vs{' '}
            {formatCurrency(portfolio.account.initial_capital, currency)} start
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Available Cash</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-white">
            {formatCurrency(portfolio.account.cash_balance, currency)}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
            Deployed: {formatCurrency(portfolio.open_exposure, currency)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Unrealized / Realized P&amp;L</div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold ${
              portfolio.total_unrealized_pnl >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {formatSignedCurrency(portfolio.total_unrealized_pnl, currency)}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
            Realized: {formatSignedCurrency(portfolio.total_realized_pnl, currency)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Open Exposure</span>
            <span className="font-mono">Cap {portfolio.account.max_open_exposure_pct}%</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-white">
            {portfolio.open_exposure_pct.toFixed(1)}%
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-sm bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full ${
                portfolio.open_exposure_pct > portfolio.account.max_open_exposure_pct * 0.9
                  ? 'bg-amber-600'
                  : 'bg-blue-700 dark:bg-blue-500'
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
          className="rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
        >
          {statusMessage}
        </div>
      )}

      {/* Open Positions Table */}
      <section
        aria-labelledby="open-positions-heading"
        className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2
            id="open-positions-heading"
            className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Open Paper Positions ({portfolio.positions.length})
          </h2>
        </div>

        {portfolio.positions.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No open paper positions yet. Execute a risk-approved trade from the Trading Desk to open your first position.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th scope="col" className="px-5 py-2.5 font-medium">Ticker</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Qty</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Avg Entry</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Mark Price</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Stop / Target</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Market Value</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Unrealized P&amp;L</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {portfolio.positions.map((pos) => {
                  const pnl = pos.unrealized_pnl ?? 0;
                  const pnlPct = pos.unrealized_pnl_pct ?? 0;
                  return (
                    <tr
                      key={pos.ticker}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          onClick={() => onSelectTickerAndOpenDesk(pos.ticker)}
                          className="font-mono font-semibold text-blue-700 hover:underline dark:text-blue-400"
                        >
                          {pos.ticker}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-900 dark:text-slate-100">
                        {pos.quantity}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                        {formatCurrency(pos.avg_entry_price, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-slate-900 dark:text-slate-100">
                        {formatCurrency(pos.current_price ?? pos.avg_entry_price, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px]">
                        <span className="text-rose-700 dark:text-rose-400">
                          {formatCurrency(pos.stop_loss, currency)}
                        </span>
                        <span className="mx-1 text-slate-400">/</span>
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(pos.take_profit, currency)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-900 dark:text-slate-100">
                        {formatCurrency(pos.market_value ?? 0, currency)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-medium ${
                          pnl >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {formatSignedCurrency(pnl, currency)} ({formatPercent(pnlPct, 2, true)})
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          disabled={closingTicker === pos.ticker}
                          onClick={() => void handleClose(pos.ticker, pos.quantity)}
                          className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/40 whitespace-nowrap"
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
        className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2
            id="trade-ledger-heading"
            className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Executed Paper Trade Ledger ({portfolio.trades.length})
          </h2>
        </div>

        {portfolio.trades.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No simulated executions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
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
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {portfolio.trades.map((trade) => (
                  <tr key={trade.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {formatUtcTimestamp(trade.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {trade.ticker}
                    </td>
                    <td
                      className={`px-4 py-2.5 font-mono font-semibold ${
                        trade.side === 'BUY'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {trade.side}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-900 dark:text-slate-100">
                      {trade.quantity}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-900 dark:text-slate-100">
                      {formatCurrency(trade.fill_price, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-600 dark:text-slate-400">
                      {formatCurrency(trade.slippage, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-600 dark:text-slate-400">
                      {formatCurrency(trade.fees, currency)}
                    </td>
                    <td
                      className={`px-5 py-2.5 text-right font-mono font-medium ${
                        trade.side === 'BUY'
                          ? 'text-slate-400'
                          : trade.realized_pnl >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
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
