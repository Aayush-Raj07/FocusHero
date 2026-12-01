import { addDays } from './date';
import { targetForDate } from './heatmap';
import type { Activity, ActivityTarget, CountEntry, HeatmapLevel, TimeEntry } from '../types';

export function entrySecondsForDate(entries: TimeEntry[], activityId: string, dateKey: string): number {
  let total = 0;
  for (const entry of entries) {
    if (entry.activityId === activityId && entry.localDate === dateKey) {
      total += entry.durationSeconds;
    }
  }
  return total;
}

export function entriesForDate(
  entries: TimeEntry[],
  activityId: string,
  dateKey: string,
): TimeEntry[] {
  return entries
    .filter((entry) => entry.activityId === activityId && entry.localDate === dateKey)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export function dailyTotalsForYear(
  entries: TimeEntry[],
  activityId: string,
  year: number,
): Map<string, number> {
  const prefix = `${year}-`;
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.activityId !== activityId) continue;
    if (!entry.localDate.startsWith(prefix)) continue;
    totals.set(entry.localDate, (totals.get(entry.localDate) ?? 0) + entry.durationSeconds);
  }
  return totals;
}

export function activityYearSeconds(
  entries: TimeEntry[],
  activityId: string,
  year: number,
): number {
  let total = 0;
  const prefix = `${year}-`;
  for (const entry of entries) {
    if (entry.activityId === activityId && entry.localDate.startsWith(prefix)) {
      total += entry.durationSeconds;
    }
  }
  return Math.max(0, total);
}

/* ------------------------------- count helpers */

export function countEntriesForActivity(entries: CountEntry[], activityId: string): CountEntry[] {
  return entries.filter((e) => e.activityId === activityId);
}

export function countDayTotalFor(entries: CountEntry[], activityId: string, dateKey: string): number {
  let total = 0;
  for (const e of entries) {
    if (e.activityId === activityId && e.localDate === dateKey) total += e.amount;
  }
  return Math.max(0, total);
}

export function countHeatmapLevel(
  entries: CountEntry[],
  activityId: string,
  dateKey: string,
  mode: 'target' | 'adaptive' | 'activity',
  targetMinutes?: number,
  dayTotalOverride?: number,
): HeatmapLevel {
  const dayTotal = dayTotalOverride ?? entries.filter((e) => e.activityId === activityId && e.localDate === dateKey).reduce((sum, e) => sum + e.amount, 0);

  // If no data for this day, return level 0 (empty)
  if (dayTotal === 0 && mode !== 'activity') return 0;

  // Activity mode: any recorded day is active (level 3)
  if (mode === 'activity') return 3;

  // Daily target mode: % of target
  if (mode === 'target' && targetMinutes != null && targetMinutes > 0) {
    const percentage = Math.min(100, (dayTotal / targetMinutes) * 100);
    if (percentage >= 75) return 4;
    if (percentage >= 50) return 3;
    if (percentage >= 25) return 2;
    if (percentage > 0) return 1;
    return 0;
  }

  // Adaptive mode: relative to historical data
  // Compute 80th percentile of all day totals as the 'high water mark'
  const allTotals = entries
    .filter((e) => e.activityId === activityId)
    .map((e) => e.amount)
    .filter((a) => a > 0);
  if (allTotals.length === 0) return 0;
  const sorted = allTotals.sort((a, b) => a - b);
  const percentileIndex = Math.ceil((sorted.length * 0.8) - 1);
  const highWaterMark = sorted[percentileIndex];
  if (highWaterMark <= 0) return 0;
  const ratio = Math.min(1, dayTotal / highWaterMark);
  if (ratio >= 0.75) return 4;
  if (ratio >= 0.5) return 3;
  if (ratio >= 0.25) return 2;
  if (ratio > 0) return 1;
  return 0;
}

export function countDailyTotalsForYear(entries: CountEntry[], activityId: string, year: number): Map<string, number> {
  const prefix = `${year}-`;
  const totals = new Map<string, number>();
  for (const e of entries) {
    if (e.activityId !== activityId) continue;
    if (!e.localDate.startsWith(prefix)) continue;
    totals.set(e.localDate, Math.max(0, (totals.get(e.localDate) ?? 0) + e.amount));
  }
  return totals;
}

export function countActivityYearTotal(entries: CountEntry[], activityId: string, year: number): number {
  let total = 0;
  const prefix = `${year}-`;
  for (const e of entries) {
    if (e.activityId === activityId && e.localDate.startsWith(prefix)) total += e.amount;
  }
  return Math.max(0, total);
}

export function countMonthTotal(entries: CountEntry[], activityId: string, year: number, month: number): number {
  const prefix = `${year}-${String(month).padStart(2, '0')}-`;
  let total = 0;
  for (const e of entries) {
    if (e.activityId === activityId && e.localDate.startsWith(prefix)) total += e.amount;
  }
  return Math.max(0, total);
}

export function countActiveDays(entries: CountEntry[], activityId: string, year: number): number {
  const prefix = `${year}-`;
  const days = new Set<string>();
  for (const e of entries) {
    if (e.activityId === activityId && e.localDate.startsWith(prefix) && e.amount !== 0) {
      // only count if day total >0; approximate
    }
  }
  // compute actual day totals
  const totals = countDailyTotalsForYear(entries, activityId, year);
  for (const [k, v] of totals) if (v > 0) days.add(k);
  return days.size;
}

export function countStreak(
  entries: CountEntry[],
  targets: ActivityTarget[],
  activityId: string,
  today: string,
): number {
  const totals = new Map<string, number>();
  for (const e of entries) {
    if (e.activityId !== activityId) continue;
    totals.set(e.localDate, Math.max(0, (totals.get(e.localDate) ?? 0) + e.amount));
  }
  const qualifies = (dateKey: string, amount: number): boolean => {
    const target = targetForDate(targets, activityId, dateKey)?.targetMinutes ?? null;
    if (target == null || target <= 0) return amount > 0;
    return amount >= target;
  };
  // reuse computeStreaks logic by converting to seconds? Use generic? We'll inline.
  const activeDays = new Set<string>();
  for (const [key, amt] of totals) {
    if (amt > 0 && key <= today && qualifies(key, amt)) activeDays.add(key);
  }
  let cursor = activeDays.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (activeDays.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  return current;
}

export interface StreakResult {
  current: number;
  longest: number;
}

/**
 * Streaks are derived from saved daily totals: consecutive local days that
 * count as complete. By default any positive time counts; a qualifier lets an
 * activity require its own historical daily target. Today is allowed to be
 * empty without breaking an ongoing streak, but zero-time days always break it.
 */
export function computeStreaks(
  dailyTotals: Map<string, number>,
  today: string,
  qualifies: (dateKey: string, seconds: number) => boolean = (_key, seconds) => seconds > 0,
): StreakResult {
  const activeDays = new Set<string>();
  for (const [key, seconds] of dailyTotals) {
    if (seconds > 0 && key <= today && qualifies(key, seconds)) activeDays.add(key);
  }

  let cursor = activeDays.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (activeDays.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  const sorted = [...activeDays].sort();
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const key of sorted) {
    run = previous && addDays(previous, 1) === key ? run + 1 : 1;
    if (run > longest) longest = run;
    previous = key;
  }

  return { current, longest };
}

function activityTotals(entries: TimeEntry[], activityId: string): Map<string, number> {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.activityId !== activityId) continue;
    totals.set(entry.localDate, (totals.get(entry.localDate) ?? 0) + entry.durationSeconds);
  }
  return totals;
}

/** A day counts when it met the target in effect on that date; targetless days count any time. */
function targetQualifier(targets: ActivityTarget[], activityId: string) {
  return (dateKey: string, seconds: number): boolean => {
    const targetMinutes = targetForDate(targets, activityId, dateKey)?.targetMinutes ?? null;
    if (targetMinutes == null || targetMinutes <= 0) return true;
    return seconds >= targetMinutes * 60;
  };
}

export function streakForActivity(
  entries: TimeEntry[],
  targets: ActivityTarget[],
  activityId: string,
  today: string,
): number {
  // Use the full history so a streak spanning New Year's Eve is preserved.
  return computeStreaks(
    activityTotals(entries, activityId),
    today,
    targetQualifier(targets, activityId),
  ).current;
}

export function longestStreakForActivity(
  entries: TimeEntry[],
  targets: ActivityTarget[],
  activityId: string,
  today: string,
): number {
  return computeStreaks(
    activityTotals(entries, activityId),
    today,
    targetQualifier(targets, activityId),
  ).longest;
}

export function activeActivities(activities: Activity[]): Activity[] {
  return activities
    .filter((activity) => activity.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function archivedActivities(activities: Activity[]): Activity[] {
  return activities
    .filter((activity) => activity.archivedAt !== null)
    .sort((a, b) => (a.archivedAt ?? 0) - (b.archivedAt ?? 0));
}
