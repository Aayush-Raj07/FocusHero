export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export type EntrySource = 'timer' | 'manual' | 'adjustment';

export interface Activity {
  id: string;
  name: string;
  emoji: string;
  color: string;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
  archivedAt: number | null;
}

export interface ActivityTarget {
  id: string;
  activityId: string;
  /** Calendar date (YYYY-MM-DD) in the user's timezone from which this target applies. */
  effectiveFromDate: string;
  targetMinutes: number | null;
  createdAt: number;
}

export interface TimeEntry {
  id: string;
  activityId: string;
  /** Calendar date (YYYY-MM-DD) in the user's timezone. */
  localDate: string;
  /** Positive for normal entries, negative for corrections (source "adjustment"). */
  durationSeconds: number;
  source: EntrySource;
  timerSessionId?: string;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface TimerSegment {
  start: number;
  end: number;
}

export type TimerStatus = 'running' | 'paused' | 'saved' | 'discarded';

export interface TimerSession {
  id: string;
  activityId: string;
  status: TimerStatus;
  startedAt: number;
  lastResumedAt: number | null;
  accumulatedSeconds: number;
  pausedAt: number | null;
  endedAt: number | null;
  createdAt: number;
  updatedAt: number;
  /** Active wall-clock segments, used to split time across local midnights. */
  segments: TimerSegment[];
}

export interface DailyReview {
  id: string;
  localDate: string;
  reviewedAt: number;
}

export interface UserSettings {
  timezone: string;
  reminderEnabled: boolean;
  reminderTime: string;
  notificationPermission: NotificationPermission | 'unsupported' | null;
  lastNotifiedDate: string | null;
}

export interface AppData {
  version: 1;
  activities: Activity[];
  targets: ActivityTarget[];
  entries: TimeEntry[];
  timers: TimerSession[];
  reviews: DailyReview[];
  settings: UserSettings;
}

export interface AppDataSnapshot {
  data: AppData;
  saveError: string | null;
}
