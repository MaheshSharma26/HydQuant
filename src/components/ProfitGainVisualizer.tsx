import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, TrendingUp } from 'lucide-react';

interface ProfitPulseEvent {
  id: number;
  ticker: string;
  exchange: 'NSE' | 'BSE' | 'NASDAQ';
  gainText: string;
  pctText: string;
  label: string;
}

const GAIN_EVENTS: ProfitPulseEvent[] = [
  {
    id: 1,
    ticker: 'RELIANCE.NS',
    exchange: 'NSE',
    gainText: '+₹4,820',
    pctText: '+2.84%',
    label: 'Upper ATR Breakout',
  },
  {
    id: 2,
    ticker: 'NVDA',
    exchange: 'NASDAQ',
    gainText: '+$412.60',
    pctText: '+3.42%',
    label: 'ML Swing Rally',
  },
  {
    id: 3,
    ticker: 'TATAMOTORS.BO',
    exchange: 'BSE',
    gainText: '+₹3,290',
    pctText: '+2.31%',
    label: 'Momentum Surge',
  },
  {
    id: 4,
    ticker: 'AAPL',
    exchange: 'NASDAQ',
    gainText: '+$268.40',
    pctText: '+1.96%',
    label: 'Calibrated Long Fill',
  },
  {
    id: 5,
    ticker: 'SBIN.BO',
    exchange: 'BSE',
    gainText: '+₹2,940',
    pctText: '+2.12%',
    label: 'Bullish Volume Spike',
  },
];

// Bullish ascending candlesticks for the "Market Going Up" hero animation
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

interface ProfitGainVisualizerProps {
  variant?: 'hero' | 'compact';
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
  const [simulatedGainPct, setSimulatedGainPct] = useState(16.4);

  useEffect(() => {
    const interval = setInterval(() => {
      setTickIndex((prev) => (prev + 1) % GAIN_EVENTS.length);
      setSimulatedGainPct((prev) => {
        const next = prev + 0.42;
        if (next > 24.8) {
          setCycle((c) => c + 1);
          return 16.4;
        }
        return Math.round(next * 100) / 100;
      });
    }, 2400);
    return () => clearInterval(interval);
  }, []);

  const activeEvent = GAIN_EVENTS[tickIndex];
  const hasRealReturn = typeof gainPctOverride === 'number';
  const displayGainPct = hasRealReturn ? gainPctOverride : simulatedGainPct;

  if (variant === 'compact') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300/90 bg-gradient-to-r from-[#FCD72B]/25 via-[#FFFDF4] to-blue-50/80 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#FCD72B] text-[#0B1F4B]">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-[#0B1F4B]/70">
              {hasRealReturn ? equityLabel || 'Paper Equity Return' : 'Live Market Momentum'}
            </div>
            <div className="flex items-baseline gap-2">
              <motion.span
                key={displayGainPct}
                initial={{ opacity: 0.65, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="font-mono text-base font-bold text-[#0B1F4B]"
              >
                {displayGainPct >= 0 ? '+' : ''}
                {displayGainPct.toFixed(2)}%
              </motion.span>
              <span className="text-xs text-slate-600">NSE · BSE · Foreign US</span>
            </div>
          </div>
        </div>

        <div className="min-w-0 overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeEvent.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
              className="flex items-center gap-2 text-xs"
            >
              <span className="font-mono font-semibold text-[#0B1F4B]">
                {activeEvent.ticker}
              </span>
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="font-mono font-semibold text-emerald-700">
                {activeEvent.gainText} ({activeEvent.pctText})
              </span>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border-2 border-[#FCD72B] bg-gradient-to-br from-[#0B1F4B] via-[#102A63] to-[#173A85] p-5 text-white shadow-lg sm:p-6">
      {/* Subtle sunlit yellow radial accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-[#FCD72B]/25 blur-3xl"
      />

      {/* Header Metrics */}
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FCD72B]">
            <motion.span
              animate={{ y: [0, -3, 0] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300"
            >
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
            </motion.span>
            <span>Market Momentum Rising · NSE, BSE &amp; US</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-2.5">
            <motion.span
              key={displayGainPct}
              initial={{ opacity: 0.55, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="font-mono text-3xl font-extrabold tracking-tight text-[#FCD72B] sm:text-4xl"
            >
              +{displayGainPct.toFixed(1)}%
            </motion.span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-300">
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              Bullish Uptrend
            </span>
          </div>
        </div>

        <div className="text-right font-mono text-xs">
          <div className="text-blue-200/80">Risk Guardrail</div>
          <div className="mt-0.5 font-bold text-white">1.5% / Trade</div>
        </div>
      </div>

      {/* Animated SVG "Market Going Up" Candlesticks + Climbing Trend Curve */}
      <div className="relative mt-4">
        <svg
          key={cycle}
          viewBox="0 0 400 156"
          className="h-40 w-full sm:h-44"
          role="img"
          aria-label="Animated rising stock market chart with ascending candlesticks and upward profit curve"
        >
          <defs>
            <linearGradient id="alpacaUpArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FCD72B" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#FCD72B" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="alpacaUpLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="45%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#FCD72B" />
            </linearGradient>
          </defs>

          {/* Reference Grid Lines */}
          {[30, 66, 102, 138].map((y) => (
            <line
              key={y}
              x1="10"
              y1={y}
              x2="392"
              y2={y}
              stroke="#93C5FD"
              strokeOpacity="0.14"
              strokeDasharray="3 4"
            />
          ))}

          {/* Ascending Market Candlesticks animating upward one-by-one */}
          {RISING_CANDLES.map((candle, idx) => (
            <motion.g
              key={candle.x}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 0.92, y: 0 }}
              transition={{
                duration: 0.45,
                delay: idx * 0.08,
                ease: [0.16, 1, 0.3, 1],
              }}
            >
              <line
                x1={candle.x}
                y1={candle.wickTop}
                x2={candle.x}
                y2={candle.wickBottom}
                stroke={candle.bullish ? '#34D399' : '#93C5FD'}
                strokeWidth="1.6"
              />
              <rect
                x={candle.x - 5}
                y={candle.bodyTop}
                width="10"
                height={candle.bodyHeight}
                rx="2"
                fill={candle.bullish ? '#10B981' : '#3B82F6'}
                fillOpacity={candle.bullish ? '0.88' : '0.65'}
              />
            </motion.g>
          ))}

          {/* Rising Area Fill */}
          <motion.path
            d={AREA_PATH}
            fill="url(#alpacaUpArea)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.9, delay: 0.25, ease: 'easeOut' }}
          />

          {/* Sweeping Upward Market Trajectory Line */}
          <motion.path
            d={CURVE_POINTS}
            fill="none"
            stroke="url(#alpacaUpLine)"
            strokeWidth="3.4"
            strokeLinecap="round"
            initial={{ pathLength: 0.05, opacity: 0.7 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1] }}
          />

          {/* Glowing Upward Breakout Arrowhead & Pulse at Apex */}
          <motion.circle
            cx="386"
            cy="12"
            r="9"
            fill="#FCD72B"
            fillOpacity="0.32"
            animate={{ scale: [1, 1.6, 1], opacity: [0.42, 0.08, 0.42] }}
            transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
          />
          <circle cx="386" cy="12" r="4.5" fill="#FCD72B" />
        </svg>
      </div>

      {/* Live Rising Market Gain Ticker */}
      <div className="relative mt-3 border-t border-blue-400/25 pt-3.5">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-blue-200/85">
          <span>Live Breakout Signals · India &amp; Global</span>
          <span className="font-mono text-[#FCD72B]">Walk-Forward ML</span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeEvent.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/10 px-3 py-2.5 backdrop-blur-xs"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#FCD72B]">
                  {activeEvent.ticker}
                </span>
                <span className="text-[11px] text-blue-100">
                  {activeEvent.exchange} · {activeEvent.label}
                </span>
              </div>
            </div>
            <div className="font-mono text-xs font-bold text-emerald-300 whitespace-nowrap">
              {activeEvent.gainText} ({activeEvent.pctText})
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
