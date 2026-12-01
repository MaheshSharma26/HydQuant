import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { evaluateTradeRisk } from './engine';
import {
  executePaperTradeInDb,
  getAccount,
  getPositions,
  getTrades,
  initializeSchema,
} from '../db/database';
import { generateMLSignal } from '../ml/engine';
import { generateDeterministicOHLCV } from '../market/providers';
import type { AccountState } from '../../shared/types';

function makeAccount(overrides: Partial<AccountState> = {}): AccountState {
  return {
    id: 1,
    user_id: 1,
    cash_balance: 10000,
    initial_capital: 10000,
    max_risk_per_trade_pct: 1.5,
    max_open_exposure_pct: 60,
    max_daily_loss_pct: 3.0,
    slippage_bps: 5,
    brokerage_fee: 1.0,
    market: 'US',
    horizon: 'SWING',
    data_provider: 'NASDAQ',
    currency: 'USD',
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

test('Deterministic Risk Engine enforces 1.5% risk per trade and 60% exposure cap', () => {
  const bars = generateDeterministicOHLCV('AAPL', 'SWING');
  const { signal } = generateMLSignal('AAPL', bars, false);
  const price = bars[bars.length - 1].close;

  const evalRes = evaluateTradeRisk({
    account: makeAccount(),
    positions: [],
    positionMarkPrices: {},
    todayRealizedPnl: 0,
    ticker: 'AAPL',
    currentPrice: price,
    mlSignal: signal,
    side: 'BUY',
  });

  assert.equal(evalRes.risk_approved, true);
  assert.ok(evalRes.recommended_shares > 0);
  assert.ok(evalRes.trade_risk_pct <= 1.55, `Expected risk <= 1.5%, got ${evalRes.trade_risk_pct}%`);
  assert.ok(evalRes.post_trade_exposure_pct <= 60.05);
  assert.ok(evalRes.stop_loss < evalRes.estimated_fill_price);
  assert.ok(evalRes.take_profit > evalRes.estimated_fill_price);

  // Now simulate 59% existing exposure -> large buy should be rejected
  const blockedRes = evaluateTradeRisk({
    account: makeAccount({ cash_balance: 4100 }),
    positions: [
      {
        ticker: 'MSFT',
        quantity: 14,
        avg_entry_price: 421.43,
        stop_loss: 400,
        take_profit: 450,
        opened_at: new Date().toISOString(),
      },
    ],
    positionMarkPrices: { MSFT: 421.43 },
    todayRealizedPnl: 0,
    ticker: 'AAPL',
    currentPrice: price,
    mlSignal: signal,
    side: 'BUY',
    requestedShares: 10,
  });

  assert.equal(blockedRes.risk_approved, false);
  assert.ok(
    blockedRes.rejection_reasons.some((r) => r.includes('portfolio exposure')),
    'Expected exposure cap rejection reason'
  );
});

test('Daily drawdown kill-switch blocks new BUY trades when max daily loss reached', () => {
  const bars = generateDeterministicOHLCV('NVDA', 'SWING');
  const { signal } = generateMLSignal('NVDA', bars, false);

  const res = evaluateTradeRisk({
    account: makeAccount({ max_daily_loss_pct: 3.0 }),
    positions: [],
    positionMarkPrices: {},
    todayRealizedPnl: -350, // -3.5% of $10,000 initial capital
    ticker: 'NVDA',
    currentPrice: 138,
    mlSignal: signal,
    side: 'BUY',
  });

  assert.equal(res.risk_approved, false);
  assert.ok(res.rejection_reasons.some((r) => r.includes('Daily realized loss')));
});

test('SQLite paper execution deducts slippage and brokerage fees and tracks realized P&L', () => {
  const db = new DatabaseSync(':memory:');
  initializeSchema(db);

  const buyRes = executePaperTradeInDb(
    {
      ticker: 'AAPL',
      side: 'BUY',
      quantity: 10,
      marketPrice: 200,
      stopLoss: 195,
      takeProfit: 210,
      slippageBps: 5, // 0.05% -> fill 200.10
      brokerageFee: 1.0,
    },
    db
  );

  assert.equal(buyRes.trade.fill_price, 200.1);
  assert.equal(buyRes.trade.slippage, 1.0);
  assert.equal(buyRes.trade.fees, 1.0);
  assert.equal(buyRes.account.cash_balance, 7998); // 10000 - (2001 + 1)
  assert.equal(getPositions(1, db).length, 1);

  const sellRes = executePaperTradeInDb(
    {
      ticker: 'AAPL',
      side: 'SELL',
      quantity: 10,
      marketPrice: 210,
      stopLoss: 195,
      takeProfit: 210,
      slippageBps: 5, // 0.05% -> fill 209.895
      brokerageFee: 1.0,
    },
    db
  );

  assert.equal(sellRes.trade.fill_price, 209.895);
  assert.ok(sellRes.trade.realized_pnl > 95 && sellRes.trade.realized_pnl < 98);
  assert.equal(getPositions(1, db).length, 0);
  assert.equal(getTrades(10, 1, db).length, 2);
  assert.ok(getAccount(1, db).cash_balance > 10090);
});
