export type EarthProviderKind = '3d' | 'satellite' | 'static';

export interface HexCellData {
  cell: string;
  pm25: number;
  swarmCategory?: 'haze' | 'burning' | 'dust' | 'vehicle';
  reports?: number;
}

export interface EarthProvider {
  kind: EarthProviderKind;
  label: string;
  flyTo(lat: number, lon: number, zoom?: number): void;
  setLayerOpacity(opacity: number): void;
  setHexCells(cells: HexCellData[]): void;
  setRoute(points: [number, number][]): void;
  setTime(hourOffset: number): void;
  destroy(): void;
}

export function probeWebGL2(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

function resolve3DProvider(hasKey: boolean, hasWebGL2: boolean): { kind: EarthProviderKind; fallbackBanner?: string } {
  if (hasKey && hasWebGL2) return { kind: '3d' };
  if (hasKey) {
    return { kind: 'satellite', fallbackBanner: 'WebGL2 unavailable — switched to Satellite fallback.' };
  }
  return {
    kind: 'static',
    fallbackBanner: '3D Tiles key not configured — showing interactive static H3 hex grid.',
  };
}

export function selectEarthProviderKind(opts: {
  preferred: 'auto' | EarthProviderKind;
  offline: boolean;
  strictPrivacy: boolean;
}): { kind: EarthProviderKind; fallbackBanner?: string } {
  if (opts.strictPrivacy) {
    return {
      kind: 'static',
      fallbackBanner: 'Strict privacy mode active — local offline H3 hex grid shown (no map tiles sent to Google).',
    };
  }
  if (opts.offline) {
    return { kind: 'static', fallbackBanner: 'Offline — switched to cached static H3 hex grid.' };
  }
  if (opts.preferred === 'static') return { kind: 'static' };

  const mapsKey = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_GOOGLE_MAPS_API_KEY;
  const hasKey = Boolean(mapsKey && mapsKey.trim().length > 5);
  const hasWebGL2 = probeWebGL2();

  if (opts.preferred === '3d') return resolve3DProvider(hasKey, hasWebGL2);
  if (opts.preferred === 'satellite') {
    return hasKey
      ? { kind: 'satellite' }
      : { kind: 'static', fallbackBanner: 'Satellite map key not configured — showing interactive static H3 hex grid.' };
  }

  // auto ladder: 3D -> Satellite -> Static
  if (hasKey && hasWebGL2) return { kind: '3d' };
  if (hasKey) return { kind: 'satellite', fallbackBanner: 'WebGL2 unavailable — using Satellite fallback.' };
  return { kind: 'static', fallbackBanner: 'Local H3 hex grid active (zero external tile requests).' };
}
