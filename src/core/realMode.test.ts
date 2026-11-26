// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { useAppStore, DEFAULT_SETTINGS } from '../store/useAppStore';
import { formatSnapshotAge } from './air/provider';
import { DEFAULT_PLAN_BLOCKS } from './budget/ledgerMath';
import { TodayScreen } from '../screens/TodayScreen';
import { LedgerScreen } from '../screens/LedgerScreen';
import { PlanScreen } from '../screens/PlanScreen';
import { VaultScreen } from '../screens/VaultScreen';
import { YouScreen } from '../screens/YouScreen';
import type { AirSnapshot, HouseholdProfile } from './api/types';

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'demo' || entry.name === 'node_modules') continue;
      results.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|css|json)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Real Mode audit, empty states, and offline resilience', () => {
  beforeEach(() => {
    cleanup();
    useAppStore.setState({
      hydrated: true,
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
      settings: DEFAULT_SETTINGS,
      privacyLog: [],
      chatHistory: [],
    });
  });

  it('contains zero preset demo member names anywhere in src/ outside src/demo/', () => {
    const forbidden = ['Ma' + 'ya', 'Gran' + 'dpa', 'Pri' + 'ya', 'Aa' + 'rav'];
    const regex = new RegExp(`\\b(${forbidden.join('|')})\\b`, 'i');
    const srcRoot = path.resolve(process.cwd(), 'src');
    const files = collectSourceFiles(srcRoot);
    const hits: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      if (regex.test(content)) {
        hits.push(path.relative(process.cwd(), file));
      }
    }
    expect(hits).toEqual([]);
  });

  it('renders honest empty states on all primary screens with an empty database', () => {
    render(React.createElement(TodayScreen));
    expect(screen.getByText(/Set up your location and household/i)).toBeTruthy();
    cleanup();

    render(React.createElement(LedgerScreen));
    expect(screen.getByText(/No household ledger yet/i)).toBeTruthy();
    cleanup();

    render(React.createElement(PlanScreen));
    expect(screen.getByText(/Set up household to plan your day/i)).toBeTruthy();
    cleanup();

    render(React.createElement(VaultScreen));
    expect(screen.getByText(/Set up your location to open your Clean-Air Vault/i)).toBeTruthy();
    cleanup();

    render(React.createElement(YouScreen));
    expect(screen.getByText(/No household members configured yet/i)).toBeTruthy();
  });

  it('formats offline snapshot age truthfully and shows offline-empty state without cache', () => {
    const oldTime = new Date(Date.now() - 25 * 60_000).toISOString();
    expect(formatSnapshotAge(oldTime)).toBe('Updated 25 min ago');

    const hh: HouseholdProfile = {
      id: 'hh-off',
      neighborhood: 'Northside Ward',
      coarseLat: 37.77,
      coarseLon: -122.42,
      h3Cell: '872830828ffffff',
      homeType: 'apartment',
      roomVolumeM3: 45,
      cookingFuel: 'induction',
      purifierStatus: 'none',
      purifierCadrM3h: 0,
      members: [
        {
          id: 'm-1',
          name: 'Alex',
          ageYears: 29,
          ageGroup: 'adult',
          roleLabel: 'Adult',
          conditions: [],
          commuteMode: 'walk',
          commuteKm: 2,
          outdoorHabits: ['errands'],
          avatarEmoji: '🧑',
        },
      ],
    };

    // Offline without cache -> honest unavailable state
    useAppStore.setState({
      household: hh,
      selectedMemberId: 'm-1',
      snapshot: null,
      airStatus: 'offline-empty',
      airError: 'Offline with no cached snapshot.',
    });

    render(React.createElement(TodayScreen));
    expect(screen.getByText(/Live air data unavailable for Northside Ward/i)).toBeTruthy();
    expect(screen.getByText(/Offline with no cached snapshot\./i)).toBeTruthy();
    cleanup();

    // Offline with cached snapshot -> shows cached reading and real age
    const cachedSnap: AirSnapshot = {
      fetchedAt: oldTime,
      source: 'cache',
      providerLabel: 'Cached offline snapshot',
      cell: hh.h3Cell,
      current: {
        t: oldTime,
        pm25: 42,
        pm10: 64,
        no2: 18,
        o3: 35,
        co: 0.4,
        usAqi: 117,
        wind: 2.1,
        blh: 480,
      },
      hourly: Array.from({ length: 24 }, (_, idx) => ({
        t: new Date(Date.now() + idx * 3600_000).toISOString(),
        pm25: 42,
        pm10: 64,
        no2: 18,
        o3: 35,
        co: 0.4,
        usAqi: 117,
        wind: 2.1,
        blh: 480,
      })),
    };

    useAppStore.setState({
      household: hh,
      selectedMemberId: 'm-1',
      snapshot: cachedSnap,
      airStatus: 'offline-cache',
      airError: null,
    });

    render(React.createElement(TodayScreen));
    expect(screen.getByText(/Updated 25 min ago/i)).toBeTruthy();
  });
});
