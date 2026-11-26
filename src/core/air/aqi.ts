import type { Band } from '../api/types';

export interface EpaBreakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
  band: Band;
  subLabel: string;
}

/**
 * US EPA 2024 Revised PM2.5 24-hour Breakpoints (Section 7.1)
 */
export const US_EPA_PM25_BREAKPOINTS: EpaBreakpoint[] = [
  { cLow: 0.0, cHigh: 9.0, iLow: 0, iHigh: 50, band: 'fresh', subLabel: 'Fresh (0–50)' },
  { cLow: 9.1, cHigh: 35.4, iLow: 51, iHigh: 100, band: 'fair', subLabel: 'Fair (51–100)' },
  { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150, band: 'hazy', subLabel: 'Hazy · Sensitive (101–150)' },
  { cLow: 55.5, cHigh: 125.4, iLow: 151, iHigh: 200, band: 'hazy', subLabel: 'Hazy · Unhealthy (151–200)' },
  { cLow: 125.5, cHigh: 225.4, iLow: 201, iHigh: 300, band: 'smog', subLabel: 'Smog (201–300)' },
  { cLow: 225.5, cHigh: 500.4, iLow: 301, iHigh: 500, band: 'severe', subLabel: 'Severe (301–500)' },
];

export interface AqiResult {
  usAqi: number;
  band: Band;
  subLabel: string;
  standard: 'US EPA PM2.5 (2024)';
}

export function computeAqiFromPm25(pm25Raw: number, providerAqi?: number): AqiResult {
  const pm25 = Math.max(0, Math.round(pm25Raw * 10) / 10);

  if (typeof providerAqi === 'number' && Number.isFinite(providerAqi) && providerAqi >= 0) {
    const band = bandFromAqi(providerAqi);
    return {
      usAqi: Math.round(providerAqi),
      band,
      subLabel: subLabelFromAqi(providerAqi),
      standard: 'US EPA PM2.5 (2024)',
    };
  }

  for (const bp of US_EPA_PM25_BREAKPOINTS) {
    if (pm25 >= bp.cLow && pm25 <= bp.cHigh) {
      const aqi = Math.round(((bp.iHigh - bp.iLow) / (bp.cHigh - bp.cLow)) * (pm25 - bp.cLow) + bp.iLow);
      return {
        usAqi: aqi,
        band: bp.band,
        subLabel: bp.subLabel,
        standard: 'US EPA PM2.5 (2024)',
      };
    }
  }

  // Above 500.4 ug/m3
  const capped = Math.min(500, Math.round(301 + ((pm25 - 225.5) / (500.4 - 225.5)) * 199));
  return {
    usAqi: Math.max(301, capped),
    band: 'severe',
    subLabel: 'Severe (301–500)',
    standard: 'US EPA PM2.5 (2024)',
  };
}

export function bandFromAqi(aqi: number): Band {
  if (aqi <= 50) return 'fresh';
  if (aqi <= 100) return 'fair';
  if (aqi <= 200) return 'hazy';
  if (aqi <= 300) return 'smog';
  return 'severe';
}

export function subLabelFromAqi(aqi: number): string {
  if (aqi <= 50) return 'Fresh (0–50)';
  if (aqi <= 100) return 'Fair (51–100)';
  if (aqi <= 150) return 'Hazy · Sensitive (101–150)';
  if (aqi <= 200) return 'Hazy · Unhealthy (151–200)';
  if (aqi <= 300) return 'Smog (201–300)';
  return 'Severe (301–500)';
}
