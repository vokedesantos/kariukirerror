'use client';

import { Target } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import type { PrecisionIndicatorSettings } from '@/lib/precision-indicator';

export interface PrecisionIndicatorControlsProps {
  /** False on tick charts — the indicator needs OHLC bars, so it's unavailable there. */
  available: boolean;
  enabled: boolean;
  onEnabledChange: (value: boolean) => void;
  showZones: boolean;
  onShowZonesChange: (value: boolean) => void;
  settings: PrecisionIndicatorSettings;
  onSettingsChange: (settings: PrecisionIndicatorSettings) => void;
}

export function PrecisionIndicatorControls({
  available,
  enabled,
  onEnabledChange,
  showZones,
  onShowZonesChange,
  settings,
  onSettingsChange,
}: PrecisionIndicatorControlsProps) {
  const isActive = available && enabled;

  return (
    <div className="absolute bottom-2 left-2 z-10 flex items-center gap-1.5">
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium shadow-sm backdrop-blur-sm transition-colors',
              isActive
                ? 'border-buy-background/30 bg-buy-background/10 text-buy-background'
                : 'border-border/60 bg-background/80 text-muted-foreground'
            )}
          >
            <Target className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Precision Signals</span>
            {isActive && (
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-buy-background opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-buy-background" />
              </span>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" side="top" className="w-64 space-y-3">
          {!available && (
            <p className="text-xs text-muted-foreground">
              Switch the chart to a timeframe (e.g. 1 minute) instead of ticks to see Precision
              Signals — they're calculated from candle data.
            </p>
          )}

          <div className="flex items-center justify-between">
            <Label htmlFor="precision-enabled" className="text-sm cursor-pointer">
              Precision Signals
            </Label>
            <Switch
              id="precision-enabled"
              checked={enabled}
              onCheckedChange={onEnabledChange}
              disabled={!available}
            />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="precision-zones" className="text-sm cursor-pointer">
              Premium / discount zones
            </Label>
            <Switch
              id="precision-zones"
              checked={showZones}
              onCheckedChange={onShowZonesChange}
              disabled={!available || !enabled}
            />
          </div>

          <details className="pt-1">
            <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
              Advanced settings
            </summary>
            <div className="mt-2 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="precision-depth" className="text-xs text-muted-foreground">
                  Depth (bars)
                </Label>
                <Input
                  id="precision-depth"
                  type="number"
                  min={5}
                  max={200}
                  value={settings.depth}
                  className="h-7 w-16 text-right"
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val)) onSettingsChange({ ...settings, depth: val });
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="precision-deviation" className="text-xs text-muted-foreground">
                  Deviation (%)
                </Label>
                <Input
                  id="precision-deviation"
                  type="number"
                  min={0.01}
                  max={5}
                  step={0.01}
                  value={settings.deviationPct * 100}
                  className="h-7 w-16 text-right"
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!isNaN(val)) onSettingsChange({ ...settings, deviationPct: val / 100 });
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="precision-backstep" className="text-xs text-muted-foreground">
                  Backstep (bars)
                </Label>
                <Input
                  id="precision-backstep"
                  type="number"
                  min={1}
                  max={50}
                  value={settings.backstep}
                  className="h-7 w-16 text-right"
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val)) onSettingsChange({ ...settings, backstep: val });
                  }}
                />
              </div>
            </div>
          </details>
        </PopoverContent>
      </Popover>
    </div>
  );
}
