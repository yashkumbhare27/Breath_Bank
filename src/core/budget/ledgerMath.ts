import type {
  AirSnapshot,
  DailyHabit,
  HouseholdProfile,
  LedgerEntry,
  MaskType,
  MemberProfile,
  PlanBlock,
  QuickLogKind,
  WhyPayload,
} from '../api/types';
import { computeAqiFromPm25 } from '../air/aqi';
import { C_GUIDELINE_UG_M3, INDOOR_MODEL_CONSTANTS, MASK_FACTORS } from './constants';
import {
  buildBaselinePlanBlocks,
  computeAllowance,
  computeCommuteEmissionsKg,
  computeDayExposure,
  computeIndoorConcentration,
  computeUncertaintyRange,
  getVentilationRate,
} from '../impact/models';
import { rankRecommendationsForMember, type RankedRecommendation } from '../reco/catalog';

export const DEFAULT_PLAN_BLOCKS: PlanBlock[] = [
  { id: 'blk-commute', kind: 'commute', label: 'Commute', startHour: 8, durationHours: 1, intensity: 'light', outdoor: true },
  { id: 'blk-windows', kind: 'windows', label: 'Ventilation window', startHour: 14, durationHours: 2, intensity: 'rest', outdoor: false },
];

export function formatLocalDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatLocalTime(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function buildAllowanceWhy(
  member: MemberProfile,
  household: HouseholdProfile,
  snapshot: AirSnapshot | null
): WhyPayload {
  const { allowanceUg, vDay, sPerson, cGuideline } = computeAllowance(member);
  const cOut = snapshot?.current.pm25 ?? 0;
  const ve = getVentilationRate(member, 'light');
  const uncertainty = computeUncertaintyRange({
    cOut,
    ve,
    hours: 24,
    windowsOpen: false,
    purifierOn: household.purifierStatus === 'have_one',
    cadrM3h: household.purifierCadrM3h,
    roomVolumeM3: household.roomVolumeM3,
    maskType: 'none',
  });

  return {
    id: `why-allowance-${member.id}`,
    title: `${member.name}'s daily clean-air allowance`,
    headlineNumber: `${allowanceUg}`,
    unit: 'ug PM2.5',
    plainSentence: `Daily PM2.5 budget for ${member.name} scaled from the WHO 24-hour guideline, age breathing volume, and respiratory sensitivities.`,
    inputs: [
      { label: 'WHO 24h guideline (C_guideline)', value: `${cGuideline} ug/m3` },
      { label: 'Daily inhaled air (V_day)', value: `${vDay} m3/day`, timeOrNote: member.ageGroup },
      { label: 'Sensitivity multiplier (s_person)', value: `${sPerson}x`, timeOrNote: member.conditions.join(', ') || 'baseline' },
    ],
    formula: 'allowance_ug = C_guideline * V_day * s_person',
    working: `${cGuideline} ug/m3 * ${vDay} m3 * ${sPerson} = ${allowanceUg} ug`,
    assumptions: [
      { statement: 'WHO 2021 24h PM2.5 guideline = 15 ug/m3', source: C_GUIDELINE_UG_M3.source },
      { statement: 'Estimated from schedule and logged events; not a medical limit', source: 'BreathBank model' },
    ],
    uncertainty: {
      low: Math.round(allowanceUg * 0.85 * 10) / 10,
      high: Math.round(allowanceUg * 1.15 * 10) / 10,
      unit: 'ug',
      note: snapshot
        ? `Reflects +/-15% daily breathing rate variation (estimated indoor baseline ${uncertainty.low}–${uncertainty.high} ug).`
        : 'Reflects +/-15% daily breathing rate variation.',
    },
    controls: snapshot
      ? [
          { id: 'windowHours', label: 'Windows open hours', kind: 'range', value: 2, min: 0, max: 8, step: 1 },
          { id: 'purifierOn', label: 'Purifier running', kind: 'toggle', value: household.purifierStatus === 'have_one' },
          {
            id: 'maskType',
            label: 'Outdoor mask',
            kind: 'select',
            value: 'none',
            options: [
              { value: 'none', label: 'None' },
              { value: 'surgical', label: 'Surgical' },
              { value: 'n95', label: 'N95' },
            ],
          },
        ]
      : undefined,
    baseParams: snapshot
      ? {
          cOut,
          ve,
          hours: 8,
          windowOpenHours: 2,
          purifierOn: household.purifierStatus === 'have_one',
          maskType: 'none',
          roomVolumeM3: household.roomVolumeM3,
          cadrM3h: household.purifierCadrM3h,
          baselineDoseUg: Math.round(cOut * ve * 8 * 10) / 10,
        }
      : undefined,
  };
}

export function createRecoLedgerEntry(params: {
  reco: RankedRecommendation;
  member: MemberProfile;
  household: HouseholdProfile;
  snapshot: AirSnapshot;
  now?: Date;
}): LedgerEntry {
  const { reco, member, household, snapshot } = params;
  const now = params.now ?? new Date();
  const cOut = snapshot.current.pm25;
  const ve = getVentilationRate(member, 'light');

  return {
    id: `led-rec-${member.id}-${reco.spec.id}-${formatLocalDateKey(now)}-${now.getTime()}`,
    memberId: member.id,
    dateKey: formatLocalDateKey(now),
    time: formatLocalTime(now),
    stamp: reco.spec.stamp,
    title: reco.title,
    type: 'saved',
    status: 'logged',
    sourceEvent: 'recommendation',
    breathUg: reco.savedUg,
    emissionsKgCo2e: reco.emissionsKg,
    recoId: reco.spec.id,
    why: {
      id: `why-rec-${member.id}-${reco.spec.id}-${now.getTime()}`,
      title: reco.title,
      headlineNumber: `${reco.savedUg}`,
      unit: 'ug saved',
      plainSentence: reco.plainWhy,
      inputs: [
        { label: 'Action completed at', value: formatLocalTime(now) },
        { label: 'Main driver', value: reco.spec.mainDriver },
        { label: 'Ambient PM2.5 at completion', value: `${cOut} ug/m3` },
        { label: 'CO2e avoided', value: `${reco.emissionsKg} kg CO2e` },
      ],
      formula: 'saved_ug = dose_of_baseline_day - dose_of_adjusted_action',
      working: `Action logged at ${formatLocalTime(now)} yields +${reco.savedUg} ug credit against ${member.name}'s baseline at ${cOut} ug/m3 PM2.5.`,
      assumptions: [{ statement: reco.spec.costNote, source: `Recommendation ${reco.spec.id}` }],
      uncertainty: {
        low: Math.round(reco.savedUg * 0.78 * 10) / 10,
        high: Math.round(reco.savedUg * 1.22 * 10) / 10,
        unit: 'ug',
        note: 'Estimated from schedule and live outdoor PM2.5.',
      },
      baseParams: {
        cOut,
        ve,
        hours: 2,
        windowOpenHours: 0,
        purifierOn: household.purifierStatus === 'have_one',
        maskType: 'none',
        roomVolumeM3: household.roomVolumeM3,
        cadrM3h: household.purifierCadrM3h,
        baselineDoseUg: Math.round(cOut * ve * 2 * 10) / 10,
      },
    },
  };
}

export function createHabitPlannedEntry(params: {
  habit: DailyHabit;
  member: MemberProfile;
  snapshot: AirSnapshot | null;
  now?: Date;
}): LedgerEntry {
  const { habit, member, snapshot } = params;
  const now = params.now ?? new Date();
  const cOut = snapshot?.current.pm25 ?? 0;

  return {
    id: `led-hab-${habit.id}-${formatLocalDateKey(now)}`,
    memberId: habit.memberId,
    dateKey: formatLocalDateKey(now),
    time: habit.timeBlock,
    stamp: habit.stamp,
    title: habit.title,
    type: 'saved',
    status: 'planned',
    sourceEvent: 'habit',
    habitId: habit.id,
    breathUg: habit.estimatedSavedUg,
    emissionsKgCo2e: habit.emissionsSavedKg,
    why: {
      id: `why-hab-${habit.id}-${formatLocalDateKey(now)}`,
      title: `Daily habit: ${habit.title}`,
      headlineNumber: `${habit.estimatedSavedUg}`,
      unit: 'ug (planned)',
      plainSentence: `Recurring habit scheduled at ${habit.timeBlock} for ${member.name}. Confirm once done to count toward earned clean air.`,
      inputs: [
        { label: 'Scheduled time', value: habit.timeBlock },
        { label: 'Ambient PM2.5', value: snapshot ? `${cOut} ug/m3` : 'No snapshot' },
        { label: 'Status', value: 'Planned (awaiting confirmation)' },
      ],
      formula: 'planned_saving_ug = habit_estimated_saving',
      working: `${habit.estimatedSavedUg} ug estimated credit when completed`,
      assumptions: [{ statement: 'Created automatically when recurring Daily Habit reached its due window', source: 'Daily Habit schedule' }],
      uncertainty: {
        low: Math.round(habit.estimatedSavedUg * 0.8 * 10) / 10,
        high: Math.round(habit.estimatedSavedUg * 1.2 * 10) / 10,
        unit: 'ug',
        note: 'Estimated from schedule and saved habit settings.',
      },
    },
  };
}

export function createQuickLogLedgerEntry(params: {
  kind: QuickLogKind;
  minutes: number;
  member: MemberProfile;
  household: HouseholdProfile;
  snapshot: AirSnapshot;
  purifierOn: boolean;
  maskType: MaskType;
  now?: Date;
}): LedgerEntry {
  const { kind, minutes, member, household, snapshot, purifierOn, maskType } = params;
  const now = params.now ?? new Date();
  const hours = Math.max(0.1, Math.round((minutes / 60) * 100) / 100);
  const cOut = snapshot.current.pm25;

  let title = '';
  let stamp: LedgerEntry['stamp'] = 'ROUTINE';
  let type: LedgerEntry['type'] = 'used';
  let breathUg = 0;
  let emissionsKgCo2e = 0;
  let ve = getVentilationRate(member, 'light');
  let baselineDoseUg = Math.round(cOut * ve * hours * 10) / 10;
  let working = '';
  let formula = 'dose_ug = C_here * mask_factor * VE * hours';
  let plainSentence = '';

  if (kind === 'outdoor') {
    ve = getVentilationRate(member, 'brisk');
    const maskF = MASK_FACTORS[maskType].value;
    breathUg = Math.round(cOut * maskF * ve * hours * 10) / 10;
    baselineDoseUg = Math.round(cOut * ve * hours * 10) / 10;
    stamp = 'ROUTINE';
    type = 'used';
    title = `Quick log: ${minutes}m outdoors (${maskType === 'none' ? 'unmasked' : maskType})`;
    working = `${cOut} ug/m3 * ${maskF} * ${ve} m3/h * ${hours} h = ${breathUg} ug`;
    plainSentence = `Logged ${minutes} minutes outdoors at ${cOut} ug/m3 PM2.5 for ${member.name}.`;
  } else if (kind === 'metro') {
    ve = getVentilationRate(member, 'rest');
    const km = Math.max(1, Math.round((minutes / 3) * 10) / 10);
    const carDose = Math.round(cOut * 1.15 * ve * hours * 10) / 10;
    const metroDose = Math.round(cOut * 0.72 * ve * hours * 10) / 10;
    breathUg = Math.max(1, Math.round((carDose - metroDose) * 10) / 10);
    emissionsKgCo2e = Math.max(0.1, Math.round((computeCommuteEmissionsKg('car', km) - computeCommuteEmissionsKg('metro', km)) * 100) / 100);
    baselineDoseUg = carDose;
    stamp = 'SWITCH';
    type = 'saved';
    title = `Quick log: ${minutes}m metro trip (~${km} km)`;
    formula = 'saved_ug = road_dose - metro_dose';
    working = `${carDose} ug (car) - ${metroDose} ug (metro) = +${breathUg} ug saved`;
    plainSentence = `Taking metro instead of road traffic cut inhaled PM2.5 and avoided ${emissionsKgCo2e} kg CO2e.`;
  } else if (kind === 'gas_cooking') {
    ve = getVentilationRate(member, 'light');
    const cInBase = computeIndoorConcentration({
      cOut,
      windowsOpen: false,
      purifierOn,
      cadrM3h: household.purifierCadrM3h,
      roomVolumeM3: household.roomVolumeM3,
    });
    const cSpike = Math.round((cInBase * 1.4 + 8) * 10) / 10;
    breathUg = Math.round(cSpike * ve * hours * 10) / 10;
    baselineDoseUg = Math.round(cInBase * ve * hours * 10) / 10;
    stamp = 'INDOOR';
    type = 'used';
    title = `Quick log: ${minutes}m gas cooking`;
    working = `${cSpike} ug/m3 (est. kitchen PM2.5) * ${ve} m3/h * ${hours} h = ${breathUg} ug`;
    plainSentence = `Logged ${minutes} minutes of gas stove cooking at elevated indoor kitchen particulates.`;
  } else {
    ve = getVentilationRate(member, 'light');
    const cOpen = computeIndoorConcentration({
      cOut,
      windowsOpen: true,
      purifierOn,
      cadrM3h: household.purifierCadrM3h,
      roomVolumeM3: household.roomVolumeM3,
    });
    breathUg = Math.round(cOpen * ve * hours * 10) / 10;
    baselineDoseUg = breathUg;
    stamp = 'INDOOR';
    type = 'used';
    title = `Quick log: ${minutes}m windows open`;
    working = `${cOpen} ug/m3 (C_in open) * ${ve} m3/h * ${hours} h = ${breathUg} ug`;
    plainSentence = `Windows kept open for ${minutes} minutes while outdoor PM2.5 was ${cOut} ug/m3.`;
  }

  return {
    id: `led-q-${member.id}-${kind}-${now.getTime()}`,
    memberId: member.id,
    dateKey: formatLocalDateKey(now),
    time: formatLocalTime(now),
    stamp,
    title,
    type,
    status: 'logged',
    sourceEvent: 'quick_log',
    breathUg,
    emissionsKgCo2e,
    quickLogMeta: { kind, minutes, cOut, ve, baselineDoseUg },
    why: {
      id: `why-q-${kind}-${now.getTime()}`,
      title,
      headlineNumber: `${type === 'saved' ? '+' : ''}${breathUg}`,
      unit: type === 'saved' ? 'ug saved' : 'ug used',
      plainSentence,
      inputs: [
        { label: 'Duration logged', value: `${minutes} min (${hours} h)` },
        { label: 'Ambient PM2.5', value: `${cOut} ug/m3` },
        { label: 'Breathing rate (VE)', value: `${ve} m3/h` },
      ],
      formula,
      working,
      assumptions: [
        { statement: `Closed exchange ${INDOOR_MODEL_CONSTANTS.airExchangeClosedPerHour.value}/h, open ${INDOOR_MODEL_CONSTANTS.airExchangeOpenPerHour.value}/h`, source: INDOOR_MODEL_CONSTANTS.airExchangeClosedPerHour.source },
      ],
      uncertainty: {
        low: Math.round(breathUg * 0.8 * 10) / 10,
        high: Math.round(breathUg * 1.2 * 10) / 10,
        unit: 'ug',
        note: 'Estimated from your schedule and what you logged.',
      },
      baseParams: {
        cOut,
        ve,
        hours,
        windowOpenHours: kind === 'windows_open' ? hours : 0,
        purifierOn,
        maskType,
        roomVolumeM3: household.roomVolumeM3,
        cadrM3h: household.purifierCadrM3h,
        baselineDoseUg,
      },
    },
  };
}

export function computeMemberTodaySummary(params: {
  member: MemberProfile;
  household: HouseholdProfile;
  snapshot: AirSnapshot | null;
  storedEntries: LedgerEntry[];
  blocks: PlanBlock[];
  purifierOn: boolean;
  maskType: MaskType;
  workFromHome: boolean;
  nowDate?: Date;
}) {
  const { member, household, snapshot, storedEntries, blocks } = params;
  const now = params.nowDate ?? new Date();
  const todayKey = formatLocalDateKey(now);
  const allowance = computeAllowance(member);

  const memberTodayEntries = storedEntries.filter(
    (e) => e.memberId === member.id && e.dateKey === todayKey && e.status !== 'skipped'
  );

  const loggedEntries = memberTodayEntries.filter((e) => e.status === 'logged');
  const plannedEntries = memberTodayEntries.filter((e) => e.status === 'planned');

  const loggedSavedUg = Math.round(
    loggedEntries.filter((e) => e.type === 'saved').reduce((s, e) => s + e.breathUg, 0) * 10
  ) / 10;

  const plannedSavedUg = Math.round(
    plannedEntries.filter((e) => e.type === 'saved').reduce((s, e) => s + e.breathUg, 0) * 10
  ) / 10;

  const loggedUsedUg = Math.round(
    loggedEntries.filter((e) => e.type === 'used').reduce((s, e) => s + e.breathUg, 0) * 10
  ) / 10;

  const totalEmissionsSaved = Math.round(
    loggedEntries.filter((e) => e.type === 'saved').reduce((s, e) => s + e.emissionsKgCo2e, 0) * 100
  ) / 100;

  if (!snapshot) {
    return {
      hasLiveSnapshot: false,
      allowanceUg: allowance.allowanceUg,
      usedSoFarUg: loggedUsedUg,
      projectedDayUg: loggedUsedUg,
      usedUg: loggedUsedUg,
      savedUg: loggedSavedUg,
      plannedSavedUg,
      balanceUg: Math.round((allowance.allowanceUg - loggedUsedUg) * 10) / 10,
      isOver: allowance.allowanceUg - loggedUsedUg < 0,
      savedPct: 0,
      achievableSavingUg: 0,
      baselineDoseUg: 0,
      usAqi: null as number | null,
      band: 'fair' as const,
      totalEmissionsSaved,
      rankedRecommendations: [] as RankedRecommendation[],
      nextSaving: undefined as RankedRecommendation | undefined,
      entries: memberTodayEntries,
      allowanceWhy: buildAllowanceWhy(member, household, null),
    };
  }

  const baselineBlocks = buildBaselinePlanBlocks(member, household);
  const baseline = computeDayExposure({
    member,
    household,
    snapshot,
    blocks: baselineBlocks,
    purifierOn: false,
    maskType: 'none',
    workFromHome: false,
    nowDate: now,
  });

  const actual = computeDayExposure({
    member,
    household,
    snapshot,
    blocks,
    purifierOn: params.purifierOn,
    maskType: params.maskType,
    workFromHome: params.workFromHome,
    windowsClosedOnPeak: true,
    nowDate: now,
  });

  const ranked = rankRecommendationsForMember(member, household, snapshot);
  const acceptedRecoIds = loggedEntries
    .filter((e) => e.sourceEvent === 'recommendation' && e.recoId)
    .map((e) => e.recoId!);

  const usedSoFarUg = Math.max(0, Math.round((actual.usedSoFarUg + loggedUsedUg - loggedSavedUg * 0.25) * 10) / 10);
  const projectedDayUg = Math.max(
    usedSoFarUg,
    Math.round((actual.totalDoseUg + loggedUsedUg - loggedSavedUg * 0.45) * 10) / 10
  );

  // Remaining allowance tracks actual exposure integrated so far vs daily budget
  const balanceUg = Math.round((allowance.allowanceUg - usedSoFarUg) * 10) / 10;
  const achievableSavingUg = Math.round(ranked.slice(0, 4).reduce((sum, r) => sum + r.savedUg, 0) * 10) / 10;
  const savedPct =
    baseline.totalDoseUg > 0 ? Math.min(95, Math.round((loggedSavedUg / baseline.totalDoseUg) * 100)) : 0;
  const { usAqi, band } = computeAqiFromPm25(snapshot.current.pm25);

  return {
    hasLiveSnapshot: true,
    allowanceUg: allowance.allowanceUg,
    usedSoFarUg,
    projectedDayUg,
    usedUg: usedSoFarUg,
    savedUg: loggedSavedUg,
    plannedSavedUg,
    balanceUg,
    isOver: balanceUg < 0,
    savedPct,
    achievableSavingUg,
    baselineDoseUg: baseline.totalDoseUg,
    usAqi,
    band,
    totalEmissionsSaved,
    rankedRecommendations: ranked,
    nextSaving: ranked.find((r) => !acceptedRecoIds.includes(r.spec.id)) ?? ranked[0],
    entries: memberTodayEntries,
    allowanceWhy: buildAllowanceWhy(member, household, snapshot),
  };
}

export interface StoredDayRow {
  dateKey: string;
  label: string;
  usedUg: number;
  savedUg: number;
  emissionsKg: number;
  entryCount: number;
}

export function buildWeeklyRowsFromLedger(
  dailyLedgers: Record<string, LedgerEntry[]>,
  memberId: string
): StoredDayRow[] {
  const keys = Object.keys(dailyLedgers).sort();
  const recentKeys = keys.slice(-7);
  const todayKey = formatLocalDateKey(new Date());

  return recentKeys.map((dateKey) => {
    const dayEntries = (dailyLedgers[dateKey] ?? []).filter(
      (e) => e.memberId === memberId && e.status === 'logged'
    );
    const usedUg = Math.round(dayEntries.filter((e) => e.type === 'used').reduce((s, e) => s + e.breathUg, 0) * 10) / 10;
    const savedUg = Math.round(dayEntries.filter((e) => e.type === 'saved').reduce((s, e) => s + e.breathUg, 0) * 10) / 10;
    const emissionsKg = Math.round(dayEntries.filter((e) => e.type === 'saved').reduce((s, e) => s + e.emissionsKgCo2e, 0) * 100) / 100;
    return {
      dateKey,
      label: dateKey === todayKey ? 'Today' : dateKey,
      usedUg,
      savedUg,
      emissionsKg,
      entryCount: dayEntries.length,
    };
  });
}

export function computeStreakFromLedger(dailyLedgers: Record<string, LedgerEntry[]>): number {
  const keys = Object.keys(dailyLedgers).sort().reverse();
  if (keys.length === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 60; i++) {
    const key = formatLocalDateKey(cursor);
    const entries = (dailyLedgers[key] ?? []).filter((e) => e.status === 'logged' && e.type === 'saved');
    if (entries.length > 0) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      // If nothing logged yet today, check yesterday cleanly
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function computeTotalSavedFromLedger(dailyLedgers: Record<string, LedgerEntry[]>): {
  todaySavedUg: number;
  todayCo2eKg: number;
  seasonSavedUg: number;
  seasonCo2eKg: number;
} {
  const todayKey = formatLocalDateKey(new Date());
  let todaySavedUg = 0;
  let todayCo2eKg = 0;
  let seasonSavedUg = 0;
  let seasonCo2eKg = 0;

  for (const [dateKey, entries] of Object.entries(dailyLedgers)) {
    for (const e of entries) {
      if (e.status === 'logged' && e.type === 'saved') {
        seasonSavedUg += e.breathUg;
        seasonCo2eKg += e.emissionsKgCo2e;
        if (dateKey === todayKey) {
          todaySavedUg += e.breathUg;
          todayCo2eKg += e.emissionsKgCo2e;
        }
      }
    }
  }

  return {
    todaySavedUg: Math.round(todaySavedUg * 10) / 10,
    todayCo2eKg: Math.round(todayCo2eKg * 100) / 100,
    seasonSavedUg: Math.round(seasonSavedUg * 10) / 10,
    seasonCo2eKg: Math.round(seasonCo2eKg * 100) / 100,
  };
}
