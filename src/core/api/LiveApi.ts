import type {
  AirSnapshot,
  Band,
  LeaderboardEntry,
  Outlook,
  Problem,
  SeasonStatus,
  SwarmCell,
  SwarmReportInput,
  VaultContributionInput,
  VaultSummary,
} from './types';
import type { BreathBankApi } from './client';
import { allowListPayload } from '../privacy/redact';

export class ApiProblemError extends Error {
  problem: Problem;
  constructor(problem: Problem) {
    super(problem.detail || problem.title);
    this.problem = problem;
  }
}

export class LiveApi implements BreathBankApi {
  private baseUrl: string;
  private token: string | null = null;

  constructor(baseUrl = '/api/v1') {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!this.token && path !== '/devices/register' && path !== '/health') {
      try {
        const reg = await this.registerDevice();
        this.token = reg.token;
      } catch {
        // Proceed without token if register fails; server will decide
      }
    }

    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json');
    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });

    if (res.status === 429) {
      throw new ApiProblemError({
        type: 'https://breathbank.app/problems/rate-limited',
        title: 'Rate limit reached — please wait a moment and try again.',
        status: 429,
      });
    }

    if (!res.ok) {
      let problem: Problem = {
        type: 'about:blank',
        title: `Request failed (${res.status})`,
        status: res.status,
      };
      try {
        problem = (await res.json()) as Problem;
      } catch {
        // fallback
      }
      throw new ApiProblemError(problem);
    }

    if (res.status === 202 || res.status === 204) {
      return { accepted: true } as unknown as T;
    }

    return (await res.json()) as T;
  }

  health() {
    return this.request<{ status: string }>('/health');
  }

  registerDevice() {
    return this.request<{ token: string; expiresAt: string }>('/devices/register', { method: 'POST' });
  }

  getAir(lat: number, lon: number, _scenario?: Band) {
    const cLat = Math.round(lat * 100) / 100;
    const cLon = Math.round(lon * 100) / 100;
    return this.request<AirSnapshot>(`/air?lat=${cLat}&lon=${cLon}`);
  }

  getAirGrid(centerCell: string) {
    return this.request<{ cell: string; pm25: number }[]>(`/air/grid?cell=${encodeURIComponent(centerCell)}`);
  }

  geoSearch(query: string) {
    return this.request<{ name: string; lat: number; lon: number; h3Cell: string }[]>(
      `/geo/search?q=${encodeURIComponent(query)}`
    );
  }

  postOutlook(cell: string, hourlySummary: unknown[]) {
    const safe = allowListPayload({ cell, hourlySummary }, ['cell', 'hourlySummary']);
    return this.request<Outlook>('/ai/outlook', { method: 'POST', body: JSON.stringify(safe) });
  }

  contributeVault(input: VaultContributionInput) {
    const safe = allowListPayload(input as unknown as Record<string, unknown>, [
      'cell',
      'day',
      'savedUg',
      'avoidedKgCo2e',
    ]);
    return this.request<{ accepted: boolean }>('/vault/contribute', { method: 'POST', body: JSON.stringify(safe) });
  }

  getVaultSummary(cell: string) {
    return this.request<VaultSummary>(`/vault/summary?cell=${encodeURIComponent(cell)}`);
  }

  getVaultSeason(cell: string) {
    return this.request<SeasonStatus>(`/vault/season?cell=${encodeURIComponent(cell)}`);
  }

  getVaultLeaderboard(cell: string) {
    return this.request<LeaderboardEntry[]>(`/vault/leaderboard?cell=${encodeURIComponent(cell)}`);
  }

  joinSociety(code: string) {
    const safe = allowListPayload({ code }, ['code']);
    return this.request<{ society: string }>('/societies/join', { method: 'POST', body: JSON.stringify(safe) });
  }

  reportSwarm(input: SwarmReportInput) {
    const safe = allowListPayload(input as unknown as Record<string, unknown>, [
      'cell',
      'category',
      'confidence',
      'timeBucket',
    ]);
    return this.request<{ accepted: boolean }>('/swarm/report', { method: 'POST', body: JSON.stringify(safe) });
  }

  getSwarmCells(centerCell: string) {
    return this.request<SwarmCell[]>(`/swarm/cells?cell=${encodeURIComponent(centerCell)}`);
  }

  getDemoScenarios() {
    return this.request<AirSnapshot[]>('/demo/scenarios');
  }
}
