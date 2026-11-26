export type Band = 'fresh' | 'fair' | 'hazy' | 'smog' | 'severe';

export interface HourlyPoint {
  t: string;
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  co: number;
  usAqi: number;
  blh?: number;
  wind?: number;
}

export interface AirSnapshot {
  cell: string;
  fetchedAt: string;
  source: 'live' | 'cache' | 'sample';
  providerLabel?: string;
  timezone?: string;
  current: HourlyPoint;
  hourly: HourlyPoint[];
}

export interface GeoLocationResult {
  name: string;
  country?: string;
  admin1?: string;
  lat: number;
  lon: number;
  h3Cell: string;
}

export interface Outlook {
  cell: string;
  generatedAt: string;
  worstWindow: { start: string; end: string; hour: number; pm25: number };
  bestWindow: { start: string; end: string; hour: number; pm25: number };
  inversionWindows: { start: string; end: string }[];
  summary: string;
  cautions: string[];
}

export interface VaultSummary {
  scope: string;
  mode: 'personal' | 'community' | 'demo';
  day: { savedUg: number; avoidedKgCo2e: number; households: number };
  season: { savedUg: number; avoidedKgCo2e: number };
  suppressed: boolean;
}

export interface SeasonStatus {
  id: string;
  name: string;
  start: string;
  end: string;
  weekGoal: { title: string; progress: number };
  milestones: { at: number; label: string; reached: boolean }[];
}

export interface LeaderboardEntry {
  society: string;
  savedUg: number;
  rank: number;
}

export interface SwarmCell {
  cell: string;
  category: 'haze' | 'burning' | 'dust' | 'vehicle';
  reports: number;
  updatedAt: string;
  verified: boolean;
}

export interface SwarmReportInput {
  cell: string;
  category: SwarmCell['category'];
  confidence: number;
  timeBucket: string;
}

export interface VaultContributionInput {
  cell: string;
  day: string;
  savedUg: number;
  avoidedKgCo2e: number;
}

export interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
}

export type AgeGroup = 'child_0_5' | 'child_6_12' | 'teen' | 'adult' | 'senior';
export type HealthCondition = 'asthma' | 'copd' | 'heart' | 'pregnancy' | 'allergy';
export type CommuteMode = 'walk' | 'cycle' | 'metro' | 'bus' | 'two_wheeler' | 'car';
export type HomeType = 'apartment' | 'house';
export type CookingFuel = 'lpg' | 'induction' | 'biomass' | 'other';
export type PurifierStatus = 'none' | 'have_one' | 'plan_to_buy';
export type MaskType = 'none' | 'surgical' | 'n95';
export type OutdoorHabit = 'school_run' | 'exercise' | 'errands';

export interface MemberProfile {
  id: string;
  name: string;
  ageYears: number;
  ageGroup: AgeGroup;
  roleLabel: string;
  conditions: HealthCondition[];
  commuteMode: CommuteMode;
  commuteKm: number;
  commuteStartHour?: number;
  workStartHour?: number;
  workEndHour?: number;
  windowHabitHours?: number[];
  outdoorHabits: OutdoorHabit[];
  avatarEmoji: string;
}

export interface HouseholdProfile {
  id: string;
  neighborhood: string;
  coarseLat: number;
  coarseLon: number;
  h3Cell: string;
  homeType: HomeType;
  roomVolumeM3: number;
  cookingFuel: CookingFuel;
  purifierStatus: PurifierStatus;
  purifierCadrM3h: number;
  societyName?: string;
  members: MemberProfile[];
}

export type StampCategory = 'ROUTINE' | 'INDOOR' | 'SWITCH' | 'COMMUNITY' | 'EMERGENCY';
export type QuickLogKind = 'outdoor' | 'metro' | 'gas_cooking' | 'windows_open';

export interface WhyControlSpec {
  id: 'windowHours' | 'purifierOn' | 'maskType';
  label: string;
  kind: 'range' | 'toggle' | 'select';
  value: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
}

export interface WhyPayload {
  id: string;
  title: string;
  headlineNumber: string;
  unit: string;
  plainSentence: string;
  inputs: { label: string; value: string; timeOrNote?: string }[];
  formula: string;
  working: string;
  assumptions: { statement: string; source: string }[];
  uncertainty: { low: number; high: number; unit: string; note: string };
  controls?: WhyControlSpec[];
  baseParams?: {
    cOut: number;
    ve: number;
    hours: number;
    windowOpenHours: number;
    purifierOn: boolean;
    maskType: MaskType;
    roomVolumeM3: number;
    cadrM3h: number;
    baselineDoseUg: number;
  };
}

export interface LedgerEntry {
  id: string;
  memberId: string;
  dateKey: string; // YYYY-MM-DD local date
  time: string;
  stamp: StampCategory;
  title: string;
  type: 'saved' | 'used';
  status: 'planned' | 'logged' | 'skipped';
  sourceEvent: 'recommendation' | 'habit' | 'quick_log';
  breathUg: number;
  emissionsKgCo2e: number;
  pinned?: boolean;
  recoId?: string;
  habitId?: string;
  quickLogMeta?: {
    kind: QuickLogKind;
    minutes: number;
    cOut: number;
    ve: number;
    baselineDoseUg: number;
  };
  why: WhyPayload;
}

export interface DailyLedgerDay {
  dateKey: string;
  entries: LedgerEntry[];
}

export interface DailyHabit {
  id: string;
  memberId: string;
  title: string;
  timeBlock: string; // HH:MM
  stamp: StampCategory;
  estimatedSavedUg: number;
  emissionsSavedKg: number;
  reminderEnabled: boolean;
  active: boolean;
}

export interface PlanBlock {
  id: string;
  kind: 'commute' | 'school_run' | 'exercise' | 'cooking' | 'windows';
  label: string;
  startHour: number; // 0..23
  durationHours: number;
  intensity: 'rest' | 'light' | 'brisk' | 'intense';
  outdoor: boolean;
}

export interface OutboxDraft {
  id: string;
  kind: 'school_note' | 'society_notice' | 'ward_complaint';
  title: string;
  recipient: string;
  body: string;
  createdAt: string;
  status: 'draft' | 'approved';
}

export type LanguageCode = 'en' | 'hi' | 'mr';
export type ExplanationMode = 'standard' | 'grandparent' | 'child_story' | 'formal_brief';

export interface AppSettings {
  language: LanguageCode;
  explanationMode: ExplanationMode;
  toneLock: 'auto' | 'cool' | 'warm' | 'severe';
  modeLock: 'auto' | 'day' | 'night';
  darkModeOverride: boolean | null;
  highContrast: boolean;
  textSizePx: number;
  reducedMotion: boolean;
  simpleMode: boolean;
  earthViewEnabled: boolean;
  vaultSharingOptIn: boolean;
  cloudAiConsent: boolean;
  offlineSimulated: boolean;
  remindersEnabled: boolean;
  preferredMapProvider: 'auto' | '3d' | 'satellite' | 'static';
}

export interface PrivacyLogEntry {
  id: string;
  timestamp: string;
  destination: string;
  purpose: string;
  payloadPreview: string;
  route: 'local-mock' | 'live-api' | 'open-meteo' | 'cloud-ai-anon' | 'google-tiles' | 'on-device';
  personalFieldsLeaked: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'teller';
  text: string;
  timestamp: string;
  routeLabel?: 'On-device' | 'Cloud (anonymized)' | 'Rules engine (reduced mode)';
  citations?: { label: string; value: string; why?: WhyPayload }[];
  emergencyNotice?: boolean;
}
