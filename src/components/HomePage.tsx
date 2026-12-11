import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ArrowUpRight, Loader2, Search, ShieldCheck } from 'lucide-react';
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
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#0A0A0A] text-[#F5F5F5]">
      {/* CRED-Inspired Seamless Top Navigation Bar (Merged Over Hero) */}
      <header className="sticky top-0 z-30 bg-gradient-to-b from-[#0A0A0A]/80 via-[#0A0A0A]/35 to-transparent backdrop-blur-[2px]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 md:gap-8">
          {/* Zone 1: Brand Monogram */}
          <a
            href="#top"
            className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C27D]"
          >
            <HydQuantLogo size="md" />
          </a>

          {/* Zone 2: Desktop-only 4 clean single-line nav links */}
          <nav
            aria-label="Homepage sections"
            className="hidden md:flex items-center gap-8 text-xs font-semibold uppercase tracking-[0.14em] text-neutral-400"
          >
            <a
              href="#predictions"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Price Predictions
            </a>
            <a
              href="#how-it-works"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#paper-trading"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Paper Trading
            </a>
            <a
              href="#safety"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Risk Guardrails
            </a>
          </nav>

          {/* Zone 3: Sign In + CRED NeoPOP High-Contrast White CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex min-h-[40px] items-center gap-1 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-neutral-300 hover:text-white transition-colors whitespace-nowrap"
            >
              <span>Sign in</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="cred-btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-[2px] px-5 py-2 text-xs font-bold uppercase tracking-[0.12em] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C27D]"
            >
              <span>Start Free</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="-mt-16 flex-1">
        {/* CRED Luxury Obsidian Hero — Animated Stock Graph in Background, Merged Seamlessly With Header */}
        <section className="relative overflow-hidden bg-[#0A0A0A]">
          {/* Full-bleed animated stock candlestick & target trajectory background */}
          <ProfitGainVisualizer variant="backdrop" />

          {/* Foreground CRED Editorial Typography & CTAs */}
          <div className="relative z-10 mx-auto max-w-4xl px-4 pb-16 pt-28 text-center sm:px-6 sm:pb-24 sm:pt-36 lg:pb-28 lg:pt-40">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center justify-center"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#E5C27D]">
                AI Stock Price Predictions · Zero-Risk Paper Trading
              </p>

              <h1 className="mt-5 font-editorial text-4xl font-bold leading-[1.04] tracking-tight text-white sm:text-6xl lg:text-[4.25rem] [text-wrap:balance]">
                know where a stock is headed. practice with zero risk.
              </h1>

              <p className="mt-6 max-w-2xl text-sm leading-relaxed text-neutral-300 sm:text-base lg:text-lg">
                HydQuant estimates a clear <strong className="text-white">target price</strong> and{' '}
                <strong className="text-white">safe stop-loss</strong> for any NSE, BSE, or US stock — then lets you practice buying and selling with virtual paper money so you learn before risking real cash.
              </p>

              <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="cred-btn-primary inline-flex min-h-[48px] items-center gap-2 rounded-[2px] px-8 py-3 text-xs font-bold uppercase tracking-[0.14em] whitespace-nowrap"
                >
                  <span>Start Paper Trading Free</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a
                  href="#predictions"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-[2px] border border-white/25 bg-[#0A0A0A]/70 px-7 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white backdrop-blur-sm hover:border-white/55 hover:bg-white/[0.06] transition-colors whitespace-nowrap"
                >
                  See Estimated Prices
                </a>
              </div>

              {/* Clean Unboxed Proof Strip */}
              <div className="mt-12 grid w-full max-w-2xl grid-cols-3 gap-3 border-t border-white/15 pt-7 sm:gap-8">
                <div>
                  <div className="font-mono text-sm font-bold text-white whitespace-nowrap sm:text-lg">
                    Target Price
                  </div>
                  <div className="mt-1 text-[11px] leading-snug text-neutral-300 sm:text-xs">
                    Estimated 5–10 day forecast
                  </div>
                </div>
                <div>
                  <div className="font-mono text-sm font-bold text-[#E5C27D] whitespace-nowrap sm:text-lg">
                    ₹1L / $10K
                  </div>
                  <div className="mt-1 text-[11px] leading-snug text-neutral-300 sm:text-xs">
                    Virtual paper cash to practice
                  </div>
                </div>
                <div>
                  <div className="font-mono text-sm font-bold text-white whitespace-nowrap sm:text-lg">
                    NSE/BSE/US
                  </div>
                  <div className="mt-1 text-[11px] leading-snug text-neutral-300 sm:text-xs">
                    Search any listed stock
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Live Stock Price Predictions Board (Current Price -> Estimated Target Price) */}
        <section
          id="predictions"
          className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20"
        >
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E5C27D]">
                Live Market Forecasts
              </p>
              <h2 className="mt-2 font-editorial text-3xl font-bold tracking-tight text-white sm:text-4xl">
                live stock price predictions
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-neutral-400">
                Every stock below shows today&apos;s live price next to our model&apos;s{' '}
                <span className="text-white font-medium">Estimated Target Price</span> for the next 5–10 trading days. Click any stock to inspect the full chart, news impact, and paper trade ticket.
              </p>
            </div>

            <div
              role="group"
              aria-label="Filter homepage stocks by exchange"
              className="inline-flex flex-wrap border border-white/15 bg-[#121212] p-1"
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
                  className={`min-h-[38px] rounded-[2px] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.08em] transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-white text-[#0A0A0A]'
                      : 'text-neutral-400 hover:text-white'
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
                className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 animate-spin text-[#E5C27D]"
                aria-hidden="true"
              />
            ) : (
              <Search
                className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-neutral-500"
                aria-hidden="true"
              />
            )}
            <input
              id="homepage-company-search"
              type="text"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ANY listed NSE, BSE, or US company (e.g. Reliance, Tata Motors, Bajaj Finance, Nvidia, Apple)..."
              className="min-h-[50px] w-full rounded-[2px] border border-white/15 bg-[#121212] py-3 pr-4 pl-11 text-sm text-white placeholder:text-neutral-500 focus:border-[#E5C27D] focus:outline-none"
            />
          </div>

          {searchQuery.trim().length > 0 && (
            <div className="mb-8 rounded-[2px] border border-[#E5C27D]/30 bg-[#121212] p-4">
              <div className="mb-3 flex items-center justify-between text-xs text-neutral-400">
                <span>
                  Search results for &ldquo;
                  <strong className="text-white">{searchQuery.trim()}</strong>
                  &rdquo; ({activeTab === 'ALL' ? 'NSE, BSE & US' : activeTab})
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="font-semibold text-[#E5C27D] hover:underline"
                >
                  Clear search
                </button>
              </div>
              {searchResults.length === 0 && !isSearching ? (
                <div className="py-4 text-center text-xs text-neutral-500">
                  No matching stocks found. Try another company name or ticker symbol.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {searchResults.map((item) => (
                    <button
                      key={item.ticker}
                      type="button"
                      onClick={() => onOpenAuth('login', item.ticker)}
                      className="group flex flex-col justify-between rounded-[2px] border border-white/10 bg-[#171717] p-3.5 text-left hover:border-[#E5C27D]/60 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-white">
                              {item.ticker}
                            </span>
                            <span className="text-[10px] font-semibold text-[#E5C27D]">
                              · {item.exchange}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-xs text-neutral-400">
                            {item.name}
                          </div>
                        </div>
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 text-neutral-500 group-hover:text-white"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="mt-2.5 text-[11px] text-neutral-500">
                        Open Price Forecast · {item.currency}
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
                  className="h-36 rounded-[2px] border border-white/10 bg-[#121212]"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {visibleStocks.map((stock, idx) => {
                const posToday = stock.changePct >= 0;
                const estPrice = stock.estimatedTargetPrice ?? stock.price;
                const estMove = stock.expectedMovePct ?? 0;
                const estPos = estMove >= 0;
                return (
                  <motion.button
                    key={stock.ticker}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.25) }}
                    onClick={() => onOpenAuth('login', stock.ticker)}
                    className="group flex flex-col justify-between rounded-[2px] border border-white/10 bg-[#121212] p-4 text-left hover:border-white/35 hover:bg-[#161616] transition-colors"
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-sm font-bold text-white">
                            {stock.ticker}
                          </span>
                          <span className="text-[11px] font-medium text-neutral-500">
                            · {stock.exchange ?? stock.market}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-xs text-neutral-400">
                          {stock.name}
                        </div>
                      </div>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-neutral-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#E5C27D]"
                        aria-hidden="true"
                      />
                    </div>

                    {/* Current Price vs Estimated Target Price */}
                    <div className="mt-4 space-y-2 border-t border-white/10 pt-3 font-mono">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-sans text-[11px] text-neutral-500">Now</span>
                        <div className="flex items-baseline gap-2">
                          <span className="font-semibold text-neutral-200">
                            {formatCurrency(stock.price, stock.currency)}
                          </span>
                          <span
                            className={`text-[11px] ${
                              posToday ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {formatPercent(stock.changePct, 2, true)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-sans text-[11px] font-medium text-[#E5C27D]">
                          Est. Target
                        </span>
                        <div className="flex items-baseline gap-2">
                          <span className="font-bold text-white">
                            {formatCurrency(estPrice, stock.currency)}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              estPos ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {formatPercent(estMove, 1, true)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-white/5 pt-2 text-[11px] text-neutral-500">
                      <span>
                        Up Odds:{' '}
                        <strong className="font-mono text-neutral-300">
                          {(stock.upProbabilityPct ?? 52).toFixed(0)}%
                        </strong>
                      </span>
                      <span className="font-semibold text-neutral-300 group-hover:text-[#E5C27D]">
                        Full Forecast →
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </section>

        {/* How HydQuant Works — Plain English 3-Step Guide */}
        <section
          id="how-it-works"
          className="border-t border-white/10 bg-[#0D0D0D] py-14 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E5C27D]">
              Plain-English Guide
            </p>
            <h2 className="mt-2 font-editorial text-3xl font-bold tracking-tight text-white sm:text-4xl">
              how hydquant helps you trade smarter
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-neutral-400">
              No confusing Wall Street jargon. HydQuant gives you a clear plan before you buy a single share.
            </p>

            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
              <article className="rounded-[2px] border border-white/10 bg-[#121212] p-6">
                <div className="font-mono text-xs font-bold tracking-[0.16em] text-[#E5C27D]">
                  01 / PICK A STOCK
                </div>
                <h3 className="mt-3 font-editorial text-xl font-bold text-white">
                  search any Indian or US company
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-neutral-400">
                  Open live price charts for NSE, BSE, or US stocks like Reliance, Tata Motors, HDFC Bank, Apple, or NVIDIA in one workspace.
                </p>
              </article>

              <article className="rounded-[2px] border border-white/10 bg-[#121212] p-6">
                <div className="font-mono text-xs font-bold tracking-[0.16em] text-[#E5C27D]">
                  02 / SEE THE PREDICTION
                </div>
                <h3 className="mt-3 font-editorial text-xl font-bold text-white">
                  estimated target price &amp; safety floor
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-neutral-400">
                  Our AI scans price momentum, volatility, and the latest 72-hour news to show an <strong className="text-white">Estimated Target Price</strong>, chance of going up, and a <strong className="text-white">Stop-Loss floor</strong> so you know your upside and downside before entering.
                </p>
              </article>

              <article
                id="safety"
                className="rounded-[2px] border border-white/10 bg-[#121212] p-6"
              >
                <div className="font-mono text-xs font-bold tracking-[0.16em] text-[#E5C27D]">
                  03 / TEST RISK-FREE
                </div>
                <h3 className="mt-3 font-editorial text-xl font-bold text-white">
                  auto position sizing &amp; paper execution
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-neutral-400">
                  HydQuant tells you the exact safe number of shares to buy (capping your risk at 1.5% per trade) and lets you test the trade with virtual paper money first.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Dedicated Plain-English Explanation: What Is Paper Trading For? */}
        <section
          id="paper-trading"
          className="border-t border-white/10 bg-[#0A0A0A] py-14 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="rounded-[2px] border border-[#E5C27D]/30 bg-[#121212] p-6 sm:p-10">
              <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E5C27D]">
                    Beginner Friendly · Zero Real Loss
                  </p>
                  <h2 className="mt-2 font-editorial text-3xl font-bold tracking-tight text-white sm:text-4xl">
                    what is paper trading for?
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-neutral-300 sm:text-base">
                    <strong className="text-white">Paper trading</strong> means practicing the stock market with{' '}
                    <strong className="text-[#E5C27D]">100% virtual money</strong> (₹1,00,000 for NSE/BSE or $10,000 for US stocks) using real live stock prices. Your profits, losses, fees, and portfolio track just like a real broker — except <strong className="text-white">you can never lose real money</strong>.
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-neutral-400">
                    It helps you test whether our price predictions actually work, practice setting stop-losses, and build discipline before investing real savings in a live brokerage account.
                  </p>
                </div>

                <div className="space-y-4 border-t border-white/10 pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
                  <div className="border-b border-white/10 pb-3.5">
                    <div className="font-mono text-sm font-bold text-white">
                      ₹1,00,000 / $10,000 Virtual Cash
                    </div>
                    <div className="mt-0.5 text-xs text-neutral-400">
                      Free practice balance included the moment you sign up — reset it anytime.
                    </div>
                  </div>
                  <div className="border-b border-white/10 pb-3.5">
                    <div className="font-mono text-sm font-bold text-white">
                      Real Live Market Prices
                    </div>
                    <div className="mt-0.5 text-xs text-neutral-400">
                      Fills track live NSE, BSE, and US market feeds with realistic fees &amp; slippage.
                    </div>
                  </div>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenAuth('register')}
                      className="cred-btn-primary inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[2px] px-6 py-2.5 text-xs font-bold uppercase tracking-[0.14em]"
                    >
                      <span>Create Free Paper Account</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 bg-[#0A0A0A] px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 text-xs text-neutral-400">
          <HydQuantLogo size="sm" />
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-[#E5C27D]" aria-hidden="true" />
            Educational price forecasts &amp; virtual paper trading · NSE, BSE &amp; US Equities
          </span>
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="font-semibold uppercase tracking-[0.12em] text-white hover:text-[#E5C27D] transition-colors"
          >
            Sign In / Create Account
          </button>
        </div>
      </footer>
    </div>
  );
}
