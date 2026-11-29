import { create } from 'zustand';
import type {
  AirSnapshot,
  AppSettings,
  Band,
  ChatMessage,
  DailyHabit,
  HouseholdProfile,
  LedgerEntry,
  MaskType,
  MemberProfile,
  OutboxDraft,
  PlanBlock,
  PrivacyLogEntry,
  QuickLogKind,
  WhyPayload,
} from '../core/api/types';
import { createAirProvider } from '../core/air/provider';
import { computeAqiFromPm25 } from '../core/air/aqi';
import { buildOutlookFromSnapshot } from '../core/air/outlook';
import {
  buildHabitEntryIfDue,
} from './habitSyncHelper';
import {
  createQuickLogLedgerEntry,
  createRecoLedgerEntry,
  DEFAULT_PLAN_BLOCKS,
  formatLocalDateKey,
} from '../core/budget/ledgerMath';
import { buildPlanBlocksForMember } from '../core/impact/models';
import type { RankedRecommendation } from '../core/reco/catalog';
import { appendPrivacyLog } from '../core/privacy/outboundLog';
import {
  getCachedAirSnapshot,
  idbClearAll,
  idbGet,
  idbSet,
  setCachedAirSnapshot,
  validateImportedBundle,
  type DbMode,
} from './idb';

export type ActiveTab = 'today' | 'ledger' | 'plan' | 'vault' | 'you';
export type AirFetchStatus = 'idle' | 'loading' | 'ready' | 'offline-cache' | 'offline-empty' | 'error';

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'en',
  explanationMode: 'standard',
  toneLock: 'auto',
  modeLock: 'auto',
  darkModeOverride: null,
  highContrast: false,
  textSizePx: 16,
  reducedMotion: false,
  simpleMode: false,
  earthViewEnabled: false,
  vaultSharingOptIn: false,
  cloudAiConsent: false,
  offlineSimulated: false,
  remindersEnabled: false,
  preferredMapProvider: 'auto',
};

const DEFAULT_PLEDGES = [
  { id: 'pl-1', label: 'No leaf or waste burning', active: false, backedBySavings: false },
  { id: 'pl-2', label: 'School-gate engine-off >15s', active: false, backedBySavings: false },
  { id: 'pl-3', label: 'Carpool or transit on high-haze days', active: false, backedBySavings: false },
];

const STATE_KEY = 'breathbank_state_v2';
const MODE_KEY = 'breathbank_mode_v2';

interface PersistedSlice {
  household: HouseholdProfile | null;
  selectedMemberId: string;
  settings: AppSettings;
  dailyLedgers: Record<string, LedgerEntry[]>;
  habits: DailyHabit[];
  outboxDrafts: OutboxDraft[];
  pinnedEntryIds: string[];
  dismissedRecoIds: string[];
  planBlocks: PlanBlock[];
  privacyLog: PrivacyLogEntry[];
  chatHistory: ChatMessage[];
  pledges: { id: string; label: string; active: boolean; backedBySavings: boolean }[];
  scenario?: Band;
}

function getDbMode(demoMode: boolean): DbMode {
  return demoMode ? 'demo' : 'real';
}

function persistSlice(state: AppState) {
  const mode = getDbMode(state.demoMode);
  const slice: PersistedSlice = {
    household: state.household,
    selectedMemberId: state.selectedMemberId,
    settings: state.settings,
    dailyLedgers: state.dailyLedgers,
    habits: state.habits,
    outboxDrafts: state.outboxDrafts,
    pinnedEntryIds: state.pinnedEntryIds,
    dismissedRecoIds: state.dismissedRecoIds,
    planBlocks: state.planBlocks,
    privacyLog: state.privacyLog,
    chatHistory: state.chatHistory,
    pledges: state.pledges,
    ...(state.demoMode && state.scenario !== undefined ? { scenario: state.scenario } : {}),
  };
  void idbSet(STATE_KEY, slice, mode);
}

export interface AppState {
  hydrated: boolean;
  demoMode: boolean;
  onboardingOpen: boolean;
  activeTab: ActiveTab;
  scenario: Band;
  snapshot: AirSnapshot | null;
  airStatus: AirFetchStatus;
  airError: string | null;
  household: HouseholdProfile | null;
  selectedMemberId: string;
  dailyLedgers: Record<string, LedgerEntry[]>;
  dismissedRecoIds: string[];
  pinnedEntryIds: string[];
  planBlocks: PlanBlock[];
  planPurifierOn: boolean;
  planMaskType: MaskType;
  planWorkFromHome: boolean;
  habits: DailyHabit[];
  outboxDrafts: OutboxDraft[];
  pledges: { id: string; label: string; active: boolean; backedBySavings: boolean }[];
  settings: AppSettings;
  privacyLog: PrivacyLogEntry[];
  chatHistory: ChatMessage[];
  emergencyChecklist: { sealGaps: boolean; purifierTurbo: boolean; n95Ready: boolean; moveIndoors: boolean };
  emergencyDismissedForBand: Band | null;
  nowClockMs: number;

  // Sheet / Modal states
  tellerOpen: boolean;
  whyPayload: WhyPayload | null;
  lensOpen: boolean;
  outboxOpen: boolean;
  demoDrawerOpen: boolean;
  privacyReceiptOpen: boolean;

  hydrate: () => Promise<void>;
  tickClock: () => void;
  fetchLiveAir: (force?: boolean) => Promise<void>;
  syncDueHabits: () => void;
  setActiveTab: (tab: ActiveTab) => void;
  setScenario: (band: Band) => Promise<void>;
  setSelectedMemberId: (id: string) => void;
  cycleMember: (dir: -1 | 1) => void;
  acceptRecommendation: (reco: RankedRecommendation) => void;
  dismissRecommendation: (recoId: string) => void;
  confirmPlannedEntry: (entryId: string) => void;
  skipPlannedEntry: (entryId: string) => void;
  addQuickLog: (kind: QuickLogKind, minutes: number) => void;
  togglePinEntry: (entryId: string) => void;
  updatePlanBlockHour: (blockId: string, startHour: number) => void;
  setPlanControls: (patch: Partial<{ purifierOn: boolean; maskType: MaskType; workFromHome: boolean }>) => void;
  savePlanAsHabit: (memberId: string, title: string, savedUg: number, emissionsKg: number, timeBlock?: string) => void;
  toggleHabit: (id: string) => void;
  deleteHabit: (id: string) => void;
  updateHousehold: (hh: HouseholdProfile | null) => void;
  addMember: (member: MemberProfile) => void;
  updateMember: (memberId: string, patch: Partial<MemberProfile>) => void;
  deleteMember: (memberId: string) => void;
  toggleDemoHouseholdPreset: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => void;
  recordPrivacyLog: (entry: Omit<PrivacyLogEntry, 'id' | 'timestamp'>) => void;
  addChatMessage: (msg: ChatMessage) => void;
  clearChat: () => void;
  addOutboxDraft: (draft: Omit<OutboxDraft, 'id' | 'createdAt' | 'status'>) => void;
  updateOutboxDraft: (id: string, patch: Partial<OutboxDraft>) => void;
  deleteOutboxDraft: (id: string) => void;
  togglePledge: (id: string) => void;
  toggleEmergencyStep: (key: keyof AppState['emergencyChecklist']) => void;
  dismissEmergencyTakeover: () => void;
  setOnboardingOpen: (open: boolean) => void;
  setTellerOpen: (open: boolean) => void;
  setWhyPayload: (payload: WhyPayload | null) => void;
  setLensOpen: (open: boolean) => void;
  setOutboxOpen: (open: boolean) => void;
  setDemoDrawerOpen: (open: boolean) => void;
  setPrivacyReceiptOpen: (open: boolean) => void;
  enterDemoMode: () => Promise<void>;
  exitDemoMode: (wipeDemo?: boolean) => Promise<void>;
  exportMyDataJson: () => string;
  importMyDataJson: (rawJson: string) => Promise<void>;
  deleteEverything: () => Promise<void>;
}

function resolveOfflineAirState(cached: AirSnapshot | null) {
  if (cached) {
    return {
      snapshot: { ...cached, source: 'cache' as const, providerLabel: 'Cached offline snapshot' },
      airStatus: 'offline-cache' as const,
      airError: null,
    };
  }
  return {
    snapshot: null,
    airStatus: 'offline-empty' as const,
    airError: 'You are offline and have no cached air snapshot for this location yet.',
  };
}

function resolveAirErrorState(cached: AirSnapshot | null, err: unknown) {
  const message = err instanceof Error ? err.message : undefined;
  if (cached) {
    return {
      snapshot: { ...cached, source: 'cache' as const, providerLabel: 'Cached fallback snapshot' },
      airStatus: 'offline-cache' as const,
      airError: message ?? 'Network error; showing cached data.',
    };
  }
  return {
    snapshot: null,
    airStatus: 'error' as const,
    airError: message ?? 'Unable to fetch live air quality data.',
  };
}

function resolvePlanBlocks(
  savedBlocks: PlanBlock[] | undefined,
  firstMember: MemberProfile | null,
  household: HouseholdProfile | null
): PlanBlock[] {
  if (savedBlocks && savedBlocks.length > 0) return savedBlocks;
  if (firstMember && household) return buildPlanBlocksForMember(firstMember, household, null);
  return DEFAULT_PLAN_BLOCKS;
}

function loadFromSaved(saved: Partial<PersistedSlice> | undefined, demoMode: boolean) {
  const household = saved?.household ?? null;
  const firstMember = household?.members[0] ?? null;
  const planBlocks = resolvePlanBlocks(saved?.planBlocks, firstMember, household);

  return {
    household,
    selectedMemberId:
      saved?.selectedMemberId && household?.members.some((m) => m.id === saved.selectedMemberId)
        ? saved.selectedMemberId
        : firstMember?.id ?? '',
    settings: { ...DEFAULT_SETTINGS, ...(saved?.settings ?? {}) },
    dailyLedgers: saved?.dailyLedgers ?? {},
    habits: saved?.habits ?? [],
    outboxDrafts: saved?.outboxDrafts ?? [],
    pinnedEntryIds: saved?.pinnedEntryIds ?? [],
    dismissedRecoIds: saved?.dismissedRecoIds ?? [],
    planBlocks,
    privacyLog: saved?.privacyLog ?? [],
    chatHistory: saved?.chatHistory ?? [],
    pledges: saved?.pledges ?? DEFAULT_PLEDGES,
    scenario: demoMode ? saved?.scenario ?? 'hazy' : 'fair',
    planPurifierOn: household?.purifierStatus === 'have_one',
  };
}

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  demoMode: false,
  onboardingOpen: false,
  activeTab: 'today',
  scenario: 'fair',
  snapshot: null,
  airStatus: 'idle',
  airError: null,
  household: null,
  selectedMemberId: '',
  dailyLedgers: {},
  dismissedRecoIds: [],
  pinnedEntryIds: [],
  planBlocks: DEFAULT_PLAN_BLOCKS,
  planPurifierOn: false,
  planMaskType: 'none',
  planWorkFromHome: false,
  habits: [],
  outboxDrafts: [],
  pledges: DEFAULT_PLEDGES,
  settings: DEFAULT_SETTINGS,
  privacyLog: [],
  chatHistory: [],
  emergencyChecklist: {
    sealGaps: false,
    purifierTurbo: false,
    n95Ready: false,
    moveIndoors: false,
  },
  emergencyDismissedForBand: null,
  nowClockMs: Date.now(),

  tellerOpen: false,
  whyPayload: null,
  lensOpen: false,
  outboxOpen: false,
  demoDrawerOpen: false,
  privacyReceiptOpen: false,

  hydrate: async () => {
    const modeFlag = await idbGet<{ demoMode: boolean }>(MODE_KEY, 'real');
    const demoMode = Boolean(modeFlag?.demoMode);
    const dbMode = getDbMode(demoMode);
    const saved = await idbGet<Partial<PersistedSlice>>(STATE_KEY, dbMode);

    if (demoMode) {
      if (!saved?.household) {
        // Initialize fresh Demo DB lazily from src/demo/
        await get().enterDemoMode();
        return;
      }
      const hydratedSlice = loadFromSaved(saved, true);
      const { buildScenarioSnapshot } = await import('../demo/scenarios');
      const snap = buildScenarioSnapshot(hydratedSlice.scenario, hydratedSlice.household!.h3Cell);
      set({
        hydrated: true,
        demoMode: true,
        onboardingOpen: false,
        snapshot: snap,
        airStatus: 'ready',
        airError: null,
        ...hydratedSlice,
      });
      get().syncDueHabits();
      return;
    }

    // Real mode default
    const hydratedSlice = loadFromSaved(saved, false);
    const hasHousehold = Boolean(hydratedSlice.household && hydratedSlice.household.members.length > 0);
    const cachedSnap = hydratedSlice.household
      ? await getCachedAirSnapshot(hydratedSlice.household.h3Cell, 'real')
      : null;

    set({
      hydrated: true,
      demoMode: false,
      onboardingOpen: !hasHousehold,
      snapshot: cachedSnap ? { ...cachedSnap, source: 'cache' } : null,
      airStatus: cachedSnap ? 'ready' : 'idle',
      airError: null,
      ...hydratedSlice,
    });

    if (hasHousehold) {
      get().syncDueHabits();
      void get().fetchLiveAir();
    }
  },

  tickClock: () => {
    set({ nowClockMs: Date.now() });
    get().syncDueHabits();
  },

  fetchLiveAir: async (force = false) => {
    const state = get();
    const hh = state.household;
    if (!hh) return;

    if (state.demoMode) {
      const { buildScenarioSnapshot } = await import('../demo/scenarios');
      const snap = buildScenarioSnapshot(state.scenario, hh.h3Cell);
      set({ snapshot: snap, airStatus: 'ready', airError: null });
      return;
    }

    const dbMode = getDbMode(false);
    const isOffline =
      state.settings.offlineSimulated || (typeof navigator !== 'undefined' && navigator.onLine === false);

    // Check fresh cache (<15 min) unless force
    const cached = await getCachedAirSnapshot(hh.h3Cell, dbMode);
    if (!force && cached && Date.now() - new Date(cached.fetchedAt).getTime() < 14 * 60 * 1000 && !isOffline) {
      set({
        snapshot: cached,
        airStatus: 'ready',
        airError: null,
      });
      return;
    }

    if (isOffline) {
      set(resolveOfflineAirState(cached));
      return;
    }

    set({ airStatus: 'loading', airError: null });
    const provider = createAirProvider();

    try {
      const snap = await provider.fetchSnapshot(hh.coarseLat, hh.coarseLon, hh.h3Cell);
      await setCachedAirSnapshot(snap, dbMode);

      const { band } = computeAqiFromPm25(snap.current.pm25);
      set((s) => {
        const privacyLog = appendPrivacyLog(s.privacyLog, {
          destination: snap.providerLabel || provider.name,
          purpose: 'Fetch coarse air quality & 48h forecast',
          payloadPreview: JSON.stringify({ lat: hh.coarseLat, lon: hh.coarseLon, cell: hh.h3Cell }),
          route: snap.providerLabel === 'Live API' ? 'live-api' : 'open-meteo',
          personalFieldsLeaked: 0,
        });
        const next: AppState = {
          ...s,
          snapshot: snap,
          scenario: band,
          airStatus: 'ready',
          airError: null,
          privacyLog,
        };
        persistSlice(next);
        return next;
      });
    } catch (err) {
      set(resolveAirErrorState(cached, err));
    }
  },

  syncDueHabits: () => {
    const state = get();
    if (!state.household || state.habits.length === 0) return;

    const now = new Date();
    const todayKey = formatLocalDateKey(now);
    const existingToday = state.dailyLedgers[todayKey] ?? [];
    const additions: LedgerEntry[] = [];

    for (const habit of state.habits) {
      const member = state.household.members.find((m) => m.id === habit.memberId);
      if (!member) continue;
      const entry = buildHabitEntryIfDue({
        habit,
        member,
        snapshot: state.snapshot,
        existingToday,
        now,
      });
      if (entry) additions.push(entry);
    }

    if (additions.length === 0) return;

    set((s) => {
      const merged = [...additions, ...(s.dailyLedgers[todayKey] ?? [])];
      const next: AppState = {
        ...s,
        dailyLedgers: { ...s.dailyLedgers, [todayKey]: merged },
      };
      persistSlice(next);
      return next;
    });
  },

  setActiveTab: (activeTab) => set({ activeTab }),

  setScenario: async (scenario) => {
    if (!get().demoMode) return;
    const hh = get().household;
    if (!hh) return;
    const { buildScenarioSnapshot } = await import('../demo/scenarios');
    const nextSnapshot = buildScenarioSnapshot(scenario, hh.h3Cell);
    set((s) => {
      const next: AppState = {
        ...s,
        scenario,
        snapshot: nextSnapshot,
        emergencyDismissedForBand: scenario === 'severe' ? null : s.emergencyDismissedForBand,
        privacyLog: appendPrivacyLog(s.privacyLog, {
          destination: 'Demo Scenario Engine',
          purpose: `Switch demo air scenario to ${scenario}`,
          payloadPreview: `{"cell":"${hh.h3Cell}"}`,
          route: 'local-mock',
          personalFieldsLeaked: 0,
        }),
      };
      persistSlice(next);
      return next;
    });
  },

  setSelectedMemberId: (selectedMemberId) => {
    const state = get();
    const hh = state.household;
    const member = hh?.members.find((m) => m.id === selectedMemberId);
    const blocks = member && hh ? buildPlanBlocksForMember(member, hh, state.snapshot) : state.planBlocks;
    set({ selectedMemberId, planBlocks: blocks });
  },

  cycleMember: (dir) => {
    const members = get().household?.members ?? [];
    if (members.length === 0) return;
    const idx = members.findIndex((m) => m.id === get().selectedMemberId);
    const nextIdx = (idx + dir + members.length) % members.length;
    const nextMember = members[nextIdx];
    if (nextMember) get().setSelectedMemberId(nextMember.id);
  },

  acceptRecommendation: (reco) => {
    const state = get();
    if (!state.household || !state.snapshot) return;
    const member =
      state.household.members.find((m) => m.id === state.selectedMemberId) ?? state.household.members[0];
    if (!member) return;

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(18);
    }

    const entry = createRecoLedgerEntry({
      reco,
      member,
      household: state.household,
      snapshot: state.snapshot,
    });
    const todayKey = entry.dateKey;

    set((s) => {
      const dayList = [entry, ...(s.dailyLedgers[todayKey] ?? [])];
      const next: AppState = {
        ...s,
        dailyLedgers: { ...s.dailyLedgers, [todayKey]: dayList },
        pledges: s.pledges.map((p) =>
          (p.id === 'pl-1' && reco.spec.id === 'R14') ||
          (p.id === 'pl-2' && reco.spec.id === 'R15') ||
          (p.id === 'pl-3' && (reco.spec.id === 'R11' || reco.spec.id === 'R12'))
            ? { ...p, active: true, backedBySavings: true }
            : p
        ),
      };
      persistSlice(next);
      return next;
    });
  },

  dismissRecommendation: (recoId) =>
    set((s) => {
      const dismissedRecoIds = s.dismissedRecoIds.includes(recoId)
        ? s.dismissedRecoIds
        : [...s.dismissedRecoIds, recoId];
      const next: AppState = { ...s, dismissedRecoIds };
      persistSlice(next);
      return next;
    }),

  confirmPlannedEntry: (entryId) =>
    set((s) => {
      const nextLedgers: Record<string, LedgerEntry[]> = {};
      for (const [key, list] of Object.entries(s.dailyLedgers)) {
        nextLedgers[key] = list.map((e) =>
          e.id === entryId
            ? {
                ...e,
                status: 'logged',
                why: {
                  ...e.why,
                  unit: 'ug saved (confirmed)',
                  working: `Confirmed done by user -> +${e.breathUg} ug saved`,
                },
              }
            : e
        );
      }
      const next: AppState = { ...s, dailyLedgers: nextLedgers };
      persistSlice(next);
      return next;
    }),

  skipPlannedEntry: (entryId) =>
    set((s) => {
      const nextLedgers: Record<string, LedgerEntry[]> = {};
      for (const [key, list] of Object.entries(s.dailyLedgers)) {
        nextLedgers[key] = list.map((e) => (e.id === entryId ? { ...e, status: 'skipped' } : e));
      }
      const next: AppState = { ...s, dailyLedgers: nextLedgers };
      persistSlice(next);
      return next;
    }),

  addQuickLog: (kind, minutes) => {
    const state = get();
    if (!state.household || !state.snapshot) return;
    const member =
      state.household.members.find((m) => m.id === state.selectedMemberId) ?? state.household.members[0];
    if (!member) return;

    const entry = createQuickLogLedgerEntry({
      kind,
      minutes,
      member,
      household: state.household,
      snapshot: state.snapshot,
      purifierOn: state.planPurifierOn,
      maskType: state.planMaskType,
    });

    const todayKey = entry.dateKey;
    set((s) => {
      const next: AppState = {
        ...s,
        dailyLedgers: {
          ...s.dailyLedgers,
          [todayKey]: [entry, ...(s.dailyLedgers[todayKey] ?? [])],
        },
        pledges:
          kind === 'metro'
            ? s.pledges.map((p) => (p.id === 'pl-3' ? { ...p, active: true, backedBySavings: true } : p))
            : s.pledges,
      };
      persistSlice(next);
      return next;
    });
  },

  togglePinEntry: (entryId) =>
    set((s) => {
      const pinnedEntryIds = s.pinnedEntryIds.includes(entryId)
        ? s.pinnedEntryIds.filter((id) => id !== entryId)
        : [...s.pinnedEntryIds, entryId];
      const next = { ...s, pinnedEntryIds };
      persistSlice(next);
      return next;
    }),

  updatePlanBlockHour: (blockId, startHour) =>
    set((s) => {
      const clamped = Math.max(0, Math.min(22, startHour));
      const planBlocks = s.planBlocks.map((b) => (b.id === blockId ? { ...b, startHour: clamped } : b));
      const next = { ...s, planBlocks };
      persistSlice(next);
      return next;
    }),

  setPlanControls: (patch) =>
    set((s) => ({
      planPurifierOn: patch.purifierOn ?? s.planPurifierOn,
      planMaskType: patch.maskType ?? s.planMaskType,
      planWorkFromHome: patch.workFromHome ?? s.planWorkFromHome,
    })),

  savePlanAsHabit: (memberId, title, savedUg, emissionsKg, timeBlock) =>
    set((s) => {
      const outlook = buildOutlookFromSnapshot(s.snapshot);
      const chosenTime = timeBlock ?? outlook?.bestWindow.start ?? '14:00';
      const newHabit: DailyHabit = {
        id: `hab-${Date.now()}`,
        memberId,
        title,
        timeBlock: chosenTime,
        stamp: 'ROUTINE',
        estimatedSavedUg: Math.round(savedUg * 10) / 10,
        emissionsSavedKg: Math.round(emissionsKg * 100) / 100,
        reminderEnabled: true,
        active: true,
      };
      const next = { ...s, habits: [newHabit, ...s.habits] };
      persistSlice(next);
      return next;
    }),

  toggleHabit: (id) =>
    set((s) => {
      const habits = s.habits.map((h) => (h.id === id ? { ...h, active: !h.active } : h));
      const next = { ...s, habits };
      persistSlice(next);
      return next;
    }),

  deleteHabit: (id) =>
    set((s) => {
      const habits = s.habits.filter((h) => h.id !== id);
      const next = { ...s, habits };
      persistSlice(next);
      return next;
    }),

  updateHousehold: (household) => {
    const prevCell = get().household?.h3Cell;
    set((s) => {
      const firstMember = household?.members[0];
      const selectedMemberId =
        household && household.members.some((m) => m.id === s.selectedMemberId)
          ? s.selectedMemberId
          : firstMember?.id ?? '';
      const activeMember = household?.members.find((m) => m.id === selectedMemberId) ?? firstMember;
      const planBlocks =
        household && activeMember ? buildPlanBlocksForMember(activeMember, household, s.snapshot) : DEFAULT_PLAN_BLOCKS;

      const next: AppState = {
        ...s,
        household,
        selectedMemberId,
        planBlocks,
        planPurifierOn: household?.purifierStatus === 'have_one',
      };
      persistSlice(next);
      return next;
    });

    if (household && household.h3Cell !== prevCell) {
      void get().fetchLiveAir(true);
    }
  },

  addMember: (member) => {
    const hh = get().household;
    if (!hh) return;
    get().updateHousehold({
      ...hh,
      members: [...hh.members, member],
    });
  },

  updateMember: (memberId, patch) => {
    const hh = get().household;
    if (!hh) return;
    get().updateHousehold({
      ...hh,
      members: hh.members.map((m) => (m.id === memberId ? { ...m, ...patch } : m)),
    });
  },

  deleteMember: (memberId) => {
    const hh = get().household;
    if (!hh) return;
    get().updateHousehold({
      ...hh,
      members: hh.members.filter((m) => m.id !== memberId),
    });
  },

  toggleDemoHouseholdPreset: async () => {
    if (!get().demoMode) return;
    const { DEMO_HOUSEHOLD_PCMC, ALT_HOUSEHOLD_DELHI } = await import('../demo/fixtures');
    const isPcmc = get().household?.id === DEMO_HOUSEHOLD_PCMC.id;
    const nextHh = isPcmc ? ALT_HOUSEHOLD_DELHI : DEMO_HOUSEHOLD_PCMC;
    get().updateHousehold(nextHh);
  },

  updateSettings: (patch) => {
    const prevOffline = get().settings.offlineSimulated;
    set((s) => {
      const settings = { ...s.settings, ...patch };
      const next = { ...s, settings };
      persistSlice(next);
      return next;
    });
    if (patch.offlineSimulated !== undefined && patch.offlineSimulated !== prevOffline) {
      void get().fetchLiveAir(false);
    }
  },

  recordPrivacyLog: (entry) =>
    set((s) => {
      const privacyLog = appendPrivacyLog(s.privacyLog, entry);
      const next = { ...s, privacyLog };
      persistSlice(next);
      return next;
    }),

  addChatMessage: (msg) =>
    set((s) => {
      const chatHistory = [...s.chatHistory, msg].slice(-60);
      const next = { ...s, chatHistory };
      persistSlice(next);
      return next;
    }),

  clearChat: () =>
    set((s) => {
      const next = { ...s, chatHistory: [] };
      persistSlice(next);
      return next;
    }),

  addOutboxDraft: (draft) =>
    set((s) => {
      const item: OutboxDraft = {
        ...draft,
        id: `draft-${Date.now()}`,
        createdAt: new Date().toLocaleDateString() + ' ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: 'draft',
      };
      const next = { ...s, outboxDrafts: [item, ...s.outboxDrafts] };
      persistSlice(next);
      return next;
    }),

  updateOutboxDraft: (id, patch) =>
    set((s) => {
      const outboxDrafts = s.outboxDrafts.map((d) => (d.id === id ? { ...d, ...patch } : d));
      const next = { ...s, outboxDrafts };
      persistSlice(next);
      return next;
    }),

  deleteOutboxDraft: (id) =>
    set((s) => {
      const outboxDrafts = s.outboxDrafts.filter((d) => d.id !== id);
      const next = { ...s, outboxDrafts };
      persistSlice(next);
      return next;
    }),

  togglePledge: (id) =>
    set((s) => {
      const pledges = s.pledges.map((p) => (p.id === id ? { ...p, active: !p.active } : p));
      const next = { ...s, pledges };
      persistSlice(next);
      return next;
    }),

  toggleEmergencyStep: (key) =>
    set((s) => ({
      emergencyChecklist: { ...s.emergencyChecklist, [key]: !s.emergencyChecklist[key] },
    })),

  dismissEmergencyTakeover: () =>
    set((s) => ({
      emergencyDismissedForBand: s.snapshot ? computeAqiFromPm25(s.snapshot.current.pm25).band : 'severe',
    })),

  setOnboardingOpen: (onboardingOpen) => set({ onboardingOpen }),
  setTellerOpen: (tellerOpen) => set({ tellerOpen }),
  setWhyPayload: (whyPayload) => set({ whyPayload }),
  setLensOpen: (lensOpen) => set({ lensOpen }),
  setOutboxOpen: (outboxOpen) => set({ outboxOpen }),
  setDemoDrawerOpen: (demoDrawerOpen) => set({ demoDrawerOpen }),
  setPrivacyReceiptOpen: (privacyReceiptOpen) => set({ privacyReceiptOpen }),

  enterDemoMode: async () => {
    const [fixtures, scenarios] = await Promise.all([
      import('../demo/fixtures'),
      import('../demo/scenarios'),
    ]);
    await idbSet(MODE_KEY, { demoMode: true }, 'real');
    const savedDemo = await idbGet<Partial<PersistedSlice>>(STATE_KEY, 'demo');

    if (savedDemo?.household) {
      const loaded = loadFromSaved(savedDemo, true);
      const snap = scenarios.buildScenarioSnapshot(loaded.scenario, loaded.household!.h3Cell);
      set({
        hydrated: true,
        demoMode: true,
        onboardingOpen: false,
        snapshot: snap,
        airStatus: 'ready',
        airError: null,
        ...loaded,
      });
      get().syncDueHabits();
      return;
    }

    const hh = fixtures.DEMO_HOUSEHOLD_PCMC;
    const snap = scenarios.buildScenarioSnapshot('hazy', hh.h3Cell);
    const nextState: Partial<AppState> = {
      hydrated: true,
      demoMode: true,
      onboardingOpen: false,
      scenario: 'hazy',
      snapshot: snap,
      airStatus: 'ready',
      airError: null,
      household: hh,
      selectedMemberId: hh.members[0]?.id ?? '',
      dailyLedgers: {},
      dismissedRecoIds: [],
      pinnedEntryIds: [],
      planBlocks: hh.members[0] ? buildPlanBlocksForMember(hh.members[0], hh, snap) : [],
      planPurifierOn: true,
      planMaskType: 'none',
      planWorkFromHome: false,
      habits: fixtures.INITIAL_DEMO_HABITS,
      outboxDrafts: fixtures.INITIAL_DEMO_DRAFTS,
      pledges: [
        { id: 'pl-1', label: 'No leaf or waste burning', active: true, backedBySavings: true },
        { id: 'pl-2', label: 'School-gate engine-off >15s', active: true, backedBySavings: true },
        { id: 'pl-3', label: 'Carpool or transit on high-haze days', active: false, backedBySavings: false },
      ],
      privacyLog: fixtures.INITIAL_DEMO_PRIVACY_LOG,
      chatHistory: [],
    };
    set(nextState);
    persistSlice(get());
    get().syncDueHabits();
  },

  exitDemoMode: async (wipeDemo = false) => {
    if (wipeDemo) {
      await idbClearAll('demo');
    }
    await idbSet(MODE_KEY, { demoMode: false }, 'real');
    const realSaved = await idbGet<Partial<PersistedSlice>>(STATE_KEY, 'real');
    const loaded = loadFromSaved(realSaved, false);
    const hasHousehold = Boolean(loaded.household && loaded.household.members.length > 0);
    const cachedSnap = loaded.household
      ? await getCachedAirSnapshot(loaded.household.h3Cell, 'real')
      : null;

    set({
      hydrated: true,
      demoMode: false,
      demoDrawerOpen: false,
      onboardingOpen: !hasHousehold,
      snapshot: cachedSnap ? { ...cachedSnap, source: 'cache' } : null,
      airStatus: cachedSnap ? 'ready' : 'idle',
      airError: null,
      ...loaded,
    });

    if (hasHousehold) {
      get().syncDueHabits();
      void get().fetchLiveAir();
    }
  },

  exportMyDataJson: () => {
    const s = get();
    return JSON.stringify(
      {
        schemaVersion: 2,
        exportedAt: new Date().toISOString(),
        app: 'breathbank',
        state: {
          household: s.household,
          selectedMemberId: s.selectedMemberId,
          settings: s.settings,
          dailyLedgers: s.dailyLedgers,
          habits: s.habits,
          outboxDrafts: s.outboxDrafts,
          pinnedEntryIds: s.pinnedEntryIds,
          dismissedRecoIds: s.dismissedRecoIds,
          planBlocks: s.planBlocks,
          pledges: s.pledges,
          chatHistory: s.chatHistory,
        },
      },
      null,
      2
    );
  },

  importMyDataJson: async (rawJson: string) => {
    const parsed = validateImportedBundle(rawJson);
    const incoming = parsed.state as Partial<PersistedSlice>;
    const loaded = loadFromSaved(incoming, get().demoMode);
    set({
      ...loaded,
      onboardingOpen: !loaded.household || loaded.household.members.length === 0,
    });
    persistSlice(get());
    if (loaded.household) {
      await get().fetchLiveAir(true);
    }
  },

  deleteEverything: async () => {
    const mode = getDbMode(get().demoMode);
    await idbClearAll(mode);
    if (get().demoMode) {
      await idbSet(MODE_KEY, { demoMode: false }, 'real');
    }
    set({
      demoMode: false,
      onboardingOpen: true,
      activeTab: 'today',
      scenario: 'fair',
      snapshot: null,
      airStatus: 'idle',
      airError: null,
      household: null,
      selectedMemberId: '',
      dailyLedgers: {},
      dismissedRecoIds: [],
      pinnedEntryIds: [],
      planBlocks: DEFAULT_PLAN_BLOCKS,
      planPurifierOn: false,
      planMaskType: 'none',
      planWorkFromHome: false,
      habits: [],
      outboxDrafts: [],
      pledges: DEFAULT_PLEDGES,
      settings: DEFAULT_SETTINGS,
      privacyLog: [],
      chatHistory: [],
      emergencyDismissedForBand: null,
    });
  },
}));
