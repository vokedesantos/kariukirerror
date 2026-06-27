'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { UseSmartChartsApiReturn } from './use-smartcharts-api';
import {
  computePrecisionIndicator,
  DEFAULT_PRECISION_SETTINGS,
  EMPTY_PRECISION_RESULT,
  type IndicatorCandle,
  type PrecisionIndicatorResult,
  type PrecisionIndicatorSettings,
} from '@/lib/precision-indicator';

/** How many historical candles to bootstrap the indicator with. */
const HISTORY_COUNT = 500;

interface RawHistoryCandle {
  epoch: number;
  open: number | string;
  high: number | string;
  low: number | string;
  close: number | string;
}

interface CandlesHistoryResponse {
  candles?: RawHistoryCandle[];
}

/**
 * Streams candle data for `symbol`/`granularity` (independently of whatever
 * the chart itself is displaying) and runs the Precision Trade indicator
 * over it. Returns an empty result when disabled or when `granularity` is 0
 * (tick charts don't have bars to compute swing structure from).
 */
export function usePrecisionIndicator(
  getQuotes: UseSmartChartsApiReturn['getQuotes'],
  subscribeQuotes: UseSmartChartsApiReturn['subscribeQuotes'],
  symbol: string | undefined,
  granularity: number,
  enabled: boolean,
  settings: PrecisionIndicatorSettings = DEFAULT_PRECISION_SETTINGS
): PrecisionIndicatorResult {
  const [candles, setCandles] = useState<IndicatorCandle[]>([]);
  const candlesRef = useRef<IndicatorCandle[]>([]);

  useEffect(() => {
    candlesRef.current = [];
    setCandles([]);

    if (!enabled || !symbol || !granularity) return;

    let cancelled = false;

    getQuotes({ symbol, granularity, count: HISTORY_COUNT })
      .then((response) => {
        if (cancelled) return;
        const raw = (response as CandlesHistoryResponse)?.candles ?? [];
        const parsed: IndicatorCandle[] = raw
          .map((c) => ({
            epoch: c.epoch,
            open: Number(c.open),
            high: Number(c.high),
            low: Number(c.low),
            close: Number(c.close),
          }))
          .sort((a, b) => a.epoch - b.epoch);
        candlesRef.current = parsed;
        setCandles(parsed);
      })
      .catch(() => {});

    const unsubscribe = subscribeQuotes({ symbol, granularity, tag: 'precision-indicator' }, (quote) => {
      const ohlc = quote.ohlc as { open_time: number } | undefined;
      if (!ohlc) return; // tick-only payloads carry no bar to update — ignore.

      const next: IndicatorCandle = {
        epoch: ohlc.open_time,
        open: Number(quote.Open),
        high: Number(quote.High),
        low: Number(quote.Low),
        close: Number(quote.Close),
      };

      const prevList = candlesRef.current;
      const lastCandle = prevList[prevList.length - 1];
      let updated: IndicatorCandle[];
      if (lastCandle && lastCandle.epoch === next.epoch) {
        updated = [...prevList.slice(0, -1), next];
      } else {
        updated = [...prevList, next];
        if (updated.length > HISTORY_COUNT) {
          updated = updated.slice(updated.length - HISTORY_COUNT);
        }
      }
      candlesRef.current = updated;
      setCandles(updated);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [getQuotes, subscribeQuotes, symbol, granularity, enabled]);

  return useMemo(() => {
    if (!enabled || candles.length < 2) return EMPTY_PRECISION_RESULT;
    // Drop the still-forming last candle so confirmed pivots never flicker mid-bar.
    const confirmedCandles = candles.slice(0, -1);
    return computePrecisionIndicator(confirmedCandles, settings);
  }, [candles, enabled, settings]);
}
