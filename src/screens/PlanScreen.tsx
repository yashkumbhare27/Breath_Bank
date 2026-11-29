import React, { useMemo, useState } from 'react';
import { CalendarPlus, Users, Check, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { computeMemberTodaySummary, formatLocalDateKey } from '../core/budget/ledgerMath';
import { buildOutlookFromSnapshot } from '../core/air/outlook';
import type { CommuteMode, MaskType } from '../core/api/types';
import { DayRibbon } from '../components/DayRibbon';

export const PlanScreen: React.FC = () => {
  const household = useAppStore((s) => s.household);
  const selectedMemberId = useAppStore((s) => s.selectedMemberId);
  const snapshot = useAppStore((s) => s.snapshot);
  const dailyLedgers = useAppStore((s) => s.dailyLedgers);
  const planBlocks = useAppStore((s) => s.planBlocks);
  const updatePlanBlockHour = useAppStore((s) => s.updatePlanBlockHour);
  const purifierOn = useAppStore((s) => s.planPurifierOn);
  const maskType = useAppStore((s) => s.planMaskType);
  const workFromHome = useAppStore((s) => s.planWorkFromHome);
  const setPlanControls = useAppStore((s) => s.setPlanControls);
  const savePlanAsHabit = useAppStore((s) => s.savePlanAsHabit);
  const habits = useAppStore((s) => s.habits);
  const toggleHabit = useAppStore((s) => s.toggleHabit);
  const deleteHabit = useAppStore((s) => s.deleteHabit);
  const updateHousehold = useAppStore((s) => s.updateHousehold);
  const nowClockMs = useAppStore((s) => s.nowClockMs);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);

  const [compareOpen, setCompareOpen] = useState(false);
  const [habitSavedBanner, setHabitSavedBanner] = useState(false);

  const member =
    household?.members.find((m) => m.id === selectedMemberId) ?? household?.members[0] ?? null;
  const compareMember =
    household?.members.find((m) => m.id !== member?.id) ?? null;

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

  const compareSummary = useMemo(() => {
    if (!household || !compareMember) return null;
    return computeMemberTodaySummary({
      member: compareMember,
      household,
      snapshot,
      storedEntries,
      blocks: planBlocks,
      purifierOn,
      maskType,
      workFromHome,
      nowDate,
    });
  }, [compareMember, household, snapshot, storedEntries, planBlocks, purifierOn, maskType, workFromHome, nowDate]);

  const outlook = useMemo(() => buildOutlookFromSnapshot(snapshot), [snapshot]);

  if (!household || !member || !summary) {
    return (
      <section aria-label="Day planner empty state" className="panel-surface rounded-xl p-8 text-center space-y-3">
        <h1 className="font-display text-xl font-bold text-[var(--bb-ink)]">Set up household to plan your day</h1>
        <p className="text-sm text-[var(--bb-muted)]">
          Add your neighborhood and family members so you can model schedule shifts against live hourly air data.
        </p>
        <button
          type="button"
          onClick={() => setOnboardingOpen(true)}
          className="min-h-[38px] px-4 rounded-lg text-xs font-semibold"
          style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
        >
          Start setup
        </button>
      </section>
    );
  }

  const handleSetCommuteMode = (mode: CommuteMode) => {
    updateHousehold({
      ...household,
      members: household.members.map((m) => (m.id === member.id ? { ...m, commuteMode: mode } : m)),
    });
  };

  const planDeltaVsBaseline =
    summary.baselineDoseUg > 0
      ? Math.max(0, Math.round((summary.baselineDoseUg - summary.projectedDayUg) * 10) / 10)
      : 0;

  const handleMakeHabit = () => {
    const cleanTime = outlook?.bestWindow.start ?? '14:00';
    savePlanAsHabit(
      member.id,
      `${member.name}: ${workFromHome ? 'WFH peak-skip' : member.commuteMode.replace('_', ' ')} + ${purifierOn ? 'Purifier on' : 'Timed ventilation'}`,
      Math.max(1, planDeltaVsBaseline || summary.achievableSavingUg),
      summary.totalEmissionsSaved,
      cleanTime
    );
    setHabitSavedBanner(true);
    setTimeout(() => setHabitSavedBanner(false), 3000);
  };

  return (
    <section aria-label="Day planner and simulator" className="space-y-6">
      <div className="flex items-end justify-between gap-4 border-b border-[var(--bb-border)] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--bb-ink)] tracking-tight">
            Day Planner · {member.name}
          </h1>
          <p className="text-sm text-[var(--bb-muted)] mt-1">
            Shift outdoor blocks into cleaner forecast hours and test transport, purifier, and mask choices live.
          </p>
        </div>

        {compareMember && (
          <button
            type="button"
            onClick={() => setCompareOpen((v) => !v)}
            aria-pressed={compareOpen}
            className="min-h-[38px] px-4 py-1.5 rounded-lg border border-[var(--bb-border)] text-xs font-semibold inline-flex items-center gap-2 shrink-0"
            style={{
              backgroundColor: compareOpen ? 'var(--bb-accent)' : 'var(--bb-surface)',
              color: compareOpen ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
            }}
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            <span>Compare with {compareMember.name}</span>
          </button>
        )}
      </div>

      {/* Live Projection Strip */}
      <div className="panel-surface rounded-xl grid grid-cols-4 divide-x divide-[var(--bb-border)] items-center">
        <div className="p-4">
          <span className="text-xs text-[var(--bb-muted)] block">Projected full-day dose</span>
          <span
            className="font-mono-num text-xl font-bold mt-1 block"
            style={{ color: summary.projectedDayUg > summary.allowanceUg ? 'var(--bb-over)' : 'var(--bb-ink)' }}
          >
            {summary.projectedDayUg} ug
          </span>
        </div>
        <div className="p-4">
          <span className="text-xs text-[var(--bb-muted)] block">Plan savings vs baseline</span>
          <span className="font-mono-num text-xl font-bold text-[var(--bb-saved)] mt-1 block">
            +{planDeltaVsBaseline} ug
          </span>
        </div>
        <div className="p-4">
          <span className="text-xs text-[var(--bb-muted)] block">Remaining today</span>
          <span className="font-mono-num text-xl font-bold text-[var(--bb-ink)] mt-1 block">
            {summary.balanceUg} ug
          </span>
        </div>
        <div className="p-4 flex justify-end">
          <button
            type="button"
            disabled={!snapshot}
            onClick={handleMakeHabit}
            className="min-h-[40px] px-4 rounded-lg font-semibold text-xs inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-40"
            style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
          >
            {habitSavedBanner ? <Check className="w-4 h-4" /> : <CalendarPlus className="w-4 h-4" />}
            <span>{habitSavedBanner ? 'Saved as habit' : 'Save as daily habit'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-6 items-start">
        <div className="col-span-7">
          <DayRibbon
            hourly={snapshot?.hourly ?? []}
            blocks={planBlocks}
            onMoveBlock={updatePlanBlockHour}
          />
        </div>

        <div className="col-span-5 space-y-5">
          {compareOpen && compareMember && compareSummary && (
            <div className="panel-surface rounded-xl p-5 space-y-3">
              <h2 className="font-display text-sm font-bold text-[var(--bb-ink)]">
                Household Comparison
              </h2>
              <div className="grid grid-cols-2 divide-x divide-[var(--bb-border)] border-t border-[var(--bb-border)] pt-3">
                {[
                  { m: member, s: summary },
                  { m: compareMember, s: compareSummary },
                ].map(({ m, s }, idx) => (
                  <div key={m.id} className={idx === 1 ? 'pl-4' : 'pr-4'}>
                    <span className="text-xs font-semibold text-[var(--bb-ink)] block">{m.name}</span>
                    <span
                      className="font-mono-num text-lg font-bold block mt-0.5"
                      style={{ color: s.isOver ? 'var(--bb-over)' : 'var(--bb-saved)' }}
                    >
                      {s.balanceUg} ug left
                    </span>
                    <span className="font-mono-num text-xs text-[var(--bb-muted)] block">
                      {s.projectedDayUg} / {s.allowanceUg} ug
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Simulation Gear & Transport */}
          <div className="panel-surface rounded-xl p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-[var(--bb-ink)]">Mitigation Controls</h2>

            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--bb-muted)] block">Commute transport</span>
              <div className="grid grid-cols-5 gap-1.5">
                {(['walk', 'cycle', 'metro', 'bus', 'car'] as CommuteMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleSetCommuteMode(mode)}
                    className="min-h-[36px] rounded-lg text-xs font-mono-num capitalize border border-[var(--bb-border)] transition-colors"
                    style={{
                      backgroundColor: member.commuteMode === mode ? 'var(--bb-accent)' : 'transparent',
                      color: member.commuteMode === mode ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                    }}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[var(--bb-border)] border-t border-[var(--bb-border)] pt-1">
              <div className="py-3 flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--bb-ink)]">HEPA / box-fan purifier</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={purifierOn}
                  onClick={() => setPlanControls({ purifierOn: !purifierOn })}
                  className="min-h-[34px] px-3 rounded-lg border border-[var(--bb-border)] font-mono-num text-xs font-semibold"
                  style={{
                    backgroundColor: purifierOn ? 'var(--bb-saved)' : 'transparent',
                    color: purifierOn ? '#FFFFFF' : 'var(--bb-ink)',
                  }}
                >
                  {purifierOn ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="py-3 flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--bb-ink)]">Work / study from home</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={workFromHome}
                  onClick={() => setPlanControls({ workFromHome: !workFromHome })}
                  className="min-h-[34px] px-3 rounded-lg border border-[var(--bb-border)] font-mono-num text-xs font-semibold"
                  style={{
                    backgroundColor: workFromHome ? 'var(--bb-saved)' : 'transparent',
                    color: workFromHome ? '#FFFFFF' : 'var(--bb-ink)',
                  }}
                >
                  {workFromHome ? 'YES' : 'NO'}
                </button>
              </div>

              <div className="py-3 flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--bb-ink)]">Outdoor mask</span>
                <div className="inline-flex gap-1">
                  {(['none', 'surgical', 'n95'] as MaskType[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPlanControls({ maskType: m })}
                      className="min-h-[34px] px-2.5 rounded-lg border border-[var(--bb-border)] font-mono-num text-xs uppercase"
                      style={{
                        backgroundColor: maskType === m ? 'var(--bb-accent)' : 'transparent',
                        color: maskType === m ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Daily Habits */}
          <div className="panel-surface rounded-xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-[var(--bb-ink)]">Saved Daily Habits</h2>
            {habits.length === 0 ? (
              <p className="text-xs text-[var(--bb-muted)] py-2">
                No habits saved yet. Adjust your schedule above and tap "Save as daily habit" to add one.
              </p>
            ) : (
              <div className="divide-y divide-[var(--bb-border)]">
                {habits.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--bb-ink)] truncate">{h.title}</p>
                      <p className="font-mono-num text-[11px] text-[var(--bb-saved)] mt-0.5">
                        Due {h.timeBlock} · +{h.estimatedSavedUg} ug/day
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={h.active}
                        onClick={() => toggleHabit(h.id)}
                        className="min-h-[32px] px-2.5 rounded-lg text-xs font-mono-num font-semibold border border-[var(--bb-border)]"
                        style={{
                          backgroundColor: h.active ? 'var(--bb-saved)' : 'transparent',
                          color: h.active ? '#FFFFFF' : 'var(--bb-ink)',
                        }}
                      >
                        {h.active ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteHabit(h.id)}
                        aria-label={`Delete habit ${h.title}`}
                        className="p-1.5 rounded text-[var(--bb-muted)] hover:text-[var(--bb-over)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
