import type { AirSnapshot, Band, HourlyPoint, Outlook } from '../core/api/types';
import { computeAqiFromPm25 } from '../core/air/aqi';
import { buildOutlookFromSnapshot } from '../core/air/outlook';

export interface ScenarioSpec {
  id: Band;
  label: string;
  pm25Mean: number;
  pm10Ratio: number;
  no2Base: number;
  o3Base: number;
  coBase: number;
  windBase: number;
  blhBase: number;
  sourceHint: string;
}

export const DEMO_LOCATIONS = [
  { name: 'Pimpri-Chinchwad', lat: 18.63, lon: 73.8, h3Cell: '8760b528cffffff', society: 'Greenwood Residency' },
  { name: 'Pune · Shivajinagar', lat: 18.53, lon: 73.85, h3Cell: '8760b529affffff', society: 'Deccan Terrace Co-op' },
  { name: 'Delhi · Rohini', lat: 28.74, lon: 77.06, h3Cell: '873da1042ffffff', society: 'Sector 9 RWA' },
  { name: 'Mumbai · Bandra', lat: 19.06, lon: 72.83, h3Cell: '87608b691ffffff', society: 'Pali Hill Collective' },
];

export const SCENARIO_SPECS: Record<Band, ScenarioSpec> = {
  fresh: {
    id: 'fresh',
    label: 'Fresh',
    pm25Mean: 7,
    pm10Ratio: 2.1,
    no2Base: 14,
    o3Base: 32,
    coBase: 0.35,
    windBase: 14.5,
    blhBase: 920,
    sourceHint: 'Post-rain breeze keeps roadside particulates dispersed.',
  },
  fair: {
    id: 'fair',
    label: 'Fair',
    pm25Mean: 25,
    pm10Ratio: 1.9,
    no2Base: 28,
    o3Base: 41,
    coBase: 0.6,
    windBase: 9.2,
    blhBase: 640,
    sourceHint: 'Light morning traffic along arterial roads; afternoon wind clears buildup.',
  },
  hazy: {
    id: 'hazy',
    label: 'Hazy',
    pm25Mean: 60,
    pm10Ratio: 1.85,
    no2Base: 54,
    o3Base: 48,
    coBase: 1.15,
    windBase: 4.8,
    blhBase: 390,
    sourceHint: 'Cool morning inversion traps diesel exhaust and nearby construction dust.',
  },
  smog: {
    id: 'smog',
    label: 'Smog',
    pm25Mean: 150,
    pm10Ratio: 1.75,
    no2Base: 86,
    o3Base: 38,
    coBase: 2.1,
    windBase: 2.1,
    blhBase: 210,
    sourceHint: 'Shallow winter inversion holds traffic and evening smoke low.',
  },
  severe: {
    id: 'severe',
    label: 'Severe',
    pm25Mean: 250,
    pm10Ratio: 1.72,
    no2Base: 118,
    o3Base: 29,
    coBase: 3.4,
    windBase: 1.2,
    blhBase: 135,
    sourceHint: 'Stagnant cold-air dome with low dispersion; morning and late-night peaks high.',
  },
};

const DIURNAL_FACTORS = [
  1.12, 1.08, 1.05, 1.04, 1.08, 1.18,
  1.34, 1.46, 1.38, 1.16, 0.94, 0.78,
  0.66, 0.58, 0.54, 0.55, 0.62, 0.76,
  0.98, 1.18, 1.26, 1.22, 1.16, 1.13,
];

function getAfternoonBoost(hourIdx: number): number {
  if (hourIdx >= 12 && hourIdx <= 17) return 1.55;
  return hourIdx >= 6 && hourIdx <= 9 ? 0.65 : 1.0;
}

export function buildScenarioSnapshot(band: Band, cell = '8760b528cffffff', baseDate = new Date()): AirSnapshot {
  const spec = SCENARIO_SPECS[band];
  const hourly: HourlyPoint[] = [];

  const startOfDay = new Date(baseDate);
  startOfDay.setMinutes(0, 0, 0);
  startOfDay.setHours(0);

  for (let i = 0; i < 48; i++) {
    const hourIdx = i % 24;
    const dayDrift = i >= 24 ? 0.94 : 1.0;
    const factor = (DIURNAL_FACTORS[hourIdx] ?? 1.0) * dayDrift;
    const pm25 = Math.max(2, Math.round(spec.pm25Mean * factor * 10) / 10);
    const { usAqi } = computeAqiFromPm25(pm25);
    const pointDate = new Date(startOfDay.getTime() + i * 3600 * 1000);
    const afternoonBoost = getAfternoonBoost(hourIdx);

    hourly.push({
      t: pointDate.toISOString(),
      pm25,
      pm10: Math.round(pm25 * spec.pm10Ratio),
      no2: Math.round(spec.no2Base * (hourIdx >= 7 && hourIdx <= 10 ? 1.25 : 0.92)),
      o3: Math.round(spec.o3Base * (hourIdx >= 12 && hourIdx <= 16 ? 1.35 : 0.8)),
      co: Math.round(spec.coBase * factor * 100) / 100,
      usAqi,
      blh: Math.round(spec.blhBase * afternoonBoost),
      wind: Math.round(spec.windBase * afternoonBoost * 10) / 10,
    });
  }

  const nowHour = Math.min(23, Math.max(0, baseDate.getHours()));
  const baseHourPoint = hourly[nowHour] ?? hourly[0] ?? { t: new Date().toISOString(), pm25: spec.pm25Mean, pm10: 0, no2: 0, o3: 0, co: 0, usAqi: 0 };
  const current: HourlyPoint = {
    ...baseHourPoint,
    pm25: spec.pm25Mean,
    usAqi: computeAqiFromPm25(spec.pm25Mean).usAqi,
  };

  return {
    cell,
    fetchedAt: new Date().toISOString(),
    source: 'sample',
    providerLabel: `Demo scenario (${spec.label})`,
    current,
    hourly,
  };
}

export function buildDeterministicOutlook(snapshot: AirSnapshot): Outlook {
  const res = buildOutlookFromSnapshot(snapshot);
  if (res) return res;
  return {
    cell: snapshot.cell,
    generatedAt: snapshot.fetchedAt,
    worstWindow: { start: '07:00', end: '10:00', hour: 8, pm25: snapshot.current.pm25 },
    bestWindow: { start: '13:00', end: '16:00', hour: 14, pm25: snapshot.current.pm25 },
    inversionWindows: [],
    summary: '',
    cautions: [],
  };
}
