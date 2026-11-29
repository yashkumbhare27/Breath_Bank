import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Sliders, Calculator, Info } from 'lucide-react';
import type { MaskType, WhyPayload } from '../core/api/types';
import { computeIndoorConcentration, computeTimeBlockDose } from '../core/impact/models';
import { MASK_FACTORS } from '../core/budget/constants';

interface WhySheetProps {
  payload: WhyPayload | null;
  onClose: () => void;
}

export const WhySheet: React.FC<WhySheetProps> = ({ payload, onClose }) => {
  const [windowHours, setWindowHours] = useState<number>(payload?.baseParams?.windowOpenHours ?? 2);
  const [purifierOn, setPurifierOn] = useState<boolean>(payload?.baseParams?.purifierOn ?? true);
  const [maskType, setMaskType] = useState<MaskType>(payload?.baseParams?.maskType ?? 'none');

  useEffect(() => {
    const bp = payload?.baseParams;
    if (!bp) return;
    setWindowHours(bp.windowOpenHours);
    setPurifierOn(bp.purifierOn);
    setMaskType(bp.maskType);
  }, [payload?.id, payload?.baseParams]);

  const liveComputed = useMemo(() => {
    if (!payload?.baseParams) return null;
    const bp = payload.baseParams;
    const hoursOpen = Math.min(bp.hours, windowHours);
    const hoursClosed = Math.max(0, bp.hours - hoursOpen);

    const cOpen = computeIndoorConcentration({
      cOut: bp.cOut,
      windowsOpen: true,
      purifierOn,
      cadrM3h: bp.cadrM3h,
      roomVolumeM3: bp.roomVolumeM3,
    });
    const cClosed = computeIndoorConcentration({
      cOut: bp.cOut,
      windowsOpen: false,
      purifierOn,
      cadrM3h: bp.cadrM3h,
      roomVolumeM3: bp.roomVolumeM3,
    });

    const indoorDose = Math.round((cOpen * hoursOpen + cClosed * hoursClosed) * bp.ve * 10) / 10;
    const outdoorAdjusted = computeTimeBlockDose({
      cHere: bp.cOut,
      ve: bp.ve,
      hours: 1.5,
      maskType,
    });
    const combined = Math.round((indoorDose + outdoorAdjusted * (1 - 0.15)) * 10) / 10;
    const deltaVsBaseline = Math.round((bp.baselineDoseUg - indoorDose) * 10) / 10;

    return {
      cOpen,
      cClosed,
      indoorDose,
      combined,
      deltaVsBaseline,
      maskFactor: MASK_FACTORS[maskType].value,
    };
  }, [payload, windowHours, purifierOn, maskType]);

  return (
    <AnimatePresence>
      {payload && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/45"
          role="dialog"
          aria-modal="true"
          aria-labelledby="why-sheet-title"
        >
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="panel-surface w-full max-w-xl max-h-[85vh] rounded-xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--bb-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[var(--bb-accent)]" aria-hidden="true" />
                <h2 id="why-sheet-title" className="font-display text-base font-bold text-[var(--bb-ink)]">
                  Calculation Breakdown
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close calculation breakdown"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[var(--bb-ink)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto scroll-area p-6 space-y-5">
              <div className="pb-4 border-b border-[var(--bb-border)]">
                <p className="text-xs font-mono-num text-[var(--bb-muted)]">{payload.title}</p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono-num text-3xl font-bold text-[var(--bb-ink)]">
                    {payload.headlineNumber}
                  </span>
                  <span className="text-sm font-mono-num text-[var(--bb-muted)]">{payload.unit}</span>
                </div>
                <p className="mt-2 text-sm text-[var(--bb-ink)] leading-relaxed">{payload.plainSentence}</p>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--bb-muted)] mb-2">Stored Inputs</h3>
                <div className="divide-y divide-[var(--bb-border)] border-t border-b border-[var(--bb-border)] text-xs">
                  {payload.inputs.map((inp, i) => (
                    <div key={i} className="py-2 flex items-baseline justify-between gap-3">
                      <span className="text-[var(--bb-muted)]">
                        {inp.label}
                        {inp.timeOrNote ? ` (${inp.timeOrNote})` : ''}
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--bb-ink)]">{inp.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--bb-muted)] mb-1.5">Formula & Working</h3>
                <code className="block text-xs font-mono-num bg-[var(--bb-receipt)] border border-[var(--bb-border)] p-3 rounded-lg text-[var(--bb-ink)]">
                  {payload.formula}
                </code>
                <p className="mt-2 text-xs font-mono-num text-[var(--bb-ink)]">{payload.working}</p>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--bb-muted)] mb-1.5">Assumptions</h3>
                <ul className="space-y-1 text-xs text-[var(--bb-muted)]">
                  {payload.assumptions.map((a, i) => (
                    <li key={i}>
                      • {a.statement} <span className="opacity-75">[{a.source}]</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-[var(--bb-border)]">
                <h3 className="text-xs font-semibold text-[var(--bb-muted)] mb-1">Uncertainty range</h3>
                <p className="text-xs font-mono-num font-semibold text-[var(--bb-ink)]">
                  {payload.uncertainty.low} – {payload.uncertainty.high} {payload.uncertainty.unit}
                </p>
                <p className="text-xs text-[var(--bb-muted)] mt-0.5">{payload.uncertainty.note}</p>
              </div>

              {payload.baseParams && liveComputed && (
                <div className="panel-recessed rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--bb-ink)]">
                      <Sliders className="w-3.5 h-3.5 text-[var(--bb-accent)]" aria-hidden="true" />
                      <span>Interactive What-If Sandbox</span>
                    </span>
                    <span className="font-mono-num text-xs font-bold text-[var(--bb-saved)]">
                      Simulated: {liveComputed.indoorDose} ug
                    </span>
                  </div>

                  <div className="block text-xs text-[var(--bb-ink)]">
                    <div className="flex justify-between mb-1">
                      <label htmlFor="why-window-hours">Windows open ({windowHours}h)</label>
                      <span className="font-mono-num text-[var(--bb-muted)]">
                        {liveComputed.cOpen} open vs {liveComputed.cClosed} shut (ug/m3)
                      </span>
                    </div>
                    <input
                      id="why-window-hours"
                      type="range"
                      min={0}
                      max={8}
                      step={1}
                      value={windowHours}
                      onChange={(e) => setWindowHours(Number(e.target.value))}
                      className="w-full accent-[var(--bb-accent)] min-h-[32px]"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--bb-ink)]">Air purifier running</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={purifierOn}
                      onClick={() => setPurifierOn((v) => !v)}
                      className="min-h-[34px] px-3 rounded-lg font-mono-num text-xs font-semibold border border-[var(--bb-border)]"
                      style={{
                        backgroundColor: purifierOn ? 'var(--bb-saved)' : 'var(--bb-surface)',
                        color: purifierOn ? '#FFFFFF' : 'var(--bb-ink)',
                      }}
                    >
                      {purifierOn ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--bb-ink)]">Outdoor mask</span>
                    <div className="flex gap-1">
                      {(['none', 'surgical', 'n95'] as MaskType[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMaskType(m)}
                          className="min-h-[34px] px-2.5 rounded-lg text-xs font-mono-num uppercase border border-[var(--bb-border)]"
                          style={{
                            backgroundColor: maskType === m ? 'var(--bb-accent)' : 'var(--bb-surface)',
                            color: maskType === m ? 'var(--bb-accent-ink)' : 'var(--bb-ink)',
                          }}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="text-xs text-[var(--bb-muted)] flex items-start gap-1.5 pt-2 border-t border-[var(--bb-border)]">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Savings vs open-window baseline:{' '}
                      <strong className="font-mono-num text-[var(--bb-ink)]">
                        {liveComputed.deltaVsBaseline >= 0 ? `+${liveComputed.deltaVsBaseline}` : liveComputed.deltaVsBaseline} ug
                      </strong>
                      . Mask factor: {liveComputed.maskFactor}x.
                    </span>
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
