/**
 * Precision Trade indicator — swing-structure signals + premium/discount zones.
 *
 * This is a JS-native re-implementation of the *behaviour* of the supplied
 * Pine Script (`PRECISION TRADE AI BY CULTURE TRADING HUB`): it tracks swing
 * pivots using Depth / Deviation / Backstep parameters (the same parameter
 * names as the script's `signalLib` ZigZag engine) and flags every confirmed
 * pivot as a reversal signal — BUY at a confirmed swing low, SELL at a
 * confirmed swing high.
 *
 * Note: this is not a byte-for-byte port of the Pine Script. Pine runs inside
 * TradingView's own bar engine and the Deviation parameter there is expressed
 * in broker "points", which vary per-symbol. Synthetic indices don't share a
 * single point size, so Deviation here is expressed as a percentage move
 * instead — more predictable across Volatility 10/25/50/75/100 etc. The
 * underlying idea (confirm a swing only after a big-enough retracement, at
 * least `backstep` bars after the prior extreme) is the same.
 *
 * Premium/Discount zones are an addition on top of the script: once two
 * alternating pivots (one high, one low) are confirmed, the zone between
 * them is split at the 50% equilibrium — the upper half is "premium"
 * (classic smart-money sell area), the lower half is "discount" (buy area).
 */

export interface IndicatorCandle {
  epoch: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export type PivotType = 'high' | 'low';

export interface PrecisionPivot {
  epoch: number;
  price: number;
  type: PivotType;
}

export type SignalDirection = 'BUY' | 'SELL';

export interface PrecisionSignal {
  epoch: number;
  price: number;
  direction: SignalDirection;
}

export interface PrecisionZone {
  high: number;
  low: number;
}

export interface PrecisionIndicatorSettings {
  /** Minimum number of bars of warm-up before the first pivot can form. */
  depth: number;
  /** Minimum retracement (as a fraction, e.g. 0.001 = 0.1%) to confirm a swing reversal. */
  deviationPct: number;
  /** Minimum number of bars between the prior extreme and a new confirmed pivot. */
  backstep: number;
}

export const DEFAULT_PRECISION_SETTINGS: PrecisionIndicatorSettings = {
  depth: 30,
  deviationPct: 0.001,
  backstep: 5,
};

export interface PrecisionIndicatorResult {
  signals: PrecisionSignal[];
  premiumZone: PrecisionZone | null;
  discountZone: PrecisionZone | null;
  equilibrium: number | null;
}

export const EMPTY_PRECISION_RESULT: PrecisionIndicatorResult = {
  signals: [],
  premiumZone: null,
  discountZone: null,
  equilibrium: null,
};

const MAX_SIGNALS_ON_CHART = 10;

/** Detects confirmed swing pivots in a closed-bar candle series. */
function computePivots(
  candles: IndicatorCandle[],
  settings: PrecisionIndicatorSettings
): PrecisionPivot[] {
  const { depth, deviationPct, backstep } = settings;
  if (candles.length < depth + 2 || depth < 1) return [];

  const pivots: PrecisionPivot[] = [];

  let direction: 1 | -1 = candles[depth].close >= candles[0].close ? 1 : -1;
  let candidateIndex = depth;
  let candidatePrice = direction === 1 ? candles[depth].high : candles[depth].low;

  for (let i = depth + 1; i < candles.length; i++) {
    const bar = candles[i];

    if (direction === 1) {
      // Hunting for the swing high to extend; watch for a reversal down.
      if (bar.high >= candidatePrice) {
        candidatePrice = bar.high;
        candidateIndex = i;
        continue;
      }
      const retracement = (candidatePrice - bar.low) / candidatePrice;
      if (retracement >= deviationPct && i - candidateIndex >= backstep) {
        pivots.push({ epoch: candles[candidateIndex].epoch, price: candidatePrice, type: 'high' });
        direction = -1;
        candidateIndex = i;
        candidatePrice = bar.low;
      }
    } else {
      // Hunting for the swing low to extend; watch for a reversal up.
      if (bar.low <= candidatePrice) {
        candidatePrice = bar.low;
        candidateIndex = i;
        continue;
      }
      const retracement = (bar.high - candidatePrice) / candidatePrice;
      if (retracement >= deviationPct && i - candidateIndex >= backstep) {
        pivots.push({ epoch: candles[candidateIndex].epoch, price: candidatePrice, type: 'low' });
        direction = 1;
        candidateIndex = i;
        candidatePrice = bar.high;
      }
    }
  }

  return pivots;
}

/**
 * Runs the indicator over a closed-bar candle series (the caller should
 * exclude the still-forming candle so confirmed pivots never flicker).
 */
export function computePrecisionIndicator(
  candles: IndicatorCandle[],
  settings: PrecisionIndicatorSettings = DEFAULT_PRECISION_SETTINGS
): PrecisionIndicatorResult {
  const pivots = computePivots(candles, settings);
  if (pivots.length === 0) return EMPTY_PRECISION_RESULT;

  const signals: PrecisionSignal[] = pivots.slice(-MAX_SIGNALS_ON_CHART).map((p) => ({
    epoch: p.epoch,
    price: p.price,
    direction: p.type === 'low' ? 'BUY' : 'SELL',
  }));

  let premiumZone: PrecisionZone | null = null;
  let discountZone: PrecisionZone | null = null;
  let equilibrium: number | null = null;

  const last = pivots[pivots.length - 1];
  const prev = pivots.length >= 2 ? pivots[pivots.length - 2] : null;
  if (prev && prev.type !== last.type) {
    const high = Math.max(last.price, prev.price);
    const low = Math.min(last.price, prev.price);
    const eq = (high + low) / 2;
    equilibrium = eq;
    premiumZone = { high, low: eq };
    discountZone = { high: eq, low };
  }

  return { signals, premiumZone, discountZone, equilibrium };
}
