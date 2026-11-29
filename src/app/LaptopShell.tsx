import React from 'react';
import {
  LayoutGrid,
  FileSpreadsheet,
  CalendarClock,
  Globe2,
  SlidersHorizontal,
  MapPin,
  Moon,
  Sun,
  Eye,
  ShieldCheck,
  ShieldAlert,
  WifiOff,
  Camera,
  Mail,
  MessageSquare,
  RefreshCw,
  FlaskConical,
} from 'lucide-react';
import { useAppStore, type ActiveTab } from '../store/useAppStore';
import { TRANSLATIONS } from '../i18n/translations';
import { THEME_TOKENS, resolveThemeId } from '../theme/tokens';
import { computeAqiFromPm25 } from '../core/air/aqi';
import { formatSnapshotAge } from '../core/air/provider';
import { computeAllowance } from '../core/impact/models';

interface LaptopShellProps {
  children: React.ReactNode;
}

function getPrivacyLabel(settings: { earthViewEnabled: boolean; cloudAiConsent: boolean; offlineSimulated: boolean }, copy: { privacyReduced: string; privacyCloud: string; privacyOnDevice: string }): string {
  if (settings.earthViewEnabled) return copy.privacyReduced;
  return settings.cloudAiConsent && !settings.offlineSimulated ? copy.privacyCloud : copy.privacyOnDevice;
}

export const LaptopShell: React.FC<LaptopShellProps> = ({ children }) => {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const demoMode = useAppStore((s) => s.demoMode);
  const exitDemoMode = useAppStore((s) => s.exitDemoMode);
  const household = useAppStore((s) => s.household);
  const selectedMemberId = useAppStore((s) => s.selectedMemberId);
  const setSelectedMemberId = useAppStore((s) => s.setSelectedMemberId);
  const snapshot = useAppStore((s) => s.snapshot);
  const airStatus = useAppStore((s) => s.airStatus);
  const fetchLiveAir = useAppStore((s) => s.fetchLiveAir);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setDemoDrawerOpen = useAppStore((s) => s.setDemoDrawerOpen);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);
  const setTellerOpen = useAppStore((s) => s.setTellerOpen);
  const setPrivacyReceiptOpen = useAppStore((s) => s.setPrivacyReceiptOpen);
  const setLensOpen = useAppStore((s) => s.setLensOpen);
  const setOutboxOpen = useAppStore((s) => s.setOutboxOpen);
  const outboxDrafts = useAppStore((s) => s.outboxDrafts);

  const copy = TRANSLATIONS[settings.language];
  const isOffline =
    settings.offlineSimulated || (typeof navigator !== 'undefined' && navigator.onLine === false);
  const aqi = snapshot ? computeAqiFromPm25(snapshot.current.pm25) : null;
  const displayUsAqi = snapshot ? snapshot.current.usAqi || aqi!.usAqi : 30;
  const displayBand = aqi?.band ?? 'fair';

  const systemPrefersDark =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const activeThemeId = resolveThemeId({
    band: displayBand,
    usAqi: displayUsAqi,
    toneLock: settings.toneLock,
    modeLock: settings.modeLock,
    darkModeOverride: settings.darkModeOverride,
    systemPrefersDark,
  });
  const isDarkNow = THEME_TOKENS[activeThemeId].isDark;

  const navItems: { id: ActiveTab; label: string; Icon: React.FC<{ className?: string }> }[] = [
    { id: 'today', label: copy.navToday, Icon: LayoutGrid },
    { id: 'ledger', label: copy.navLedger, Icon: FileSpreadsheet },
    { id: 'plan', label: copy.navPlan, Icon: CalendarClock },
    { id: 'vault', label: copy.navVault, Icon: Globe2 },
    { id: 'you', label: copy.navYou, Icon: SlidersHorizontal },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? copy.navToday;

  const privacyLabel = getPrivacyLabel(settings, copy);

  const members = household?.members ?? [];

  return (
    <div className="min-h-dvh w-full flex">
      <a
        href="#main-content"
        className="sr-only-focusable fixed top-3 left-3 z-50 px-3 py-2 rounded-md text-xs font-bold bg-[var(--bb-accent)] text-[var(--bb-accent-ink)]"
      >
        Skip to main content
      </a>

      {/* Left Architectural Navigation Rail */}
      <aside
        aria-label="Workspace sidebar"
        className="w-64 shrink-0 border-r border-[var(--bb-border)] bg-[var(--bb-surface)] flex flex-col justify-between sticky top-0 h-dvh"
      >
        <div className="flex flex-col min-h-0 overflow-y-auto scroll-area">
          {/* Brand Header */}
          <div className="h-16 px-6 flex items-center justify-between border-b border-[var(--bb-border)] shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('today')}
              className="font-display text-lg font-extrabold tracking-tight text-[var(--bb-ink)] whitespace-nowrap text-left focus-visible:outline-none"
            >
              BreathBank
            </button>
          </div>

          {/* Primary Vertical Navigation */}
          <nav aria-label="Primary navigation" className="px-3 py-5 space-y-1">
            {navItems.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm transition-colors whitespace-nowrap ${
                    active
                      ? 'font-semibold text-[var(--bb-ink)] bg-[var(--bb-receipt)]'
                      : 'font-medium text-[var(--bb-muted)] hover:text-[var(--bb-ink)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--bb-accent)]' : 'text-[var(--bb-muted)]'}`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Household Roster Switcher */}
          <div className="px-4 pt-4 pb-3 border-t border-[var(--bb-border)]">
            <div className="px-2 pb-2 flex items-center justify-between">
              <p className="text-xs font-medium text-[var(--bb-muted)]">Household members</p>
              <button
                type="button"
                onClick={() => setActiveTab('you')}
                className="text-[11px] font-medium text-[var(--bb-accent)] hover:underline underline-offset-4"
              >
                Manage
              </button>
            </div>
            {members.length === 0 ? (
              <div className="px-2 py-2 space-y-2">
                <p className="text-xs text-[var(--bb-muted)]">No members added yet.</p>
                <button
                  type="button"
                  onClick={() => setOnboardingOpen(true)}
                  className="w-full min-h-[34px] px-2.5 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-semibold text-[var(--bb-ink)]"
                >
                  Start setup
                </button>
              </div>
            ) : (
              <div role="tablist" aria-label="Household members" className="space-y-1">
                {members.map((m) => {
                  const active = m.id === selectedMemberId;
                  const allowUg = computeAllowance(m).allowanceUg;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedMemberId(m.id)}
                      className={`w-full min-h-[40px] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors ${
                        active
                          ? 'font-semibold text-[var(--bb-ink)] bg-[var(--bb-receipt)] border border-[var(--bb-border)]'
                          : 'text-[var(--bb-muted)] hover:text-[var(--bb-ink)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] border border-transparent'
                      }`}
                    >
                      <span className="truncate text-left">
                        {m.name} <span className="opacity-70 font-normal">· {m.roleLabel}</span>
                      </span>
                      <span className="font-mono-num text-[11px] shrink-0 text-[var(--bb-accent)] font-semibold">
                        {allowUg}ug
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Tools */}
          <div className="px-4 pt-3 pb-4 border-t border-[var(--bb-border)] space-y-1">
            <p className="px-2 pb-1 text-xs font-medium text-[var(--bb-muted)]">Tools</p>
            <button
              type="button"
              onClick={() => setLensOpen(true)}
              className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2.5 text-xs font-medium text-[var(--bb-muted)] hover:text-[var(--bb-ink)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
            >
              <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Home & Sky Lens</span>
            </button>
            <button
              type="button"
              onClick={() => setOutboxOpen(true)}
              className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium text-[var(--bb-muted)] hover:text-[var(--bb-ink)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
            >
              <span className="inline-flex items-center gap-2.5">
                <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Outbox Letters</span>
              </span>
              <span className="font-mono-num text-[11px]">{outboxDrafts.length}</span>
            </button>
          </div>
        </div>

        {/* Bottom Privacy Audit Trigger */}
        <div className="p-4 border-t border-[var(--bb-border)] shrink-0">
          <button
            type="button"
            onClick={() => setPrivacyReceiptOpen(true)}
            className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] flex items-center gap-2 text-xs font-medium text-[var(--bb-ink)] hover:opacity-90 transition-opacity"
          >
            {settings.earthViewEnabled ? (
              <ShieldAlert className="w-4 h-4 text-[var(--bb-over)] shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[var(--bb-saved)] shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{privacyLabel}</span>
          </button>
        </div>
      </aside>

      {/* Main Laptop Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Persistent Demo Mode Banner (only shown when Demo Mode is explicitly enabled) */}
        {demoMode && (
          <div
            role="status"
            className="px-8 py-2 bg-[var(--bb-accent)] text-[var(--bb-accent-ink)] text-xs font-medium flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-2">
              <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                <strong>Demo data</strong> — sample household and simulated scenarios are isolated from your personal data.
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setDemoDrawerOpen(true)}
                className="underline underline-offset-2 font-semibold"
              >
                Scenario controls
              </button>
              <button
                type="button"
                onClick={() => void exitDemoMode(true)}
                className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 font-semibold"
              >
                Exit demo and start fresh
              </button>
            </div>
          </div>
        )}

        {/* Clean 3-Zone Workspace Header */}
        <header className="sticky top-0 z-30 h-16 border-b border-[var(--bb-border)] bg-[var(--bb-surface)] px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 text-sm min-w-0">
            <span className="font-display font-semibold text-[var(--bb-ink)] whitespace-nowrap">
              {activeNavLabel}
            </span>
            <span className="text-[var(--bb-muted)]" aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => (demoMode ? setDemoDrawerOpen(true) : setOnboardingOpen(true))}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--bb-muted)] hover:text-[var(--bb-ink)] whitespace-nowrap min-h-[36px] min-w-0"
            >
              <MapPin className="w-3.5 h-3.5 text-[var(--bb-accent)] shrink-0" aria-hidden="true" />
              <span className="truncate">{household?.neighborhood ?? 'Set neighborhood'}</span>
              {snapshot && aqi && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-[var(--bb-ink)]">
                    US AQI {displayUsAqi} ({aqi.subLabel})
                  </span>
                </>
              )}
            </button>

            {snapshot && !demoMode && (
              <span className="text-[11px] font-mono-num text-[var(--bb-muted)] whitespace-nowrap hidden xl:inline-flex items-center gap-1.5">
                <span>
                  {formatSnapshotAge(snapshot.fetchedAt)} · {snapshot.providerLabel ?? 'Live'}
                </span>
                <button
                  type="button"
                  onClick={() => void fetchLiveAir(true)}
                  disabled={airStatus === 'loading'}
                  aria-label="Refresh live air data"
                  className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <RefreshCw className={`w-3 h-3 ${airStatus === 'loading' ? 'animate-spin' : ''}`} />
                </button>
              </span>
            )}

            {isOffline && (
              <span role="status" className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--bb-saved)] whitespace-nowrap">
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{snapshot ? `Offline · ${formatSnapshotAge(snapshot.fetchedAt)}` : copy.offlineBanner}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => updateSettings({ darkModeOverride: !isDarkNow })}
              aria-pressed={isDarkNow}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--bb-border)] text-xs font-medium text-[var(--bb-ink)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {isDarkNow ? <Sun className="w-3.5 h-3.5" aria-hidden="true" /> : <Moon className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{isDarkNow ? 'Light' : 'Dark'}</span>
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ highContrast: !settings.highContrast })}
              aria-pressed={settings.highContrast}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--bb-border)] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              style={{
                backgroundColor: settings.highContrast ? 'var(--bb-accent)' : 'transparent',
                color: settings.highContrast ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
              }}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>High Contrast</span>
            </button>

            <button
              type="button"
              onClick={() => setTellerOpen(true)}
              className="min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{copy.askTeller}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Content Viewport */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-[1160px] mx-auto px-8 py-7 focus:outline-none"
        >
          {children}
        </main>
      </div>
    </div>
  );
};
