import { useEffect, useMemo, useRef, useState } from 'react';
import { todayKey } from '../lib/date';
import { buildCsv, parseBackupJson, previewImport, type ParsedBackup } from '../lib/backup';
import { saveTextFile } from '../lib/export';
import {
  checkNotificationPermission,
  isNativeApp,
  notificationsSupported,
  requestNotificationPermission,
  type PermissionState,
} from '../lib/notifications';
import {
  applyBackup,
  archivedActivities,
  deleteActivity,
  exportJson,
  setArchived,
  updateSettings,
  useStore,
} from '../store/store';
import { Modal } from './Modal';
import { DownloadIcon, UploadIcon } from './icons';

const FALLBACK_TIMEZONES = [
  'UTC',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'Africa/Lagos',
  'America/Anchorage',
  'America/Bogota',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Mexico_City',
  'America/New_York',
  'America/Sao_Paulo',
  'America/Toronto',
  'Asia/Dubai',
  'Asia/Hong_Kong',
  'Asia/Jakarta',
  'Asia/Kolkata',
  'Asia/Manila',
  'Asia/Seoul',
  'Asia/Shanghai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Melbourne',
  'Australia/Sydney',
  'Europe/Berlin',
  'Europe/London',
  'Europe/Madrid',
  'Europe/Paris',
  'Europe/Rome',
  'Europe/Warsaw',
  'Pacific/Auckland',
];

function timezoneOptions(current: string): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  let zones: string[] = [];
  try {
    zones = intl.supportedValuesOf?.('timeZone') ?? [];
  } catch {
    zones = [];
  }
  const list = zones.length > 0 ? zones : FALLBACK_TIMEZONES;
  if (!list.includes(current)) list.push(current);
  return [...new Set(list)].sort((a, b) => a.localeCompare(b));
}

function permissionLabel(permission: PermissionState): { text: string; tone: string } {
  if (permission === 'granted') return { text: 'Allowed', tone: 'ok' };
  if (permission === 'denied') return { text: 'Blocked by system settings', tone: 'bad' };
  if (permission === 'unsupported') return { text: 'Not supported on this device', tone: 'bad' };
  return { text: 'Will ask when you enable reminders', tone: 'warn' };
}

interface SettingsDialogProps {
  onClose: () => void;
  onChanged: (message: string) => void;
}

export function SettingsDialog({ onClose, onChanged }: SettingsDialogProps) {
  const { data } = useStore();
  const { settings } = data;
  const [permission, setPermission] = useState<PermissionState>(
    notificationsSupported() ? 'prompt' : 'unsupported',
  );
  const [busy, setBusy] = useState(false);
  const [archivedDeleteId, setArchivedDeleteId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<ParsedBackup | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const timezones = useMemo(() => timezoneOptions(settings.timezone), [settings.timezone]);
  const archived = archivedActivities(data);
  const native = isNativeApp();

  useEffect(() => {
    let active = true;
    void checkNotificationPermission().then((state) => {
      if (active) setPermission(state);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleReminderToggle = async (enabled: boolean) => {
    setBusy(true);
    if (!enabled) {
      const result = updateSettings({ reminderEnabled: false });
      setBusy(false);
      if (!result.ok) onChanged(result.error);
      else onChanged('Nightly reminder turned off.');
      return;
    }

    let nextPermission = permission;
    if (!native && !notificationsSupported()) {
      nextPermission = 'unsupported';
    } else if (nextPermission !== 'granted') {
      nextPermission = await requestNotificationPermission();
      setPermission(nextPermission);
    }

    const result = updateSettings({
      reminderEnabled: true,
      notificationPermission:
        nextPermission === 'prompt' || nextPermission === 'unsupported' ? 'unsupported' : nextPermission,
    });
    setBusy(false);
    if (!result.ok) {
      onChanged(result.error);
      return;
    }
    if (nextPermission === 'denied') {
      onChanged('Notifications are blocked, so FocusHero will remind you inside the app instead.');
    } else if (nextPermission === 'unsupported') {
      onChanged('Notifications are unavailable here — the in-app reminder still appears.');
    } else {
      onChanged(`Nightly reminder set for ${settings.reminderTime}.`);
    }
  };

  const handleReminderTime = (value: string) => {
    const result = updateSettings({ reminderTime: value });
    if (!result.ok) onChanged(result.error);
  };

  const handleExportJson = async () => {
    const date = todayKey(settings.timezone);
    const result = await saveTextFile(
      `focushero-backup-${date}.json`,
      exportJson(),
      'application/json',
      'FocusHero JSON backup',
    );
    onChanged(result.message);
  };

  const handleExportCsv = async () => {
    const date = todayKey(settings.timezone);
    const result = await saveTextFile(
      `focushero-entries-${date}.csv`,
      buildCsv(data),
      'text/csv;charset=utf-8',
      'FocusHero time entries CSV',
    );
    onChanged(result.message);
  };

  const handleFile = async (file: File) => {
    setImportError(null);
    setImportMessage(null);
    setPendingImport(null);
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text, settings);
      if (!parsed.ok) {
        setImportError(parsed.error);
        return;
      }
      const preview = previewImport(data, parsed.backup.data);
      if (preview.activities === 0 && preview.entries === 0) {
        setImportError('Nothing new to import — every record in this backup is already in FocusHero.');
        return;
      }
      setPendingImport(parsed.backup);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Could not read that file.');
    }
  };

  const applyPendingImport = () => {
    if (!pendingImport) return;
    const result = applyBackup(pendingImport);
    if (!result.ok) {
      setImportError(result.error);
      return;
    }
    const { summary } = result;
    setImportMessage(
      `Imported ${summary.activities} activities, ${summary.entries} entries, ${summary.targets} targets and ${summary.reviews} reviews.` +
        (summary.duplicatesSkipped > 0 ? ` ${summary.duplicatesSkipped} duplicates skipped.` : '') +
        (summary.activeTimersSkipped > 0 ? ' Active timers from the backup were ignored.' : ''),
    );
    setPendingImport(null);
    onChanged('Backup imported.');
  };

  const preview = pendingImport ? previewImport(data, pendingImport.data) : null;

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title="Settings"
      subtitle="Reminders, timezone, and your data — kept on this device."
      titleId="settings-title"
    >
      <section className="settings-section">
        <h3 className="settings-heading">Nightly reminder</h3>
        <div className="setting-row">
          <div>
            <div className="setting-name">Remind me to review the day</div>
            <div className="setting-desc">One calm reminder. Never after you finish the review.</div>
          </div>
          <input
            type="checkbox"
            className="switch"
            checked={settings.reminderEnabled}
            disabled={busy}
            aria-label="Enable nightly reminder"
            onChange={(event) => void handleReminderToggle(event.target.checked)}
          />
        </div>
        <div className="setting-row">
          <label className="setting-name" htmlFor="reminder-time">
            Reminder time
          </label>
          <div className="setting-inline">
            <input
              id="reminder-time"
              type="time"
              className="time-input"
              value={settings.reminderTime}
              onChange={(event) => handleReminderTime(event.target.value)}
            />
            <span className="setting-desc" style={{ margin: 0 }}>
              {settings.timezone}
            </span>
          </div>
        </div>
        <div className="setting-row">
          <div>
            <div className="setting-name">{native ? 'Android notifications' : 'Browser notifications'}</div>
            <div className="setting-desc">
              {settings.reminderEnabled
                ? 'A notification opens FocusHero to the daily review when supported.'
                : 'Enable reminders to request notification permission.'}
            </div>
          </div>
          <span className={`status-dot ${permissionLabel(permission).tone}`}>
            {permissionLabel(permission).text}
          </span>
        </div>
        {settings.reminderEnabled && permission !== 'granted' && permission !== 'unsupported' ? (
          <button
            type="button"
            className="button small"
            onClick={async () => {
              const result = await requestNotificationPermission();
              setPermission(result);
              updateSettings({
                notificationPermission: result === 'denied' ? 'denied' : result === 'granted' ? 'granted' : null,
              });
              onChanged(
                result === 'granted'
                  ? 'Notifications allowed.'
                  : 'Notifications were not allowed; in-app reminders still work.',
              );
            }}
          >
            Allow notifications
          </button>
        ) : null}
        <div className="limitation">
          {native ? (
            <>
              <strong style={{ color: '#b9bac1' }}>How reminders work here:</strong> FocusHero schedules
              local Android notifications for the next 60 evenings at your chosen time, skipping any day
              you have already reviewed. Android delivers them even when the app is closed. If exact
              alarms are not allowed, delivery may be a little late; battery restrictions can delay it
              further. Open FocusHero occasionally to reschedule, or use the review button anytime.
            </>
          ) : (
            <>
              <strong style={{ color: '#b9bac1' }}>Browser limitation:</strong> this is the web build.
              Reminders are checked while FocusHero is open in a tab, and a browser notification can
              appear if you grant permission. Once the browser is fully closed, no reminder is
              delivered — there is no push server in this build. The Android APK schedules real
              notifications on the device; the in-app review always remains available.
            </>
          )}
        </div>
      </section>

      <section className="settings-section">
        <h3 className="settings-heading">Timezone &amp; week</h3>
        <div className="setting-row stack">
          <label className="setting-name" htmlFor="timezone-select">
            Timezone
          </label>
          <select
            id="timezone-select"
            className="select-input"
            value={settings.timezone}
            onChange={(event) => {
              const result = updateSettings({ timezone: event.target.value });
              if (!result.ok) onChanged(result.error);
              else onChanged(`Timezone set to ${event.target.value}. Existing entries keep their dates.`);
            }}
          >
            {timezones.map((zone) => (
              <option value={zone} key={zone}>
                {zone}
              </option>
            ))}
          </select>
          <p className="setting-desc">
            Used for today’s date, heatmap placement, midnight splits, and streaks. Changing it
            affects new logs; saved entries keep the local date they were recorded under.
          </p>
        </div>
        <div className="setting-row">
          <div>
            <div className="setting-name">Week starts on</div>
            <div className="setting-desc">Monday, matching the yearly heatmap layout.</div>
          </div>
          <span className="setting-desc" style={{ margin: 0 }}>Monday (fixed)</span>
        </div>
      </section>

      <section className="settings-section">
        <h3 className="settings-heading">Your data</h3>
        <p className="setting-desc" style={{ marginTop: 0, marginBottom: 9 }}>
          Stays on this device. Export a backup before uninstalling or clearing app storage.
        </p>
        <div className="data-actions">
          <button type="button" className="button small" onClick={() => void handleExportJson()}>
            <DownloadIcon /> Export JSON
          </button>
          <button type="button" className="button small" onClick={() => void handleExportCsv()}>
            <DownloadIcon /> Export CSV
          </button>
          <button type="button" className="button small" onClick={() => fileRef.current?.click()}>
            <UploadIcon /> Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleFile(file);
              event.target.value = '';
            }}
          />
        </div>
        <p className="info-note">
          CSV contains activity name, date, duration, source, and note. Import merges by stable IDs
          and never overwrites records already on this device.
        </p>
        {importError ? (
          <p className="inline-form-error" role="alert" style={{ marginTop: 8 }}>
            {importError}
          </p>
        ) : null}
        {importMessage ? (
          <p className="import-summary" role="status">{importMessage}</p>
        ) : null}
        {preview && pendingImport ? (
          <div className="import-summary">
            <strong style={{ color: '#e6e7ea' }}>Ready to import</strong>
            <ul>
              <li>{preview.activities} new activities</li>
              <li>{preview.entries} new time entries</li>
              <li>{preview.targets} new target records</li>
              <li>{preview.reviews} daily reviews</li>
              {preview.duplicatesSkipped > 0 ? (
                <li>{preview.duplicatesSkipped} duplicates will be skipped</li>
              ) : null}
              {preview.activeTimersSkipped > 0 ? (
                <li>{preview.activeTimersSkipped} unfinished timers ignored</li>
              ) : null}
              {preview.timezoneChange ? (
                <li className="warn-text">
                  Settings will switch timezone to {preview.timezoneChange}
                </li>
              ) : null}
            </ul>
            <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
              <button type="button" className="button small primary" onClick={applyPendingImport}>
                Import this backup
              </button>
              <button type="button" className="button small" onClick={() => setPendingImport(null)}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <section className="settings-section">
        <h3 className="settings-heading">Archived activities</h3>
        {archived.length === 0 ? (
          <p className="setting-desc" style={{ marginTop: 0 }}>
            Nothing archived. Archiving hides an activity from the dashboard but keeps its history.
          </p>
        ) : (
          <div className="archived-list">
            {archived.map((activity) => (
              <div className="archived-row" key={activity.id}>
                <div className="name">
                  <span aria-hidden="true">{activity.emoji}</span>
                  <span>{activity.name}</span>
                </div>
                {archivedDeleteId === activity.id ? (
                  <div className="archived-actions">
                    <button type="button" className="button small" onClick={() => setArchivedDeleteId(null)}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="button small danger"
                      onClick={() => {
                        const result = deleteActivity(activity.id);
                        setArchivedDeleteId(null);
                        onChanged(result.ok ? `Deleted ${activity.name} and its history.` : result.error);
                      }}
                    >
                      Delete permanently
                    </button>
                  </div>
                ) : (
                  <div className="archived-actions">
                    <button
                      type="button"
                      className="button small"
                      onClick={() => {
                        const result = setArchived(activity.id, false);
                        onChanged(result.ok ? `Restored ${activity.name}.` : result.error);
                      }}
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      className="button small danger"
                      onClick={() => setArchivedDeleteId(activity.id)}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
            {archivedDeleteId ? (
              <p className="inline-form-error" role="alert">
                Deleting permanently removes this activity’s entries, target history, and heatmap.
                This cannot be undone.
              </p>
            ) : null}
          </div>
        )}
        <p className="info-note">
          Archived activities keep every time entry and stay in exports. Their history is not
          deleted by archiving.
        </p>
      </section>

      <section className="settings-section">
        <h3 className="settings-heading">About</h3>
        <p className="setting-desc" style={{ marginTop: 0 }}>
          FocusHero 1.0 · a calm yearly tracker. Heatmap intensity is the percentage of each
          activity’s own daily target, capped visually at level 4.
        </p>
        <p className="info-note">
          Data is stored locally on this device and never uploaded. Deleting app storage removes it
          permanently, so keep a JSON backup.
        </p>
      </section>

      <div className="modal-actions">
        <button type="button" className="button primary" onClick={onClose}>
          Done
        </button>
      </div>
      {settings.notificationPermission === 'denied' ? (
        <p className="info-note">
          Notification permission is denied. Enable it in your device settings if you want system
          notifications; the in-app review above remains available.
        </p>
      ) : null}
    </Modal>
  );
}
