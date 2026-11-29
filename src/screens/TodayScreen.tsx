import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, Check, X as XIcon, ArrowRight, RefreshCw, WifiOff, UserPlus } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { computeMemberTodaySummary, formatLocalDateKey } from '../core/budget/ledgerMath';
import { computeAqiFromPm25 } from '../core/air/aqi';
import { buildOutlookFromSnapshot } from '../core/air/outlook';
import { formatSnapshotAge } from '../core/air/provider';
import { computeCigaretteEquivalent } from '../core/impact/models';
import { TRANSLATIONS } from '../i18n/translations';
import { BreathRing } from '../components/BreathRing';
import { StampBadge } from '../components/StampBadge';
import { DayRibbon } from '../components/DayRibbon';
import { TellerInputPill } from '../components/TellerOrb';

export const TodayScreen: React.FC = () => {
  const household = useAppStore((s) => s.household);
  const selectedMemberId = useAppStore((s) => s.selectedMemberId);
  const snapshot = useAppStore((s) => s.snapshot);
  const airStatus = useAppStore((s) => s.airStatus);
  const airError = useAppStore((s) => s.airError);
  const fetchLiveAir = useAppStore((s) => s.fetchLiveAir);
  const dailyLedgers = useAppStore((s) => s.dailyLedgers);
  const dismissedRecoIds = useAppStore((s) => s.dismissedRecoIds);
  const acceptRecommendation = useAppStore((s) => s.acceptRecommendation);
  const dismissRecommendation = useAppStore((s) => s.dismissRecommendation);
  const planBlocks = useAppStore((s) => s.planBlocks);
  const purifierOn = useAppStore((s) => s.planPurifierOn);
  const maskType = useAppStore((s) => s.planMaskType);
  const workFromHome = useAppStore((s) => s.planWorkFromHome);
  const settings = useAppStore((s) => s.settings);
  const nowClockMs = useAppStore((s) => s.nowClockMs);
  const setWhyPayload = useAppStore((s) => s.setWhyPayload);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [savingFlash, setSavingFlash] = useState(false);

  const copy = TRANSLATIONS[settings.language];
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

  const outlook = useMemo(() => buildOutlookFromSnapshot(snapshot), [snapshot]);
  const aqi = snapshot ? computeAqiFromPm25(snapshot.current.pm25) : null;

  const acceptedIdsToday = storedEntries
    .filter((e) => e.memberId === member?.id && e.sourceEvent === 'recommendation' && e.status === 'logged' && e.recoId)
    .map((e) => e.recoId!);

  const nextSaving = summary?.rankedRecommendations.find(
    (r) => !acceptedIdsToday.includes(r.spec.id) && !dismissedRecoIds.includes(r.spec.id)
  );

  const verdict = useMemo(() => {
    if (!member || !household || !snapshot || !aqi || !outlook) {
      return 'Complete setup or refresh live air data to view personalized guidance.';
    }
    if (settings.explanationMode === 'child_story') {
      return `Cleanest sky for outdoor play is ${outlook.bestWindow.start}–${outlook.bestWindow.end}.`;
    }
    if (settings.explanationMode === 'grandparent') {
      return `Keep ${member.name}'s room closed during ${outlook.worstWindow.start}–${outlook.worstWindow.end}. Air is clearest at ${outlook.bestWindow.start}–${outlook.bestWindow.end}.`;
    }
    if (aqi.usAqi > 200) {
      return `High haze in ${household.neighborhood}: keep ${member.name} indoors until air improves around ${outlook.bestWindow.start}.`;
    }
    if (aqi.usAqi > 100) {
      return `Best outdoor window for ${member.name} is ${outlook.bestWindow.start}–${outlook.bestWindow.end} (${aqi.subLabel}).`;
    }
    return `Clean air in ${household.neighborhood} today — comfortable conditions for ${member.name}.`;
  }, [settings.explanationMode, outlook, member, aqi, household, snapshot]);

  // Empty state: No household or members set up yet
  if (!household || !member || !summary) {
    return (
      <section aria-label="Today overview empty state" className="panel-surface rounded-xl p-8 text-center space-y-4">
        <UserPlus className="w-8 h-8 mx-auto text-[var(--bb-accent)]" aria-hidden="true" />
        <h1 className="font-display text-xl font-bold text-[var(--bb-ink)]">
          Set up your location and household
        </h1>
        <p className="text-sm text-[var(--bb-muted)] max-w-md mx-auto">
          Add your neighborhood and family members to calculate real clean-air allowances from live Open-Meteo data.
        </p>
        <button
          type="button"
          onClick={() => setOnboardingOpen(true)}
          className="min-h-[40px] px-5 rounded-lg font-semibold text-xs inline-flex items-center gap-2"
          style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
        >
          <span>Start household setup</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>
    );
  }

  // Loading state with no cached snapshot yet
  if (airStatus === 'loading' && !snapshot) {
    return (
      <section aria-label="Today loading" className="panel-surface rounded-xl p-8 text-center space-y-3">
        <RefreshCw className="w-6 h-6 mx-auto animate-spin text-[var(--bb-accent)]" aria-hidden="true" />
        <h1 className="font-display text-lg font-bold text-[var(--bb-ink)]">
          Fetching live air quality for {household.neighborhood}…
        </h1>
        <p className="text-xs text-[var(--bb-muted)]">
          Daily allowance for {member.name}: {summary.allowanceUg} ug PM2.5
        </p>
      </section>
    );
  }

  // Offline empty or network error with no cached snapshot
  if (!snapshot) {
    return (
      <section aria-label="Live air unavailable" className="panel-surface rounded-xl p-8 space-y-4">
        <div className="flex items-start gap-3">
          <WifiOff className="w-6 h-6 text-[var(--bb-over)] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold text-[var(--bb-ink)]">
              Live air data unavailable for {household.neighborhood}
            </h1>
            <p className="text-sm text-[var(--bb-muted)]">
              {airError ?? 'No live or cached air snapshot is available yet. Connect to the internet and retry.'}
            </p>
            <p className="text-xs font-mono-num text-[var(--bb-muted)] pt-1">
              {member.name}'s computed daily allowance: {summary.allowanceUg} ug PM2.5
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void fetchLiveAir(true)}
          className="min-h-[38px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2"
          style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry live air fetch</span>
        </button>
      </section>
    );
  }

  const handleAcceptNext = () => {
    if (!nextSaving) return;
    setSavingFlash(true);
    acceptRecommendation(nextSaving);
    setTimeout(() => setSavingFlash(false), 750);
  };

  const openPollutantWhy = (name: string, value: number, unit: string, note: string) => {
    setWhyPayload({
      id: `why-pollutant-${name}`,
      title: `${name} ambient reading`,
      headlineNumber: `${value}`,
      unit,
      plainSentence: note,
      inputs: [
        { label: 'Neighborhood cell', value: household.h3Cell },
        { label: 'Source', value: `${snapshot.providerLabel ?? 'Live'} (${formatSnapshotAge(snapshot.fetchedAt)})` },
        { label: 'Standard', value: aqi!.standard },
        { label: 'US AQI', value: `${snapshot.current.usAqi || aqi!.usAqi} (${aqi!.subLabel})` },
      ],
      formula: 'US EPA piecewise linear interpolation inside PM2.5 breakpoint band',
      working: `PM2.5 ${snapshot.current.pm25} ug/m3 -> AQI ${snapshot.current.usAqi || aqi!.usAqi}. Optional estimate: ~${computeCigaretteEquivalent(snapshot.current.pm25)} cig/day eq.`,
      assumptions: [
        { statement: 'Coarse cell reading; busy arterial roads can run 20–30% higher.', source: 'BreathBank spatial model' },
      ],
      uncertainty: {
        low: Math.round(value * 0.85 * 10) / 10,
        high: Math.round(value * 1.2 * 10) / 10,
        unit,
        note: 'Local traffic and wind gusts create street-level variation.',
      },
    });
  };

  const displayUsAqi = snapshot.current.usAqi || aqi!.usAqi;

  return (
    <section aria-label="Today overview" className="space-y-6">
      {/* Page Title & Verdict */}
      <div className="flex items-end justify-between gap-6 border-b border-[var(--bb-border)] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--bb-ink)] tracking-tight">
            {member.name}'s Clean-Air Overview
          </h1>
          <p className="text-sm text-[var(--bb-muted)] mt-1">{verdict}</p>
          <p className="text-xs font-mono-num text-[var(--bb-muted)] mt-1">
            Estimated from your schedule and what you've logged · {formatSnapshotAge(snapshot.fetchedAt)} ({snapshot.providerLabel ?? snapshot.source})
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('plan')}
          className="min-h-[38px] px-4 py-1.5 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-surface)] text-xs font-semibold text-[var(--bb-ink)] hover:bg-black/[0.02] dark:hover:bg-white/[0.04] inline-flex items-center gap-2 shrink-0 whitespace-nowrap"
        >
          <span>Adjust 24h schedule</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* 4-Column Architectural KPI Strip */}
      <div className="panel-surface rounded-xl grid grid-cols-4 divide-x divide-[var(--bb-border)]">
        <button
          type="button"
          onClick={() => setWhyPayload(summary.allowanceWhy)}
          className="p-5 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
        >
          <span className="text-xs font-medium text-[var(--bb-muted)] block">
            {summary.isOver ? 'Over daily allowance' : 'Remaining allowance'}
          </span>
          <span
            className="font-mono-num text-2xl font-bold mt-1 block"
            style={{ color: summary.isOver ? 'var(--bb-over)' : 'var(--bb-ink)' }}
          >
            {Math.abs(summary.balanceUg)} ug
          </span>
          <span className="font-mono-num text-xs text-[var(--bb-muted)] mt-0.5 block">
            of {summary.allowanceUg} ug daily limit
          </span>
        </button>

        <div className="p-5">
          <span className="text-xs font-medium text-[var(--bb-muted)] block">Logged saved today</span>
          <span className="font-mono-num text-2xl font-bold text-[var(--bb-saved)] mt-1 block">
            +{summary.savedUg} ug
          </span>
          <span className="font-mono-num text-xs text-[var(--bb-muted)] mt-0.5 block">
            {summary.savedPct}% below baseline · {summary.totalEmissionsSaved} kg CO2e
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            openPollutantWhy(
              'PM2.5',
              snapshot.current.pm25,
              'ug/m3',
              'Fine particles (<=2.5 um) dominate clean-air budget math.'
            )
          }
          className="p-5 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
        >
          <span className="text-xs font-medium text-[var(--bb-muted)] block">Ambient US AQI</span>
          <span className="font-mono-num text-2xl font-bold text-[var(--bb-ink)] mt-1 block">
            {displayUsAqi}
          </span>
          <span className="font-mono-num text-xs text-[var(--bb-muted)] mt-0.5 block">
            {aqi!.subLabel} · PM2.5 {snapshot.current.pm25} ug/m3
          </span>
        </button>

        <div className="p-5">
          <span className="text-xs font-medium text-[var(--bb-muted)] block">Cleanest window</span>
          <span className="font-mono-num text-2xl font-bold text-[var(--bb-saved)] mt-1 block">
            {outlook ? `${outlook.bestWindow.start}–${outlook.bestWindow.end}` : '--:--'}
          </span>
          <span className="font-mono-num text-xs text-[var(--bb-muted)] mt-0.5 block">
            {outlook ? `Forecast ~${outlook.bestWindow.pm25} ug/m3` : 'No hourly forecast'}
          </span>
        </div>
      </div>

      {/* Primary Split */}
      <div className="grid grid-cols-12 gap-6 items-stretch">
        <div className="col-span-7 panel-surface rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="flex items-center gap-8">
            <div className="relative shrink-0">
              <AnimatePresence>
                {savingFlash && (
                  <motion.div
                    initial={{ scale: 0.7, opacity: 0 }}
                    animate={{ scale: 1.25, opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.4 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border-2"
                    style={{ borderColor: 'var(--bb-saved)' }}
                  />
                )}
              </AnimatePresence>

              <BreathRing
                allowanceUg={summary.allowanceUg}
                usedUg={summary.usedSoFarUg}
                savedUg={summary.savedUg}
                achievableSavingUg={summary.achievableSavingUg}
                savedPct={summary.savedPct}
                simpleMode={settings.simpleMode}
                onInspectBalance={() => setWhyPayload(summary.allowanceWhy)}
                size={208}
              />
            </div>

            <div className="flex-1 min-w-0 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[var(--bb-ink)]">
                  Ambient pollutant breakdown
                </h2>
                <span className="text-xs text-[var(--bb-muted)]">Click row for math</span>
              </div>

              <div className="divide-y divide-[var(--bb-border)] border-t border-b border-[var(--bb-border)]">
                {[
                  { label: 'PM2.5', desc: 'Fine particles', val: snapshot.current.pm25, unit: 'ug/m3', note: 'Fine particles (<=2.5 um) dominate clean-air budget math.' },
                  { label: 'PM10', desc: 'Coarse dust', val: snapshot.current.pm10, unit: 'ug/m3', note: 'Coarse road dust and construction particulates.' },
                  { label: 'NO2', desc: 'Traffic & stove gas', val: snapshot.current.no2, unit: 'ug/m3', note: 'Nitrogen dioxide from diesel traffic and gas stoves.' },
                  { label: 'O3', desc: 'Ground-level ozone', val: snapshot.current.o3, unit: 'ug/m3', note: 'Ground-level ozone often rises in sunny afternoon hours.' },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => openPollutantWhy(p.label, p.val, p.unit, p.note)}
                    className="w-full py-2.5 flex items-center justify-between text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.03] px-1 transition-colors"
                  >
                    <span className="text-xs">
                      <strong className="font-mono-num text-[var(--bb-ink)]">{p.label}</strong>
                      <span className="text-[var(--bb-muted)] ml-2">{p.desc}</span>
                    </span>
                    <span className="font-mono-num text-xs font-semibold text-[var(--bb-ink)]">
                      {p.val} <span className="text-[var(--bb-muted)] font-normal">{p.unit}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-[var(--bb-border)] pt-3">
            <button
              type="button"
              onClick={() => setDetailsOpen((o) => !o)}
              aria-expanded={detailsOpen}
              className="text-xs font-medium text-[var(--bb-muted)] hover:text-[var(--bb-ink)] inline-flex items-center gap-1.5"
            >
              <span>
                {settings.simpleMode ? copy.allowanceSimple : copy.allowanceLabel}:{' '}
                <strong className="font-mono-num text-[var(--bb-ink)]">{summary.allowanceUg} ug</strong>
              </span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${detailsOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {detailsOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden pt-3 grid grid-cols-3 gap-4 text-xs"
                >
                  <div>
                    <span className="text-[var(--bb-muted)] block">Used so far (est.)</span>
                    <span className="font-mono-num font-semibold text-[var(--bb-ink)]">{summary.usedSoFarUg} ug</span>
                  </div>
                  <div>
                    <span className="text-[var(--bb-muted)] block">Full day projected</span>
                    <span className="font-mono-num font-semibold text-[var(--bb-muted)]">{summary.projectedDayUg} ug</span>
                  </div>
                  <div className="text-right">
                    <button
                      type="button"
                      onClick={() => setWhyPayload(summary.allowanceWhy)}
                      className="text-[var(--bb-accent)] font-semibold hover:underline underline-offset-4"
                    >
                      Open allowance receipt
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="col-span-5 flex flex-col justify-between gap-5">
          {nextSaving ? (
            <div className="panel-surface rounded-xl p-6 flex-1 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-medium text-[var(--bb-muted)]">{copy.nextSaving}</span>
                    <span aria-hidden="true">·</span>
                    <StampBadge category={nextSaving.spec.stamp} />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setWhyPayload({
                        id: `why-next-${nextSaving.spec.id}`,
                        title: nextSaving.title,
                        headlineNumber: `+${nextSaving.savedUg}`,
                        unit: 'ug saved',
                        plainSentence: nextSaving.plainWhy,
                        inputs: [
                          { label: 'Main driver', value: nextSaving.spec.mainDriver },
                          { label: 'Ambient PM2.5', value: `${snapshot.current.pm25} ug/m3` },
                          { label: 'Emissions avoided', value: `${nextSaving.emissionsKg} kg CO2e` },
                        ],
                        formula: 'saved_ug = baseline_dose - adjusted_dose',
                        working: `Est. ${nextSaving.savedUg} ug clean-air saved for ${member.name}`,
                        assumptions: [{ statement: nextSaving.spec.costNote, source: `Catalog ${nextSaving.spec.id}` }],
                        uncertainty: {
                          low: Math.round(nextSaving.savedUg * 0.8 * 10) / 10,
                          high: Math.round(nextSaving.savedUg * 1.2 * 10) / 10,
                          unit: 'ug',
                          note: 'Estimated from your schedule and live air concentration.',
                        },
                      })
                    }
                    className="text-xs font-medium text-[var(--bb-accent)] hover:underline underline-offset-4"
                  >
                    {copy.why}
                  </button>
                </div>

                <h2 className="font-display text-lg font-bold text-[var(--bb-ink)] leading-snug">
                  {nextSaving.title}
                </h2>
                <p className="text-sm text-[var(--bb-muted)] leading-relaxed">{nextSaving.plainWhy}</p>
              </div>

              <div className="mt-5 pt-4 border-t border-[var(--bb-border)] space-y-4">
                <div className="flex items-center gap-4 font-mono-num text-xs">
                  <span className="font-bold text-[var(--bb-saved)]">+{nextSaving.savedUg} ug saved</span>
                  {nextSaving.emissionsKg > 0 && (
                    <span className="text-[var(--bb-muted)]">-{nextSaving.emissionsKg} kg CO2e</span>
                  )}
                  <span className="text-[var(--bb-muted)]">{nextSaving.spec.costNote}</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleAcceptNext}
                    className="flex-1 min-h-[40px] px-4 rounded-lg font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-opacity hover:opacity-90"
                    style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{copy.doIt}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissRecommendation(nextSaving.spec.id)}
                    className="min-h-[40px] px-4 rounded-lg border border-[var(--bb-border)] text-xs font-medium text-[var(--bb-muted)] hover:text-[var(--bb-ink)] inline-flex items-center gap-1.5"
                  >
                    <XIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{copy.notNow}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="panel-surface rounded-xl p-6 flex-1 flex flex-col justify-center">
              <h2 className="font-display text-base font-bold text-[var(--bb-ink)]">
                {summary.rankedRecommendations.length === 0
                  ? 'Clean air today — no urgent actions needed'
                  : 'All suggestions for today reviewed'}
              </h2>
              <p className="text-sm text-[var(--bb-muted)] mt-1">
                Open Ledger to quick-log outdoor trips or use Day Planner to test schedule changes.
              </p>
            </div>
          )}

          <TellerInputPill />
        </div>
      </div>

      <DayRibbon hourly={snapshot.hourly} compact />
    </section>
  );
};
