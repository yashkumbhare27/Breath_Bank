import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Moon, Sun, Eye, WifiOff, RotateCcw, Users, LogOut } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { Band } from '../core/api/types';
import type { ScenarioSpec } from '../demo/scenarios';

export const DemoDrawer: React.FC = () => {
  const open = useAppStore((s) => s.demoDrawerOpen);
  const setOpen = useAppStore((s) => s.setDemoDrawerOpen);
  const scenario = useAppStore((s) => s.scenario);
  const setScenario = useAppStore((s) => s.setScenario);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const household = useAppStore((s) => s.household);
  const toggleDemoHouseholdPreset = useAppStore((s) => s.toggleDemoHouseholdPreset);
  const exitDemoMode = useAppStore((s) => s.exitDemoMode);
  const enterDemoMode = useAppStore((s) => s.enterDemoMode);

  const [specs, setSpecs] = useState<Record<Band, ScenarioSpec> | null>(null);

  useEffect(() => {
    if (!open) return;
    import('../demo/scenarios').then((m) => setSpecs(m.SCENARIO_SPECS));
  }, [open]);

  const scenarios: Band[] = ['fresh', 'fair', 'hazy', 'smog', 'severe'];

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/45"
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-drawer-title"
        >
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="panel-surface w-full max-w-lg max-h-[84vh] rounded-xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--bb-border)] flex items-center justify-between">
              <h2 id="demo-drawer-title" className="font-display text-base font-bold text-[var(--bb-ink)]">
                Demo Scenario & Display Controls
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close controls modal"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto scroll-area p-6 space-y-5">
              {specs && (
                <div>
                  <h3 className="text-xs font-semibold text-[var(--bb-muted)] mb-2">
                    Demo AQI Scenario Switcher
                  </h3>
                  <div className="grid grid-cols-5 gap-2">
                    {scenarios.map((b) => {
                      const active = scenario === b;
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => void setScenario(b)}
                          className="min-h-[48px] px-2 py-2 rounded-lg text-xs font-semibold border border-[var(--bb-border)] flex flex-col items-center justify-center"
                          style={{
                            backgroundColor: active ? 'var(--bb-accent)' : 'var(--bb-receipt)',
                            color: active ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                          }}
                        >
                          <span>{specs[b].label}</span>
                          <span className="font-mono-num text-[11px] opacity-80">
                            {specs[b].pm25Mean}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      darkModeOverride: settings.darkModeOverride === true ? false : true,
                    })
                  }
                  className="min-h-[42px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-semibold flex items-center justify-center gap-2 text-[var(--bb-ink)]"
                >
                  {settings.darkModeOverride ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  <span>{settings.darkModeOverride ? 'Light Mode' : 'Dark Mode'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => updateSettings({ highContrast: !settings.highContrast })}
                  aria-pressed={settings.highContrast}
                  className="min-h-[42px] px-3 rounded-lg border border-[var(--bb-border)] text-xs font-semibold flex items-center justify-center gap-2"
                  style={{
                    backgroundColor: settings.highContrast ? 'var(--bb-accent)' : 'var(--bb-receipt)',
                    color: settings.highContrast ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                  }}
                >
                  <Eye className="w-4 h-4" />
                  <span>High Contrast</span>
                </button>
              </div>

              <div className="space-y-2 pt-3 border-t border-[var(--bb-border)]">
                <button
                  type="button"
                  onClick={() => void toggleDemoHouseholdPreset()}
                  className="w-full min-h-[42px] px-3.5 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-semibold flex items-center justify-between text-[var(--bb-ink)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Users className="w-4 h-4 text-[var(--bb-accent)]" />
                    <span>Switch Demo Household Preset</span>
                  </span>
                  <span className="font-mono-num text-[var(--bb-muted)]">{household?.neighborhood ?? '—'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => updateSettings({ offlineSimulated: !settings.offlineSimulated })}
                  aria-pressed={settings.offlineSimulated}
                  className="w-full min-h-[42px] px-3.5 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-semibold flex items-center justify-between text-[var(--bb-ink)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <WifiOff className="w-4 h-4 text-[var(--bb-over)]" />
                    <span>Offline Simulator</span>
                  </span>
                  <span className="font-mono-num">{settings.offlineSimulated ? 'OFFLINE' : 'ONLINE'}</span>
                </button>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      await exitDemoMode(true);
                    }}
                    className="min-h-[42px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-surface)] text-xs font-semibold flex items-center justify-center gap-1.5 text-[var(--bb-ink)]"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Exit Demo</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await enterDemoMode();
                    }}
                    className="min-h-[42px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-surface)] text-xs font-semibold flex items-center justify-center gap-1.5 text-[var(--bb-over)]"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Reset Demo DB</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
