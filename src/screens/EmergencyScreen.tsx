import React, { useMemo } from 'react';
import { ShieldAlert, Volume2, CheckSquare, Square, ArrowRight } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { computeMemberTodaySummary, formatLocalDateKey } from '../core/budget/ledgerMath';
import { computeAqiFromPm25 } from '../core/air/aqi';
import { BreathRing } from '../components/BreathRing';

export const EmergencyScreen: React.FC = () => {
  const household = useAppStore((s) => s.household);
  const selectedMemberId = useAppStore((s) => s.selectedMemberId);
  const snapshot = useAppStore((s) => s.snapshot);
  const dailyLedgers = useAppStore((s) => s.dailyLedgers);
  const planBlocks = useAppStore((s) => s.planBlocks);
  const purifierOn = useAppStore((s) => s.planPurifierOn);
  const maskType = useAppStore((s) => s.planMaskType);
  const workFromHome = useAppStore((s) => s.planWorkFromHome);
  const checklist = useAppStore((s) => s.emergencyChecklist);
  const nowClockMs = useAppStore((s) => s.nowClockMs);
  const toggleStep = useAppStore((s) => s.toggleEmergencyStep);
  const dismissEmergency = useAppStore((s) => s.dismissEmergencyTakeover);
  const setWhyPayload = useAppStore((s) => s.setWhyPayload);

  const member =
    household?.members.find((m) => m.id === selectedMemberId) ?? household?.members[0] ?? null;

  const nowDate = useMemo(() => new Date(nowClockMs), [nowClockMs]);
  const todayKey = formatLocalDateKey(nowDate);
  const storedEntries = useMemo(() => dailyLedgers[todayKey] ?? [], [dailyLedgers, todayKey]);

  const summary = useMemo(() => {
    if (!household || !member) return null;
    return computeMemberTodaySummary({
      member,
      household,
      snapshot,
      storedEntries,
      blocks: planBlocks,
      purifierOn,
      maskType,
      workFromHome,
      nowDate,
    });
  }, [member, household, snapshot, storedEntries, planBlocks, purifierOn, maskType, workFromHome, nowDate]);

  if (!household || !member || !summary || !snapshot) {
    return (
      <section aria-label="Smog protection unavailable" className="panel-surface rounded-xl p-8 text-center">
        <p className="text-sm text-[var(--bb-muted)]">
          Set up your household and live air snapshot first to activate severe-air guidance.
        </p>
      </section>
    );
  }

  const displayUsAqi = snapshot.current.usAqi || computeAqiFromPm25(snapshot.current.pm25).usAqi;

  const steps = [
    {
      key: 'sealGaps' as const,
      title: 'Seal balcony & door gaps with damp towel',
      detail: 'Slows smoky infiltration during stagnant inversion hours.',
    },
    {
      key: 'purifierTurbo' as const,
      title: 'Run air purifier on Turbo in main room',
      detail: 'Creates a low-PM2.5 refuge for sensitive members.',
    },
    {
      key: 'n95Ready' as const,
      title: 'Fitted N95 mask for any essential outdoor step',
      detail: 'Cuts inhaled particulates by ~80% when sealed at nose bridge.',
    },
    {
      key: 'moveIndoors' as const,
      title: 'Move play, walks, and exercise indoors today',
      detail: 'Avoids brisk breathing in severe ambient haze.',
    },
  ];

  const completedCount = Object.values(checklist).filter(Boolean).length;

  const readStepsAloud = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const text = `Smog emergency protection for ${member.name}. Today you have saved ${summary.savedUg} micrograms. Four calm steps: ${steps
      .map((s, i) => `${i + 1}. ${s.title}.`)
      .join(' ')}`;
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  };

  return (
    <section aria-label="Smog emergency protection mode" className="space-y-6">
      <div className="flex items-center justify-between gap-4 border-b border-[var(--bb-border)] pb-5">
        <div className="flex items-center gap-2.5 text-lg font-display font-bold text-[var(--bb-over)]">
          <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          <span>Smog Protection Mode · US AQI {displayUsAqi}</span>
        </div>
        <button
          type="button"
          onClick={readStepsAloud}
          className="min-h-[38px] px-4 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-surface)] text-xs font-semibold inline-flex items-center gap-2 text-[var(--bb-ink)]"
        >
          <Volume2 className="w-4 h-4 text-[var(--bb-accent)]" aria-hidden="true" />
          <span>Read steps aloud</span>
        </button>
      </div>

      <div className="grid grid-cols-12 gap-6 items-start">
        <div className="col-span-5 panel-surface rounded-xl p-6 flex flex-col items-center space-y-4">
          <BreathRing
            allowanceUg={summary.allowanceUg}
            usedUg={summary.usedUg}
            savedUg={summary.savedUg}
            achievableSavingUg={summary.achievableSavingUg}
            savedPct={summary.savedPct}
            emergencyMode
            onInspectBalance={() => setWhyPayload(summary.allowanceWhy)}
            size={228}
          />
          <p className="text-center text-sm font-medium text-[var(--bb-ink)] leading-relaxed">
            Severe ambient haze detected — every step protects {member.name}'s breathing calmly.
          </p>
        </div>

        <div className="col-span-7 panel-surface rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between text-xs font-mono-num text-[var(--bb-muted)]">
            <span>Protection Checklist</span>
            <span>{completedCount}/4 completed</span>
          </div>

          <div className="divide-y divide-[var(--bb-border)] border-t border-b border-[var(--bb-border)]">
            {steps.map((step) => {
              const done = checklist[step.key];
              return (
                <button
                  key={step.key}
                  type="button"
                  onClick={() => toggleStep(step.key)}
                  aria-pressed={done}
                  className="w-full text-left py-3.5 px-2 flex items-start gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-opacity"
                  style={{ opacity: done ? 0.65 : 1 }}
                >
                  {done ? (
                    <CheckSquare className="w-5 h-5 text-[var(--bb-saved)] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <Square className="w-5 h-5 text-[var(--bb-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div>
                    <p className={`text-sm font-semibold text-[var(--bb-ink)] ${done ? 'line-through' : ''}`}>
                      {step.title}
                    </p>
                    <p className="text-xs text-[var(--bb-muted)] mt-0.5">{step.detail}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={dismissEmergency}
            className="w-full min-h-[42px] px-4 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-semibold text-[var(--bb-ink)] inline-flex items-center justify-center gap-2"
          >
            <span>Continue to Overview & Planner (Severe mode stays active)</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
};
