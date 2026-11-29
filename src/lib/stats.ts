import { addDays } from './date';
import type { Activity, TimeEntry } from '../types';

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

export interface StreakResult {
  current: number;
  longest: number;
}

/**
 * Streaks are derived from saved daily totals: consecutive local days with any
 * positive logged time. Today is allowed to be empty without breaking an
 * ongoing streak, but zero-time days always break it.
 */
export function computeStreaks(
  dailyTotals: Map<string, number>,
  today: string,
): StreakResult {
  const activeDays = new Set<string>();
  for (const [key, seconds] of dailyTotals) {
    if (seconds > 0 && key <= today) activeDays.add(key);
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

export function streakForActivity(entries: TimeEntry[], activityId: string, today: string): number {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.activityId !== activityId) continue;
    if (!entry.localDate.startsWith(`${today.slice(0, 4)}-`)) continue;
    totals.set(entry.localDate, (totals.get(entry.localDate) ?? 0) + entry.durationSeconds);
  }
  // Use the full history so a streak spanning New Year's Eve is preserved.
  const all = new Map<string, number>();
  for (const entry of entries) {
    if (entry.activityId !== activityId) continue;
    all.set(entry.localDate, (all.get(entry.localDate) ?? 0) + entry.durationSeconds);
  }
  return computeStreaks(all, today).current;
}

export function longestStreakForActivity(
  entries: TimeEntry[],
  activityId: string,
  today: string,
): number {
  const all = new Map<string, number>();
  for (const entry of entries) {
    if (entry.activityId !== activityId) continue;
    all.set(entry.localDate, (all.get(entry.localDate) ?? 0) + entry.durationSeconds);
  }
  return computeStreaks(all, today).longest;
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
