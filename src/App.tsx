import React, { Suspense, useEffect, lazy, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useAppStore } from './store/useAppStore';
import { THEME_TOKENS, applyThemeToDocument, resolveThemeId } from './theme/tokens';
import { computeAqiFromPm25 } from './core/air/aqi';
import { buildOutlookFromSnapshot } from './core/air/outlook';
import { formatLocalDateKey } from './core/budget/ledgerMath';
import { AtmosphereCanvas } from './components/AtmosphereCanvas';
import { LaptopShell } from './app/LaptopShell';
import { WhySheet } from './components/WhySheet';
import { TellerSheet } from './components/TellerOrb';
import { PrivacyReceiptSheet } from './components/PrivacyChip';
import { DemoDrawer } from './components/DemoDrawer';
import { TodayScreen } from './screens/TodayScreen';
import { LedgerScreen } from './screens/LedgerScreen';
import { PlanScreen } from './screens/PlanScreen';
import { VaultScreen } from './screens/VaultScreen';
import { YouScreen } from './screens/YouScreen';
import { OutboxScreen } from './screens/OutboxScreen';
import { EmergencyScreen } from './screens/EmergencyScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';

const LensScreen = lazy(() => import('./screens/LensScreen').then((m) => ({ default: m.LensScreen })));

function sendReminderNotification(tag: string, title: string, body: string, dayKey: string, lastNotifiedRef: React.MutableRefObject<string>) {
  const unique = `${dayKey}-${tag}`;
  if (lastNotifiedRef.current === unique) return;
  lastNotifiedRef.current = unique;
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.ready
      .then((reg) => reg.showNotification(title, { body, tag }))
      .catch(() => new Notification(title, { body, tag }));
  } else {
    new Notification(title, { body, tag });
  }
}

function renderActiveScreen(showEmergencyTakeover: boolean, activeTab: string) {
  if (showEmergencyTakeover) return <EmergencyScreen />;
  switch (activeTab) {
    case 'today':
      return <TodayScreen />;
    case 'ledger':
      return <LedgerScreen />;
    case 'plan':
      return <PlanScreen />;
    case 'vault':
      return <VaultScreen />;
    default:
      return <YouScreen />;
  }
}

export default function App() {
  const hydrate = useAppStore((s) => s.hydrate);
  const fetchLiveAir = useAppStore((s) => s.fetchLiveAir);
  const tickClock = useAppStore((s) => s.tickClock);
  const activeTab = useAppStore((s) => s.activeTab);
  const demoMode = useAppStore((s) => s.demoMode);
  const household = useAppStore((s) => s.household);
  const snapshot = useAppStore((s) => s.snapshot);
  const settings = useAppStore((s) => s.settings);
  const whyPayload = useAppStore((s) => s.whyPayload);
  const setWhyPayload = useAppStore((s) => s.setWhyPayload);
  const emergencyDismissedForBand = useAppStore((s) => s.emergencyDismissedForBand);
  const lastNotifiedRef = useRef<string>('');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // 15-minute live air refresh + focus refresh + 1-minute clock tick for real-time dose & rollover
  useEffect(() => {
    const airTimer = window.setInterval(() => {
      void fetchLiveAir(true);
    }, 15 * 60 * 1000);

    const clockTimer = window.setInterval(() => {
      tickClock();
    }, 60 * 1000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        tickClock();
        void fetchLiveAir(false);
      }
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      window.clearInterval(airTimer);
      window.clearInterval(clockTimer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [fetchLiveAir, tickClock]);

  // Local clean/worst window notification reminders when opted in
  useEffect(() => {
    if (!settings.remindersEnabled || !snapshot || !household) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

    const outlook = buildOutlookFromSnapshot(snapshot);
    if (!outlook) return;
    const now = new Date();
    const curHour = now.getHours();
    const dayKey = formatLocalDateKey(now);

    if (curHour === outlook.bestWindow.hour) {
      sendReminderNotification(
        'best',
        `Clean air window open in ${household.neighborhood}`,
        `Best time for outdoor air or ventilating rooms (${outlook.bestWindow.start}–${outlook.bestWindow.end}, ~${outlook.bestWindow.pm25} ug/m3 PM2.5).`,
        dayKey,
        lastNotifiedRef
      );
    } else if (curHour === outlook.worstWindow.hour && outlook.worstWindow.pm25 > 35) {
      sendReminderNotification(
        'worst',
        `Peak haze hour in ${household.neighborhood}`,
        `PM2.5 is near today's high (~${outlook.worstWindow.pm25} ug/m3). Keep windows closed until air clears.`,
        dayKey,
        lastNotifiedRef
      );
    }
  }, [settings.remindersEnabled, snapshot, household]);

  const currentPm25 = snapshot?.current.pm25 ?? 0;
  const computedAqi = snapshot ? computeAqiFromPm25(currentPm25) : null;
  const currentBand = computedAqi?.band ?? 'fair';
  const currentUsAqi = snapshot ? snapshot.current.usAqi || computedAqi!.usAqi : 30;

  useEffect(() => {
    const systemPrefersDark =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const themeId = resolveThemeId({
      band: currentBand,
      usAqi: currentUsAqi,
      toneLock: settings.toneLock,
      modeLock: settings.modeLock,
      darkModeOverride: settings.darkModeOverride,
      systemPrefersDark,
    });
    applyThemeToDocument(THEME_TOKENS[themeId], {
      highContrast: settings.highContrast,
      textSizePx: settings.textSizePx,
      reducedMotion: settings.reducedMotion,
      pm25: currentPm25,
    });
  }, [currentBand, currentUsAqi, currentPm25, settings]);

  const showEmergencyTakeover =
    Boolean(snapshot) &&
    Boolean(household && household.members.length > 0) &&
    currentUsAqi > 300 &&
    emergencyDismissedForBand !== currentBand &&
    activeTab === 'today';

  const screenKey = showEmergencyTakeover ? 'emergency' : activeTab;

  return (
    <>
      <AtmosphereCanvas />

      <LaptopShell>
        <AnimatePresence mode="wait">
          <motion.div
            key={screenKey}
            initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={settings.reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {renderActiveScreen(showEmergencyTakeover, activeTab)}
          </motion.div>
        </AnimatePresence>
      </LaptopShell>

      <WhySheet payload={whyPayload} onClose={() => setWhyPayload(null)} />
      <TellerSheet />
      <PrivacyReceiptSheet />
      {demoMode && <DemoDrawer />}
      <OutboxScreen />
      <OnboardingScreen />
      <Suspense fallback={null}>
        <LensScreen />
      </Suspense>
    </>
  );
}
