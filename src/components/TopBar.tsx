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
  { id: 'portfolio', label: 'Paper Portfolio', mobileLabel: 'Portfolio' },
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
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-white/10 bg-[#0A0A0A]/95 px-4 backdrop-blur-sm sm:px-5 md:gap-8">
      {/* Zone 1: HQ Brand Monogram */}
      <button
        type="button"
        onClick={() => onSelectView('desk')}
        className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C27D]"
      >
        <HydQuantLogo size="md" />
      </button>

      {/* Zone 2: Desktop-only concise single-line nav links */}
      <nav
        aria-label="Primary workspace navigation"
        className="hidden md:flex items-center gap-7"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative py-4 text-xs font-semibold uppercase tracking-[0.12em] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C27D] ${
                isActive ? 'text-white' : 'text-neutral-500 hover:text-neutral-200'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E5C27D]"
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
          className="cred-btn-primary inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] disabled:opacity-50 sm:gap-2 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C27D]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{isAnalyzing ? 'Refreshing...' : 'Refresh Forecast'}</span>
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
      className="fixed inset-x-0 bottom-0 z-30 grid h-14 grid-cols-5 border-t border-white/10 bg-[#0A0A0A]/95 backdrop-blur-md md:hidden"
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
              isActive ? 'text-[#E5C27D]' : 'text-neutral-500 hover:text-white'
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
