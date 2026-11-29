import type {
  AirSnapshot,
  Band,
  LeaderboardEntry,
  Outlook,
  SeasonStatus,
  SwarmCell,
  SwarmReportInput,
  VaultContributionInput,
  VaultSummary,
} from '../core/api/types';
import type { BreathBankApi } from '../core/api/client';
import { getNeighborhoodRingCells } from '../core/privacy/coarsen';
import { buildDeterministicOutlook, buildScenarioSnapshot, DEMO_LOCATIONS } from './scenarios';

const SOCIETY_CODES: Record<string, string> = {
  PCMC101: 'Greenwood Residency',
  PCMC202: 'Banyan Court Co-op',
  PUNE05: 'Deccan Terrace Co-op',
  DEL09: 'Sector 9 RWA',
};

export class MockApi implements BreathBankApi {
  private extraSavedUg = 0;
  private extraAvoidedKg = 0;
  private swarmExtra: SwarmCell[] = [];

  async health() {
    return { status: 'ok-demo' };
  }

  async registerDevice() {
    return {
      token: 'demo-rotating-anon-token',
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    };
  }

  async getAir(lat: number, lon: number, scenario: Band = 'hazy'): Promise<AirSnapshot> {
    const matched = DEMO_LOCATIONS.find((l) => Math.abs(l.lat - lat) < 0.25 && Math.abs(l.lon - lon) < 0.25);
    const loc = matched ?? DEMO_LOCATIONS[0] ?? { h3Cell: '8929a30d4a3ffff', lat, lon, name: 'Unknown' };
    return buildScenarioSnapshot(scenario, loc.h3Cell);
  }

  async getAirGrid(centerCell: string, scenario: Band = 'hazy'): Promise<{ cell: string; pm25: number }[]> {
    const snap = buildScenarioSnapshot(scenario, centerCell);
    const cells = getNeighborhoodRingCells(centerCell, 2);
    return cells.map((cell, idx) => {
      const offset = ((idx * 7) % 15 - 7) * 0.025;
      return {
        cell,
        pm25: Math.max(3, Math.round(snap.current.pm25 * (1 + offset) * 10) / 10),
      };
    });
  }

  async geoSearch(query: string) {
    const q = query.trim().toLowerCase();
    if (!q) return DEMO_LOCATIONS;
    const matches = DEMO_LOCATIONS.filter((l) => l.name.toLowerCase().includes(q));
    return matches.length > 0 ? matches : DEMO_LOCATIONS;
  }

  async postOutlook(_cell: string, _hourlySummary: unknown[], band: Band): Promise<Outlook> {
    const snap = buildScenarioSnapshot(band);
    return buildDeterministicOutlook(snap);
  }

  async contributeVault(input: VaultContributionInput) {
    this.extraSavedUg += input.savedUg;
    this.extraAvoidedKg += input.avoidedKgCo2e;
    return { accepted: true };
  }

  async getVaultSummary(cell: string): Promise<VaultSummary> {
    return {
      scope: cell,
      mode: 'demo',
      day: {
        savedUg: Math.round((14280 + this.extraSavedUg) * 10) / 10,
        avoidedKgCo2e: Math.round((184.6 + this.extraAvoidedKg) * 10) / 10,
        households: 312,
      },
      season: {
        savedUg: Math.round((482900 + this.extraSavedUg) * 10) / 10,
        avoidedKgCo2e: Math.round((6420 + this.extraAvoidedKg) * 10) / 10,
      },
      suppressed: false,
    };
  }

  async getVaultSeason(_cell: string): Promise<SeasonStatus> {
    return {
      id: 'winter-demo',
      name: 'Winter Clean-Air Season (Demo)',
      start: '2026-11-01',
      end: '2027-02-28',
      weekGoal: {
        title: '100,000 ug community indoor & commute savings',
        progress: 0.74,
      },
      milestones: [
        { at: 100000, label: 'School Gate No-Idling Pledge', reached: true },
        { at: 250000, label: '15 Clean Rooms Verified', reached: true },
        { at: 500000, label: 'Zero Leaf-Burning Ward Banner', reached: false },
      ],
    };
  }

  async getVaultLeaderboard(_cell: string): Promise<LeaderboardEntry[]> {
    return [
      { society: 'Greenwood Residency', savedUg: Math.round(48200 + this.extraSavedUg), rank: 1 },
      { society: 'Banyan Court Co-op', savedUg: 43910, rank: 2 },
      { society: 'Silver Oak Enclave', savedUg: 39400, rank: 3 },
      { society: 'Lotus Park Society', savedUg: 31850, rank: 4 },
      { society: 'Deccan Terrace Co-op', savedUg: 28120, rank: 5 },
    ];
  }

  async joinSociety(code: string) {
    const clean = code.trim().toUpperCase();
    return { society: SOCIETY_CODES[clean] ?? `Community ${clean || 'Demo'}` };
  }

  async reportSwarm(input: SwarmReportInput) {
    this.swarmExtra.unshift({
      cell: input.cell,
      category: input.category,
      reports: 1,
      updatedAt: new Date().toISOString(),
      verified: false,
    });
    return { accepted: true };
  }

  async getSwarmCells(centerCell: string): Promise<SwarmCell[]> {
    const ring = getNeighborhoodRingCells(centerCell, 2);
    const seeded: SwarmCell[] = [
      { cell: ring[1] ?? centerCell, category: 'burning', reports: 4, updatedAt: '18m ago', verified: true },
      { cell: ring[3] ?? centerCell, category: 'vehicle', reports: 7, updatedAt: '32m ago', verified: true },
      { cell: ring[5] ?? centerCell, category: 'dust', reports: 3, updatedAt: '1h ago', verified: false },
    ];
    return [...this.swarmExtra, ...seeded];
  }

  async getDemoScenarios(): Promise<AirSnapshot[]> {
    return (['fresh', 'fair', 'hazy', 'smog', 'severe'] as Band[]).map((b) => buildScenarioSnapshot(b));
  }
}
