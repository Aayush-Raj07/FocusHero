import { describe, expect, it } from 'vitest';
import { buildCsv, mergeImport, parseBackupJson, previewImport } from './backup';
import type { AppData, UserSettings } from '../types';

const settings: UserSettings = {
  timezone: 'Asia/Kolkata',
  reminderEnabled: true,
  reminderTime: '22:00',
  notificationPermission: null,
  lastNotifiedDate: null,
};

function makeData(): AppData {
  return {
    version: 1,
    activities: [
      {
        id: 'a1',
        name: 'Coding',
        emoji: '💻',
        color: '#62a9e8',
        sortOrder: 0,
        createdAt: 1,
        updatedAt: 1,
        archivedAt: null,
      },
    ],
    targets: [
      {
        id: 't1',
        activityId: 'a1',
        effectiveFromDate: '2026-01-01',
        targetMinutes: 180,
        createdAt: 1,
      },
    ],
    entries: [
      {
        id: 'e1',
        activityId: 'a1',
        localDate: '2026-05-01',
        durationSeconds: 3600,
        source: 'manual',
        note: 'Read, then "ship"',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    timers: [],
    reviews: [{ id: 'r1', localDate: '2026-05-01', reviewedAt: 1 }],
    countEntries: [],
    settings,
  };
}

describe('buildCsv', () => {
  it('exports entries with escaped names and notes', () => {
    const csv = buildCsv(makeData());
    const lines = csv.split('\n');
    expect(lines[0]).toBe('activity,date,duration_minutes,source,note');
    expect(lines[1]).toBe('Coding,2026-05-01,60,manual,"Read, then ""ship"""');
  });
});

describe('parseBackupJson', () => {
  it('rejects malformed files and missing roots', () => {
    expect(parseBackupJson('nope', settings).ok).toBe(false);
    expect(parseBackupJson('{"activities":[]}', settings).ok).toBe(false);
  });

  it('validates and normalises a backup', () => {
    const parsed = parseBackupJson(JSON.stringify(makeData()), settings);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.data.activities).toHaveLength(1);
    expect(parsed.backup.data.entries[0].durationSeconds).toBe(3600);
    expect(parsed.backup.data.settings.timezone).toBe('Asia/Kolkata');
  });

  it('drops orphaned entries and invalid records', () => {
    const data = makeData();
    data.entries.push({
      id: 'orphan',
      activityId: 'missing',
      localDate: '2026-05-01',
      durationSeconds: 60,
      source: 'manual',
      createdAt: 1,
      updatedAt: 1,
    });
    const parsed = parseBackupJson(JSON.stringify(data), settings);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.data.entries.map((entry) => entry.id)).toEqual(['e1']);
  });
});

describe('import merging', () => {
  it('never overwrites existing records and reports duplicates', () => {
    const current = makeData();
    const incoming = makeData();
    incoming.activities.push({
      id: 'a2',
      name: 'Piano',
      emoji: '🎹',
      color: '#78c99b',
      sortOrder: 1,
      createdAt: 2,
      updatedAt: 2,
      archivedAt: null,
    });
    incoming.entries.push({
      id: 'e2',
      activityId: 'a2',
      localDate: '2026-05-01',
      durationSeconds: 600,
      source: 'manual',
      createdAt: 2,
      updatedAt: 2,
    });
    incoming.targets.push({
      id: 't2',
      activityId: 'a2',
      effectiveFromDate: '2026-02-01',
      targetMinutes: 60,
      createdAt: 2,
    });

    const preview = previewImport(current, incoming);
    expect(preview.activities).toBe(1);
    expect(preview.entries).toBe(1);
    expect(preview.duplicatesSkipped).toBeGreaterThan(0);

    const { data, summary } = mergeImport(current, incoming);
    expect(data.activities).toHaveLength(2);
    expect(data.entries).toHaveLength(2);
    expect(data.entries.filter((entry) => entry.id === 'e1')).toHaveLength(1);
    expect(summary.activities).toBe(1);
  });

  it('skips target duplicates by activity and effective date even with new ids', () => {
    const current = makeData();
    const incoming = makeData();
    incoming.targets = [
      {
        id: 'different-id',
        activityId: 'a1',
        effectiveFromDate: '2026-01-01',
        targetMinutes: 999,
        createdAt: 5,
      },
    ];
    const { data } = mergeImport(current, incoming);
    expect(data.targets).toHaveLength(1);
    expect(data.targets[0].targetMinutes).toBe(180);
  });

  it('does not import live timers that could conflict with the current one', () => {
    const current = makeData();
    const incoming = makeData();
    incoming.timers = [
      {
        id: 'live',
        activityId: 'a1',
        status: 'running',
        startedAt: 1,
        lastResumedAt: 1,
        accumulatedSeconds: 0,
        pausedAt: null,
        endedAt: null,
        createdAt: 1,
        updatedAt: 1,
        segments: [],
      },
    ];
    const preview = previewImport(current, incoming);
    expect(preview.activeTimersSkipped).toBe(1);
    expect(mergeImport(current, incoming).data.timers).toHaveLength(0);
  });
});
