import React, { useEffect, useRef, useState } from 'react';
import { Navigation, ZoomIn, ZoomOut, Layers } from 'lucide-react';
import type { HourlyPoint, SwarmCell } from '../core/api/types';
import { selectEarthProviderKind } from '../core/earth/provider';
import { getNeighborhoodRingCells } from '../core/privacy/coarsen';

interface HexMapCanvasProps {
  centerCell: string;
  neighborhood: string;
  hourly: HourlyPoint[];
  airGrid?: { cell: string; pm25: number }[];
  swarmCells: SwarmCell[];
  offline: boolean;
  earthViewEnabled: boolean;
  preferredProvider: 'auto' | '3d' | 'satellite' | 'static';
}

export const HexMapCanvas: React.FC<HexMapCanvasProps> = ({
  centerCell,
  neighborhood,
  hourly,
  airGrid = [],
  swarmCells,
  offline,
  earthViewEnabled,
  preferredProvider,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hourOffset, setHourOffset] = useState(0);
  const [zoom, setZoom] = useState(1);

  const selection = selectEarthProviderKind({
    preferred: preferredProvider,
    offline,
    strictPrivacy: !earthViewEnabled,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = (canvas.width = canvas.clientWidth * 2);
    const h = (canvas.height = canvas.clientHeight * 2);
    ctx.clearRect(0, 0, w, h);

    const pt = hourly[hourOffset] ?? hourly[0];
    const centerPm = pt?.pm25;
    const cells = getNeighborhoodRingCells(centerCell, 2);

    const cx = w / 2;
    const cy = h / 2;
    const radius = 44 * zoom;

    const axialOffsets: [number, number][] = [
      [0, 0],
      [1, 0],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [0, -1],
      [1, -1],
      [2, 0],
      [1, 1],
      [0, 2],
      [-1, 2],
      [-2, 2],
      [-2, 1],
      [-2, 0],
      [-1, -1],
      [0, -2],
      [1, -2],
      [2, -2],
      [2, -1],
    ];

    axialOffsets.forEach(([q, r], idx) => {
      const px = cx + radius * Math.sqrt(3) * (q + r / 2);
      const py = cy + radius * 1.5 * r;
      const cellId = cells[idx];
      const gridMatch = airGrid.find((g) => g.cell === cellId);
      const cellPm = idx === 0 ? centerPm : gridMatch?.pm25;
      const swarm = swarmCells.find((s) => s.cell === cellId);

      ctx.beginPath();
      for (let corner = 0; corner < 6; corner++) {
        const angle = (Math.PI / 180) * (60 * corner - 30);
        const vx = px + (radius - 2) * Math.cos(angle);
        const vy = py + (radius - 2) * Math.sin(angle);
        if (corner === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();

      if (typeof cellPm === 'number') {
        ctx.fillStyle =
          cellPm > 200
            ? 'rgba(185, 28, 28, 0.55)'
            : cellPm > 100
              ? 'rgba(15, 118, 110, 0.52)'
              : cellPm > 35
                ? 'rgba(20, 83, 45, 0.45)'
                : 'rgba(4, 120, 87, 0.48)';
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      }

      ctx.fill();
      ctx.strokeStyle = idx === 0 ? '#FFFFFF' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = idx === 0 ? 3 : 1.25;
      ctx.stroke();

      if (typeof cellPm === 'number') {
        ctx.fillStyle = '#F0FDF9';
        ctx.font = '600 18px IBM Plex Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(cellPm)}`, px, py + 6);
      } else if (idx === 0) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 14px IBM Plex Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('No data', px, py + 5);
      }

      if (swarm) {
        ctx.fillStyle = '#5EEAD4';
        ctx.beginPath();
        ctx.arc(px + 20, py - 18, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }, [centerCell, hourly, hourOffset, zoom, airGrid, swarmCells]);

  const activePoint = hourly[hourOffset] ?? hourly[0];
  const pointTimeLabel = activePoint
    ? `${new Date(activePoint.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${activePoint.pm25} ug/m3`
    : 'No live forecast cached';

  return (
    <div className="panel-surface rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--bb-border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--bb-ink)]">
          <Layers className="w-4 h-4 text-[var(--bb-accent)]" aria-hidden="true" />
          <span>{neighborhood} · H3 Cell {centerCell.slice(0, 9)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, z + 0.15))}
            aria-label="Zoom in map"
            className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg border border-[var(--bb-border)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, z - 0.15))}
            aria-label="Zoom out map"
            className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg border border-[var(--bb-border)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {selection.fallbackBanner && (
        <div className="px-4 py-2 text-xs bg-[var(--bb-receipt)] text-[var(--bb-muted)] border-b border-[var(--bb-border)]">
          {selection.fallbackBanner}
        </div>
      )}

      <div className="relative h-72 bg-[#091310]">
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          role="img"
          aria-label={
            activePoint
              ? `Hex cell map for ${neighborhood} showing ${activePoint.pm25} micrograms per cubic meter PM2.5, with ${swarmCells.length} reports.`
              : `Hex cell map for ${neighborhood} with no live forecast loaded.`
          }
        />
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs font-mono-num text-white/90 pointer-events-none">
          <span className="inline-flex items-center gap-1.5 bg-slate-950/75 px-2.5 py-1 rounded-md">
            <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
            {airGrid.length > 0 ? 'Community cell grid' : 'Your coarse cell only'}
          </span>
          <span className="bg-slate-950/75 px-2.5 py-1 rounded-md">{pointTimeLabel}</span>
        </div>
      </div>

      {hourly.length > 0 && (
        <div className="px-4 py-3 border-t border-[var(--bb-border)] space-y-1">
          <div className="flex items-center justify-between text-xs font-mono-num text-[var(--bb-muted)]">
            <span>Forecast timeline ({hourly.length}h)</span>
            <span>+{hourOffset}h</span>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(0, hourly.length - 1)}
            value={Math.min(hourOffset, Math.max(0, hourly.length - 1))}
            onChange={(e) => setHourOffset(Number(e.target.value))}
            aria-label="Forecast time scrubber"
            className="w-full accent-[var(--bb-accent)] min-h-[32px]"
          />
        </div>
      )}
    </div>
  );
};
