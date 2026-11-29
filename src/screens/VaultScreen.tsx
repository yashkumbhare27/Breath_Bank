import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Camera, FileText, Flag, ShieldCheck, CheckCircle2, UserPlus, Info, Upload, AlertTriangle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { auditedApiCall, getLiveVaultApi } from '../core/api/client';
import type { LeaderboardEntry, SeasonStatus, SwarmCell, VaultSummary } from '../core/api/types';
import { computeTotalSavedFromLedger } from '../core/budget/ledgerMath';
import { HexMapCanvas } from '../components/HexMapCanvas';
import { SeasonTrack, VaultCounter } from '../components/VaultCounter';

function VaultEmptyState({ onStartSetup }: { onStartSetup: () => void }) {
  return (
    <section aria-label="Vault empty state" className="panel-surface rounded-xl p-8 text-center space-y-4">
      <UserPlus className="w-8 h-8 mx-auto text-[var(--bb-accent)]" aria-hidden="true" />
      <h1 className="font-display text-xl font-bold text-[var(--bb-ink)]">
        Set up your location to open your Clean-Air Vault
      </h1>
      <p className="text-sm text-[var(--bb-muted)] max-w-md mx-auto">
        Add your neighborhood and family members to track personal clean-air savings or join a neighborhood vault.
      </p>
      <button
        type="button"
        onClick={onStartSetup}
        className="min-h-[40px] px-5 rounded-lg font-semibold text-xs"
        style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
      >
        Start household setup
      </button>
    </section>
  );
}

function buildNoticeDraftPayload(params: {
  kind: 'society_notice' | 'ward_complaint';
  neighborhood: string;
  h3Cell: string;
  societyLabel: string;
  reportCat: SwarmCell['category'];
  pmLine: string;
  seasonSavedUg: number;
}) {
  const todayLabel = new Date().toLocaleDateString();
  if (params.kind === 'ward_complaint') {
    return {
      kind: 'ward_complaint' as const,
      title: `Local ${params.reportCat} smoke report (${params.neighborhood})`,
      recipient: `${params.neighborhood} Local Municipal Ward Office`,
      body: `Date: ${todayLabel}\nTo the Municipal Ward Environment Officer (${params.neighborhood}),\n\nResidents in coarse area ${params.h3Cell} (${params.neighborhood}) observed local ${params.reportCat} smoke during ${params.pmLine}. Please inspect nearby burning or exhaust sources.\n\nPrepared locally in BreathBank (coarse cell only, no photo uploaded).`,
    };
  }
  return {
    kind: 'society_notice' as const,
    title: `${params.societyLabel} clean-air action note`,
    recipient: params.societyLabel,
    body: `Date: ${todayLabel}\nDear ${params.societyLabel} Members,\n\nWe are tracking our clean-air savings (${params.seasonSavedUg} ug recorded so far) in ${params.neighborhood}. Please keep engine idling off near gates and avoid outdoor burning.\n\nWarm regards,\n${params.neighborhood} Household Member`,
  };
}

interface SocietyLeaderboardCardProps {
  hasCommunityBackend: boolean;
  joinedSociety: string;
  leaderboard: LeaderboardEntry[];
  societyCode: string;
  onSocietyCodeChange: (val: string) => void;
  onJoinSociety: (e: React.FormEvent) => void;
}

const SocietyLeaderboardCard: React.FC<SocietyLeaderboardCardProps> = ({
  hasCommunityBackend,
  joinedSociety,
  leaderboard,
  societyCode,
  onSocietyCodeChange,
  onJoinSociety,
}) => {
  if (!hasCommunityBackend) {
    return (
      <div className="panel-surface rounded-xl p-5 space-y-2">
        <h2 className="font-display text-sm font-bold text-[var(--bb-ink)] flex items-center gap-2">
          <Award className="w-4 h-4 text-[var(--bb-accent)]" aria-hidden="true" />
          <span>Community Vault Locked (Personal Mode)</span>
        </h2>
        <p className="text-xs text-[var(--bb-muted)] leading-relaxed">
          Neighborhood leaderboards and pooled H3 cell totals only appear when connected to a community server (
          <code className="font-mono-num">VITE_API_BASE_URL</code>) with enough participating households.
        </p>
      </div>
    );
  }

  return (
    <div className="panel-surface rounded-xl p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-sm font-bold text-[var(--bb-ink)] flex items-center gap-2">
          <Award className="w-4 h-4 text-[var(--bb-accent)]" aria-hidden="true" />
          <span>Society Ranking {joinedSociety ? `(${joinedSociety})` : ''}</span>
        </h2>
        <span className="text-xs text-[var(--bb-muted)]">Coarse societies</span>
      </div>

      {leaderboard.length === 0 ? (
        <p className="text-xs text-[var(--bb-muted)] py-3">
          No qualifying community societies yet (requires minimum anonymized threshold).
        </p>
      ) : (
        <table className="w-full text-xs border-collapse">
          <tbody className="divide-y divide-[var(--bb-border)]">
            {leaderboard.map((row) => (
              <tr key={row.rank}>
                <td className="py-2 font-mono-num text-[var(--bb-muted)] w-8">#{row.rank}</td>
                <td className="py-2 font-medium text-[var(--bb-ink)]">{row.society}</td>
                <td className="py-2 text-right font-mono-num font-bold text-[var(--bb-saved)]">
                  {row.savedUg.toLocaleString()} ug
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <form onSubmit={onJoinSociety} className="flex gap-2 pt-2 border-t border-[var(--bb-border)]">
        <input
          type="text"
          value={societyCode}
          onChange={(e) => onSocietyCodeChange(e.target.value)}
          placeholder="Enter society invite code"
          aria-label="Society invite code"
          className="flex-1 min-h-[38px] px-3 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] text-xs text-[var(--bb-ink)]"
        />
        <button
          type="submit"
          className="min-h-[38px] px-4 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-surface)] text-xs font-semibold text-[var(--bb-ink)]"
        >
          Join
        </button>
      </form>
    </div>
  );
};

export const VaultScreen: React.FC = () => {
  const demoMode = useAppStore((s) => s.demoMode);
  const household = useAppStore((s) => s.household);
  const snapshot = useAppStore((s) => s.snapshot);
  const dailyLedgers = useAppStore((s) => s.dailyLedgers);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const recordPrivacyLog = useAppStore((s) => s.recordPrivacyLog);
  const pledges = useAppStore((s) => s.pledges);
  const togglePledge = useAppStore((s) => s.togglePledge);
  const setOutboxOpen = useAppStore((s) => s.setOutboxOpen);
  const outboxDrafts = useAppStore((s) => s.outboxDrafts);
  const addOutboxDraft = useAppStore((s) => s.addOutboxDraft);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);

  const [communitySummary, setCommunitySummary] = useState<VaultSummary | null>(null);
  const [season, setSeason] = useState<SeasonStatus | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [swarmCells, setSwarmCells] = useState<SwarmCell[]>([]);
  const [airGrid, setAirGrid] = useState<{ cell: string; pm25: number }[]>([]);
  const [loadingCommunity, setLoadingCommunity] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);

  const [societyCode, setSocietyCode] = useState('');
  const [joinedSociety, setJoinedSociety] = useState(household?.societyName || '');

  const [reportOpen, setReportOpen] = useState(false);
  const [reportCat, setReportCat] = useState<SwarmCell['category']>('burning');
  const [reportPhotoUrl, setReportPhotoUrl] = useState<string | null>(null);
  const [reportSent, setReportSent] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const liveVaultApi = getLiveVaultApi();
  const hasCommunityBackend = Boolean(liveVaultApi) || demoMode;
  const isOffline = settings.offlineSimulated || (typeof navigator !== 'undefined' && !navigator.onLine);

  useEffect(() => {
    setJoinedSociety(household?.societyName || '');
  }, [household?.societyName]);

  useEffect(() => {
    return () => {
      if (reportPhotoUrl) URL.revokeObjectURL(reportPhotoUrl);
    };
  }, [reportPhotoUrl]);

  const personalTotals = useMemo(
    () => computeTotalSavedFromLedger(dailyLedgers),
    [dailyLedgers]
  );

  const personalSummary: VaultSummary | null = useMemo(() => {
    if (!household) return null;
    return {
      scope: household.h3Cell,
      mode: 'personal',
      suppressed: false,
      day: {
        savedUg: personalTotals.todaySavedUg,
        avoidedKgCo2e: personalTotals.todayCo2eKg,
        households: 1,
      },
      season: {
        savedUg: personalTotals.seasonSavedUg,
        avoidedKgCo2e: personalTotals.seasonCo2eKg,
      },
    };
  }, [household, personalTotals]);

  useEffect(() => {
    if (!household || !hasCommunityBackend) {
      setCommunitySummary(null);
      setSeason(null);
      setLeaderboard([]);
      setSwarmCells([]);
      setAirGrid([]);
      return;
    }

    let cancelled = false;
    async function load() {
      setLoadingCommunity(true);
      setCommunityError(null);
      try {
        const api = demoMode
          ? new (await import('../demo/MockApi')).MockApi()
          : getLiveVaultApi()!;

        const [sum, sea, lb, sw, grid] = await Promise.all([
          auditedApiCall({
            destination: demoMode ? 'Demo Vault Store' : '/api/v1/vault/summary',
            purpose: 'Fetch coarse H3 neighborhood pooled savings',
            payload: { cell: household!.h3Cell },
            allowedKeys: ['cell'],
            route: demoMode ? 'local-mock' : 'live-api',
            recordLog: recordPrivacyLog,
            fn: () => api.getVaultSummary(household!.h3Cell),
          }),
          api.getVaultSeason(household!.h3Cell),
          api.getVaultLeaderboard(household!.h3Cell),
          api.getSwarmCells(household!.h3Cell),
          api.getAirGrid(household!.h3Cell),
        ]);
        if (!cancelled) {
          setCommunitySummary({ ...sum, mode: demoMode ? 'demo' : 'community' });
          setSeason(sea);
          setLeaderboard(lb);
          setSwarmCells(sw);
          setAirGrid(grid);
        }
      } catch (err) {
        if (!cancelled) {
          setCommunityError(
            err instanceof Error ? err.message : 'Unable to reach community vault backend.'
          );
        }
      } finally {
        if (!cancelled) setLoadingCommunity(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [household, hasCommunityBackend, demoMode, recordPrivacyLog]);

  if (!household) {
    return <VaultEmptyState onStartSetup={() => setOnboardingOpen(true)} />;
  }

  const handleJoinSociety = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!societyCode.trim() || !hasCommunityBackend) return;
    try {
      const api = demoMode
        ? new (await import('../demo/MockApi')).MockApi()
        : getLiveVaultApi()!;
      const res = await auditedApiCall({
        destination: demoMode ? 'Demo Society Store' : '/api/v1/societies/join',
        purpose: 'Join neighborhood society by code',
        payload: { code: societyCode.trim() },
        allowedKeys: ['code'],
        route: demoMode ? 'local-mock' : 'live-api',
        recordLog: recordPrivacyLog,
        fn: () => api.joinSociety(societyCode.trim()),
      });
      setJoinedSociety(res.society);
      setSocietyCode('');
    } catch (err) {
      setCommunityError(err instanceof Error ? err.message : 'Unable to join society.');
    }
  };

  const handleSendReport = async () => {
    if (!hasCommunityBackend) return;
    const api = demoMode
      ? new (await import('../demo/MockApi')).MockApi()
      : getLiveVaultApi()!;
    const payload = {
      cell: household.h3Cell,
      category: reportCat,
      confidence: 1.0,
      timeBucket: new Date().toISOString().slice(0, 13) + ':00Z',
    };
    await auditedApiCall({
      destination: demoMode ? 'Demo Swarm Store' : '/api/v1/swarm/report',
      purpose: 'Submit anonymized haze report (zero photo uploaded)',
      payload,
      allowedKeys: ['cell', 'category', 'confidence', 'timeBucket'],
      route: demoMode ? 'local-mock' : 'live-api',
      recordLog: recordPrivacyLog,
      fn: () => api.reportSwarm(payload),
    });
    const updated = await api.getSwarmCells(household.h3Cell);
    setSwarmCells(updated);
    setReportSent(true);
  };

  const handleDraftNotice = (kind: 'society_notice' | 'ward_complaint') => {
    const societyLabel = joinedSociety || household.societyName || 'Neighborhood Association';
    const pmLine = snapshot
      ? `ambient PM2.5 of ${snapshot.current.pm25} ug/m3`
      : 'local hazy conditions';

    addOutboxDraft(
      buildNoticeDraftPayload({
        kind,
        neighborhood: household.neighborhood,
        h3Cell: household.h3Cell,
        societyLabel,
        reportCat,
        pmLine,
        seasonSavedUg: personalTotals.seasonSavedUg,
      })
    );
    setOutboxOpen(true);
  };

  const activeSummary = hasCommunityBackend ? communitySummary : personalSummary;

  return (
    <section aria-label="Neighborhood Vault" className="space-y-6">
      <div className="flex items-end justify-between gap-4 border-b border-[var(--bb-border)] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--bb-ink)] tracking-tight">
            {hasCommunityBackend ? 'Neighborhood Community Vault' : 'Personal Clean-Air Vault'}
          </h1>
          <p className="text-sm text-[var(--bb-muted)] mt-1">
            {hasCommunityBackend
              ? 'Coarsened H3 spatial air monitoring, pooled community savings, and local society milestones.'
              : 'Personal cumulative clean-air savings from your device ledger and local action pledges.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setReportOpen((o) => !o);
              setReportSent(false);
            }}
            className="min-h-[38px] px-4 rounded-lg font-semibold text-xs inline-flex items-center gap-2 whitespace-nowrap"
            style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Log haze observation</span>
          </button>

          <button
            type="button"
            onClick={() => setOutboxOpen(true)}
            className="min-h-[38px] px-4 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-surface)] font-semibold text-xs inline-flex items-center gap-2 text-[var(--bb-ink)] whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-[var(--bb-accent)]" aria-hidden="true" />
            <span>Outbox ({outboxDrafts.length})</span>
          </button>
        </div>
      </div>

      {communityError && (
        <div className="panel-surface rounded-xl p-4 border border-[var(--bb-over)] flex items-center gap-2 text-xs text-[var(--bb-over)]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{communityError}</span>
        </div>
      )}

      {/* Top Row: Counter + Season/Personal Card */}
      <div className="grid grid-cols-12 gap-6 items-stretch">
        <div className="col-span-5 flex flex-col">
          {loadingCommunity && (
            <div className="panel-surface rounded-xl p-5 text-xs text-[var(--bb-muted)]">
              Loading community totals…
            </div>
          )}
          {!loadingCommunity && activeSummary && <VaultCounter summary={activeSummary} />}
        </div>

        <div className="col-span-7 flex flex-col">
          {hasCommunityBackend && season ? (
            <SeasonTrack season={season} />
          ) : (
            <div className="panel-surface rounded-xl p-5 flex flex-col justify-between space-y-3 h-full">
              <div className="flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[var(--bb-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-sm font-bold text-[var(--bb-ink)]">
                    Personal Mode Active
                  </h2>
                  <p className="text-xs text-[var(--bb-muted)] mt-1 leading-relaxed">
                    No neighborhood vault server is connected (<code className="font-mono-num">VITE_API_BASE_URL</code> unset). Your season counter above reflects 100% real micrograms saved from your stored device ledger, with zero simulated neighbor totals or rankings.
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-[var(--bb-border)] text-xs text-[var(--bb-muted)]">
                To join a pooled community vault later, connect a backend URL and opt in below so only coarse H3 cell totals are shared.
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Split: Map + Reporting (7 cols) / Leaderboard or Personal Pledges (5 cols) */}
      <div className="grid grid-cols-12 gap-6 items-start">
        <div className="col-span-7 space-y-5">
          <HexMapCanvas
            centerCell={household.h3Cell}
            neighborhood={household.neighborhood}
            hourly={snapshot?.hourly ?? []}
            airGrid={airGrid}
            swarmCells={swarmCells}
            offline={isOffline}
            earthViewEnabled={settings.earthViewEnabled}
            preferredProvider={settings.preferredMapProvider}
          />

          {reportOpen && (
            <div className="panel-surface rounded-xl p-5 space-y-3">
              <h2 className="font-display text-sm font-bold text-[var(--bb-ink)]">
                Log neighborhood haze observation
              </h2>
              <p className="text-xs text-[var(--bb-muted)]">
                Any optional reference photo stays on your device only. Tag the source you observe and either draft a ward note or submit anonymously if connected to a community server.
              </p>

              <div className="grid grid-cols-4 gap-2">
                {(['burning', 'vehicle', 'dust', 'haze'] as SwarmCell['category'][]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setReportCat(cat);
                      setReportSent(false);
                    }}
                    className="min-h-[38px] rounded-lg text-xs font-mono-num capitalize border border-[var(--bb-border)]"
                    style={{
                      backgroundColor: reportCat === cat ? 'var(--bb-accent)' : 'transparent',
                      color: reportCat === cat ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (reportPhotoUrl) URL.revokeObjectURL(reportPhotoUrl);
                      setReportPhotoUrl(URL.createObjectURL(f));
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="min-h-[36px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-medium inline-flex items-center gap-1.5 text-[var(--bb-ink)]"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{reportPhotoUrl ? 'Change local photo' : 'Attach local photo (optional)'}</span>
                </button>
                {reportPhotoUrl && (
                  <img
                    src={reportPhotoUrl}
                    alt="Selected local haze reference"
                    className="h-12 w-16 object-cover rounded border border-[var(--bb-border)]"
                  />
                )}
              </div>

              <pre className="text-xs font-mono-num p-3 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] text-[var(--bb-ink)] overflow-x-auto">
                {JSON.stringify(
                  {
                    cell: household.h3Cell,
                    category: reportCat,
                    source: 'user_observation',
                    timeBucket: new Date().toISOString().slice(0, 13) + ':00Z',
                  },
                  null,
                  2
                )}
              </pre>

              <div className="flex gap-2.5">
                {hasCommunityBackend && (
                  <button
                    type="button"
                    onClick={handleSendReport}
                    className="flex-1 min-h-[40px] rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5"
                    style={{ backgroundColor: 'var(--bb-saved)', color: '#FFFFFF' }}
                  >
                    {reportSent ? <CheckCircle2 className="w-4 h-4" /> : <Flag className="w-4 h-4" />}
                    <span>{reportSent ? 'Sent anonymously' : 'Confirm & send'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDraftNotice('ward_complaint')}
                  className="flex-1 min-h-[40px] px-4 rounded-lg border border-[var(--bb-border)] text-xs font-semibold text-[var(--bb-ink)]"
                >
                  Draft ward note in Outbox
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="col-span-5 space-y-5">
          <SocietyLeaderboardCard
            hasCommunityBackend={hasCommunityBackend}
            joinedSociety={joinedSociety}
            leaderboard={leaderboard}
            societyCode={societyCode}
            onSocietyCodeChange={setSocietyCode}
            onJoinSociety={handleJoinSociety}
          />

          {/* Clean-Air Pledges */}
          <div className="panel-surface rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[var(--bb-ink)]">Clean-Air Pledges</h2>
              <button
                type="button"
                onClick={() => handleDraftNotice('society_notice')}
                className="text-xs font-semibold text-[var(--bb-accent)] hover:underline underline-offset-4"
              >
                Draft society notice
              </button>
            </div>
            <div className="divide-y divide-[var(--bb-border)]">
              {pledges.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-xs py-2.5">
                  <div>
                    <p className="font-medium text-[var(--bb-ink)]">{p.label}</p>
                    <p className="text-[11px] text-[var(--bb-muted)]">
                      {p.backedBySavings ? 'Verified by logged savings' : 'Log a related habit to verify'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={p.active}
                    onClick={() => togglePledge(p.id)}
                    className="min-h-[34px] px-3 rounded-lg font-mono-num font-semibold border border-[var(--bb-border)] shrink-0"
                    style={{
                      backgroundColor: p.active ? 'var(--bb-saved)' : 'transparent',
                      color: p.active ? '#FFFFFF' : 'var(--bb-ink)',
                    }}
                  >
                    {p.active ? 'Pledged' : 'Join'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Aggregate Opt-in */}
          <div className="panel-surface rounded-xl p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--bb-ink)] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[var(--bb-saved)] shrink-0" aria-hidden="true" />
                <span>Share anonymous daily aggregate</span>
              </p>
              <p className="text-[11px] text-[var(--bb-muted)] mt-0.5">
                Off by default. Sends only coarse cell ID + ug saved when connected.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.vaultSharingOptIn}
              onClick={() => updateSettings({ vaultSharingOptIn: !settings.vaultSharingOptIn })}
              className="min-h-[36px] px-3 rounded-lg font-mono-num text-xs font-semibold border border-[var(--bb-border)] shrink-0"
              style={{
                backgroundColor: settings.vaultSharingOptIn ? 'var(--bb-saved)' : 'transparent',
                color: settings.vaultSharingOptIn ? '#FFFFFF' : 'var(--bb-ink)',
              }}
            >
              {settings.vaultSharingOptIn ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
