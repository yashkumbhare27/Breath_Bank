import type { Band } from '../core/api/types';

export type ThemeTone = 'cool' | 'warm' | 'severe';
export type ThemeMode = 'day' | 'night';
export type ThemeId = 'cool-day' | 'cool-night' | 'warm-day' | 'warm-night' | 'severe';

export interface ThemeTokens {
  id: ThemeId;
  label: string;
  tone: ThemeTone;
  mode: ThemeMode;
  isDark: boolean;
  bgFrom: string;
  bgTo: string;
  surface: string;
  receipt: string;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
  saved: string;
  over: string;
  border: string;
  glass: string;
}

export const THEME_TOKENS: Record<ThemeId, ThemeTokens> = {
  'cool-day': {
    id: 'cool-day',
    label: 'Morning Mist',
    tone: 'cool',
    mode: 'day',
    isDark: false,
    bgFrom: '#F4F7F5',
    bgTo: '#E9F0EC',
    surface: '#FFFFFF',
    receipt: '#F4F7F5',
    ink: '#0F241C',
    muted: '#445E54',
    accent: '#14532D',
    accentInk: '#FFFFFF',
    saved: '#047857',
    over: '#B91C1C',
    border: 'rgba(15, 36, 28, 0.12)',
    glass: 'rgba(255, 255, 255, 0.94)',
  },
  'cool-night': {
    id: 'cool-night',
    label: 'Pine Night',
    tone: 'cool',
    mode: 'night',
    isDark: true,
    bgFrom: '#091310',
    bgTo: '#0F1F1A',
    surface: '#101E19',
    receipt: '#162721',
    ink: '#ECFDF5',
    muted: '#94B8A8',
    accent: '#34D399',
    accentInk: '#052E16',
    saved: '#4ADE80',
    over: '#F87171',
    border: 'rgba(236, 253, 245, 0.13)',
    glass: 'rgba(16, 30, 25, 0.94)',
  },
  'warm-day': {
    id: 'warm-day',
    label: 'Sage Meadow',
    tone: 'warm',
    mode: 'day',
    isDark: false,
    bgFrom: '#F3F6F3',
    bgTo: '#E6ECE7',
    surface: '#FFFFFF',
    receipt: '#F3F6F3',
    ink: '#11221C',
    muted: '#455A52',
    accent: '#0F766E',
    accentInk: '#FFFFFF',
    saved: '#15803D',
    over: '#B91C1C',
    border: 'rgba(17, 34, 28, 0.12)',
    glass: 'rgba(255, 255, 255, 0.94)',
  },
  'warm-night': {
    id: 'warm-night',
    label: 'Cedar Dusk',
    tone: 'warm',
    mode: 'night',
    isDark: true,
    bgFrom: '#0B1413',
    bgTo: '#111E1C',
    surface: '#121E1D',
    receipt: '#182725',
    ink: '#F0FDF9',
    muted: '#99BDB7',
    accent: '#2DD4BF',
    accentInk: '#042F2E',
    saved: '#4ADE80',
    over: '#F87171',
    border: 'rgba(240, 253, 249, 0.13)',
    glass: 'rgba(18, 30, 29, 0.94)',
  },
  severe: {
    id: 'severe',
    label: 'Canopy Alert',
    tone: 'severe',
    mode: 'night',
    isDark: true,
    bgFrom: '#110C0D',
    bgTo: '#1C1214',
    surface: '#191113',
    receipt: '#221618',
    ink: '#FEF2F2',
    muted: '#D6B4B4',
    accent: '#F87171',
    accentInk: '#110C0D',
    saved: '#34D399',
    over: '#FCA5A5',
    border: 'rgba(254, 242, 242, 0.14)',
    glass: 'rgba(25, 17, 19, 0.94)',
  },
};

function resolveEffectiveTone(
  toneLock: 'auto' | ThemeTone,
  band: Band,
  usAqi: number
): ThemeTone {
  if (toneLock !== 'auto') return toneLock;
  if (usAqi > 300 || band === 'severe') return 'severe';
  return usAqi <= 100 ? 'cool' : 'warm';
}

function resolveEffectiveMode(
  modeLock: 'auto' | ThemeMode,
  darkModeOverride: boolean | null,
  systemPrefersDark?: boolean
): ThemeMode {
  if (darkModeOverride !== null) return darkModeOverride ? 'night' : 'day';
  if (modeLock !== 'auto') return modeLock;
  return systemPrefersDark ? 'night' : 'day';
}

export function resolveThemeId(opts: {
  band: Band;
  usAqi: number;
  toneLock: 'auto' | ThemeTone;
  modeLock: 'auto' | ThemeMode;
  darkModeOverride: boolean | null;
  systemPrefersDark?: boolean;
}): ThemeId {
  const effectiveTone = resolveEffectiveTone(opts.toneLock, opts.band, opts.usAqi);

  if (effectiveTone === 'severe' && opts.modeLock !== 'day' && opts.darkModeOverride !== false) {
    return 'severe';
  }

  const effectiveMode = resolveEffectiveMode(opts.modeLock, opts.darkModeOverride, opts.systemPrefersDark);

  if (effectiveTone === 'severe') {
    return effectiveMode === 'night' ? 'severe' : 'warm-day';
  }
  if (effectiveTone === 'cool') {
    return effectiveMode === 'night' ? 'cool-night' : 'cool-day';
  }
  return effectiveMode === 'night' ? 'warm-night' : 'warm-day';
}

function getHighContrastPalette(isDark: boolean) {
  return isDark
    ? {
        surface: '#000000',
        receipt: '#0A0A0A',
        ink: '#FFFFFF',
        muted: '#E5E7EB',
        bgFrom: '#000000',
        bgTo: '#0A0A0A',
      }
    : {
        surface: '#FFFFFF',
        receipt: '#FFFFFF',
        ink: '#000000',
        muted: '#111827',
        bgFrom: '#FFFFFF',
        bgTo: '#F3F4F6',
      };
}

export function applyThemeToDocument(
  theme: ThemeTokens,
  opts: { highContrast: boolean; textSizePx: number; reducedMotion: boolean; pm25: number }
) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const palette = opts.highContrast ? getHighContrastPalette(theme.isDark) : theme;

  root.style.setProperty('--bb-bg-from', palette.bgFrom);
  root.style.setProperty('--bb-bg-to', palette.bgTo);
  root.style.setProperty('--bb-surface', palette.surface);
  root.style.setProperty('--bb-receipt', palette.receipt);
  root.style.setProperty('--bb-ink', palette.ink);
  root.style.setProperty('--bb-muted', palette.muted);
  root.style.setProperty('--bb-accent', theme.accent);
  root.style.setProperty('--bb-accent-ink', theme.accentInk);
  root.style.setProperty('--bb-saved', theme.saved);
  root.style.setProperty('--bb-over', theme.over);
  root.style.setProperty('--bb-border', opts.highContrast ? palette.ink : theme.border);
  root.style.setProperty('--bb-glass', opts.highContrast ? palette.surface : theme.glass);
  root.style.setProperty('--bb-text-size', `${Math.min(22, Math.max(16, opts.textSizePx))}px`);

  const weight = opts.pm25 > 200 ? 800 : 700;
  root.style.setProperty('--bb-display-weight', String(weight));

  root.classList.toggle('dark', theme.isDark);
  root.classList.toggle('high-contrast', opts.highContrast);
  root.classList.toggle('reduced-motion', opts.reducedMotion);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', palette.bgFrom);
}
