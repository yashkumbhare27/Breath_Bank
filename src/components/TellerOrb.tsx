import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mic, Send, Volume2, X, AlertTriangle, Trash2, FileText, MessageSquare } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { askTeller } from '../core/ai/router';
import { detectOnDeviceAi } from '../core/ai/onDevice';
import { buildOutlookFromSnapshot } from '../core/air/outlook';
import { formatLocalDateKey } from '../core/budget/ledgerMath';
import { TRANSLATIONS } from '../i18n/translations';

export const TellerOrb: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => {
  const dim = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg shrink-0 ${dim}`}
      style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
      aria-hidden="true"
    >
      <MessageSquare className="w-3.5 h-3.5" />
    </span>
  );
};

export const TellerInputPill: React.FC = () => {
  const setTellerOpen = useAppStore((s) => s.setTellerOpen);
  const language = useAppStore((s) => s.settings.language);
  const copy = TRANSLATIONS[language];

  return (
    <button
      type="button"
      onClick={() => setTellerOpen(true)}
      className="w-full min-h-[48px] px-4 py-2 rounded-xl panel-surface flex items-center justify-between gap-3 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
      aria-label={`${copy.askTeller} — open conversational assistant`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <TellerOrb size="sm" />
        <span className="text-sm font-medium text-[var(--bb-muted)] truncate">
          {copy.askTeller}…
        </span>
      </div>
      <span className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center bg-[var(--bb-receipt)] border border-[var(--bb-border)] text-[var(--bb-ink)] shrink-0">
        <Mic className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    </button>
  );
};

export const TellerSheet: React.FC = () => {
  const open = useAppStore((s) => s.tellerOpen);
  const setOpen = useAppStore((s) => s.setTellerOpen);
  const household = useAppStore((s) => s.household);
  const selectedMemberId = useAppStore((s) => s.selectedMemberId);
  const snapshot = useAppStore((s) => s.snapshot);
  const dailyLedgers = useAppStore((s) => s.dailyLedgers);
  const settings = useAppStore((s) => s.settings);
  const purifierOn = useAppStore((s) => s.planPurifierOn);
  const maskType = useAppStore((s) => s.planMaskType);
  const workFromHome = useAppStore((s) => s.planWorkFromHome);
  const chatHistory = useAppStore((s) => s.chatHistory);
  const addChatMessage = useAppStore((s) => s.addChatMessage);
  const clearChat = useAppStore((s) => s.clearChat);
  const recordPrivacyLog = useAppStore((s) => s.recordPrivacyLog);
  const setWhyPayload = useAppStore((s) => s.setWhyPayload);
  const addOutboxDraft = useAppStore((s) => s.addOutboxDraft);
  const setOutboxOpen = useAppStore((s) => s.setOutboxOpen);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState('Checking AI availability…');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const member =
    household?.members.find((m) => m.id === selectedMemberId) ?? household?.members[0] ?? null;
  const todayKey = formatLocalDateKey(new Date());
  const storedEntries = dailyLedgers[todayKey] ?? [];

  useEffect(() => {
    if (!open) return;
    detectOnDeviceAi().then((cap) => setAiStatus(cap.statusLabel));
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chatHistory, loading, open]);

  const outlook = useMemo(() => buildOutlookFromSnapshot(snapshot), [snapshot]);

  const suggestions = useMemo(() => {
    if (!member) return [];
    const list: string[] = [];
    if (outlook) {
      list.push(
        `Is ${outlook.bestWindow.start}–${outlook.bestWindow.end} safe for ${member.name} outdoors?`
      );
    } else {
      list.push(`What is ${member.name}'s daily clean-air allowance?`);
    }
    if (member.outdoorHabits.includes('school_run') || member.ageYears <= 16) {
      list.push(`Draft a school air note for ${household?.neighborhood ?? 'our area'}`);
    } else {
      list.push(`How should ${member.name} adjust commute today?`);
    }
    if (household && household.purifierStatus !== 'have_one') {
      list.push('How can we cut indoor PM2.5 with a box-fan filter?');
    } else {
      list.push('How much does running our HEPA purifier help today?');
    }
    return list;
  }, [member, outlook, household]);

  const handleSend = async (textToSend?: string) => {
    const q = (textToSend ?? input).trim();
    if (!q || loading || !member || !household) return;
    setInput('');

    addChatMessage({
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });

    setLoading(true);
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const isOffline =
      settings.offlineSimulated || (typeof navigator !== 'undefined' && navigator.onLine === false);

    try {
      const res = await askTeller({
        question: q,
        member,
        household,
        snapshot,
        storedEntries,
        language: settings.language,
        explanationMode: settings.explanationMode,
        cloudAiConsent: settings.cloudAiConsent,
        offline: isOffline,
        purifierOn,
        maskType,
        workFromHome,
        signal: ctrl.signal,
        recordPrivacyLog,
      });

      if (res.suggestedDraft) {
        addOutboxDraft(res.suggestedDraft);
      }

      addChatMessage({
        id: `msg-t-${Date.now()}`,
        role: 'teller',
        text: res.text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        routeLabel: res.routeLabel,
        citations: res.citations,
        emergencyNotice: res.emergencyNotice,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceInput = () => {
    if (typeof window === 'undefined') return;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceNote('Speech recognition is not supported in this browser.');
      return;
    }

    setVoiceNote(null);
    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
    };
    const speechLangMap = { hi: 'hi-IN', mr: 'mr-IN', en: 'en-IN' } as const;
    rec.lang = speechLangMap[settings.language];
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    const speechLangMap = { hi: 'hi-IN', mr: 'mr-IN', en: 'en-IN' } as const;
    utt.lang = speechLangMap[settings.language];
    window.speechSynthesis.speak(utt);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="teller-sheet-title"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[460px] h-full bg-[var(--bb-surface)] border-l border-[var(--bb-border)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 h-16 border-b border-[var(--bb-border)] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <TellerOrb size="sm" />
                <div className="min-w-0">
                  <h2 id="teller-sheet-title" className="font-display text-sm font-bold text-[var(--bb-ink)] truncate">
                    {member ? `The Teller · ${member.name}` : 'The Teller'}
                  </h2>
                  <p className="text-[11px] font-mono-num text-[var(--bb-muted)] truncate">
                    {aiStatus} · {settings.explanationMode.replace('_', ' ')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {chatHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={clearChat}
                    aria-label="Clear chat history"
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[var(--bb-muted)]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    setOpen(false);
                  }}
                  aria-label="Close Teller assistant"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[var(--bb-ink)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto scroll-area p-5 space-y-4">
              {!member || !household ? (
                <div className="panel-recessed p-5 rounded-xl space-y-3 text-center">
                  <p className="text-sm font-semibold text-[var(--bb-ink)]">Set up your household first</p>
                  <p className="text-xs text-[var(--bb-muted)]">
                    Add your neighborhood and at least one household member so the Teller can answer using your real allowance and live air data.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setOnboardingOpen(true);
                    }}
                    className="min-h-[38px] px-4 rounded-lg text-xs font-semibold"
                    style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
                  >
                    Start household setup
                  </button>
                </div>
              ) : (
                <>
                  {chatHistory.length === 0 && (
                    <div className="space-y-4">
                      <div className="panel-recessed p-4 rounded-xl">
                        <p className="text-xs font-semibold text-[var(--bb-ink)]">
                          Privacy-first household assistant
                        </p>
                        <p className="text-xs text-[var(--bb-muted)] mt-1 leading-relaxed">
                          Ask about {member.name}'s clean-air allowance, ventilation timing, or draft a school/society notice. Every cited number comes directly from your stored math.
                        </p>
                      </div>

                      {suggestions.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-[var(--bb-muted)]">Suggested questions</p>
                          <div className="grid grid-cols-1 gap-1.5">
                            {suggestions.map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => void handleSend(s)}
                                className="text-left text-xs px-3.5 py-2.5 min-h-[40px] rounded-lg border border-[var(--bb-border)] bg-[var(--bb-surface)] hover:bg-[var(--bb-receipt)] text-[var(--bb-ink)] font-medium transition-colors"
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {chatHistory.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                          msg.role === 'user'
                            ? 'text-[var(--bb-accent-ink)]'
                            : 'panel-recessed text-[var(--bb-ink)]'
                        }`}
                        style={
                          msg.role === 'user' ? { backgroundColor: 'var(--bb-accent)' } : undefined
                        }
                      >
                        {msg.emergencyNotice && (
                          <div className="mb-2 p-2.5 rounded-lg border border-[var(--bb-over)] text-xs font-semibold flex items-start gap-2 text-[var(--bb-over)] bg-[var(--bb-surface)]">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                            <span>Severe symptom alert — seek medical care immediately.</span>
                          </div>
                        )}

                        <p className="whitespace-pre-line">{msg.text}</p>

                        {msg.role === 'teller' && msg.citations && msg.citations.length > 0 && (
                          <div className="mt-3 pt-2.5 border-t border-[var(--bb-border)] flex flex-wrap gap-1.5">
                            {msg.citations.map((c, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  if (c.why) setWhyPayload(c.why);
                                }}
                                disabled={!c.why}
                                className="font-mono-num text-[11px] px-2.5 py-1 rounded-md border border-[var(--bb-border)] bg-[var(--bb-surface)] text-[var(--bb-ink)] hover:opacity-80 disabled:opacity-75"
                              >
                                {c.label}: <strong>{c.value}</strong>
                                {c.why ? ' · Math' : ''}
                              </button>
                            ))}
                          </div>
                        )}

                        {msg.role === 'teller' && (
                          <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] font-mono-num text-[var(--bb-muted)]">
                            <span>{msg.routeLabel ?? 'Rules engine (reduced mode)'} · {msg.timestamp}</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpen(false);
                                  setOutboxOpen(true);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
                              >
                                <FileText className="w-3 h-3" aria-hidden="true" />
                                <span>Outbox</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => speakText(msg.text)}
                                aria-label="Read reply aloud"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
                              >
                                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Read</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </>
              )}

              {loading && (
                <div className="flex items-center gap-2 text-xs font-mono-num text-[var(--bb-muted)]">
                  <span>Computing reply…</span>
                  <button
                    type="button"
                    onClick={() => {
                      abortRef.current?.abort();
                      setLoading(false);
                    }}
                    className="underline"
                  >
                    Cancel
                  </button>
                </div>
              )}
              {voiceNote && (
                <p className="text-xs text-[var(--bb-muted)]">{voiceNote}</p>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="p-4 border-t border-[var(--bb-border)] flex items-center gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={handleVoiceInput}
                disabled={!member}
                aria-label={listening ? 'Listening…' : 'Speak question'}
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-[var(--bb-ink)] hover:opacity-80 shrink-0 disabled:opacity-40"
              >
                <Mic className={`w-4 h-4 ${listening ? 'text-[var(--bb-over)]' : ''}`} />
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={!member}
                placeholder={member ? `Ask about ${member.name}'s air…` : 'Complete setup to ask Teller'}
                aria-label="Message to the Teller"
                className="flex-1 min-h-[40px] px-3.5 rounded-lg bg-[var(--bb-receipt)] text-sm text-[var(--bb-ink)] placeholder:text-[var(--bb-muted)] border border-[var(--bb-border)] disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading || !member}
                aria-label="Send message"
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center disabled:opacity-40 shrink-0"
                style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
