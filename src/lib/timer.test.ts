import { describe, expect, it } from 'vitest';
import { splitTimerByDate, timerElapsedSeconds } from './timer';
import type { TimerSession } from '../types';

function session(overrides: Partial<TimerSession>): TimerSession {
  return {
    id: 'timer-1',
    activityId: 'coding',
    status: 'running',
    startedAt: 0,
    lastResumedAt: 0,
    accumulatedSeconds: 0,
    pausedAt: null,
    endedAt: null,
    createdAt: 0,
    updatedAt: 0,
    segments: [],
    ...overrides,
  };
}

describe('timerElapsedSeconds', () => {
  it('derives running time from timestamps rather than a tick counter', () => {
    const start = Date.parse('2026-05-01T10:00:00Z');
    const timer = session({ startedAt: start, lastResumedAt: start });
    expect(timerElapsedSeconds(timer, start + 65_000)).toBe(65);
  });

  it('excludes paused time and keeps accumulated active seconds', () => {
    const timer = session({
      status: 'paused',
      accumulatedSeconds: 125,
      lastResumedAt: null,
      pausedAt: Date.now(),
    });
    expect(timerElapsedSeconds(timer)).toBe(125);
  });
});

describe('splitTimerByDate', () => {
  it('splits active segments across midnights and excludes pause gaps', () => {
    const start = Date.parse('2026-05-01T18:00:00Z'); // 23:30 Kolkata
    const paused = Date.parse('2026-05-01T18:20:00Z'); // 23:50
    const resumed = Date.parse('2026-05-01T18:40:00Z'); // 00:10 next day
    const end = Date.parse('2026-05-01T19:10:00Z'); // 00:40 next day
    const timer = session({
      startedAt: start,
      lastResumedAt: resumed,
      accumulatedSeconds: 1200,
      segments: [{ start, end: paused }],
    });
    const splits = splitTimerByDate(timer, 'Asia/Kolkata', end);
    const byDate = Object.fromEntries(splits.map((split) => [split.dateKey, split.seconds]));
    expect(byDate['2026-05-01']).toBe(1200);
    expect(byDate['2026-05-02']).toBe(1800);
  });

  it('handles a paused session with no segment crossing midnight', () => {
    const start = Date.parse('2026-05-01T02:00:00Z');
    const end = Date.parse('2026-05-01T02:30:00Z');
    const timer = session({
      status: 'paused',
      startedAt: start,
      lastResumedAt: null,
      accumulatedSeconds: 1800,
      segments: [{ start, end }],
    });
    expect(splitTimerByDate(timer, 'UTC', end)).toEqual([
      { dateKey: '2026-05-01', seconds: 1800 },
    ]);
  });
});
