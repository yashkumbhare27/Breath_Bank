import type {
  AirSnapshot,
  CommuteMode,
  HouseholdProfile,
  MaskType,
  MemberProfile,
  PlanBlock,
} from '../api/types';
import {
  C_GUIDELINE_UG_M3,
  CIGARETTE_EQUIVALENT_DIVISOR,
  EMISSIONS_KG_CO2E_PER_PKM,
  IN_VEHICLE_FACTORS,
  INDOOR_MODEL_CONSTANTS,
  MASK_FACTORS,
  S_PERSON_MULTIPLIERS,
  V_DAY_M3,
  VENTILATION_RATE_M3_H,
} from '../budget/constants';
import { buildOutlookFromSnapshot } from '../air/outlook';

export interface AllowanceResult {
  allowanceUg: number;
  vDay: number;
  sPerson: number;
  cGuideline: number;
}

export function computePersonMultiplier(member: MemberProfile): number {
  let factor = 1.0;
  for (const cond of member.conditions) {
    factor *= S_PERSON_MULTIPLIERS.conditions[cond] ?? 1.0;
  }
  if (member.ageYears < 6 || member.ageYears > 65) {
    factor *= S_PERSON_MULTIPLIERS.ageEdgeMultiplier;
  }
  return Math.max(S_PERSON_MULTIPLIERS.floor, Math.round(factor * 100) / 100);
}

export function computeAllowance(member: MemberProfile): AllowanceResult {
  const vDay = V_DAY_M3[member.ageGroup].value;
  const sPerson = computePersonMultiplier(member);
  const cGuideline = C_GUIDELINE_UG_M3.value;
  const allowanceUg = Math.round(cGuideline * vDay * sPerson * 10) / 10;
  return { allowanceUg, vDay, sPerson, cGuideline };
}

export function computeIndoorConcentration(params: {
  cOut: number;
  windowsOpen: boolean;
  purifierOn: boolean;
  cadrM3h: number;
  roomVolumeM3: number;
  airExchangeOverride?: number;
  penetrationOverride?: number;
  depositionOverride?: number;
}): number {
  const a =
    params.airExchangeOverride ??
    (params.windowsOpen
      ? INDOOR_MODEL_CONSTANTS.airExchangeOpenPerHour.value
      : INDOOR_MODEL_CONSTANTS.airExchangeClosedPerHour.value);
  const P = params.penetrationOverride ?? INDOOR_MODEL_CONSTANTS.penetrationFactorP.value;
  const k = params.depositionOverride ?? INDOOR_MODEL_CONSTANTS.depositionRateKPerHour.value;
  const cadrRatio = params.purifierOn && params.roomVolumeM3 > 0 ? params.cadrM3h / params.roomVolumeM3 : 0;

  const cIn = (a * P * params.cOut) / (a + k + cadrRatio);
  return Math.round(cIn * 10) / 10;
}

function getAgeVentilationScale(ageGroup: MemberProfile['ageGroup']): number {
  if (ageGroup === 'child_6_12') return 0.72;
  if (ageGroup === 'senior') return 0.85;
  return 1.0;
}

function getCommuteDurationHours(commuteKm: number): number {
  if (commuteKm > 10) return 2;
  return commuteKm > 0 ? 1 : 0;
}

function getCommuteIntensity(mode: CommuteMode): PlanBlock['intensity'] {
  if (mode === 'cycle') return 'brisk';
  return mode === 'walk' ? 'light' : 'rest';
}

function getCookingMultiplier(kind: PlanBlock['kind'], fuel: HouseholdProfile['cookingFuel']): number {
  if (kind !== 'cooking') return 1.0;
  if (fuel === 'biomass') return 2.1;
  return fuel === 'lpg' ? 1.35 : 1.0;
}

export function getVentilationRate(member: MemberProfile, intensity: PlanBlock['intensity']): number {
  if (member.ageGroup === 'child_0_5') {
    return VENTILATION_RATE_M3_H.child_0_5[intensity];
  }
  const scale = getAgeVentilationScale(member.ageGroup);
  return Math.round(VENTILATION_RATE_M3_H.adult[intensity] * scale * 100) / 100;
}

export function computeTimeBlockDose(params: {
  cHere: number;
  ve: number;
  hours: number;
  maskType?: MaskType;
}): number {
  const maskFactor = MASK_FACTORS[params.maskType ?? 'none'].value;
  return Math.round(params.cHere * maskFactor * params.ve * params.hours * 10) / 10;
}

export function computeCommuteEmissionsKg(mode: CommuteMode, km: number): number {
  return Math.round(EMISSIONS_KG_CO2E_PER_PKM[mode].value * km * 100) / 100;
}

export function buildBaselinePlanBlocks(
  member: MemberProfile,
  _household: HouseholdProfile
): PlanBlock[] {
  const commuteHour = member.commuteStartHour ?? 8;
  const commuteDuration = getCommuteDurationHours(member.commuteKm);
  const blocks: PlanBlock[] = [];

  if (commuteDuration > 0) {
    blocks.push({
      id: `base-commute-${member.id}`,
      kind: 'commute',
      label: `Daily commute (${member.commuteMode.replace('_', ' ')})`,
      startHour: commuteHour,
      durationHours: commuteDuration,
      intensity: getCommuteIntensity(member.commuteMode),
      outdoor: true,
    });
  }

  if (member.outdoorHabits.includes('school_run')) {
    blocks.push({
      id: `base-school-${member.id}`,
      kind: 'school_run',
      label: 'School / morning outdoor trip',
      startHour: Math.max(6, Math.min(20, commuteHour)),
      durationHours: 1,
      intensity: 'light',
      outdoor: true,
    });
  }

  if (member.outdoorHabits.includes('exercise')) {
    blocks.push({
      id: `base-exercise-${member.id}`,
      kind: 'exercise',
      label: 'Outdoor exercise',
      startHour: 7,
      durationHours: 1,
      intensity: 'brisk',
      outdoor: true,
    });
  }

  if (member.outdoorHabits.includes('errands') && blocks.every((b) => b.kind !== 'school_run')) {
    blocks.push({
      id: `base-errands-${member.id}`,
      kind: 'school_run',
      label: 'Outdoor errands',
      startHour: 10,
      durationHours: 1,
      intensity: 'light',
      outdoor: true,
    });
  }

  const winStart = member.windowHabitHours?.[0] ?? 7;
  const winDur = Math.max(1, member.windowHabitHours?.length ?? 2);
  blocks.push({
    id: `base-windows-${member.id}`,
    kind: 'windows',
    label: 'Open windows',
    startHour: winStart,
    durationHours: winDur,
    intensity: 'rest',
    outdoor: false,
  });

  blocks.push({
    id: `base-cooking-${member.id}`,
    kind: 'cooking',
    label: 'Evening cooking',
    startHour: 19,
    durationHours: 1,
    intensity: 'light',
    outdoor: false,
  });

  return blocks;
}

export function buildPlanBlocksForMember(
  member: MemberProfile,
  household: HouseholdProfile,
  snapshot: AirSnapshot | null
): PlanBlock[] {
  const outlook = buildOutlookFromSnapshot(snapshot);
  const cleanHour = outlook?.bestWindow.hour ?? 14;
  const commuteHour = member.commuteStartHour ?? 8;
  const commuteDuration = getCommuteDurationHours(member.commuteKm);

  const blocks: PlanBlock[] = [];
  if (commuteDuration > 0) {
    blocks.push({
      id: 'blk-commute',
      kind: 'commute',
      label: `Commute (${member.commuteMode.replace('_', '-')})`,
      startHour: commuteHour,
      durationHours: commuteDuration,
      intensity: getCommuteIntensity(member.commuteMode),
      outdoor: true,
    });
  }

  if (member.outdoorHabits.includes('school_run')) {
    blocks.push({
      id: 'blk-school',
      kind: 'school_run',
      label: 'School / walk trip',
      startHour: Math.max(6, Math.min(20, commuteHour + 1)),
      durationHours: 1,
      intensity: 'light',
      outdoor: true,
    });
  }

  if (member.outdoorHabits.includes('exercise')) {
    blocks.push({
      id: 'blk-exercise',
      kind: 'exercise',
      label: 'Outdoor exercise / play',
      startHour: cleanHour,
      durationHours: 1,
      intensity: 'brisk',
      outdoor: true,
    });
  } else if (member.outdoorHabits.includes('errands')) {
    blocks.push({
      id: 'blk-errands',
      kind: 'school_run',
      label: 'Outdoor errands',
      startHour: cleanHour,
      durationHours: 1,
      intensity: 'light',
      outdoor: true,
    });
  }

  blocks.push({
    id: 'blk-windows',
    kind: 'windows',
    label: 'Ventilation window',
    startHour: member.windowHabitHours?.[0] ?? cleanHour,
    durationHours: Math.max(1, member.windowHabitHours?.length ?? 2),
    intensity: 'rest',
    outdoor: false,
  });

  if (household.cookingFuel !== 'induction') {
    blocks.push({
      id: 'blk-cooking',
      kind: 'cooking',
      label: 'Evening cooking',
      startHour: 19,
      durationHours: 1,
      intensity: 'light',
      outdoor: false,
    });
  }

  return blocks;
}

function getHourlyPointForClockHour(snapshot: AirSnapshot, hour: number) {
  const byHour = snapshot.hourly.slice(0, 24).find((pt) => {
    const parsed = new Date(pt.t);
    return !Number.isNaN(parsed.getTime()) && parsed.getHours() === hour;
  });
  return byHour ?? snapshot.hourly[hour] ?? snapshot.current;
}

function computeActiveBlockHour(params: {
  activeBlock: PlanBlock;
  cOut: number;
  windowsOpen: boolean;
  purifierOn: boolean;
  maskType: MaskType;
  commuteMode: CommuteMode;
  inVehicleFactor: number;
  member: MemberProfile;
  household: HouseholdProfile;
}) {
  const { activeBlock, cOut, windowsOpen, purifierOn, maskType, commuteMode, inVehicleFactor, member, household } = params;
  if (activeBlock.kind === 'commute') {
    const ve = getVentilationRate(member, getCommuteIntensity(commuteMode));
    const cHere = Math.round(cOut * inVehicleFactor * 10) / 10;
    const hourDose = computeTimeBlockDose({ cHere, ve, hours: 1, maskType });
    return { cHere, hourDose, location: `Commute (${commuteMode})`, isOutdoor: true };
  }
  if (activeBlock.outdoor) {
    const ve = getVentilationRate(member, activeBlock.intensity);
    const hourDose = computeTimeBlockDose({ cHere: cOut, ve, hours: 1, maskType });
    return { cHere: cOut, hourDose, location: activeBlock.label, isOutdoor: true };
  }
  const cookingMultiplier = getCookingMultiplier(activeBlock.kind, household.cookingFuel);
  const cHere =
    Math.round(
      computeIndoorConcentration({
        cOut,
        windowsOpen,
        purifierOn,
        cadrM3h: household.purifierCadrM3h,
        roomVolumeM3: household.roomVolumeM3,
      }) *
        cookingMultiplier *
        10
    ) / 10;
  const ve = getVentilationRate(member, activeBlock.intensity);
  const hourDose = computeTimeBlockDose({ cHere, ve, hours: 1 });
  return { cHere, hourDose, location: activeBlock.label, isOutdoor: false };
}

function computeSingleHourExposure(params: {
  h: number;
  snapshot: AirSnapshot;
  blocks: PlanBlock[];
  windowBlock: PlanBlock | undefined;
  windowsClosedOnPeak: boolean | undefined;
  workFromHome: boolean;
  purifierOn: boolean;
  maskType: MaskType;
  commuteMode: CommuteMode;
  inVehicleFactor: number;
  member: MemberProfile;
  household: HouseholdProfile;
}) {
  const { h, snapshot, blocks, windowBlock, member, household } = params;
  const pt = getHourlyPointForClockHour(snapshot, h);
  const cOut = pt.pm25;

  const activeBlock = blocks.find(
    (b) => b.kind !== 'windows' && h >= b.startHour && h < b.startHour + b.durationHours
  );
  const inWindowRange =
    Boolean(windowBlock) && h >= windowBlock!.startHour && h < windowBlock!.startHour + windowBlock!.durationHours;
  const windowsOpen = inWindowRange && !(params.windowsClosedOnPeak && cOut > 55);

  if (activeBlock && !(params.workFromHome && activeBlock.kind === 'commute')) {
    return {
      cOut,
      ...computeActiveBlockHour({
        activeBlock,
        cOut,
        windowsOpen,
        purifierOn: params.purifierOn,
        maskType: params.maskType,
        commuteMode: params.commuteMode,
        inVehicleFactor: params.inVehicleFactor,
        member,
        household,
      }),
    };
  }

  const cHere = computeIndoorConcentration({
    cOut,
    windowsOpen,
    purifierOn: params.purifierOn,
    cadrM3h: household.purifierCadrM3h,
    roomVolumeM3: household.roomVolumeM3,
  });
  const isSleep = h < 6 || h >= 22;
  const ve = getVentilationRate(member, isSleep ? 'rest' : 'light');
  return {
    cOut,
    cHere,
    hourDose: computeTimeBlockDose({ cHere, ve, hours: 1 }),
    location: windowsOpen ? 'Home (ventilated)' : 'Home (indoors)',
    isOutdoor: false,
  };
}

export function computeDayExposure(params: {
  member: MemberProfile;
  household: HouseholdProfile;
  snapshot: AirSnapshot;
  blocks: PlanBlock[];
  purifierOn: boolean;
  maskType: MaskType;
  workFromHome: boolean;
  overrideCommuteMode?: CommuteMode;
  windowsClosedOnPeak?: boolean;
  nowDate?: Date;
}): {
  totalDoseUg: number;
  usedSoFarUg: number;
  projectedRemainingUg: number;
  outdoorDoseUg: number;
  indoorDoseUg: number;
  commuteEmissionsKg: number;
  hourBreakdown: { hour: number; cOut: number; cHere: number; doseUg: number; location: string }[];
} {
  const { member, household, snapshot, blocks } = params;
  const now = params.nowDate ?? new Date();
  const currentHour = now.getHours();
  const currentMinuteFraction = Math.max(0.05, Math.min(1, now.getMinutes() / 60 || 0.5));

  const commuteMode = params.overrideCommuteMode ?? member.commuteMode;
  const inVehicleFactor = IN_VEHICLE_FACTORS[commuteMode].factor;

  let totalDoseUg = 0;
  let usedSoFarUg = 0;
  let projectedRemainingUg = 0;
  let outdoorDoseUg = 0;
  let indoorDoseUg = 0;
  const hourBreakdown: { hour: number; cOut: number; cHere: number; doseUg: number; location: string }[] = [];

  const windowBlock = blocks.find((b) => b.kind === 'windows');

  for (let h = 0; h < 24; h++) {
    const { cOut, cHere, hourDose, location, isOutdoor } = computeSingleHourExposure({
      h,
      snapshot,
      blocks,
      windowBlock,
      windowsClosedOnPeak: params.windowsClosedOnPeak,
      workFromHome: params.workFromHome,
      purifierOn: params.purifierOn,
      maskType: params.maskType,
      commuteMode,
      inVehicleFactor,
      member,
      household,
    });

    totalDoseUg += hourDose;
    if (isOutdoor) outdoorDoseUg += hourDose;
    else indoorDoseUg += hourDose;

    if (h < currentHour) {
      usedSoFarUg += hourDose;
    } else if (h === currentHour) {
      usedSoFarUg += hourDose * currentMinuteFraction;
      projectedRemainingUg += hourDose * (1 - currentMinuteFraction);
    } else {
      projectedRemainingUg += hourDose;
    }

    hourBreakdown.push({ hour: h, cOut, cHere, doseUg: hourDose, location });
  }

  const commuteEmissionsKg =
    params.workFromHome || !blocks.some((b) => b.kind === 'commute')
      ? 0
      : computeCommuteEmissionsKg(commuteMode, member.commuteKm * 2);

  return {
    totalDoseUg: Math.round(totalDoseUg * 10) / 10,
    usedSoFarUg: Math.round(usedSoFarUg * 10) / 10,
    projectedRemainingUg: Math.round(projectedRemainingUg * 10) / 10,
    outdoorDoseUg: Math.round(outdoorDoseUg * 10) / 10,
    indoorDoseUg: Math.round(indoorDoseUg * 10) / 10,
    commuteEmissionsKg,
    hourBreakdown,
  };
}

export function computeUncertaintyRange(params: {
  cOut: number;
  ve: number;
  hours: number;
  windowsOpen: boolean;
  purifierOn: boolean;
  cadrM3h: number;
  roomVolumeM3: number;
  maskType: MaskType;
}): { low: number; high: number } {
  const cInLow = computeIndoorConcentration({
    cOut: params.cOut,
    windowsOpen: params.windowsOpen,
    purifierOn: params.purifierOn,
    cadrM3h: params.cadrM3h,
    roomVolumeM3: params.roomVolumeM3,
    airExchangeOverride: params.windowsOpen
      ? INDOOR_MODEL_CONSTANTS.airExchangeOpenPerHour.range[0]
      : INDOOR_MODEL_CONSTANTS.airExchangeClosedPerHour.range[0],
    penetrationOverride: INDOOR_MODEL_CONSTANTS.penetrationFactorP.range[0],
    depositionOverride: INDOOR_MODEL_CONSTANTS.depositionRateKPerHour.range[1],
  });

  const cInHigh = computeIndoorConcentration({
    cOut: params.cOut,
    windowsOpen: params.windowsOpen,
    purifierOn: params.purifierOn,
    cadrM3h: params.cadrM3h,
    roomVolumeM3: params.roomVolumeM3,
    airExchangeOverride: params.windowsOpen
      ? INDOOR_MODEL_CONSTANTS.airExchangeOpenPerHour.range[1]
      : INDOOR_MODEL_CONSTANTS.airExchangeClosedPerHour.range[1],
    penetrationOverride: INDOOR_MODEL_CONSTANTS.penetrationFactorP.range[1],
    depositionOverride: INDOOR_MODEL_CONSTANTS.depositionRateKPerHour.range[0],
  });

  const maskRange = MASK_FACTORS[params.maskType].range;
  const low = Math.round(cInLow * maskRange[0] * params.ve * 0.85 * params.hours * 10) / 10;
  const high = Math.round(cInHigh * maskRange[1] * params.ve * 1.15 * params.hours * 10) / 10;

  return { low, high };
}

export function computeCigaretteEquivalent(meanPm25: number): number {
  return Math.round((meanPm25 / CIGARETTE_EQUIVALENT_DIVISOR.value) * 10) / 10;
}
