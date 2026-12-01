import { useState } from 'react';

import { addCountEntry, countDayTotal, undoLastCountEntry, useStore } from '../store/store';
import type { Activity, HeatmapLevel } from '../types';
import { buildYearGrid } from '../lib/heatmap';
import { Heatmap } from './Heatmap';
import { countDayTotalFor } from '../lib/stats';
import { formatLongDate } from '../lib/date';

interface CountCardProps {
  activity: Activity;
  today: string;
  onOpenHistory: (activity: Activity) => void;
  onEdit: (activity: Activity) => void;
  onArchive: (activity: Activity) => void;
  onDelete: (activity: Activity) => void;
  showToast: (message: string, error?: boolean) => void;
}

export function CountCard({ activity, today, onOpenHistory, onEdit, onArchive, onDelete, showToast }: CountCardProps) {
  const { data } = useStore();
  const todayTotal = countDayTotal(activity.id, today);
  const targetEntry = data.targets
    .filter((t) => t.activityId === activity.id && t.effectiveFromDate <= today)
    .sort((a, b) => b.effectiveFromDate.localeCompare(a.effectiveFromDate))[0];
  const targetValue = targetEntry?.targetMinutes ?? null;
  const unit = activity.unit || 'reps';

  const [custom, setCustom] = useState('');
  const [mode, setMode] = useState<'add' | 'subtract'>('add');
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const quickAdds = activity.quickAdds && activity.quickAdds.length ? activity.quickAdds : [5, 10, 20];
  const heatmapMode = activity.heatmapMode ?? 'target';

  const year = new Date().getFullYear();
  const yearEntries = data.countEntries.filter(
    (e) => e.activityId === activity.id && e.localDate.startsWith(`${year}-`)
  );
  const yearGrid = buildYearGrid({
    year,
    todayKey: today,
    timezone: data.settings?.timezone ?? 'Asia/Kolkata',
    getSeconds: (dateKey: string) => countDayTotalFor(data.countEntries, activity.id, dateKey),
    getTargetMinutes: (_dateKey: string) => targetValue,
    getLevel: (seconds: number, targetMinutes: number | null): HeatmapLevel => {
      if (heatmapMode === 'activity') return seconds > 0 ? 3 : 0;
      if (heatmapMode === 'adaptive') {
        const allTotals = yearEntries.map((e) => e.amount).filter((a) => a > 0);
        if (allTotals.length === 0) return 0;
        const sorted = allTotals.sort((a, b) => a - b);
        const percentileIndex = Math.ceil((sorted.length * 0.8) - 1);
        const highWaterMark = sorted[percentileIndex];
        if (highWaterMark <= 0) return 0;
        const ratio = Math.min(1, seconds / highWaterMark);
        if (ratio >= 0.75) return 4;
        if (ratio >= 0.5) return 3;
        if (ratio >= 0.25) return 2;
        if (ratio > 0) return 1;
        return 0;
      }
      // target mode (default)
      if (targetMinutes != null && targetMinutes > 0) {
        const percentage = Math.min(100, (seconds / targetMinutes) * 100);
        if (percentage >= 75) return 4;
        if (percentage >= 50) return 3;
        if (percentage >= 25) return 2;
        if (percentage > 0) return 1;
        return 0;
      }
      return 0;
    },
  });

  const handleQuick = (amount: number) => {
    setError(null);
    const res = mode === 'add'
      ? addCountEntry(activity.id, today, amount, 'quick')
      : addCountEntry(activity.id, today, -amount, 'adjustment');
    if (!res.ok) {
      setError(res.error);
      showToast(res.error, true);
    } else {
      showToast(mode === 'add' ? `+${amount} ${unit}` : `-${amount} ${unit}`);
    }
  };

  const handleCustom = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const val = Number(custom);
    if (!Number.isFinite(val) || val <= 0) {
      setError('Enter a positive number.');
      return;
    }
    const res = mode === 'add'
      ? addCountEntry(activity.id, today, val, 'custom')
      : addCountEntry(activity.id, today, -val, 'adjustment');
    if (!res.ok) {
      setError(res.error);
      showToast(res.error, true);
    } else {
      setCustom('');
      showToast(mode === 'add' ? `+${val} ${unit}` : `-${val} ${unit}`);
    }
  };

  const handleUndo = () => {
    const res = undoLastCountEntry(activity.id, today);
    if (!res.ok) showToast(res.error, true);
    else showToast('Undone.');
  };

  const percent = targetValue ? (todayTotal / targetValue) * 100 : null;
  const complete = percent != null && percent >= 100;

  return (
    <article className="activity-card count-card" style={{ '--accent': activity.color } as React.CSSProperties}>
      <header className="card-header">
        <div className="card-ident">
          <span className="emoji-tile" aria-hidden="true">{activity.emoji}</span>
          <div className="card-title-wrap">
            <h2 className="card-title">{activity.name}</h2>
            <div className="card-meta">
              <span className="today-progress">
                Today {todayTotal} / {targetValue != null ? `${targetValue} ${unit}` : `— ${unit}`}
                {targetValue != null && percent != null ? ` · ${Math.round(percent)}%` : ''}
                {complete ? ' ✓' : ''}
              </span>
            </div>
          </div>
        </div>
        <div className="card-actions">
          <button type="button" className="pill-button" onClick={() => onOpenHistory(activity)} aria-label={`History for ${activity.name}`}>
            History
          </button>
          <div className="menu-wrap">
            <button type="button" className="menu-trigger" onClick={() => setMenuOpen((o) => !o)} aria-label={`Options for ${activity.name}`}>•••</button>
            {menuOpen ? (
              <div className="menu" role="menu">
                <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onEdit(activity); }}>Edit</button>
                <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onArchive(activity); }}>Archive</button>
                <button type="button" role="menuitem" className="danger" onClick={() => { setMenuOpen(false); onDelete(activity); }}>Delete…</button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {targetValue != null ? (
        <div className="day-progress-bar" aria-hidden="true">
          <span style={{ width: `${Math.min(100, Math.max(0, percent ?? 0))}%`, backgroundColor: activity.color }} />
        </div>
      ) : null}

      <Heatmap
        grid={yearGrid}
        accent={activity.color}
        activityName={activity.name}
        onSelectDate={(dateKey) => showToast(`Opened ${formatLongDate(dateKey)}`)}
        formatValue={(value) => `${value} ${unit}`}
      />

      <div className="log-form" style={{ marginTop: 8 }}>
        <div className="quick-row" aria-label="Quick add">
          <div className="segmented" role="group" aria-label="Add or subtract">
            <button type="button" className={mode === 'add' ? 'selected' : ''} aria-pressed={mode === 'add'} onClick={() => setMode('add')}>Add</button>
            <button type="button" className={mode === 'subtract' ? 'selected' : ''} aria-pressed={mode === 'subtract'} onClick={() => setMode('subtract')}>Subtract</button>
          </div>
          <span className="quick-divider" aria-hidden="true" />
          {quickAdds.map((q) => (
            <button type="button" className="quick-chip" key={q} onClick={() => handleQuick(q)}>
              {mode === 'add' ? '+' : '−'}{q}
            </button>
          ))}
          <button type="button" className="quick-chip" onClick={handleUndo} title="Undo last entry">Undo</button>
        </div>
        <form onSubmit={handleCustom} className="log-form-top" style={{ marginTop: 8 }}>
          <input
            type="number"
            className="text-input"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="Custom amount"
            min={1}
          />
          <button type="submit" className="button primary small">
            {mode === 'add' ? 'Add' : 'Subtract'}
          </button>
        </form>
        {error ? <p className="inline-form-error" role="alert">{error}</p> : null}
      </div>
    </article>
  );
}
