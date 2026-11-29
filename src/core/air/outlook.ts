import type { AirSnapshot, Outlook } from '../api/types';
import { computeAqiFromPm25 } from './aqi';

function fmtHour(h: number): string {
  return `${String(Math.max(0, Math.min(23, h))).padStart(2, '0')}:00`;
}

function findBestAndWorstPoints(day1: AirSnapshot['hourly'], firstPoint: AirSnapshot['hourly'][number]) {
  let worst = firstPoint;
  let best = firstPoint;
  for (const pt of day1) {
    if (pt.pm25 > worst.pm25) worst = pt;
    if (pt.pm25 < best.pm25) best = pt;
  }

  // Prefer daytime window (09..19) for outdoor best window if one exists with near-minimal PM2.5
  const daytime = day1.filter((pt) => {
    const h = new Date(pt.t).getHours();
    return h >= 9 && h <= 19;
  });
  const firstDaytime = daytime[0];
  if (firstDaytime) {
    let bestDay = firstDaytime;
    for (const pt of daytime) {
      if (pt.pm25 < bestDay.pm25) bestDay = pt;
    }
    if (bestDay.pm25 <= best.pm25 * 1.15) {
      best = bestDay;
    }
  }
  return { best, worst };
}

function detectInversionWindows(day1: AirSnapshot['hourly'], currentPm25: number) {
  const sortedPm = [...day1].map((p) => p.pm25).sort((a, b) => a - b);
  const medianPm = sortedPm[Math.floor(sortedPm.length / 2)] ?? currentPm25;
  const peakThreshold = Math.max(medianPm * 1.12, 35);

  const inversionWindows: { start: string; end: string }[] = [];
  let spanStart: number | null = null;
  for (const pt of day1) {
    const h = new Date(pt.t).getHours();
    const isPeak = pt.pm25 >= peakThreshold || (pt.blh !== undefined && pt.blh < 320 && pt.pm25 > 20);
    if (isPeak && spanStart === null) {
      spanStart = h;
    } else if (!isPeak && spanStart !== null) {
      inversionWindows.push({ start: fmtHour(spanStart), end: fmtHour(h) });
      spanStart = null;
    }
  }
  if (spanStart !== null) {
    inversionWindows.push({ start: fmtHour(spanStart), end: '23:59' });
  }
  return inversionWindows;
}

export function buildOutlookFromSnapshot(snapshot: AirSnapshot | null): Outlook | null {
  if (!snapshot || !snapshot.hourly || snapshot.hourly.length === 0) return null;

  const day1 = snapshot.hourly.slice(0, 24);
  const firstPoint = day1[0];
  if (!firstPoint) return null;

  const { best, worst } = findBestAndWorstPoints(day1, firstPoint);
  const worstHour = new Date(worst.t).getHours();
  const bestHour = new Date(best.t).getHours();
  const inversionWindows = detectInversionWindows(day1, snapshot.current.pm25);

  const { band, subLabel } = computeAqiFromPm25(snapshot.current.pm25);
  const bestWin = {
    start: fmtHour(Math.max(0, bestHour - 1)),
    end: fmtHour(Math.min(23, bestHour + 2)),
    hour: bestHour,
    pm25: best.pm25,
  };
  const worstWin = {
    start: fmtHour(Math.max(0, worstHour - 1)),
    end: fmtHour(Math.min(23, worstHour + 2)),
    hour: worstHour,
    pm25: worst.pm25,
  };

  const cautions: string[] = [];
  if (band === 'smog' || band === 'severe') {
    cautions.push(`Ambient conditions are ${subLabel} (${snapshot.current.pm25} ug/m3 PM2.5); keep windows closed during peak hours.`);
  }
  if (worst.wind !== undefined && worst.wind < 4) {
    cautions.push(`Low wind speed (${worst.wind} km/h around ${fmtHour(worstHour)}) slows particle dispersion.`);
  }
  if (snapshot.current.o3 > 65) {
    cautions.push(`Elevated ozone (${snapshot.current.o3} ppb) in afternoon sun.`);
  }
  if (cautions.length === 0) {
    cautions.push(`Lowest forecast PM2.5 is around ${fmtHour(bestHour)} (${best.pm25} ug/m3).`);
  }

  return {
    cell: snapshot.cell,
    generatedAt: snapshot.fetchedAt,
    worstWindow: worstWin,
    bestWindow: bestWin,
    inversionWindows,
    summary: `Peak PM2.5 reaches ${worst.pm25} ug/m3 around ${fmtHour(worstHour)}; cleanest forecast window is ${bestWin.start}–${bestWin.end} (~${best.pm25} ug/m3).`,
    cautions,
  };
}
