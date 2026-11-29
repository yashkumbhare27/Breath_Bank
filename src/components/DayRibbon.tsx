import React, { useMemo } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
import type { HourlyPoint, PlanBlock } from '../core/api/types';

interface DayRibbonProps {
  hourly: HourlyPoint[];
  blocks?: PlanBlock[];
  compact?: boolean;
  onMoveBlock?: (blockId: string, newHour: number) => void;
}

function getHourBarColor(isClean: boolean, isPeak: boolean): string {
  if (isClean) return 'var(--bb-saved)';
  return isPeak ? 'var(--bb-over)' : 'var(--bb-accent)';
}

function getHourWindowLabel(isPeak: boolean, isClean: boolean): string {
  if (isPeak) return 'Peak concentration window';
  return isClean ? 'Cleanest forecast window' : 'Ambient';
}

export const DayRibbon: React.FC<DayRibbonProps> = ({
  hourly,
  blocks = [],
  compact = false,
  onMoveBlock,
}) => {
  const hours = hourly.slice(0, 24);

  const { daySlice, maxPm, bestHour, worstHour } = useMemo(() => {
    const slice = hours.filter((pt) => {
      const hr = new Date(pt.t).getHours();
      return hr >= 6 && hr <= 22;
    });
    const list = slice.length > 0 ? slice : hours;
    let best = list[0];
    let worst = list[0];
    for (const pt of list) {
      if (best && pt.pm25 < best.pm25) best = pt;
      if (worst && pt.pm25 > worst.pm25) worst = pt;
    }
    return {
      daySlice: list,
      maxPm: Math.max(...list.map((h) => h.pm25), 35),
      bestHour: best ? new Date(best.t).getHours() : null,
      worstHour: worst ? new Date(worst.t).getHours() : null,
    };
  }, [hours]);

  if (hours.length === 0) {
    return (
      <div className="panel-surface rounded-xl p-6 text-center text-xs text-[var(--bb-muted)]">
        No hourly air forecast available yet. Connect online and fetch live air data for your location.
      </div>
    );
  }

  const fmtHour = (h: number | null) =>
    h === null ? '--:--' : `${String(h).padStart(2, '0')}:00`;

  if (compact) {
    return (
      <div className="panel-surface rounded-xl p-5">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--bb-ink)]">
              Hourly PM2.5 Forecast (06:00 – 22:00)
            </h2>
            <p className="text-xs text-[var(--bb-muted)] mt-0.5">
              Peak hour around {fmtHour(worstHour)}; cleanest forecast hour around {fmtHour(bestHour)}.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono-num text-[var(--bb-muted)] shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs inline-block" style={{ backgroundColor: 'var(--bb-saved)' }} />
              Cleanest window
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs inline-block" style={{ backgroundColor: 'var(--bb-over)' }} />
              Peak hour
            </span>
          </div>
        </div>

        <div
          className="grid gap-2 items-end h-28 pt-2"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, daySlice.length)}, minmax(0, 1fr))` }}
          role="img"
          aria-label={`Hourly PM2.5 forecast chart showing peak around ${fmtHour(worstHour)} and lowest levels around ${fmtHour(bestHour)}`}
        >
          {daySlice.map((pt) => {
            const hr = new Date(pt.t).getHours();
            const pct = Math.max(12, Math.round((pt.pm25 / maxPm) * 100));
            const isClean = bestHour !== null && Math.abs(hr - bestHour) <= 1;
            const isPeak = worstHour !== null && hr === worstHour;
            const barColor = getHourBarColor(isClean, isPeak);
            return (
              <div key={pt.t} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="font-mono-num text-[10px] text-[var(--bb-muted)]">{Math.round(pt.pm25)}</span>
                <div className="w-full flex-1 flex items-end bg-[var(--bb-receipt)] rounded-xs overflow-hidden">
                  <div
                    className="w-full transition-all duration-300 rounded-xs"
                    style={{
                      height: `${pct}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>
                <span
                  className={`font-mono-num text-[10px] ${
                    isPeak ? 'font-bold text-[var(--bb-ink)]' : 'text-[var(--bb-muted)]'
                  }`}
                >
                  {String(hr).padStart(2, '0')}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="panel-surface rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[var(--bb-border)] flex items-center justify-between text-xs">
        <span className="font-display font-bold text-sm text-[var(--bb-ink)]">
          Activity Schedule
        </span>
        <span className="text-[var(--bb-muted)]">
          Cleanest forecast hour: {fmtHour(bestHour)}
        </span>
      </div>

      <div className="divide-y divide-[var(--bb-border)]">
        {daySlice.map((pt) => {
          const hr = new Date(pt.t).getHours();
          const pct = Math.min(100, Math.round((pt.pm25 / maxPm) * 100));
          const isPeak = worstHour !== null && Math.abs(hr - worstHour) <= 1 && pt.pm25 > 35;
          const isClean = bestHour !== null && Math.abs(hr - bestHour) <= 1;
          const activeBlocks = blocks.filter((b) => b.startHour === hr);

          return (
            <div
              key={pt.t}
              className="flex items-center gap-4 py-2.5 px-5 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
            >
              <div className="w-14 shrink-0 font-mono-num text-xs font-semibold text-[var(--bb-ink)]">
                {String(hr).padStart(2, '0')}:00
              </div>

              <div className="w-28 shrink-0 flex items-center gap-2">
                <div className="flex-1 h-2 rounded-xs bg-[var(--bb-receipt)] overflow-hidden">
                  <div
                    className="h-full"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: getHourBarColor(isClean, isPeak),
                    }}
                  />
                </div>
                <span className="font-mono-num text-[11px] text-[var(--bb-muted)] w-12 text-right">
                  {Math.round(pt.pm25)}ug
                </span>
              </div>

              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                {activeBlocks.length > 0 ? (
                  activeBlocks.map((blk) => (
                    <div
                      key={blk.id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)]"
                    >
                      <span className="text-xs font-semibold text-[var(--bb-ink)] truncate">
                        {blk.label}
                      </span>
                      {onMoveBlock && (
                        <div className="flex items-center gap-1 shrink-0">
                          {bestHour !== null && (
                            <button
                              type="button"
                              onClick={() => onMoveBlock(blk.id, bestHour)}
                              className="min-h-[30px] px-2 rounded text-[11px] font-medium text-[var(--bb-saved)] hover:bg-black/5 dark:hover:bg-white/10"
                            >
                              Move to {fmtHour(bestHour)}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onMoveBlock(blk.id, Math.max(6, blk.startHour - 1))}
                            aria-label={`Move ${blk.label} 1 hour earlier`}
                            className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/10"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveBlock(blk.id, Math.min(22, blk.startHour + 1))}
                            aria-label={`Move ${blk.label} 1 hour later`}
                            className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/10"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <span className="text-xs text-[var(--bb-muted)]">
                    {getHourWindowLabel(isPeak, isClean)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
