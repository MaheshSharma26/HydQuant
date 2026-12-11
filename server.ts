import './src/backend/loadEnv.ts';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import {
  buildSafePasswordResetUrl,
  EmailTransportNotConfiguredError,
  getEmailTransportConfig,
  sendPasswordResetEmail,
} from './src/backend/auth/mailer.ts';
import {
  authenticateUser,
  beginTotpSetup,
  changeUserPassword,
  checkPasswordResetRateLimit,
  confirmAndEnableTotp,
  confirmPasswordReset,
  createPasswordResetRequest,
  disableTotpForUser,
  getTurnstileConfig,
  issueAuthChallenge,
  registerUser,
  updateProfileName,
  verifyAuthHumanCheck,
  verifyMfaLogin,
  verifyPasswordResetToken,
  verifySessionToken,
  verifyTurnstileAndIssueProof,
} from './src/backend/auth/service.ts';
import {
  countUsers,
  executePaperTradeInDb,
  getAccount,
  getDatabase,
  getPositions,
  getSignalLogs,
  getTodayRealizedPnl,
  getTotalRealizedPnl,
  getTrades,
  logSignal,
  resetPaperAccount,
  updateAccountConfig,
} from './src/backend/db/database.ts';
import { generateInvestmentRiskGuidance } from './src/backend/advisor/riskAdvisor.ts';
import { synthesizeCopilotBrief } from './src/backend/llm/copilot.ts';
import {
  getActiveMarketProvider,
  getPublicMarketOverview,
  getStreamingTick,
  getWatchlistQuotes,
  normalizeTicker,
} from './src/backend/market/providers.ts';
import { searchAllEquities } from './src/backend/market/search.ts';
import { generateMLSignal } from './src/backend/ml/engine.ts';
import { ingestTickerNews, retrieveRecentCatalysts } from './src/backend/rag/store.ts';
import { evaluateTradeRisk } from './src/backend/risk/engine.ts';
import { generateTradingTips } from './src/backend/tips/engine.ts';
import { computePriceForecast } from './src/shared/priceForecast.ts';
import type {
  AuthUser,
  DataProviderPreference,
  FullTickerAnalysis,
  MarketRegion,
  PortfolioSnapshot,
  PositionRecord,
  TradeSide,
  TradingHorizon,
} from './src/shared/types.ts';

const PORT = Number(process.env.PORT) || 3000;

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

// Initialize SQLite database at startup
getDatabase();

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.authUser = user;
  next();
}

async function buildPortfolioSnapshot(
  userId: number,
  overridePrices: Record<string, number> = {}
): Promise<PortfolioSnapshot> {
  const account = getAccount(userId);
  const rawPositions = getPositions(userId);
  const trades = getTrades(100, userId);
  const { provider } = getActiveMarketProvider(account.data_provider);

  const positions: PositionRecord[] = await Promise.all(
    rawPositions.map(async (pos) => {
      let currentPrice = overridePrices[pos.ticker];
      if (!currentPrice) {
        try {
          const q = await provider.getLiveQuote(pos.ticker);
          currentPrice = q.price;
        } catch {
          currentPrice = pos.avg_entry_price;
        }
      }
      const marketValue = round2(currentPrice * pos.quantity);
      const unrealizedPnl = round2((currentPrice - pos.avg_entry_price) * pos.quantity);
      const costBasis = pos.avg_entry_price * pos.quantity;
      const unrealizedPnlPct = costBasis > 0 ? round2((unrealizedPnl / costBasis) * 100) : 0;

      return {
        ...pos,
        current_price: round2(currentPrice),
        market_value: marketValue,
        unrealized_pnl: unrealizedPnl,
        unrealized_pnl_pct: unrealizedPnlPct,
      };
    })
  );

  const openExposure = round2(positions.reduce((sum, p) => sum + (p.market_value ?? 0), 0));
  const totalUnrealizedPnl = round2(positions.reduce((sum, p) => sum + (p.unrealized_pnl ?? 0), 0));
  const totalEquity = round2(account.cash_balance + openExposure);
  const openExposurePct = totalEquity > 0 ? round2((openExposure / totalEquity) * 100) : 0;
  const totalRealizedPnl = round2(getTotalRealizedPnl(userId));
  const todayRealizedPnl = round2(getTodayRealizedPnl(userId));
  const totalReturnPct =
    account.initial_capital > 0
      ? round2(((totalEquity - account.initial_capital) / account.initial_capital) * 100)
      : 0;

  return {
    account,
    positions,
    trades,
    total_equity: totalEquity,
    open_exposure: openExposure,
    open_exposure_pct: openExposurePct,
    total_unrealized_pnl: totalUnrealizedPnl,
    total_realized_pnl: totalRealizedPnl,
    today_realized_pnl: todayRealizedPnl,
    total_return_pct: totalReturnPct,
  };
}

async function runFullTickerAnalysis(
  userId: number,
  rawTicker: string,
  options: {
    horizon?: TradingHorizon;
    forceRetrain?: boolean;
    forceRefreshRag?: boolean;
    recordSignalLog?: boolean;
    requestedShares?: number;
    side?: TradeSide;
  } = {}
): Promise<FullTickerAnalysis> {
  const account = getAccount(userId);
  const ticker = normalizeTicker(rawTicker, account.market);
  const horizon: TradingHorizon = options.horizon ?? account.horizon;
  const { provider } = getActiveMarketProvider(account.data_provider);

  const [bars, quote, ragContext] = await Promise.all([
    provider.getHistoricalOHLCV(ticker, horizon),
    provider.getLiveQuote(ticker),
    ingestTickerNews(ticker, Boolean(options.forceRefreshRag)),
  ]);

  const { signal: mlSignal, features } = generateMLSignal(
    ticker,
    bars,
    Boolean(options.forceRetrain)
  );

  const portfolio = await buildPortfolioSnapshot(userId, { [ticker]: quote.price });
  const markPrices: Record<string, number> = { [ticker]: quote.price };
  for (const p of portfolio.positions) {
    markPrices[p.ticker] = p.current_price ?? p.avg_entry_price;
  }

  const riskEvaluation = evaluateTradeRisk({
    account: portfolio.account,
    positions: portfolio.positions,
    positionMarkPrices: markPrices,
    todayRealizedPnl: portfolio.today_realized_pnl,
    ticker,
    currentPrice: quote.price,
    mlSignal,
    side: options.side ?? 'BUY',
    requestedShares: options.requestedShares,
  });

  const tradingTips = generateTradingTips({
    ticker,
    currency: quote.currency,
    mlSignal,
    riskEvaluation,
    ragContext,
  });

  const riskGuidance = generateInvestmentRiskGuidance({
    ticker,
    currency: quote.currency,
    mlSignal,
    riskEvaluation,
    ragContext,
  });

  if (options.recordSignalLog) {
    logSignal({
      userId,
      ticker,
      ml_up_prob: mlSignal.up_probability,
      expected_vol: mlSignal.latest_features.realized_vol_20d,
      risk_approved: riskEvaluation.risk_approved,
      recommended_shares: riskEvaluation.recommended_shares,
      rag_doc_count: ragContext.documents.length,
      signal_bias: mlSignal.signal_bias,
      price_at_signal: quote.price,
    });
  }

  const ema20Series = features.map((f) => ({ time: f.time, value: round2(f.ema_20) }));
  const ema50Series = features.map((f) => ({ time: f.time, value: round2(f.ema_50) }));

  const priceForecast = computePriceForecast({
    ticker,
    currentPrice: quote.price,
    atr14: mlSignal.atr_14,
    upProbability: mlSignal.up_probability,
    stopLoss: riskEvaluation.stop_loss,
    takeProfit: riskEvaluation.take_profit,
    horizon,
    currency: quote.currency,
    riskApproved: riskEvaluation.risk_approved,
  });

  return {
    ticker,
    horizon,
    quote,
    bars,
    ema20Series,
    ema50Series,
    ml_signal: mlSignal,
    risk_evaluation: riskEvaluation,
    price_forecast: priceForecast,
    rag_context: ragContext,
    trading_tips: tradingTips,
    risk_guidance: riskGuidance,
    portfolio,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Public Health & Auth Status
  app.get('/api/health', (_req, res) => {
    const { provider, alpacaConfigured } = getActiveMarketProvider('NASDAQ');
    const turnstile = getTurnstileConfig();
    const emailCfg = getEmailTransportConfig();
    res.json({
      ok: true,
      market_provider: provider.providerName,
      alpaca_configured: alpacaConfigured,
      gemini_configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      cloudflare_turnstile_configured: turnstile.configured,
      cloudflare_turnstile_test_mode: turnstile.usingTestKeys,
      email_delivery_configured: emailCfg.configured,
      email_delivery_mode: emailCfg.mode,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/auth/status', (_req, res) => {
    res.json({ has_users: countUsers() > 0 });
  });

  // Public read-only market overview for HydQuant Homepage (Indian NSE + BSE + Foreign US)
  app.get('/api/public/market-overview', async (_req, res) => {
    try {
      const overview = await getPublicMarketOverview();
      res.json(overview);
    } catch (err) {
      res.status(500).json({ error: errorMessage(err) });
    }
  });

  // Public & Desk universal search across ALL NSE (.NS), BSE (.BO), and Foreign US equities
  app.get('/api/market/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : '';
      const rawMarket = typeof req.query.market === 'string' ? req.query.market.toUpperCase() : 'ALL';
      const marketFilter: MarketRegion | 'ALL' =
        rawMarket === 'NSE' || rawMarket === 'BSE' || rawMarket === 'US' ? rawMarket : 'ALL';
      const limit = Math.max(4, Math.min(30, Number(req.query.limit) || 16));
      const items = await searchAllEquities(q, marketFilter, limit);
      res.json({ query: q, market: marketFilter, items });
    } catch (err) {
      res.status(500).json({ error: errorMessage(err) });
    }
  });

  // Cloudflare Turnstile sitekey & challenge configuration
  app.get('/api/auth/challenge', (_req, res) => {
    res.json(issueAuthChallenge());
  });

  // Immediate server-side Cloudflare Turnstile siteverify endpoint (unlocks form submit on success)
  app.post('/api/auth/verify-turnstile', async (req, res) => {
    try {
      const token = String(req.body?.token || '').trim();
      if (!token) {
        res.status(400).json({ success: false, error: 'Missing Cloudflare Turnstile token.' });
        return;
      }
      const verification = await verifyTurnstileAndIssueProof(token, req.ip);
      if (!verification.success || !verification.verification_token) {
        res.status(400).json({
          success: false,
          error:
            verification.error ||
            'Cloudflare Turnstile verification failed. Please retry the widget.',
        });
        return;
      }
      res.json(verification);
    } catch (err) {
      res.status(400).json({ success: false, error: errorMessage(err) });
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    try {
      const humanPassed = await verifyAuthHumanCheck({
        turnstileVerificationToken: String(req.body?.turnstile_verification_token || ''),
        turnstileToken: String(req.body?.turnstile_token || ''),
        challengeToken: String(req.body?.challenge_token || ''),
        challengeNonce: String(req.body?.challenge_nonce || ''),
        remoteIp: req.ip,
      });
      if (!humanPassed) {
        res.status(400).json({ error: 'Complete the Cloudflare Turnstile check before creating an account.' });
        return;
      }

      const email = String(req.body?.email || '');
      const displayName = String(req.body?.display_name || '');
      const password = String(req.body?.password || '');
      const session = registerUser({ email, displayName, password });
      res.status(201).json(session);
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const humanPassed = await verifyAuthHumanCheck({
        turnstileVerificationToken: String(req.body?.turnstile_verification_token || ''),
        turnstileToken: String(req.body?.turnstile_token || ''),
        challengeToken: String(req.body?.challenge_token || ''),
        challengeNonce: String(req.body?.challenge_nonce || ''),
        remoteIp: req.ip,
      });
      if (!humanPassed) {
        res.status(400).json({ error: 'Complete the Cloudflare Turnstile check before signing in.' });
        return;
      }

      const email = String(req.body?.email || '');
      const password = String(req.body?.password || '');
      const result = authenticateUser({ email, password });
      res.json(result);
    } catch (err) {
      res.status(401).json({ error: errorMessage(err) });
    }
  });

  app.post('/api/auth/login/verify-2fa', (req, res) => {
    try {
      const mfaChallengeToken = String(req.body?.mfa_challenge_token || '');
      const code = String(req.body?.code || '');
      const session = verifyMfaLogin({ mfaChallengeToken, code });
      res.json(session);
    } catch (err) {
      res.status(401).json({ error: errorMessage(err) });
    }
  });

  // Forgot Password: verifies Turnstile + rate limit, stores hashed single-use token, sends real email link
  app.post('/api/auth/forgot-password', async (req, res) => {
    try {
      const humanPassed = await verifyAuthHumanCheck({
        turnstileVerificationToken: String(req.body?.turnstile_verification_token || ''),
        turnstileToken: String(req.body?.turnstile_token || ''),
        challengeToken: String(req.body?.challenge_token || ''),
        challengeNonce: String(req.body?.challenge_nonce || ''),
        remoteIp: req.ip,
      });
      if (!humanPassed) {
        res.status(400).json({ error: 'Complete the Cloudflare Turnstile check before requesting a reset link.' });
        return;
      }

      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }

      const ipKey = `ip:${req.ip || 'unknown'}`;
      const emailKey = `email:${email}`;
      if (!checkPasswordResetRateLimit(ipKey) || !checkPasswordResetRateLimit(emailKey)) {
        res.status(429).json({
          error: 'Too many password reset requests. Wait 15 minutes before requesting another email.',
        });
        return;
      }

      const emailCfg = getEmailTransportConfig();
      if (!emailCfg.configured) {
        res.status(503).json({
          error:
            'Password reset email delivery is not configured yet. Add RESEND_API_KEY (or SMTP_HOST, SMTP_USER, and SMTP_PASS) in Secrets or .env to send reset links.',
        });
        return;
      }

      const reqResult = createPasswordResetRequest(email);
      if (reqResult.userFound && reqResult.rawToken && reqResult.email) {
        const resetUrl = buildSafePasswordResetUrl(reqResult.rawToken, {
          requestProtocol: req.protocol,
          requestHost: req.get('host'),
        });
        await sendPasswordResetEmail({
          toEmail: reqResult.email,
          displayName: reqResult.displayName || 'Trader',
          resetUrl,
          expiresMinutes: reqResult.expiresMinutes,
        });
      }

      res.json({
        ok: true,
        message:
          'If an account matches that email, a password reset link has been sent. Check your inbox and spam folder — the link expires in 30 minutes.',
      });
    } catch (err) {
      if (err instanceof EmailTransportNotConfiguredError) {
        res.status(503).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: errorMessage(err) });
    }
  });

  // Verify email reset link token via POST body (keeps secret token out of query/access logs)
  app.post('/api/auth/reset-password/verify', (req, res) => {
    const token = String(req.body?.token || '').trim();
    const result = verifyPasswordResetToken(token);
    if (!result.valid) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  // Confirm new strong combination password using the verified single-use email token
  app.post('/api/auth/reset-password/confirm', (req, res) => {
    try {
      const token = String(req.body?.token || '').trim();
      const newPassword = String(req.body?.new_password || '');
      const result = confirmPasswordReset({ rawToken: token, newPassword });
      res.json({
        ok: true,
        email: result.email,
        message: 'Your password has been updated. You can now log in with your new password.',
      });
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // Profile & Security Management (Display Name, Strong Password Change, TOTP Authenticator 2FA)
  app.get('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  app.put('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const displayName = String(req.body?.display_name || '');
      const user = updateProfileName(req.authUser!.id, displayName);
      res.json({ user });
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  app.put('/api/profile/password', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const currentPassword = String(req.body?.current_password || '');
      const newPassword = String(req.body?.new_password || '');
      changeUserPassword({
        userId: req.authUser!.id,
        currentPassword,
        newPassword,
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  app.post('/api/profile/2fa/setup', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const setup = await beginTotpSetup(req.authUser!.id);
      res.json(setup);
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  app.post('/api/profile/2fa/enable', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const code = String(req.body?.code || '');
      const result = confirmAndEnableTotp(req.authUser!.id, code);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  app.post('/api/profile/2fa/disable', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const password = String(req.body?.password || '');
      const user = disableTotpForUser(req.authUser!.id, password);
      res.json({ user });
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  // Protected Watchlist quotes for active market & provider
  app.get('/api/watchlist', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const account = getAccount(userId);
      const marketParam: MarketRegion =
        req.query.market === 'NSE'
          ? 'NSE'
          : req.query.market === 'BSE'
            ? 'BSE'
            : req.query.market === 'US'
              ? 'US'
              : account.market;
      const items = await getWatchlistQuotes(marketParam, account.data_provider);
      res.json({ market: marketParam, items });
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  // Protected Full Combined Analysis (Market OHLCV + ML + Deterministic Risk + Multi-Source RAG + Tips + Portfolio)
  app.get('/api/analyze/:ticker', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const horizon =
        req.query.horizon === 'INTRADAY'
          ? 'INTRADAY'
          : req.query.horizon === 'SWING'
            ? 'SWING'
            : undefined;
      const log = req.query.log === '1' || req.query.log === 'true';
      const refreshRag = req.query.refreshRag === '1';
      const retrain = req.query.retrain === '1';

      const analysis = await runFullTickerAnalysis(userId, String(req.params.ticker), {
        horizon,
        forceRefreshRag: refreshRag,
        forceRetrain: retrain,
        recordSignalLog: log,
      });
      res.json(analysis);
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  // Dedicated ML retrain endpoint
  app.post('/api/ml/retrain/:ticker', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const horizon =
        req.body?.horizon === 'INTRADAY'
          ? 'INTRADAY'
          : req.body?.horizon === 'SWING'
            ? 'SWING'
            : undefined;
      const analysis = await runFullTickerAnalysis(userId, String(req.params.ticker), {
        horizon,
        forceRetrain: true,
        recordSignalLog: true,
      });
      res.json({
        ml_signal: analysis.ml_signal,
        risk_evaluation: analysis.risk_evaluation,
      });
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  // Dedicated Recency-Aware RAG retrieval endpoint
  app.get('/api/rag/:ticker', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const account = getAccount(userId);
      const ticker = normalizeTicker(String(req.params.ticker), account.market);
      const maxAgeHours = Math.max(1, Math.min(720, Number(req.query.maxAgeHours) || 72));
      const query =
        typeof req.query.q === 'string' && req.query.q.trim()
          ? req.query.q.trim()
          : 'earnings guidance revenue upgrade downgrade lawsuit fed rates tariff momentum catalyst';
      const refresh = req.query.refresh === '1';

      await ingestTickerNews(ticker, refresh);
      const result = retrieveRecentCatalysts(ticker, query, { maxAgeHours, topK: 8 });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  // Deterministic Risk Evaluation preview
  app.post('/api/risk/evaluate', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const rawTicker = String(req.body?.ticker || '');
      const side: TradeSide = req.body?.side === 'SELL' ? 'SELL' : 'BUY';
      const requestedShares =
        req.body?.quantity !== undefined ? Number(req.body.quantity) : undefined;

      const analysis = await runFullTickerAnalysis(userId, rawTicker, {
        side,
        requestedShares,
        recordSignalLog: false,
      });
      res.json(analysis.risk_evaluation);
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  // Portfolio snapshot
  app.get('/api/portfolio', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const portfolio = await buildPortfolioSnapshot(req.authUser!.id);
      res.json(portfolio);
    } catch (err) {
      res.status(500).json({ error: errorMessage(err) });
    }
  });

  // Execute Paper Trade
  app.post('/api/trades/execute', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const rawTicker = String(req.body?.ticker || '');
      const side: TradeSide = req.body?.side === 'SELL' ? 'SELL' : 'BUY';
      const quantity = Number(req.body?.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isInteger(quantity)) {
        res.status(400).json({ error: 'Order quantity must be a positive whole number of shares.' });
        return;
      }

      const analysis = await runFullTickerAnalysis(userId, rawTicker, {
        side,
        requestedShares: quantity,
        recordSignalLog: false,
      });

      const risk = analysis.risk_evaluation;
      if (!risk.risk_approved) {
        res.status(422).json({
          error: risk.rejection_reasons.join(' '),
          risk_evaluation: risk,
        });
        return;
      }

      const result = executePaperTradeInDb({
        userId,
        ticker: analysis.ticker,
        side,
        quantity,
        marketPrice: analysis.quote.price,
        stopLoss: risk.stop_loss,
        takeProfit: risk.take_profit,
        slippageBps: analysis.portfolio.account.slippage_bps,
        brokerageFee: analysis.portfolio.account.brokerage_fee,
      });

      const updatedPortfolio = await buildPortfolioSnapshot(userId, {
        [analysis.ticker]: analysis.quote.price,
      });

      res.json({
        trade: result.trade,
        portfolio: updatedPortfolio,
      });
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  // Signal audit logs
  app.get('/api/signals', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const limit = Number(req.query.limit) || 50;
      const logs = getSignalLogs(limit, req.authUser!.id);
      res.json({ logs });
    } catch (err) {
      res.status(500).json({ error: errorMessage(err) });
    }
  });

  // Account & Risk Configuration update (including Market Data Provider selection)
  app.put('/api/account/config', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const body = req.body ?? {};
      const updates: Parameters<typeof updateAccountConfig>[0] = {};
      if (body.max_risk_per_trade_pct !== undefined) {
        updates.max_risk_per_trade_pct = Number(body.max_risk_per_trade_pct);
      }
      if (body.max_open_exposure_pct !== undefined) {
        updates.max_open_exposure_pct = Number(body.max_open_exposure_pct);
      }
      if (body.max_daily_loss_pct !== undefined) {
        updates.max_daily_loss_pct = Number(body.max_daily_loss_pct);
      }
      if (body.slippage_bps !== undefined) {
        updates.slippage_bps = Number(body.slippage_bps);
      }
      if (body.brokerage_fee !== undefined) {
        updates.brokerage_fee = Number(body.brokerage_fee);
      }
      if (body.market === 'US' || body.market === 'NSE' || body.market === 'BSE') {
        updates.market = body.market as MarketRegion;
      }
      if (body.horizon === 'SWING' || body.horizon === 'INTRADAY') {
        updates.horizon = body.horizon as TradingHorizon;
      }
      if (
        body.data_provider === 'NASDAQ' ||
        body.data_provider === 'YFINANCE' ||
        body.data_provider === 'ALPACA'
      ) {
        updates.data_provider = body.data_provider as DataProviderPreference;
      }

      updateAccountConfig(updates, userId);
      const portfolio = await buildPortfolioSnapshot(userId);
      res.json(portfolio);
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  // Reset Paper Account
  app.post('/api/account/reset', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const market: MarketRegion | undefined =
        req.body?.market === 'NSE'
          ? 'NSE'
          : req.body?.market === 'BSE'
            ? 'BSE'
            : req.body?.market === 'US'
              ? 'US'
              : undefined;
      const customCapital =
        req.body?.initial_capital !== undefined ? Number(req.body.initial_capital) : undefined;
      resetPaperAccount(market, customCapital, userId);
      const portfolio = await buildPortfolioSnapshot(userId);
      res.json(portfolio);
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
    }
  });

  // Grounded Gemini Financial Synthesizer & Copilot endpoint
  app.post('/api/copilot/synthesize', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const rawTicker = String(req.body?.ticker || 'AAPL');
      const userQuestion =
        typeof req.body?.question === 'string' ? req.body.question.slice(0, 500) : undefined;

      const analysis = await runFullTickerAnalysis(userId, rawTicker, {
        recordSignalLog: true,
      });

      const synthesis = await synthesizeCopilotBrief({
        quote: analysis.quote,
        mlSignal: analysis.ml_signal,
        riskEvaluation: analysis.risk_evaluation,
        ragContext: analysis.rag_context,
        tradingTips: analysis.trading_tips,
        portfolio: analysis.portfolio,
        userQuestion,
      });

      res.json(synthesis);
    } catch (err) {
      const message = errorMessage(err);
      const status =
        message.includes('GEMINI_API_KEY') || message.includes('API_KEY')
          ? 503
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
      res.status(status).json({ error: message });
    }
  });

  // Mount Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const match = /^\/ws\/quotes\/([^/]+)$/.exec(reqUrl.pathname);
    if (!match) {
      socket.destroy();
      return;
    }

    const token = reqUrl.searchParams.get('token') || '';
    const user = verifySessionToken(token);
    if (!user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    const rawTicker = decodeURIComponent(match[1]);
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request, rawTicker, user);
    });
  });

  wss.on(
    'connection',
    (ws: WebSocket, _req: http.IncomingMessage, rawTicker: string, user: AuthUser) => {
      let ticker: string;
      try {
        const account = getAccount(user.id);
        ticker = normalizeTicker(rawTicker, account.market);
      } catch {
        ws.close(1008, 'Invalid ticker');
        return;
      }

      const sendTick = async () => {
        if (ws.readyState !== WebSocket.OPEN) return;
        try {
          const account = getAccount(user.id);
          const quote = await getStreamingTick(ticker, account.data_provider);
          const positions = getPositions(user.id);
          const pos = positions.find((p) => p.ticker === ticker);
          const unrealizedPnl = pos
            ? round2((quote.price - pos.avg_entry_price) * pos.quantity)
            : 0;
          const unrealizedPnlPct =
            pos && pos.avg_entry_price > 0
              ? round2(((quote.price - pos.avg_entry_price) / pos.avg_entry_price) * 100)
              : 0;

          ws.send(
            JSON.stringify({
              type: 'quote_tick',
              quote,
              position_unrealized_pnl: unrealizedPnl,
              position_unrealized_pnl_pct: unrealizedPnlPct,
            })
          );
        } catch {
          // Ignore transient tick errors
        }
      };

      void sendTick();
      const interval = setInterval(() => {
        void sendTick();
      }, 2500);

      ws.on('close', () => {
        clearInterval(interval);
      });
    }
  );

  server.listen(PORT, '0.0.0.0', () => {
    const turnstile = getTurnstileConfig();
    console.log(`HydQuant server listening on http://localhost:${PORT}`);
    console.log(
      turnstile.usingTestKeys
        ? 'Cloudflare Turnstile: TEST MODE (set both TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY in .env for live widget)'
        : 'Cloudflare Turnstile: LIVE keys loaded from environment'
    );
  });
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

void startServer();
