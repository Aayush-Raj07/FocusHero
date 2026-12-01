import {
  addDays,
  daysInYear,
  formatMonthShort,
  isValidDateKey,
  parseDateKey,
  weekdayMondayFirst,
} from './date';
import type { ActivityTarget, HeatmapLevel } from '../types';

/** Centralised default thresholds (percent) for the four active levels. Tune here only. */
export const LEVEL_THRESHOLDS = {
  low: 25,
  medium: 50,
  high: 75,
} as const;

export function completionPercent(
  loggedSeconds: number,
  targetMinutes: number | null | undefined,
): number | null {
  if (targetMinutes == null || targetMinutes <= 0) return null;
  return (loggedSeconds / (targetMinutes * 60)) * 100;
}

/**
 * Heatmap intensity is based on this activity's own target, never a global
 * minute scale. 75% of the target already fills the square, and level 4 stays
 * capped visually if the user overshoots. A targetless activity shows level 1
 * for any positive time and never divides by zero.
 */
export function completionLevel(
  loggedSeconds: number,
  targetMinutes: number | null | undefined,
): HeatmapLevel {
  if (!(loggedSeconds > 0)) return 0;
  if (targetMinutes == null || targetMinutes <= 0) return 1;
  const percent = (loggedSeconds / (targetMinutes * 60)) * 100;
  if (percent < LEVEL_THRESHOLDS.low) return 1;
  if (percent < LEVEL_THRESHOLDS.medium) return 2;
  if (percent < LEVEL_THRESHOLDS.high) return 3;
  return 4;
}

/** The target record in effect on a date, or null when the activity was targetless then. */
export function targetForDate(
  targets: ActivityTarget[],
  activityId: string,
  dateKey: string,
): ActivityTarget | null {
  let best: ActivityTarget | null = null;
  for (const target of targets) {
    if (target.activityId !== activityId) continue;
    if (target.effectiveFromDate > dateKey) continue;
    if (!best || target.effectiveFromDate > best.effectiveFromDate) best = target;
  }
  return best;
}

export interface HeatmapCell {
  dateKey: string;
  day: number;
  level: HeatmapLevel;
  seconds: number;
  percent: number | null;
  targetMinutes: number | null;
  isToday: boolean;
  isFuture: boolean;
  isInYear: boolean;
}

export interface MonthLabel {
  week: number;
  label: string;
}

export interface YearGrid {
  year: number;
  weekCount: number;
  weeks: Array<Array<HeatmapCell | null>>;
  monthLabels: MonthLabel[];
  dayCount: number;
}

export interface BuildYearGridOptions {
  year: number;
  todayKey: string;
  timezone: string;
  getSeconds: (dateKey: string) => number;
  getTargetMinutes: (dateKey: string) => number | null;
  /** Optional custom level calculator. Defaults to completionLevel(seconds, targetMinutes). */
  getLevel?: (seconds: number, targetMinutes: number | null) => HeatmapLevel;
}

export function buildYearGrid({
  year,
  todayKey,
  getSeconds,
  getTargetMinutes,
  getLevel,
}: BuildYearGridOptions): YearGrid {
  const jan1 = `${year}-01-01`;
  const dec31 = `${year}-12-31`;
  const lead = weekdayMondayFirst(jan1);
  const totalDays = daysInYear(year);
  const weekCount = Math.ceil((lead + totalDays) / 7);
  const gridStart = addDays(jan1, -lead);

  const weeks: Array<Array<HeatmapCell | null>> = [];
  const monthLabels: MonthLabel[] = [];
  let lastMonth = 0;

  for (let week = 0; week < weekCount; week += 1) {
    const column: Array<HeatmapCell | null> = [];
    for (let day = 0; day < 7; day += 1) {
      const dateKey = addDays(gridStart, week * 7 + day);
      if (dateKey < jan1 || dateKey > dec31) {
        column.push(null);
        continue;
      }
      const seconds = getSeconds(dateKey);
      const targetMinutes = getTargetMinutes(dateKey);
      const level = getLevel ? getLevel(seconds, targetMinutes) : completionLevel(seconds, targetMinutes);
      column.push({
        dateKey,
        day,
        level,
        seconds,
        percent: completionPercent(seconds, targetMinutes),
        targetMinutes,
        isToday: dateKey === todayKey,
        isFuture: dateKey > todayKey,
        isInYear: true,
      });
      if (lastMonth !== parseDateKey(dateKey).month) {
        lastMonth = parseDateKey(dateKey).month;
        monthLabels.push({ week, label: formatMonthShort(lastMonth) });
      }
    }
    weeks.push(column);
  }

  return { year, weekCount, weeks, monthLabels, dayCount: totalDays };
}

/** All date keys of a year, used for CSV/empty states and tests. */
export function allDatesInYear(year: number): string[] {
  const keys: string[] = [];
  for (let month = 1; month <= 12; month += 1) {
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (let day = 1; day <= days; day += 1) {
      const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (isValidDateKey(key)) keys.push(key);
    }
  }
  return keys;
}
