import { useEffect, useRef, useState } from 'react';
import { currentYear, formatCompactDate, formatTimeOfDay, todayKey, zonedTimeToUtc } from './lib/date';
import { buildYearGrid, targetForDate } from './lib/heatmap';
import { activeTimer, activeActivities, moveActivity, reorderActivities, setArchived, useStore, startTimer, pauseTimer, resumeTimer, stopTimer, discardTimer, retrySave, deleteActivity, updateSettings } from './store/store';
import { formatDuration } from './lib/format';
import { activityYearSeconds, dailyTotalsForYear, streakForActivity } from './lib/stats';
import { splitTimerByDate, timerElapsedSeconds } from './lib/timer';
import {
  checkNotificationPermission,
  isNativeApp,
  onNativeBack,
  onNativeNotificationAction,
  onNativeResume,
  showBrowserNotification,
  syncNativeReminders,
} from './lib/notifications';
import type { Activity } from './types';
import { ActivityCard } from './components/ActivityCard';
import { ActivityForm } from './components/ActivityForm';
import { CountsPage } from './components/CountsPage';
import { CountHistory } from './components/CountHistory';

import { InsightsPage } from './components/InsightsPage';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DailyReview } from './components/DailyReview';
import { DayDetail } from './components/DayDetail';
import { SettingsDialog } from './components/SettingsDialog';
import { PlusIcon, ReviewIcon, SettingsIcon } from './components/icons';

import './styles.css';

interface ToastState {
  message: string;
  error: boolean;
}

type ModalState =
  | { type: 'add' }
  | { type: 'edit'; activityId: string }
  | { type: 'day'; activityId: string; dateKey: string }
  | { type: 'review'; dateKey?: string }
  | { type: 'settings' };

type ConfirmState =
  | { kind: 'switch-timer'; fromId: string; toId: string }
  | { kind: 'archive'; activityId: string; withTimer: boolean }
  | { kind: 'delete'; activityId: string }
  | { kind: 'discard-timer' }
  | { kind: 'discard-recovered' };

export function App() {
  const { data, saveError } = useStore();
  const tz = data.settings.timezone;
  const today = todayKey(tz);
  const thisYear = currentYear(tz);
  const [selectedYear, setSelectedYear] = useState(thisYear);
  const [tab, setTab] = useState<'time' | 'counts' | 'insights'>('time');
  const [countHistoryActivity, setCountHistoryActivity] = useState<Activity | null>(null);
  const lastCurrentYear = useRef(thisYear);
  const [now, setNow] = useState(Date.now());
  const [modal, setModal] = useState<ModalState | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [reminderDue, setReminderDue] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState(() => Number(localStorage.getItem('focushero.reminderSnoozedUntil') || 0));
  const [recoveryDismissed, setRecoveryDismissed] = useState(false);

  const recoveredTimer = useRef(activeTimer(data)).current;
  const active = activeTimer(data);
  const toastTimer = useRef<number | null>(null);
  const showToast = (message: string, error = false) => {
    setToast({ message, error });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  };

  // Tick faster only while a timer is running so the clock stays accurate.
  useEffect(() => {
    const interval = window.setInterval(
      () => setNow(Date.now()),
      active?.status === 'running' ? 1000 : 30000,
    );
    return () => window.clearInterval(interval);
  }, [active?.status]);

  // Advance the year view at New Year without disturbing deliberate history browsing.
  useEffect(() => {
    const previous = lastCurrentYear.current;
    if (previous === thisYear) return;
    setSelectedYear((year) => (year === previous ? thisYear : year));
    lastCurrentYear.current = thisYear;
  }, [thisYear]);

  useEffect(() => {
    if (!isNativeApp()) return;
    void syncNativeReminders(data.settings, data.reviews);
  }, [data.settings.reminderEnabled, data.settings.reminderTime, data.settings.timezone, data.reviews.length]);

  // Tapping a scheduled reminder opens that evening's review.
  useEffect(
    () =>
      onNativeNotificationAction((dateKey) => {
        const valid =
          dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && dateKey <= today
            ? dateKey
            : undefined;
        setModal({ type: 'review', dateKey: valid });
      }),
    [today],
  );

  // Reflect the real OS/browser permission without asking for it.
  useEffect(() => {
    let alive = true;
    void checkNotificationPermission().then((permission) => {
      if (!alive) return;
      const stored = data.settings.notificationPermission;
      if (permission === 'granted' && stored !== 'granted')
        updateSettings({ notificationPermission: 'granted' });
      if (permission === 'denied' && stored !== 'denied')
        updateSettings({ notificationPermission: 'denied' });
    });
    return () => {
      alive = false;
    };
    // Run once when the app opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return onNativeResume(() => {
      setNow(Date.now());
      void syncNativeReminders(data.settings, data.reviews);
    });
  }, [data.settings, data.reviews]);

  useEffect(() => {
    return onNativeBack(() => {
      if (modal) {
        setModal(null);
        return true;
      }
      if (confirm) {
        setConfirm(null);
        return true;
      }
      return false;
    });
  }, [modal, confirm]);

  // Recovery banner: only for a timer that existed when the app opened.
  const showRecovery =
    recoveredTimer !== null &&
    !recoveryDismissed &&
    active !== null &&
    active.id === recoveredTimer.id &&
    (recoveredTimer.status === 'running' || recoveredTimer.status === 'paused');

  // Reminder due calculation (web fallback; native uses scheduled notifications).
  useEffect(() => {
    if (isNativeApp()) {
      setReminderDue(false);
      return;
    }
    const reviewedToday = data.reviews.some((review) => review.localDate === today);
    const dismissed = localStorage.getItem('focushero.reminderDismissedDate') === today;
    const [hour, minute] = data.settings.reminderTime.split(':').map(Number);
    const reminderAt = zonedTimeToUtc(
      ...today.split('-').map(Number) as [number, number, number],
      hour,
      minute,
      0,
      tz,
    );
    const due =
      data.settings.reminderEnabled &&
      !reviewedToday &&
      !dismissed &&
      now >= reminderAt &&
      now >= snoozedUntil;
    setReminderDue(due);
    if (due) {
      const notified = localStorage.getItem('focushero.reminderNotifiedDate') === today;
      if (!notified && data.settings.notificationPermission === 'granted') {
        const shown = showBrowserNotification();
        if (shown) localStorage.setItem('focushero.reminderNotifiedDate', today);
      }
    }
  }, [now, data, today, tz, snoozedUntil]);

  const dismissReminder = () => {
    localStorage.setItem('focushero.reminderDismissedDate', today);
    setReminderDue(false);
  };

  const snoozeReminder = () => {
    const until = Date.now() + 30 * 60 * 1000;
    localStorage.setItem('focushero.reminderSnoozedUntil', String(until));
    setSnoozedUntil(until);
    setReminderDue(false);
  };

  const handleStart = (activityId: string) => {
    const current = activeTimer(data);
    if (current && current.activityId !== activityId) {
      setConfirm({ kind: 'switch-timer', fromId: current.activityId, toId: activityId });
      return;
    }
    const result = startTimer(activityId);
    if (!result.ok) showToast(result.error, true);
    else {
      const activity = data.activities.find((item) => item.id === activityId);
      showToast(`Started tracking ${activity?.name ?? 'activity'}.`);
    }
  };

  const handlePause = () => {
    const result = pauseTimer();
    if (!result.ok) showToast(result.error, true);
  };
  const handleResume = () => {
    const result = resumeTimer();
    if (!result) showToast('No paused timer to resume.', true);
  };
  const handleStopTimer = () => {
    const result = stopTimer();
    if (!result.ok) showToast(result.error, true);
    else showToast(`Saved ${formatDuration(result.savedSeconds)} across ${result.entries} day${result.entries === 1 ? '' : 's'}.`);
  };
  const handleDiscardTimer = () => setConfirm({ kind: 'discard-timer' });

  const handleArchive = (activity: { id: string }) => {
    const current = activeTimer(data);
    setConfirm({
      kind: 'archive',
      activityId: activity.id,
      withTimer: current?.activityId === activity.id,
    });
  };

  const handleDelete = (activity: { id: string }) => {
    setConfirm({ kind: 'delete', activityId: activity.id });
  };

  const handleMove = (activityId: string, direction: -1 | 1) => {
    const result = moveActivity(activityId, direction);
    if (!result.ok) showToast(result.error, true);
  };

  const handleReorder = (sourceId: string, targetId: string) => {
    const result = reorderActivities(sourceId, targetId);
    if (!result.ok) showToast(result.error, true);
  };

  const allActive = activeActivities(data);
  const timeActivities = allActive.filter((a) => (a.kind ?? 'time') === 'time');
  const activityById = new Map(data.activities.map((activity) => [activity.id, activity]));
  const editingActivity = modal?.type === 'edit' ? activityById.get(modal.activityId) ?? null : null;
  const dayActivity = modal?.type === 'day' ? activityById.get(modal.activityId) ?? null : null;

  // Provisional timer seconds for today's progress labels.
  const provisionalTodaySeconds = active
    ? splitTimerByDate(active, tz, now).find((slice) => slice.dateKey === today)?.seconds ?? 0
    : 0;

  const switchFrom = confirm?.kind === 'switch-timer' ? activityById.get(confirm.fromId) : null;
  const switchTo = confirm?.kind === 'switch-timer' ? activityById.get(confirm.toId) : null;
  const archiveActivity = confirm?.kind === 'archive' ? activityById.get(confirm.activityId) : null;
  const archiveWithTimer = confirm?.kind === 'archive' ? confirm.withTimer : false;
  const deleteActivityTarget = confirm?.kind === 'delete' ? activityById.get(confirm.activityId) : null;

  const runConfirm = () => {
    if (!confirm) return;
    if (confirm.kind === 'switch-timer') {
      const stopResult = stopTimer();
      if (!stopResult.ok) {
        showToast(stopResult.error, true);
        setConfirm(null);
        return;
      }
      const startResult = startTimer(confirm.toId);
      if (!startResult.ok) showToast(startResult.error, true);
      else {
        const activity = activityById.get(confirm.toId);
        showToast(`Saved ${formatDuration(stopResult.savedSeconds)}, then started ${activity?.name ?? 'activity'}.`);
      }
    } else if (confirm.kind === 'archive') {
      if (confirm.withTimer) {
        const stopResult = stopTimer();
        if (!stopResult.ok) {
          showToast(stopResult.error, true);
          setConfirm(null);
          return;
        }
      }
      const result = setArchived(confirm.activityId, true);
      if (result.ok) {
        const activity = activityById.get(confirm.activityId);
        showToast(`Archived ${activity?.name ?? 'activity'}. History kept.`);
      } else showToast(result.error, true);
    } else if (confirm.kind === 'delete') {
      const current = activeTimer(data);
      if (current?.activityId === confirm.activityId) discardTimer();
      const result = deleteActivity(confirm.activityId);
      if (result.ok) showToast('Activity and its history deleted.');
      else showToast(result.error, true);
    } else if (confirm.kind === 'discard-timer') {
      const result = discardTimer();
      if (result.ok) showToast('Timer discarded. No time was saved.');
      else showToast(result.error, true);
    } else if (confirm.kind === 'discard-recovered') {
      const result = discardTimer();
      if (result.ok) {
        setRecoveryDismissed(true);
        showToast('Timer discarded. No time was saved.');
      } else showToast(result.error, true);
    }
    setConfirm(null);
  };

  const handleStopRecovered = () => {
    const result = stopTimer();
    if (result.ok) {
      setRecoveryDismissed(true);
      showToast(`Saved ${formatDuration(result.savedSeconds)}.`);
    } else showToast(result.error, true);
  };

  const handleRetrySave = () => {
    retrySave();
    showToast('Retry complete. Check the message above if it failed again.');
  };


  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-top">
          <div className="brand" aria-label="FocusHero">
            <img className="brand-mark" src="/icon.svg" alt="" width={27} height={27} aria-hidden="true" />
            <span className="brand-name">FocusHero</span>
          </div>
          <div className="header-actions">
            <button type="button" className="ghost-button" onClick={() => setModal({ type: 'add' })}>
              <PlusIcon width={13} height={13} />
              <span className="ghost-label">Add activity</span>
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={() => setModal({ type: 'review' })}
              aria-label="Open today's daily review"
              title="Daily review"
            >
              <ReviewIcon width={15} height={15} />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={() => setModal({ type: 'settings' })}
              aria-label="Open settings"
            >
              <SettingsIcon width={15} height={15} />
            </button>
          </div>
        </div>
        <div className="header-sub">
          <span className="header-date">Today · {formatCompactDate(today)}</span>
          <div className="year-control" role="group" aria-label="Selected year">
            <button
              type="button"
              onClick={() => setSelectedYear((year) => year - 1)}
              aria-label="Previous year"
            >
              ‹
            </button>
            <span className="year-label">{selectedYear}</span>
            <button
              type="button"
              onClick={() => setSelectedYear((year) => Math.min(thisYear, year + 1))}
              disabled={selectedYear >= thisYear}
              aria-label="Next year"
            >
              ›
            </button>
            {selectedYear !== thisYear ? (
              <button
                type="button"
                className="year-reset"
                onClick={() => setSelectedYear(thisYear)}
              >
                This year
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {saveError ? (
        <div className="banner error" role="alert">
          <div className="banner-text">{saveError}</div>
          <div className="banner-actions">
            <button type="button" className="text-button" onClick={handleRetrySave}>
              Retry
            </button>
          </div>
        </div>
      ) : null}

      {showRecovery ? (
        <div className="banner warm" role="status">
          <div className="banner-text">
            Your {recoveredTimer?.activityId ? activityById.get(recoveredTimer.activityId)?.name : 'activity'}{
              ' '
            }timer is still{' '}
            {recoveredTimer?.status === 'paused' ? 'paused' : 'running'} from{' '}
            {formatTimeOfDay(recoveredTimer!.startedAt, tz)}
            {recoveredTimer?.status === 'paused' ? ` with ${formatDuration(timerElapsedSeconds(recoveredTimer!, now))} recorded` : ''}.
          </div>
          <div className="banner-actions">
            <button type="button" className="text-button" onClick={() => setRecoveryDismissed(true)}>
              Continue tracking
            </button>
            <button type="button" className="text-button accent" onClick={handleStopRecovered}>
              Stop &amp; Save
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => setConfirm({ kind: 'discard-recovered' })}
            >
              Discard session
            </button>
          </div>
        </div>
      ) : null}

      {reminderDue ? (
        <div className="banner warm" role="status">
          <div className="banner-text">🌙 How was your day? Take a minute to log your progress.</div>
          <div className="banner-actions">
            <button
              type="button"
              className="text-button accent"
              onClick={() => {
                dismissReminder();
                setModal({ type: 'review' });
              }}
            >
              Review day
            </button>
            <button type="button" className="text-button" onClick={snoozeReminder}>
              Remind me later
            </button>
            <button type="button" className="text-button" onClick={dismissReminder}>
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {/* Main content area - tab dependent */}
      <div className="main-content">
        {tab === 'time' ? (
          <>
            {timeActivities.length === 0 ? (
              <div className="empty-state">
                <div className="empty-emoji" aria-hidden="true">🌱</div>
                <h2>Nothing tracked yet</h2>
                <p>
                  Add an activity — Coding, Piano, Running, anything — and FocusHero fills a year of squares as you show up.
                </p>
                <div className="empty-example" aria-hidden="true">
                  {Array.from({ length: 14 }).map((_, index) => (
                    <span key={index} />
                  ))}
                </div>
                <button type="button" className="button primary" onClick={() => setModal({ type: 'add' })}>
                  <PlusIcon width={13} height={13} /> Add your first activity
                </button>
              </div>
            ) : (
              <div className="activity-list">
                {timeActivities.map((activity) => {
                  const gridData = buildGridFor(activity.id, data, selectedYear, today, tz);
                  const streak = streakForActivity(data.entries, data.targets, activity.id, today);
                  const yearSeconds = activityYearSeconds(data.entries, activity.id, selectedYear);
                  const todayTarget = targetForDate(data.targets, activity.id, today)?.targetMinutes ?? null;
                  const todaySeconds =
                    baseDaySeconds(data.entries, activity.id, today) +
                    (active?.activityId === activity.id ? provisionalTodaySeconds : 0);
                  return (
                    <ActivityCard
                      key={activity.id}
                      activity={activity}
                      grid={gridData}
                      streak={streak}
                      yearSeconds={yearSeconds}
                      todaySeconds={todaySeconds}
                      todayTargetMinutes={todayTarget}
                      timer={active?.activityId === activity.id ? active : null}
                      now={now}
                      onStart={handleStart}
                      onOpenToday={(item) => setModal({ type: 'day', activityId: item.id, dateKey: today })}
                      onSelectDate={(item, dateKey) => setModal({ type: 'day', activityId: item.id, dateKey })}
                      onEdit={(item) => setModal({ type: 'edit', activityId: item.id })}
                      onArchive={handleArchive}
                      onDelete={handleDelete}
                      onMove={handleMove}
                      onPause={handlePause}
                      onResume={handleResume}
                      onStopTimer={handleStopTimer}
                      onDiscardTimer={handleDiscardTimer}
                      onReorder={handleReorder}
                    />
                  );
                })}
              </div>
            )}
            {timeActivities.length > 0 ? (
              <div className="legend">
                <span>Less</span>
                <div className="legend-swatches">
                  {[0, 1, 2, 3, 4].map((level) => (
                    <span
                      key={level}
                      className="legend-swatch"
                      style={{ backgroundColor: level === 0 ? '#2e2f35' : '#d8dadf', opacity: level === 0 ? 1 : 0.16 + level * 0.21 }}
                    />
                  ))}
                </div>
                <span>More</span>
              </div>
            ) : null}
            <p className="legend-note">
              Square colour is the share of that activity's own daily target. 30 minutes of Running and 3 hours of Coding both fill up at their own target.
            </p>
          </>
        ) : null}

        {tab === 'counts' ? (
          <CountsPage
            today={today}
            showToast={showToast}
            onEdit={(a) => setModal({ type: 'edit', activityId: a.id })}
            onArchive={handleArchive}
            onDelete={handleDelete}
            onOpenHistory={(a) => setCountHistoryActivity(a)}
            onAdd={() => setModal({ type: 'add' })}
          />
        ) : null}

        {tab === 'insights' ? (
          <InsightsPage today={today} tz={tz} />
        ) : null}
      </div>

      <footer className="app-footer">
        FocusHero stores data on this device. Export a JSON backup from Settings before clearing browser or app storage.
      </footer>

      {/* Modals */}
      {modal?.type === 'add' ? (
        <ActivityForm
          mode="create"
          targets={data.targets}
          timezone={tz}
          onClose={() => setModal(null)}
          onSaved={(message) => showToast(message)}
        />
      ) : null}
      {modal?.type === 'edit' && editingActivity ? (
        <ActivityForm
          mode="edit"
          activity={editingActivity}
          targets={data.targets}
          timezone={tz}
          onClose={() => setModal(null)}
          onSaved={(message) => showToast(message)}
        />
      ) : null}
      {modal?.type === 'day' && dayActivity ? (
        <DayDetail
          activity={dayActivity}
          dateKey={modal.dateKey}
          timezone={tz}
          onClose={() => setModal(null)}
          onChanged={(message) => showToast(message)}
        />
      ) : null}
      {modal?.type === 'review' ? (
        <DailyReview
          dateKey={modal.dateKey ?? today}
          timezone={tz}
          onClose={() => setModal(null)}
          onChanged={(message) => showToast(message)}
          onSnooze={snoozeReminder}
        />
      ) : null}
      {modal?.type === 'settings' ? (
        <SettingsDialog
          onClose={() => setModal(null)}
          onChanged={(message) => showToast(message)}
        />
      ) : null}

      <ConfirmDialog
        open={confirm?.kind === 'switch-timer'}
        title="Switch timers?"
        message={switchFrom && switchTo ? `${switchFrom.name} timer is running. Stop and save ${switchFrom.name}, then start ${switchTo.name}?` : 'Stop the running timer before starting another?'}
        confirmLabel="Stop & Save, then Start"
        onConfirm={runConfirm}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.kind === 'archive'}
        title="Archive this activity?"
        message={archiveActivity ? archiveWithTimer ? `Stop and save the running timer, then archive ${archiveActivity.name}. Its heatmap and history stay available in Settings.` : `Archive ${archiveActivity.name}? It disappears from the dashboard, but its time history remains available in Settings.` : 'Archive this activity?'}
        confirmLabel={archiveWithTimer ? 'Stop, save & archive' : 'Archive'}
        onConfirm={runConfirm}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.kind === 'delete'}
        title="Delete permanently?"
        message={deleteActivityTarget ? `Delete ${deleteActivityTarget.name} permanently? This removes all of its time entries, target history, and heatmap. This cannot be undone. Export a backup first if you want to keep it.` : 'Delete this activity permanently?'}
        confirmLabel="Delete activity"
        danger
        onConfirm={runConfirm}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.kind === 'discard-timer'}
        title="Discard this timer?"
        message="The running session will be cancelled and no time will be added."
        confirmLabel="Discard"
        danger
        onConfirm={runConfirm}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm?.kind === 'discard-recovered'}
        title="Discard the recovered session?"
        message="No time will be added. This cannot be undone."
        confirmLabel="Discard session"
        danger
        onConfirm={runConfirm}
        onClose={() => setConfirm(null)}
      />

      {countHistoryActivity ? (
        <CountHistory
          activity={countHistoryActivity}
          timezone={tz}
          onClose={() => setCountHistoryActivity(null)}
          onChanged={(message) => showToast(message)}
        />
      ) : null}

      {/* Bottom navigation */}
      <nav className="bottom-nav" aria-label="Main navigation">
        <button type="button" className={tab === 'time' ? 'active' : ''} onClick={() => setTab('time')}>Time</button>
        <button type="button" className={tab === 'counts' ? 'active' : ''} onClick={() => setTab('counts')}>Counts</button>
        <button type="button" className={tab === 'insights' ? 'active' : ''} onClick={() => setTab('insights')}>Insights</button>
      </nav>

      {toast ? (
        <div className={`toast${toast.error ? ' error' : ''}`} role="status" aria-live="polite">
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}

function buildGridFor(activityId: string, data: ReturnType<typeof useStore>['data'], year: number, today: string, tz: string) {
  const totals = dailyTotalsForYear(data.entries, activityId, year);
  const targets = data.targets;
  return buildYearGrid({
    year,
    todayKey: today,
    timezone: tz,
    getSeconds: (dateKey) => totals.get(dateKey) ?? 0,
    getTargetMinutes: (dateKey) => targetForDate(targets, activityId, dateKey)?.targetMinutes ?? null,
  });
}

function baseDaySeconds(entries: { activityId: string; localDate: string; durationSeconds: number }[], activityId: string, dateKey: string): number {
  let total = 0;
  for (const entry of entries) {
    if (entry.activityId === activityId && entry.localDate === dateKey) total += entry.durationSeconds;
  }
  return Math.max(0, total);
}