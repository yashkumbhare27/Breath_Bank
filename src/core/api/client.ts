import type {
  AirSnapshot,
  Band,
  LeaderboardEntry,
  Outlook,
  PrivacyLogEntry,
  SeasonStatus,
  SwarmCell,
  SwarmReportInput,
  VaultContributionInput,
  VaultSummary,
} from './types';
import { LiveApi } from './LiveApi';
import { allowListPayload } from '../privacy/redact';
import { getConfiguredApiBaseUrl } from '../air/provider';

export interface BreathBankApi {
  health(): Promise<{ status: string }>;
  registerDevice(): Promise<{ token: string; expiresAt: string }>;
  getAir(lat: number, lon: number, scenario?: Band): Promise<AirSnapshot>;
  getAirGrid(centerCell: string, scenario?: Band): Promise<{ cell: string; pm25: number }[]>;
  geoSearch(query: string): Promise<{ name: string; lat: number; lon: number; h3Cell: string }[]>;
  postOutlook(cell: string, hourlySummary: unknown[], band: Band): Promise<Outlook>;
  contributeVault(input: VaultContributionInput): Promise<{ accepted: boolean }>;
  getVaultSummary(cell: string): Promise<VaultSummary>;
  getVaultSeason(cell: string): Promise<SeasonStatus>;
  getVaultLeaderboard(cell: string): Promise<LeaderboardEntry[]>;
  joinSociety(code: string): Promise<{ society: string }>;
  reportSwarm(input: SwarmReportInput): Promise<{ accepted: boolean }>;
  getSwarmCells(centerCell: string): Promise<SwarmCell[]>;
  getDemoScenarios(): Promise<AirSnapshot[]>;
}

let cachedLiveApi: LiveApi | null = null;

export function hasCommunityBackend(): boolean {
  return Boolean(getConfiguredApiBaseUrl());
}

export function getLiveVaultApi(): BreathBankApi | null {
  const base = getConfiguredApiBaseUrl();
  if (!base) return null;
  if (!cachedLiveApi) {
    cachedLiveApi = new LiveApi(base);
  }
  return cachedLiveApi;
}

export type LogRecorder = (entry: Omit<PrivacyLogEntry, 'id' | 'timestamp'>) => void;

export async function auditedApiCall<T>(opts: {
  destination: string;
  purpose: string;
  payload?: Record<string, unknown>;
  allowedKeys?: string[];
  route?: PrivacyLogEntry['route'];
  recordLog?: LogRecorder;
  fn: () => Promise<T>;
}): Promise<T> {
  const safePayload =
    opts.payload && opts.allowedKeys ? allowListPayload(opts.payload, opts.allowedKeys) : {};

  opts.recordLog?.({
    destination: opts.destination,
    purpose: opts.purpose,
    payloadPreview: Object.keys(safePayload).length ? JSON.stringify(safePayload) : 'coarse query only',
    route: opts.route ?? 'live-api',
    personalFieldsLeaked: 0,
  });

  return opts.fn();
}
