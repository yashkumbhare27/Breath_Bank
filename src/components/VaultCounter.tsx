import React from 'react';
import type { SeasonStatus, VaultSummary } from '../core/api/types';
import { CheckCircle2, Circle, Lock } from 'lucide-react';

export const VaultCounter: React.FC<{ summary: VaultSummary }> = ({ summary }) => {
  if (summary.suppressed) {
    return (
      <div className="panel-surface rounded-xl p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between text-xs text-[var(--bb-muted)]">
          <span>Neighborhood pooled clean air</span>
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
        </div>
        <div className="mt-3 space-y-1">
          <p className="font-display text-base font-bold text-[var(--bb-ink)]">
            More neighbors needed
          </p>
          <p className="text-xs text-[var(--bb-muted)]">
            Neighborhood totals stay hidden until enough opt-in households contribute in this cell to protect anonymity.
          </p>
        </div>
      </div>
    );
  }

  const modeLabels: Record<typeof summary.mode, string> = {
    personal: 'Personal stored clean-air savings',
    demo: 'Demo neighborhood pooled savings',
    community: 'Neighborhood pooled clean air',
  };
  const label = modeLabels[summary.mode];

  return (
    <div className="panel-surface rounded-xl p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between text-xs text-[var(--bb-muted)]">
        <span>{label}</span>
        <span className="font-mono-num">
          {summary.mode === 'personal'
            ? 'Your device ledger'
            : `${summary.day.households} households`}
        </span>
      </div>

      <div className="mt-3 flex items-baseline gap-2">
        <span
          className="font-mono-num text-4xl font-bold tracking-tight text-[var(--bb-ink)]"
          aria-label={`Season savings ${summary.season.savedUg} micrograms`}
        >
          {Math.round(summary.season.savedUg).toLocaleString()}
        </span>
        <span className="text-sm font-mono-num text-[var(--bb-muted)]">ug PM2.5 avoided</span>
      </div>

      <div className="mt-4 pt-3 border-t border-[var(--bb-border)] flex items-center justify-between text-xs font-mono-num">
        <span className="text-[var(--bb-saved)] font-semibold">
          Today: +{summary.day.savedUg.toLocaleString()} ug
        </span>
        <span className="text-[var(--bb-muted)]">
          {summary.season.avoidedKgCo2e.toLocaleString()} kg CO2e avoided
        </span>
      </div>
    </div>
  );
};

export const SeasonTrack: React.FC<{ season: SeasonStatus }> = ({ season }) => {
  return (
    <div className="panel-surface rounded-xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[var(--bb-ink)]">{season.name}</h3>
          <p className="text-xs text-[var(--bb-muted)] mt-0.5">{season.weekGoal.title}</p>
        </div>
        <span className="font-mono-num text-sm font-bold text-[var(--bb-saved)]">
          {Math.round(season.weekGoal.progress * 100)}%
        </span>
      </div>

      <div className="h-2 rounded-xs bg-[var(--bb-receipt)] overflow-hidden">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${Math.round(season.weekGoal.progress * 100)}%`, backgroundColor: 'var(--bb-saved)' }}
        />
      </div>

      <div className="pt-2 grid grid-cols-3 gap-3">
        {season.milestones.map((m, i) => (
          <div key={i} className="p-2.5 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-mono-num text-[11px] text-[var(--bb-muted)]">
                {m.at.toLocaleString()} ug
              </span>
              {m.reached ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--bb-saved)]" aria-hidden="true" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-[var(--bb-muted)]" aria-hidden="true" />
              )}
            </div>
            <p className="font-medium text-[var(--bb-ink)] truncate">{m.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
