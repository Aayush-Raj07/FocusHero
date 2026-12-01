import { useState, type FormEvent } from 'react';
import { formatLongDate, todayKey } from '../lib/date';
import { formatDuration, formatPercent, formatTargetMinutes } from '../lib/format';
import { completionLevel, completionPercent, targetForDate } from '../lib/heatmap';
import { entriesForDate } from '../lib/stats';
import {
  addManualTime,
  deleteEntry,
  subtractTime,
  updateEntry,
  useStore,
} from '../store/store';
import type { Activity, TimeEntry } from '../types';
import { DurationInput } from './DurationInput';
import { Modal } from './Modal';

interface DayDetailProps {
  activity: Activity;
  dateKey: string;
  timezone: string;
  onClose: () => void;
  onChanged: (message: string) => void;
}

function sourceLabel(entry: TimeEntry): string {
  if (entry.source === 'timer') return 'Timer';
  if (entry.source === 'manual') return 'Manual';
  return 'Correction';
}

export function DayDetail({ activity, dateKey, timezone, onClose, onChanged }: DayDetailProps) {
  const { data } = useStore();
  const entries = entriesForDate(data.entries, activity.id, dateKey);
  const total = entries.reduce((sum, entry) => sum + entry.durationSeconds, 0);
  const target = targetForDate(data.targets, activity.id, dateKey);
  const targetMinutes = target?.targetMinutes ?? null;
  const percent = completionPercent(total, targetMinutes);
  const level = completionLevel(total, targetMinutes);
  const isFuture = dateKey > todayKey(timezone);

  const [mode, setMode] = useState<'add' | 'subtract'>('add');
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editHours, setEditHours] = useState(0);
  const [editMinutes, setEditMinutes] = useState(0);
  const [editNote, setEditNote] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const submitCustom = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const seconds = hours * 3600 + minutes * 60;
    if (seconds < 60) {
      setError('Enter at least one minute, or use a quick amount.');
      return;
    }
    const result =
      mode === 'add'
        ? addManualTime(activity.id, dateKey, seconds, note)
        : subtractTime(activity.id, dateKey, seconds, note);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setHours(0);
    setMinutes(0);
    setNote('');
    onChanged(mode === 'add' ? 'Time added.' : 'Time subtracted.');
  };

  const quick = (seconds: number) => {
    setError(null);
    const result =
      mode === 'add'
        ? addManualTime(activity.id, dateKey, seconds)
        : subtractTime(activity.id, dateKey, seconds);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onChanged(mode === 'add' ? `Added ${formatDuration(seconds)}.` : `Subtracted ${formatDuration(seconds)}.`);
  };

  const startEditing = (entry: TimeEntry) => {
    const absolute = Math.abs(entry.durationSeconds);
    setEditingId(entry.id);
    setEditHours(Math.floor(absolute / 3600));
    setEditMinutes(Math.round((absolute % 3600) / 60));
    setEditNote(entry.note ?? '');
    setEditError(null);
    setDeleteConfirmId(null);
  };

  const saveEdit = (entry: TimeEntry) => {
    const absolute = editHours * 3600 + editMinutes * 60;
    if (absolute < 60) {
      setEditError('Enter at least one minute, or delete the entry.');
      return;
    }
    const result = updateEntry(entry.id, {
      durationSeconds: entry.durationSeconds < 0 ? -absolute : absolute,
      note: editNote,
    });
    if (!result.ok) {
      setEditError(result.error);
      return;
    }
    setEditingId(null);
    onChanged('Entry updated.');
  };

  const removeEntry = (entryId: string) => {
    const result = deleteEntry(entryId);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDeleteConfirmId(null);
    onChanged('Entry deleted.');
  };

  const progressWidth = percent == null ? (total > 0 ? 100 : 0) : Math.min(100, Math.max(0, percent));

  return (
    <Modal
      open
      onClose={onClose}
      title={
        <span className="day-heading">
          <span className="card-emoji" aria-hidden="true">{activity.emoji}</span>
          <span>{activity.name}</span>
        </span>
      }
      subtitle={formatLongDate(dateKey)}
      titleId="day-detail-title"
    >
      <div className="stats-grid">
        <div className="stat">
          <div className="stat-label">Logged</div>
          <div className="stat-value">{formatDuration(total)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Daily target</div>
          <div className={`stat-value${targetMinutes == null ? ' muted' : ''}`}>
            {formatTargetMinutes(targetMinutes)}
          </div>
        </div>
        <div className="stat stat-wide">
          <div className="stat-label">Completion</div>
          <div className="stat-value">
            {targetMinutes == null
              ? total > 0
                ? 'Tracked'
                : '—'
              : formatPercent(percent)}
            {targetMinutes != null ? <span style={{ color: '#85878f', fontWeight: 500 }}> · L{level}</span> : null}
          </div>
        </div>
      </div>
      <div className="day-progress-bar" aria-hidden="true">
        <span style={{ width: `${progressWidth}%`, backgroundColor: activity.color }} />
      </div>
      <p className="field-hint" style={{ marginBottom: 4 }}>
        {targetMinutes == null
          ? 'No target on this date — any recorded time shows a light square (level 1).'
          : percent != null && percent >= 100
            ? `Target met. The square is full from 75% upward; the true percentage is ${formatPercent(percent)}.`
            : `Level ${level} of 4. Intensity comes from this activity’s own target — full at 75% or more.`}
      </p>

      <div className="section-label">Entries</div>
      {entries.length === 0 ? (
        <div className="empty-entries">Nothing logged on this day yet.</div>
      ) : (
        <div className="entry-list">
          {entries.map((entry) => {
            const negative = entry.durationSeconds < 0;
            if (editingId === entry.id) {
              return (
                <div className="entry-edit" key={entry.id}>
                  <DurationInput
                    idPrefix={`edit-${entry.id}`}
                    hours={editHours}
                    minutes={editMinutes}
                    onChange={(nextHours, nextMinutes) => {
                      setEditHours(nextHours);
                      setEditMinutes(nextMinutes);
                    }}
                  />
                  <input
                    className="text-input"
                    value={editNote}
                    onChange={(event) => setEditNote(event.target.value)}
                    placeholder="Note (optional)"
                    maxLength={140}
                  />
                  {editError ? <p className="inline-form-error" role="alert">{editError}</p> : null}
                  <div className="entry-edit-actions">
                    <button type="button" className="button small" onClick={() => setEditingId(null)}>
                      Cancel
                    </button>
                    <button type="button" className="button small primary" onClick={() => saveEdit(entry)}>
                      Save entry
                    </button>
                  </div>
                </div>
              );
            }
            if (deleteConfirmId === entry.id) {
              return (
                <div className="entry-edit" key={entry.id}>
                  <p style={{ color: '#c4c5cb', fontSize: 12 }}>
                    Delete this {formatDuration(Math.abs(entry.durationSeconds))} entry? The day’s
                    total will update immediately.
                  </p>
                  <div className="entry-edit-actions">
                    <button type="button" className="button small" onClick={() => setDeleteConfirmId(null)}>
                      Cancel
                    </button>
                    <button type="button" className="button small danger" onClick={() => removeEntry(entry.id)}>
                      Delete entry
                    </button>
                  </div>
                </div>
              );
            }
            return (
              <div className="entry-row" key={entry.id}>
                <div className="entry-main">
                  <div className={`entry-duration${negative ? ' negative' : ''}`}>
                    {negative ? '−' : ''}
                    {formatDuration(Math.abs(entry.durationSeconds))}
                  </div>
                  <div className="entry-meta">
                    <span>{sourceLabel(entry)}</span>
                    {entry.note ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="entry-note">{entry.note}</span>
                      </>
                    ) : null}
                  </div>
                </div>
                <div className="entry-actions">
                  <button type="button" onClick={() => startEditing(entry)} aria-label="Edit entry">
                    Edit
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      setDeleteConfirmId(entry.id);
                      setEditingId(null);
                    }}
                    aria-label="Delete entry"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!isFuture ? (
        <>
          <div className="section-label">Log time</div>
          <div className="log-form">
            <div className="quick-row" aria-label="Quick time adjustments">
              <div className="segmented" role="group" aria-label="Add or subtract">
                <button
                  type="button"
                  className={mode === 'add' ? 'selected' : ''}
                  aria-pressed={mode === 'add'}
                  onClick={() => setMode('add')}
                >
                  Add
                </button>
                <button
                  type="button"
                  className={mode === 'subtract' ? 'selected' : ''}
                  aria-pressed={mode === 'subtract'}
                  onClick={() => setMode('subtract')}
                >
                  Subtract
                </button>
              </div>
              <span className="quick-divider" aria-hidden="true" />
              {[15, 30, 60].map((amount) => (
                <button type="button" className="quick-chip" key={amount} onClick={() => quick(amount * 60)}>
                  {mode === 'add' ? '+' : '−'}
                  {amount === 60 ? '1h' : `${amount}m`}
                </button>
              ))}
            </div>
            <form onSubmit={submitCustom} noValidate>
              <div className="log-form-top">
                <DurationInput
                  idPrefix="day-log"
                  hours={hours}
                  minutes={minutes}
                  onChange={(nextHours, nextMinutes) => {
                    setHours(nextHours);
                    setMinutes(nextMinutes);
                  }}
                />
                <input
                  className="text-input"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Note (optional)"
                  aria-label="Note for this time entry"
                  maxLength={140}
                />
                <button type="submit" className="button primary small">
                  {mode === 'add' ? 'Add time' : 'Subtract'}
                </button>
              </div>
              {error ? (
                <p className="inline-form-error" role="alert">
                  {error}
                </p>
              ) : null}
            </form>
          </div>
        </>
      ) : (
        <p className="inline-form-error" style={{ marginTop: 12 }}>
          Future dates cannot be logged. Come back on that day to record time.
        </p>
      )}

      <div className="day-footer">
        <span className="hint">
          Time is saved immediately. Timer and manual entries add together for this day’s total.
        </span>
        <button type="button" className="button primary" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}
