import React, { useRef, useState } from 'react';
import {
  Moon,
  Sun,
  Eye,
  Trash2,
  ShieldCheck,
  UserPlus,
  Globe,
  Sparkles,
  Volume2,
  Download,
  Upload,
  Pencil,
  FlaskConical,
  Bell,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type {
  AgeGroup,
  CommuteMode,
  ExplanationMode,
  HealthCondition,
  LanguageCode,
  MemberProfile,
} from '../core/api/types';
import { computeAllowance } from '../core/impact/models';
import { TRANSLATIONS } from '../i18n/translations';

function ageToGroup(age: number): AgeGroup {
  if (age <= 5) return 'child_0_5';
  if (age <= 12) return 'child_6_12';
  if (age >= 60) return 'senior';
  return 'adult';
}

export const YouScreen: React.FC = () => {
  const demoMode = useAppStore((s) => s.demoMode);
  const enterDemoMode = useAppStore((s) => s.enterDemoMode);
  const exitDemoMode = useAppStore((s) => s.exitDemoMode);
  const household = useAppStore((s) => s.household);
  const addMember = useAppStore((s) => s.addMember);
  const updateMember = useAppStore((s) => s.updateMember);
  const deleteMember = useAppStore((s) => s.deleteMember);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setPrivacyReceiptOpen = useAppStore((s) => s.setPrivacyReceiptOpen);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);
  const exportMyDataJson = useAppStore((s) => s.exportMyDataJson);
  const importMyDataJson = useAppStore((s) => s.importMyDataJson);
  const deleteEverything = useAppStore((s) => s.deleteEverything);

  const [newName, setNewName] = useState('');
  const [newAge, setNewAge] = useState(30);
  const [newCommute, setNewCommute] = useState<CommuteMode>('metro');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dataMessage, setDataMessage] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const copy = TRANSLATIONS[settings.language];

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!household || !newName.trim() || household.members.length >= 6) return;
    const age = Math.max(0, Math.min(110, newAge));
    const member: MemberProfile = {
      id: `m-${Date.now()}`,
      name: newName.trim(),
      ageYears: age,
      ageGroup: ageToGroup(age),
      roleLabel: `${age}y · ${newCommute.replace('_', ' ')}`,
      conditions: [],
      commuteMode: newCommute,
      commuteKm: newCommute === 'walk' ? 2 : 8,
      commuteStartHour: 8,
      outdoorHabits: age <= 12 ? ['school_run'] : ['errands'],
      windowHabitHours: [7, 8],
      avatarEmoji: age <= 12 ? '🧒' : age >= 60 ? '🧓' : '🧑',
    };
    addMember(member);
    setNewName('');
    setNewAge(30);
  };

  const toggleCondition = (member: MemberProfile, cond: HealthCondition) => {
    const exists = member.conditions.includes(cond);
    const next = exists ? member.conditions.filter((c) => c !== cond) : [...member.conditions, cond];
    updateMember(member.id, { conditions: next });
  };

  const handleExport = () => {
    const json = exportMyDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `breathbank-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setDataMessage('Exported local backup JSON.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importMyDataJson(text);
      setDataMessage('Imported household & ledger data.');
    } catch (err) {
      setDataMessage(err instanceof Error ? err.message : 'Invalid backup JSON file.');
    }
    e.target.value = '';
  };

  const handleToggleReminders = async () => {
    if (!settings.remindersEnabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // permission request dismissed
      }
    }
    updateSettings({ remindersEnabled: !settings.remindersEnabled });
  };

  return (
    <section aria-label="Household, accessibility, and privacy settings" className="space-y-6">
      <div className="border-b border-[var(--bb-border)] pb-5">
        <h1 className="font-display text-2xl font-bold text-[var(--bb-ink)] tracking-tight">
          Household, Accessibility & Privacy
        </h1>
        <p className="text-sm text-[var(--bb-muted)] mt-1">
          All profiles, health sensitivities, and conversation history stay locally on this device.
        </p>
      </div>

      <div className="grid grid-cols-12 gap-6 items-start">
        {/* Left Column: Appearance, Accessibility, Language */}
        <div className="col-span-6 panel-surface rounded-xl p-6 space-y-6">
          <h2 className="font-display text-base font-bold text-[var(--bb-ink)]">
            Display & Accessibility
          </h2>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[var(--bb-ink)]">Color theme mode</p>
              <p className="text-xs text-[var(--bb-muted)]">
                {settings.darkModeOverride === null
                  ? 'Follows air & time automatically'
                  : settings.darkModeOverride
                    ? 'Locked to dark mode'
                    : 'Locked to light mode'}
              </p>
            </div>
            <div className="inline-flex p-1 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)]">
              {([
                { label: 'Auto', val: null },
                { label: 'Light', val: false },
                { label: 'Dark', val: true },
              ] as const).map((opt) => (
                <button
                  key={String(opt.val)}
                  type="button"
                  onClick={() => updateSettings({ darkModeOverride: opt.val })}
                  className="min-h-[34px] px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor: settings.darkModeOverride === opt.val ? 'var(--bb-accent)' : 'transparent',
                    color: settings.darkModeOverride === opt.val ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                  }}
                >
                  {opt.val === false && <Sun className="w-3.5 h-3.5" aria-hidden="true" />}
                  {opt.val === true && <Moon className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-[var(--bb-border)]">
            <button
              type="button"
              role="switch"
              aria-checked={settings.highContrast}
              onClick={() => updateSettings({ highContrast: !settings.highContrast })}
              className="min-h-[48px] px-2 rounded-lg border border-[var(--bb-border)] text-xs font-semibold flex flex-col items-center justify-center gap-1"
              style={{
                backgroundColor: settings.highContrast ? 'var(--bb-accent)' : 'var(--bb-receipt)',
                color: settings.highContrast ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
              }}
            >
              <Eye className="w-4 h-4" aria-hidden="true" />
              <span>High Contrast</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={settings.reducedMotion}
              onClick={() => updateSettings({ reducedMotion: !settings.reducedMotion })}
              className="min-h-[48px] px-2 rounded-lg border border-[var(--bb-border)] text-xs font-semibold flex flex-col items-center justify-center gap-1"
              style={{
                backgroundColor: settings.reducedMotion ? 'var(--bb-accent)' : 'var(--bb-receipt)',
                color: settings.reducedMotion ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
              }}
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>Less Motion</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={settings.simpleMode}
              onClick={() => updateSettings({ simpleMode: !settings.simpleMode })}
              className="min-h-[48px] px-2 rounded-lg border border-[var(--bb-border)] text-xs font-semibold flex flex-col items-center justify-center gap-1"
              style={{
                backgroundColor: settings.simpleMode ? 'var(--bb-accent)' : 'var(--bb-receipt)',
                color: settings.simpleMode ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
              }}
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>Simple Labels</span>
            </button>
          </div>

          <label className="block text-xs text-[var(--bb-ink)] pt-2 border-t border-[var(--bb-border)]">
            <div className="flex justify-between mb-1">
              <span className="font-semibold">Base font size</span>
              <span className="font-mono-num text-[var(--bb-muted)]">{settings.textSizePx}px</span>
            </div>
            <input
              type="range"
              min={16}
              max={22}
              step={1}
              value={settings.textSizePx}
              onChange={(e) => updateSettings({ textSizePx: Number(e.target.value) })}
              aria-label="Base text size"
              className="w-full accent-[var(--bb-accent)] min-h-[34px]"
            />
          </label>

          <div className="space-y-2 pt-2 border-t border-[var(--bb-border)]">
            <span className="text-xs font-semibold text-[var(--bb-ink)] flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[var(--bb-accent)]" aria-hidden="true" />
              <span>Interface Language</span>
            </span>
            <div className="grid grid-cols-3 gap-2">
              {([
                { code: 'en', label: 'English' },
                { code: 'hi', label: 'हिन्दी' },
                { code: 'mr', label: 'मराठी' },
              ] as { code: LanguageCode; label: string }[]).map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => updateSettings({ language: l.code })}
                  className="min-h-[40px] rounded-lg text-xs font-semibold border border-[var(--bb-border)]"
                  style={{
                    backgroundColor: settings.language === l.code ? 'var(--bb-accent)' : 'var(--bb-receipt)',
                    color: settings.language === l.code ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                  }}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--bb-border)]">
            <span className="text-xs font-semibold text-[var(--bb-ink)] block">
              Teller Explanation Tone
            </span>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'standard', label: 'Standard' },
                { id: 'grandparent', label: 'Simple large print' },
                { id: 'child_story', label: 'Child Story' },
                { id: 'formal_brief', label: 'Formal Brief' },
              ] as { id: ExplanationMode; label: string }[]).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ explanationMode: m.id })}
                  className="min-h-[40px] px-3 rounded-lg text-xs font-semibold border border-[var(--bb-border)]"
                  style={{
                    backgroundColor: settings.explanationMode === m.id ? 'var(--bb-accent)' : 'var(--bb-receipt)',
                    color: settings.explanationMode === m.id ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Household, Demo Mode & Privacy */}
        <div className="col-span-6 space-y-6">
          <div className="panel-surface rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[var(--bb-ink)]">
                Household Roster ({household?.members.length ?? 0}/6)
              </h2>
              <button
                type="button"
                onClick={() => setOnboardingOpen(true)}
                className="text-xs font-semibold text-[var(--bb-accent)] hover:underline underline-offset-4"
              >
                {household ? 'Edit home & location' : 'Start setup wizard'}
              </button>
            </div>

            {!household || household.members.length === 0 ? (
              <div className="p-4 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] text-xs text-[var(--bb-muted)] space-y-2">
                <p>No household members configured yet.</p>
                <button
                  type="button"
                  onClick={() => setOnboardingOpen(true)}
                  className="font-semibold text-[var(--bb-accent)] underline underline-offset-4"
                >
                  Open setup wizard to add your neighborhood and family
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--bb-border)] border-t border-b border-[var(--bb-border)]">
                {household.members.map((m) => {
                  const isEditing = editingId === m.id;
                  const allowance = computeAllowance(m).allowanceUg;
                  return (
                    <div key={m.id} className="py-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[var(--bb-ink)]">
                            {m.name} · {m.ageYears}y
                          </p>
                          <p className="text-xs text-[var(--bb-muted)] font-mono-num">
                            Budget {allowance} ug · {m.commuteMode} ({m.commuteKm} km) · {m.conditions.length ? m.conditions.join(', ') : 'no conditions'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingId(isEditing ? null : m.id)}
                            aria-label={`Edit ${m.name}`}
                            className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[var(--bb-muted)] hover:text-[var(--bb-accent)]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {household.members.length > 1 && (
                            <button
                              type="button"
                              onClick={() => deleteMember(m.id)}
                              aria-label={`Remove ${m.name}`}
                              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[var(--bb-muted)] hover:text-[var(--bb-over)]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditing && (
                        <div className="p-3 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] space-y-2 text-xs">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={m.name}
                              onChange={(e) => updateMember(m.id, { name: e.target.value })}
                              aria-label="Member name"
                              className="min-h-[34px] px-2.5 rounded bg-[var(--bb-surface)] border border-[var(--bb-border)] text-[var(--bb-ink)]"
                            />
                            <input
                              type="number"
                              min={0}
                              max={110}
                              value={m.ageYears}
                              onChange={(e) => {
                                const age = Math.max(0, Math.min(110, Number(e.target.value) || 0));
                                updateMember(m.id, {
                                  ageYears: age,
                                  ageGroup: ageToGroup(age),
                                  roleLabel: `${age}y · ${m.commuteMode}`,
                                });
                              }}
                              aria-label="Member age years"
                              className="min-h-[34px] px-2.5 rounded bg-[var(--bb-surface)] border border-[var(--bb-border)] text-[var(--bb-ink)] font-mono-num"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={m.commuteMode}
                              onChange={(e) =>
                                updateMember(m.id, { commuteMode: e.target.value as CommuteMode })
                              }
                              aria-label="Commute mode"
                              className="min-h-[34px] px-2 rounded bg-[var(--bb-surface)] border border-[var(--bb-border)] text-[var(--bb-ink)]"
                            >
                              <option value="walk">Walk</option>
                              <option value="cycle">Cycle</option>
                              <option value="two_wheeler">Two-wheeler</option>
                              <option value="metro">Metro</option>
                              <option value="bus">Bus</option>
                              <option value="car">Car</option>
                            </select>
                            <input
                              type="number"
                              min={0}
                              max={120}
                              value={m.commuteKm}
                              onChange={(e) =>
                                updateMember(m.id, { commuteKm: Math.max(0, Number(e.target.value) || 0) })
                              }
                              aria-label="Commute km one way"
                              className="min-h-[34px] px-2.5 rounded bg-[var(--bb-surface)] border border-[var(--bb-border)] text-[var(--bb-ink)] font-mono-num"
                            />
                          </div>

                          <div className="flex flex-wrap gap-2 pt-1">
                            {(['asthma', 'copd', 'heart', 'pregnancy', 'allergy'] as HealthCondition[]).map((c) => (
                              <label key={c} className="inline-flex items-center gap-1 capitalize">
                                <input
                                  type="checkbox"
                                  checked={m.conditions.includes(c)}
                                  onChange={() => toggleCondition(m, c)}
                                  className="accent-[var(--bb-accent)]"
                                />
                                <span>{c}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {household && household.members.length < 6 && (
              <form onSubmit={handleAddMember} className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Name"
                  aria-label="New member name"
                  className="col-span-5 min-h-[38px] px-3 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] text-xs text-[var(--bb-ink)]"
                />
                <input
                  type="number"
                  min={0}
                  max={110}
                  value={newAge}
                  onChange={(e) => setNewAge(Number(e.target.value) || 0)}
                  aria-label="New member age"
                  className="col-span-2 min-h-[38px] px-2 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] text-xs font-mono-num text-[var(--bb-ink)]"
                />
                <select
                  value={newCommute}
                  onChange={(e) => setNewCommute(e.target.value as CommuteMode)}
                  aria-label="New member commute"
                  className="col-span-3 min-h-[38px] px-2 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] text-xs text-[var(--bb-ink)]"
                >
                  <option value="walk">Walk</option>
                  <option value="metro">Metro</option>
                  <option value="bus">Bus</option>
                  <option value="car">Car</option>
                  <option value="two_wheeler">2-Wheel</option>
                  <option value="cycle">Cycle</option>
                </select>
                <button
                  type="submit"
                  className="col-span-2 min-h-[38px] px-2 rounded-lg font-semibold text-xs inline-flex items-center justify-center gap-1"
                  style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </form>
            )}
          </div>

          <div className="panel-surface rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-[var(--bb-ink)]">
              Privacy, Demo Mode & Backup
            </h2>

            <div className="divide-y divide-[var(--bb-border)]">
              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--bb-ink)] flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5 text-[var(--bb-accent)]" />
                    <span>Sample Household Demo Mode</span>
                  </p>
                  <p className="text-xs text-[var(--bb-muted)]">
                    {demoMode
                      ? 'Demo Mode active in isolated storage. Your real data is untouched.'
                      : 'Off by default. Loads sample family scenarios without touching your real data.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void (demoMode ? exitDemoMode(false) : enterDemoMode())}
                  className="min-h-[36px] px-3 rounded-lg font-semibold text-xs border border-[var(--bb-border)] shrink-0"
                  style={{
                    backgroundColor: demoMode ? 'var(--bb-over)' : 'var(--bb-receipt)',
                    color: demoMode ? '#FFFFFF' : 'var(--bb-ink)',
                  }}
                >
                  {demoMode ? 'Exit demo' : 'Try demo'}
                </button>
              </div>

              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--bb-ink)] flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-[var(--bb-accent)]" />
                    <span>Local Window Reminders</span>
                  </p>
                  <p className="text-xs text-[var(--bb-muted)]">
                    Browser notification when cleanest or peak haze window arrives.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.remindersEnabled}
                  onClick={() => void handleToggleReminders()}
                  className="min-h-[36px] px-3 rounded-lg font-mono-num text-xs font-semibold border border-[var(--bb-border)] shrink-0"
                  style={{
                    backgroundColor: settings.remindersEnabled ? 'var(--bb-saved)' : 'transparent',
                    color: settings.remindersEnabled ? '#FFFFFF' : 'var(--bb-ink)',
                  }}
                >
                  {settings.remindersEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--bb-ink)]">Cloud AI Teller (anonymized)</p>
                  <p className="text-xs text-[var(--bb-muted)]">
                    Uses Gemini server-side with zero personal names or health conditions.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.cloudAiConsent}
                  onClick={() => updateSettings({ cloudAiConsent: !settings.cloudAiConsent })}
                  className="min-h-[36px] px-3 rounded-lg font-mono-num text-xs font-semibold border border-[var(--bb-border)] shrink-0"
                  style={{
                    backgroundColor: settings.cloudAiConsent ? 'var(--bb-saved)' : 'transparent',
                    color: settings.cloudAiConsent ? '#FFFFFF' : 'var(--bb-ink)',
                  }}
                >
                  {settings.cloudAiConsent ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--bb-ink)]">Earth View Map Tiles</p>
                  <p className="text-xs text-[var(--bb-muted)]">
                    Off in strict privacy mode so viewed area is never sent to map servers.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.earthViewEnabled}
                  onClick={() => updateSettings({ earthViewEnabled: !settings.earthViewEnabled })}
                  className="min-h-[36px] px-3 rounded-lg font-mono-num text-xs font-semibold border border-[var(--bb-border)] shrink-0"
                  style={{
                    backgroundColor: settings.earthViewEnabled ? 'var(--bb-accent)' : 'transparent',
                    color: settings.earthViewEnabled ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                  }}
                >
                  {settings.earthViewEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={handleExport}
                className="min-h-[40px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-semibold flex items-center justify-center gap-1.5 text-[var(--bb-ink)]"
              >
                <Download className="w-3.5 h-3.5 text-[var(--bb-accent)]" aria-hidden="true" />
                <span>Export JSON</span>
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => void handleImportFile(e)}
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="min-h-[40px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-semibold flex items-center justify-center gap-1.5 text-[var(--bb-ink)]"
              >
                <Upload className="w-3.5 h-3.5 text-[var(--bb-accent)]" aria-hidden="true" />
                <span>Import JSON</span>
              </button>

              <button
                type="button"
                onClick={() => setPrivacyReceiptOpen(true)}
                className="min-h-[40px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-semibold flex items-center justify-center gap-1.5 text-[var(--bb-ink)]"
              >
                <ShieldCheck className="w-4 h-4 text-[var(--bb-saved)]" aria-hidden="true" />
                <span>Audit Privacy Receipt</span>
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[40px] px-3 rounded-lg border border-[var(--bb-over)] text-xs font-semibold text-[var(--bb-over)]"
                >
                  Delete all data
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await deleteEverything();
                    setConfirmDelete(false);
                  }}
                  className="min-h-[40px] px-3 rounded-lg text-xs font-bold text-white"
                  style={{ backgroundColor: 'var(--bb-over)' }}
                >
                  Confirm permanent wipe
                </button>
              )}
            </div>

            {dataMessage && (
              <p role="status" className="text-xs font-mono-num text-[var(--bb-saved)]">
                {dataMessage}
              </p>
            )}
          </div>

          <p className="text-xs text-[var(--bb-muted)] leading-relaxed">
            {copy.disclaimer}
          </p>
        </div>
      </div>
    </section>
  );
};
