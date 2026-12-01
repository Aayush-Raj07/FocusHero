import { useSyncExternalStore } from 'react';
import {
  addDays,
  currentYear,
  detectTimezone,
  isValidDateKey,
  isValidTimeString,
  isValidTimezone,
  todayKey,
} from '../lib/date';
import { buildBackupJson, mergeImport, type ImportSummary, type ParsedBackup } from '../lib/backup';
import { splitTimerByDate, timerElapsedSeconds, timerSegmentsUntil } from '../lib/timer';
import {
  NATIVE_SAVED_AT_KEY,
  isNativeApp,
  mirrorNativeSnapshot,
  readNativeSnapshot,
} from '../lib/native-persist';
import type {
  Activity,
  ActivityKind,
  ActivityTarget,
  CountSet,
  AppData,
  AppDataSnapshot,
  CountEntry,
  CountEntrySource,
  TimeEntry,
  TimerSession,
  UserSettings,
} from '../types';

const STORAGE_KEY = 'focushero.data.v1';
const CORRUPT_KEY_PREFIX = 'focushero.corrupt.';

export function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const DEFAULT_SETTINGS: UserSettings = {
  timezone: detectTimezone(),
  reminderEnabled: false,
  reminderTime: '22:00',
  notificationPermission: null,
  lastNotifiedDate: null,
};

export function emptyData(): AppData {
  return {
    version: 1,
    activities: [],
    targets: [],
    entries: [],
    countEntries: [],
    timers: [],
    reviews: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export const PALETTE = ['#62A9E8', '#78C99B', '#B59AE8', '#E6BD7A', '#68C9CC', '#E88C9A', '#D7C56E', '#8FB7D9'];

export type ActionResult = { ok: true } | { ok: false; error: string };

let loadWarning: string | null = null;

function sanitizeSettings(raw: unknown): UserSettings {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_SETTINGS };
  const candidate = raw as Partial<UserSettings>;
  return {
    timezone:
      typeof candidate.timezone === 'string' && isValidTimezone(candidate.timezone)
        ? candidate.timezone
        : detectTimezone(),
    reminderEnabled: candidate.reminderEnabled === true,
    reminderTime:
      typeof candidate.reminderTime === 'string' && isValidTimeString(candidate.reminderTime)
        ? candidate.reminderTime
        : '22:00',
    notificationPermission:
      candidate.notificationPermission === 'granted' ||
      candidate.notificationPermission === 'denied' ||
      candidate.notificationPermission === 'unsupported'
        ? candidate.notificationPermission
        : null,
    lastNotifiedDate:
      typeof candidate.lastNotifiedDate === 'string' && isValidDateKey(candidate.lastNotifiedDate)
        ? candidate.lastNotifiedDate
        : null,
  };
}

function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyData();
    const parsed = JSON.parse(raw) as Partial<AppData>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.activities)) {
      throw new Error('Unexpected data shape');
    }
    return {
      version: 1,
      activities: Array.isArray(parsed.activities)
        ? parsed.activities.map((a: any) => ({
            ...a,
            kind: a?.kind === 'count' ? 'count' : 'time',
            unit: a?.unit ?? null,
            quickAdds: Array.isArray(a?.quickAdds) ? a.quickAdds : undefined,
          }))
        : [],
      targets: Array.isArray(parsed.targets) ? parsed.targets : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      countEntries: Array.isArray((parsed as any).countEntries) ? (parsed as any).countEntries : [],
      timers: Array.isArray(parsed.timers) ? parsed.timers : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      settings: sanitizeSettings(parsed.settings),
    };
  } catch (error) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) localStorage.setItem(`${CORRUPT_KEY_PREFIX}${Date.now()}`, raw);
    } catch {
      // Best-effort copy; ignore quota failures.
    }
    loadWarning =
      'Saved data could not be read. A copy was kept and a fresh workspace was opened. Restore from a JSON backup in Settings if needed.';
    void error;
    return emptyData();
  }
}

let snapshot: AppDataSnapshot = { data: loadData(), saveError: loadWarning };
const listeners = new Set<() => void>();

function emit() {
  snapshot = { ...snapshot };
  for (const listener of listeners) listener();
}

function persist() {
  const savedAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot.data));
    localStorage.setItem(NATIVE_SAVED_AT_KEY, String(savedAt));
    if (snapshot.saveError) {
      snapshot = { ...snapshot, saveError: null };
    }
  } catch (error) {
    snapshot = {
      ...snapshot,
      saveError:
        'FocusHero could not save to this browser’s storage. Your change is kept in this tab only — export a backup before closing. ' +
        (error instanceof Error ? error.message : ''),
    };
  }
  mirrorNativeSnapshot(snapshot.data, savedAt);
}

export async function hydrateNativeStore(): Promise<void> {
  if (!isNativeApp()) return;
  const native = await readNativeSnapshot();
  const localSavedAt = Number(localStorage.getItem(NATIVE_SAVED_AT_KEY) ?? 0);
  if (native && native.savedAt > localSavedAt) {
    snapshot = { data: native.data, saveError: null };
    persist();
    emit();
  } else if (localSavedAt > 0) {
    mirrorNativeSnapshot(snapshot.data, localSavedAt);
  }
}

function commit(next: AppData) {
  snapshot = { data: next, saveError: snapshot.saveError };
  persist();
  emit();
}

export function getSnapshot(): AppDataSnapshot {
  return snapshot;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useStore(): AppDataSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function persistExternalChange() {
  persist();
  emit();
}

export function retrySave() {
  persist();
  emit();
}

/* ---------------------------------------------------------------- selectors */

export function activeTimer(data: AppData = snapshot.data): TimerSession | null {
  return data.timers.find((timer) => timer.status === 'running' || timer.status === 'paused') ?? null;
}

export function activeActivities(data: AppData = snapshot.data): Activity[] {
  return data.activities
    .filter((activity) => activity.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function archivedActivities(data: AppData = snapshot.data): Activity[] {
  return data.activities
    .filter((activity) => activity.archivedAt !== null)
    .sort((a, b) => (a.archivedAt ?? 0) - (b.archivedAt ?? 0));
}

/* ------------------------------------------------------------------ actions */

export interface ActivityInput {
  name: string;
  emoji: string;
  color: string;
  kind?: ActivityKind;
  unit?: string | null;
  quickAdds?: number[];
  supportsSets?: boolean;
  heatmapMode?: 'target' | 'adaptive' | 'activity';
  targetMinutes: number | null;
  targetEffectiveFrom?: string;
}

function validateActivityInput(input: ActivityInput): string | null {
  if (!input.name.trim()) return 'Give this activity a name.';
  if (input.name.trim().length > 60) return 'Keep the name under 60 characters.';
  if (!input.emoji.trim()) return 'Choose an emoji.';
  if (!/^#[0-9a-fA-F]{6}$/.test(input.color)) return 'Choose a valid color.';
  if (input.kind === 'count') {
    if (input.unit != null && input.unit.trim().length > 20) return 'Keep the unit under 20 characters.';
  }
  if (
    input.targetMinutes != null &&
    (!Number.isFinite(input.targetMinutes) || input.targetMinutes < 1 || input.targetMinutes > 100000)
  ) {
    return 'A daily target must be a positive number.';
  }
  return null;
}

export function addActivity(input: ActivityInput): { ok: true; activity: Activity } | { ok: false; error: string } {
  const error = validateActivityInput(input);
  if (error) return { ok: false, error };
  const data = snapshot.data;
  const now = Date.now();
  const kind = input.kind ?? 'time';
  const activity: Activity = {
    id: makeId(),
    name: input.name.trim(),
    emoji: input.emoji.trim(),
    color: input.color,
    kind,
    unit: kind === 'count' ? (input.unit?.trim() || 'reps') : null,
    quickAdds: kind === 'count' ? (input.quickAdds && input.quickAdds.length ? input.quickAdds : [5, 10, 20]) : undefined,
    supportsSets: kind === 'count' ? (input.supportsSets ?? false) : undefined,
    heatmapMode: kind === 'count' ? (input.heatmapMode ?? 'target') : undefined,
    sortOrder: data.activities.reduce((max, item) => Math.max(max, item.sortOrder), -1) + 1,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
  };
  const targetDate = input.targetEffectiveFrom ?? todayKey(data.settings.timezone);
  if (!isValidDateKey(targetDate)) return { ok: false, error: 'Choose a valid target start date.' };
  const targets = [...data.targets];
  if (input.targetMinutes != null) {
    targets.push({
      id: makeId(),
      activityId: activity.id,
      effectiveFromDate: targetDate,
      targetMinutes: input.targetMinutes,
      createdAt: now,
    });
  }
  commit({
    ...data,
    activities: [...data.activities, activity],
    targets,
  });
  return { ok: true, activity };
}

export function updateActivity(
  id: string,
  input: { name: string; emoji: string; color: string; kind?: ActivityKind; unit?: string | null; quickAdds?: number[]; supportsSets?: boolean; heatmapMode?: 'target' | 'adaptive' | 'activity' },
): ActionResult {
  const kind = input.kind ?? 'time';
  const error = validateActivityInput({ ...input, targetMinutes: null, kind });
  if (error) return { ok: false, error };
  const data = snapshot.data;
  commit({
    ...data,
    activities: data.activities.map((activity) =>
      activity.id === id
        ? {
            ...activity,
            name: input.name.trim(),
            emoji: input.emoji.trim(),
            color: input.color,
            kind: input.kind ?? activity.kind,
            unit: input.kind === 'count' ? (input.unit?.trim() || activity.unit || 'reps') : null,
            quickAdds: input.kind === 'count' ? (input.quickAdds && input.quickAdds.length ? input.quickAdds : activity.quickAdds) : undefined,
            supportsSets: input.kind === 'count' ? (input.supportsSets ?? activity.supportsSets) : undefined,
            heatmapMode: input.kind === 'count' ? (input.heatmapMode ?? activity.heatmapMode ?? 'target') : undefined,
            updatedAt: Date.now(),
          }
        : activity,
    ),
  });
  return { ok: true };
}

export function setActivityTarget(id: string, targetMinutes: number | null, effectiveFromDate: string): ActionResult {
  if (!isValidDateKey(effectiveFromDate)) return { ok: false, error: 'Choose a valid effective date.' };
  const data = snapshot.data;
  if (effectiveFromDate > todayKey(data.settings.timezone, Date.now())) {
    return { ok: false, error: 'Target changes can be effective today or earlier.' };
  }
  const activity = data.activities.find((a) => a.id === id);
  const isCount = activity?.kind === 'count';
  const maxTarget = isCount ? 100000 : 1440;
  const msg = isCount ? 'A daily target must be a positive whole number.' : 'A daily target must be between 1 minute and 24 hours.';
  if (
    targetMinutes != null &&
    (!Number.isInteger(targetMinutes) || targetMinutes < 1 || targetMinutes > maxTarget)
  ) {
    return { ok: false, error: msg };
  }
  if (!data.activities.some((activity) => activity.id === id)) {
    return { ok: false, error: 'That activity no longer exists.' };
  }
  const now = Date.now();
  const existing = data.targets.find(
    (target) => target.activityId === id && target.effectiveFromDate === effectiveFromDate,
  );
  const targets = existing
    ? data.targets.map((target) =>
        target.id === existing.id ? { ...target, targetMinutes } : target,
      )
    : [
        ...data.targets,
        {
          id: makeId(),
          activityId: id,
          effectiveFromDate,
          targetMinutes,
          createdAt: now,
        } satisfies ActivityTarget,
      ];
  commit({
    ...data,
    targets,
    activities: data.activities.map((activity) =>
      activity.id === id ? { ...activity, updatedAt: now } : activity,
    ),
  });
  return { ok: true };
}

export function setArchived(id: string, archived: boolean): ActionResult {
  const data = snapshot.data;
  const existingTimer = activeTimer(data);
  if (archived && existingTimer?.activityId === id) {
    return { ok: false, error: 'Stop and save the running timer before archiving this activity.' };
  }
  commit({
    ...data,
    activities: data.activities.map((activity) =>
      activity.id === id
        ? { ...activity, archivedAt: archived ? Date.now() : null, updatedAt: Date.now() }
        : activity,
    ),
  });
  return { ok: true };
}

export function deleteActivity(id: string): ActionResult {
  const data = snapshot.data;
  const timer = activeTimer(data);
  if (timer?.activityId === id) {
    return { ok: false, error: 'Stop or discard the running timer before deleting this activity.' };
  }
  commit({
    ...data,
    activities: data.activities.filter((activity) => activity.id !== id),
    targets: data.targets.filter((target) => target.activityId !== id),
    entries: data.entries.filter((entry) => entry.activityId !== id),
    countEntries: data.countEntries.filter((entry) => entry.activityId !== id),
    timers: data.timers.filter((session) => session.activityId !== id),
  });
  return { ok: true };
}

export function moveActivity(id: string, direction: -1 | 1): ActionResult {
  const data = snapshot.data;
  const list = activeActivities(data);
  const index = list.findIndex((activity) => activity.id === id);
  const swapWith = index + direction;
  if (index < 0 || swapWith < 0 || swapWith >= list.length) {
    return { ok: false, error: 'That activity is already at the edge.' };
  }
  const reordered = [...list];
  [reordered[index], reordered[swapWith]] = [reordered[swapWith], reordered[index]];
  const order = new Map(reordered.map((activity, position) => [activity.id, position]));
  commit({
    ...data,
    activities: data.activities.map((activity) =>
      order.has(activity.id) ? { ...activity, sortOrder: order.get(activity.id)! } : activity,
    ),
  });
  return { ok: true };
}

export function reorderActivities(sourceId: string, targetId: string): ActionResult {
  if (sourceId === targetId) return { ok: true };
  const data = snapshot.data;
  const list = activeActivities(data);
  const from = list.findIndex((activity) => activity.id === sourceId);
  const to = list.findIndex((activity) => activity.id === targetId);
  if (from < 0 || to < 0) return { ok: false, error: 'Could not reorder those activities.' };
  const reordered = [...list];
  const [moved] = reordered.splice(from, 1);
  reordered.splice(to, 0, moved);
  const order = new Map(reordered.map((activity, position) => [activity.id, position]));
  commit({
    ...data,
    activities: data.activities.map((activity) =>
      order.has(activity.id) ? { ...activity, sortOrder: order.get(activity.id)! } : activity,
    ),
  });
  return { ok: true };
}

/* ------------------------------------------------------------------- timers */

export function startTimer(activityId: string): { ok: true; timer: TimerSession } | { ok: false; error: string } {
  const data = snapshot.data;
  const now = Date.now();
  const current = activeTimer(data);
  if (current) {
    if (current.activityId === activityId) {
      if (current.status === 'paused') {
        const resumed = resumeTimer();
        if (!resumed) return { ok: false, error: 'Could not resume that timer.' };
        return { ok: true, timer: resumed };
      }
      return { ok: true, timer: current };
    }
    return { ok: false, error: 'Another timer is already running.' };
  }
  if (!data.activities.some((activity) => activity.id === activityId && activity.archivedAt === null)) {
    return { ok: false, error: 'That activity is not available.' };
  }
  const timer: TimerSession = {
    id: makeId(),
    activityId,
    status: 'running',
    startedAt: now,
    lastResumedAt: now,
    accumulatedSeconds: 0,
    pausedAt: null,
    endedAt: null,
    createdAt: now,
    updatedAt: now,
    segments: [],
  };
  commit({ ...data, timers: [...data.timers, timer] });
  return { ok: true, timer };
}

export function pauseTimer(): ActionResult {
  const data = snapshot.data;
  const timer = activeTimer(data);
  if (!timer || timer.status !== 'running') return { ok: false, error: 'No running timer to pause.' };
  const now = Date.now();
  const segments = [...timer.segments];
  let accumulated = timer.accumulatedSeconds;
  if (timer.lastResumedAt != null && now > timer.lastResumedAt) {
    segments.push({ start: timer.lastResumedAt, end: now });
    accumulated += (now - timer.lastResumedAt) / 1000;
  }
  const updated: TimerSession = {
    ...timer,
    status: 'paused',
    segments,
    accumulatedSeconds: accumulated,
    lastResumedAt: null,
    pausedAt: now,
    updatedAt: now,
  };
  commit({
    ...data,
    timers: data.timers.map((item) => (item.id === updated.id ? updated : item)),
  });
  return { ok: true };
}

export function resumeTimer(): TimerSession | null {
  const data = snapshot.data;
  const timer = activeTimer(data);
  if (!timer) return null;
  if (timer.status === 'running') return timer;
  const now = Date.now();
  const updated: TimerSession = {
    ...timer,
    status: 'running',
    lastResumedAt: now,
    pausedAt: null,
    updatedAt: now,
  };
  commit({
    ...data,
    timers: data.timers.map((item) => (item.id === updated.id ? updated : item)),
  });
  return updated;
}

export function stopTimer(): { ok: true; savedSeconds: number; entries: number } | { ok: false; error: string } {
  const data = snapshot.data;
  const timer = activeTimer(data);
  if (!timer) return { ok: false, error: 'No active timer to save.' };
  const now = Date.now();
  const total = timerElapsedSeconds(timer, now);
  const splits = splitTimerByDate(timer, data.settings.timezone, now);
  const endedTimer: TimerSession = {
    ...timer,
    status: total >= 1 ? 'saved' : 'discarded',
    segments: timerSegmentsUntil(timer, now),
    accumulatedSeconds: total,
    lastResumedAt: null,
    pausedAt: timer.pausedAt,
    endedAt: now,
    updatedAt: now,
  };

  const entries: TimeEntry[] = [];
  if (total >= 1) {
    for (const split of splits) {
      const seconds = Math.round(split.seconds);
      if (seconds >= 1) {
        entries.push({
          id: makeId(),
          activityId: timer.activityId,
          localDate: split.dateKey,
          durationSeconds: seconds,
          source: 'timer',
          timerSessionId: timer.id,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  }

  commit({
    ...data,
    timers: data.timers.map((item) => (item.id === timer.id ? endedTimer : item)),
    entries: [...data.entries, ...entries],
  });

  return { ok: true, savedSeconds: total, entries: entries.length };
}

export function discardTimer(): ActionResult {
  const data = snapshot.data;
  const timer = activeTimer(data);
  if (!timer) return { ok: false, error: 'No active timer to discard.' };
  const now = Date.now();
  commit({
    ...data,
    timers: data.timers.map((item) =>
      item.id === timer.id
        ? {
            ...item,
            status: 'discarded',
            lastResumedAt: null,
            endedAt: now,
            updatedAt: now,
            segments: timerSegmentsUntil(item, now),
            accumulatedSeconds: timerElapsedSeconds(item, now),
          }
        : item,
    ),
  });
  return { ok: true };
}

/* ------------------------------------------------------------ manual entries */

function validateLogDate(dateKey: string): string | null {
  if (!isValidDateKey(dateKey)) return 'Choose a valid date.';
  if (dateKey > todayKey(snapshot.data.settings.timezone)) {
    return 'Future dates cannot be logged. Choose today or an earlier date.';
  }
  return null;
}

export function dayTotalSeconds(activityId: string, dateKey: string): number {
  let total = 0;
  for (const entry of snapshot.data.entries) {
    if (entry.activityId === activityId && entry.localDate === dateKey) {
      total += entry.durationSeconds;
    }
  }
  return Math.max(0, total);
}

export function addManualTime(
  activityId: string,
  dateKey: string,
  seconds: number,
  note?: string,
): ActionResult {
  const dateError = validateLogDate(dateKey);
  if (dateError) return { ok: false, error: dateError };
  if (!Number.isFinite(seconds) || seconds < 1) {
    return { ok: false, error: 'Enter a time greater than zero.' };
  }
  seconds = Math.round(seconds);
  if (seconds > 86_400) return { ok: false, error: 'A single entry cannot exceed 24 hours.' };
  const data = snapshot.data;
  if (!data.activities.some((activity) => activity.id === activityId)) {
    return { ok: false, error: 'That activity no longer exists.' };
  }
  const now = Date.now();
  const entry: TimeEntry = {
    id: makeId(),
    activityId,
    localDate: dateKey,
    durationSeconds: seconds,
    source: 'manual',
    note: note?.trim() ? note.trim() : undefined,
    createdAt: now,
    updatedAt: now,
  };
  commit({ ...data, entries: [...data.entries, entry] });
  return { ok: true };
}

export function subtractTime(
  activityId: string,
  dateKey: string,
  seconds: number,
  note?: string,
): ActionResult {
  const dateError = validateLogDate(dateKey);
  if (dateError) return { ok: false, error: dateError };
  if (!Number.isFinite(seconds) || seconds < 1) {
    return { ok: false, error: 'Enter a time greater than zero.' };
  }
  seconds = Math.round(seconds);
  const current = dayTotalSeconds(activityId, dateKey);
  if (seconds > current) {
    return {
      ok: false,
      error: `You can only subtract up to the ${Math.floor(current / 60)} minutes recorded for that day.`,
    };
  }
  const data = snapshot.data;
  const now = Date.now();
  const entry: TimeEntry = {
    id: makeId(),
    activityId,
    localDate: dateKey,
    durationSeconds: -seconds,
    source: 'adjustment',
    note: note?.trim() ? note.trim() : undefined,
    createdAt: now,
    updatedAt: now,
  };
  commit({ ...data, entries: [...data.entries, entry] });
  return { ok: true };
}

export function updateEntry(
  entryId: string,
  changes: { durationSeconds?: number; note?: string | null },
): ActionResult {
  const data = snapshot.data;
  const entry = data.entries.find((item) => item.id === entryId);
  if (!entry) return { ok: false, error: 'That entry no longer exists.' };
  let duration = entry.durationSeconds;
  if (changes.durationSeconds != null) {
    if (!Number.isFinite(changes.durationSeconds) || changes.durationSeconds === 0) {
      return { ok: false, error: 'Enter a time greater than zero, or delete the entry instead.' };
    }
    duration = Math.round(changes.durationSeconds);
    if (Math.abs(duration) > 86_400) {
      return { ok: false, error: 'A single entry cannot exceed 24 hours.' };
    }
    const totalWithout = data.entries.reduce(
      (sum, item) =>
        item.activityId === entry.activityId &&
        item.localDate === entry.localDate &&
        item.id !== entry.id
          ? sum + item.durationSeconds
          : sum,
      0,
    );
    if (totalWithout + duration < 0) {
      return { ok: false, error: 'That change would make the day’s total negative.' };
    }
  }
  const note = changes.note === undefined ? entry.note : changes.note?.trim() || undefined;
  commit({
    ...data,
    entries: data.entries.map((item) =>
      item.id === entryId ? { ...item, durationSeconds: duration, note, updatedAt: Date.now() } : item,
    ),
  });
  return { ok: true };
}

export function deleteEntry(entryId: string): ActionResult {
  const data = snapshot.data;
  if (!data.entries.some((entry) => entry.id === entryId)) {
    return { ok: false, error: 'That entry no longer exists.' };
  }
  commit({ ...data, entries: data.entries.filter((entry) => entry.id !== entryId) });
  return { ok: true };
}

/* ----------------------------------------------------------- count entries */

export function countDayTotal(activityId: string, dateKey: string): number {
  let total = 0;
  for (const entry of snapshot.data.countEntries) {
    if (entry.activityId === activityId && entry.localDate === dateKey) total += entry.amount;
  }
  return Math.max(0, total);
}

export function countEntriesForDate(activityId: string, dateKey: string): CountEntry[] {
  return snapshot.data.countEntries
    .filter((entry) => entry.activityId === activityId && entry.localDate === dateKey)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export function addCountEntry(
  activityId: string,
  dateKey: string,
  amount: number,
  source: CountEntrySource = 'custom',
  note?: string,
  sets?: CountSet[],
): ActionResult {
  const dateError = validateLogDate(dateKey);
  if (dateError) return { ok: false, error: dateError };
  if (!Number.isFinite(amount) || amount === 0) {
    return { ok: false, error: 'Enter a quantity greater than zero.' };
  }
  amount = Math.round(amount);
  const data = snapshot.data;
  if (!data.activities.some((activity) => activity.id === activityId)) {
    return { ok: false, error: 'That activity no longer exists.' };
  }
  const now = Date.now();
  const entry: CountEntry = {
    id: makeId(),
    activityId,
    localDate: dateKey,
    amount,
    source,
    note: note?.trim() ? note.trim() : undefined,
    sets: sets && sets.length > 0 ? sets : undefined,
    createdAt: now,
    updatedAt: now,
  };
  commit({ ...data, countEntries: [...data.countEntries, entry] });
  return { ok: true };
}

export function subtractCountEntry(
  activityId: string,
  dateKey: string,
  amount: number,
  note?: string,
): ActionResult {
  return addCountEntry(activityId, dateKey, -Math.abs(amount), 'adjustment', note);
}

export function updateCountEntry(
  entryId: string,
  changes: { amount?: number; note?: string | null },
): ActionResult {
  const data = snapshot.data;
  const entry = data.countEntries.find((item) => item.id === entryId);
  if (!entry) return { ok: false, error: 'That entry no longer exists.' };
  let amount = entry.amount;
  if (changes.amount != null) {
    if (!Number.isFinite(changes.amount) || changes.amount === 0) {
      return { ok: false, error: 'Enter a quantity greater than zero.' };
    }
    amount = Math.round(changes.amount);
    const totalWithout = data.countEntries.reduce(
      (sum, item) =>
        item.activityId === entry.activityId && item.localDate === entry.localDate && item.id !== entry.id
          ? sum + item.amount
          : sum,
      0,
    );
    if (totalWithout + amount < 0) {
      return { ok: false, error: 'That change would make the day’s total negative.' };
    }
  }
  const note = changes.note === undefined ? entry.note : changes.note?.trim() || undefined;
  commit({
    ...data,
    countEntries: data.countEntries.map((item) =>
      item.id === entryId ? { ...item, amount, note, updatedAt: Date.now() } : item,
    ),
  });
  return { ok: true };
}

export function deleteCountEntry(entryId: string): ActionResult {
  const data = snapshot.data;
  if (!data.countEntries.some((entry) => entry.id === entryId)) {
    return { ok: false, error: 'That entry no longer exists.' };
  }
  commit({ ...data, countEntries: data.countEntries.filter((entry) => entry.id !== entryId) });
  return { ok: true };
}

export function undoLastCountEntry(activityId: string, dateKey: string): ActionResult {
  const entries = countEntriesForDate(activityId, dateKey);
  if (entries.length === 0) return { ok: false, error: 'Nothing to undo.' };
  const last = entries[entries.length - 1];
  return deleteCountEntry(last.id);
}

/* ------------------------------------------------------------ reviews/settings */

export function finishReview(dateKey: string): ActionResult {
  if (!isValidDateKey(dateKey)) return { ok: false, error: 'Choose a valid date.' };
  if (dateKey > todayKey(snapshot.data.settings.timezone)) {
    return { ok: false, error: 'You cannot review a future date.' };
  }
  const data = snapshot.data;
  const now = Date.now();
  const existing = data.reviews.find((review) => review.localDate === dateKey);
  const reviews = existing
    ? data.reviews.map((review) => (review.id === existing.id ? { ...review, reviewedAt: now } : review))
    : [...data.reviews, { id: makeId(), localDate: dateKey, reviewedAt: now }];
  commit({ ...data, reviews });
  return { ok: true };
}

export function updateSettings(patch: Partial<UserSettings>): ActionResult {
  const data = snapshot.data;
  if (patch.timezone !== undefined && !isValidTimezone(patch.timezone)) {
    return { ok: false, error: 'That timezone is not recognised.' };
  }
  if (patch.reminderTime !== undefined && !isValidTimeString(patch.reminderTime)) {
    return { ok: false, error: 'Enter the reminder time as HH:MM.' };
  }
  commit({ ...data, settings: { ...data.settings, ...patch } });
  return { ok: true };
}

export function markNotified(dateKey: string) {
  const data = snapshot.data;
  if (data.settings.lastNotifiedDate === dateKey) return;
  commit({ ...data, settings: { ...data.settings, lastNotifiedDate: dateKey } });
}

/* --------------------------------------------------------------- import/export */

export function applyBackup(backup: ParsedBackup): { ok: true; summary: ImportSummary } | { ok: false; error: string } {
  try {
    const { data: merged, summary } = mergeImport(snapshot.data, backup.data);
    commit(merged);
    return { ok: true, summary };
  } catch (error) {
    return {
      ok: false,
      error: `Import failed: ${error instanceof Error ? error.message : 'unknown error'}`,
    };
  }
}

export function exportJson(): string {
  return buildBackupJson(snapshot.data);
}

export function downloadFile(filename: string, contents: string, mime: string) {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export function currentYearForSettings(now = Date.now()): number {
  return currentYear(snapshot.data.settings.timezone, now);
}

export function nextDayKey(dateKey: string): string {
  return addDays(dateKey, 1);
}

export function persistAfterExternalTimerChange() {
  persistExternalChange();
}
