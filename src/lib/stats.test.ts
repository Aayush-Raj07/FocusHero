import { describe, expect, it } from 'vitest';
import { computeStreaks, streakForActivity } from './stats';
import type { ActivityTarget, TimeEntry } from '../types';

function totals(entries: Record<string, number>): Map<string, number> {
  return new Map(Object.entries(entries));
}

let entryCounter = 0;
function entry(activityId: string, localDate: string, seconds: number): TimeEntry {
  entryCounter += 1;
  return {
    id: `e${entryCounter}`,
    activityId,
    localDate,
    durationSeconds: seconds,
    source: 'manual',
    createdAt: 0,
    updatedAt: 0,
  };
}

function target(effectiveFromDate: string, targetMinutes: number): ActivityTarget {
  return {
    id: `t-${effectiveFromDate}-${targetMinutes}`,
    activityId: 'a',
    effectiveFromDate,
    targetMinutes,
    createdAt: 0,
  };
}

describe('computeStreaks', () => {
  it('counts consecutive days with any recorded time, including today', () => {
    const result = computeStreaks(
      totals({
        '2026-05-02': 60,
        '2026-05-01': 5,
        '2026-04-30': 1,
        '2026-04-29': 0,
        '2026-04-28': 900,
      }),
      '2026-05-02',
    );
    expect(result.current).toBe(3);
    expect(result.longest).toBe(3);
  });

  it('does not break an ongoing streak when today has no time yet', () => {
    const result = computeStreaks(
      totals({ '2026-05-01': 1200, '2026-04-30': 60 }),
      '2026-05-02',
    );
    expect(result.current).toBe(2);
  });

  it('returns zero when both today and yesterday are empty', () => {
    const result = computeStreaks(totals({ '2026-04-29': 600 }), '2026-05-02');
    expect(result.current).toBe(0);
    expect(result.longest).toBe(1);
  });

  it('ignores future dates and zero totals', () => {
    const result = computeStreaks(
      totals({ '2026-05-02': 0, '2026-05-03': 600, '2026-05-01': 600 }),
      '2026-05-02',
    );
    expect(result.current).toBe(1);
    expect(result.longest).toBe(1);
  });

  it('finds the longest historical streak across gaps', () => {
    const result = computeStreaks(
      totals({
        '2026-01-01': 60,
        '2026-01-02': 60,
        '2026-01-03': 60,
        '2026-01-06': 60,
        '2026-01-07': 60,
        '2026-05-01': 60,
      }),
      '2026-05-02',
    );
    expect(result.longest).toBe(3);
    expect(result.current).toBe(1);
  });
});

describe('target-aware streaks', () => {
  it('only counts days that met the daily target', () => {
    const entries = [entry('a', '2026-05-01', 30 * 60), entry('a', '2026-05-02', 30 * 60)];
    expect(streakForActivity(entries, [target('2026-01-01', 60)], 'a', '2026-05-03')).toBe(0);
  });

  it('counts consecutive days that met their own target, including overshoot', () => {
    const entries = [entry('a', '2026-05-01', 60 * 60), entry('a', '2026-05-02', 90 * 60)];
    expect(streakForActivity(entries, [target('2026-01-01', 60)], 'a', '2026-05-03')).toBe(2);
  });

  it('does not break yesterday’s streak while today is still incomplete', () => {
    const entries = [entry('a', '2026-05-01', 60 * 60), entry('a', '2026-05-02', 10 * 60)];
    expect(streakForActivity(entries, [target('2026-01-01', 60)], 'a', '2026-05-02')).toBe(1);
  });

  it('uses the target in effect on each historical date', () => {
    const entries = [entry('a', '2026-05-01', 30 * 60), entry('a', '2026-05-02', 60 * 60)];
    const targets = [target('2026-05-01', 30), target('2026-05-02', 120)];
    // May 1 met its 30m target; May 2 fell short of the new 120m target.
    expect(streakForActivity(entries, targets, 'a', '2026-05-02')).toBe(1);
  });

  it('counts any positive time on targetless days', () => {
    const entries = [entry('a', '2026-05-01', 60), entry('a', '2026-05-02', 5 * 60)];
    expect(streakForActivity(entries, [], 'a', '2026-05-03')).toBe(2);
  });
});
