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

  // Live debounced search across ALL NSE (.NS), BSE (.BO), and Foreign US companies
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
      const top = searchResults[0];
      handlePickSearchResult(top);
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
      ? 'Indian NSE (.NS) Watchlist'
      : market === 'BSE'
        ? 'Indian BSE (.BO) Watchlist'
        : 'Foreign / US Watchlist';

  const placeholderText =
    market === 'NSE'
      ? 'Search ALL NSE (Zomato, Bajaj, MRF...)'
      : market === 'BSE'
        ? 'Search ALL BSE (Tata, HDFC, SBI...)'
        : 'Search ALL US (Apple, Palantir, NVDA...)';

  const renderSidebarBody = () => (
    <>
      {/* Market selector (Foreign US, Indian NSE, Indian BSE) & Universal Live Company Search */}
      <div className="border-b border-amber-200/90 p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#0B1F4B]/80">Market Exchange</span>
          <span className="font-mono text-[11px] font-semibold text-[#1D4ED8]">
            {market === 'US' ? 'USD' : 'INR'}
          </span>
        </div>

        <div
          role="group"
          aria-label="Target market selection"
          className="mb-3 grid grid-cols-3 rounded-lg bg-[#FFFBEB] p-0.5 border border-amber-200"
        >
          {MARKET_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSwitchMarket(tab.id)}
              className={`min-h-[34px] rounded-md px-2 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                market === tab.id
                  ? 'bg-[#0B1F4B] text-[#FCD72B] shadow-xs'
                  : 'text-[#0B1F4B]/70 hover:text-[#0B1F4B]'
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
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#1D4ED8]"
                aria-hidden="true"
              />
            ) : (
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#0B1F4B]/45"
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
              className="min-h-[40px] w-full rounded-lg border border-amber-300/90 bg-[#FFFDF5] py-1.5 pr-12 pl-8 text-xs text-[#0B1F4B] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded px-2 py-1 text-xs font-bold text-[#1D4ED8] hover:bg-amber-100"
            >
              Go
            </button>
          </form>

          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>Live all-company search</span>
            <button
              type="button"
              onClick={() => setSearchAllExchanges((v) => !v)}
              className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
            >
              <Globe2 className="h-3 w-3" aria-hidden="true" />
              <span>{searchAllExchanges ? 'All Exchanges' : `${market} Only`}</span>
            </button>
          </div>

          {/* Live Autocomplete Dropdown covering ALL listed NSE, BSE, and US companies */}
          {showDropdown && tickerInput.trim().length > 0 && (
            <div
              role="listbox"
              aria-label="Matching companies"
              className="absolute right-0 left-0 z-40 mt-1 max-h-72 overflow-y-auto rounded-lg border border-amber-300 bg-white shadow-lg"
            >
              {isSearching && searchResults.length === 0 ? (
                <div className="px-3 py-3 text-xs text-slate-500">
                  Searching all listed {searchAllExchanges ? 'NSE, BSE & US' : market} companies...
                </div>
              ) : searchResults.length === 0 ? (
                <div className="px-3 py-3 text-xs text-slate-500">
                  No direct match. Press Go to load ticker{' '}
                  <span className="font-mono font-semibold text-[#0B1F4B]">
                    {tickerInput.trim().toUpperCase()}
                  </span>
                  .
                </div>
              ) : (
                <ul className="divide-y divide-amber-100">
                  {searchResults.map((item) => (
                    <li key={item.ticker} role="option" aria-selected={item.ticker === selectedTicker}>
                      <button
                        type="button"
                        onClick={() => handlePickSearchResult(item)}
                        className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left hover:bg-amber-50"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-bold text-[#0B1F4B]">
                            {item.ticker}
                          </div>
                          <div className="truncate text-[11px] text-slate-600">
                            {item.name}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-[10px] font-bold text-[#1D4ED8]">
                            {item.exchange}
                          </div>
                          <div className="max-w-[78px] truncate text-[10px] text-slate-400">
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

      {/* Watchlist items */}
      <div className="flex-1 overflow-y-auto px-2 py-3">
        <div className="mb-1.5 flex items-center justify-between px-2 text-xs font-semibold text-slate-500">
          <span>{universeLabel}</span>
          <span className="font-mono text-[10px]">{watchlist.length} pinned</span>
        </div>
        <ul className="space-y-0.5">
          {watchlist.map((item) => {
            const active = item.ticker === selectedTicker;
            const pos = item.changePct >= 0;
            return (
              <li key={item.ticker}>
                <button
                  type="button"
                  onClick={() => handlePickTicker(item.ticker)}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors ${
                    active
                      ? 'bg-[#FCD72B]/35 text-[#0B1F4B] border border-amber-300/80'
                      : 'text-slate-700 hover:bg-[#FFFDF4]'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-[#0B1F4B]">
                        {item.ticker}
                      </span>
                    </div>
                    <div className="truncate text-[11px] text-slate-500">{item.name}</div>
                  </div>
                  <div className="shrink-0 text-right font-mono">
                    <div className="text-xs font-semibold text-[#0B1F4B]">
                      {formatCurrency(item.price, item.currency)}
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${
                        pos ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatPercent(item.changePct, 2, true)}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Compact Paper Capital Summary & Profile / Log Out Footer (No Dark Mode Toggle) */}
      <div className="border-t border-amber-200/90 bg-[#FFFDF5] p-4">
        {portfolio && (
          <div className="mb-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Paper Equity</span>
              <span className="font-mono font-bold text-[#0B1F4B]">
                {formatCurrency(portfolio.total_equity, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Available Cash</span>
              <span className="font-mono text-slate-700">
                {formatCurrency(portfolio.account.cash_balance, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Open Exposure</span>
              <span className="font-mono text-slate-700">
                {portfolio.open_exposure_pct.toFixed(1)}% / {portfolio.account.max_open_exposure_pct}%
              </span>
            </div>
          </div>
        )}

        <div className="border-t border-amber-200/70 pt-3">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-bold text-[#0B1F4B]">
                  {user.display_name}
                </span>
              </div>
              <div className="truncate text-[11px] text-slate-500">{user.email}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                onOpenProfile();
              }}
              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100 transition-colors whitespace-nowrap"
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
              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 transition-colors whitespace-nowrap"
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
      {/* Mobile Compact Market Strip (< lg): supports Foreign US, NSE, and BSE + Search Drawer */}
      <div className="flex items-center justify-between gap-2 border-b border-amber-200/90 bg-white px-3.5 py-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Search all stocks and open market watchlist"
          aria-expanded={mobileDrawerOpen}
          className="inline-flex min-h-[40px] min-w-0 items-center gap-2 rounded-lg border border-amber-300/90 bg-[#FFFDF5] px-2.5 py-1.5 text-left hover:bg-amber-50 transition-colors"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
          <span className="truncate font-mono text-xs font-bold text-[#0B1F4B]">
            {selectedTicker}
          </span>
          {activeQuote && (
            <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
              {formatCurrency(activeQuote.price, activeQuote.currency)}
            </span>
          )}
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
        </button>

        <div
          role="group"
          aria-label="Quick market switch"
          className="inline-flex shrink-0 rounded-lg border border-amber-200 bg-[#FFFBEB] p-0.5"
        >
          {MARKET_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSwitchMarket(tab.id)}
              className={`min-h-[34px] rounded-md px-2 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                market === tab.id
                  ? 'bg-[#0B1F4B] text-[#FCD72B] shadow-xs'
                  : 'text-[#0B1F4B]/70'
              }`}
            >
              {tab.id}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile Slide-Over Watchlist & Universal Search Sheet */}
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
            className="fixed inset-0 bg-[#0B1F4B]/45 backdrop-blur-xs"
          />
          <div className="relative z-10 flex h-full w-80 max-w-[88vw] flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-amber-300 bg-[#FCD72B] px-4">
              <span className="font-display text-sm font-bold text-[#0B1F4B]">
                Search All NSE, BSE &amp; US Stocks
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close markets drawer"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[#0B1F4B] hover:bg-[#0B1F4B]/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {renderSidebarBody()}
          </div>
        </div>
      )}

      {/* Desktop Persistent Rail (lg+) */}
      <aside className="hidden lg:sticky lg:top-14 lg:flex lg:h-[calc(100vh-3.5rem)] lg:w-72 lg:shrink-0 lg:flex-col lg:border-r lg:border-amber-200/90 lg:bg-white">
        {renderSidebarBody()}
      </aside>
    </>
  );
}
