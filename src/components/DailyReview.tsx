import { useState } from 'react';
import { activeTimer, activeActivities, addManualTime, finishReview, useStore } from '../store/store';
import { formatDuration, formatPercent, formatTargetMinutes } from '../lib/format';
import { completionPercent, targetForDate } from '../lib/heatmap';
import { entrySecondsForDate } from '../lib/stats';
import { formatLongDate, formatTimeOfDay } from '../lib/date';
import { Modal } from './Modal';
import { DurationInput } from './DurationInput';
import { cancelTodaysNativeReminder } from '../lib/notifications';

interface DailyReviewProps {
  dateKey: string;
  timezone: string;
  onClose: () => void;
  onChanged: (message: string) => void;
  onSnooze: () => void;
}

export function DailyReview({ dateKey, timezone, onClose, onChanged, onSnooze }: DailyReviewProps) {
  const { data } = useStore();
  const activities = activeActivities(data);
  const running = activeTimer(data);
  const reviewed = data.reviews.find((review) => review.localDate === dateKey) ?? null;
  const [customFor, setCustomFor] = useState<string | null>(null);
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const quickAdd = (activityId: string, seconds: number) => {
    const result = addManualTime(activityId, dateKey, seconds);
    if (!result.ok) {
      setErrors((previous) => ({ ...previous, [activityId]: result.error }));
      return;
    }
    setErrors((previous) => ({ ...previous, [activityId]: '' }));
    onChanged(`Added ${formatDuration(seconds)}.`);
  };

  const addCustom = (activityId: string) => {
    const seconds = hours * 3600 + minutes * 60;
    if (seconds < 60) {
      setErrors((previous) => ({ ...previous, [activityId]: 'Enter at least one minute.' }));
      return;
    }
    const result = addManualTime(activityId, dateKey, seconds);
    if (!result.ok) {
      setErrors((previous) => ({ ...previous, [activityId]: result.error }));
      return;
    }
    setErrors((previous) => ({ ...previous, [activityId]: '' }));
    setCustomFor(null);
    setHours(0);
    setMinutes(0);
    onChanged(`Added ${formatDuration(seconds)}.`);
  };

  const handleFinish = () => {
    const result = finishReview(dateKey);
    if (!result.ok) {
      onChanged(result.error);
      return;
    }
    void cancelTodaysNativeReminder(dateKey);
    onChanged('Today’s review is finished.');
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title="Daily review"
      subtitle={`${formatLongDate(dateKey)} · add anything the timer missed`}
      titleId="daily-review-title"
    >
      <p className="review-intro">
        A quick pass over every active activity. Nothing is marked complete here — finishing the
        review only confirms you looked at the day.
      </p>

      {activities.length === 0 ? (
        <div className="empty-entries">Add an activity first, then come back to review your day.</div>
      ) : (
        <div className="review-list">
          {activities.map((activity) => {
            const total = entrySecondsForDate(data.entries, activity.id, dateKey);
            const target = targetForDate(data.targets, activity.id, dateKey)?.targetMinutes ?? null;
            const percent = completionPercent(total, target);
            const timerHere = running?.activityId === activity.id;
            return (
              <div className="review-row" key={activity.id}>
                <div className="review-head">
                  <div className="review-ident">
                    <span className="emoji" aria-hidden="true">{activity.emoji}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="review-name">{activity.name}</div>
                      <div className="review-meta">
                        {formatDuration(total)}
                        {target != null ? ` / ${formatTargetMinutes(target)}` : ''}
                        {target != null ? ` · ${formatPercent(percent)}` : ''}
                        {timerHere ? ' · timer running' : ''}
                      </div>
                    </div>
                  </div>
                  <div className="review-quick">
                    <button type="button" className="quick-chip" onClick={() => quickAdd(activity.id, 15 * 60)}>
                      +15m
                    </button>
                    <button type="button" className="quick-chip" onClick={() => quickAdd(activity.id, 30 * 60)}>
                      +30m
                    </button>
                    <button type="button" className="quick-chip" onClick={() => quickAdd(activity.id, 60 * 60)}>
                      +1h
                    </button>
                    <button
                      type="button"
                      className="quick-chip"
                      onClick={() => {
                        setCustomFor(customFor === activity.id ? null : activity.id);
                        setHours(0);
                        setMinutes(0);
                      }}
                      aria-expanded={customFor === activity.id}
                    >
                      Custom…
                    </button>
                  </div>
                </div>
                {customFor === activity.id ? (
                  <div className="review-custom">
                    <div className="review-custom-form">
                      <DurationInput
                        idPrefix={`review-${activity.id}`}
                        hours={hours}
                        minutes={minutes}
                        onChange={(nextHours, nextMinutes) => {
                          setHours(nextHours);
                          setMinutes(nextMinutes);
                        }}
                      />
                      <button type="button" className="button small primary" onClick={() => addCustom(activity.id)}>
                        Add
                      </button>
                      <button type="button" className="button small" onClick={() => setCustomFor(null)}>
                        Cancel
                      </button>
                    </div>
                    {errors[activity.id] ? (
                      <p className="inline-form-error" role="alert">{errors[activity.id]}</p>
                    ) : null}
                  </div>
                ) : errors[activity.id] ? (
                  <div className="review-custom">
                    <p className="inline-form-error" role="alert">{errors[activity.id]}</p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {reviewed ? (
        <div className="review-reviewed">
          <span aria-hidden="true">✓</span>
          Review finished at {formatTimeOfDay(reviewed.reviewedAt, timezone)}. You can still add
          time and finish again.
        </div>
      ) : null}

      <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
        <button type="button" className="text-button" onClick={onSnooze}>
          Remind me later
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="button" onClick={onClose}>
            Close
          </button>
          <button type="button" className="button primary" onClick={handleFinish}>
            {reviewed ? 'Finish review again' : 'Finish today’s review'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
