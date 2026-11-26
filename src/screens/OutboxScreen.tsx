import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Check, Copy, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const OutboxScreen: React.FC = () => {
  const open = useAppStore((s) => s.outboxOpen);
  const setOpen = useAppStore((s) => s.setOutboxOpen);
  const drafts = useAppStore((s) => s.outboxDrafts);
  const updateDraft = useAppStore((s) => s.updateOutboxDraft);
  const deleteDraft = useAppStore((s) => s.deleteOutboxDraft);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleApproveAndCopy = async (id: string, body: string) => {
    updateDraft(id, { status: 'approved' });
    try {
      await navigator.clipboard?.writeText(body);
    } catch {
      // clipboard unavailable
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/45"
          role="dialog"
          aria-modal="true"
          aria-labelledby="outbox-title"
        >
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="panel-surface w-full max-w-xl max-h-[84vh] rounded-xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--bb-border)] flex items-center justify-between">
              <div>
                <h2 id="outbox-title" className="font-display text-base font-bold text-[var(--bb-ink)]">
                  Outbox Draft Letters
                </h2>
                <p className="text-xs font-mono-num text-[var(--bb-muted)]">
                  Nothing leaves your device until you approve and copy
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Outbox"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto scroll-area p-6 space-y-4">
              {drafts.length === 0 && (
                <p className="text-sm text-center text-[var(--bb-muted)] py-8">
                  No drafts yet. Ask the Teller to draft a school note or society notice.
                </p>
              )}

              {drafts.map((d) => (
                <div key={d.id} className="panel-recessed rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs text-[var(--bb-muted)]">
                      {d.kind.replace('_', ' ')} · {d.createdAt}
                    </span>
                    <span
                      className="font-mono-num text-xs font-bold"
                      style={{ color: d.status === 'approved' ? 'var(--bb-saved)' : 'var(--bb-accent)' }}
                    >
                      {d.status.toUpperCase()}
                    </span>
                  </div>

                  <div>
                    <p className="text-sm font-bold text-[var(--bb-ink)]">{d.title}</p>
                    <p className="text-xs text-[var(--bb-muted)]">To: {d.recipient}</p>
                  </div>

                  <textarea
                    value={d.body}
                    onChange={(e) => updateDraft(d.id, { body: e.target.value })}
                    rows={5}
                    aria-label={`Edit letter ${d.title}`}
                    className="w-full p-3 rounded-lg bg-[var(--bb-surface)] border border-[var(--bb-border)] text-xs text-[var(--bb-ink)] leading-relaxed"
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleApproveAndCopy(d.id, d.body)}
                      className="flex-1 min-h-[38px] px-3 rounded-lg font-semibold text-xs inline-flex items-center justify-center gap-1.5"
                      style={{ backgroundColor: 'var(--bb-accent)', color: 'var(--bb-accent-ink)' }}
                    >
                      {copiedId === d.id ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedId === d.id ? 'Approved & Copied' : 'Approve & copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDraft(d.id)}
                      aria-label={`Discard ${d.title}`}
                      className="min-w-[38px] min-h-[38px] px-3 rounded-lg border border-[var(--bb-border)] bg-[var(--bb-surface)] text-xs font-semibold text-[var(--bb-over)] inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
