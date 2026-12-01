import { describe, expect, it } from 'vitest';
import {
  buildYearGrid,
  completionLevel,
  completionPercent,
  targetForDate,
} from './heatmap';
import type { ActivityTarget } from '../types';

function target(id: string, activityId: string, date: string, minutes: number | null): ActivityTarget {
  return { id, activityId, effectiveFromDate: date, targetMinutes: minutes, createdAt: 0 };
}

describe('completionLevel', () => {
  it('uses each activity’s own target so 3h/3h and 30m/30m both hit level 4', () => {
    expect(completionLevel(180 * 60, 180)).toBe(4);
    expect(completionLevel(30 * 60, 30)).toBe(4);
  });

  it('applies the thresholds at 25%, 50% and 75%', () => {
    expect(completionLevel(0, 60)).toBe(0);
    expect(completionLevel(1, 60)).toBe(1);
    expect(completionLevel(15 * 60 - 1, 60)).toBe(1);
    expect(completionLevel(15 * 60, 60)).toBe(2);
    expect(completionLevel(30 * 60 - 1, 60)).toBe(2);
    expect(completionLevel(30 * 60, 60)).toBe(3);
    expect(completionLevel(45 * 60 - 1, 60)).toBe(3);
    expect(completionLevel(45 * 60, 60)).toBe(4);
    expect(completionLevel(60 * 60, 60)).toBe(4);
  });

  it('caps visual intensity at level 4 while keeping the real percentage', () => {
    expect(completionLevel(5 * 3600, 60)).toBe(4);
    expect(completionPercent(90 * 60, 60)).toBe(150);
  });

  it('handles targetless activities without dividing by zero', () => {
    expect(completionLevel(0, null)).toBe(0);
    expect(completionLevel(1, null)).toBe(1);
    expect(completionLevel(3600, null)).toBe(1);
    expect(completionLevel(3600, 0)).toBe(1);
    expect(completionPercent(3600, null)).toBeNull();
    expect(completionPercent(3600, 0)).toBeNull();
  });
});

describe('targetForDate', () => {
  const targets = [
    target('t1', 'a', '2026-01-01', 180),
    target('t2', 'a', '2026-03-15', 30),
    target('t3', 'b', '2026-02-01', null),
  ];

  it('returns the latest target effective on or before the date', () => {
    expect(targetForDate(targets, 'a', '2025-12-31')).toBeNull();
    expect(targetForDate(targets, 'a', '2026-01-01')?.targetMinutes).toBe(180);
    expect(targetForDate(targets, 'a', '2026-03-14')?.targetMinutes).toBe(180);
    expect(targetForDate(targets, 'a', '2026-03-15')?.targetMinutes).toBe(30);
    expect(targetForDate(targets, 'a', '2026-12-31')?.targetMinutes).toBe(30);
    expect(targetForDate(targets, 'b', '2026-02-01')?.targetMinutes).toBeNull();
  });
});

describe('buildYearGrid', () => {
  it('builds every day of a leap year and of a normal year', () => {
    const leap = buildYearGrid({
      year: 2024,
      todayKey: '2026-01-01',
      timezone: 'Asia/Kolkata',
      getSeconds: () => 0,
      getTargetMinutes: () => null,
    });
    expect(leap.dayCount).toBe(366);
    expect(leap.weeks.flat().filter(Boolean)).toHaveLength(366);

    const normal = buildYearGrid({
      year: 2026,
      todayKey: '2026-01-01',
      timezone: 'Asia/Kolkata',
      getSeconds: () => 0,
      getTargetMinutes: () => null,
    });
    expect(normal.dayCount).toBe(365);
    expect(normal.weeks.flat().filter(Boolean)).toHaveLength(365);
  });

  it('starts every row on Monday and labels all twelve months once', () => {
    const grid = buildYearGrid({
      year: 2026,
      todayKey: '2026-11-30',
      timezone: 'Europe/London',
      getSeconds: () => 0,
      getTargetMinutes: () => null,
    });
    // Jan 1 2026 is a Thursday, so the first three cells are blank lead-ins.
    expect(grid.weeks[0][0]).toBeNull();
    expect(grid.weeks[0][3]?.dateKey).toBe('2026-01-01');
    expect(grid.weeks[0].length).toBe(7);
    expect(grid.monthLabels.map((month) => month.label)).toEqual([
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ]);
    expect(grid.monthLabels[0].week).toBe(0);
    expect(grid.monthLabels[11].week).toBeLessThan(grid.weekCount);
  });

  it('marks today and future dates and applies per-date targets', () => {
    const grid = buildYearGrid({
      year: 2026,
      todayKey: '2026-05-01',
      timezone: 'Asia/Kolkata',
      getSeconds: (date) => (date === '2026-05-01' ? 90 * 60 : date === '2026-04-30' ? 15 * 60 : 0),
      getTargetMinutes: () => 60,
    });
    const cells = grid.weeks.flat().filter((cell): cell is NonNullable<typeof cell> => cell !== null);
    const today = cells.find((cell) => cell.dateKey === '2026-05-01');
    const yesterday = cells.find((cell) => cell.dateKey === '2026-04-30');
    const tomorrow = cells.find((cell) => cell.dateKey === '2026-05-02');
    expect(today?.isToday).toBe(true);
    expect(today?.level).toBe(4);
    expect(today?.percent).toBe(150);
    expect(yesterday?.level).toBe(2);
    expect(tomorrow?.isFuture).toBe(true);
    expect(tomorrow?.level).toBe(0);
  });
});
