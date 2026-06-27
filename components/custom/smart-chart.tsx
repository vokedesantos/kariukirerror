'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTheme } from 'next-themes';
import {
  ChartMode,
  ChartTitle,
  DrawTools,
  FastMarker,
  Share,
  setSmartChartsPublicPath,
  SmartChart,
  StudyLegend,
  ToolbarWidget,
  Views,
} from '@deriv-com/smartcharts-champion';
import type { UseSmartChartsApiReturn } from '@/hooks/use-smartcharts-api';
import type { SmartChartChartData } from '@/hooks/use-smartchart-chart-data';
import type { ContractMarker } from '@/lib/chart-markers';
import { SMART_CHART_DRAWING_TOOL_POSITION } from '@/lib/smartchart-constants';
import { cn } from '@/lib/utils';
import { usePrecisionIndicator } from '@/hooks/use-precision-indicator';
import { DEFAULT_PRECISION_SETTINGS, type PrecisionIndicatorSettings } from '@/lib/precision-indicator';
import { PrecisionIndicatorControls } from '@/components/custom/precision-indicator-controls';

/** Zone tint colours, tuned per theme so the bands stay subtle on both backgrounds. */
const PRECISION_ZONE_COLORS = {
  light: {
    premiumLine: 'rgba(222, 0, 64, 0.45)',
    premiumShade: 'rgba(222, 0, 64, 0.08)',
    discountLine: 'rgba(0, 195, 144, 0.45)',
    discountShade: 'rgba(0, 195, 144, 0.08)',
  },
  dark: {
    premiumLine: 'rgba(248, 113, 113, 0.5)',
    premiumShade: 'rgba(222, 0, 64, 0.14)',
    discountLine: 'rgba(0, 195, 144, 0.55)',
    discountShade: 'rgba(0, 195, 144, 0.14)',
  },
} as const;

// In preview deployments the app is served under a basePath, so
// SmartCharts must load its lazy assets from that same prefix.
const smartChartsPublicPath =
  process.env.NEXT_PUBLIC_BASE_PATH ? `${process.env.NEXT_PUBLIC_BASE_PATH}/` : '/';
setSmartChartsPublicPath(smartChartsPublicPath);

/** Configuration for a single barrier rendered on the chart. */
export interface ChartBarrier {
  /** Shade type: 'ABOVE', 'BELOW', 'BETWEEN', 'OUTSIDE', 'NONE_SINGLE', 'NONE_DOUBLE'. */
  shade?: string;
  /** Barrier line color. */
  color?: string;
  /** Shade fill color (CSS variable on the shade div). */
  shadeColor?: string;
  /** Text color on the price label. */
  foregroundColor?: string;
  /** High barrier price value (absolute). */
  high?: number | string;
  /** Low barrier price value (absolute). */
  low?: number | string;
  /** Whether barriers are relative to the current spot price. */
  relative?: boolean;
  /** Whether the barrier can be dragged by the user. */
  draggable?: boolean;
  /** Hide the horizontal barrier line. */
  hideBarrierLine?: boolean;
  /** Hide the offscreen barrier indicator arrow. */
  hideOffscreenBarrier?: boolean;
  /** Hide the offscreen barrier line. */
  hideOffscreenLine?: boolean;
  /** Hide the price label on the barrier. */
  hidePriceLabel?: boolean;
}

export interface SmartChartWrapperProps {
  /** Unique chart instance id (e.g. `"rise-fall-chart"`, `"accumulator-chart"`). */
  chartId: string;
  /** Stable key when the underlying symbol changes. */
  symbolKey: string;
  symbol: string | undefined;
  isConnectionOpened: boolean;
  isMobile: boolean;
  chartData: SmartChartChartData | undefined;
  getQuotes: UseSmartChartsApiReturn['getQuotes'];
  subscribeQuotes: UseSmartChartsApiReturn['subscribeQuotes'];
  unsubscribeQuotes: UseSmartChartsApiReturn['unsubscribeQuotes'];
  /** Called when the user selects a symbol from the built-in ChartTitle market browser. */
  onSymbolChange?: (symbol: string) => void;
  /** Whether SmartCharts should expect a live subscription feed. Defaults to true. */
  isLive?: boolean;
  /** Unix epoch (seconds) to freeze the chart at for preview mode. */
  endEpoch?: number;
  /** Default granularity (0 = ticks, 60 = 1m candles, etc.). Defaults to 0. */
  defaultGranularity?: number;
  /** Barriers to display on the chart. */
  barriers?: ChartBarrier[];
  /** Contract markers to display entry/exit spots on the chart when trades are placed. */
  contractsArray?: ContractMarker[];
}

export function SmartChartWrapper({
  chartId,
  symbolKey,
  symbol,
  isConnectionOpened,
  isMobile,
  chartData,
  getQuotes,
  subscribeQuotes,
  unsubscribeQuotes,
  onSymbolChange,
  isLive = true,
  endEpoch,
  defaultGranularity = 0,
  barriers,
  contractsArray,
}: SmartChartWrapperProps) {
  const [chartType, setChartType] = useState<string | undefined>('candle');
  const [granularity, setGranularity] = useState(defaultGranularity);

  // Precision Trade indicator — toggleable swing signals + premium/discount zones.
  const [indicatorEnabled, setIndicatorEnabled] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [indicatorSettings, setIndicatorSettings] = useState<PrecisionIndicatorSettings>(
    DEFAULT_PRECISION_SETTINGS
  );
  // Tick charts have no OHLC bars to compute swing structure from.
  const indicatorAvailable = granularity !== 0;
  const precision = usePrecisionIndicator(
    getQuotes,
    subscribeQuotes,
    symbol,
    granularity,
    indicatorAvailable && indicatorEnabled,
    indicatorSettings
  );

  // Defer SmartChart mounting until this wrapper is committed to the DOM.
  // React 18 concurrent rendering can yield between a component's constructor
  // (which kicks off Flutter's async initializeEngine) and componentDidMount
  // (which appends flutterChartElement to the DOM). When main.dart.js is in
  // the V8 bytecode cache it executes fast enough to win that race, calling
  // initializeEngine with a detached 0×0 element and producing a blank canvas.
  // By gating SmartChart behind a useEffect we guarantee the constructor only
  // runs inside a fresh synchronous task where React will not yield mid-render.
  const [isReadyToMount, setIsReadyToMount] = useState(false);
  useEffect(() => {
    // Unregister any Flutter standalone-app service worker that may have been
    // left behind by an earlier deployment — it caches chart assets and can
    // serve stale main.dart.js, which is the other trigger for a blank canvas.
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then(registrations => {
        registrations
          .filter(r => r.active?.scriptURL.includes('flutter_service_worker'))
          .forEach(r => r.unregister());
      }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsReadyToMount(true);
  }, []);

  const { resolvedTheme } = useTheme();
  const chartTheme =
    (resolvedTheme ?? (document.documentElement.classList.contains('dark') ? 'dark' : 'light')) === 'dark'
      ? 'dark'
      : 'light';

  const chartSettings = useMemo(
    () => ({
      language: 'en' as const,
      isHighestLowestMarkerEnabled: false,
      theme: chartTheme,
    }),
    [chartTheme]
  );

  const showPrecisionZones = indicatorAvailable && indicatorEnabled && showZones;
  const indicatorBarriers = useMemo((): ChartBarrier[] => {
    if (!showPrecisionZones || !precision.premiumZone || !precision.discountZone) return [];
    const colors = PRECISION_ZONE_COLORS[chartTheme];
    return [
      {
        shade: 'BETWEEN',
        high: precision.premiumZone.high,
        low: precision.premiumZone.low,
        color: colors.premiumLine,
        shadeColor: colors.premiumShade,
        hidePriceLabel: true,
        hideOffscreenBarrier: true,
        hideOffscreenLine: true,
        draggable: false,
      },
      {
        shade: 'BETWEEN',
        high: precision.discountZone.high,
        low: precision.discountZone.low,
        color: colors.discountLine,
        shadeColor: colors.discountShade,
        hidePriceLabel: true,
        hideOffscreenBarrier: true,
        hideOffscreenLine: true,
        draggable: false,
      },
    ];
  }, [showPrecisionZones, precision.premiumZone, precision.discountZone, chartTheme]);

  const combinedBarriers = useMemo(
    () => [...(barriers ?? []), ...indicatorBarriers],
    [barriers, indicatorBarriers]
  );

  const toolbarWidget = useCallback(
    () => (
      <ToolbarWidget>
        <ChartMode onChartType={setChartType} onGranularity={setGranularity} />
        {!isMobile && <StudyLegend />}
        {!isMobile && <Views onChartType={setChartType} onGranularity={setGranularity} />}
        <DrawTools />
        {!isMobile && <Share />}
      </ToolbarWidget>
    ),
    [isMobile]
  );

  const topWidgets = useCallback(
    () => <ChartTitle onChange={onSymbolChange} />,
    [onSymbolChange]
  );

  return (
    <div className="relative h-full min-h-0 w-full overflow-clip rounded-md border border-border/50 dark:border-white/[0.08] bg-muted/30">
      {isReadyToMount && <SmartChart
        key={symbolKey}
        chartControlsWidgets={null}
        chartData={chartData}
        chartStatusListener={() => {}}
        chartType={chartType}
        clearChart={false}
        drawingToolFloatingMenuPosition={
          isMobile ? SMART_CHART_DRAWING_TOOL_POSITION.mobile : SMART_CHART_DRAWING_TOOL_POSITION.desktop
        }
        enabledChartFooter={false}
        enabledNavigationWidget={!isMobile}
        getQuotes={getQuotes}
        granularity={granularity}
        id={chartId}
        isConnectionOpened={isConnectionOpened}
        isLive={isLive}
        isMobile={isMobile}
        isVerticalScrollEnabled={false}
        {...(endEpoch !== undefined && { endEpoch })}
        maxTick={isMobile ? (granularity === 0 ? 8 : 24) : undefined}
        onSettingsChange={() => {}}
        settings={chartSettings}
        stateChangeListener={() => {}}
        subscribeQuotes={subscribeQuotes}
        symbol={symbol}
        toolbarWidget={toolbarWidget}
        topWidgets={topWidgets}
        unsubscribeQuotes={unsubscribeQuotes}
        {...(combinedBarriers.length > 0 && { barriers: combinedBarriers })}
        contracts_array={contractsArray ?? []}
      >
        {indicatorAvailable && indicatorEnabled && precision.signals.map((signal) => (
          <FastMarker
            key={`precision-${signal.direction}-${signal.epoch}`}
            markerRef={(ref: { setPosition: (pos: { epoch: number; price: number }) => void } | null) => {
              if (ref) ref.setPosition({ epoch: signal.epoch, price: signal.price });
            }}
          >
            <div
              className={cn(
                'pointer-events-none -translate-x-1/2 select-none rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none shadow-sm',
                signal.direction === 'BUY'
                  ? '-translate-y-[140%] bg-buy-background text-buy-foreground'
                  : 'translate-y-1/4 bg-sell-background text-sell-foreground'
              )}
            >
              {signal.direction === 'BUY' ? '▲ BUY' : '▼ SELL'}
            </div>
          </FastMarker>
        ))}
      </SmartChart>}
      {isReadyToMount && (
        <PrecisionIndicatorControls
          available={indicatorAvailable}
          enabled={indicatorEnabled}
          onEnabledChange={setIndicatorEnabled}
          showZones={showZones}
          onShowZonesChange={setShowZones}
          settings={indicatorSettings}
          onSettingsChange={setIndicatorSettings}
        />
      )}
    </div>
  );
}
