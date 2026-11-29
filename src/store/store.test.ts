import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildYearGrid } from '../lib/heatmap';
import { targetForDate } from '../lib/heatmap';
import { addDays, todayKey } from '../lib/date';

class MemoryStorage {
  private map = new Map<string, string>();

  get length() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
  }

  getItem(key: string) {
    return this.map.get(key) ?? null;
  }

  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }

  removeItem(key: string) {
    this.map.delete(key);
  }

  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

const BASE = Date.parse('2026-05-01T18:00:00Z'); // 2026-05-01 23:30 in Kolkata

type StoreModule = typeof import('./store');
let store: StoreModule;

async function boot() {
  vi.resetModules();
  store = await import('./store');
  store.updateSettings({ timezone: 'Asia/Kolkata' });
}

function addActivity(targetMinutes: number | null = 180) {
  const result = store.addActivity({
    name: 'Coding',
    emoji: '💻',
    color: '#62A9E8',
    targetMinutes,
    targetEffectiveFrom: '2026-05-01',
  });
  if (!result.ok) throw new Error(result.error);
  return result.activity;
}

function advanceMinutes(minutes: number) {
  vi.setSystemTime(new Date(Date.now() + minutes * 60_000));
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(BASE);
  vi.stubGlobal('localStorage', new MemoryStorage());
  await boot();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('activity and target persistence', () => {
  it('creates, edits, archives and restores an activity', () => {
    const activity = addActivity(180);
    expect(store.getSnapshot().data.activities).toHaveLength(1);

    expect(store.updateActivity(activity.id, { name: 'Deep work', emoji: '🧠', color: '#B59AE8' }).ok).toBe(true);
    expect(store.getSnapshot().data.activities[0].name).toBe('Deep work');

    expect(store.setArchived(activity.id, true).ok).toBe(true);
    expect(store.activeActivities()).toHaveLength(0);
    expect(store.archivedActivities()).toHaveLength(1);

    expect(store.setArchived(activity.id, false).ok).toBe(true);
    expect(store.activeActivities()).toHaveLength(1);
  });

  it('keeps target history when a new target starts', () => {
    const activity = addActivity(null);
    expect(store.setActivityTarget(activity.id, 60, '2026-01-01').ok).toBe(true);
    expect(store.setActivityTarget(activity.id, 30, '2026-03-01').ok).toBe(true);

    const targets = store.getSnapshot().data.targets;
    expect(targetForDate(targets, activity.id, '2026-02-28')?.targetMinutes).toBe(60);
    expect(targetForDate(targets, activity.id, '2026-03-01')?.targetMinutes).toBe(30);
  });

  it('rejects future target effective dates', () => {
    const activity = addActivity(null);
    expect(store.setActivityTarget(activity.id, 60, '2026-05-02').ok).toBe(false);
  });

  it('persists data across a module reload (browser restart)', async () => {
    const activity = addActivity(180);
    expect(store.addManualTime(activity.id, '2026-05-01', 3600).ok).toBe(true);
    expect(store.getSnapshot().data.entries).toHaveLength(1);

    vi.resetModules();
    const reloaded = await import('./store');
    expect(reloaded.getSnapshot().data.activities[0].name).toBe('Coding');
    expect(reloaded.getSnapshot().data.entries[0].durationSeconds).toBe(3600);
    expect(reloaded.activeTimer()).toBeNull();
  });
});

describe('timer lifecycle', () => {
  it('only allows one active timer across all activities', () => {
    const first = addActivity(60);
    const second = store.addActivity({
      name: 'Piano',
      emoji: '🎹',
      color: '#78C99B',
      targetMinutes: 30,
    });
    if (!second.ok) throw new Error(second.error);

    expect(store.startTimer(first.id).ok).toBe(true);
    expect(store.startTimer(second.activity.id).ok).toBe(false);
    expect(store.activeTimer()?.activityId).toBe(first.id);
  });

  it('splits a midnight-crossing session across both dates and saves once', () => {
    const activity = addActivity(180);
    expect(store.startTimer(activity.id).ok).toBe(true);
    advanceMinutes(60);
    const result = store.stopTimer();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.savedSeconds).toBe(3600);

    const entries = store.getSnapshot().data.entries;
    expect(entries).toHaveLength(2);
    const byDate = Object.fromEntries(entries.map((entry) => [entry.localDate, entry.durationSeconds]));
    expect(byDate['2026-05-01']).toBe(1800);
    expect(byDate['2026-05-02']).toBe(1800);
    expect(entries.reduce((sum, entry) => sum + entry.durationSeconds, 0)).toBe(3600);
    expect(store.activeTimer()).toBeNull();
  });

  it('pauses, resumes and excludes paused time from the saved entry', () => {
    const activity = addActivity(180);
    expect(store.startTimer(activity.id).ok).toBe(true);
    advanceMinutes(10);
    expect(store.pauseTimer().ok).toBe(true);
    advanceMinutes(20);
    expect(store.resumeTimer()?.status).toBe('running');
    advanceMinutes(10);
    const result = store.stopTimer();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.savedSeconds).toBe(1200);
    // 23:40–00:00 and 00:00–00:10 in Kolkata: 10 minutes land on each date.
    expect(store.dayTotalSeconds(activity.id, '2026-05-01')).toBe(600);
    expect(store.dayTotalSeconds(activity.id, '2026-05-02')).toBe(600);
  });

  it('keeps a running timer recoverable after a reload', async () => {
    const activity = addActivity(60);
    expect(store.startTimer(activity.id).ok).toBe(true);
    advanceMinutes(5);

    vi.resetModules();
    const reloaded = await import('./store');
    const recovered = reloaded.activeTimer();
    expect(recovered?.activityId).toBe(activity.id);
    expect(recovered?.status).toBe('running');
    const result = reloaded.stopTimer();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.savedSeconds).toBe(300);
  });

  it('discards a session without logging time', () => {
    const activity = addActivity(60);
    store.startTimer(activity.id);
    advanceMinutes(30);
    expect(store.discardTimer().ok).toBe(true);
    expect(store.dayTotalSeconds(activity.id, '2026-05-01')).toBe(0);
    expect(store.activeTimer()).toBeNull();
  });
});

describe('manual logging and corrections', () => {
  it('combines timer and manual time and updates totals immediately', () => {
    const activity = addActivity(60);
    expect(store.addManualTime(activity.id, '2026-05-01', 40 * 60).ok).toBe(true);
    store.startTimer(activity.id);
    advanceMinutes(20);
    store.stopTimer();
    expect(store.dayTotalSeconds(activity.id, '2026-05-01')).toBe(3600);
  });

  it('rejects subtractions that would make the total negative', () => {
    const activity = addActivity(60);
    store.addManualTime(activity.id, '2026-05-01', 30 * 60);
    expect(store.subtractTime(activity.id, '2026-05-01', 45 * 60).ok).toBe(false);
    expect(store.dayTotalSeconds(activity.id, '2026-05-01')).toBe(1800);
    expect(store.subtractTime(activity.id, '2026-05-01', 10 * 60).ok).toBe(true);
    expect(store.dayTotalSeconds(activity.id, '2026-05-01')).toBe(1200);
  });

  it('rejects future dates and zero-length entries', () => {
    const activity = addActivity(60);
    expect(store.addManualTime(activity.id, '2026-05-02', 600).ok).toBe(false);
    expect(store.addManualTime(activity.id, '2026-05-01', 0).ok).toBe(false);
    expect(store.addManualTime(activity.id, 'not-a-date', 600).ok).toBe(false);
  });

  it('edits and deletes entries with total validation', () => {
    const activity = addActivity(60);
    store.addManualTime(activity.id, '2026-05-01', 1800);
    store.addManualTime(activity.id, '2026-05-01', 900);
    const [first, second] = store.getSnapshot().data.entries;

    expect(store.updateEntry(first.id, { durationSeconds: 2400 }).ok).toBe(true);
    expect(store.dayTotalSeconds(activity.id, '2026-05-01')).toBe(3300);
    expect(store.deleteEntry(second.id).ok).toBe(true);
    expect(store.dayTotalSeconds(activity.id, '2026-05-01')).toBe(2400);
  });

  it('derives heatmap levels from the activity’s own target', () => {
    const activity = addActivity(180);
    store.addManualTime(activity.id, '2026-05-01', 180 * 60);
    const data = store.getSnapshot().data;
    const grid = buildYearGrid({
      year: 2026,
      todayKey: '2026-05-01',
      timezone: 'Asia/Kolkata',
      getSeconds: (dateKey) =>
        data.entries
          .filter((entry) => entry.activityId === activity.id && entry.localDate === dateKey)
          .reduce((sum, entry) => sum + entry.durationSeconds, 0),
      getTargetMinutes: (dateKey) => targetForDate(data.targets, activity.id, dateKey)?.targetMinutes ?? null,
    });
    const today = grid.weeks.flat().find((cell) => cell?.dateKey === '2026-05-01');
    expect(today?.level).toBe(4);
    expect(today?.percent).toBe(100);
  });

  it('does not let a target change rewrite previous dates', () => {
    const activity = addActivity(null);
    store.setActivityTarget(activity.id, 60, '2026-01-01');
    store.addManualTime(activity.id, '2026-04-15', 30 * 60);
    store.setActivityTarget(activity.id, 30, '2026-04-20');
    const data = store.getSnapshot().data;
    expect(targetForDate(data.targets, activity.id, '2026-04-15')?.targetMinutes).toBe(60);
    expect(targetForDate(data.targets, activity.id, '2026-04-20')?.targetMinutes).toBe(30);
    expect(store.dayTotalSeconds(activity.id, '2026-04-15')).toBe(1800);
  });
});

describe('reviews and deletion', () => {
  it('records a review without inventing time', () => {
    const activity = addActivity(60);
    expect(store.addManualTime(activity.id, '2026-05-01', 600).ok).toBe(true);
    expect(store.finishReview('2026-05-01').ok).toBe(true);
    expect(store.getSnapshot().data.reviews).toHaveLength(1);
    expect(store.dayTotalSeconds(activity.id, '2026-05-01')).toBe(600);
    expect(store.finishReview('2026-05-02').ok).toBe(false);
  });

  it('deletes an activity with all its records after confirmation flow', () => {
    const activity = addActivity(60);
    store.addManualTime(activity.id, '2026-05-01', 600);
    store.finishReview('2026-05-01');
    expect(store.deleteActivity(activity.id).ok).toBe(true);
    const data = store.getSnapshot().data;
    expect(data.activities).toHaveLength(0);
    expect(data.entries).toHaveLength(0);
    expect(data.targets).toHaveLength(0);
    expect(data.reviews).toHaveLength(1);
  });

  it('reorders activities for both drag and menu controls', () => {
    const first = addActivity(60);
    const second = store.addActivity({ name: 'Piano', emoji: '🎹', color: '#78C99B', targetMinutes: 30 });
    if (!second.ok) throw new Error(second.error);
    expect(store.moveActivity(second.activity.id, -1).ok).toBe(true);
    expect(store.activeActivities()[0].id).toBe(second.activity.id);
    expect(store.reorderActivities(first.id, second.activity.id).ok).toBe(true);
    expect(store.activeActivities()[0].id).toBe(first.id);
  });

  it('computes today with the current timezone and rejects tomorrow', () => {
    expect(todayKey('Asia/Kolkata')).toBe('2026-05-01');
    expect(addDays('2026-05-01', 1)).toBe('2026-05-02');
  });
});
