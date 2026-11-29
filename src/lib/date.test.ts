import { describe, expect, it } from 'vitest';
import {
  addDays,
  dateKeyOf,
  formatLongDate,
  splitIntervalByLocalDate,
  startOfLocalDay,
  todayKey,
  weekdayMondayFirst,
  zonedTimeToUtc,
} from './date';

describe('timezone helpers', () => {
  it('derives local dates from UTC timestamps in the selected timezone', () => {
    const timestamp = Date.parse('2026-05-01T18:30:00Z');
    expect(dateKeyOf(timestamp, 'Asia/Kolkata')).toBe('2026-05-02');
    expect(dateKeyOf(timestamp, 'America/New_York')).toBe('2026-05-01');
    expect(todayKey('Asia/Kolkata', timestamp)).toBe('2026-05-02');
  });

  it('round-trips local midnight to UTC across offsets', () => {
    const kolkataMidnight = startOfLocalDay('2026-05-02', 'Asia/Kolkata');
    expect(new Date(kolkataMidnight).toISOString()).toBe('2026-05-01T18:30:00.000Z');

    const newYorkMidnight = startOfLocalDay('2026-03-08', 'America/New_York');
    expect(new Date(newYorkMidnight).toISOString()).toBe('2026-03-08T05:00:00.000Z');
  });

  it('handles DST transitions when converting wall-clock time', () => {
    // 2:30 AM does not exist on 2026-03-08 in New York; it resolves to the next valid instant.
    const springForward = zonedTimeToUtc(2026, 3, 8, 2, 30, 0, 'America/New_York');
    expect(dateKeyOf(springForward, 'America/New_York')).toBe('2026-03-08');
    expect(new Date(springForward).toISOString()).toBe('2026-03-08T07:30:00.000Z');
  });

  it('splits an interval across local midnight', () => {
    const start = Date.parse('2026-05-01T18:00:00Z'); // 23:30 in Kolkata
    const end = Date.parse('2026-05-01T19:00:00Z'); // 00:30 next day
    const slices = splitIntervalByLocalDate(start, end, 'Asia/Kolkata');
    expect(slices).toEqual([
      { dateKey: '2026-05-01', seconds: 1800 },
      { dateKey: '2026-05-02', seconds: 1800 },
    ]);
  });

  it('keeps a 23-hour DST day in one slice', () => {
    const start = Date.parse('2026-03-08T06:30:00Z'); // 01:30 EST
    const end = Date.parse('2026-03-08T07:30:00Z'); // 03:30 EDT
    const slices = splitIntervalByLocalDate(start, end, 'America/New_York');
    expect(slices).toHaveLength(1);
    expect(slices[0].dateKey).toBe('2026-03-08');
    expect(slices[0].seconds).toBe(3600);
  });

  it('adds days safely across month, year and leap boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2025-02-28', 1)).toBe('2025-03-01');
    expect(weekdayMondayFirst('2026-01-01')).toBe(3);
    expect(formatLongDate('2026-11-29')).toBe('Sunday, 29 November 2026');
  });
});
