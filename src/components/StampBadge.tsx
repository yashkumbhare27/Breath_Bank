import React from 'react';
import type { StampCategory } from '../core/api/types';

interface StampBadgeProps {
  category: StampCategory;
}

const STAMP_LABELS: Record<StampCategory, { label: string; colorVar: string }> = {
  ROUTINE: { label: 'Routine', colorVar: 'var(--bb-accent)' },
  INDOOR: { label: 'Indoor', colorVar: 'var(--bb-saved)' },
  SWITCH: { label: 'Switch', colorVar: 'var(--bb-saved)' },
  COMMUNITY: { label: 'Community', colorVar: 'var(--bb-accent)' },
  EMERGENCY: { label: 'Emergency', colorVar: 'var(--bb-over)' },
};

export const StampBadge: React.FC<StampBadgeProps> = ({ category }) => {
  const meta = STAMP_LABELS[category];
  return (
    <span
      className="font-mono-num text-[11px] font-semibold tracking-tight whitespace-nowrap shrink-0"
      style={{ color: meta.colorVar }}
    >
      {meta.label}
    </span>
  );
};
