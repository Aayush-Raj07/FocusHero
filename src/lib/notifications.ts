import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { addDays, todayKey, zonedTimeToUtc, parseDateKey } from './date';
import type { DailyReview, UserSettings } from '../types';

export const REMINDER_TITLE = '🌙 How was your day?';
export const REMINDER_BODY = 'Take a minute to log your progress.';

const NOTIFICATION_ID_BASE = 900_000;
const SCHEDULE_DAYS = 60;
export const REMINDER_CHANNEL_ID = 'focushero-reminders';

export type PermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export function notificationsSupported(): boolean {
  return isNativeApp() || (typeof window !== 'undefined' && 'Notification' in window);
}

export async function checkNotificationPermission(): Promise<PermissionState> {
  if (isNativeApp()) {
    try {
      const result = await LocalNotifications.checkPermissions();
      return result.display === 'granted' ? 'granted' : result.display === 'denied' ? 'denied' : 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

/** Must be called from an explicit user action (enabling reminders), never on page load. */
export async function requestNotificationPermission(): Promise<PermissionState> {
  if (isNativeApp()) {
    try {
      const result = await LocalNotifications.requestPermissions();
      return result.display === 'granted' ? 'granted' : result.display === 'denied' ? 'denied' : 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    const granted = await Notification.requestPermission();
    return granted === 'granted' ? 'granted' : granted === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'unsupported';
  }
}

async function ensureChannel() {
  if (!isNativeApp()) return;
  try {
    await LocalNotifications.createChannel({
      id: REMINDER_CHANNEL_ID,
      name: 'Nightly review',
      description: 'A single nightly reminder to review your day.',
      importance: 4,
      visibility: 1,
    });
  } catch {
    // Channels are Android-only; ignore elsewhere.
  }
}

function reminderIdForDate(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  return NOTIFICATION_ID_BASE + Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

/**
 * Schedules one-shot local notifications for the next three weeks, skipping
 * days already reviewed. One-shot (instead of a repeating notification) is what
 * lets FocusHero honour "no reminder after the review is finished".
 */
export async function syncNativeReminders(
  settings: UserSettings,
  reviews: DailyReview[],
  now = Date.now(),
): Promise<{ ok: boolean; scheduled: number; error?: string }> {
  if (!isNativeApp()) return { ok: true, scheduled: 0 };
  try {
    const permission = await checkNotificationPermission();
    if (permission !== 'granted') return { ok: true, scheduled: 0 };

    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications
      .filter((item) => item.id >= NOTIFICATION_ID_BASE && item.id < NOTIFICATION_ID_BASE + 100_000)
      .map((item) => ({ id: item.id }));
    if (ours.length > 0) {
      await LocalNotifications.cancel({ notifications: ours });
    }
    if (!settings.reminderEnabled) return { ok: true, scheduled: 0 };

    await ensureChannel();

    // Exact alarms need a separate user grant on Android 12+. If it is off, fall
    // back to an inexact alarm so the reminder still arrives, possibly late.
    let allowWhileIdle = true;
    try {
      const exact = await LocalNotifications.checkExactNotificationSetting();
      allowWhileIdle = exact.exact_alarm === 'granted';
    } catch {
      allowWhileIdle = false;
    }

    const reviewed = new Set(reviews.map((review) => review.localDate));
    const [hour, minute] = settings.reminderTime.split(':').map(Number);
    const today = todayKey(settings.timezone, now);
    const notifications: Parameters<typeof LocalNotifications.schedule>[0]['notifications'] = [];

    for (let offset = 0; offset < SCHEDULE_DAYS; offset += 1) {
      const dateKey = addDays(today, offset);
      if (reviewed.has(dateKey)) continue;
      const { year, month, day } = parseDateKey(dateKey);
      const at = zonedTimeToUtc(year, month, day, hour, minute, 0, settings.timezone);
      if (at <= now + 30_000) continue;
      notifications.push({
        id: reminderIdForDate(dateKey),
        title: REMINDER_TITLE,
        body: REMINDER_BODY,
        channelId: REMINDER_CHANNEL_ID,
        smallIcon: 'ic_stat_focushero',
        iconColor: '#E88C7D',
        schedule: { at: new Date(at), allowWhileIdle },
        extra: { route: 'review', dateKey },
      });
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
    return { ok: true, scheduled: notifications.length };
  } catch (error) {
    return {
      ok: false,
      scheduled: 0,
      error: error instanceof Error ? error.message : 'Could not schedule reminders.',
    };
  }
}

export function onNativeNotificationAction(callback: (dateKey?: string) => void): () => void {
  if (!isNativeApp()) return () => undefined;
  let disposed = false;
  let cleanup: (() => void) | undefined;
  void LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    const extra = event.notification.extra as { route?: string; dateKey?: string } | undefined;
    if (extra?.route === 'review') callback(extra.dateKey);
  }).then((handle) => {
    if (disposed) {
      void handle.remove();
    } else {
      cleanup = () => void handle.remove();
    }
  });
  return () => {
    disposed = true;
    cleanup?.();
  };
}

export async function cancelTodaysNativeReminder(dateKey: string): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: reminderIdForDate(dateKey) }] });
  } catch {
    // Ignore cancellation failures; a resync will clean up later.
  }
}

export function showBrowserNotification(): boolean {
  if (isNativeApp() || typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    const notification = new Notification(REMINDER_TITLE, {
      body: REMINDER_BODY,
      tag: 'focushero-daily-review',
    });
    notification.onclick = () => {
      window.focus();
      window.dispatchEvent(new CustomEvent('focushero:open-review'));
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

/** Native app lifecycle. No-ops in a regular browser. */
export function onNativeResume(callback: () => void): () => void {
  if (!isNativeApp()) return () => undefined;
  let disposed = false;
  let cleanup: (() => void) | undefined;
  void App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) callback();
  }).then((handle) => {
    if (disposed) {
      void handle.remove();
    } else {
      cleanup = () => void handle.remove();
    }
  });
  return () => {
    disposed = true;
    cleanup?.();
  };
}

/** Android hardware back button. Returns true when a dialog consumed the event. */
export function onNativeBack(callback: () => boolean): () => void {
  if (!isNativeApp()) return () => undefined;
  let disposed = false;
  let cleanup: (() => void) | undefined;
  void App.addListener('backButton', () => {
    const consumed = callback();
    if (!consumed) void App.minimizeApp();
  }).then((handle) => {
    if (disposed) {
      void handle.remove();
    } else {
      cleanup = () => void handle.remove();
    }
  });
  return () => {
    disposed = true;
    cleanup?.();
  };
}
