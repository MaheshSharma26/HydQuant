import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Loader2, Search, ShieldCheck } from 'lucide-react';
import type { PublicMarketOverview, StockSearchResult, TickerWatchItem } from '../shared/types';
import { formatCurrency, formatPercent } from '../utils/format';
import { HydQuantLogo } from './HydQuantLogo';
import { ProfitGainVisualizer } from './ProfitGainVisualizer';

interface HomePageProps {
  onOpenAuth: (mode: 'login' | 'register', preselectTicker?: string) => void;
}

type MarketTab = 'ALL' | 'NSE' | 'BSE' | 'US';

export function HomePage({ onOpenAuth }: HomePageProps) {
  const [overview, setOverview] = useState<PublicMarketOverview | null>(null);
  const [activeTab, setActiveTab] = useState<MarketTab>('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<StockSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/market/search?q=${encodeURIComponent(q)}&market=${activeTab}&limit=12`
        );
        if (res.ok && !cancelled) {
          const data = (await res.json()) as { items: StockSearchResult[] };
          setSearchResults(data.items ?? []);
        }
      } catch {
        // Non-fatal
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, activeTab]);

  useEffect(() => {
    let active = true;
    const loadOverview = async () => {
      try {
        const res = await fetch('/api/public/market-overview');
        if (res.ok && active) {
          setOverview((await res.json()) as PublicMarketOverview);
        }
      } catch {
        // Non-fatal
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void loadOverview();
    return () => {
      active = false;
    };
  }, []);

  const visibleStocks: TickerWatchItem[] = (() => {
    if (!overview) return [];
    if (activeTab === 'NSE') return overview.nse;
    if (activeTab === 'BSE') return overview.bse;
    if (activeTab === 'US') return overview.us;
    return [
      ...overview.nse.slice(0, 4),
      ...overview.bse.slice(0, 4),
      ...overview.us.slice(0, 4),
    ];
  })();

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-white text-[#0B1F4B]">
      {/* Alpaca-Inspired Signature Bright Yellow (#FCD72B) Top Header Bar */}
      <header className="sticky top-0 z-30 border-b border-amber-400/70 bg-[#FCD72B]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 md:gap-8">
          {/* Zone 1: Brand Logo + Name */}
          <a
            href="#top"
            className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1F4B]"
          >
            <HydQuantLogo size="md" />
          </a>

          {/* Zone 2: Desktop-only 4 clean single-line nav links */}
          <nav
            aria-label="Homepage sections"
            className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#0B1F4B]/85"
          >
            <a
              href="#markets"
              className="hover:text-[#0B1F4B] transition-colors whitespace-nowrap shrink-0"
            >
              Markets
            </a>
            <a
              href="#engine"
              className="hover:text-[#0B1F4B] transition-colors whitespace-nowrap shrink-0"
            >
              Profit Engine
            </a>
            <a
              href="#risk-sizing"
              className="hover:text-[#0B1F4B] transition-colors whitespace-nowrap shrink-0"
            >
              Risk Sizing
            </a>
            <a
              href="#news-tips"
              className="hover:text-[#0B1F4B] transition-colors whitespace-nowrap shrink-0"
            >
              News &amp; Tips
            </a>
          </nav>

          {/* Zone 3: Alpaca-style Sign In + Primary Navy Pill CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex min-h-[40px] items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-[#0B1F4B] hover:bg-[#0B1F4B]/10 transition-colors whitespace-nowrap"
            >
              <span>Sign in</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#0B1F4B] px-5 py-2 text-xs font-bold text-[#FCD72B] hover:bg-[#15316F] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1F4B]"
            >
              <span>Get started</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Alpaca-Inspired Sunlit Golden Glow -> Crisp White Hero Section with Market Going Up Animation */}
        <section className="relative overflow-hidden border-b border-amber-200/80 bg-[radial-gradient(ellipse_at_top,_#FDE047_0%,_#FEF9C3_36%,_#FFFFFF_76%)]">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col justify-center lg:col-span-6"
            >
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B1F4B] sm:text-5xl [text-wrap:balance]">
                Predictive Quantitative ML &amp; Rising Market Intelligence
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-700 sm:text-base">
                HydQuant pairs calibrated Walk-Forward ML signals, High-Risk vs. Low-Risk allocation guidance, and deterministic risk sizing with 72-hour multi-source news impact scoring and Nasdaq market feeds.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#0B1F4B] px-6 py-2.5 text-sm font-bold text-[#FCD72B] shadow-sm hover:bg-[#15316F] transition-colors whitespace-nowrap"
                >
                  <span>Start Paper Trading</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="inline-flex min-h-[46px] items-center rounded-full border-2 border-[#0B1F4B]/20 bg-white px-5 py-2.5 text-sm font-bold text-[#0B1F4B] hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors whitespace-nowrap"
                >
                  Sign In to Desk
                </button>
              </div>

              {/* Clean Unboxed Proof Metrics */}
              <div className="mt-8 grid grid-cols-3 gap-4 border-t border-amber-300/60 pt-5">
                <div>
                  <div className="font-mono text-lg font-extrabold text-[#0B1F4B] sm:text-xl">
                    NSE + BSE
                  </div>
                  <div className="text-xs text-slate-600">&amp; Foreign US Stocks</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-extrabold text-[#1D4ED8] sm:text-xl">
                    Walk-Forward
                  </div>
                  <div className="text-xs text-slate-600">Calibrated ML Signals</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-extrabold text-[#0B1F4B] sm:text-xl">
                    72h News
                  </div>
                  <div className="text-xs text-slate-600">Multi-Source Impact</div>
                </div>
              </div>
            </motion.div>

            {/* Right Column: Prominent Animated "Market Going Up" Showcase */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col justify-center lg:col-span-6"
            >
              <ProfitGainVisualizer variant="hero" />
            </motion.div>
          </div>
        </section>

        {/* Live Indian (NSE & BSE) + Foreign Stock Board & Universal All-Company Search */}
        <section id="markets" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0B1F4B]">
                Live Indian (NSE &amp; BSE) &amp; Foreign Stocks
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Inspect live quotes across Bombay Stock Exchange (.BO), National Stock Exchange (.NS), and US equities — or search any listed company below.
              </p>
            </div>

            <div
              role="group"
              aria-label="Filter homepage stocks by exchange"
              className="inline-flex flex-wrap rounded-full border border-amber-300 bg-[#FFFBEB] p-1"
            >
              {(
                [
                  { id: 'ALL', label: 'All Markets' },
                  { id: 'NSE', label: 'India · NSE' },
                  { id: 'BSE', label: 'India · BSE' },
                  { id: 'US', label: 'Foreign · US' },
                ] as Array<{ id: MarketTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-[#0B1F4B] text-[#FCD72B] shadow-xs'
                      : 'text-[#0B1F4B]/75 hover:text-[#0B1F4B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Universal All-Company Search */}
          <div className="relative mb-6">
            <label htmlFor="homepage-company-search" className="sr-only">
              Search any listed NSE, BSE, or Foreign US company
            </label>
            {isSearching ? (
              <Loader2
                className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 animate-spin text-[#1D4ED8]"
                aria-hidden="true"
              />
            ) : (
              <Search
                className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#0B1F4B]/45"
                aria-hidden="true"
              />
            )}
            <input
              id="homepage-company-search"
              type="text"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ALL listed NSE, BSE & US companies by name or symbol (e.g. Zomato, Bajaj Finance, MRF, Adani, Palantir, Nvidia)..."
              className="min-h-[48px] w-full rounded-xl border-2 border-amber-300/90 bg-white py-2.5 pr-4 pl-11 text-sm text-[#0B1F4B] shadow-2xs placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          {searchQuery.trim().length > 0 && (
            <div className="mb-6 rounded-xl border border-blue-200 bg-[#F8FAFF] p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Search results for &ldquo;
                  <strong className="text-[#0B1F4B]">{searchQuery.trim()}</strong>
                  &rdquo; ({activeTab === 'ALL' ? 'NSE, BSE & US' : activeTab})
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="font-semibold text-[#1D4ED8] hover:underline"
                >
                  Clear search
                </button>
              </div>
              {searchResults.length === 0 && !isSearching ? (
                <div className="py-4 text-center text-xs text-slate-500">
                  No matching equities found. Try another company name or ticker symbol.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {searchResults.map((item) => (
                    <button
                      key={item.ticker}
                      type="button"
                      onClick={() => onOpenAuth('login', item.ticker)}
                      className="group flex flex-col justify-between rounded-lg border border-amber-200 bg-white p-3 text-left hover:border-[#1D4ED8] hover:bg-blue-50/40 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-[#0B1F4B]">
                              {item.ticker}
                            </span>
                            <span className="text-[10px] font-bold text-[#1D4ED8]">
                              · {item.exchange}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-xs text-slate-700">
                            {item.name}
                          </div>
                        </div>
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#1D4ED8]"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="mt-2 text-[11px] text-slate-500">
                        {item.sector} · {item.currency}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {isLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-pulse">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-24 rounded-xl border border-amber-200/80 bg-[#FFFDF4]"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {visibleStocks.map((stock, idx) => {
                const pos = stock.changePct >= 0;
                return (
                  <motion.button
                    key={stock.ticker}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.25) }}
                    onClick={() => onOpenAuth('login', stock.ticker)}
                    className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#1D4ED8] hover:bg-[#FFFDF5] transition-colors"
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-sm font-bold text-[#0B1F4B]">
                            {stock.ticker}
                          </span>
                          <span className="text-[11px] font-semibold text-[#1D4ED8]">
                            · {stock.exchange ?? stock.market}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-xs text-slate-600">{stock.name}</div>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1D4ED8]"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="mt-3 flex items-baseline justify-between border-t border-slate-100 pt-2.5 font-mono">
                      <span className="text-sm font-bold text-[#0B1F4B]">
                        {formatCurrency(stock.price, stock.currency)}
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          pos ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatPercent(stock.changePct, 2, true)}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </section>

        {/* Asymmetric Capability Grid */}
        <section
          id="engine"
          className="border-t border-amber-200/80 bg-[#FFFDF5] py-12 lg:py-16"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0B1F4B]">
              Built for Disciplined Quantitative Paper Trading
            </h2>

            <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
              <article className="rounded-xl border border-amber-300/80 bg-white p-6 lg:col-span-7">
                <h3 className="font-display text-base font-bold text-[#0B1F4B]">
                  01. Walk-Forward ML Signals &amp; High-Risk vs. Low-Risk Advisor
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  Every ticker is evaluated with zero-leakage Triple-Barrier labeling, Platt probability calibration, and TreeSHAP attribution. HydQuant combines ML odds, news catalysts, and volatility to advise whether a stock fits a High-Risk Growth or Low-Risk Defensive allocation.
                </p>
              </article>

              <article
                id="risk-sizing"
                className="rounded-xl border border-blue-200 bg-blue-50/70 p-6 lg:col-span-5"
              >
                <h3 className="font-display text-base font-bold text-[#0B1F4B]">
                  02. Deterministic ATR Risk Sizing &amp; Guardrails
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  Every planned allocation automatically computes ATR stop-loss and take-profit boundaries, caps per-trade downside at 1.5% of equity, and enforces portfolio exposure and daily drawdown guardrails.
                </p>
              </article>

              <article
                id="news-tips"
                className="rounded-xl border border-amber-300/80 bg-white p-6 lg:col-span-12"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="max-w-3xl">
                    <h3 className="font-display text-base font-bold text-[#0B1F4B]">
                      03. Multi-Source Market News Impact &amp; Actionable Pre-Trade Tips
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-700">
                      HydQuant scans stock-specific and macro RSS headlines across Yahoo Finance, Google News, and CNBC, defaults US quotes to the official Nasdaq Public API with Yahoo Finance fallback for NSE &amp; BSE, and protects every account with Cloudflare Turnstile verification and combination passwords.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1D4ED8] px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Create Free Account</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-amber-300/70 bg-[#FCD72B]/30 px-4 py-6 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 text-xs text-[#0B1F4B]/80">
          <HydQuantLogo size="sm" />
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
            Paper-trading &amp; quantitative decision-support · NSE, BSE &amp; US Equities
          </span>
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="font-bold text-[#1D4ED8] hover:underline"
          >
            Sign In / Create Account
          </button>
        </div>
      </footer>
    </div>
  );
}
