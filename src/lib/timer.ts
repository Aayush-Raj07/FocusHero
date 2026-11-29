import { splitIntervalByLocalDate } from './date';
import type { TimerSession } from '../types';

export function timerElapsedSeconds(timer: TimerSession, now = Date.now()): number {
  if (timer.status === 'paused') return Math.max(0, timer.accumulatedSeconds);
  if (timer.status === 'running' && timer.lastResumedAt != null) {
    return Math.max(0, timer.accumulatedSeconds + (now - timer.lastResumedAt) / 1000);
  }
  return Math.max(0, timer.accumulatedSeconds);
}

export function isTimerActive(timer: TimerSession): boolean {
  return timer.status === 'running' || timer.status === 'paused';
}

export interface TimerSplitResult {
  dateKey: string;
  seconds: number;
}

/** Active segments only; paused gaps are excluded. */
export function timerSegmentsUntil(timer: TimerSession, now: number): TimerSession['segments'] {
  const segments = timer.segments.map((segment) => ({ ...segment }));
  if (timer.status === 'running' && timer.lastResumedAt != null && now > timer.lastResumedAt) {
    segments.push({ start: timer.lastResumedAt, end: now });
  }
  return segments;
}

/** Splits a finished timer session across the local dates it actually ran on. */
export function splitTimerByDate(timer: TimerSession, timezone: string, now: number): TimerSplitResult[] {
  const totals = new Map<string, number>();
  for (const segment of timerSegmentsUntil(timer, now)) {
    const start = Math.max(segment.start, timer.startedAt);
    const end = segment.end;
    if (!(end > start)) continue;
    for (const slice of splitIntervalByLocalDate(start, end, timezone)) {
      totals.set(slice.dateKey, (totals.get(slice.dateKey) ?? 0) + slice.seconds);
    }
  }
  return [...totals.entries()]
    .map(([dateKey, seconds]) => ({ dateKey, seconds }))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}
