import { BarChart3, Briefcase, Cpu, RefreshCw, ShieldCheck, User } from 'lucide-react';
import { HydQuantLogo } from './HydQuantLogo';

export type WorkspaceView = 'desk' | 'portfolio' | 'model' | 'config' | 'profile';

interface TopBarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onRunAnalysis: () => void;
  isAnalyzing: boolean;
}

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  mobileLabel: string;
}> = [
  { id: 'desk', label: 'Desk', mobileLabel: 'Desk' },
  { id: 'portfolio', label: 'Portfolio', mobileLabel: 'Portfolio' },
  { id: 'model', label: 'Model Lab', mobileLabel: 'Model' },
  { id: 'config', label: 'Risk Rules', mobileLabel: 'Rules' },
  { id: 'profile', label: 'Profile', mobileLabel: 'Profile' },
];

export function TopBar({
  activeView,
  onSelectView,
  onRunAnalysis,
  isAnalyzing,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-amber-400/75 bg-[#FCD72B] px-4 sm:px-5 md:gap-8">
      {/* Zone 1: Single-line HydQuant Brand Wordmark */}
      <button
        type="button"
        onClick={() => onSelectView('desk')}
        className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1F4B]"
      >
        <HydQuantLogo size="md" />
      </button>

      {/* Zone 2: Desktop-only concise single-line nav links (zero horizontal scrollbar on mobile) */}
      <nav
        aria-label="Primary workspace navigation"
        className="hidden md:flex items-center gap-6"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative py-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1F4B] ${
                isActive
                  ? 'text-[#0B1F4B]'
                  : 'text-[#0B1F4B]/70 hover:text-[#0B1F4B]'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[3px] rounded-t bg-[#0B1F4B]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: 1 Primary Action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={isAnalyzing}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#0B1F4B] px-4 py-2 text-xs font-bold text-[#FCD72B] hover:bg-[#15316F] disabled:opacity-60 sm:gap-2 sm:px-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1F4B]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{isAnalyzing ? 'Analyzing...' : 'Run Analysis'}</span>
        </button>
      </div>
    </header>
  );
}

interface MobileBottomNavProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
}

export function MobileBottomNav({ activeView, onSelectView }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile workspace navigation"
      className="fixed inset-x-0 bottom-0 z-30 grid h-14 grid-cols-5 border-t border-amber-300 bg-white/95 backdrop-blur-md md:hidden"
    >
      {NAV_ITEMS.map((item) => {
        const isActive = activeView === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectView(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              isActive
                ? 'text-[#1D4ED8]'
                : 'text-[#0B1F4B]/60 hover:text-[#0B1F4B]'
            }`}
          >
            {item.id === 'desk' && <BarChart3 className="h-[18px] w-[18px]" aria-hidden="true" />}
            {item.id === 'portfolio' && <Briefcase className="h-[18px] w-[18px]" aria-hidden="true" />}
            {item.id === 'model' && <Cpu className="h-[18px] w-[18px]" aria-hidden="true" />}
            {item.id === 'config' && <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />}
            {item.id === 'profile' && <User className="h-[18px] w-[18px]" aria-hidden="true" />}
            <span>{item.mobileLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}
