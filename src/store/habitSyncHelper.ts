import type { AirSnapshot, DailyHabit, LedgerEntry, MemberProfile } from '../core/api/types';
import { createHabitPlannedEntry, formatLocalDateKey } from '../core/budget/ledgerMath';

export function isHabitDueNow(timeBlock: string, now: Date): boolean {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeBlock.trim());
  if (!match) return false;
  const targetH = Number(match[1]);
  const targetM = Number(match[2]);
  const currentTotalMin = now.getHours() * 60 + now.getMinutes();
  const targetTotalMin = targetH * 60 + targetM;
  return currentTotalMin >= targetTotalMin;
}

export function buildHabitEntryIfDue(params: {
  habit: DailyHabit;
  member: MemberProfile;
  snapshot: AirSnapshot | null;
  existingToday: LedgerEntry[];
  now?: Date;
}): LedgerEntry | null {
  const now = params.now ?? new Date();
  if (!params.habit.active) return null;
  if (!isHabitDueNow(params.habit.timeBlock, now)) return null;

  const todayKey = formatLocalDateKey(now);
  const alreadyPresent = params.existingToday.some(
    (e) => e.habitId === params.habit.id && e.dateKey === todayKey
  );
  if (alreadyPresent) return null;

  return createHabitPlannedEntry({
    habit: params.habit,
    member: params.member,
    snapshot: params.snapshot,
    now,
  });
}
