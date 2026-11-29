import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck, ShieldAlert, X, Lock } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { TRANSLATIONS } from '../i18n/translations';

export const PrivacyChip: React.FC = () => {
  const settings = useAppStore((s) => s.settings);
  const setPrivacyReceiptOpen = useAppStore((s) => s.setPrivacyReceiptOpen);
  const copy = TRANSLATIONS[settings.language];

  const isReduced = settings.earthViewEnabled;
  let label = copy.privacyOnDevice;
  if (isReduced) {
    label = copy.privacyReduced;
  } else if (settings.cloudAiConsent && !settings.offlineSimulated) {
    label = copy.privacyCloud;
  }

  return (
    <button
      type="button"
      onClick={() => setPrivacyReceiptOpen(true)}
      aria-label={`Privacy status: ${label}. Open Privacy Receipt.`}
      className="min-h-[36px] px-3 py-1 rounded-lg panel-surface inline-flex items-center gap-1.5 text-xs font-medium text-[var(--bb-ink)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
    >
      {isReduced ? (
        <ShieldAlert className="w-3.5 h-3.5 text-[var(--bb-over)] shrink-0" aria-hidden="true" />
      ) : (
        <ShieldCheck className="w-3.5 h-3.5 text-[var(--bb-saved)] shrink-0" aria-hidden="true" />
      )}
      <span>{label}</span>
    </button>
  );
};

export const PrivacyReceiptSheet: React.FC = () => {
  const open = useAppStore((s) => s.privacyReceiptOpen);
  const setOpen = useAppStore((s) => s.setPrivacyReceiptOpen);
  const privacyLog = useAppStore((s) => s.privacyLog);

  const totalLeaked = privacyLog.reduce((sum, e) => sum + e.personalFieldsLeaked, 0);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/45"
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-receipt-title"
        >
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="panel-surface w-full max-w-2xl max-h-[82vh] rounded-xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--bb-border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[var(--bb-saved)]" aria-hidden="true" />
                <h2 id="privacy-receipt-title" className="font-display text-base font-bold text-[var(--bb-ink)]">
                  Outbound Privacy Audit Log
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Privacy Audit"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto scroll-area p-6 space-y-4">
              <div className="panel-recessed rounded-xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-mono-num text-[var(--bb-muted)]">
                    Outbound audit records ({privacyLog.length}/200)
                  </p>
                  <p className="text-sm font-semibold text-[var(--bb-ink)] mt-0.5">
                    Profile, health, photos, and chat stay locally on device
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-xs font-mono-num text-[var(--bb-muted)] block">
                    Personal fields sent
                  </span>
                  <span className="font-mono-num text-2xl font-bold text-[var(--bb-saved)]">
                    {totalLeaked}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-[var(--bb-border)] border-t border-b border-[var(--bb-border)]">
                {privacyLog.map((entry) => (
                  <div key={entry.id} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2 font-mono-num">
                      <span className="font-semibold text-[var(--bb-ink)]">{entry.destination}</span>
                      <span className="text-[var(--bb-muted)]">{entry.timestamp}</span>
                    </div>
                    <p className="text-[var(--bb-muted)]">{entry.purpose}</p>
                    <div className="flex items-center justify-between gap-2 font-mono-num text-[11px]">
                      <span className="truncate text-[var(--bb-ink)] opacity-80">{entry.payloadPreview}</span>
                      <span className="shrink-0 text-[var(--bb-saved)] font-semibold">{entry.route}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
