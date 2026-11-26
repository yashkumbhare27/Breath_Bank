import React from 'react';
import { motion } from 'motion/react';

interface BreathRingProps {
  allowanceUg: number;
  usedUg: number;
  savedUg: number;
  achievableSavingUg: number;
  savedPct: number;
  simpleMode?: boolean;
  emergencyMode?: boolean;
  headlineOverride?: string;
  onInspectBalance?: () => void;
  size?: number;
}

export const BreathRing: React.FC<BreathRingProps> = ({
  allowanceUg,
  usedUg,
  savedUg,
  achievableSavingUg,
  savedPct,
  simpleMode = false,
  emergencyMode = false,
  headlineOverride,
  onInspectBalance,
  size = 212,
}) => {
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.42;
  const innerR = size * 0.32;
  const outerCirc = 2 * Math.PI * outerR;
  const innerCirc = 2 * Math.PI * innerR;

  const ratio = allowanceUg > 0 ? usedUg / allowanceUg : 0;
  const firstLapPct = Math.min(1, ratio);
  const secondLapPct = ratio > 1 ? Math.min(1, ratio - 1) : 0;
  const isOver = usedUg > allowanceUg;
  const balance = Math.round((allowanceUg - usedUg) * 10) / 10;

  const savingsRatio = achievableSavingUg > 0 ? Math.min(1, savedUg / achievableSavingUg) : 0;

  const ariaSummary = isOver
    ? `Over today's ${allowanceUg} microgram clean-air allowance by ${Math.abs(balance)} micrograms. ${savedUg} micrograms saved (${savedPct}%).`
    : `${balance} micrograms left today out of ${allowanceUg} microgram allowance. ${savedUg} micrograms saved.`;

  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={onInspectBalance}
        aria-label={`${ariaSummary} Click to inspect calculation.`}
        className="relative group focus-visible:outline-none rounded-full p-1 transition-transform active:scale-[0.99]"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90 overflow-visible"
          role="img"
          aria-hidden="true"
        >
          <circle
            cx={cx}
            cy={cy}
            r={outerR}
            fill="none"
            stroke="var(--bb-border)"
            strokeWidth={11}
          />

          <motion.circle
            cx={cx}
            cy={cy}
            r={outerR}
            fill="none"
            stroke={isOver ? 'var(--bb-over)' : 'var(--bb-accent)'}
            strokeWidth={11}
            strokeLinecap="butt"
            strokeDasharray={outerCirc}
            initial={{ strokeDashoffset: outerCirc }}
            animate={{ strokeDashoffset: outerCirc * (1 - firstLapPct) }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          />

          {secondLapPct > 0 && (
            <motion.circle
              cx={cx}
              cy={cy}
              r={outerR}
              fill="none"
              stroke="var(--bb-over)"
              strokeWidth={5}
              strokeLinecap="butt"
              strokeDasharray={outerCirc}
              initial={{ strokeDashoffset: outerCirc }}
              animate={{ strokeDashoffset: outerCirc * (1 - secondLapPct) }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1], delay: 0.08 }}
            />
          )}

          <circle
            cx={cx}
            cy={cy}
            r={innerR}
            fill="none"
            stroke="var(--bb-border)"
            strokeWidth={7}
          />

          <motion.circle
            cx={cx}
            cy={cy}
            r={innerR}
            fill="none"
            stroke="var(--bb-saved)"
            strokeWidth={7}
            strokeLinecap="butt"
            strokeDasharray={innerCirc}
            initial={{ strokeDashoffset: innerCirc }}
            animate={{ strokeDashoffset: innerCirc * (1 - savingsRatio) }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1], delay: 0.06 }}
          />
        </svg>

        <div
          className="absolute inset-0 flex flex-col items-center justify-center text-center px-5"
          aria-live="polite"
        >
          <span className="text-xs font-medium text-[var(--bb-muted)]">
            {emergencyMode
              ? 'Saved today'
              : isOver
                ? simpleMode
                  ? 'Over limit'
                  : 'Over allowance'
                : 'Left today'}
          </span>

          <span className="font-mono-num text-3xl font-bold tracking-tight leading-none mt-1 text-[var(--bb-ink)]">
            {headlineOverride ?? (emergencyMode ? `${savedUg}` : `${Math.abs(balance)}`)}
            <span className="text-sm font-normal ml-1 text-[var(--bb-muted)]">ug</span>
          </span>

          <span className="mt-1.5 text-xs font-mono-num text-[var(--bb-saved)] font-semibold">
            {isOver ? `${savedPct}% saved` : `+${savedUg} ug saved`}
          </span>

          <span className="mt-1 text-[11px] text-[var(--bb-accent)] opacity-80 group-hover:underline">
            Inspect math
          </span>
        </div>
      </button>
    </div>
  );
};
