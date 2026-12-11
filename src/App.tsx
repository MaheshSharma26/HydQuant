import { useCallback, useEffect, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { CandlestickChart } from './components/CandlestickChart';
import { CopilotPanel } from './components/CopilotPanel';
import { HomePage } from './components/HomePage';
import { MLSignalPanel } from './components/MLSignalPanel';
import { ModelLabView } from './components/ModelLabView';
import { PortfolioView } from './components/PortfolioView';
import { PriceForecastCard } from './components/PriceForecastCard';
import { ProfileView } from './components/ProfileView';
import { ProfitGainVisualizer } from './components/ProfitGainVisualizer';
import { RagCatalystFeed } from './components/RagCatalystFeed';
import { RiskAllocationAdvisor } from './components/RiskAllocationAdvisor';
import { RiskConfigView } from './components/RiskConfigView';
import { RiskOrderTicket } from './components/RiskOrderTicket';
import { MobileBottomNav, TopBar, type WorkspaceView } from './components/TopBar';
import { TradingTipsPanel } from './components/TradingTipsPanel';
import { WatchlistSidebar } from './components/WatchlistSidebar';
import { useQuoteStream } from './hooks/useQuoteStream';
import type {
  AuthSessionResponse,
  CopilotSynthesisResponse,
  DataProviderPreference,
  FullTickerAnalysis,
  MarketRegion,
  PortfolioSnapshot,
  RAGRetrievalResult,
  RiskEvaluationOutput,
  SignalLogRecord,
  StockSearchResult,
  TickerWatchItem,
  TradeSide,
  TradingHorizon,
} from './shared/types';

interface HealthStatus {
  market_provider: string;
  alpaca_configured: boolean;
  gemini_configured: boolean;
}

function defaultTickerForMarket(market: MarketRegion): string {
  if (market === 'NSE') return 'RELIANCE.NS';
  if (market === 'BSE') return 'RELIANCE.BO';
  return 'AAPL';
}

function inferMarketFromTicker(ticker: string): MarketRegion {
  if (ticker.endsWith('.BO')) return 'BSE';
  if (ticker.endsWith('.NS')) return 'NSE';
  return 'US';
}

export default function App() {
  // Capture single-use email password-reset token from URL (if opened via email verification link)
  const [resetToken, setResetToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('reset_token')?.trim() || '';
    return token.length > 0 ? token : null;
  });

  // Unauthenticated view: animated HydQuant Homepage -> dedicated Sign In / Sign Up / Reset Page
  const [publicPage, setPublicPage] = useState<'home' | 'auth'>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('reset_token')
      ? 'auth'
      : 'home'
  );
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const [pendingTicker, setPendingTicker] = useState<string | null>(null);

  // Immediately strip reset_token from the browser address bar so it never lingers in history/Referer
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('reset_token')) {
      url.searchParams.delete('reset_token');
      const cleaned = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', cleaned || '/');
    }
  }, []);

  // Session token held strictly in React memory (never localStorage or sessionStorage)
  const [authSession, setAuthSession] = useState<AuthSessionResponse | null>(null);

  const [activeView, setActiveView] = useState<WorkspaceView>('desk');
  const [market, setMarket] = useState<MarketRegion>('US');
  const [horizon, setHorizon] = useState<TradingHorizon>('SWING');
  const [selectedTicker, setSelectedTicker] = useState<string>('AAPL');
  const [watchlist, setWatchlist] = useState<TickerWatchItem[]>([]);
  const [analysis, setAnalysis] = useState<FullTickerAnalysis | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioSnapshot | null>(null);
  const [ragContext, setRagContext] = useState<RAGRetrievalResult | null>(null);
  const [ragWindowHours, setRagWindowHours] = useState<number>(72);
  const [signalLogs, setSignalLogs] = useState<SignalLogRecord[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  const [isLoadingAnalysis, setIsLoadingAnalysis] = useState<boolean>(true);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [isRefreshingRag, setIsRefreshingRag] = useState<boolean>(false);
  const [isRetraining, setIsRetraining] = useState<boolean>(false);

  const [copilotBrief, setCopilotBrief] = useState<CopilotSynthesisResponse | null>(null);
  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);

  const authToken = authSession?.token ?? null;
  const stream = useQuoteStream(authToken ? selectedTicker : '', authToken);

  const handleSignOut = useCallback(() => {
    setAuthSession(null);
    setPublicPage('home');
    setPendingTicker(null);
    setAnalysis(null);
    setPortfolio(null);
    setRagContext(null);
    setWatchlist([]);
    setSignalLogs([]);
    setCopilotBrief(null);
    setCopilotError(null);
    setAnalysisError(null);
    setActiveView('desk');
  }, []);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}): Promise<Response> => {
      const headers = new Headers(init.headers);
      if (authToken) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      const res = await fetch(input, { ...init, headers });
      if (res.status === 401) {
        handleSignOut();
      }
      return res;
    },
    [authToken, handleSignOut]
  );

  const fetchWatchlist = useCallback(
    async (targetMarket: MarketRegion) => {
      if (!authToken) return;
      try {
        const res = await authFetch(`/api/watchlist?market=${targetMarket}`);
        if (res.ok) {
          const data = (await res.json()) as { items: TickerWatchItem[] };
          setWatchlist(data.items);
        }
      } catch {
        // Non-fatal
      }
    },
    [authFetch, authToken]
  );

  const fetchSignalLogs = useCallback(async () => {
    if (!authToken) return;
    try {
      const res = await authFetch('/api/signals?limit=40');
      if (res.ok) {
        const data = (await res.json()) as { logs: SignalLogRecord[] };
        setSignalLogs(data.logs);
      }
    } catch {
      // Non-fatal
    }
  }, [authFetch, authToken]);

  const fetchAnalysis = useCallback(
    async (
      ticker: string,
      opts: { horizonOverride?: TradingHorizon; logSignal?: boolean } = {}
    ): Promise<FullTickerAnalysis | null> => {
      if (!authToken) return null;
      setIsLoadingAnalysis(true);
      setAnalysisError(null);
      try {
        const h = opts.horizonOverride ?? horizon;
        const params = new URLSearchParams({ horizon: h });
        if (opts.logSignal) params.set('log', '1');

        const res = await authFetch(
          `/api/analyze/${encodeURIComponent(ticker)}?${params.toString()}`
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Failed to analyze ${ticker}`);
        }
        const typed = data as FullTickerAnalysis;
        setAnalysis(typed);
        setSelectedTicker(typed.ticker);
        setPortfolio(typed.portfolio);
        setRagContext(typed.rag_context);
        setRagWindowHours(typed.rag_context.max_age_hours);
        setMarket(typed.portfolio.account.market);
        setHorizon(typed.horizon);
        if (opts.logSignal) {
          void fetchSignalLogs();
        }
        return typed;
      } catch (err) {
        setAnalysisError(err instanceof Error ? err.message : 'Unable to load ticker analysis.');
        return null;
      } finally {
        setIsLoadingAnalysis(false);
      }
    },
    [authFetch, authToken, horizon, fetchSignalLogs]
  );

  // Bootstrap authenticated HydQuant Trading Desk
  useEffect(() => {
    if (!authToken) return;
    let active = true;
    const init = async () => {
      setIsLoadingAnalysis(true);
      try {
        const [healthRes, portfolioRes] = await Promise.all([
          fetch('/api/health'),
          authFetch('/api/portfolio'),
        ]);
        if (healthRes.ok && active) {
          setHealth((await healthRes.json()) as HealthStatus);
        }
        let initialMarket: MarketRegion = 'US';
        let initialHorizon: TradingHorizon = 'SWING';
        if (portfolioRes.ok && active) {
          const p = (await portfolioRes.json()) as PortfolioSnapshot;
          setPortfolio(p);
          initialMarket = p.account.market;
          initialHorizon = p.account.horizon;
        }

        let targetTicker = defaultTickerForMarket(initialMarket);
        if (pendingTicker) {
          const desiredMarket = inferMarketFromTicker(pendingTicker);
          targetTicker = pendingTicker;
          if (desiredMarket !== initialMarket) {
            const cfgRes = await authFetch('/api/account/config', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ market: desiredMarket }),
            });
            if (cfgRes.ok && active) {
              const updated = (await cfgRes.json()) as PortfolioSnapshot;
              setPortfolio(updated);
              initialMarket = desiredMarket;
            }
          }
          if (active) setPendingTicker(null);
        }

        if (active) {
          setMarket(initialMarket);
          setHorizon(initialHorizon);
          setSelectedTicker(targetTicker);
        }

        await Promise.all([
          fetchWatchlist(initialMarket),
          fetchSignalLogs(),
          fetchAnalysis(targetTicker, { horizonOverride: initialHorizon, logSignal: true }),
        ]);
      } catch {
        if (active) {
          setAnalysisError('Failed to connect to HydQuant backend.');
          setIsLoadingAnalysis(false);
        }
      }
    };
    void init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  const handleSelectTicker = async (ticker: string, meta?: StockSearchResult) => {
    setCopilotBrief(null);
    setCopilotError(null);

    // If user picked a searched stock from a different exchange, switch active exchange smoothly
    const targetMarket = meta?.market ?? inferMarketFromTicker(ticker);
    if (meta && targetMarket !== market) {
      try {
        const res = await authFetch('/api/account/config', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ market: targetMarket }),
        });
        if (res.ok) {
          const updatedPortfolio = (await res.json()) as PortfolioSnapshot;
          setPortfolio(updatedPortfolio);
          setMarket(targetMarket);
          await fetchWatchlist(targetMarket);
        }
      } catch {
        // Proceed with analysis even if market switch failed
      }
    }

    const loaded = await fetchAnalysis(ticker, { logSignal: true });

    // Pin searched company into current watchlist with its real live quote if not already listed
    if (meta && loaded) {
      setWatchlist((prev) => {
        if (prev.some((w) => w.ticker === loaded.ticker)) return prev;
        return [
          {
            ticker: loaded.ticker,
            name: meta.name,
            sector: meta.sector,
            market: meta.market,
            price: loaded.quote.price,
            changePct: loaded.quote.changePct,
            currency: loaded.quote.currency,
          },
          ...prev,
        ];
      });
    }
  };

  const handleSwitchMarket = async (nextMarket: MarketRegion) => {
    if (nextMarket === market) return;
    setCopilotBrief(null);
    setCopilotError(null);
    try {
      const res = await authFetch('/api/account/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ market: nextMarket }),
      });
      if (res.ok) {
        const updatedPortfolio = (await res.json()) as PortfolioSnapshot;
        setPortfolio(updatedPortfolio);
        setMarket(nextMarket);
        const defaultTicker = defaultTickerForMarket(nextMarket);
        await Promise.all([
          fetchWatchlist(nextMarket),
          fetchAnalysis(defaultTicker, { logSignal: true }),
        ]);
      }
    } catch {
      setAnalysisError('Unable to switch market configuration.');
    }
  };

  const handleChangeHorizon = async (nextHorizon: TradingHorizon) => {
    setHorizon(nextHorizon);
    await fetchAnalysis(selectedTicker, { horizonOverride: nextHorizon, logSignal: false });
  };

  const handlePreviewRisk = async (
    side: TradeSide,
    quantity: number
  ): Promise<RiskEvaluationOutput | null> => {
    try {
      const res = await authFetch('/api/risk/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticker: selectedTicker, side, quantity }),
      });
      if (!res.ok) return null;
      return (await res.json()) as RiskEvaluationOutput;
    } catch {
      return null;
    }
  };

  const handleExecuteTrade = async (side: TradeSide, quantity: number) => {
    const res = await authFetch('/api/trades/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticker: selectedTicker, side, quantity }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Trade execution blocked by Risk Engine.');
    }
    setPortfolio(data.portfolio as PortfolioSnapshot);
    await fetchAnalysis(selectedTicker, { logSignal: false });
  };

  const handleClosePosition = async (ticker: string, quantity: number) => {
    const res = await authFetch('/api/trades/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticker, side: 'SELL', quantity }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to close paper position.');
    }
    setPortfolio(data.portfolio as PortfolioSnapshot);
    if (ticker === selectedTicker) {
      await fetchAnalysis(selectedTicker, { logSignal: false });
    }
  };

  const handleChangeRagWindow = async (hours: number) => {
    setRagWindowHours(hours);
    setIsRefreshingRag(true);
    try {
      const res = await authFetch(
        `/api/rag/${encodeURIComponent(selectedTicker)}?maxAgeHours=${hours}`
      );
      if (res.ok) {
        setRagContext((await res.json()) as RAGRetrievalResult);
      }
    } finally {
      setIsRefreshingRag(false);
    }
  };

  const handleRefreshRagFeeds = async () => {
    setIsRefreshingRag(true);
    try {
      const res = await authFetch(
        `/api/rag/${encodeURIComponent(selectedTicker)}?maxAgeHours=${ragWindowHours}&refresh=1`
      );
      if (res.ok) {
        setRagContext((await res.json()) as RAGRetrievalResult);
      }
    } finally {
      setIsRefreshingRag(false);
    }
  };

  const handleSynthesizeCopilot = async (question?: string) => {
    setIsSynthesizing(true);
    setCopilotError(null);
    try {
      const res = await authFetch('/api/copilot/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticker: selectedTicker, question }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gemini synthesis request failed.');
      }
      setCopilotBrief(data as CopilotSynthesisResponse);
      void fetchSignalLogs();
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : 'Unable to generate synthesis.');
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleRetrainModel = async () => {
    setIsRetraining(true);
    try {
      const res = await authFetch(`/api/ml/retrain/${encodeURIComponent(selectedTicker)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ horizon }),
      });
      if (res.ok) {
        await fetchAnalysis(selectedTicker, { logSignal: false });
        await fetchSignalLogs();
      }
    } finally {
      setIsRetraining(false);
    }
  };

  const handleSaveConfig = async (updates: {
    market: MarketRegion;
    horizon: TradingHorizon;
    data_provider: DataProviderPreference;
    max_risk_per_trade_pct: number;
    max_open_exposure_pct: number;
    max_daily_loss_pct: number;
    slippage_bps: number;
    brokerage_fee: number;
  }) => {
    const marketChanged = updates.market !== market;
    const res = await authFetch('/api/account/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update config.');

    const nextPortfolio = data as PortfolioSnapshot;
    setPortfolio(nextPortfolio);
    setMarket(nextPortfolio.account.market);
    setHorizon(nextPortfolio.account.horizon);

    const nextTicker = marketChanged
      ? defaultTickerForMarket(nextPortfolio.account.market)
      : selectedTicker;
    await Promise.all([
      fetchWatchlist(nextPortfolio.account.market),
      fetchAnalysis(nextTicker, { horizonOverride: nextPortfolio.account.horizon }),
    ]);
  };

  const handleResetAccount = async (targetMarket: MarketRegion) => {
    const res = await authFetch('/api/account/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ market: targetMarket }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Reset failed.');
    setPortfolio(data as PortfolioSnapshot);
    await fetchAnalysis(selectedTicker);
  };

  // Unauthenticated routes: Dynamic Animated Homepage -> Dedicated Login / Sign Up Page
  if (!authSession) {
    if (publicPage === 'home') {
      return (
        <HomePage
          onOpenAuth={(mode, preselectTicker) => {
            setAuthInitialMode(mode);
            if (preselectTicker) setPendingTicker(preselectTicker);
            setPublicPage('auth');
          }}
        />
      );
    }

    return (
      <AuthScreen
        initialMode={authInitialMode}
        initialResetToken={resetToken}
        pendingTicker={pendingTicker}
        onClearResetToken={() => setResetToken(null)}
        onBackToHome={() => {
          setResetToken(null);
          setPublicPage('home');
        }}
        onAuthenticated={(session) => {
          setResetToken(null);
          setAuthSession(session);
        }}
      />
    );
  }

  const activeQuote =
    stream.liveQuote && stream.liveQuote.ticker === selectedTicker
      ? stream.liveQuote
      : analysis?.quote ?? null;

  const currentOpenPosition = portfolio?.positions.find((p) => p.ticker === selectedTicker);

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#0A0A0A] text-[#F5F5F5]">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onRunAnalysis={() => void fetchAnalysis(selectedTicker, { logSignal: true })}
        isAnalyzing={isLoadingAnalysis}
      />

      <div className="flex flex-1 flex-col lg:flex-row">
        <WatchlistSidebar
          user={authSession.user}
          onOpenProfile={() => setActiveView('profile')}
          onSignOut={handleSignOut}
          market={market}
          onSwitchMarket={(m) => void handleSwitchMarket(m)}
          watchlist={watchlist}
          selectedTicker={selectedTicker}
          activeQuote={activeQuote}
          onSelectTicker={(t, meta) => {
            void handleSelectTicker(t, meta);
            if (activeView === 'config' || activeView === 'portfolio' || activeView === 'profile') {
              setActiveView('desk');
            }
          }}
          portfolio={portfolio}
        />

        <main className="min-w-0 flex-1 p-3.5 pb-20 sm:p-5 md:pb-6 lg:p-6">
          {analysisError && (
            <div
              role="alert"
              className="mb-5 rounded-[2px] border border-rose-500/40 bg-rose-950/35 px-4 py-3 text-xs text-rose-200"
            >
              {analysisError}
            </div>
          )}

          {activeView === 'desk' && (
            <>
              {isLoadingAnalysis && !analysis ? (
                <div className="space-y-5 animate-pulse" aria-busy="true">
                  <div className="h-44 rounded-[2px] border border-white/10 bg-[#121212]" />
                  <div className="h-[340px] rounded-[2px] border border-white/10 bg-[#121212] sm:h-[440px]" />
                </div>
              ) : (
                analysis &&
                activeQuote &&
                ragContext &&
                portfolio && (
                  <div className="space-y-5 sm:space-y-6">
                    {/* Flagship Estimated Price Prediction Card + Plain-English Paper Trading Guide */}
                    {analysis.price_forecast && (
                      <PriceForecastCard
                        forecast={analysis.price_forecast}
                        livePrice={activeQuote.price}
                        currency={activeQuote.currency}
                        paperCashBalance={portfolio.account.cash_balance}
                        market={portfolio.account.market}
                      />
                    )}

                    {/* Compact Virtual Paper Return & Live Target Ticker */}
                    <ProfitGainVisualizer
                      variant="compact"
                      equityLabel={`Paper Portfolio Return (${portfolio.account.market})`}
                      gainPctOverride={
                        portfolio.total_return_pct !== 0
                          ? portfolio.total_return_pct
                          : undefined
                      }
                    />

                    {/* Primary Visual Anchor: Interactive Candlestick Chart + Estimated Target & Barrier Overlays */}
                    <CandlestickChart
                      ticker={analysis.ticker}
                      horizon={horizon}
                      onChangeHorizon={(h) => void handleChangeHorizon(h)}
                      bars={analysis.bars}
                      ema20Series={analysis.ema20Series}
                      ema50Series={analysis.ema50Series}
                      stopLoss={analysis.risk_evaluation.stop_loss}
                      takeProfit={analysis.risk_evaluation.take_profit}
                      estimatedTargetPrice={analysis.price_forecast?.estimated_target_price}
                      quote={activeQuote}
                      wsConnected={stream.connected}
                    />

                    {/* Predictive High-Risk vs. Low-Risk Investment Decision Advisor */}
                    {analysis.risk_guidance && (
                      <RiskAllocationAdvisor
                        guidance={analysis.risk_guidance}
                        riskEvaluation={analysis.risk_evaluation}
                        availableCash={portfolio.account.cash_balance}
                      />
                    )}

                    {/* Quantitative ML Engine + Deterministic Risk Order Ticket */}
                    <div className="grid grid-cols-1 gap-5 sm:gap-6 xl:grid-cols-12">
                      <div className="xl:col-span-7">
                        <MLSignalPanel
                          signal={analysis.ml_signal}
                          currency={activeQuote.currency}
                          onOpenModelLab={() => setActiveView('model')}
                        />
                      </div>
                      <div className="xl:col-span-5">
                        <RiskOrderTicket
                          ticker={analysis.ticker}
                          initialRisk={analysis.risk_evaluation}
                          openPosition={currentOpenPosition}
                          maxRiskPct={portfolio.account.max_risk_per_trade_pct}
                          maxExposurePct={portfolio.account.max_open_exposure_pct}
                          slippageBps={portfolio.account.slippage_bps}
                          onExecuteTrade={handleExecuteTrade}
                          onPreviewRisk={handlePreviewRisk}
                        />
                      </div>
                    </div>

                    {/* Actionable Pre-Trade Tips & Checklist */}
                    <TradingTipsPanel tipsSummary={analysis.trading_tips} />

                    {/* Grounded Gemini Financial Synthesizer + Multi-Source Market News & Impact Feed */}
                    <div className="grid grid-cols-1 gap-5 sm:gap-6 xl:grid-cols-12">
                      <div className="xl:col-span-7">
                        <CopilotPanel
                          ticker={analysis.ticker}
                          synthesis={copilotBrief}
                          isLoading={isSynthesizing}
                          error={copilotError}
                          onSynthesize={handleSynthesizeCopilot}
                        />
                      </div>
                      <div className="xl:col-span-5">
                        <RagCatalystFeed
                          ragContext={ragContext}
                          maxAgeHours={ragWindowHours}
                          onChangeWindow={(h) => void handleChangeRagWindow(h)}
                          onRefreshFeeds={() => void handleRefreshRagFeeds()}
                          isRefreshing={isRefreshingRag}
                        />
                      </div>
                    </div>
                  </div>
                )
              )}
            </>
          )}

          {activeView === 'portfolio' && portfolio && (
            <PortfolioView
              portfolio={portfolio}
              onClosePosition={handleClosePosition}
              onSelectTickerAndOpenDesk={(t) => {
                setActiveView('desk');
                void handleSelectTicker(t);
              }}
            />
          )}

          {activeView === 'model' && analysis && (
            <ModelLabView
              signal={analysis.ml_signal}
              signalLogs={signalLogs}
              currency={analysis.quote.currency}
              isRetraining={isRetraining}
              onRetrainModel={handleRetrainModel}
            />
          )}

          {activeView === 'config' && portfolio && (
            <RiskConfigView
              account={portfolio.account}
              health={health}
              onSaveConfig={handleSaveConfig}
              onResetAccount={handleResetAccount}
            />
          )}

          {activeView === 'profile' && (
            <ProfileView
              user={authSession.user}
              portfolio={portfolio}
              authFetch={authFetch}
              onUserUpdated={(updatedUser) =>
                setAuthSession((prev) => (prev ? { ...prev, user: updatedUser } : prev))
              }
              onSignOut={handleSignOut}
            />
          )}
        </main>
      </div>

      <MobileBottomNav activeView={activeView} onSelectView={setActiveView} />
    </div>
  );
}
