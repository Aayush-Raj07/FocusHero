const formatterCache = new Map<string, Intl.DateTimeFormat>();

function zonedFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function isValidTimezone(timeZone: string): boolean {
  try {
    zonedFormatter(timeZone).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function zonedParts(timestamp: number, timeZone: string): ZonedParts {
  const parts = zonedFormatter(timeZone).formatToParts(new Date(timestamp));
  const value = (type: string) => {
    const part = parts.find((p) => p.type === type);
    return part ? Number(part.value) : 0;
  };
  const hour = value('hour') === 24 ? 0 : value('hour');
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    hour,
    minute: value('minute'),
    second: value('second'),
  };
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function makeDateKey(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function dateKeyOf(timestamp: number, timeZone: string): string {
  const p = zonedParts(timestamp, timeZone);
  return makeDateKey(p.year, p.month, p.day);
}

export function todayKey(timeZone: string, now = Date.now()): string {
  return dateKeyOf(now, timeZone);
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [year, month, day] = key.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

export function parseDateKey(key: string): { year: number; month: number; day: number } {
  const [year, month, day] = key.split('-').map(Number);
  return { year, month, day };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function daysInYear(year: number): number {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  return Math.round((end - start) / 86_400_000);
}

export function addDays(key: string, amount: number): string {
  const { year, month, day } = parseDateKey(key);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return makeDateKey(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** 0 = Monday ... 6 = Sunday. */
export function weekdayMondayFirst(key: string): number {
  const { year, month, day } = parseDateKey(key);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (weekday + 6) % 7;
}

/** Converts a wall-clock time in the given timezone to a UTC timestamp. */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string,
): number {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  let timestamp = guess;
  for (let i = 0; i < 3; i += 1) {
    const p = zonedParts(timestamp, timeZone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const next = guess - (asUtc - timestamp);
    if (next === timestamp) break;
    timestamp = next;
  }
  return timestamp;
}

export function startOfLocalDay(key: string, timeZone: string): number {
  const { year, month, day } = parseDateKey(key);
  return zonedTimeToUtc(year, month, day, 0, 0, 0, timeZone);
}

export function nextLocalMidnight(key: string, timeZone: string): number {
  return startOfLocalDay(addDays(key, 1), timeZone);
}

export interface DateSlice {
  dateKey: string;
  seconds: number;
}

/**
 * Splits an active wall-clock interval into per-local-date chunks using the
 * user's timezone. Handles midnight crossings and DST-length days.
 */
export function splitIntervalByLocalDate(
  startMs: number,
  endMs: number,
  timeZone: string,
): DateSlice[] {
  if (!(endMs > startMs)) return [];
  const slices: DateSlice[] = [];
  let cursor = startMs;
  let guard = 0;
  while (cursor < endMs && guard < 1000) {
    guard += 1;
    const key = dateKeyOf(cursor, timeZone);
    const midnight = nextLocalMidnight(key, timeZone);
    const boundary = Math.min(endMs, midnight > cursor ? midnight : cursor + 86_400_000);
    const seconds = (boundary - cursor) / 1000;
    if (seconds > 0) {
      const existing = slices[slices.length - 1];
      if (existing && existing.dateKey === key) {
        existing.seconds += seconds;
      } else {
        slices.push({ dateKey: key, seconds });
      }
    }
    cursor = boundary;
  }
  return slices;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** e.g. "Sunday, 29 November 2026" */
export function formatLongDate(key: string): string {
  const { year, month, day } = parseDateKey(key);
  const weekday = weekdayMondayFirst(key);
  return `${WEEKDAYS[weekday]}, ${day} ${MONTHS[month - 1]} ${year}`;
}

/** e.g. "Sun, 29 Nov 2026" */
export function formatCompactDate(key: string): string {
  const { year, month, day } = parseDateKey(key);
  return `${WEEKDAYS_SHORT[weekdayMondayFirst(key)]}, ${day} ${MONTHS[month - 1].slice(0, 3)} ${year}`;
}

/** e.g. "29 Nov 2026" */
export function formatShortDate(key: string): string {
  const { year, month, day } = parseDateKey(key);
  return `${day} ${MONTHS[month - 1].slice(0, 3)} ${year}`;
}

export function formatMonthShort(month: number): string {
  return MONTHS[month - 1].slice(0, 3);
}

export function formatTimeOfDay(timestamp: number, timeZone: string): string {
  const parts = zonedParts(timestamp, timeZone);
  const hour12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  const suffix = parts.hour < 12 ? 'AM' : 'PM';
  return `${hour12}:${pad2(parts.minute)} ${suffix}`;
}

export function currentYear(timeZone: string, now = Date.now()): number {
  return zonedParts(now, timeZone).year;
}

export function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function isValidTimeString(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}
