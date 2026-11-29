import { describe, expect, it } from 'vitest';
import { computeAqiFromPm25 } from './air/aqi';
import {
  computeAllowance,
  computeDayExposure,
  computeIndoorConcentration,
  computeUncertaintyRange,
} from './impact/models';
import { computeMemberTodaySummary, DEFAULT_PLAN_BLOCKS } from './budget/ledgerMath';
import { rankRecommendationsForMember } from './reco/catalog';
import { coarsenCoordinates } from './privacy/coarsen';
import { allowListPayload, detectForbiddenFields } from './privacy/redact';
import { detectSevereSymptoms, verifyReplyNumbers } from './ai/guardrails';
import type { AirSnapshot, HouseholdProfile, MemberProfile } from './api/types';

function getSyntheticFactor(h: number, peakHour: number, bestHour: number): number {
  if (h === peakHour) return 1.5;
  if (h === bestHour) return 0.55;
  return h < 6 || h > 20 ? 1.15 : 0.9;
}

function makeSyntheticSnapshot(pm25Base: number, peakHour = 8, bestHour = 14): AirSnapshot {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  const hourly = Array.from({ length: 48 }, (_, i) => {
    const h = i % 24;
    const t = new Date(day.getTime() + i * 3600_000).toISOString();
    const factor = getSyntheticFactor(h, peakHour, bestHour);
    const pm25 = Math.round(pm25Base * factor * 10) / 10;
    return {
      t,
      pm25,
      pm10: Math.round(pm25 * 1.45),
      no2: 26,
      o3: 32,
      co: 0.6,
      usAqi: computeAqiFromPm25(pm25).usAqi,
      wind: h === bestHour ? 4.2 : 1.4,
      blh: h === bestHour ? 1150 : 280,
    };
  });

  const aqi = computeAqiFromPm25(pm25Base);
  return {
    fetchedAt: new Date().toISOString(),
    source: 'live',
    providerLabel: 'Open-Meteo Live',
    cell: '8760b528cffffff',
    current: {
      t: new Date().toISOString(),
      pm25: pm25Base,
      pm10: Math.round(pm25Base * 1.45),
      no2: 26,
      o3: 32,
      co: 0.6,
      usAqi: aqi.usAqi,
      wind: 2.0,
      blh: 420,
    },
    hourly,
  };
}

const TEST_CHILD: MemberProfile = {
  id: 'm-child',
  name: 'Child Member',
  ageYears: 3,
  ageGroup: 'child_0_5',
  roleLabel: 'Child · 3y',
  conditions: ['asthma'],
  commuteMode: 'walk',
  commuteKm: 1,
  commuteStartHour: 8,
  outdoorHabits: ['school_run'],
  windowHabitHours: [7, 8],
  avatarEmoji: '🧒',
};

const TEST_ADULT: MemberProfile = {
  id: 'm-adult',
  name: 'Adult Member',
  ageYears: 34,
  ageGroup: 'adult',
  roleLabel: 'Adult · Runner',
  conditions: [],
  commuteMode: 'car',
  commuteKm: 12,
  commuteStartHour: 8,
  outdoorHabits: ['exercise'],
  windowHabitHours: [7, 8],
  avatarEmoji: '🧑',
};

const TEST_HOUSEHOLD: HouseholdProfile = {
  id: 'hh-test',
  neighborhood: 'Riverview District',
  coarseLat: 18.63,
  coarseLon: 73.8,
  h3Cell: '8760b528cffffff',
  homeType: 'apartment',
  roomVolumeM3: 48,
  cookingFuel: 'lpg',
  purifierStatus: 'have_one',
  purifierCadrM3h: 240,
  societyName: 'Riverview Co-op',
  members: [TEST_CHILD, TEST_ADULT],
};

describe('BreathBank core domain engine', () => {
  it('maps PM2.5 concentrations to exact EPA AQI bands', () => {
    expect(computeAqiFromPm25(7).band).toBe('fresh');
    expect(computeAqiFromPm25(25).band).toBe('fair');
    expect(computeAqiFromPm25(60).band).toBe('hazy');
    expect(computeAqiFromPm25(150).band).toBe('smog');
    expect(computeAqiFromPm25(250).band).toBe('severe');
  });

  it('scales daily clean-air allowance cleanly when age or condition changes', () => {
    const childAllowance = computeAllowance(TEST_CHILD);
    // 15 * 6 * (0.7 * 0.85 = 0.6) = 54 ug
    expect(childAllowance.allowanceUg).toBeCloseTo(54, 0);

    const noConditionChild = computeAllowance({ ...TEST_CHILD, conditions: [] });
    expect(noConditionChild.allowanceUg).toBeGreaterThan(childAllowance.allowanceUg);

    const adultAllowance = computeAllowance(TEST_ADULT);
    // 15 * 13 * 1.0 = 195 ug
    expect(adultAllowance.allowanceUg).toBe(195);
  });

  it('lowers steady-state indoor PM2.5 when purifier CADR is active and windows closed', () => {
    const openNoFilter = computeIndoorConcentration({
      cOut: 150,
      windowsOpen: true,
      purifierOn: false,
      cadrM3h: 0,
      roomVolumeM3: 48,
    });
    const closedWithPurifier = computeIndoorConcentration({
      cOut: 150,
      windowsOpen: false,
      purifierOn: true,
      cadrM3h: 240,
      roomVolumeM3: 48,
    });
    expect(closedWithPurifier).toBeLessThan(openNoFilter * 0.25);
  });

  it('computes uncertainty intervals with low < high', () => {
    const range = computeUncertaintyRange({
      cOut: 120,
      ve: 1.0,
      hours: 4,
      windowsOpen: false,
      purifierOn: true,
      cadrM3h: 200,
      roomVolumeM3: 45,
      maskType: 'n95',
    });
    expect(range.low).toBeGreaterThan(0);
    expect(range.high).toBeGreaterThan(range.low);
  });

  it('changes daily dose, recommendations, and ring used-so-far with location air data and clock time', () => {
    const smogSnap = makeSyntheticSnapshot(150, 8, 15);
    const freshSnap = makeSyntheticSnapshot(8, 8, 15);

    const noPurifierHouse: HouseholdProfile = {
      ...TEST_HOUSEHOLD,
      id: 'hh-alt',
      purifierStatus: 'none',
      cookingFuel: 'biomass',
    };
    const childRank = rankRecommendationsForMember(TEST_CHILD, TEST_HOUSEHOLD, smogSnap).map((r) => r.spec.id);
    const adultRank = rankRecommendationsForMember(TEST_ADULT, noPurifierHouse, smogSnap).map((r) => r.spec.id);
    expect(childRank).not.toEqual(adultRank);
    expect(childRank).toContain('R07');
    expect(adultRank).toContain('R08');
    expect(adultRank).toContain('R11');

    const morningClock = new Date();
    morningClock.setHours(9, 0, 0, 0);
    const eveningClock = new Date();
    eveningClock.setHours(20, 0, 0, 0);

    const morningSummary = computeMemberTodaySummary({
      member: TEST_ADULT,
      household: TEST_HOUSEHOLD,
      snapshot: smogSnap,
      storedEntries: [],
      blocks: DEFAULT_PLAN_BLOCKS,
      purifierOn: true,
      maskType: 'none',
      workFromHome: false,
      nowDate: morningClock,
    });
    const eveningSummary = computeMemberTodaySummary({
      member: TEST_ADULT,
      household: TEST_HOUSEHOLD,
      snapshot: smogSnap,
      storedEntries: [],
      blocks: DEFAULT_PLAN_BLOCKS,
      purifierOn: true,
      maskType: 'none',
      workFromHome: false,
      nowDate: eveningClock,
    });
    expect(eveningSummary.usedSoFarUg).toBeGreaterThan(morningSummary.usedSoFarUg);

    const freshExposure = computeDayExposure({
      member: TEST_ADULT,
      household: TEST_HOUSEHOLD,
      snapshot: freshSnap,
      blocks: DEFAULT_PLAN_BLOCKS,
      purifierOn: true,
      maskType: 'none',
      workFromHome: false,
      nowDate: eveningClock,
    });
    const smogExposure = computeDayExposure({
      member: TEST_ADULT,
      household: TEST_HOUSEHOLD,
      snapshot: smogSnap,
      blocks: DEFAULT_PLAN_BLOCKS,
      purifierOn: true,
      maskType: 'none',
      workFromHome: false,
      nowDate: eveningClock,
    });
    expect(smogExposure.totalDoseUg).toBeGreaterThan(freshExposure.totalDoseUg * 5);
  });

  it('coarsens coordinates to 2 decimals and valid H3 cell', () => {
    const res = coarsenCoordinates(18.629812, 73.799709);
    expect(res.coarseLat).toBeCloseTo(18.63, 2);
    expect(res.coarseLon).toBeCloseTo(73.8, 2);
    expect(res.cell).toMatch(/^[0-9a-f]{15}$/);
  });

  it('blocks outbound payloads containing profile fields or image data', () => {
    const leaks = detectForbiddenFields({ cell: '8760b528cffffff', profile: { name: 'Tester' } });
    expect(leaks.length).toBeGreaterThan(0);

    const safe = allowListPayload(
      { cell: '8760b528cffffff', savedUg: 42, name: 'Tester', photo: 'data:image/png;base64,abc' },
      ['cell', 'savedUg']
    );
    expect(safe).toEqual({ cell: '8760b528cffffff', savedUg: 42 });
  });

  it('validates post-check number guard and severe symptom emergency detection', () => {
    const ok = verifyReplyNumbers('Your allowance is 54 ug and PM2.5 is 150 ug/m3.', [54, 150]);
    expect(ok.safe).toBe(true);

    const bad = verifyReplyNumbers('Take 987 mg medicine right now.', [54, 150]);
    expect(bad.safe).toBe(false);
    expect(bad.unverifiedNumbers).toContain(987);

    expect(detectSevereSymptoms('Senior member is having chest pain and wheezing')).toBe(true);
    expect(detectSevereSymptoms('Can my child play outside at 5 pm?')).toBe(false);
  });
});
