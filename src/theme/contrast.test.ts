import { describe, expect, it } from 'vitest';
import { THEME_TOKENS, type ThemeId } from './tokens';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('WCAG AA contrast across all 5 BreathBank themes', () => {
  const themeIds = Object.keys(THEME_TOKENS) as ThemeId[];

  for (const id of themeIds) {
    const t = THEME_TOKENS[id];

    it(`${id} (${t.label}) meets 4.5:1 for all text & semantic pairs`, () => {
      expect(contrastRatio(t.ink, t.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.ink, t.receipt)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.ink, t.bgFrom)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.ink, t.bgTo)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.muted, t.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.muted, t.receipt)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.muted, t.bgFrom)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.accentInk, t.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.accent, t.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.saved, t.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.saved, t.receipt)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.over, t.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.over, t.receipt)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
