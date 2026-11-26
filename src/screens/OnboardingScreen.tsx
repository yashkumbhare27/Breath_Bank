import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Check,
  LocateFixed,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  createAirProvider,
  detectBrowserCoarseLocation,
} from '../core/air/provider';
import { detectOnDeviceAi } from '../core/ai/onDevice';
import type {
  AgeGroup,
  CommuteMode,
  CookingFuel,
  GeoLocationResult,
  HealthCondition,
  HomeType,
  MemberProfile,
  OutdoorHabit,
  PurifierStatus,
} from '../core/api/types';
import { BreathRing } from '../components/BreathRing';
import { computeAllowance } from '../core/impact/models';

function ageGroupFromYears(age: number): AgeGroup {
  if (age <= 5) return 'child_0_5';
  if (age <= 12) return 'child_6_12';
  if (age <= 17) return 'teen';
  if (age >= 65) return 'senior';
  return 'adult';
}

export const OnboardingScreen: React.FC = () => {
  const open = useAppStore((s) => s.onboardingOpen);
  const setOpen = useAppStore((s) => s.setOnboardingOpen);
  const household = useAppStore((s) => s.household);
  const updateHousehold = useAppStore((s) => s.updateHousehold);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const enterDemoMode = useAppStore((s) => s.enterDemoMode);

  const [step, setStep] = useState(1);
  const [aiStatus, setAiStatus] = useState('Checking browser AI capability…');

  // Step 2: Real Location state
  const [locQuery, setLocQuery] = useState('');
  const [locResults, setLocResults] = useState<GeoLocationResult[]>([]);
  const [locSearching, setLocSearching] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [selectedLoc, setSelectedLoc] = useState<GeoLocationResult | null>(
    household
      ? {
          name: household.neighborhood,
          lat: household.coarseLat,
          lon: household.coarseLon,
          h3Cell: household.h3Cell,
        }
      : null
  );
  const [societyName, setSocietyName] = useState(household?.societyName ?? '');

  // Step 3: Household Members builder
  const [draftMembers, setDraftMembers] = useState<MemberProfile[]>(household?.members ?? []);
  const [mName, setMName] = useState('');
  const [mAge, setMAge] = useState(32);
  const [mConditions, setMConditions] = useState<HealthCondition[]>([]);
  const [mCommute, setMCommute] = useState<CommuteMode>('metro');
  const [mCommuteKm, setMCommuteKm] = useState(6);
  const [mCommuteHour, setMCommuteHour] = useState(8);
  const [mHabits, setMHabits] = useState<OutdoorHabit[]>(['errands']);

  // Step 4: Home environment
  const [homeType, setHomeType] = useState<HomeType>(household?.homeType ?? 'apartment');
  const [roomVolumeM3, setRoomVolumeM3] = useState<number>(household?.roomVolumeM3 ?? 48);
  const [fuel, setFuel] = useState<CookingFuel>(household?.cookingFuel ?? 'lpg');
  const [purifier, setPurifier] = useState<PurifierStatus>(household?.purifierStatus ?? 'none');
  const [cadr, setCadr] = useState<number>(household?.purifierCadrM3h ?? 220);

  useEffect(() => {
    if (!open) return;
    if (household) {
      setSelectedLoc({
        name: household.neighborhood,
        lat: household.coarseLat,
        lon: household.coarseLon,
        h3Cell: household.h3Cell,
      });
      setSocietyName(household.societyName ?? '');
      setDraftMembers(household.members);
      setHomeType(household.homeType);
      setRoomVolumeM3(household.roomVolumeM3);
      setFuel(household.cookingFuel);
      setPurifier(household.purifierStatus);
      setCadr(household.purifierCadrM3h);
    } else {
      setSelectedLoc(null);
      setSocietyName('');
      setDraftMembers([]);
    }
  }, [open, household]);

  useEffect(() => {
    if (open && step === 5) {
      detectOnDeviceAi().then((res) => setAiStatus(res.statusLabel));
    }
  }, [open, step]);

  const handleUseBrowserGeo = async () => {
    setLocSearching(true);
    setLocError(null);
    try {
      const geo = await detectBrowserCoarseLocation();
      setSelectedLoc(geo);
    } catch (err) {
      setLocError(
        err instanceof Error
          ? err.message
          : 'Could not read browser location. Search your city or neighborhood below.'
      );
    } finally {
      setLocSearching(false);
    }
  };

  const handleSearchLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (locQuery.trim().length < 2) return;
    setLocSearching(true);
    setLocError(null);
    try {
      const provider = createAirProvider();
      const results = await provider.searchLocations(locQuery.trim());
      setLocResults(results);
      if (results.length === 0) {
        setLocError('No matching neighborhood found. Try a nearby city or district name.');
      }
    } catch (err) {
      setLocError(err instanceof Error ? err.message : 'Location search failed.');
    } finally {
      setLocSearching(false);
    }
  };

  const handleAddDraftMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mName.trim() || draftMembers.length >= 6) return;
    const ageNum = Math.max(1, Math.min(110, Number(mAge) || 30));
    const ageGroup = ageGroupFromYears(ageNum);
    const member: MemberProfile = {
      id: `m-${Date.now()}-${draftMembers.length}`,
      name: mName.trim(),
      ageYears: ageNum,
      ageGroup,
      roleLabel: `${ageNum}y · ${mCommute.replace('_', ' ')}`,
      conditions: mConditions,
      commuteMode: mCommute,
      commuteKm: Math.max(0, Number(mCommuteKm) || 0),
      commuteStartHour: mCommuteHour,
      outdoorHabits: mHabits,
      avatarEmoji: '👤',
    };
    setDraftMembers((prev) => [...prev, member]);
    setMName('');
    setMConditions([]);
  };

  const handleEnableReminders = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      updateSettings({ remindersEnabled: true });
    }
  };

  const finishSetup = () => {
    if (!selectedLoc || draftMembers.length === 0) return;
    updateHousehold({
      id: household?.id ?? `hh-${Date.now()}`,
      neighborhood: selectedLoc.name,
      coarseLat: selectedLoc.lat,
      coarseLon: selectedLoc.lon,
      h3Cell: selectedLoc.h3Cell,
      homeType,
      roomVolumeM3,
      cookingFuel: fuel,
      purifierStatus: purifier,
      purifierCadrM3h: purifier === 'have_one' ? cadr : 0,
      societyName: societyName.trim() || undefined,
      members: draftMembers,
    });
    setOpen(false);
    setStep(1);
  };

  const canProceedStep =
    step === 1
      ? true
      : step === 2
        ? Boolean(selectedLoc)
        : step === 3
          ? draftMembers.length > 0
          : true;

  const primaryMember = draftMembers[0];
  const allowanceUg = primaryMember ? computeAllowance(primaryMember).allowanceUg : 0;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-title"
        >
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="panel-surface w-full max-w-xl max-h-[88vh] rounded-xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--bb-border)] flex items-center justify-between gap-4">
              <div className="flex-1">
                <span className="font-mono-num text-xs text-[var(--bb-muted)]">
                  Step {step} of 6 · Household Setup
                </span>
                <div className="mt-2 h-1.5 rounded-xs bg-[var(--bb-receipt)] overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{ width: `${(step / 6) * 100}%`, backgroundColor: 'var(--bb-accent)' }}
                  />
                </div>
              </div>
              {household && household.members.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close setup"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto scroll-area p-6 space-y-4">
              {step === 1 && (
                <div className="space-y-4">
                  <h2 id="onboarding-title" className="font-display text-xl font-bold text-[var(--bb-ink)]">
                    Privacy Promise
                  </h2>
                  <div className="panel-recessed rounded-xl p-5 space-y-2">
                    <div className="flex items-center gap-2 text-[var(--bb-saved)] font-bold text-xs font-mono-num">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Local-First Architecture</span>
                    </div>
                    <p className="text-sm font-semibold text-[var(--bb-ink)]">
                      Your health details and family names never leave this device.
                    </p>
                    <p className="text-xs text-[var(--bb-muted)] leading-relaxed">
                      Every allowance and daily balance is computed locally using live outdoor air readings for your coarse neighborhood area (rounded to ~1 km). Nothing is shared unless you opt in.
                    </p>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div>
                    <h2 id="onboarding-title" className="font-display text-xl font-bold text-[var(--bb-ink)]">
                      Your location
                    </h2>
                    <p className="text-xs text-[var(--bb-muted)] mt-1">
                      Only coarse 2-decimal coordinates and an H3 cell are kept to fetch live Open-Meteo air data.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleUseBrowserGeo()}
                    disabled={locSearching}
                    className="w-full min-h-[42px] px-4 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-semibold text-[var(--bb-ink)] inline-flex items-center justify-center gap-2 hover:opacity-90"
                  >
                    <LocateFixed className="w-4 h-4 text-[var(--bb-accent)]" />
                    <span>{locSearching ? 'Locating…' : 'Use browser geolocation (coarsened)'}</span>
                  </button>

                  <form onSubmit={(e) => void handleSearchLocation(e)} className="flex gap-2">
                    <input
                      type="text"
                      value={locQuery}
                      onChange={(e) => setLocQuery(e.target.value)}
                      placeholder="Search city or neighborhood (e.g. Seattle, Pune, London)"
                      aria-label="Search neighborhood"
                      className="flex-1 min-h-[40px] px-3 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] text-xs text-[var(--bb-ink)]"
                    />
                    <button
                      type="submit"
                      disabled={locSearching || locQuery.trim().length < 2}
                      className="min-h-[40px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                      style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Search</span>
                    </button>
                  </form>

                  {locError && (
                    <p className="text-xs text-[var(--bb-over)]">{locError}</p>
                  )}

                  {locResults.length > 0 && (
                    <div className="space-y-1.5">
                      {locResults.map((loc) => (
                        <button
                          key={`${loc.h3Cell}-${loc.name}`}
                          type="button"
                          onClick={() => setSelectedLoc(loc)}
                          className="w-full min-h-[44px] px-4 rounded-lg border text-left flex items-center justify-between text-xs font-semibold"
                          style={{
                            borderColor: selectedLoc?.h3Cell === loc.h3Cell ? 'var(--bb-accent)' : 'var(--bb-border)',
                            backgroundColor: selectedLoc?.h3Cell === loc.h3Cell ? 'var(--bb-receipt)' : 'transparent',
                          }}
                        >
                          <span className="inline-flex items-center gap-2 text-[var(--bb-ink)]">
                            <MapPin className="w-4 h-4 text-[var(--bb-accent)]" />
                            <span>{loc.name}</span>
                          </span>
                          <span className="font-mono-num text-[var(--bb-muted)]">
                            {loc.lat}, {loc.lon}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {selectedLoc && (
                    <div className="panel-recessed rounded-lg p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[var(--bb-saved)]">Selected neighborhood</span>
                        <span className="font-mono-num text-[var(--bb-muted)]">
                          {selectedLoc.lat}, {selectedLoc.lon} · {selectedLoc.h3Cell.slice(0, 9)}
                        </span>
                      </div>
                      <p className="font-bold text-sm text-[var(--bb-ink)]">{selectedLoc.name}</p>
                      <input
                        type="text"
                        value={societyName}
                        onChange={(e) => setSocietyName(e.target.value)}
                        placeholder="Optional housing society or apartment name"
                        aria-label="Optional housing society name"
                        className="w-full min-h-[36px] px-3 rounded bg-[var(--bb-surface)] border border-[var(--bb-border)] text-xs text-[var(--bb-ink)]"
                      />
                    </div>
                  )}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div>
                    <h2 id="onboarding-title" className="font-display text-xl font-bold text-[var(--bb-ink)]">
                      Household members ({draftMembers.length}/6)
                    </h2>
                    <p className="text-xs text-[var(--bb-muted)] mt-1">
                      Add each person in your home to compute personalized clean-air allowances and daily schedules.
                    </p>
                  </div>

                  {draftMembers.length > 0 && (
                    <div className="divide-y divide-[var(--bb-border)] border-t border-b border-[var(--bb-border)]">
                      {draftMembers.map((m) => (
                        <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[var(--bb-ink)]">
                              {m.name} · {m.ageYears}y ({m.commuteMode.replace('_', ' ')}, {m.commuteKm} km)
                            </p>
                            <p className="text-[11px] text-[var(--bb-muted)]">
                              {m.conditions.length ? m.conditions.join(', ') : 'No listed conditions'} · Allowance:{' '}
                              <strong className="font-mono-num text-[var(--bb-accent)]">
                                {computeAllowance(m).allowanceUg} ug
                              </strong>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDraftMembers((prev) => prev.filter((x) => x.id !== m.id))}
                            aria-label={`Remove ${m.name}`}
                            className="p-2 text-[var(--bb-muted)] hover:text-[var(--bb-over)]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {draftMembers.length < 6 && (
                    <form onSubmit={handleAddDraftMember} className="panel-recessed rounded-xl p-4 space-y-3 text-xs">
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={mName}
                          onChange={(e) => setMName(e.target.value)}
                          placeholder="Name"
                          aria-label="Member name"
                          className="col-span-2 min-h-[38px] px-3 rounded-lg bg-[var(--bb-surface)] border border-[var(--bb-border)] text-[var(--bb-ink)]"
                        />
                        <input
                          type="number"
                          min={1}
                          max={110}
                          value={mAge}
                          onChange={(e) => setMAge(Number(e.target.value))}
                          placeholder="Age"
                          aria-label="Member age in years"
                          className="min-h-[38px] px-3 rounded-lg bg-[var(--bb-surface)] border border-[var(--bb-border)] text-[var(--bb-ink)] font-mono-num"
                        />
                      </div>

                      <div>
                        <span className="font-semibold text-[var(--bb-muted)] block mb-1">Sensitivities (optional)</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(['asthma', 'copd', 'heart', 'pregnancy', 'allergy'] as HealthCondition[]).map((c) => {
                            const has = mConditions.includes(c);
                            return (
                              <button
                                key={c}
                                type="button"
                                onClick={() =>
                                  setMConditions((prev) =>
                                    prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
                                  )
                                }
                                className="min-h-[30px] px-2.5 rounded-md capitalize border border-[var(--bb-border)]"
                                style={{
                                  backgroundColor: has ? 'var(--bb-accent)' : 'var(--bb-surface)',
                                  color: has ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                                }}
                              >
                                {c}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <label className="space-y-1">
                          <span className="text-[11px] text-[var(--bb-muted)] block">Commute mode</span>
                          <select
                            value={mCommute}
                            onChange={(e) => setMCommute(e.target.value as CommuteMode)}
                            className="w-full min-h-[36px] px-2 rounded-lg bg-[var(--bb-surface)] border border-[var(--bb-border)] text-[var(--bb-ink)]"
                          >
                            <option value="walk">Walk</option>
                            <option value="cycle">Cycle</option>
                            <option value="metro">Metro / Rail</option>
                            <option value="bus">Bus</option>
                            <option value="two_wheeler">Two-wheeler</option>
                            <option value="car">Car</option>
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-[var(--bb-muted)] block">One-way km</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={mCommuteKm}
                            onChange={(e) => setMCommuteKm(Number(e.target.value))}
                            className="w-full min-h-[36px] px-2 rounded-lg bg-[var(--bb-surface)] border border-[var(--bb-border)] text-[var(--bb-ink)] font-mono-num"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-[var(--bb-muted)] block">Commute hour</span>
                          <input
                            type="number"
                            min={5}
                            max={20}
                            value={mCommuteHour}
                            onChange={(e) => setMCommuteHour(Number(e.target.value))}
                            className="w-full min-h-[36px] px-2 rounded-lg bg-[var(--bb-surface)] border border-[var(--bb-border)] text-[var(--bb-ink)] font-mono-num"
                          />
                        </label>
                      </div>

                      <div>
                        <span className="font-semibold text-[var(--bb-muted)] block mb-1">Regular outdoor habits</span>
                        <div className="flex flex-wrap gap-1.5">
                          {([
                            { id: 'school_run', label: 'School trip' },
                            { id: 'exercise', label: 'Outdoor exercise' },
                            { id: 'errands', label: 'Daily errands' },
                          ] as { id: OutdoorHabit; label: string }[]).map((h) => {
                            const has = mHabits.includes(h.id);
                            return (
                              <button
                                key={h.id}
                                type="button"
                                onClick={() =>
                                  setMHabits((prev) =>
                                    prev.includes(h.id) ? prev.filter((x) => x !== h.id) : [...prev, h.id]
                                  )
                                }
                                className="min-h-[30px] px-2.5 rounded-md border border-[var(--bb-border)]"
                                style={{
                                  backgroundColor: has ? 'var(--bb-saved)' : 'var(--bb-surface)',
                                  color: has ? '#FFFFFF' : 'var(--bb-ink)',
                                }}
                              >
                                {h.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={!mName.trim()}
                        className="w-full min-h-[38px] rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                        style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add member to household</span>
                      </button>
                    </form>
                  )}
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4">
                  <h2 id="onboarding-title" className="font-display text-xl font-bold text-[var(--bb-ink)]">
                    Home & Indoor Air Setup
                  </h2>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="font-semibold text-[var(--bb-ink)] block mb-1.5">Home type</span>
                      <div className="grid grid-cols-2 gap-2">
                        {(['apartment', 'house'] as HomeType[]).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setHomeType(t)}
                            className="min-h-[38px] rounded-lg font-semibold capitalize border border-[var(--bb-border)]"
                            style={{
                              backgroundColor: homeType === t ? 'var(--bb-accent)' : 'var(--bb-receipt)',
                              color: homeType === t ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                            }}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="block">
                      <span className="font-semibold text-[var(--bb-ink)] block mb-1.5">
                        Main room volume (m3)
                      </span>
                      <input
                        type="number"
                        min={15}
                        max={250}
                        value={roomVolumeM3}
                        onChange={(e) => setRoomVolumeM3(Math.max(15, Number(e.target.value) || 48))}
                        className="w-full min-h-[38px] px-3 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] font-mono-num text-[var(--bb-ink)]"
                      />
                    </label>
                  </div>

                  <div>
                    <span className="text-xs font-semibold text-[var(--bb-ink)] block mb-1.5">Cooking fuel</span>
                    <div className="grid grid-cols-4 gap-2">
                      {(['lpg', 'induction', 'biomass', 'other'] as CookingFuel[]).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setFuel(f)}
                          className="min-h-[38px] rounded-lg text-xs font-semibold uppercase border border-[var(--bb-border)]"
                          style={{
                            backgroundColor: fuel === f ? 'var(--bb-accent)' : 'var(--bb-receipt)',
                            color: fuel === f ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                          }}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-semibold text-[var(--bb-ink)] block mb-1.5">Air purifier</span>
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        { id: 'none', label: 'None' },
                        { id: 'have_one', label: 'Have one' },
                        { id: 'plan_to_buy', label: 'Plan to buy' },
                      ] as { id: PurifierStatus; label: string }[]).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPurifier(p.id)}
                          className="min-h-[38px] rounded-lg text-xs font-semibold border border-[var(--bb-border)]"
                          style={{
                            backgroundColor: purifier === p.id ? 'var(--bb-accent)' : 'var(--bb-receipt)',
                            color: purifier === p.id ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                          }}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {purifier === 'have_one' && (
                    <label className="block text-xs">
                      <span className="font-semibold text-[var(--bb-ink)] block mb-1">
                        Purifier CADR (m3/h)
                      </span>
                      <input
                        type="number"
                        min={50}
                        max={800}
                        value={cadr}
                        onChange={(e) => setCadr(Math.max(50, Number(e.target.value) || 220))}
                        className="w-full min-h-[38px] px-3 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] font-mono-num text-[var(--bb-ink)]"
                      />
                    </label>
                  )}
                </div>
              )}

              {step === 5 && (
                <div className="space-y-4">
                  <h2 id="onboarding-title" className="font-display text-xl font-bold text-[var(--bb-ink)]">
                    Assistant & Local Reminders
                  </h2>
                  <div className="panel-recessed rounded-xl p-4 space-y-2">
                    <p className="text-xs font-mono-num font-bold text-[var(--bb-saved)]">{aiStatus}</p>
                    <p className="text-xs text-[var(--bb-muted)] leading-relaxed">
                      The Teller prefers Chrome on-device AI when available, or our deterministic rules engine with zero data leaving your device.
                    </p>
                  </div>

                  <div className="panel-recessed rounded-xl p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[var(--bb-ink)]">Opt-in Cloud Anonymized AI</p>
                      <p className="text-[11px] text-[var(--bb-muted)]">
                        Sends only anonymized numbers (AQI & Ug allowance), never names or conditions.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.cloudAiConsent}
                      onClick={() => updateSettings({ cloudAiConsent: !settings.cloudAiConsent })}
                      className="min-h-[34px] px-3 rounded-lg text-xs font-mono-num font-semibold border border-[var(--bb-border)]"
                      style={{
                        backgroundColor: settings.cloudAiConsent ? 'var(--bb-saved)' : 'transparent',
                        color: settings.cloudAiConsent ? '#FFFFFF' : 'var(--bb-ink)',
                      }}
                    >
                      {settings.cloudAiConsent ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="panel-recessed rounded-xl p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[var(--bb-ink)]">Daily clean/peak window reminders</p>
                      <p className="text-[11px] text-[var(--bb-muted)]">
                        Local browser alerts when the cleanest ventilation window opens.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleEnableReminders()}
                      className="min-h-[34px] px-3 rounded-lg text-xs font-semibold border border-[var(--bb-border)] bg-[var(--bb-surface)] text-[var(--bb-ink)]"
                    >
                      {settings.remindersEnabled ? 'Enabled' : 'Enable alerts'}
                    </button>
                  </div>
                </div>
              )}

              {step === 6 && (
                <div className="space-y-4 text-center">
                  <h2 id="onboarding-title" className="font-display text-xl font-bold text-[var(--bb-ink)]">
                    First allowance computed
                  </h2>
                  {primaryMember ? (
                    <BreathRing
                      allowanceUg={allowanceUg}
                      usedUg={0}
                      savedUg={0}
                      achievableSavingUg={0}
                      savedPct={0}
                      size={196}
                    />
                  ) : (
                    <p className="text-xs text-[var(--bb-over)]">Go back to Step 3 and add at least one member.</p>
                  )}
                  <p className="text-xs text-[var(--bb-muted)]">
                    {selectedLoc?.name ?? 'Unknown area'} · {draftMembers.length} member
                    {draftMembers.length === 1 ? '' : 's'} ready. Live air quality will load automatically.
                  </p>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[var(--bb-border)] flex items-center justify-between gap-2">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  className="min-h-[40px] px-4 rounded-lg border border-[var(--bb-border)] text-xs font-semibold"
                >
                  Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await enterDemoMode();
                    setOpen(false);
                  }}
                  className="min-h-[40px] px-3 text-xs font-semibold text-[var(--bb-muted)] hover:text-[var(--bb-ink)]"
                >
                  Explore with sample household (Demo)
                </button>
              )}

              {step < 6 ? (
                <button
                  type="button"
                  disabled={!canProceedStep}
                  onClick={() => setStep((s) => s + 1)}
                  className="min-h-[40px] px-5 rounded-lg font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-40"
                  style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!selectedLoc || draftMembers.length === 0}
                  onClick={finishSetup}
                  className="min-h-[40px] px-5 rounded-lg font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-40"
                  style={{ backgroundColor: 'var(--bb-saved)', color: '#FFFFFF' }}
                >
                  <Check className="w-4 h-4" />
                  <span>Open BreathBank</span>
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
