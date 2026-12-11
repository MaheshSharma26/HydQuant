import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Globe2, Loader2, LogOut, Search, User, X } from 'lucide-react';
import type {
  AuthUser,
  LiveQuote,
  MarketRegion,
  PortfolioSnapshot,
  StockSearchResult,
  TickerWatchItem,
} from '../shared/types';
import { formatCurrency, formatPercent } from '../utils/format';

interface WatchlistSidebarProps {
  user: AuthUser;
  onOpenProfile: () => void;
  onSignOut: () => void;
  market: MarketRegion;
  onSwitchMarket: (market: MarketRegion) => void;
  watchlist: TickerWatchItem[];
  selectedTicker: string;
  activeQuote: LiveQuote | null;
  onSelectTicker: (ticker: string, meta?: StockSearchResult) => void;
  portfolio: PortfolioSnapshot | null;
}

const MARKET_TABS: Array<{ id: MarketRegion; label: string }> = [
  { id: 'US', label: 'Foreign' },
  { id: 'NSE', label: 'NSE' },
  { id: 'BSE', label: 'BSE' },
];

export function WatchlistSidebar({
  user,
  onOpenProfile,
  onSignOut,
  market,
  onSwitchMarket,
  watchlist,
  selectedTicker,
  activeQuote,
  onSelectTicker,
  portfolio,
}: WatchlistSidebarProps) {
  const [tickerInput, setTickerInput] = useState('');
  const [searchAllExchanges, setSearchAllExchanges] = useState(false);
  const [searchResults, setSearchResults] = useState<StockSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  useEffect(() => {
    const query = tickerInput.trim();
    if (query.length < 1) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const marketParam = searchAllExchanges ? 'ALL' : market;
        const res = await fetch(
          `/api/market/search?q=${encodeURIComponent(query)}&market=${marketParam}&limit=12`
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
  }, [tickerInput, market, searchAllExchanges]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (searchResults.length > 0) {
      handlePickSearchResult(searchResults[0]);
      return;
    }
    const cleaned = tickerInput.trim().toUpperCase();
    if (!cleaned) return;
    onSelectTicker(cleaned);
    setTickerInput('');
    setShowDropdown(false);
    setMobileDrawerOpen(false);
  };

  const handlePickSearchResult = (item: StockSearchResult) => {
    onSelectTicker(item.ticker, item);
    setTickerInput('');
    setSearchResults([]);
    setShowDropdown(false);
    setMobileDrawerOpen(false);
  };

  const handlePickTicker = (ticker: string) => {
    onSelectTicker(ticker);
    setMobileDrawerOpen(false);
  };

  const currency =
    portfolio?.account.currency ?? (market === 'NSE' || market === 'BSE' ? 'INR' : 'USD');

  const universeLabel =
    market === 'NSE'
      ? 'Indian NSE (.NS)'
      : market === 'BSE'
        ? 'Indian BSE (.BO)'
        : 'Foreign / US';

  const placeholderText =
    market === 'NSE'
      ? 'Search NSE (Reliance, Tata, MRF...)'
      : market === 'BSE'
        ? 'Search BSE (HDFC, SBI, ITC...)'
        : 'Search US (Apple, Nvidia, TSLA...)';

  const renderSidebarBody = () => (
    <>
      {/* Market selector & Universal Live Company Search */}
      <div className="border-b border-white/10 p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
            Market Exchange
          </span>
          <span className="font-mono text-[11px] font-semibold text-[#E5C27D]">
            {market === 'US' ? 'USD' : 'INR'}
          </span>
        </div>

        <div
          role="group"
          aria-label="Target market selection"
          className="mb-3 grid grid-cols-3 border border-white/15 bg-[#0A0A0A] p-0.5"
        >
          {MARKET_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSwitchMarket(tab.id)}
              className={`min-h-[34px] rounded-[2px] px-2 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                market === tab.id
                  ? 'bg-white text-[#0A0A0A]'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <form onSubmit={handleSubmit} className="relative">
            <label htmlFor="ticker-search-input" className="sr-only">
              Search any company or ticker across NSE, BSE, and US markets
            </label>
            {isSearching ? (
              <Loader2
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#E5C27D]"
                aria-hidden="true"
              />
            ) : (
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500"
                aria-hidden="true"
              />
            )}
            <input
              id="ticker-search-input"
              type="text"
              autoComplete="off"
              value={tickerInput}
              onFocus={() => setShowDropdown(true)}
              onChange={(e) => {
                setTickerInput(e.target.value);
                setShowDropdown(true);
              }}
              placeholder={placeholderText}
              className="min-h-[40px] w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] py-1.5 pr-12 pl-8 text-xs text-white placeholder:text-neutral-600 focus:border-[#E5C27D] focus:outline-none"
            />
            <button
              type="submit"
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-[2px] px-2 py-1 text-xs font-bold text-[#E5C27D] hover:bg-white/10"
            >
              Go
            </button>
          </form>

          <div className="mt-1.5 flex items-center justify-between text-[11px] text-neutral-500">
            <span>All-company search</span>
            <button
              type="button"
              onClick={() => setSearchAllExchanges((v) => !v)}
              className="inline-flex items-center gap-1 font-semibold text-[#E5C27D] hover:underline"
            >
              <Globe2 className="h-3 w-3" aria-hidden="true" />
              <span>{searchAllExchanges ? 'All Exchanges' : `${market} Only`}</span>
            </button>
          </div>

          {showDropdown && tickerInput.trim().length > 0 && (
            <div
              role="listbox"
              aria-label="Matching companies"
              className="absolute right-0 left-0 z-40 mt-1 max-h-72 overflow-y-auto rounded-[2px] border border-white/20 bg-[#161616] shadow-2xl"
            >
              {isSearching && searchResults.length === 0 ? (
                <div className="px-3 py-3 text-xs text-neutral-400">
                  Searching all listed {searchAllExchanges ? 'NSE, BSE & US' : market} companies...
                </div>
              ) : searchResults.length === 0 ? (
                <div className="px-3 py-3 text-xs text-neutral-400">
                  No direct match. Press Go to load ticker{' '}
                  <span className="font-mono font-semibold text-white">
                    {tickerInput.trim().toUpperCase()}
                  </span>
                  .
                </div>
              ) : (
                <ul className="divide-y divide-white/10">
                  {searchResults.map((item) => (
                    <li key={item.ticker} role="option" aria-selected={item.ticker === selectedTicker}>
                      <button
                        type="button"
                        onClick={() => handlePickSearchResult(item)}
                        className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left hover:bg-white/[0.06]"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-bold text-white">
                            {item.ticker}
                          </div>
                          <div className="truncate text-[11px] text-neutral-400">
                            {item.name}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-[10px] font-bold text-[#E5C27D]">
                            {item.exchange}
                          </div>
                          <div className="max-w-[78px] truncate text-[10px] text-neutral-500">
                            {item.sector}
                          </div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Watchlist items with Estimated Target Preview */}
      <div className="flex-1 overflow-y-auto px-2 py-3">
        <div className="mb-1.5 flex items-center justify-between px-2 text-[11px] uppercase tracking-[0.12em] text-neutral-500">
          <span>{universeLabel}</span>
          <span className="font-mono text-[10px]">{watchlist.length} stocks</span>
        </div>
        <ul className="space-y-1">
          {watchlist.map((item) => {
            const active = item.ticker === selectedTicker;
            const pos = item.changePct >= 0;
            return (
              <li key={item.ticker}>
                <button
                  type="button"
                  onClick={() => handlePickTicker(item.ticker)}
                  className={`flex min-h-[48px] w-full items-center justify-between rounded-[2px] px-2.5 py-2 text-left transition-colors ${
                    active
                      ? 'border border-[#E5C27D]/45 bg-[#1B1812] text-white'
                      : 'border border-transparent text-neutral-300 hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-mono text-xs font-bold text-white">
                      {item.ticker}
                    </div>
                    <div className="truncate text-[11px] text-neutral-500">{item.name}</div>
                  </div>
                  <div className="shrink-0 text-right font-mono">
                    <div className="text-xs font-semibold text-neutral-100">
                      {formatCurrency(item.price, item.currency)}
                    </div>
                    <div
                      className={`text-[10px] font-semibold ${
                        pos ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatPercent(item.changePct, 2, true)}
                      {item.estimatedTargetPrice ? (
                        <span className="ml-1 text-[#E5C27D]">
                          →{formatCurrency(item.estimatedTargetPrice, item.currency)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Compact Virtual Paper Capital Summary & Account Footer */}
      <div className="border-t border-white/10 bg-[#0D0D0D] p-4">
        {portfolio && (
          <div className="mb-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-neutral-500">Paper Equity</span>
              <span className="font-mono font-bold text-white">
                {formatCurrency(portfolio.total_equity, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-500">Virtual Cash</span>
              <span className="font-mono text-[#E5C27D]">
                {formatCurrency(portfolio.account.cash_balance, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-500">Open Exposure</span>
              <span className="font-mono text-neutral-300">
                {portfolio.open_exposure_pct.toFixed(1)}% / {portfolio.account.max_open_exposure_pct}%
              </span>
            </div>
          </div>
        )}

        <div className="border-t border-white/10 pt-3">
          <div className="mb-2.5 min-w-0">
            <div className="truncate text-xs font-bold text-white">{user.display_name}</div>
            <div className="truncate text-[11px] text-neutral-500">{user.email}</div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                onOpenProfile();
              }}
              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-[2px] border border-white/15 bg-[#161616] px-2.5 py-1.5 text-xs font-semibold text-neutral-200 hover:border-white/40 hover:text-white transition-colors whitespace-nowrap"
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Profile</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                onSignOut();
              }}
              aria-label="Log out of HydQuant"
              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-[2px] border border-rose-500/35 bg-rose-950/20 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-950/40 transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile Compact Market Strip (< lg) */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#121212] px-3.5 py-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Search all stocks and open market watchlist"
          aria-expanded={mobileDrawerOpen}
          className="inline-flex min-h-[40px] min-w-0 items-center gap-2 rounded-[2px] border border-white/15 bg-[#0A0A0A] px-2.5 py-1.5 text-left hover:border-white/35 transition-colors"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-[#E5C27D]" aria-hidden="true" />
          <span className="truncate font-mono text-xs font-bold text-white">
            {selectedTicker}
          </span>
          {activeQuote && (
            <span className="font-mono text-xs text-neutral-400 whitespace-nowrap">
              {formatCurrency(activeQuote.price, activeQuote.currency)}
            </span>
          )}
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
        </button>

        <div
          role="group"
          aria-label="Quick market switch"
          className="inline-flex shrink-0 border border-white/15 bg-[#0A0A0A] p-0.5"
        >
          {MARKET_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSwitchMarket(tab.id)}
              className={`min-h-[34px] rounded-[2px] px-2 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                market === tab.id ? 'bg-white text-[#0A0A0A]' : 'text-neutral-400'
              }`}
            >
              {tab.id}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile Slide-Over Watchlist Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Search all stocks and account menu"
        >
          <button
            type="button"
            aria-label="Close watchlist drawer"
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
          />
          <div className="relative z-10 flex h-full w-80 max-w-[88vw] flex-col border-r border-white/15 bg-[#121212] shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-white/10 bg-[#0A0A0A] px-4">
              <span className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#E5C27D]">
                All NSE, BSE &amp; US Stocks
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close markets drawer"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[2px] text-neutral-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {renderSidebarBody()}
          </div>
        </div>
      )}

      {/* Desktop Persistent Rail (lg+) */}
      <aside className="hidden lg:sticky lg:top-14 lg:flex lg:h-[calc(100vh-3.5rem)] lg:w-72 lg:shrink-0 lg:flex-col lg:border-r lg:border-white/10 lg:bg-[#111111]">
        {renderSidebarBody()}
      </aside>
    </>
  );
}
