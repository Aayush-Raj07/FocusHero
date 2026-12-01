import { useState } from 'react';
import { daysInMonth, formatLongDate, todayKey } from '../lib/date';
import { countDayTotal, countEntriesForDate, addCountEntry, deleteCountEntry, updateCountEntry, useStore } from '../store/store';
import { countDailyTotalsForYear, countMonthTotal, countActivityYearTotal } from '../lib/stats';
import type { Activity } from '../types';
import { Modal } from './Modal';

interface CountHistoryProps {
  activity: Activity;
  timezone: string;
  onClose: () => void;
  onChanged: (message: string) => void;
}

export function CountHistory({ activity, timezone, onClose, onChanged }: CountHistoryProps) {
  const { data } = useStore();
  const today = todayKey(timezone);
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState(today);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editNote, setEditNote] = useState('');

  const unit = activity.unit || 'reps';
  const totals = countDailyTotalsForYear(data.countEntries, activity.id, year);
  const monthTotal = countMonthTotal(data.countEntries, activity.id, year, month);
  const yearTotal = countActivityYearTotal(data.countEntries, activity.id, year);

  const days = daysInMonth(year, month);
  const dates: string[] = [];
  for (let d = 1; d <= days; d++) {
    dates.push(`${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const val = Number(amount);
    if (!Number.isFinite(val) || val === 0) {
      setError('Enter a non-zero number.');
      return;
    }
    if (selectedDate > today) {
      setError('Future dates cannot be logged.');
      return;
    }
    const res = val > 0
      ? addCountEntry(activity.id, selectedDate, val, 'custom', note)
      : addCountEntry(activity.id, selectedDate, val, 'adjustment', note);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setAmount('');
    setNote('');
    onChanged(val > 0 ? `Added ${Math.abs(val)} ${unit}.` : `Subtracted ${Math.abs(val)} ${unit}.`);
  };

  const entries = countEntriesForDate(activity.id, selectedDate);

  return (
    <Modal open onClose={onClose} title={`${activity.emoji} ${activity.name}`} subtitle="Count history" titleId="count-history-title">
      <div className="stats-grid">
        <div className="stat">
          <div className="stat-label">Month total</div>
          <div className="stat-value">{monthTotal} {unit}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Year total</div>
          <div className="stat-value">{yearTotal} {unit}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Selected day</div>
          <div className="stat-value">{countDayTotal(activity.id, selectedDate)} {unit}</div>
        </div>
      </div>

      <div className="year-control" style={{ margin: '12px 0' }} role="group" aria-label="Month selector">
        <button type="button" onClick={() => {
          if (month === 1) { setMonth(12); setYear(year - 1); } else setMonth(month - 1);
        }}>‹</button>
        <span className="year-label">{year} · {new Date(year, month - 1).toLocaleString('default', { month: 'long' })}</span>
        <button type="button" onClick={() => {
          if (month === 12) { setMonth(1); setYear(year + 1); } else setMonth(month + 1);
        }} disabled={year >= new Date().getFullYear() && month >= new Date().getMonth() + 1}>›</button>
      </div>

      <div className="count-day-list">
        {dates.map((d) => {
          const total = totals.get(d) ?? 0;
          const isToday = d === today;
          return (
            <button
              type="button"
              key={d}
              className={`count-day-row${selectedDate === d ? ' selected' : ''}${total > 0 ? ' has-value' : ''}`}
              onClick={() => setSelectedDate(d)}
            >
              <span>{formatLongDate(d)}{isToday ? ' (today)' : ''}</span>
              <span className="count-day-value">{total} {unit}</span>
            </button>
          );
        })}
      </div>

      <div className="section-label" style={{ marginTop: 12 }}>Entries for {formatLongDate(selectedDate)}</div>
      {entries.length === 0 ? (
        <div className="empty-entries">Nothing logged on this day yet.</div>
      ) : (
        <div className="entry-list">
          {entries.map((entry) => {
            if (editingId === entry.id) {
              return (
                <div className="entry-edit" key={entry.id}>
                  <input type="number" className="text-input" value={editAmount} onChange={(e) => setEditAmount(e.target.value)} />
                  <input className="text-input" value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="Note" />
                  <div className="entry-edit-actions">
                    <button type="button" className="button small" onClick={() => setEditingId(null)}>Cancel</button>
                    <button type="button" className="button small primary" onClick={() => {
                      const val = Number(editAmount);
                      if (!Number.isFinite(val) || val === 0) { setError('Enter non-zero.'); return; }
                      const res = updateCountEntry(entry.id, { amount: val, note: editNote });
                      if (!res.ok) setError(res.error); else { setEditingId(null); onChanged('Entry updated.'); }
                    }}>Save</button>
                  </div>
                </div>
              );
            }
            return (
              <div className="entry-row" key={entry.id}>
                <div className="entry-main">
                  <div className="entry-duration">{entry.amount > 0 ? '+' : ''}{entry.amount} {unit}</div>
                  <div className="entry-meta">
                    <span>{entry.source}</span>
                    {entry.note ? <><span>·</span><span className="entry-note">{entry.note}</span></> : null}
                  </div>
                </div>
                <div className="entry-actions">
                  <button type="button" onClick={() => { setEditingId(entry.id); setEditAmount(String(entry.amount)); setEditNote(entry.note ?? ''); }}>Edit</button>
                  <button type="button" className="danger" onClick={() => { deleteCountEntry(entry.id); onChanged('Entry deleted.'); }}>Delete</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {! (selectedDate > today) ? (
        <form onSubmit={handleAdd} className="log-form" style={{ marginTop: 12 }}>
          <div className="log-form-top">
            <input type="number" className="text-input" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount (negative to subtract)" />
            <input className="text-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" />
            <button type="submit" className="button primary small">Save</button>
          </div>
          {error ? <p className="inline-form-error" role="alert">{error}</p> : null}
        </form>
      ) : (
        <p className="inline-form-error" style={{ marginTop: 12 }}>Future dates cannot be logged.</p>
      )}

      <div className="day-footer">
        <button type="button" className="button primary" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}
