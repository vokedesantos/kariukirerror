'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { DerivWS } from '@deriv/core';

export interface SmartChartsSubscribeParams {
  symbol: string;
  granularity?: number;
  style?: string;
  /**
   * Optional namespace for this subscription's tracking key. Pass a tag for
   * any consumer that isn't the chart itself (e.g. a secondary indicator
   * reading the same symbol/granularity) so it never shares a tracking key
   * with — and can never be torn down by — the chart's own subscription.
   */
  tag?: string;
}

export interface SmartChartsGetQuotesParams {
  symbol: string;
  granularity?: number;
  count?: number;
  start?: number;
  end?: number;
}

export interface UseSmartChartsApiReturn {
  getQuotes: (params: SmartChartsGetQuotesParams) => Promise<unknown>;
  subscribeQuotes: (
    params: SmartChartsSubscribeParams,
    callback: (quote: Record<string, unknown>) => void
  ) => () => void;
  unsubscribeQuotes: (request?: { symbol?: string; granularity?: number }) => void;
}

export function useSmartChartsApi(ws: DerivWS | null): UseSmartChartsApiReturn {
  const wsRef = useRef<DerivWS | null>(ws);
  // Multiple independent consumers (the chart, plus e.g. an indicator) can
  // subscribe to the same symbol/granularity. Track a Set per key so one
  // consumer's unsubscribe can never silently drop another's live feed.
  const subscriptionRefs = useRef<Record<string, Set<() => void>>>({});

  useEffect(() => {
    wsRef.current = ws;
  }, [ws]);

  useEffect(() => {
    return () => {
      for (const unsubs of Object.values(subscriptionRefs.current)) {
        for (const unsub of unsubs) unsub();
      }
      subscriptionRefs.current = {};
    };
  }, []);

  const getQuotes = useCallback(
    async ({ symbol, granularity, count, start, end }: SmartChartsGetQuotesParams) => {
      if (!wsRef.current) throw new Error('WebSocket not connected');
      const request: Record<string, unknown> = {
        ticks_history: symbol,
        style: granularity ? 'candles' : 'ticks',
        count: count ?? 1000,
        end: end ? String(end) : 'latest',
        adjust_start_time: 1,
      };
      if (granularity) request.granularity = granularity;
      if (start) request.start = String(start);
      return wsRef.current.send(request);
    },
    []
  );

  const subscribeQuotes = useCallback(
    (
      { symbol, granularity, style, tag }: SmartChartsSubscribeParams,
      callback: (quote: Record<string, unknown>) => void
    ): (() => void) => {
      if (!wsRef.current) return () => { };
      const key = `${tag ? `${tag}:` : ''}${symbol}-${granularity ?? 0}`;
      const request: Record<string, unknown> = {
        ticks_history: symbol,
        style: style || granularity ? 'candles' : 'ticks',
        adjust_start_time: 1,
        count: 1,
        end: 'latest',
      };
      if (granularity) request.granularity = granularity;

      let unsubscribeFn: () => void = () => { };
      let registered = false;

      wsRef.current.subscribe(request, (response: Record<string, unknown>) => {
        if (response.tick) {
          const tick = response.tick as { epoch: number; quote: number };
          callback({
            Date: new Date(tick.epoch * 1000).toISOString(),
            Close: tick.quote,
            tick,
            DT: new Date(tick.epoch * 1000),
          });
        }
        if (response.ohlc) {
          const ohlc = response.ohlc as {
            open_time: number;
            open: string;
            high: string;
            low: string;
            close: string;
          };
          callback({
            Date: new Date(ohlc.open_time * 1000).toISOString(),
            Open: parseFloat(ohlc.open),
            High: parseFloat(ohlc.high),
            Low: parseFloat(ohlc.low),
            Close: parseFloat(ohlc.close),
            ohlc,
            DT: new Date(ohlc.open_time * 1000),
          });
        }
      })
        .then(({ unsubscribe }) => {
          unsubscribeFn = unsubscribe;
          registered = true;
          if (!subscriptionRefs.current[key]) subscriptionRefs.current[key] = new Set();
          subscriptionRefs.current[key].add(unsubscribe);
        })
        .catch(() => { });

      return () => {
        unsubscribeFn();
        if (registered) {
          subscriptionRefs.current[key]?.delete(unsubscribeFn);
          if (subscriptionRefs.current[key]?.size === 0) delete subscriptionRefs.current[key];
        }
      };
    },
    []
  );

  const unsubscribeQuotes = useCallback((request?: { symbol?: string; granularity?: number }) => {
    if (!request?.symbol) return;
    const key = `${request.symbol}-${request.granularity ?? 0}`;
    const unsubs = subscriptionRefs.current[key];
    if (unsubs) {
      for (const unsub of unsubs) unsub();
      delete subscriptionRefs.current[key];
    }
  }, []);

  return {
    getQuotes,
    subscribeQuotes,
    unsubscribeQuotes,
  };
}
