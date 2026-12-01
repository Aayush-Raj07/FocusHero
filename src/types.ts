export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export type ActivityKind = 'time' | 'count';

export type EntrySource = 'timer' | 'manual' | 'adjustment';
export type CountEntrySource = 'quick' | 'custom' | 'adjustment';

export interface CountSet {
  id: string;
  reps: number;
  /** Optional weight per set (e.g. kg, lbs). */
  weight?: number | null;
  note?: string;
}

export interface Activity {
  id: string;
  name: string;
  emoji: string;
  color: string;
  kind?: ActivityKind;
  /** Unit label for count activities, e.g. reps, pages, km. */
  unit?: string | null;
  /** Quick-add button values for count activities. */
  quickAdds?: number[];
  /** Whether this activity supports set/repetition tracking. */
  supportsSets?: boolean;
  /** Heatmap intensity mode: 'target' = % of daily goal, 'adaptive' = relative to historical data, 'activity' = any recorded day is active. */
  heatmapMode?: 'target' | 'adaptive' | 'activity';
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

export interface CountEntry {
  id: string;
  activityId: string;
  /** Calendar date (YYYY-MM-DD) in the user's timezone. */
  localDate: string;
  /** Signed amount; negative for corrections. */
  amount: number;
  source: CountEntrySource;
  note?: string;
  /** Optional individual sets for this entry. */
  sets?: CountSet[];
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
  countEntries: CountEntry[];
  timers: TimerSession[];
  reviews: DailyReview[];
  settings: UserSettings;
}

export interface AppDataSnapshot {
  data: AppData;
  saveError: string | null;
}
