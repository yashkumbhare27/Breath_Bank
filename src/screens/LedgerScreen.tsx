import React, { useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  buildWeeklyRowsFromLedger,
  computeMemberTodaySummary,
  computeStreakFromLedger,
  formatLocalDateKey,
} from '../core/budget/ledgerMath';
import type { QuickLogKind } from '../core/api/types';
import { ReceiptRow } from '../components/ReceiptTape';

export const LedgerScreen: React.FC = () => {
  const household = useAppStore((s) => s.household);
  const selectedMemberId = useAppStore((s) => s.selectedMemberId);
  const snapshot = useAppStore((s) => s.snapshot);
  const dailyLedgers = useAppStore((s) => s.dailyLedgers);
  const pinnedEntryIds = useAppStore((s) => s.pinnedEntryIds);
  const togglePinEntry = useAppStore((s) => s.togglePinEntry);
  const confirmPlannedEntry = useAppStore((s) => s.confirmPlannedEntry);
  const skipPlannedEntry = useAppStore((s) => s.skipPlannedEntry);
  const addQuickLog = useAppStore((s) => s.addQuickLog);
  const planBlocks = useAppStore((s) => s.planBlocks);
  const purifierOn = useAppStore((s) => s.planPurifierOn);
  const maskType = useAppStore((s) => s.planMaskType);
  const workFromHome = useAppStore((s) => s.planWorkFromHome);
  const nowClockMs = useAppStore((s) => s.nowClockMs);
  const setWhyPayload = useAppStore((s) => s.setWhyPayload);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);

  const [period, setPeriod] = useState<'day' | 'week'>('day');
  const [filterType, setFilterType] = useState<'all' | 'saved' | 'used'>('all');
  const [quickMinutes, setQuickMinutes] = useState(30);
  const [shareNote, setShareNote] = useState<string | null>(null);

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

  const orderedEntries = useMemo(() => {
    if (!summary) return [];
    const filtered =
      filterType === 'all'
        ? summary.entries
        : summary.entries.filter((e) => e.type === filterType);
    const pinned = filtered.filter((e) => pinnedEntryIds.includes(e.id));
    const rest = filtered.filter((e) => !pinnedEntryIds.includes(e.id));
    return [...pinned, ...rest];
  }, [summary, pinnedEntryIds, filterType]);

  const weeklyRows = useMemo(
    () => (member ? buildWeeklyRowsFromLedger(dailyLedgers, member.id) : []),
    [dailyLedgers, member]
  );

  const streakDays = useMemo(() => computeStreakFromLedger(dailyLedgers), [dailyLedgers]);

  if (!household || !member || !summary) {
    return (
      <section aria-label="Clean-air ledger empty state" className="panel-surface rounded-xl p-8 text-center space-y-3">
        <h1 className="font-display text-xl font-bold text-[var(--bb-ink)]">No household ledger yet</h1>
        <p className="text-sm text-[var(--bb-muted)]">
          Set up your neighborhood and household members to begin recording clean-air credits and logs.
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

  const handleShareStatement = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('BreathBank Statement', 36, 56);

    ctx.font = '16px monospace';
    ctx.fillStyle = '#475569';
    ctx.fillText(`${household.neighborhood} · ${member.name} · ${new Date().toLocaleDateString()}`, 36, 88);

    ctx.strokeStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(36, 110);
    ctx.lineTo(604, 110);
    ctx.stroke();

    let y = 150;
    for (const row of orderedEntries.slice(0, 5)) {
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(`${row.time} [${row.stamp}]`, 36, y);
      ctx.fillStyle = row.type === 'saved' ? '#047857' : '#1D4ED8';
      ctx.fillText(`${row.type === 'saved' ? '+' : '-'}${row.breathUg} ug`, 480, y);
      y += 24;
      ctx.fillStyle = '#0F172A';
      ctx.font = '15px sans-serif';
      ctx.fillText(row.title.slice(0, 52), 36, y);
      y += 38;
    }

    ctx.beginPath();
    ctx.moveTo(36, 440);
    ctx.lineTo(604, 440);
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`Allowance: ${summary.allowanceUg} ug   Saved: +${summary.savedUg} ug`, 36, 480);
    ctx.fillStyle = '#047857';
    ctx.fillText(`CO2e avoided: ${summary.totalEmissionsSaved} kg   Streak: ${streakDays}d`, 36, 512);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `breathbank-${member.name.toLowerCase()}-statement.png`;
    a.click();
    setShareNote('Saved PNG statement on device');
    setTimeout(() => setShareNote(null), 3000);
  };

  const quickButtons: { kind: QuickLogKind; label: string }[] = [
    { kind: 'outdoor', label: 'Outdoor time' },
    { kind: 'metro', label: 'Metro / rail trip' },
    { kind: 'gas_cooking', label: 'Gas cooking' },
    { kind: 'windows_open', label: 'Windows open' },
  ];

  return (
    <section aria-label="Clean-air ledger" className="space-y-6">
      <div className="flex items-end justify-between gap-4 border-b border-[var(--bb-border)] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--bb-ink)] tracking-tight">
            {period === 'day' ? 'Daily Exposure Ledger' : 'Stored History (Up to 7 Days)'}
          </h1>
          <p className="text-sm text-[var(--bb-muted)] mt-1">
            Entries record only confirmed actions, due habits, and quick logs for {member.name}.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {shareNote && (
            <span role="status" className="text-xs font-mono-num text-[var(--bb-saved)] font-semibold">
              {shareNote}
            </span>
          )}
          <button
            type="button"
            onClick={handleShareStatement}
            className="min-h-[38px] px-4 py-1.5 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-surface)] font-semibold text-xs text-[var(--bb-ink)] hover:bg-black/[0.02] dark:hover:bg-white/[0.04] inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[var(--bb-accent)]" aria-hidden="true" />
            <span>Export PNG</span>
          </button>
        </div>
      </div>

      {/* 4-Column Balance Strip */}
      <div className="panel-surface rounded-xl grid grid-cols-4 divide-x divide-[var(--bb-border)]">
        <button
          type="button"
          onClick={() => setWhyPayload(summary.allowanceWhy)}
          className="p-4 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
        >
          <span className="text-xs text-[var(--bb-muted)] block">Opening allowance</span>
          <span className="font-mono-num text-xl font-bold text-[var(--bb-ink)] mt-1 block">
            {summary.allowanceUg} ug
          </span>
        </button>

        <div className="p-4">
          <span className="text-xs text-[var(--bb-muted)] block">Estimated used so far</span>
          <span className="font-mono-num text-xl font-bold text-[var(--bb-accent)] mt-1 block">
            -{summary.usedSoFarUg} ug
          </span>
        </div>

        <div className="p-4">
          <span className="text-xs text-[var(--bb-muted)] block">Logged saved today</span>
          <span className="font-mono-num text-xl font-bold text-[var(--bb-saved)] mt-1 block">
            +{summary.savedUg} ug
          </span>
        </div>

        <div className="p-4">
          <span className="text-xs text-[var(--bb-muted)] block">Remaining · {streakDays}d streak</span>
          <span
            className="font-mono-num text-xl font-bold mt-1 block"
            style={{ color: summary.isOver ? 'var(--bb-over)' : 'var(--bb-ink)' }}
          >
            {summary.balanceUg} ug
          </span>
        </div>
      </div>

      {/* Quick Log Toolbar */}
      <div className="panel-surface rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--bb-ink)]">
          <span>Quick log activity ({member.name}):</span>
          <div className="inline-flex rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] p-0.5">
            {[15, 30, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setQuickMinutes(m)}
                className="px-2.5 py-1 rounded text-[11px] font-mono-num"
                style={{
                  backgroundColor: quickMinutes === m ? 'var(--bb-accent)' : 'transparent',
                  color: quickMinutes === m ? 'var(--bb-accent-ink)' : 'var(--bb-muted)',
                }}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {quickButtons.map((btn) => (
            <button
              key={btn.kind}
              type="button"
              disabled={!snapshot}
              onClick={() => addQuickLog(btn.kind, quickMinutes)}
              className="min-h-[34px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-medium text-[var(--bb-ink)] hover:opacity-85 disabled:opacity-40 inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--bb-accent)]" />
              <span>{btn.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Period & Filter Toolbar */}
      <div className="flex items-center justify-between gap-4">
        <div className="inline-flex p-1 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-surface)]" role="tablist" aria-label="Ledger period">
          {(['day', 'week'] as const).map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={period === p}
              onClick={() => setPeriod(p)}
              className="min-h-[34px] px-4 rounded-md text-xs font-semibold capitalize transition-colors"
              style={{
                backgroundColor: period === p ? 'var(--bb-accent)' : 'transparent',
                color: period === p ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
              }}
            >
              {p === 'day' ? 'Daily itemized' : 'Stored 7-day history'}
            </button>
          ))}
        </div>

        {period === 'day' && (
          <div className="inline-flex p-1 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-surface)]">
            {([
              { id: 'all', label: 'All entries' },
              { id: 'saved', label: 'Credits saved' },
              { id: 'used', label: 'Exposure logged' },
            ] as const).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterType(f.id)}
                className="min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors"
                style={{
                  backgroundColor: filterType === f.id ? 'var(--bb-receipt)' : 'transparent',
                  color: filterType === f.id ? 'var(--bb-ink)' : 'var(--bb-muted)',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Structured Financial Table */}
      <div className="panel-surface rounded-xl overflow-hidden">
        {period === 'day' ? (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-medium text-[var(--bb-muted)]">
                <th className="py-3 pl-4 pr-3 font-medium">Time</th>
                <th className="py-3 px-3 font-medium">Category</th>
                <th className="py-3 px-3 font-medium">Activity / Action</th>
                <th className="py-3 px-3 text-right font-medium">CO2e</th>
                <th className="py-3 px-3 text-right font-medium">Clean-Air Delta</th>
                <th className="py-3 pl-2 pr-4 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orderedEntries.map((entry) => (
                <ReceiptRow
                  key={entry.id}
                  entry={entry}
                  pinned={pinnedEntryIds.includes(entry.id)}
                  onOpenWhy={(row) => setWhyPayload(row.why)}
                  onTogglePin={togglePinEntry}
                  onConfirmPlanned={confirmPlannedEntry}
                  onSkipPlanned={skipPlannedEntry}
                />
              ))}
              {orderedEntries.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 px-6 text-center text-sm text-[var(--bb-muted)]">
                    No events logged yet today for {member.name}. Tap <strong>Do it</strong> on a suggestion on Today, confirm a scheduled habit, or use Quick log above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-medium text-[var(--bb-muted)]">
                <th className="py-3 pl-5 pr-3 font-medium">Stored Date</th>
                <th className="py-3 px-3 text-right font-medium">Logged Exposure</th>
                <th className="py-3 px-3 text-right font-medium">Saved (ug)</th>
                <th className="py-3 pl-3 pr-5 text-right font-medium">CO2e Avoided</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bb-border)]">
              {weeklyRows.map((row) => (
                <tr key={row.dateKey} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] text-xs font-mono-num">
                  <td className="py-3.5 pl-5 pr-3 font-semibold text-[var(--bb-ink)]">{row.label}</td>
                  <td className="py-3.5 px-3 text-right text-[var(--bb-accent)]">-{row.usedUg} ug</td>
                  <td className="py-3.5 px-3 text-right font-bold text-[var(--bb-saved)]">+{row.savedUg} ug</td>
                  <td className="py-3.5 pl-3 pr-5 text-right text-[var(--bb-muted)]">-{row.emissionsKg} kg</td>
                </tr>
              ))}
              {weeklyRows.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-10 px-6 text-center text-sm text-[var(--bb-muted)]">
                    No stored days yet. Logged actions will accumulate real history here day by day.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
