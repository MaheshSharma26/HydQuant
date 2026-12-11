import { useEffect, useRef } from 'react';
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { LiveQuote, OHLCVBar, TradingHorizon } from '../shared/types';
import { formatCompactVolume, formatCurrency, formatPercent } from '../utils/format';

interface CandlestickChartProps {
  ticker: string;
  horizon: TradingHorizon;
  onChangeHorizon: (h: TradingHorizon) => void;
  bars: OHLCVBar[];
  ema20Series: Array<{ time: number; value: number }>;
  ema50Series: Array<{ time: number; value: number }>;
  stopLoss: number;
  takeProfit: number;
  estimatedTargetPrice?: number;
  quote: LiveQuote;
  wsConnected: boolean;
}

export function CandlestickChart({
  ticker,
  horizon,
  onChangeHorizon,
  bars,
  ema20Series,
  ema50Series,
  stopLoss,
  takeProfit,
  estimatedTargetPrice,
  quote,
  wsConnected,
}: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const lastBarRef = useRef<OHLCVBar | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || bars.length === 0) return;

    const bgColor = '#121212';
    const textColor = '#A3A3A3';
    const gridColor = 'rgba(255, 255, 255, 0.05)';
    const borderColor = 'rgba(255, 255, 255, 0.12)';

    const chartHeight = container.clientHeight > 0 ? container.clientHeight : 340;
    const chart = createChart(container, {
      width: container.clientWidth,
      height: chartHeight,
      layout: {
        background: { type: ColorType.Solid, color: bgColor },
        textColor,
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: gridColor },
        horzLines: { color: gridColor },
      },
      rightPriceScale: {
        borderColor,
      },
      timeScale: {
        borderColor,
        timeVisible: horizon === 'INTRADAY',
        secondsVisible: false,
      },
      crosshair: {
        vertLine: { labelBackgroundColor: '#262626', color: 'rgba(229, 194, 125, 0.45)' },
        horzLine: { labelBackgroundColor: '#262626', color: 'rgba(229, 194, 125, 0.45)' },
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10B981',
      downColor: '#FB7185',
      borderVisible: false,
      wickUpColor: '#34D399',
      wickDownColor: '#FB7185',
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    const ema20Line = chart.addSeries(LineSeries, {
      color: '#60A5FA',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    const ema50Line = chart.addSeries(LineSeries, {
      color: '#E5C27D',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    const seen = new Set<number>();
    const cleanBars: OHLCVBar[] = [];
    for (const b of bars) {
      if (!seen.has(b.time)) {
        seen.add(b.time);
        cleanBars.push(b);
      }
    }
    cleanBars.sort((a, b) => a.time - b.time);

    candleSeries.setData(
      cleanBars.map((b) => ({
        time: b.time as UTCTimestamp,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }))
    );

    volumeSeries.setData(
      cleanBars.map((b) => ({
        time: b.time as UTCTimestamp,
        value: b.volume,
        color:
          b.close >= b.open
            ? 'rgba(16, 185, 129, 0.22)'
            : 'rgba(251, 113, 133, 0.22)',
      }))
    );

    const ema20Filtered = ema20Series.filter((p) => seen.has(p.time));
    const ema50Filtered = ema50Series.filter((p) => seen.has(p.time));

    ema20Line.setData(
      ema20Filtered.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
    );
    ema50Line.setData(
      ema50Filtered.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
    );

    if (estimatedTargetPrice && estimatedTargetPrice > 0) {
      candleSeries.createPriceLine({
        price: estimatedTargetPrice,
        color: '#E5C27D',
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: 'Est. Target',
      });
    }
    if (takeProfit > 0) {
      candleSeries.createPriceLine({
        price: takeProfit,
        color: '#34D399',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'Bull TP',
      });
    }
    if (stopLoss > 0) {
      candleSeries.createPriceLine({
        price: stopLoss,
        color: '#FB7185',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'Stop-Loss',
      });
    }

    const total = cleanBars.length;
    if (total > 95) {
      chart.timeScale().setVisibleLogicalRange({ from: total - 95, to: total + 4 });
    } else {
      chart.timeScale().fitContent();
    }

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    lastBarRef.current = cleanBars[cleanBars.length - 1] ?? null;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextWidth = Math.floor(entry.contentRect.width);
        const nextHeight = Math.floor(entry.contentRect.height);
        if (nextWidth > 0) {
          chart.applyOptions({
            width: nextWidth,
            ...(nextHeight > 0 ? { height: nextHeight } : {}),
          });
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
    };
  }, [bars, ema20Series, ema50Series, stopLoss, takeProfit, estimatedTargetPrice, horizon]);

  useEffect(() => {
    const series = candleSeriesRef.current;
    const lastBar = lastBarRef.current;
    if (!series || !lastBar || !quote || quote.ticker !== ticker) return;

    const updated = {
      time: lastBar.time as UTCTimestamp,
      open: lastBar.open,
      high: Math.max(lastBar.high, quote.price),
      low: Math.min(lastBar.low, quote.price),
      close: quote.price,
    };
    series.update(updated);
    lastBarRef.current = { ...lastBar, ...updated };
  }, [quote, ticker]);

  const positive = quote.change >= 0;

  return (
    <section
      aria-labelledby="chart-ticker-heading"
      className="rounded-[2px] border border-white/10 bg-[#121212] p-4 sm:p-5"
    >
      {/* Ticker Quote Header & Horizon Switcher */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="flex flex-wrap items-baseline gap-3">
            <h2
              id="chart-ticker-heading"
              className="font-display text-xl font-bold tracking-tight text-white"
            >
              {ticker} Live Chart
            </h2>
            <span className="font-mono text-xl font-semibold text-white">
              {formatCurrency(quote.price, quote.currency)}
            </span>
            <span
              className={`font-mono text-sm font-medium ${
                positive ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {positive ? '+' : ''}
              {quote.change.toFixed(2)} ({formatPercent(quote.changePct, 2, true)})
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
            <span>{wsConnected ? 'Live Stream Active' : 'Connecting Stream'}</span>
            <span aria-hidden="true">·</span>
            <span>{quote.provider}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">Vol {formatCompactVolume(quote.volume)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              Day {formatCurrency(quote.dayLow, quote.currency)} –{' '}
              {formatCurrency(quote.dayHigh, quote.currency)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="hidden items-center gap-3 text-[11px] text-neutral-400 sm:flex">
            <span className="inline-flex items-center gap-1">
              <span className="h-0.5 w-3 bg-[#E5C27D]" aria-hidden="true" />
              Est. Target
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-0.5 w-3 border-t border-dashed border-emerald-400" aria-hidden="true" />
              TP
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-0.5 w-3 border-t border-dashed border-rose-400" aria-hidden="true" />
              SL
            </span>
          </div>

          <div
            role="group"
            aria-label="Chart timeframe horizon"
            className="inline-flex border border-white/15 bg-[#0A0A0A] p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeHorizon('SWING')}
              className={`rounded-[2px] px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                horizon === 'SWING'
                  ? 'bg-white text-[#0A0A0A]'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Daily Swing
            </button>
            <button
              type="button"
              onClick={() => onChangeHorizon('INTRADAY')}
              className={`rounded-[2px] px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                horizon === 'INTRADAY'
                  ? 'bg-white text-[#0A0A0A]'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              15m Intraday
            </button>
          </div>
        </div>
      </div>

      {/* TradingView Lightweight Charts Canvas Container */}
      <div
        ref={containerRef}
        data-testid="lightweight-chart-container"
        className="h-[280px] w-full overflow-hidden sm:h-[390px]"
      />
    </section>
  );
}
