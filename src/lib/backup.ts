import {
  isValidDateKey,
  isValidTimeString,
  isValidTimezone,
} from './date';
import type {
  Activity,
  ActivityKind,
  ActivityTarget,
  AppData,
  CountEntry,
  CountEntrySource,
  DailyReview,
  EntrySource,
  TimeEntry,
  TimerSession,
  UserSettings,
} from '../types';

const SOURCES: EntrySource[] = ['timer', 'manual', 'adjustment'];
const COUNT_SOURCES: CountEntrySource[] = ['quick', 'custom', 'adjustment'];
const TIMER_STATUSES: TimerSession['status'][] = ['running', 'paused', 'saved', 'discarded'];
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export interface ParsedBackup {
  data: AppData;
  exportedAt: number | null;
}

type ParseResult = { ok: true; backup: ParsedBackup } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sanitizeActivity(raw: unknown): Activity | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  const name = str(raw.name);
  const emoji = str(raw.emoji);
  const color = str(raw.color);
  if (!id || !name || !emoji || !color || !HEX_COLOR.test(color)) return null;
  const kind: ActivityKind = raw.kind === 'count' ? 'count' : 'time';
  const heatmapMode =
    raw.heatmapMode === 'adaptive' || raw.heatmapMode === 'activity'
      ? raw.heatmapMode
      : 'target';
  return {
    id,
    name: name.slice(0, 60),
    emoji: emoji.slice(0, 12),
    color,
    kind,
    unit: kind === 'count' ? (str(raw.unit) ?? 'reps') : null,
    quickAdds: kind === 'count' && Array.isArray(raw.quickAdds) ? raw.quickAdds.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0) : undefined,
    supportsSets: kind === 'count' ? raw.supportsSets === true : undefined,
    heatmapMode: kind === 'count' ? heatmapMode : undefined,
    sortOrder: num(raw.sortOrder) ?? 0,
    createdAt: num(raw.createdAt) ?? Date.now(),
    updatedAt: num(raw.updatedAt) ?? Date.now(),
    archivedAt: num(raw.archivedAt),
  };
}

function sanitizeCountEntry(raw: unknown): CountEntry | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  const activityId = str(raw.activityId);
  const localDate = str(raw.localDate);
  const amount = num(raw.amount);
  const source = str(raw.source) as CountEntrySource | null;
  if (!id || !activityId || !localDate || !isValidDateKey(localDate)) return null;
  if (amount == null || amount === 0) return null;
  if (!source || !COUNT_SOURCES.includes(source)) return null;
  const sets = Array.isArray(raw.sets)
    ? raw.sets
        .map((s) => {
          if (!isRecord(s)) return null;
          const reps = num(s.reps);
          if (reps == null || reps <= 0) return null;
          return {
            id: str(s.id) ?? Math.random().toString(36).slice(2),
            reps: Math.round(reps),
            weight: num(s.weight) == null ? undefined : num(s.weight),
            note: str(s.note) ?? undefined,
          };
        })
        .filter((s): s is { id: string; reps: number; weight: number | undefined; note: string | undefined } => s !== null) as any
    : undefined;
  return {
    id,
    activityId,
    localDate,
    amount: Math.round(amount),
    source,
    note: str(raw.note) ?? undefined,
    sets: sets && sets.length > 0 ? (sets as any) : undefined,
    createdAt: num(raw.createdAt) ?? Date.now(),
    updatedAt: num(raw.updatedAt) ?? Date.now(),
  };
}

function sanitizeTarget(raw: unknown): ActivityTarget | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  const activityId = str(raw.activityId);
  const effectiveFromDate = str(raw.effectiveFromDate);
  if (!id || !activityId || !effectiveFromDate || !isValidDateKey(effectiveFromDate)) return null;
  const targetMinutes = raw.targetMinutes == null ? null : num(raw.targetMinutes);
  if (raw.targetMinutes != null && (targetMinutes == null || targetMinutes < 0)) return null;
  return {
    id,
    activityId,
    effectiveFromDate,
    targetMinutes: targetMinutes == null ? null : Math.round(targetMinutes),
    createdAt: num(raw.createdAt) ?? Date.now(),
  };
}

function sanitizeEntry(raw: unknown): TimeEntry | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  const activityId = str(raw.activityId);
  const localDate = str(raw.localDate);
  const durationSeconds = num(raw.durationSeconds);
  const source = str(raw.source) as EntrySource | null;
  if (!id || !activityId || !localDate || !isValidDateKey(localDate)) return null;
  if (durationSeconds == null || durationSeconds === 0) return null;
  if (!source || !SOURCES.includes(source)) return null;
  return {
    id,
    activityId,
    localDate,
    durationSeconds,
    source,
    timerSessionId: str(raw.timerSessionId) ?? undefined,
    note: str(raw.note) ?? undefined,
    createdAt: num(raw.createdAt) ?? Date.now(),
    updatedAt: num(raw.updatedAt) ?? Date.now(),
  };
}

function sanitizeTimer(raw: unknown): TimerSession | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  const activityId = str(raw.activityId);
  const status = str(raw.status) as TimerSession['status'] | null;
  const startedAt = num(raw.startedAt);
  if (!id || !activityId || !status || !TIMER_STATUSES.includes(status) || startedAt == null) return null;
  const segments = Array.isArray(raw.segments)
    ? raw.segments
        .map((segment) => {
          if (!isRecord(segment)) return null;
          const start = num(segment.start);
          const end = num(segment.end);
          if (start == null || end == null || end < start) return null;
          return { start, end };
        })
        .filter((segment): segment is { start: number; end: number } => segment !== null)
    : [];
  return {
    id,
    activityId,
    status,
    startedAt,
    lastResumedAt: num(raw.lastResumedAt),
    accumulatedSeconds: Math.max(0, num(raw.accumulatedSeconds) ?? 0),
    pausedAt: num(raw.pausedAt),
    endedAt: num(raw.endedAt),
    createdAt: num(raw.createdAt) ?? startedAt,
    updatedAt: num(raw.updatedAt) ?? Date.now(),
    segments,
  };
}

function sanitizeReview(raw: unknown): DailyReview | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  const localDate = str(raw.localDate);
  if (!id || !localDate || !isValidDateKey(localDate)) return null;
  return { id, localDate, reviewedAt: num(raw.reviewedAt) ?? Date.now() };
}

function sanitizeSettings(raw: unknown, fallback: UserSettings): UserSettings {
  if (!isRecord(raw)) return fallback;
  const timezone = str(raw.timezone);
  const reminderTime = str(raw.reminderTime);
  const permission = str(raw.notificationPermission);
  const lastNotifiedDate = str(raw.lastNotifiedDate);
  return {
    timezone: timezone && isValidTimezone(timezone) ? timezone : fallback.timezone,
    reminderEnabled: typeof raw.reminderEnabled === 'boolean' ? raw.reminderEnabled : false,
    reminderTime: reminderTime && isValidTimeString(reminderTime) ? reminderTime : '22:00',
    notificationPermission:
      permission === 'granted' || permission === 'denied' || permission === 'unsupported'
        ? permission
        : null,
    lastNotifiedDate: lastNotifiedDate && isValidDateKey(lastNotifiedDate) ? lastNotifiedDate : null,
  };
}

export function parseBackupJson(text: string, fallbackSettings: UserSettings): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (!isRecord(raw)) return { ok: false, error: 'This backup does not look like a FocusHero backup.' };
  if (!Array.isArray(raw.activities) || !Array.isArray(raw.entries)) {
    return { ok: false, error: 'This backup is missing its activities or time entries.' };
  }

  const activities = raw.activities
    .map(sanitizeActivity)
    .filter((activity): activity is Activity => activity !== null);
  if (activities.length === 0 && raw.activities.length > 0) {
    return { ok: false, error: 'No valid activities were found in this backup.' };
  }
  const activityIds = new Set(activities.map((activity) => activity.id));

  const targets = (Array.isArray(raw.targets) ? raw.targets : [])
    .map(sanitizeTarget)
    .filter((target): target is ActivityTarget => target !== null && activityIds.has(target.activityId));
  const entries = raw.entries
    .map(sanitizeEntry)
    .filter((entry): entry is TimeEntry => entry !== null && activityIds.has(entry.activityId));
  const countEntries = (Array.isArray(raw.countEntries) ? raw.countEntries : [])
    .map(sanitizeCountEntry)
    .filter((entry): entry is CountEntry => entry !== null && activityIds.has(entry.activityId));
  const timers = (Array.isArray(raw.timers) ? raw.timers : [])
    .map(sanitizeTimer)
    .filter((timer): timer is TimerSession => timer !== null && activityIds.has(timer.activityId));
  const reviews = (Array.isArray(raw.reviews) ? raw.reviews : [])
    .map(sanitizeReview)
    .filter((review): review is DailyReview => review !== null);

  return {
    ok: true,
    backup: {
      data: {
        version: 1,
        activities,
        targets,
        entries,
        countEntries,
        timers,
        reviews,
        settings: sanitizeSettings(raw.settings, fallbackSettings),
      },
      exportedAt: num(raw.exportedAt),
    },
  };
}

export interface ImportSummary {
  activities: number;
  targets: number;
  entries: number;
  countEntries: number;
  timers: number;
  reviews: number;
  duplicatesSkipped: number;
  activeTimersSkipped: number;
}

export interface ImportPreview extends ImportSummary {
  activitiesInFile: number;
  entriesInFile: number;
  timezoneChange: string | null;
}

export function previewImport(current: AppData, incoming: AppData): ImportPreview {
  const existingActivities = new Set(current.activities.map((activity) => activity.id));
  const existingTargets = new Set(current.targets.map((target) => target.id));
  const existingEntries = new Set(current.entries.map((entry) => entry.id));
  const existingCountEntries = new Set(current.countEntries.map((entry) => entry.id));
  const existingTimers = new Set(current.timers.map((timer) => timer.id));
  const existingReviews = new Set(current.reviews.map((review) => review.id));
  const targetKeys = new Set(
    current.targets.map((target) => `${target.activityId}|${target.effectiveFromDate}`),
  );

  let duplicatesSkipped = 0;
  let activeTimersSkipped = 0;
  const activities = incoming.activities.filter((activity) => {
    if (existingActivities.has(activity.id)) {
      duplicatesSkipped += 1;
      return false;
    }
    return true;
  });
  const targets = incoming.targets.filter((target) => {
    const key = `${target.activityId}|${target.effectiveFromDate}`;
    if (existingTargets.has(target.id) || targetKeys.has(key)) {
      duplicatesSkipped += 1;
      return false;
    }
    return true;
  });
  const entries = incoming.entries.filter((entry) => {
    if (existingEntries.has(entry.id)) {
      duplicatesSkipped += 1;
      return false;
    }
    return true;
  });
  const countEntries = incoming.countEntries.filter((entry) => {
    if (existingCountEntries.has(entry.id)) {
      duplicatesSkipped += 1;
      return false;
    }
    return true;
  });
  const timers = incoming.timers.filter((timer) => {
    if (timer.status === 'running' || timer.status === 'paused') {
      activeTimersSkipped += 1;
      return false;
    }
    if (existingTimers.has(timer.id)) {
      duplicatesSkipped += 1;
      return false;
    }
    return true;
  });
  const reviews = incoming.reviews.filter((review) => {
    if (existingReviews.has(review.id)) {
      duplicatesSkipped += 1;
      return false;
    }
    return true;
  });

  return {
    activities: activities.length,
    targets: targets.length,
    entries: entries.length,
    countEntries: countEntries.length,
    timers: timers.length,
    reviews: reviews.length,
    duplicatesSkipped,
    activeTimersSkipped,
    activitiesInFile: incoming.activities.length,
    entriesInFile: incoming.entries.length,
    timezoneChange:
      incoming.settings.timezone !== current.settings.timezone ? incoming.settings.timezone : null,
  };
}

export function mergeImport(
  current: AppData,
  incoming: AppData,
): { data: AppData; summary: ImportSummary } {
  const preview = previewImport(current, incoming);
  const activities = incoming.activities.filter(
    (activity) => !current.activities.some((existing) => existing.id === activity.id),
  );
  const targetKeys = new Set(
    current.targets.map((target) => `${target.activityId}|${target.effectiveFromDate}`),
  );
  const targets = incoming.targets.filter((target) => {
    const key = `${target.activityId}|${target.effectiveFromDate}`;
    if (targetKeys.has(key) || current.targets.some((existing) => existing.id === target.id)) {
      return false;
    }
    targetKeys.add(key);
    return true;
  });
  const entries = incoming.entries.filter(
    (entry) => !current.entries.some((existing) => existing.id === entry.id),
  );
  const countEntries = incoming.countEntries.filter(
    (entry) => !current.countEntries.some((existing) => existing.id === entry.id),
  );
  const timers = incoming.timers.filter(
    (timer) =>
      (timer.status === 'saved' || timer.status === 'discarded') &&
      !current.timers.some((existing) => existing.id === timer.id),
  );
  const reviews = incoming.reviews.filter(
    (review) => !current.reviews.some((existing) => existing.id === review.id),
  );

  const merged: AppData = {
    version: 1,
    activities: [...current.activities, ...activities],
    targets: [...current.targets, ...targets],
    entries: [...current.entries, ...entries],
    countEntries: [...current.countEntries, ...countEntries],
    timers: [...current.timers, ...timers],
    reviews: [...current.reviews, ...reviews],
    settings: {
      ...incoming.settings,
      notificationPermission: current.settings.notificationPermission,
      lastNotifiedDate: current.settings.lastNotifiedDate,
    },
  };

  // Imported entries/targets may point to activities that already existed; that
  // is fine. Any orphaned records were already removed by backup validation.
  return {
    data: merged,
    summary: {
      activities: preview.activities,
      targets: preview.targets,
      entries: preview.entries,
      countEntries: preview.countEntries,
      timers: preview.timers,
      reviews: preview.reviews,
      duplicatesSkipped: preview.duplicatesSkipped,
      activeTimersSkipped: preview.activeTimersSkipped,
    },
  };
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function buildCsv(data: AppData): string {
  const activities = new Map(data.activities.map((activity) => [activity.id, activity]));
  const rows = [...data.entries]
    .filter((entry) => activities.has(entry.activityId))
    .sort((a, b) => a.localDate.localeCompare(b.localDate) || a.createdAt - b.createdAt)
    .map((entry) => {
      const activity = activities.get(entry.activityId)!;
      const minutes = (entry.durationSeconds / 60).toFixed(2).replace(/\.?0+$/, '');
      return [
        activity.name,
        entry.localDate,
        minutes,
        entry.source,
        entry.note ?? '',
      ].map((value) => csvEscape(String(value))).join(',');
    });
  return ['activity,date,duration_minutes,source,note', ...rows].join('\n');
}

export function buildBackupJson(data: AppData): string {
  return JSON.stringify(
    {
      ...data,
      app: 'FocusHero',
      exportedAt: Date.now(),
      settings: {
        ...data.settings,
        notificationPermission: undefined,
        lastNotifiedDate: undefined,
      },
    },
    null,
    2,
  );
}
