import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, TrendingUp } from 'lucide-react';

interface ForecastShowcaseItem {
  id: number;
  ticker: string;
  exchange: 'NSE' | 'BSE' | 'NASDAQ';
  currentPrice: string;
  targetPrice: string;
  pctText: string;
  oddsText: string;
  horizon: string;
}

const SHOWCASE_FORECASTS: ForecastShowcaseItem[] = [
  {
    id: 1,
    ticker: 'RELIANCE.NS',
    exchange: 'NSE',
    currentPrice: '₹1,294.50',
    targetPrice: '₹1,346.20',
    pctText: '+4.0%',
    oddsText: '64% Up Odds',
    horizon: '5–10 Trading Days',
  },
  {
    id: 2,
    ticker: 'NVDA',
    exchange: 'NASDAQ',
    currentPrice: '$138.75',
    targetPrice: '$146.90',
    pctText: '+5.9%',
    oddsText: '67% Up Odds',
    horizon: '5–10 Trading Days',
  },
  {
    id: 3,
    ticker: 'TATAMOTORS.BO',
    exchange: 'BSE',
    currentPrice: '₹918.50',
    targetPrice: '₹962.40',
    pctText: '+4.8%',
    oddsText: '62% Up Odds',
    horizon: '5–10 Trading Days',
  },
  {
    id: 4,
    ticker: 'AAPL',
    exchange: 'NASDAQ',
    currentPrice: '$228.40',
    targetPrice: '$236.80',
    pctText: '+3.7%',
    oddsText: '61% Up Odds',
    horizon: '5–10 Trading Days',
  },
  {
    id: 5,
    ticker: 'TCS.NS',
    exchange: 'NSE',
    currentPrice: '₹4,148.00',
    targetPrice: '₹4,295.00',
    pctText: '+3.5%',
    oddsText: '63% Up Odds',
    horizon: '5–10 Trading Days',
  },
];

const RISING_CANDLES = [
  { x: 26, wickTop: 118, wickBottom: 142, bodyTop: 124, bodyHeight: 12, bullish: true },
  { x: 56, wickTop: 110, wickBottom: 134, bodyTop: 115, bodyHeight: 13, bullish: true },
  { x: 86, wickTop: 112, wickBottom: 130, bodyTop: 116, bodyHeight: 9, bullish: false },
  { x: 116, wickTop: 98, wickBottom: 124, bodyTop: 103, bodyHeight: 15, bullish: true },
  { x: 146, wickTop: 88, wickBottom: 114, bodyTop: 92, bodyHeight: 16, bullish: true },
  { x: 176, wickTop: 84, wickBottom: 106, bodyTop: 88, bodyHeight: 10, bullish: true },
  { x: 206, wickTop: 72, wickBottom: 98, bodyTop: 77, bodyHeight: 15, bullish: true },
  { x: 236, wickTop: 68, wickBottom: 88, bodyTop: 73, bodyHeight: 9, bullish: false },
  { x: 266, wickTop: 52, wickBottom: 80, bodyTop: 57, bodyHeight: 17, bullish: true },
  { x: 296, wickTop: 40, wickBottom: 68, bodyTop: 45, bodyHeight: 16, bullish: true },
  { x: 326, wickTop: 28, wickBottom: 56, bodyTop: 33, bodyHeight: 17, bullish: true },
  { x: 356, wickTop: 18, wickBottom: 44, bodyTop: 22, bodyHeight: 16, bullish: true },
  { x: 382, wickTop: 10, wickBottom: 34, bodyTop: 13, bodyHeight: 15, bullish: true },
];

const CURVE_POINTS = [
  'M 14 136',
  'C 46 128, 72 118, 104 114',
  'C 138 108, 158 92, 192 86',
  'C 226 78, 250 68, 282 50',
  'C 314 34, 344 26, 386 12',
].join(' ');

const AREA_PATH = `${CURVE_POINTS} L 386 150 L 14 150 Z`;

const BACKDROP_CANDLES = [
  { x: 48, wickTop: 342, wickBottom: 388, bodyTop: 352, bodyHeight: 24, bullish: true },
  { x: 102, wickTop: 326, wickBottom: 374, bodyTop: 336, bodyHeight: 26, bullish: true },
  { x: 156, wickTop: 332, wickBottom: 372, bodyTop: 342, bodyHeight: 18, bullish: false },
  { x: 210, wickTop: 304, wickBottom: 358, bodyTop: 314, bodyHeight: 28, bullish: true },
  { x: 264, wickTop: 286, wickBottom: 342, bodyTop: 296, bodyHeight: 30, bullish: true },
  { x: 318, wickTop: 292, wickBottom: 336, bodyTop: 302, bodyHeight: 20, bullish: false },
  { x: 372, wickTop: 266, wickBottom: 320, bodyTop: 276, bodyHeight: 32, bullish: true },
  { x: 426, wickTop: 248, wickBottom: 302, bodyTop: 258, bodyHeight: 28, bullish: true },
  { x: 480, wickTop: 254, wickBottom: 298, bodyTop: 264, bodyHeight: 18, bullish: false },
  { x: 534, wickTop: 224, wickBottom: 282, bodyTop: 236, bodyHeight: 30, bullish: true },
  { x: 588, wickTop: 204, wickBottom: 262, bodyTop: 214, bodyHeight: 32, bullish: true },
  { x: 642, wickTop: 212, wickBottom: 256, bodyTop: 222, bodyHeight: 20, bullish: false },
  { x: 696, wickTop: 182, wickBottom: 240, bodyTop: 192, bodyHeight: 32, bullish: true },
  { x: 750, wickTop: 162, wickBottom: 220, bodyTop: 172, bodyHeight: 34, bullish: true },
  { x: 804, wickTop: 168, wickBottom: 212, bodyTop: 178, bodyHeight: 18, bullish: false },
  { x: 858, wickTop: 138, wickBottom: 196, bodyTop: 148, bodyHeight: 34, bullish: true },
  { x: 912, wickTop: 118, wickBottom: 176, bodyTop: 128, bodyHeight: 34, bullish: true },
  { x: 966, wickTop: 98, wickBottom: 156, bodyTop: 108, bodyHeight: 34, bullish: true },
  { x: 1020, wickTop: 82, wickBottom: 138, bodyTop: 92, bodyHeight: 32, bullish: true },
  { x: 1074, wickTop: 64, wickBottom: 120, bodyTop: 74, bodyHeight: 32, bullish: true },
  { x: 1128, wickTop: 48, wickBottom: 102, bodyTop: 58, bodyHeight: 30, bullish: true },
];

const BACKDROP_CURVE = [
  'M 20 374',
  'C 140 356, 220 330, 340 302',
  'C 460 274, 540 244, 660 206',
  'C 780 168, 880 128, 990 92',
  'C 1060 70, 1110 56, 1164 40',
].join(' ');

const BACKDROP_AREA = `${BACKDROP_CURVE} L 1164 420 L 20 420 Z`;

interface ProfitGainVisualizerProps {
  variant?: 'hero' | 'backdrop' | 'compact';
  equityLabel?: string;
  gainPctOverride?: number;
}

export function ProfitGainVisualizer({
  variant = 'hero',
  equityLabel,
  gainPctOverride,
}: ProfitGainVisualizerProps) {
  const [tickIndex, setTickIndex] = useState(0);
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setTickIndex((prev) => {
        const next = (prev + 1) % SHOWCASE_FORECASTS.length;
        if (next === 0) setCycle((c) => c + 1);
        return next;
      });
    }, 3200);
    return () => clearInterval(interval);
  }, []);

  const active = SHOWCASE_FORECASTS[tickIndex];
  const hasRealReturn = typeof gainPctOverride === 'number';

  if (variant === 'backdrop') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      >
        {/* Full-bleed animated rising candlestick & golden target trajectory */}
        <svg
          key={cycle}
          viewBox="0 0 1200 420"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full opacity-90"
        >
          <defs>
            <linearGradient id="credBackdropArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E5C27D" stopOpacity="0.22" />
              <stop offset="55%" stopColor="#10B981" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#0A0A0A" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="credBackdropLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#525252" stopOpacity="0.45" />
              <stop offset="45%" stopColor="#34D399" stopOpacity="0.75" />
              <stop offset="100%" stopColor="#E5C27D" stopOpacity="0.95" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal architectural gridlines */}
          {[76, 152, 228, 304, 380].map((y) => (
            <line
              key={y}
              x1="0"
              y1={y}
              x2="1200"
              y2={y}
              stroke="#FFFFFF"
              strokeOpacity="0.06"
              strokeDasharray="3 8"
            />
          ))}

          {/* Target price dashed horizon line */}
          <line
            x1="0"
            y1="42"
            x2="1164"
            y2="42"
            stroke="#E5C27D"
            strokeOpacity="0.28"
            strokeDasharray="6 6"
          />

          {/* Rising candlesticks spanning the hero backdrop */}
          {BACKDROP_CANDLES.map((candle, idx) => (
            <motion.g
              key={candle.x}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 0.45, y: 0 }}
              transition={{
                duration: 0.45,
                delay: idx * 0.035,
                ease: [0.16, 1, 0.3, 1],
              }}
            >
              <line
                x1={candle.x}
                y1={candle.wickTop}
                x2={candle.x}
                y2={candle.wickBottom}
                stroke={candle.bullish ? '#34D399' : '#737373'}
                strokeWidth="1.6"
              />
              <rect
                x={candle.x - 7}
                y={candle.bodyTop}
                width="14"
                height={candle.bodyHeight}
                rx="1"
                fill={candle.bullish ? '#10B981' : '#525252'}
                fillOpacity={candle.bullish ? '0.65' : '0.45'}
              />
            </motion.g>
          ))}

          {/* Luminous area fill under the price trajectory */}
          <motion.path
            d={BACKDROP_AREA}
            fill="url(#credBackdropArea)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.9, delay: 0.15 }}
          />

          {/* Sweeping emerald-to-champagne-gold price curve */}
          <motion.path
            d={BACKDROP_CURVE}
            fill="none"
            stroke="url(#credBackdropLine)"
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={{ pathLength: 0.04, opacity: 0.5 }}
            animate={{ pathLength: 1, opacity: 0.95 }}
            transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1] }}
          />

          {/* Champagne-gold target beacon at the peak */}
          <circle cx="1164" cy="40" r="10" fill="#E5C27D" fillOpacity="0.18" />
          <circle cx="1164" cy="40" r="4.5" fill="#E5C27D" />
        </svg>

        {/* Obsidian radial & vertical scrim so foreground typography stays razor-sharp */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_68%_60%_at_50%_44%,rgba(10,10,10,0.72)_0%,rgba(10,10,10,0.34)_68%,rgba(10,10,10,0.82)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0A0A0A] to-transparent" />
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-white/10 bg-[#121212] px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border border-[#E5C27D]/30 bg-[#1A1710] text-[#E5C27D]">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.14em] text-neutral-400">
              {hasRealReturn ? equityLabel || 'Paper Portfolio Return' : 'Virtual Paper Account'}
            </div>
            <div className="flex items-baseline gap-2.5">
              <span
                className={`font-mono text-sm font-semibold ${
                  (gainPctOverride ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {hasRealReturn
                  ? `${gainPctOverride >= 0 ? '+' : ''}${gainPctOverride.toFixed(2)}%`
                  : '₹0 Real Money at Risk'}
              </span>
              <span className="text-xs text-neutral-500">Live NSE · BSE · US prices</span>
            </div>
          </div>
        </div>

        <div className="min-w-0 overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="flex items-center gap-2 font-mono text-xs"
            >
              <span className="font-semibold text-white">{active.ticker}</span>
              <span className="text-neutral-500">Est. Target</span>
              <span className="font-semibold text-[#E5C27D]">{active.targetPrice}</span>
              <span className="text-emerald-400">({active.pctText})</span>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-[2px] border border-white/15 bg-[#121212] p-5 text-white sm:p-6">
      {/* Subtle architectural champagne-gold top sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E5C27D]/60 to-transparent"
      />

      {/* Top Strip: Current vs Estimated Target Price */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E5C27D]">
            Sample AI Price Prediction
          </div>
          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.28 }}
              className="mt-2"
            >
              <div className="flex items-center gap-2 font-mono text-xs text-neutral-400">
                <span className="font-semibold text-white">{active.ticker}</span>
                <span aria-hidden="true">·</span>
                <span>{active.exchange}</span>
                <span aria-hidden="true">·</span>
                <span>{active.horizon}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5 font-mono">
                <span className="text-sm text-neutral-400 line-through decoration-white/25">
                  {active.currentPrice}
                </span>
                <span className="text-neutral-500" aria-hidden="true">
                  →
                </span>
                <span className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {active.targetPrice}
                </span>
                <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-400">
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  {active.pctText}
                </span>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="text-right font-mono text-xs">
          <div className="text-[10px] uppercase tracking-[0.14em] text-neutral-500">
            Model Confidence
          </div>
          <div className="mt-1 font-semibold text-[#E5C27D]">{active.oddsText}</div>
          <div className="mt-0.5 text-[11px] text-neutral-400">Auto Stop-Loss Set</div>
        </div>
      </div>

      {/* Obsidian Architectural Rising Candlesticks + Target Trajectory */}
      <div className="relative mt-4">
        <svg
          key={cycle}
          viewBox="0 0 400 156"
          className="h-40 w-full sm:h-44"
          role="img"
          aria-label="Stock price trajectory rising toward estimated target price"
        >
          <defs>
            <linearGradient id="credGoldArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E5C27D" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#E5C27D" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="credLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#525252" />
              <stop offset="55%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#E5C27D" />
            </linearGradient>
          </defs>

          {[30, 66, 102, 138].map((y) => (
            <line
              key={y}
              x1="10"
              y1={y}
              x2="392"
              y2={y}
              stroke="#FFFFFF"
              strokeOpacity="0.07"
              strokeDasharray="2 5"
            />
          ))}

          {/* Target Price Horizontal Reference Line */}
          <line
            x1="10"
            y1="14"
            x2="386"
            y2="14"
            stroke="#E5C27D"
            strokeOpacity="0.38"
            strokeDasharray="4 4"
          />

          {RISING_CANDLES.map((candle, idx) => (
            <motion.g
              key={candle.x}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 0.9, y: 0 }}
              transition={{
                duration: 0.35,
                delay: idx * 0.05,
                ease: [0.16, 1, 0.3, 1],
              }}
            >
              <line
                x1={candle.x}
                y1={candle.wickTop}
                x2={candle.x}
                y2={candle.wickBottom}
                stroke={candle.bullish ? '#34D399' : '#737373'}
                strokeWidth="1.4"
              />
              <rect
                x={candle.x - 4.5}
                y={candle.bodyTop}
                width="9"
                height={candle.bodyHeight}
                rx="1"
                fill={candle.bullish ? '#10B981' : '#525252'}
                fillOpacity={candle.bullish ? '0.85' : '0.6'}
              />
            </motion.g>
          ))}

          <motion.path
            d={AREA_PATH}
            fill="url(#credGoldArea)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.2 }}
          />

          <motion.path
            d={CURVE_POINTS}
            fill="none"
            stroke="url(#credLine)"
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={{ pathLength: 0.05, opacity: 0.7 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.3, ease: [0.16, 1, 0.3, 1] }}
          />

          <circle cx="386" cy="12" r="4" fill="#E5C27D" />
        </svg>
      </div>

      {/* Bottom Explanation Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-neutral-400">
        <span>Every stock includes an Estimated Target Price &amp; Stop-Loss floor</span>
        <span className="font-mono text-white">Practice with ₹1L / $10K Paper Cash</span>
      </div>
    </div>
  );
}
