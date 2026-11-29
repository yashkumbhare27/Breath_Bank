import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Camera, CheckCircle2, FileText, Flag, Plus, Upload } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { detectOnDeviceAi, runOnDeviceImagePrompt } from '../core/ai/onDevice';
import { buildOutlookFromSnapshot } from '../core/air/outlook';
import { computeIndoorConcentration, getVentilationRate } from '../core/impact/models';

type LensMode = 'sky' | 'room' | 'source';

export const LensScreen: React.FC = () => {
  const open = useAppStore((s) => s.lensOpen);
  const setOpen = useAppStore((s) => s.setLensOpen);
  const snapshot = useAppStore((s) => s.snapshot);
  const household = useAppStore((s) => s.household);
  const selectedMemberId = useAppStore((s) => s.selectedMemberId);
  const savePlanAsHabit = useAppStore((s) => s.savePlanAsHabit);
  const addOutboxDraft = useAppStore((s) => s.addOutboxDraft);
  const setOutboxOpen = useAppStore((s) => s.setOutboxOpen);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const [mode, setMode] = useState<LensMode>('room');
  const [cameraError, setCameraError] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [aiStatusNote, setAiStatusNote] = useState<string | null>(null);
  const [aiResponseText, setAiResponseText] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const [manualWindowGap, setManualWindowGap] = useState(true);
  const [manualSmokeSource, setManualSmokeSource] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const member = household?.members.find((m) => m.id === selectedMemberId) ?? household?.members[0] ?? null;
  const outlook = useMemo(() => buildOutlookFromSnapshot(snapshot), [snapshot]);

  useEffect(() => {
    return () => {
      if (uploadedPreviewUrl) URL.revokeObjectURL(uploadedPreviewUrl);
    };
  }, [uploadedPreviewUrl]);

  useEffect(() => {
    if (!open || uploadedPreviewUrl) return;
    let stream: MediaStream | null = null;
    async function startCam() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(true);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraError(false);
      } catch {
        setCameraError(true);
      }
    }
    void startCam();
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, uploadedPreviewUrl]);

  const computedSealSavingUg = useMemo(() => {
    if (!snapshot || !household || !member) return 0;
    const cOpen = computeIndoorConcentration({
      cOut: snapshot.current.pm25,
      windowsOpen: true,
      purifierOn: false,
      cadrM3h: 0,
      roomVolumeM3: household.roomVolumeM3,
    });
    const cClosed = computeIndoorConcentration({
      cOut: snapshot.current.pm25,
      windowsOpen: false,
      purifierOn: household.purifierStatus === 'have_one',
      cadrM3h: household.purifierCadrM3h,
      roomVolumeM3: household.roomVolumeM3,
    });
    const ve = getVentilationRate(member, 'light');
    return Math.max(0, Math.round((cOpen - cClosed) * ve * 2 * 10) / 10);
  }, [snapshot, household, member]);

  const findings = useMemo(() => {
    if (mode === 'sky') {
      return [
        {
          label: 'Horizon visibility & haze layer',
          detail: snapshot
            ? `Current ambient PM2.5 in ${household?.neighborhood ?? 'your area'} is ${snapshot.current.pm25} ug/m3.`
            : 'No live PM2.5 reading loaded yet.',
          savingUg: computedSealSavingUg,
        },
        {
          label: 'Best ventilation window',
          detail: outlook
            ? `Cleanest forecast window today is ${outlook.bestWindow.start}–${outlook.bestWindow.end}.`
            : 'Fetch live air data to identify today’s cleanest ventilation window.',
          savingUg: computedSealSavingUg,
        },
      ];
    }
    if (mode === 'room') {
      return [
        {
          label: 'Purifier placement',
          detail:
            household?.purifierStatus === 'have_one'
              ? `Keep HEPA running (${household.purifierCadrM3h} m3/h CADR) away from curtains and doorways.`
              : 'Consider adding a sealed clean-air zone or portable HEPA filter for sleeping spaces.',
          savingUg: computedSealSavingUg,
        },
        {
          label: manualWindowGap ? 'Window / balcony door seal gap checked' : 'Room seal verified closed',
          detail: manualWindowGap
            ? 'Seal bottom door gaps along exterior frames during peak outdoor pollution hours.'
            : 'Frames marked sealed; open briefly only during cleanest forecast window.',
          savingUg: computedSealSavingUg,
        },
      ];
    }
    return [
      {
        label: manualSmokeSource ? 'Outdoor burning smoke source observed' : 'Roadside & kitchen source check',
        detail: 'Photos never leave your browser. Use the manual toggle or upload a photo for local review.',
        savingUg: 0,
      },
    ];
  }, [mode, snapshot, household, outlook, computedSealSavingUg, manualWindowGap, manualSmokeSource]);

  const handleRunAudit = async () => {
    setAnalyzing(true);
    setAiResponseText(null);
    setAiStatusNote(null);

    try {
      const caps = await detectOnDeviceAi();
      let imageBlob: Blob | null = uploadedFile;

      if (!imageBlob && videoRef.current && videoRef.current.videoWidth > 0) {
        const canvas = document.createElement('canvas');
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(videoRef.current, 0, 0);
        imageBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85)
        );
      }

      if (caps.multimodalAvailable && imageBlob) {
        const reply = await runOnDeviceImagePrompt(
          imageBlob,
          `Analyze this ${mode} photo for indoor/outdoor air exposure clues (window gaps, visible haze, smoke sources). Ambient PM2.5 is ${snapshot?.current.pm25 ?? 'unknown'} ug/m3. Reply in 2 concise plain sentences.`
        );
        if (reply) {
          setAiResponseText(reply.trim());
          setAiStatusNote('Analyzed on-device via Chrome multimodal Prompt API.');
          return;
        }
      }

      setAiStatusNote(
        caps.multimodalAvailable
          ? 'Select or capture an image frame first to run Chrome on-device image analysis, or use the manual audit checks below.'
          : 'Chrome multimodal image AI is not available in this browser — inspect the photo yourself and use the manual checklist below.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const notify = (msg: string) => {
    setActionToast(msg);
    setActionToast((prev) => prev || msg);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/55"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lens-title"
        >
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="panel-surface w-full max-w-2xl h-[82vh] rounded-xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--bb-border)] flex items-center justify-between">
              <div>
                <h2 id="lens-title" className="font-display text-base font-bold text-[var(--bb-ink)]">
                  Home Audit & Sky Lens
                </h2>
                <p className="text-xs font-mono-num text-[var(--bb-muted)]">
                  On-device only · Photos never leave browser memory
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Lens"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto scroll-area p-6 space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {(['sky', 'room', 'source'] as LensMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      setAiResponseText(null);
                      setAiStatusNote(null);
                    }}
                    className="min-h-[38px] rounded-lg text-xs font-semibold capitalize border border-[var(--bb-border)]"
                    style={{
                      backgroundColor: mode === m ? 'var(--bb-accent)' : 'var(--bb-receipt)',
                      color: mode === m ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                    }}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="relative h-52 rounded-xl overflow-hidden bg-[#0B1120] border border-[var(--bb-border)] flex items-center justify-center">
                {(() => {
                  if (uploadedPreviewUrl) {
                    return <img src={uploadedPreviewUrl} alt="Uploaded local audit frame" className="w-full h-full object-contain" />;
                  }
                  if (!cameraError) {
                    return <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />;
                  }
                  return (
                    <div className="p-4 text-center text-xs text-slate-300 space-y-2">
                      <Camera className="w-7 h-7 mx-auto opacity-80" aria-hidden="true" />
                      <p>Camera unavailable — upload a local photo or use manual audit controls below.</p>
                    </div>
                  );
                })()}
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (uploadedPreviewUrl) URL.revokeObjectURL(uploadedPreviewUrl);
                      setUploadedFile(f);
                      setUploadedPreviewUrl(URL.createObjectURL(f));
                      setAiResponseText(null);
                      setAiStatusNote(null);
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[38px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-semibold inline-flex items-center gap-1.5 text-[var(--bb-ink)]"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadedFile ? 'Replace photo' : 'Upload local photo'}</span>
                </button>
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => void handleRunAudit()}
                  className="flex-1 min-h-[38px] rounded-lg font-semibold text-xs disabled:opacity-60"
                  style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
                >
                  {analyzing ? 'Checking on-device AI…' : `Analyze ${mode.toUpperCase()} Frame`}
                </button>
              </div>

              {(aiResponseText || aiStatusNote) && (
                <div className="p-3 rounded-lg bg-[var(--bb-receipt)] border border-[var(--bb-border)] text-xs space-y-1">
                  {aiStatusNote && <p className="font-mono-num text-[var(--bb-muted)]">{aiStatusNote}</p>}
                  {aiResponseText && <p className="text-[var(--bb-ink)]">{aiResponseText}</p>}
                </div>
              )}

              <div className="panel-recessed rounded-xl p-4 space-y-2 text-xs">
                <label className="flex items-center justify-between gap-2 min-h-[34px]">
                  <span className="text-[var(--bb-ink)] font-medium">Visible window / door draft gap</span>
                  <input
                    type="checkbox"
                    checked={manualWindowGap}
                    onChange={(e) => setManualWindowGap(e.target.checked)}
                    className="w-4 h-4 accent-[var(--bb-accent)]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 min-h-[34px]">
                  <span className="text-[var(--bb-ink)] font-medium">Nearby waste/leaf burning visible</span>
                  <input
                    type="checkbox"
                    checked={manualSmokeSource}
                    onChange={(e) => setManualSmokeSource(e.target.checked)}
                    className="w-4 h-4 accent-[var(--bb-accent)]"
                  />
                </label>
              </div>

              <div className="divide-y divide-[var(--bb-border)] border-t border-b border-[var(--bb-border)]">
                {findings.map((f, idx) => (
                  <div key={idx} className="py-3.5 space-y-2">
                    <p className="text-xs font-bold text-[var(--bb-ink)]">{f.label}</p>
                    <p className="text-xs text-[var(--bb-muted)]">{f.detail}</p>
                    {household && member ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            savePlanAsHabit(member.id, f.label, f.savingUg, 0);
                            notify(`Added "${f.label}" (${f.savingUg} ug est.) to Daily Habits`);
                          }}
                          className="min-h-[34px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-medium inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add as habit ({f.savingUg} ug)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            setActiveTab('vault');
                          }}
                          className="min-h-[34px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-medium inline-flex items-center gap-1"
                        >
                          <Flag className="w-3.5 h-3.5" /> Open Vault
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            addOutboxDraft({
                              kind: 'society_notice',
                              title: `Audit finding: ${f.label}`,
                              recipient: household.societyName || 'Neighborhood Association',
                              body: `Hello,\n\nDuring a local home air check in ${household.neighborhood}, we noted: ${f.detail}\n\nThank you.`,
                            });
                            setOpen(false);
                            setOutboxOpen(true);
                          }}
                          className="min-h-[34px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-receipt)] text-xs font-medium inline-flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" /> Draft notice
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--bb-muted)]">
                        Complete household setup to save findings as habits or notices.
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {actionToast && (
                <p role="status" className="text-xs text-center font-semibold text-[var(--bb-saved)] flex items-center justify-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  {actionToast}
                </p>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
