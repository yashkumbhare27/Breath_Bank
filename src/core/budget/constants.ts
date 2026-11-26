import type { AgeGroup, CommuteMode, HealthCondition, MaskType } from '../api/types';

/**
 * BreathBank Physical & Planning Constants
 * Every number displayed in the app traces back to these constants.
 * Unconfirmed starting defaults carry TODO-source notes and feed uncertainty intervals.
 */

export const C_GUIDELINE_UG_M3 = {
  value: 15,
  unit: 'ug/m3',
  source: 'WHO 2021 Global Air Quality Guidelines (24-hour PM2.5 guideline)',
} as const;

export const V_DAY_M3: Record<AgeGroup, { value: number; source: string }> = {
  child_0_5: { value: 6, source: 'TODO-source: EPA Exposure Factors Handbook starting default (0-5y)' },
  child_6_12: { value: 9, source: 'TODO-source: EPA Exposure Factors Handbook starting default (6-12y)' },
  teen: { value: 12, source: 'TODO-source: EPA Exposure Factors Handbook starting default (teen)' },
  adult: { value: 13, source: 'TODO-source: EPA Exposure Factors Handbook starting default (adult)' },
  senior: { value: 11, source: 'TODO-source: EPA Exposure Factors Handbook starting default (65+)' },
};

export const S_PERSON_MULTIPLIERS: {
  conditions: Record<HealthCondition, number>;
  ageEdgeMultiplier: number;
  floor: number;
  source: string;
} = {
  conditions: {
    asthma: 0.7,
    copd: 0.6,
    heart: 0.7,
    pregnancy: 0.85,
    allergy: 0.9,
  },
  ageEdgeMultiplier: 0.85,
  floor: 0.4,
  source: 'BreathBank non-clinical planning factor (not a medical threshold)',
};

export const VENTILATION_RATE_M3_H = {
  adult: {
    rest: 0.5,
    light: 1.0,
    brisk: 1.8,
    intense: 3.0,
  },
  child_0_5: {
    rest: 0.25,
    light: 0.45,
    brisk: 0.8,
    intense: 1.1,
  },
  source: 'TODO-source: Starting minute-ventilation defaults mapped to m3/h',
} as const;

export const INDOOR_MODEL_CONSTANTS = {
  airExchangeClosedPerHour: {
    value: 0.5,
    range: [0.35, 0.7] as const,
    source: 'TODO-source: Typical urban apartment closed-window infiltration ACH',
  },
  airExchangeOpenPerHour: {
    value: 3.0,
    range: [2.2, 4.0] as const,
    source: 'TODO-source: Natural cross-ventilation open-window ACH',
  },
  penetrationFactorP: {
    value: 0.8,
    range: [0.68, 0.92] as const,
    source: 'TODO-source: PM2.5 envelope penetration factor P',
  },
  depositionRateKPerHour: {
    value: 0.2,
    range: [0.15, 0.3] as const,
    source: 'TODO-source: Indoor PM2.5 surface deposition rate k',
  },
} as const;

export const MASK_FACTORS: Record<MaskType, { value: number; range: [number, number]; note: string }> = {
  none: { value: 1.0, range: [1.0, 1.0], note: 'Unfiltered ambient concentration' },
  surgical: { value: 0.7, range: [0.55, 0.85], note: 'High perimeter leakage uncertainty' },
  n95: { value: 0.2, range: [0.12, 0.38], note: 'Assumes proper nose-bridge seal; fit uncertainty shown' },
};

export const IN_VEHICLE_FACTORS: Record<CommuteMode, { factor: number; source: string }> = {
  car: { factor: 0.5, source: 'TODO-source: Cabin AC recirculation filter factor' },
  bus: { factor: 1.1, source: 'TODO-source: Open-door urban bus corridor factor' },
  metro: { factor: 0.6, source: 'TODO-source: Filtered metro carriage factor' },
  two_wheeler: { factor: 1.0, source: 'Ambient traffic corridor exposure' },
  walk: { factor: 1.0, source: 'Ambient roadside exposure' },
  cycle: { factor: 1.0, source: 'Ambient exposure (higher ventilation rate VE applied)' },
};

export const EMISSIONS_KG_CO2E_PER_PKM: Record<CommuteMode, { value: number; source: string }> = {
  car: { value: 0.17, source: 'TODO-source: Petrol passenger car starting default' },
  two_wheeler: { value: 0.05, source: 'TODO-source: Two-wheeler starting default' },
  bus: { value: 0.09, source: 'TODO-source: Urban diesel/CNG bus per passenger-km' },
  metro: { value: 0.03, source: 'TODO-source: Electric metro rail per passenger-km' },
  cycle: { value: 0, source: 'Zero tailpipe emissions' },
  walk: { value: 0, source: 'Zero tailpipe emissions' },
};

export const CIGARETTE_EQUIVALENT_DIVISOR = {
  value: 22,
  source: 'Berkeley Earth rule-of-thumb (~22 ug/m3 24h PM2.5 ~ 1 cigarette estimate)',
} as const;
