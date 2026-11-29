import type { AirSnapshot, HouseholdProfile, MemberProfile, StampCategory } from '../api/types';
import { computeAqiFromPm25 } from '../air/aqi';
import { buildOutlookFromSnapshot } from '../air/outlook';
import { computeCommuteEmissionsKg, computeIndoorConcentration, getVentilationRate } from '../impact/models';

export interface RecommendationSpec {
  id: string;
  pillar: 'Routine' | 'Indoor' | 'Switch' | 'Community';
  stamp: StampCategory;
  title: (snapshot: AirSnapshot) => string;
  effort: 'low' | 'medium' | 'high';
  costNote: string;
  mainDriver: string;
  appliesWhen: (member: MemberProfile, household: HouseholdProfile, aqi: number) => boolean;
  estimateSavingUg: (member: MemberProfile, household: HouseholdProfile, snapshot: AirSnapshot) => number;
  estimateEmissionsKg: (member: MemberProfile) => number;
  caution?: (member: MemberProfile) => string | undefined;
  plainWhy: (member: MemberProfile, snapshot: AirSnapshot) => string;
}

const EFFORT_WEIGHT: Record<'low' | 'medium' | 'high', number> = {
  low: 1,
  medium: 1.6,
  high: 2.5,
};

function getPeakAndClean(snapshot: AirSnapshot) {
  const outlook = buildOutlookFromSnapshot(snapshot);
  const peakPm = outlook?.worstWindow.pm25 ?? snapshot.current.pm25;
  const cleanPm = outlook?.bestWindow.pm25 ?? snapshot.current.pm25;
  const bestLabel = outlook ? `${outlook.bestWindow.start}–${outlook.bestWindow.end}` : 'cleanest daytime hour';
  const worstLabel = outlook ? `${outlook.worstWindow.start}–${outlook.worstWindow.end}` : 'peak haze hour';
  return { peakPm, cleanPm, bestLabel, worstLabel };
}

export const RECOMMENDATION_CATALOG: RecommendationSpec[] = [
  {
    id: 'R01',
    pillar: 'Routine',
    stamp: 'ROUTINE',
    title: (snap) => {
      const { bestLabel } = getPeakAndClean(snap);
      return `Shift outdoor play or exercise into cleanest window (${bestLabel})`;
    },
    effort: 'low',
    costNote: 'Free',
    mainDriver: 'Timing',
    appliesWhen: (m, _h, aqi) =>
      aqi > 35 &&
      (m.outdoorHabits.includes('exercise') || m.outdoorHabits.includes('school_run') || m.ageYears < 10),
    estimateSavingUg: (m, _h, snap) => {
      const { peakPm, cleanPm } = getPeakAndClean(snap);
      const diff = Math.max(2, peakPm - cleanPm);
      const ve = getVentilationRate(m, 'brisk');
      return Math.round(diff * ve * 1.2 * 10) / 10;
    },
    estimateEmissionsKg: () => 0,
    caution: (m) =>
      m.conditions.includes('asthma')
        ? 'Keep rescue inhaler handy even during cleaner forecast windows.'
        : undefined,
    plainWhy: (m, snap) => {
      const { peakPm, cleanPm, bestLabel, worstLabel } = getPeakAndClean(snap);
      return `Moving outdoor activity from ${worstLabel} (${peakPm} ug/m3) to ${bestLabel} (${cleanPm} ug/m3) lowers inhaled PM2.5 for ${m.name}.`;
    },
  },
  {
    id: 'R02',
    pillar: 'Routine',
    stamp: 'ROUTINE',
    title: (snap) => {
      const { worstLabel } = getPeakAndClean(snap);
      return `Adjust commute or school trip outside peak haze (${worstLabel})`;
    },
    effort: 'low',
    costNote: 'Free',
    mainDriver: 'Timing',
    appliesWhen: (m, _h, aqi) => aqi > 50 && (m.outdoorHabits.includes('school_run') || m.commuteKm > 0),
    estimateSavingUg: (m, _h, snap) => {
      const { peakPm, cleanPm } = getPeakAndClean(snap);
      const diff = Math.max(2, (peakPm - cleanPm) * 0.55);
      const ve = getVentilationRate(m, 'light');
      return Math.round(diff * ve * 1.0 * 10) / 10;
    },
    estimateEmissionsKg: () => 0,
    plainWhy: (_m, snap) => {
      const { peakPm, cleanPm, bestLabel, worstLabel } = getPeakAndClean(snap);
      return `Shifting travel away from ${worstLabel} (${peakPm} ug/m3) closer to ${bestLabel} (${cleanPm} ug/m3) avoids trapped exhaust concentrations.`;
    },
  },
  {
    id: 'R03',
    pillar: 'Routine',
    stamp: 'ROUTINE',
    title: () => 'Take a lower-traffic side street away from diesel corridors',
    effort: 'low',
    costNote: 'Free',
    mainDriver: 'Place',
    appliesWhen: (m, _h, aqi) =>
      aqi > 40 && (m.commuteMode === 'walk' || m.commuteMode === 'cycle' || m.outdoorHabits.includes('errands')),
    estimateSavingUg: (m, _h, snap) => {
      const ve = getVentilationRate(m, 'brisk');
      return Math.round(Math.max(1.5, snap.current.pm25 * 0.22 * ve * 0.8) * 10) / 10;
    },
    estimateEmissionsKg: () => 0,
    plainWhy: () =>
      'Stepping one parallel block off heavy arterial roads lowers near-tailpipe PM2.5 and NO2 exposure by roughly 20%.',
  },
  {
    id: 'R04',
    pillar: 'Routine',
    stamp: 'ROUTINE',
    title: () => 'Run kitchen exhaust hood and cross-draft away from living rooms',
    effort: 'low',
    costNote: 'Free',
    mainDriver: 'Indoor sources',
    appliesWhen: (_m, h) => h.cookingFuel !== 'induction',
    estimateSavingUg: (m, h, snap) => {
      const ve = getVentilationRate(m, 'light');
      const sourcePeak = h.cookingFuel === 'biomass' ? 65 : 28;
      return Math.round(Math.max(3, (sourcePeak + snap.current.pm25 * 0.2) * 0.45 * ve) * 10) / 10;
    },
    estimateEmissionsKg: () => 0.12,
    plainWhy: (_m, snap) =>
      `Combustion cooking adds indoor particulates above ambient (${snap.current.pm25} ug/m3); mechanical exhaust vents smoke directly outside.`,
  },
  {
    id: 'R05',
    pillar: 'Indoor',
    stamp: 'INDOOR',
    title: (snap) => {
      const { bestLabel } = getPeakAndClean(snap);
      return `Seal windows during haze; open for cross-ventilation at ${bestLabel}`;
    },
    effort: 'low',
    costNote: 'Free',
    mainDriver: 'Air exchange',
    appliesWhen: (_m, _h, aqi) => aqi > 50,
    estimateSavingUg: (m, h, snap) => {
      const { peakPm } = getPeakAndClean(snap);
      const openDose = computeIndoorConcentration({
        cOut: peakPm,
        windowsOpen: true,
        purifierOn: h.purifierStatus === 'have_one',
        cadrM3h: h.purifierCadrM3h,
        roomVolumeM3: h.roomVolumeM3,
      });
      const closedDose = computeIndoorConcentration({
        cOut: peakPm,
        windowsOpen: false,
        purifierOn: h.purifierStatus === 'have_one',
        cadrM3h: h.purifierCadrM3h,
        roomVolumeM3: h.roomVolumeM3,
      });
      const ve = getVentilationRate(m, 'light');
      return Math.max(2, Math.round((openDose - closedDose) * ve * 3 * 10) / 10);
    },
    estimateEmissionsKg: () => 0,
    plainWhy: (_m, snap) => {
      const { bestLabel, peakPm } = getPeakAndClean(snap);
      return `Closing windows while outdoor PM2.5 hits ${peakPm} ug/m3 drops air exchange from 3.0 to 0.5/h, then flushing fresh air during ${bestLabel}.`;
    },
  },
  {
    id: 'R06',
    pillar: 'Indoor',
    stamp: 'INDOOR',
    title: () => 'Run HEPA purifier continuously in the shared main room',
    effort: 'low',
    costNote: 'Low power (~35W)',
    mainDriver: 'CADR over volume',
    appliesWhen: (_m, h, aqi) => h.purifierStatus === 'have_one' && aqi > 35,
    estimateSavingUg: (m, h, snap) => {
      const offC = computeIndoorConcentration({
        cOut: snap.current.pm25,
        windowsOpen: false,
        purifierOn: false,
        cadrM3h: 0,
        roomVolumeM3: h.roomVolumeM3,
      });
      const onC = computeIndoorConcentration({
        cOut: snap.current.pm25,
        windowsOpen: false,
        purifierOn: true,
        cadrM3h: h.purifierCadrM3h,
        roomVolumeM3: h.roomVolumeM3,
      });
      const ve = getVentilationRate(m, 'rest');
      return Math.max(2, Math.round((offC - onC) * ve * 8 * 10) / 10);
    },
    estimateEmissionsKg: () => 0,
    plainWhy: (_m, snap) =>
      `Active HEPA filtration at current ambient ${snap.current.pm25} ug/m3 steadily lowers indoor PM2.5 across sleeping and indoor hours.`,
  },
  {
    id: 'R07',
    pillar: 'Indoor',
    stamp: 'INDOOR',
    title: () => 'Designate one sealed Clean Room for sensitive household members',
    effort: 'medium',
    costNote: 'Uses existing fan or purifier',
    mainDriver: 'Indoor concentration',
    appliesWhen: (m, _h, aqi) => aqi > 75 && (m.conditions.length > 0 || m.ageYears < 6 || m.ageYears > 65),
    estimateSavingUg: (m, h, snap) => {
      const offC = computeIndoorConcentration({
        cOut: snap.current.pm25,
        windowsOpen: true,
        purifierOn: false,
        cadrM3h: 0,
        roomVolumeM3: h.roomVolumeM3,
      });
      const sealedC = computeIndoorConcentration({
        cOut: snap.current.pm25,
        windowsOpen: false,
        purifierOn: h.purifierStatus === 'have_one',
        cadrM3h: h.purifierCadrM3h,
        roomVolumeM3: Math.max(20, Math.round(h.roomVolumeM3 * 0.6)),
      });
      const ve = getVentilationRate(m, 'rest');
      return Math.max(3, Math.round((offC - sealedC) * ve * 6 * 10) / 10);
    },
    estimateEmissionsKg: () => 0,
    plainWhy: (m) =>
      `Concentrating filtration inside a smaller closed bedroom doubles effective CADR/Volume for ${m.name}.`,
  },
  {
    id: 'R08',
    pillar: 'Indoor',
    stamp: 'INDOOR',
    title: () => 'Assemble a box-fan + MERV-13 filter cube (~180 m3/h CADR)',
    effort: 'medium',
    costNote: 'Filter + fan hardware',
    mainDriver: 'CADR over volume',
    appliesWhen: (_m, h, aqi) => h.purifierStatus !== 'have_one' && aqi > 100,
    estimateSavingUg: (m, h, snap) => {
      const offC = computeIndoorConcentration({
        cOut: snap.current.pm25,
        windowsOpen: false,
        purifierOn: false,
        cadrM3h: 0,
        roomVolumeM3: h.roomVolumeM3,
      });
      const diyC = computeIndoorConcentration({
        cOut: snap.current.pm25,
        windowsOpen: false,
        purifierOn: true,
        cadrM3h: 180,
        roomVolumeM3: h.roomVolumeM3,
      });
      const ve = getVentilationRate(m, 'rest');
      return Math.max(4, Math.round((offC - diyC) * ve * 6 * 10) / 10);
    },
    estimateEmissionsKg: () => 0,
    plainWhy: () =>
      'A sealed MERV-13 filter on a standard box fan delivers entry-grade HEPA particulate cleaning when outdoor AQI exceeds 100.',
  },
  {
    id: 'R09',
    pillar: 'Indoor',
    stamp: 'EMERGENCY',
    title: () => 'Seal balcony door gaps and place a damp towel along thresholds',
    effort: 'low',
    costNote: 'Free',
    mainDriver: 'Air exchange',
    appliesWhen: (_m, _h, aqi) => aqi > 180,
    estimateSavingUg: (m, _h, snap) => {
      const ve = getVentilationRate(m, 'rest');
      return Math.max(4, Math.round(snap.current.pm25 * 0.14 * ve * 8 * 10) / 10);
    },
    estimateEmissionsKg: () => 0,
    plainWhy: () =>
      'Reducing gap leakage prevents high outdoor haze from overwhelming indoor filtration during severe episodes.',
  },
  {
    id: 'R10',
    pillar: 'Indoor',
    stamp: 'INDOOR',
    title: () => 'Wet-mop floors instead of dry sweeping; pause incense or candles',
    effort: 'low',
    costNote: 'Free',
    mainDriver: 'Indoor resuspension',
    appliesWhen: (_m, _h, aqi) => aqi > 40,
    estimateSavingUg: (m, _h, snap) => {
      const ve = getVentilationRate(m, 'light');
      const resuspensionUgM3 = Math.max(8, Math.round(snap.current.pm25 * 0.25));
      return Math.round(resuspensionUgM3 * ve * 1.2 * 10) / 10;
    },
    estimateEmissionsKg: () => 0.05,
    plainWhy: () =>
      'Dry sweeping resuspends settled particulates into breathing height; wet mopping captures dust without airborne spikes.',
  },
  {
    id: 'R11',
    pillar: 'Switch',
    stamp: 'SWITCH',
    title: () => 'Take transit or metro instead of driving solo today',
    effort: 'medium',
    costNote: 'Transit fare',
    mainDriver: 'Exposure & emissions',
    appliesWhen: (m) => m.commuteKm > 0 && (m.commuteMode === 'car' || m.commuteMode === 'two_wheeler'),
    estimateSavingUg: (m, _h, snap) => {
      const ve = getVentilationRate(m, 'rest');
      return Math.round(Math.max(1.5, snap.current.pm25 * 0.25 * ve * 1.0) * 10) / 10;
    },
    estimateEmissionsKg: (m) =>
      Math.max(
        0.1,
        Math.round(
          (computeCommuteEmissionsKg(m.commuteMode, m.commuteKm * 2) -
            computeCommuteEmissionsKg('metro', m.commuteKm * 2)) *
            100
        ) / 100
      ),
    plainWhy: (m) =>
      `Swapping a ${m.commuteKm * 2} km round-trip from ${m.commuteMode.replace('_', ' ')} to metro reduces vehicle tailpipe emissions immediately.`,
  },
  {
    id: 'R12',
    pillar: 'Switch',
    stamp: 'SWITCH',
    title: () => 'Work from home or carpool during elevated haze',
    effort: 'medium',
    costNote: 'Free',
    mainDriver: 'Commute avoidance',
    appliesWhen: (m, _h, aqi) =>
      m.commuteKm > 0 &&
      (m.commuteMode === 'car' || m.commuteMode === 'two_wheeler' || m.commuteMode === 'bus') &&
      aqi > 100,
    estimateSavingUg: (m, _h, snap) => {
      const ve = getVentilationRate(m, 'light');
      return Math.round(Math.max(3, snap.current.pm25 * 0.45 * ve * 1.2) * 10) / 10;
    },
    estimateEmissionsKg: (m) => computeCommuteEmissionsKg(m.commuteMode, m.commuteKm * 2),
    plainWhy: (m) =>
      `Avoiding the ${m.commuteKm * 2} km round-trip prevents ${computeCommuteEmissionsKg(m.commuteMode, m.commuteKm * 2)} kg CO2e and keeps breathing indoors.`,
  },
  {
    id: 'R13',
    pillar: 'Switch',
    stamp: 'SWITCH',
    title: () => 'Use electric kettle or induction burner for tea and boiling',
    effort: 'medium',
    costNote: 'Electric appliance',
    mainDriver: 'Zero indoor combustion',
    appliesWhen: (_m, h) => h.cookingFuel === 'lpg' || h.cookingFuel === 'biomass',
    estimateSavingUg: (m, h) => {
      const burnerPm = h.cookingFuel === 'biomass' ? 35 : 14;
      return Math.round(burnerPm * getVentilationRate(m, 'light') * 0.8 * 10) / 10;
    },
    estimateEmissionsKg: () => 0.25,
    plainWhy: () => 'Electric heating eliminates kitchen NO2 and combustion particulates completely.',
  },
  {
    id: 'R14',
    pillar: 'Community',
    stamp: 'COMMUNITY',
    title: () => 'Skip waste or leaf burning and log local smoke plumes in Vault',
    effort: 'low',
    costNote: 'Free',
    mainDriver: 'Neighborhood smoke',
    appliesWhen: (_m, _h, aqi) => aqi > 100,
    estimateSavingUg: (_m, _h, snap) => Math.max(2, Math.round(snap.current.pm25 * 0.1 * 10) / 10),
    estimateEmissionsKg: () => 0.4,
    plainWhy: () => 'Open burning creates concentrated local PM2.5 plumes across nearby homes.',
  },
  {
    id: 'R15',
    pillar: 'Community',
    stamp: 'COMMUNITY',
    title: () => 'Engine off at red signals (>15s) and school pick-up gates',
    effort: 'low',
    costNote: 'Saves fuel',
    mainDriver: 'Tailpipe idling',
    appliesWhen: (m, _h, aqi) =>
      aqi > 50 && (m.commuteMode === 'car' || m.commuteMode === 'two_wheeler' || m.outdoorHabits.includes('school_run')),
    estimateSavingUg: (_m, _h, snap) => Math.max(1.5, Math.round(snap.current.pm25 * 0.08 * 10) / 10),
    estimateEmissionsKg: () => 0.18,
    plainWhy: () => 'Turning off engines while parked avoids concentrated tailpipe exhaust at children’s breathing height.',
  },
  {
    id: 'R16',
    pillar: 'Indoor',
    stamp: 'INDOOR',
    title: () => 'Houseplants (note: negligible real-room PM2.5 removal)',
    effort: 'low',
    costNote: 'Decor only',
    mainDriver: 'Negligible',
    appliesWhen: () => false,
    estimateSavingUg: () => 0.2,
    estimateEmissionsKg: () => 0,
    plainWhy: () => 'Real-room studies show houseplants remove negligible PM2.5 compared to HEPA or MERV-13 filters.',
  },
];

export interface RankedRecommendation {
  spec: RecommendationSpec;
  title: string;
  savedUg: number;
  emissionsKg: number;
  score: number;
  caution?: string;
  plainWhy: string;
}

export function rankRecommendationsForMember(
  member: MemberProfile,
  household: HouseholdProfile,
  snapshot: AirSnapshot | null
): RankedRecommendation[] {
  if (!snapshot) return [];
  const { usAqi } = computeAqiFromPm25(snapshot.current.pm25);

  return RECOMMENDATION_CATALOG.filter((r) => r.appliesWhen(member, household, usAqi))
    .map((spec) => {
      const savedUg = spec.estimateSavingUg(member, household, snapshot);
      const emissionsKg = spec.estimateEmissionsKg(member);
      const score = savedUg / EFFORT_WEIGHT[spec.effort];
      const caution = spec.caution?.(member);
      return {
        spec,
        title: spec.title(snapshot),
        savedUg,
        emissionsKg,
        score,
        ...(caution !== undefined ? { caution } : {}),
        plainWhy: spec.plainWhy(member, snapshot),
      };
    })
    .sort((a, b) => b.score - a.score);
}
