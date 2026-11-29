import { useState, type FormEvent } from 'react';
import { todayKey } from '../lib/date';
import { formatTargetMinutes } from '../lib/format';
import { targetForDate } from '../lib/heatmap';
import {
  addActivity,
  setActivityTarget,
  updateActivity,
  PALETTE,
} from '../store/store';
import type { Activity, ActivityTarget } from '../types';
import { DurationInput } from './DurationInput';
import { Modal } from './Modal';

const EMOJI_SUGGESTIONS = [
  '💻', '🎹', '🎸', '🎨', '🏃', '📚', '🧘', '✍️', '🗣️', '🇯🇵',
  '🏋️', '🚴', '🧠', '💼', '🌱', '🎧', '📷', '🧩', '🎯', '🪴',
  '🍳', '🧪', '📝', '🏊', '⚽', '🎬', '🛠️', '🌙',
];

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
  const [hasTarget, setHasTarget] = useState(currentTarget?.targetMinutes != null);
  const [hours, setHours] = useState(Math.floor((currentTarget?.targetMinutes ?? 60) / 60));
  const [minutes, setMinutes] = useState((currentTarget?.targetMinutes ?? 60) % 60);
  const [effectiveFrom, setEffectiveFrom] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const targetMinutes = hours * 60 + minutes;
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
    if (hasTarget && targetMinutes < 1) {
      setError('Set a daily target of at least 1 minute.');
      return;
    }
    if (hasTarget && targetMinutes > 1440) {
      setError('A daily target cannot exceed 24 hours.');
      return;
    }
    setSaving(true);

    if (mode === 'create') {
      const result = addActivity({
        name,
        emoji,
        color,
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

    const activityResult = updateActivity(activity.id, { name, emoji, color });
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
    onSaved(
      targetChanged && hasTarget
        ? `Saved ${name.trim()}. Target ${formatTargetMinutes(targetMinutes)} from ${effectiveFrom}.`
        : `Saved ${name.trim()}.`,
    );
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
          <label className="field-label" htmlFor="activity-name">
            Name
          </label>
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
            <span className="emoji-preview" aria-hidden="true">{emoji}</span>
            <input
              className="text-input"
              value={emoji}
              onChange={(event) => setEmoji(event.target.value.slice(0, 8))}
              aria-labelledby="emoji-label"
              placeholder="Or paste an emoji"
              maxLength={8}
            />
          </div>
          <div className="emoji-grid" role="group" aria-labelledby="emoji-label">
            {EMOJI_SUGGESTIONS.map((option) => (
              <button
                type="button"
                key={option}
                className={`emoji-option${option === emoji ? ' selected' : ''}`}
                onClick={() => setEmoji(option)}
                aria-label={`Use ${option}`}
                aria-pressed={option === emoji}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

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
            <button
              type="button"
              className={hasTarget ? 'selected' : ''}
              aria-pressed={hasTarget}
              onClick={() => setHasTarget(true)}
            >
              Set a target
            </button>
            <button
              type="button"
              className={!hasTarget ? 'selected' : ''}
              aria-pressed={!hasTarget}
              onClick={() => setHasTarget(false)}
            >
              Track without a target
            </button>
          </div>
          {hasTarget ? (
            <>
              <div style={{ marginTop: 8 }}>
                <DurationInput
                  idPrefix="target-duration"
                  hours={hours}
                  minutes={minutes}
                  onChange={(nextHours, nextMinutes) => {
                    setHours(nextHours);
                    setMinutes(nextMinutes);
                  }}
                />
              </div>
              <p className="field-hint">
                Heatmap intensity is the share of this target you complete each day — so 30m of
                Running against 30m looks as strong as 3h of Coding against 3h.
              </p>
            </>
          ) : (
            <p className="field-hint">Any logged time will show as a light active square.</p>
          )}
        </div>

        {mode === 'edit' ? (
          <div className="field">
            <label className="field-label" htmlFor="target-effective">
              Target effective from
            </label>
            <input
              id="target-effective"
              type="date"
              className="text-input"
              value={effectiveFrom}
              max={today}
              onChange={(event) => setEffectiveFrom(event.target.value)}
            />
            <p className="field-hint">
              Defaults to today. Earlier dates keep the target they had at the time; change this
              only if you intentionally want to correct the past.
            </p>
          </div>
        ) : null}

        {error ? (
          <p className="inline-form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="form-actions">
          <button type="button" className="button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            {mode === 'create' ? 'Add activity' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
