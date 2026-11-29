import type { AirSnapshot, GeoLocationResult, HourlyPoint } from '../api/types';
import { computeAqiFromPm25 } from './aqi';
import { coarsenCoordinates } from '../privacy/coarsen';

export interface AirProvider {
  readonly name: string;
  searchLocations(query: string, signal?: AbortSignal): Promise<GeoLocationResult[]>;
  fetchSnapshot(lat: number, lon: number, h3Cell: string, signal?: AbortSignal): Promise<AirSnapshot>;
}

interface OpenMeteoGeoResponse {
  results?: {
    name: string;
    country?: string;
    admin1?: string;
    latitude: number;
    longitude: number;
  }[];
}

interface OpenMeteoAirResponse {
  timezone?: string;
  current?: {
    time?: string;
    pm2_5?: number | null;
    pm10?: number | null;
    nitrogen_dioxide?: number | null;
    ozone?: number | null;
    carbon_monoxide?: number | null;
    us_aqi?: number | null;
  };
  hourly?: {
    time?: string[];
    pm2_5?: (number | null)[];
    pm10?: (number | null)[];
    nitrogen_dioxide?: (number | null)[];
    ozone?: (number | null)[];
    carbon_monoxide?: (number | null)[];
    us_aqi?: (number | null)[];
  };
}

interface OpenMeteoForecastResponse {
  hourly?: {
    time?: string[];
    wind_speed_10m?: (number | null)[];
    boundary_layer_height?: (number | null)[];
  };
}

function round1(n: number | null | undefined, fallback = 0): number {
  if (typeof n !== 'number' || Number.isNaN(n)) return fallback;
  return Math.round(n * 10) / 10;
}

export class DirectOpenMeteoProvider implements AirProvider {
  readonly name = 'Open-Meteo Air Quality & Forecast';

  async searchLocations(query: string, signal?: AbortSignal): Promise<GeoLocationResult[]> {
    const clean = query.trim();
    if (clean.length < 2) return [];

    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=6&language=en&format=json`;
    const res = await fetch(url, signal ? { signal } : undefined);
    if (!res.ok) {
      throw new Error(`Location lookup failed (${res.status})`);
    }
    const data = (await res.json()) as OpenMeteoGeoResponse;
    if (!data.results || data.results.length === 0) return [];

    const dedup = new Map<string, GeoLocationResult>();
    for (const item of data.results) {
      const coarse = coarsenCoordinates(item.latitude, item.longitude);
      if (!dedup.has(coarse.cell)) {
        const label = [item.name, item.admin1, item.country].filter(Boolean).slice(0, 2).join(' · ');
        dedup.set(coarse.cell, {
          name: label || item.name,
          ...(item.country !== undefined ? { country: item.country } : {}),
          ...(item.admin1 !== undefined ? { admin1: item.admin1 } : {}),
          lat: coarse.coarseLat,
          lon: coarse.coarseLon,
          h3Cell: coarse.cell,
        });
      }
    }
    return Array.from(dedup.values());
  }

  async fetchSnapshot(lat: number, lon: number, h3Cell: string, signal?: AbortSignal): Promise<AirSnapshot> {
    const coarse = coarsenCoordinates(lat, lon);
    const aqUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality` +
      `?latitude=${coarse.coarseLat}&longitude=${coarse.coarseLon}` +
      `&hourly=pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide,us_aqi` +
      `&current=pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide,us_aqi` +
      `&timezone=auto&forecast_days=2`;

    const metUrl =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${coarse.coarseLat}&longitude=${coarse.coarseLon}` +
      `&hourly=wind_speed_10m,boundary_layer_height` +
      `&timezone=auto&forecast_days=2`;

    const aqRes = await fetch(aqUrl, signal ? { signal } : undefined);
    if (!aqRes.ok) {
      throw new Error(`Open-Meteo Air Quality request failed (${aqRes.status})`);
    }
    const aqData = (await aqRes.json()) as OpenMeteoAirResponse;

    let metData: OpenMeteoForecastResponse | null = null;
    try {
      const metRes = await fetch(metUrl, signal ? { signal } : undefined);
      if (metRes.ok) {
        metData = (await metRes.json()) as OpenMeteoForecastResponse;
      }
    } catch {
      // Optional wind/BLH enrichment; do not fail air snapshot if weather forecast hiccups
    }

    const times = aqData.hourly?.time ?? [];
    if (times.length === 0) {
      throw new Error('Open-Meteo returned no hourly air quality readings');
    }

    const hourly: HourlyPoint[] = times.slice(0, 48).map((t, idx) => {
      const pm25 = Math.max(0, round1(aqData.hourly?.pm2_5?.[idx], 0));
      const pm10 = Math.max(0, round1(aqData.hourly?.pm10?.[idx], pm25));
      const no2 = Math.max(0, round1(aqData.hourly?.nitrogen_dioxide?.[idx], 0));
      const o3 = Math.max(0, round1(aqData.hourly?.ozone?.[idx], 0));
      // Open-Meteo CO is ug/m3; convert to mg/m3 cleanly
      const coRaw = aqData.hourly?.carbon_monoxide?.[idx];
      const co = typeof coRaw === 'number' ? Math.round((coRaw / 1000) * 100) / 100 : 0;
      const providerAqi = aqData.hourly?.us_aqi?.[idx];
      const usAqi =
        typeof providerAqi === 'number' && !Number.isNaN(providerAqi)
          ? Math.round(providerAqi)
          : computeAqiFromPm25(pm25).usAqi;

      const wind = metData?.hourly?.wind_speed_10m?.[idx];
      const blh = metData?.hourly?.boundary_layer_height?.[idx];

      return {
        t,
        pm25,
        pm10,
        no2,
        o3,
        co,
        usAqi,
        ...(typeof wind === 'number' ? { wind: round1(wind) } : {}),
        ...(typeof blh === 'number' ? { blh: Math.round(blh) } : {}),
      };
    });

    const firstHour = hourly[0];
    if (!firstHour) throw new Error('No hourly points after mapping');
    const curPm25 = round1(aqData.current?.pm2_5, firstHour.pm25);
    const curAqiRaw = aqData.current?.us_aqi;
    const curUsAqi =
      typeof curAqiRaw === 'number' && !Number.isNaN(curAqiRaw)
        ? Math.round(curAqiRaw)
        : computeAqiFromPm25(curPm25).usAqi;

    const nowHour = new Date().getHours();
    const matchedHourPoint = hourly[Math.min(nowHour, hourly.length - 1)] ?? firstHour;

    const current: HourlyPoint = {
      t: aqData.current?.time ?? matchedHourPoint.t,
      pm25: curPm25,
      pm10: round1(aqData.current?.pm10, matchedHourPoint.pm10),
      no2: round1(aqData.current?.nitrogen_dioxide, matchedHourPoint.no2),
      o3: round1(aqData.current?.ozone, matchedHourPoint.o3),
      co:
        typeof aqData.current?.carbon_monoxide === 'number'
          ? Math.round((aqData.current.carbon_monoxide / 1000) * 100) / 100
          : matchedHourPoint.co,
      usAqi: curUsAqi,
      ...(matchedHourPoint.wind !== undefined ? { wind: matchedHourPoint.wind } : {}),
      ...(matchedHourPoint.blh !== undefined ? { blh: matchedHourPoint.blh } : {}),
    };

    return {
      cell: h3Cell || coarse.cell,
      fetchedAt: new Date().toISOString(),
      source: 'live',
      providerLabel: 'Open-Meteo',
      ...(aqData.timezone !== undefined ? { timezone: aqData.timezone } : {}),
      current,
      hourly,
    };
  }
}

export class LiveApiAirProvider implements AirProvider {
  readonly name = 'BreathBank API + Open-Meteo Fallback';
  private baseUrl: string;
  private direct = new DirectOpenMeteoProvider();

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async searchLocations(query: string, signal?: AbortSignal): Promise<GeoLocationResult[]> {
    try {
      const res = await fetch(`${this.baseUrl}/geo/search?q=${encodeURIComponent(query)}`, signal ? { signal } : undefined);
      if (res.ok) {
        const list = (await res.json()) as GeoLocationResult[];
        if (Array.isArray(list) && list.length > 0) return list;
      }
    } catch {
      // fallback to Open-Meteo Geocoding
    }
    return this.direct.searchLocations(query, signal);
  }

  async fetchSnapshot(lat: number, lon: number, h3Cell: string, signal?: AbortSignal): Promise<AirSnapshot> {
    const coarse = coarsenCoordinates(lat, lon);
    try {
      const res = await fetch(
        `${this.baseUrl}/air?lat=${coarse.coarseLat}&lon=${coarse.coarseLon}`,
        signal ? { signal } : undefined
      );
      if (res.ok) {
        const snap = (await res.json()) as AirSnapshot;
        if (snap && snap.current && Array.isArray(snap.hourly) && snap.hourly.length > 0) {
          return {
            ...snap,
            source: 'live',
            providerLabel: 'Live API',
            fetchedAt: snap.fetchedAt || new Date().toISOString(),
          };
        }
      }
    } catch {
      // fall back seamlessly to DirectOpenMeteo
    }
    return this.direct.fetchSnapshot(coarse.coarseLat, coarse.coarseLon, h3Cell || coarse.cell, signal);
  }
}

export function getConfiguredApiBaseUrl(): string | null {
  const env = (import.meta as unknown as { env?: Record<string, string> }).env;
  const raw = env?.VITE_API_BASE_URL?.trim();
  return raw && raw.length > 0 ? raw.replace(/\/$/, '') : null;
}

export function createAirProvider(): AirProvider {
  const baseUrl = getConfiguredApiBaseUrl();
  if (baseUrl) {
    return new LiveApiAirProvider(baseUrl);
  }
  return new DirectOpenMeteoProvider();
}

export async function detectBrowserCoarseLocation(): Promise<GeoLocationResult> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Browser geolocation is unavailable in this environment');
  }

  const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 10000,
      maximumAge: 300000,
    });
  });

  const coarse = coarsenCoordinates(pos.coords.latitude, pos.coords.longitude);
  let name = `Area ${coarse.coarseLat.toFixed(2)}, ${coarse.coarseLon.toFixed(2)}`;

  // Try reverse geocoding neighborhood label using OpenStreetMap Nominatim zoom=12 (city/suburb only)
  try {
    const revRes = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coarse.coarseLat}&lon=${coarse.coarseLon}&zoom=12`,
      { headers: { Accept: 'application/json' } }
    );
    if (revRes.ok) {
      const rev = (await revRes.json()) as {
        name?: string;
        address?: { suburb?: string; city_district?: string; city?: string; town?: string; state?: string };
      };
      const addr = rev.address;
      const parts = [
        addr?.suburb || addr?.city_district || rev.name,
        addr?.city || addr?.town || addr?.state,
      ].filter(Boolean);
      if (parts.length > 0) {
        name = Array.from(new Set(parts)).join(' · ');
      }
    }
  } catch {
    // Keep clean coarse coordinate label
  }

  return {
    name,
    lat: coarse.coarseLat,
    lon: coarse.coarseLon,
    h3Cell: coarse.cell,
  };
}

export function formatSnapshotAge(fetchedAt: string | null | undefined, now = new Date()): string {
  if (!fetchedAt) return 'Not fetched yet';
  const ts = new Date(fetchedAt).getTime();
  if (Number.isNaN(ts)) return 'Unknown fetch time';
  const diffMin = Math.max(0, Math.floor((now.getTime() - ts) / 60000));
  if (diffMin < 1) return 'Updated just now';
  if (diffMin === 1) return 'Updated 1 min ago';
  if (diffMin < 60) return `Updated ${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr === 1) return 'Updated 1 hr ago';
  if (diffHr < 24) return `Updated ${diffHr} hr ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `Updated ${diffDays}d ago`;
}
