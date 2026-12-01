import { useState, type FormEvent } from 'react';
import { todayKey } from '../lib/date';

import { targetForDate } from '../lib/heatmap';
import {
  addActivity,
  setActivityTarget,
  updateActivity,
  PALETTE,
} from '../store/store';
import type { Activity, ActivityKind, ActivityTarget } from '../types';
import { DurationInput } from './DurationInput';
import { Modal } from './Modal';
import { EmojiPicker } from './EmojiPicker';

interface ActivityFormProps {
  mode: 'create' | 'edit';
  activity?: Activity;
  targets: ActivityTarget[];
  timezone: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function ActivityForm({ mode, activity, targets, timezone, onClose, onSaved }: ActivityFormProps) {
  const today = todayKey(timezone);
  const currentTarget = activity ? targetForDate(targets, activity.id, today) : null;

  const [name, setName] = useState(activity?.name ?? '');
  const [emoji, setEmoji] = useState(activity?.emoji ?? '💻');
  const [color, setColor] = useState(activity?.color ?? PALETTE[0]);
  const [kind, setKind] = useState<ActivityKind>(activity?.kind ?? 'time');
  const [unit, setUnit] = useState(activity?.unit ?? 'reps');
  const [quickAddsText, setQuickAddsText] = useState((activity?.quickAdds ?? [5, 10, 20]).join(', '));
  const [supportsSets, setSupportsSets] = useState(activity?.supportsSets ?? false);
  const [heatmapMode, setHeatmapMode] = useState<'target' | 'adaptive' | 'activity'>(activity?.heatmapMode ?? 'target');
  const [hasTarget, setHasTarget] = useState(currentTarget?.targetMinutes != null);
  const [targetValue, setTargetValue] = useState(currentTarget?.targetMinutes ?? (kind === 'time' ? 60 : 20));
  const [hours, setHours] = useState(Math.floor((currentTarget?.targetMinutes ?? 60) / 60));
  const [minutes, setMinutes] = useState((currentTarget?.targetMinutes ?? 60) % 60);
  const [effectiveFrom, setEffectiveFrom] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const targetMinutes = kind === 'time' ? hours * 60 + minutes : Math.round(targetValue);

  const effectiveDateChanged = mode === 'edit' && effectiveFrom !== today;
  const targetChanged =
    (hasTarget ? targetMinutes : null) !== (currentTarget?.targetMinutes ?? null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Give this activity a name.');
      return;
    }
    if (!emoji.trim()) {
      setError('Choose an emoji for this activity.');
      return;
    }
    if (hasTarget) {
      if (kind === 'time' && targetMinutes < 1) {
        setError('Set a daily target of at least 1 minute.');
        return;
      }
      if (kind === 'count' && targetMinutes < 1) {
        setError('Set a daily target of at least 1.');
        return;
      }
    }
    setSaving(true);

    const quickAdds = kind === 'count'
      ? quickAddsText.split(/[,\s]+/).map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
      : undefined;

    if (mode === 'create') {
      const result = addActivity({
        name,
        emoji,
        color,
        kind,
        unit: kind === 'count' ? unit : null,
        quickAdds: kind === 'count' ? (quickAdds && quickAdds.length ? quickAdds : [5, 10, 20]) : undefined,
        supportsSets: kind === 'count' ? supportsSets : undefined,
        heatmapMode: kind === 'count' ? heatmapMode : undefined,
        targetMinutes: hasTarget ? targetMinutes : null,
        targetEffectiveFrom: today,
      });
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved(`Added ${result.activity.name}.`);
      onClose();
      return;
    }

    if (!activity) {
      setSaving(false);
      setError('That activity no longer exists.');
      return;
    }

    const activityResult = updateActivity(activity.id, {
      name,
      emoji,
      color,
      kind,
      unit: kind === 'count' ? unit : null,
      quickAdds: kind === 'count' ? (quickAdds && quickAdds.length ? quickAdds : activity.quickAdds) : undefined,
      supportsSets: kind === 'count' ? supportsSets : activity.supportsSets,
      heatmapMode: kind === 'count' ? heatmapMode : activity.heatmapMode,
    });
    if (!activityResult.ok) {
      setSaving(false);
      setError(activityResult.error);
      return;
    }

    if (targetChanged || effectiveDateChanged) {
      const targetResult = setActivityTarget(
        activity.id,
        hasTarget ? targetMinutes : null,
        effectiveFrom,
      );
      if (!targetResult.ok) {
        setSaving(false);
        setError(targetResult.error);
        return;
      }
    }

    setSaving(false);
    onSaved(`Saved ${name.trim()}.`);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'create' ? 'Add activity' : 'Edit activity'}
      subtitle={
        mode === 'create'
          ? 'Track something you want to keep showing up for.'
          : 'Changes to the target apply from the date you choose.'
      }
      titleId="activity-form-title"
    >
      <form onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label className="field-label" htmlFor="activity-name">Name</label>
          <input
            id="activity-name"
            className="text-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Coding"
            maxLength={60}
            autoComplete="off"
            data-autofocus
          />
        </div>

        <div className="field">
          <span className="field-label" id="emoji-label">Emoji</span>
          <div className="emoji-row">
            <button type="button" className="emoji-preview button" onClick={() => setPickerOpen(true)} aria-label="Choose emoji">
              {emoji}
            </button>
            <input
              className="text-input"
              value={emoji}
              onChange={(event) => setEmoji(event.target.value.slice(0, 8))}
              aria-labelledby="emoji-label"
              placeholder="Or paste an emoji"
              maxLength={8}
            />
            <button type="button" className="button small" onClick={() => setPickerOpen(true)}>Browse</button>
          </div>
        </div>

        <div className="field">
          <span className="field-label" id="kind-label">Activity type</span>
          <div className="segmented" role="group" aria-labelledby="kind-label">
            <button type="button" className={kind === 'time' ? 'selected' : ''} aria-pressed={kind === 'time'} onClick={() => setKind('time')}>
              Time
            </button>
            <button type="button" className={kind === 'count' ? 'selected' : ''} aria-pressed={kind === 'count'} onClick={() => setKind('count')}>
              Count
            </button>
          </div>
        </div>

        {kind === 'count' ? (
          <>
            <div className="field">
              <label className="field-label" htmlFor="unit">Unit</label>
              <input id="unit" className="text-input" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="reps" maxLength={20} />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="quickadds">Quick-add buttons (comma separated)</label>
              <input id="quickadds" className="text-input" value={quickAddsText} onChange={(e) => setQuickAddsText(e.target.value)} placeholder="5, 10, 20" />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="supportsSets">Supports sets</label>
              <button type="button" className={supportsSets ? 'selected' : ''} onClick={() => setSupportsSets(!supportsSets)} aria-pressed={supportsSets}>
                Yes
              </button>
              <button type="button" className={!supportsSets ? 'selected' : ''} onClick={() => setSupportsSets(!supportsSets)} aria-pressed={!supportsSets}>
                No
              </button>
            </div>
          </>
        ) : null}

        {kind === 'count' ? (
          <div className="field">
            <span className="field-label" id="heatmap-mode-label">Heatmap intensity mode</span>
            <div className="segmented" role="group" aria-labelledby="heatmap-mode-label">
              <button type="button" className={heatmapMode === 'target' ? 'selected' : ''} aria-pressed={heatmapMode === 'target'} onClick={() => setHeatmapMode('target')}>Target %</button>
              <button type="button" className={heatmapMode === 'adaptive' ? 'selected' : ''} aria-pressed={heatmapMode === 'adaptive'} onClick={() => setHeatmapMode('adaptive')}>Adaptive</button>
              <button type="button" className={heatmapMode === 'activity' ? 'selected' : ''} aria-pressed={heatmapMode === 'activity'} onClick={() => setHeatmapMode('activity')}>Activity</button>
            </div>
            <p className="field-hint">
              Target %: Intensity based on % of daily goal.<br/>
              Adaptive: Intensity scales to your historical data.<br/>
              Activity: Any recorded day is marked active.
            </p>
          </div>
        ) : null}

        <div className="field">
          <span className="field-label" id="color-label">Color</span>
          <div className="color-row">
            {PALETTE.map((option) => (
              <button
                type="button"
                key={option}
                className={`color-swatch${option.toLowerCase() === color.toLowerCase() ? ' selected' : ''}`}
                style={{ backgroundColor: option }}
                onClick={() => setColor(option)}
                aria-label={`Use color ${option}`}
                aria-pressed={option.toLowerCase() === color.toLowerCase()}
              />
            ))}
            <input
              type="color"
              className="color-custom"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              aria-label="Custom color"
              title="Custom color"
            />
          </div>
        </div>

        <div className="field">
          <span className="field-label" id="target-mode-label">Daily target</span>
          <div className="segmented" role="group" aria-labelledby="target-mode-label">
            <button type="button" className={hasTarget ? 'selected' : ''} aria-pressed={hasTarget} onClick={() => setHasTarget(true)}>
              Set a target
            </button>
            <button type="button" className={!hasTarget ? 'selected' : ''} aria-pressed={!hasTarget} onClick={() => setHasTarget(false)}>
              Track without a target
            </button>
          </div>
          {hasTarget ? (
            <>
              <div style={{ marginTop: 8 }}>
                {kind === 'time' ? (
                  <DurationInput
                    idPrefix="target-duration"
                    hours={hours}
                    minutes={minutes}
                    onChange={(nextHours, nextMinutes) => {
                      setHours(nextHours);
                      setMinutes(nextMinutes);
                    }}
                  />
                ) : (
                  <input
                    type="number"
                    className="text-input"
                    value={targetValue}
                    min={1}
                    onChange={(e) => setTargetValue(Number(e.target.value))}
                    aria-label="Daily target amount"
                  />
                )}
              </div>
              <p className="field-hint">
                {kind === 'time'
                  ? 'Heatmap intensity is the share of this target you complete each day.'
                  : 'Optional daily goal for this count activity.'}
              </p>
            </>
          ) : (
            <p className="field-hint">Tracked without pressure.</p>
          )}
        </div>

        {mode === 'edit' ? (
          <div className="field">
            <label className="field-label" htmlFor="target-effective">Target effective from</label>
            <input
              id="target-effective"
              type="date"
              className="text-input"
              value={effectiveFrom}
              max={today}
              onChange={(event) => setEffectiveFrom(event.target.value)}
            />
          </div>
        ) : null}

        {error ? <p className="inline-form-error" role="alert">{error}</p> : null}

        <div className="form-actions">
          <button type="button" className="button" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="button primary" disabled={saving}>
            {mode === 'create' ? 'Add activity' : 'Save changes'}
          </button>
        </div>
      </form>

      {pickerOpen ? (
        <EmojiPicker value={emoji} onChange={setEmoji} onClose={() => setPickerOpen(false)} />
      ) : null}
    </Modal>
  );
}
