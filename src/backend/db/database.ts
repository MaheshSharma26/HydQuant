import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AccountState,
  AuthUser,
  DataProviderPreference,
  MarketRegion,
  PositionRecord,
  SignalBias,
  SignalLogRecord,
  TradeRecord,
  TradeSide,
  TradingHorizon,
} from '../../shared/types.ts';

const DEFAULT_DB_PATH = process.env.SQLITE_DB_PATH || './data/quantdesk.sqlite';

let dbInstance: DatabaseSync | null = null;

function openAndInitDb(targetPath: string): DatabaseSync {
  if (targetPath !== ':memory:') {
    const resolved = path.resolve(targetPath);
    const dir = path.dirname(resolved);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  return db;
}

export function getDatabase(dbPath: string = DEFAULT_DB_PATH): DatabaseSync {
  if (dbInstance && dbPath === DEFAULT_DB_PATH) {
    return dbInstance;
  }

  let db: DatabaseSync;
  try {
    db = openAndInitDb(dbPath);
  } catch (err) {
    if (dbPath === ':memory:') throw err;
    const fallbackPath = path.join(os.tmpdir(), 'hydquant-data', 'quantdesk.sqlite');
    db = openAndInitDb(fallbackPath);
  }

  if (dbPath === DEFAULT_DB_PATH) {
    dbInstance = db;
  }
  return db;
}

function tableHasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all();
  return rows.some((r) => String(r.name) === column);
}

export function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      cash_balance REAL NOT NULL,
      initial_capital REAL NOT NULL,
      max_risk_per_trade_pct REAL NOT NULL DEFAULT 1.5,
      max_open_exposure_pct REAL NOT NULL DEFAULT 60.0,
      max_daily_loss_pct REAL NOT NULL DEFAULT 3.0,
      slippage_bps REAL NOT NULL DEFAULT 5.0,
      brokerage_fee REAL NOT NULL DEFAULT 1.0,
      market TEXT NOT NULL DEFAULT 'US',
      horizon TEXT NOT NULL DEFAULT 'SWING',
      data_provider TEXT NOT NULL DEFAULT 'NASDAQ',
      currency TEXT NOT NULL DEFAULT 'USD',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_positions (
      user_id INTEGER NOT NULL,
      ticker TEXT NOT NULL,
      quantity REAL NOT NULL,
      avg_entry_price REAL NOT NULL,
      stop_loss REAL NOT NULL,
      take_profit REAL NOT NULL,
      opened_at TEXT NOT NULL,
      PRIMARY KEY (user_id, ticker)
    );

    CREATE TABLE IF NOT EXISTS user_trades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      ticker TEXT NOT NULL,
      side TEXT NOT NULL,
      quantity REAL NOT NULL,
      fill_price REAL NOT NULL,
      fees REAL NOT NULL,
      slippage REAL NOT NULL,
      realized_pnl REAL NOT NULL DEFAULT 0,
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_signal_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      ticker TEXT NOT NULL,
      ml_up_prob REAL NOT NULL,
      expected_vol REAL NOT NULL,
      risk_approved INTEGER NOT NULL,
      recommended_shares REAL NOT NULL,
      rag_doc_count INTEGER NOT NULL,
      signal_bias TEXT NOT NULL DEFAULT 'NEUTRAL',
      price_at_signal REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens (user_id);
  `);

  // Ensure data_provider column exists if migrating an older DB
  if (!tableHasColumn(db, 'user_accounts', 'data_provider')) {
    db.exec(`ALTER TABLE user_accounts ADD COLUMN data_provider TEXT NOT NULL DEFAULT 'NASDAQ';`);
  }
  if (!tableHasColumn(db, 'users', 'totp_secret')) {
    db.exec(`ALTER TABLE users ADD COLUMN totp_secret TEXT;`);
  }
  if (!tableHasColumn(db, 'users', 'totp_enabled')) {
    db.exec(`ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0;`);
  }
  if (!tableHasColumn(db, 'users', 'backup_codes_json')) {
    db.exec(`ALTER TABLE users ADD COLUMN backup_codes_json TEXT;`);
  }
}

export function createUserRecord(
  params: { email: string; displayName: string; passwordHash: string },
  db: DatabaseSync = getDatabase()
): AuthUser {
  const now = new Date().toISOString();
  const normalizedEmail = params.email.trim().toLowerCase();
  const res = db
    .prepare(
      `INSERT INTO users (email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?)`
    )
    .run(normalizedEmail, params.displayName.trim(), params.passwordHash, now);

  const userId = Number(res.lastInsertRowid);
  ensureUserAccount(userId, db);

  return {
    id: userId,
    email: normalizedEmail,
    display_name: params.displayName.trim(),
    totp_enabled: false,
    created_at: now,
  };
}

export interface UserSecurityRecord extends AuthUser {
  password_hash: string;
  totp_secret: string | null;
  backup_code_hashes: string[];
}

function parseBackupHashes(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function findUserByEmail(
  email: string,
  db: DatabaseSync = getDatabase()
): UserSecurityRecord | null {
  const row = db
    .prepare(
      'SELECT id, email, display_name, password_hash, totp_secret, totp_enabled, backup_codes_json, created_at FROM users WHERE email = ?'
    )
    .get(email.trim().toLowerCase());
  if (!row) return null;
  return {
    id: Number(row.id),
    email: String(row.email),
    display_name: String(row.display_name),
    password_hash: String(row.password_hash),
    totp_secret: row.totp_secret ? String(row.totp_secret) : null,
    totp_enabled: Boolean(row.totp_enabled),
    backup_code_hashes: parseBackupHashes(row.backup_codes_json),
    created_at: String(row.created_at),
  };
}

export function findUserSecurityById(
  userId: number,
  db: DatabaseSync = getDatabase()
): UserSecurityRecord | null {
  const row = db
    .prepare(
      'SELECT id, email, display_name, password_hash, totp_secret, totp_enabled, backup_codes_json, created_at FROM users WHERE id = ?'
    )
    .get(userId);
  if (!row) return null;
  return {
    id: Number(row.id),
    email: String(row.email),
    display_name: String(row.display_name),
    password_hash: String(row.password_hash),
    totp_secret: row.totp_secret ? String(row.totp_secret) : null,
    totp_enabled: Boolean(row.totp_enabled),
    backup_code_hashes: parseBackupHashes(row.backup_codes_json),
    created_at: String(row.created_at),
  };
}

export function findUserById(
  userId: number,
  db: DatabaseSync = getDatabase()
): AuthUser | null {
  const row = db
    .prepare('SELECT id, email, display_name, totp_enabled, created_at FROM users WHERE id = ?')
    .get(userId);
  if (!row) return null;
  return {
    id: Number(row.id),
    email: String(row.email),
    display_name: String(row.display_name),
    totp_enabled: Boolean(row.totp_enabled),
    created_at: String(row.created_at),
  };
}

export function updateUserDisplayName(
  userId: number,
  displayName: string,
  db: DatabaseSync = getDatabase()
): AuthUser {
  db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(displayName.trim(), userId);
  const updated = findUserById(userId, db);
  if (!updated) throw new Error('User account not found.');
  return updated;
}

export function updateUserPasswordHash(
  userId: number,
  passwordHash: string,
  db: DatabaseSync = getDatabase()
): void {
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
}

export interface PasswordResetTokenRecord {
  id: number;
  user_id: number;
  email: string;
  display_name: string;
  token_hash: string;
  expires_at: number;
  used_at: string | null;
  created_at: string;
}

export function createPasswordResetTokenRecord(
  params: { userId: number; tokenHash: string; expiresAt: number },
  db: DatabaseSync = getDatabase()
): void {
  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    // Invalidate any prior unused reset tokens for this user so only the newest link is active
    db.prepare(
      'UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL'
    ).run(now, params.userId);
    db.prepare(
      'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, used_at, created_at) VALUES (?, ?, ?, NULL, ?)'
    ).run(params.userId, params.tokenHash, params.expiresAt, now);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function findPasswordResetTokenByHash(
  tokenHash: string,
  db: DatabaseSync = getDatabase()
): PasswordResetTokenRecord | null {
  const row = db
    .prepare(
      `SELECT prt.id, prt.user_id, u.email, u.display_name, prt.token_hash, prt.expires_at, prt.used_at, prt.created_at
       FROM password_reset_tokens prt
       INNER JOIN users u ON u.id = prt.user_id
       WHERE prt.token_hash = ?`
    )
    .get(tokenHash);
  if (!row) return null;
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    email: String(row.email),
    display_name: String(row.display_name),
    token_hash: String(row.token_hash),
    expires_at: Number(row.expires_at),
    used_at: row.used_at ? String(row.used_at) : null,
    created_at: String(row.created_at),
  };
}

export function consumePasswordResetTokenAndSetPassword(
  params: { tokenId: number; userId: number; passwordHash: string },
  db: DatabaseSync = getDatabase()
): boolean {
  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    const consumeRes = db
      .prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL')
      .run(now, params.tokenId);
    if (Number(consumeRes.changes) !== 1) {
      db.exec('ROLLBACK');
      return false;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      params.passwordHash,
      params.userId
    );
    db.prepare(
      'UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL'
    ).run(now, params.userId);
    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function setPendingTotpSecret(
  userId: number,
  secret: string,
  db: DatabaseSync = getDatabase()
): void {
  db.prepare('UPDATE users SET totp_secret = ? WHERE id = ?').run(secret, userId);
}

export function enableUserTotp(
  userId: number,
  secret: string,
  backupCodeHashes: string[],
  db: DatabaseSync = getDatabase()
): AuthUser {
  db.prepare(
    'UPDATE users SET totp_secret = ?, totp_enabled = 1, backup_codes_json = ? WHERE id = ?'
  ).run(secret, JSON.stringify(backupCodeHashes), userId);
  const updated = findUserById(userId, db);
  if (!updated) throw new Error('User account not found.');
  return updated;
}

export function disableUserTotp(
  userId: number,
  db: DatabaseSync = getDatabase()
): AuthUser {
  db.prepare(
    'UPDATE users SET totp_secret = NULL, totp_enabled = 0, backup_codes_json = NULL WHERE id = ?'
  ).run(userId);
  const updated = findUserById(userId, db);
  if (!updated) throw new Error('User account not found.');
  return updated;
}

export function updateUserBackupCodes(
  userId: number,
  backupCodeHashes: string[],
  db: DatabaseSync = getDatabase()
): void {
  db.prepare('UPDATE users SET backup_codes_json = ? WHERE id = ?').run(
    JSON.stringify(backupCodeHashes),
    userId
  );
}

export function countUsers(db: DatabaseSync = getDatabase()): number {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  return Number(row?.cnt ?? 0);
}

export function ensureUserAccount(userId: number, db: DatabaseSync = getDatabase()): void {
  const existing = db.prepare('SELECT id FROM user_accounts WHERE user_id = ?').get(userId);
  if (!existing) {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO user_accounts (
        user_id, cash_balance, initial_capital, max_risk_per_trade_pct,
        max_open_exposure_pct, max_daily_loss_pct, slippage_bps, brokerage_fee,
        market, horizon, data_provider, currency, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(userId, 10000, 10000, 1.5, 60.0, 3.0, 5.0, 1.0, 'US', 'SWING', 'NASDAQ', 'USD', now);
  }
}

export function getAccount(userId = 1, db: DatabaseSync = getDatabase()): AccountState {
  ensureUserAccount(userId, db);
  const row = db.prepare('SELECT * FROM user_accounts WHERE user_id = ?').get(userId)!;
  const providerRaw = String(row.data_provider || 'NASDAQ');
  const dataProvider: DataProviderPreference =
    providerRaw === 'YFINANCE' || providerRaw === 'ALPACA' ? providerRaw : 'NASDAQ';

  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    cash_balance: Number(row.cash_balance),
    initial_capital: Number(row.initial_capital),
    max_risk_per_trade_pct: Number(row.max_risk_per_trade_pct),
    max_open_exposure_pct: Number(row.max_open_exposure_pct),
    max_daily_loss_pct: Number(row.max_daily_loss_pct),
    slippage_bps: Number(row.slippage_bps),
    brokerage_fee: Number(row.brokerage_fee),
    market: (row.market === 'NSE' || row.market === 'BSE' ? row.market : 'US') as MarketRegion,
    horizon: (row.horizon === 'INTRADAY' ? 'INTRADAY' : 'SWING') as TradingHorizon,
    data_provider: dataProvider,
    currency: (row.currency === 'INR' ? 'INR' : 'USD') as 'USD' | 'INR',
    updated_at: String(row.updated_at),
  };
}

export function updateAccountConfig(
  updates: Partial<{
    max_risk_per_trade_pct: number;
    max_open_exposure_pct: number;
    max_daily_loss_pct: number;
    slippage_bps: number;
    brokerage_fee: number;
    market: MarketRegion;
    horizon: TradingHorizon;
    data_provider: DataProviderPreference;
  }>,
  userId = 1,
  db: DatabaseSync = getDatabase()
): AccountState {
  const current = getAccount(userId, db);
  const nextMarket: MarketRegion = updates.market ?? current.market;
  const isNextIndian = nextMarket === 'NSE' || nextMarket === 'BSE';
  const nextCurrency: 'USD' | 'INR' = isNextIndian ? 'INR' : 'USD';
  const currencyChanged = nextCurrency !== current.currency;

  const nextRisk = clamp(updates.max_risk_per_trade_pct ?? current.max_risk_per_trade_pct, 0.25, 10);
  const nextExposure = clamp(updates.max_open_exposure_pct ?? current.max_open_exposure_pct, 10, 100);
  const nextDailyLoss = clamp(updates.max_daily_loss_pct ?? current.max_daily_loss_pct, 0.5, 25);
  const nextSlippage = clamp(updates.slippage_bps ?? current.slippage_bps, 0, 100);
  const nextFee = clamp(
    updates.brokerage_fee ?? (currencyChanged ? (isNextIndian ? 20 : 1.0) : current.brokerage_fee),
    0,
    500
  );
  const nextHorizon: TradingHorizon = updates.horizon ?? current.horizon;
  const nextProvider: DataProviderPreference = updates.data_provider ?? current.data_provider;
  const now = new Date().toISOString();

  if (currencyChanged) {
    const resetCapital = isNextIndian ? 100000 : 10000;
    db.prepare('DELETE FROM user_positions WHERE user_id = ?').run(userId);
    db.prepare(
      `UPDATE user_accounts SET
        cash_balance = ?,
        initial_capital = ?,
        max_risk_per_trade_pct = ?,
        max_open_exposure_pct = ?,
        max_daily_loss_pct = ?,
        slippage_bps = ?,
        brokerage_fee = ?,
        market = ?,
        horizon = ?,
        data_provider = ?,
        currency = ?,
        updated_at = ?
      WHERE user_id = ?`
    ).run(
      resetCapital,
      resetCapital,
      nextRisk,
      nextExposure,
      nextDailyLoss,
      nextSlippage,
      nextFee,
      nextMarket,
      nextHorizon,
      nextProvider,
      nextCurrency,
      now,
      userId
    );
  } else {
    db.prepare(
      `UPDATE user_accounts SET
        max_risk_per_trade_pct = ?,
        max_open_exposure_pct = ?,
        max_daily_loss_pct = ?,
        slippage_bps = ?,
        brokerage_fee = ?,
        market = ?,
        horizon = ?,
        data_provider = ?,
        updated_at = ?
      WHERE user_id = ?`
    ).run(
      nextRisk,
      nextExposure,
      nextDailyLoss,
      nextSlippage,
      nextFee,
      nextMarket,
      nextHorizon,
      nextProvider,
      now,
      userId
    );
  }

  return getAccount(userId, db);
}

export function resetPaperAccount(
  marketOverride?: MarketRegion,
  customCapital?: number,
  userId = 1,
  db: DatabaseSync = getDatabase()
): AccountState {
  const current = getAccount(userId, db);
  const market = marketOverride ?? current.market;
  const isIndian = market === 'NSE' || market === 'BSE';
  const currency = isIndian ? 'INR' : 'USD';
  const defaultCap = isIndian ? 100000 : 10000;
  const capital =
    typeof customCapital === 'number' && Number.isFinite(customCapital) && customCapital >= 1000
      ? Math.round(customCapital)
      : defaultCap;
  const brokerageFee = isIndian ? 20 : 1.0;
  const now = new Date().toISOString();

  db.prepare('DELETE FROM user_positions WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM user_trades WHERE user_id = ?').run(userId);
  db.prepare(
    `UPDATE user_accounts SET
      cash_balance = ?,
      initial_capital = ?,
      brokerage_fee = ?,
      market = ?,
      currency = ?,
      updated_at = ?
    WHERE user_id = ?`
  ).run(capital, capital, brokerageFee, market, currency, now, userId);

  return getAccount(userId, db);
}

export function getPositions(userId = 1, db: DatabaseSync = getDatabase()): PositionRecord[] {
  const rows = db
    .prepare('SELECT * FROM user_positions WHERE user_id = ? ORDER BY opened_at DESC')
    .all(userId);
  return rows.map((row) => ({
    ticker: String(row.ticker),
    quantity: Number(row.quantity),
    avg_entry_price: Number(row.avg_entry_price),
    stop_loss: Number(row.stop_loss),
    take_profit: Number(row.take_profit),
    opened_at: String(row.opened_at),
  }));
}

export function getTrades(limit = 100, userId = 1, db: DatabaseSync = getDatabase()): TradeRecord[] {
  const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
  const rows = db
    .prepare('SELECT * FROM user_trades WHERE user_id = ? ORDER BY id DESC LIMIT ?')
    .all(userId, safeLimit);
  return rows.map((row) => ({
    id: Number(row.id),
    ticker: String(row.ticker),
    side: (row.side === 'SELL' ? 'SELL' : 'BUY') as TradeSide,
    quantity: Number(row.quantity),
    fill_price: Number(row.fill_price),
    fees: Number(row.fees),
    slippage: Number(row.slippage),
    realized_pnl: Number(row.realized_pnl),
    timestamp: String(row.timestamp),
  }));
}

export function getTodayRealizedPnl(userId = 1, db: DatabaseSync = getDatabase()): number {
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const row = db
    .prepare(
      'SELECT COALESCE(SUM(realized_pnl), 0) AS total FROM user_trades WHERE user_id = ? AND timestamp LIKE ?'
    )
    .get(userId, `${todayPrefix}%`);
  return Number(row?.total ?? 0);
}

export function getTotalRealizedPnl(userId = 1, db: DatabaseSync = getDatabase()): number {
  const row = db
    .prepare('SELECT COALESCE(SUM(realized_pnl), 0) AS total FROM user_trades WHERE user_id = ?')
    .get(userId);
  return Number(row?.total ?? 0);
}

export interface ExecutePaperTradeParams {
  userId?: number;
  ticker: string;
  side: TradeSide;
  quantity: number;
  marketPrice: number;
  stopLoss: number;
  takeProfit: number;
  slippageBps: number;
  brokerageFee: number;
}

export function executePaperTradeInDb(
  params: ExecutePaperTradeParams,
  db: DatabaseSync = getDatabase()
): { trade: TradeRecord; account: AccountState; positions: PositionRecord[] } {
  const {
    userId = 1,
    ticker,
    side,
    quantity,
    marketPrice,
    stopLoss,
    takeProfit,
    slippageBps,
    brokerageFee,
  } = params;

  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('Trade quantity must be a positive finite number.');
  }
  if (!Number.isFinite(marketPrice) || marketPrice <= 0) {
    throw new Error('Market price must be a positive finite number.');
  }

  const account = getAccount(userId, db);
  const now = new Date().toISOString();
  const slipFrac = slippageBps / 10000;
  const fillPrice =
    side === 'BUY'
      ? round4(marketPrice * (1 + slipFrac))
      : round4(marketPrice * (1 - slipFrac));
  const slippageCost = round4(Math.abs(fillPrice - marketPrice) * quantity);
  const fees = round4(brokerageFee);

  const existingRow = db
    .prepare('SELECT * FROM user_positions WHERE user_id = ? AND ticker = ?')
    .get(userId, ticker);

  let realizedPnl = 0;

  if (side === 'BUY') {
    const totalDebit = round4(fillPrice * quantity + fees);
    if (totalDebit > account.cash_balance + 1e-6) {
      throw new Error(
        `Insufficient paper cash balance. Required ${totalDebit.toFixed(2)}, available ${account.cash_balance.toFixed(2)}.`
      );
    }

    const nextCash = round4(account.cash_balance - totalDebit);
    db.prepare('UPDATE user_accounts SET cash_balance = ?, updated_at = ? WHERE user_id = ?').run(
      nextCash,
      now,
      userId
    );

    if (existingRow) {
      const prevQty = Number(existingRow.quantity);
      const prevAvg = Number(existingRow.avg_entry_price);
      const nextQty = round4(prevQty + quantity);
      const nextAvg = round4((prevQty * prevAvg + quantity * fillPrice) / nextQty);
      db.prepare(
        `UPDATE user_positions SET quantity = ?, avg_entry_price = ?, stop_loss = ?, take_profit = ? WHERE user_id = ? AND ticker = ?`
      ).run(nextQty, nextAvg, round4(stopLoss), round4(takeProfit), userId, ticker);
    } else {
      db.prepare(
        `INSERT INTO user_positions (user_id, ticker, quantity, avg_entry_price, stop_loss, take_profit, opened_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(userId, ticker, round4(quantity), fillPrice, round4(stopLoss), round4(takeProfit), now);
    }
  } else {
    if (!existingRow) {
      throw new Error(`No open position found for ${ticker} to sell.`);
    }
    const prevQty = Number(existingRow.quantity);
    const prevAvg = Number(existingRow.avg_entry_price);
    if (quantity > prevQty + 1e-6) {
      throw new Error(`Cannot sell ${quantity} shares of ${ticker}; only ${prevQty} held.`);
    }

    const proceeds = round4(fillPrice * quantity - fees);
    realizedPnl = round4((fillPrice - prevAvg) * quantity - fees);
    const nextCash = round4(account.cash_balance + proceeds);

    db.prepare('UPDATE user_accounts SET cash_balance = ?, updated_at = ? WHERE user_id = ?').run(
      nextCash,
      now,
      userId
    );

    const remainingQty = round4(prevQty - quantity);
    if (remainingQty <= 1e-6) {
      db.prepare('DELETE FROM user_positions WHERE user_id = ? AND ticker = ?').run(userId, ticker);
    } else {
      db.prepare('UPDATE user_positions SET quantity = ? WHERE user_id = ? AND ticker = ?').run(
        remainingQty,
        userId,
        ticker
      );
    }
  }

  const insertResult = db
    .prepare(
      `INSERT INTO user_trades (user_id, ticker, side, quantity, fill_price, fees, slippage, realized_pnl, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(userId, ticker, side, round4(quantity), fillPrice, fees, slippageCost, realizedPnl, now);

  const trade: TradeRecord = {
    id: Number(insertResult.lastInsertRowid),
    ticker,
    side,
    quantity: round4(quantity),
    fill_price: fillPrice,
    fees,
    slippage: slippageCost,
    realized_pnl: realizedPnl,
    timestamp: now,
  };

  return {
    trade,
    account: getAccount(userId, db),
    positions: getPositions(userId, db),
  };
}

export function logSignal(
  entry: {
    userId?: number;
    ticker: string;
    ml_up_prob: number;
    expected_vol: number;
    risk_approved: boolean;
    recommended_shares: number;
    rag_doc_count: number;
    signal_bias: SignalBias;
    price_at_signal: number;
  },
  db: DatabaseSync = getDatabase()
): SignalLogRecord {
  const userId = entry.userId ?? 1;
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO user_signal_logs (
        user_id, ticker, ml_up_prob, expected_vol, risk_approved, recommended_shares,
        rag_doc_count, signal_bias, price_at_signal, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      entry.ticker,
      round4(entry.ml_up_prob),
      round4(entry.expected_vol),
      entry.risk_approved ? 1 : 0,
      round4(entry.recommended_shares),
      entry.rag_doc_count,
      entry.signal_bias,
      round4(entry.price_at_signal),
      now
    );

  return {
    id: Number(res.lastInsertRowid),
    ticker: entry.ticker,
    ml_up_prob: round4(entry.ml_up_prob),
    expected_vol: round4(entry.expected_vol),
    risk_approved: entry.risk_approved ? 1 : 0,
    recommended_shares: round4(entry.recommended_shares),
    rag_doc_count: entry.rag_doc_count,
    signal_bias: entry.signal_bias,
    price_at_signal: round4(entry.price_at_signal),
    created_at: now,
  };
}

export function getSignalLogs(
  limit = 50,
  userId = 1,
  db: DatabaseSync = getDatabase()
): SignalLogRecord[] {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const rows = db
    .prepare('SELECT * FROM user_signal_logs WHERE user_id = ? ORDER BY id DESC LIMIT ?')
    .all(userId, safeLimit);
  return rows.map((row) => ({
    id: Number(row.id),
    ticker: String(row.ticker),
    ml_up_prob: Number(row.ml_up_prob),
    expected_vol: Number(row.expected_vol),
    risk_approved: Number(row.risk_approved),
    recommended_shares: Number(row.recommended_shares),
    rag_doc_count: Number(row.rag_doc_count),
    signal_bias: (row.signal_bias === 'BULLISH' || row.signal_bias === 'BEARISH'
      ? row.signal_bias
      : 'NEUTRAL') as SignalBias,
    price_at_signal: Number(row.price_at_signal),
    created_at: String(row.created_at),
  }));
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}
