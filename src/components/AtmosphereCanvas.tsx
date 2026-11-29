import React from 'react';
import { useAppStore } from '../store/useAppStore';
import { THEME_TOKENS, resolveThemeId } from '../theme/tokens';

export const AtmosphereCanvas: React.FC = () => {
  const scenario = useAppStore((s) => s.scenario);
  const snapshot = useAppStore((s) => s.snapshot);
  const settings = useAppStore((s) => s.settings);

  const systemPrefersDark =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;

  const themeId = resolveThemeId({
    band: scenario,
    usAqi: snapshot?.current.usAqi ?? 35,
    toneLock: settings.toneLock,
    modeLock: settings.modeLock,
    darkModeOverride: settings.darkModeOverride,
    systemPrefersDark,
  });
  const theme = THEME_TOKENS[themeId];

  const highContrastBg = theme.isDark ? '#000000' : '#FFFFFF';
  const backgroundColor = settings.highContrast ? highContrastBg : theme.bgFrom;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none transition-colors duration-200"
      style={{ backgroundColor }}
    />
  );
};
