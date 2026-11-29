import React from 'react';
import { Pin, ChevronRight, Check, X } from 'lucide-react';
import type { LedgerEntry } from '../core/api/types';
import { StampBadge } from './StampBadge';

interface ReceiptTapeProps {
  children: React.ReactNode;
  tiltDeg?: number;
  className?: string;
}

export const ReceiptTape: React.FC<ReceiptTapeProps> = ({
  children,
  className = '',
}) => {
  return <div className={`panel-surface rounded-xl p-5 ${className}`}>{children}</div>;
};

interface ReceiptRowProps {
  entry: LedgerEntry;
  pinned?: boolean;
  onOpenWhy: (entry: LedgerEntry) => void;
  onTogglePin?: (entryId: string) => void;
  onConfirmPlanned?: (entryId: string) => void;
  onSkipPlanned?: (entryId: string) => void;
}

export const ReceiptRow: React.FC<ReceiptRowProps> = ({
  entry,
  pinned = false,
  onOpenWhy,
  onTogglePin,
  onConfirmPlanned,
  onSkipPlanned,
}) => {
  const isSaved = entry.type === 'saved';
  const isPlanned = entry.status === 'planned';

  return (
    <tr className="border-b border-[var(--bb-border)] last:border-b-0 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors">
      <td className="py-3 pl-4 pr-3 font-mono-num text-xs text-[var(--bb-muted)] whitespace-nowrap">
        {entry.time}
      </td>
      <td className="py-3 px-3 whitespace-nowrap">
        <div className="inline-flex items-center gap-1.5">
          <StampBadge category={entry.stamp} />
          <span
            className="font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded border border-[var(--bb-border)]"
            style={{
              backgroundColor: isPlanned ? 'transparent' : 'var(--bb-receipt)',
              color: isPlanned ? 'var(--bb-accent)' : 'var(--bb-muted)',
            }}
          >
            {isPlanned ? 'Planned' : 'Logged'}
          </span>
        </div>
      </td>
      <td className="py-3 px-3 text-sm font-medium text-[var(--bb-ink)]">
        <button
          type="button"
          onClick={() => onOpenWhy(entry)}
          className="text-left hover:underline underline-offset-4 focus-visible:outline-none inline-flex items-center gap-1.5"
        >
          <span>{entry.title}</span>
          {pinned && (
            <span className="font-mono-num text-[11px] text-[var(--bb-accent)] font-semibold">
              · Pinned
            </span>
          )}
        </button>
      </td>
      <td className="py-3 px-3 text-right font-mono-num text-xs text-[var(--bb-muted)] whitespace-nowrap">
        {(() => {
          if (entry.emissionsKgCo2e <= 0) return '—';
          const prefix = isSaved ? '-' : '';
          return `${prefix}${entry.emissionsKgCo2e} kg`;
        })()}
      </td>
      <td
        className="py-3 px-3 text-right font-mono-num text-sm font-semibold whitespace-nowrap"
        style={{
          color: isSaved ? 'var(--bb-saved)' : 'var(--bb-accent)',
          opacity: isPlanned ? 0.72 : 1,
        }}
      >
        {isSaved ? '+' : '-'}
        {entry.breathUg} ug
      </td>
      <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
        <div className="inline-flex items-center gap-1">
          {isPlanned && onConfirmPlanned && onSkipPlanned && (
            <>
              <button
                type="button"
                onClick={() => onConfirmPlanned(entry.id)}
                aria-label={`Confirm ${entry.title}`}
                className="min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1"
                style={{ backgroundColor: 'var(--bb-saved)', color: '#FFFFFF' }}
              >
                <Check className="w-3 h-3" />
                <span>Done</span>
              </button>
              <button
                type="button"
                onClick={() => onSkipPlanned(entry.id)}
                aria-label={`Skip ${entry.title}`}
                className="min-h-[30px] px-2 rounded-md border border-[var(--bb-border)] text-[11px] font-medium text-[var(--bb-muted)] hover:text-[var(--bb-ink)] inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                <span>Skip</span>
              </button>
            </>
          )}
          {onTogglePin && (
            <button
              type="button"
              onClick={() => onTogglePin(entry.id)}
              aria-label={pinned ? `Unpin ${entry.title}` : `Pin ${entry.title}`}
              aria-pressed={pinned}
              className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-md text-[var(--bb-muted)] hover:text-[var(--bb-accent)] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Pin className={`w-3.5 h-3.5 ${pinned ? 'fill-current text-[var(--bb-accent)]' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenWhy(entry)}
            aria-label={`Inspect math for ${entry.title}`}
            className="min-h-[34px] px-2.5 rounded-md text-xs font-medium text-[var(--bb-accent)] hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center gap-1"
          >
            <span>Math</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </td>
    </tr>
  );
};
