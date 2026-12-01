import { useEffect, useState } from 'react';
import type { LiveQuote } from '../shared/types';

export interface QuoteStreamState {
  liveQuote: LiveQuote | null;
  positionUnrealizedPnl: number;
  positionUnrealizedPnlPct: number;
  connected: boolean;
}

export function useQuoteStream(ticker: string, authToken: string | null): QuoteStreamState {
  const [state, setState] = useState<QuoteStreamState>({
    liveQuote: null,
    positionUnrealizedPnl: 0,
    positionUnrealizedPnlPct: 0,
    connected: false,
  });

  useEffect(() => {
    if (!ticker || !authToken) {
      setState({
        liveQuote: null,
        positionUnrealizedPnl: 0,
        positionUnrealizedPnlPct: 0,
        connected: false,
      });
      return;
    }

    let closed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws/quotes/${encodeURIComponent(ticker)}?token=${encodeURIComponent(authToken)}`;

      try {
        ws = new WebSocket(url);
      } catch {
        return;
      }

      ws.onopen = () => {
        if (!closed) {
          setState((prev) => ({ ...prev, connected: true }));
        }
      };

      ws.onmessage = (event) => {
        if (closed) return;
        try {
          const payload = JSON.parse(String(event.data)) as {
            type?: string;
            quote?: LiveQuote;
            position_unrealized_pnl?: number;
            position_unrealized_pnl_pct?: number;
          };
          if (payload.type === 'quote_tick' && payload.quote) {
            setState({
              liveQuote: payload.quote,
              positionUnrealizedPnl: Number(payload.position_unrealized_pnl ?? 0),
              positionUnrealizedPnlPct: Number(payload.position_unrealized_pnl_pct ?? 0),
              connected: true,
            });
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (!closed) {
          setState((prev) => ({ ...prev, connected: false }));
          reconnectTimer = setTimeout(connect, 4000);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    setState({
      liveQuote: null,
      positionUnrealizedPnl: 0,
      positionUnrealizedPnlPct: 0,
      connected: false,
    });
    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [ticker, authToken]);

  return state;
}
