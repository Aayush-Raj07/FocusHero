import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { formatDuration, formatTargetMinutes, formatTimer } from '../lib/format';
import { timerElapsedSeconds } from '../lib/timer';
import type { YearGrid } from '../lib/heatmap';
import type { Activity, TimerSession } from '../types';
import { Heatmap } from './Heatmap';
import { GripIcon, PauseIcon, PlayIcon, StopIcon } from './icons';

interface ActivityCardProps {
  activity: Activity;
  grid: YearGrid;
  streak: number;
  yearSeconds: number;
  todaySeconds: number;
  todayTargetMinutes: number | null;
  timer: TimerSession | null;
  now: number;
  onStart: (activityId: string) => void;
  onOpenToday: (activity: Activity) => void;
  onSelectDate: (activity: Activity, dateKey: string) => void;
  onEdit: (activity: Activity) => void;
  onArchive: (activity: Activity) => void;
  onDelete: (activity: Activity) => void;
  onMove: (activityId: string, direction: -1 | 1) => void;
  onPause: () => void;
  onResume: () => void;
  onStopTimer: () => void;
  onDiscardTimer: () => void;
  onReorder: (sourceId: string, targetId: string) => void;
}

export function ActivityCard({
  activity,
  grid,
  streak,
  yearSeconds,
  todaySeconds,
  todayTargetMinutes,
  timer,
  now,
  onStart,
  onOpenToday,
  onSelectDate,
  onEdit,
  onArchive,
  onDelete,
  onMove,
  onPause,
  onResume,
  onStopTimer,
  onDiscardTimer,
  onReorder,
}: ActivityCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const timerActive = timer !== null;
  const elapsed = timer ? timerElapsedSeconds(timer, now) : 0;
  const percent = todayTargetMinutes ? (todaySeconds / (todayTargetMinutes * 60)) * 100 : null;
  const complete = percent != null && percent >= 100;
  const todayStatus =
    percent == null ? '' : complete ? ' ✓' : ` · ${Math.round(percent)}%`;

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragOver(false);
    setDragging(false);
    const sourceId = event.dataTransfer.getData('text/focushero-activity');
    if (sourceId && sourceId !== activity.id) onReorder(sourceId, activity.id);
  };

  return (
    <article
      className={`activity-card${dragging ? ' dragging' : ''}${dragOver ? ' drag-over' : ''}`}
      style={{ '--accent': activity.color } as CSSProperties}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('text/focushero-activity')) {
          event.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragOver(false);
      }}
      onDrop={handleDrop}
    >
      <header className="card-header">
        <div className="card-ident">
          <button
            type="button"
            className="drag-handle"
            draggable
            aria-label={`Reorder ${activity.name}`}
            title="Drag to reorder"
            onDragStart={(event) => {
              event.dataTransfer.setData('text/focushero-activity', activity.id);
              event.dataTransfer.effectAllowed = 'move';
              setDragging(true);
            }}
            onDragEnd={() => {
              setDragging(false);
              setDragOver(false);
            }}
          >
            <GripIcon width={10} height={16} />
          </button>
          <span className="emoji-tile" aria-hidden="true">
            {activity.emoji}
          </span>
          <div className="card-title-wrap">
            <h2 className="card-title">{activity.name}</h2>
            <div className="card-meta">
              <span className="total">{grid.year} · {formatDuration(yearSeconds)}</span>
              <span className="dot" aria-hidden="true">·</span>
              <span className="today-progress">
                Today {formatDuration(todaySeconds)}
                {todayTargetMinutes != null ? (
                  <> / {formatTargetMinutes(todayTargetMinutes)}</>
                ) : null}
                {todayStatus ? <span className={complete ? 'met' : undefined}>{todayStatus}</span> : null}
              </span>
              <span className="dot" aria-hidden="true">·</span>
              <span
                className={`streak-inline${streak === 0 ? ' zero' : ''}`}
                title={`Current streak: ${streak} day${streak === 1 ? '' : 's'}`}
              >
                <span className="flame" aria-hidden="true">🔥</span>
                {streak}
                <span className="visually-hidden">{`${streak}-day streak`}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="card-actions">
          {!timerActive ? (
            <button type="button" className="start-button" onClick={() => onStart(activity.id)}>
              <PlayIcon width={8} height={9} />
              Start
            </button>
          ) : null}
          <button
            type="button"
            className="pill-button"
            onClick={() => onOpenToday(activity)}
            aria-label={`Log time for ${activity.name} today`}
          >
            <span className="today-dot" aria-hidden="true" />
            Today
          </button>
          <div className="menu-wrap" ref={menuRef}>
            <button
              type="button"
              ref={menuButtonRef}
              className="menu-trigger"
              aria-label={`Options for ${activity.name}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              •••
            </button>
            {menuOpen ? (
              <div className="menu" role="menu" aria-label={`Options for ${activity.name}`}>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit(activity);
                  }}
                >
                  Edit activity
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onMove(activity.id, -1);
                  }}
                >
                  Move up
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onMove(activity.id, 1);
                  }}
                >
                  Move down
                </button>
                <div className="menu-sep" role="separator" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onArchive(activity);
                  }}
                >
                  Archive
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="danger"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(activity);
                  }}
                >
                  Delete…
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {timerActive && timer ? (
        <div className={`timer-strip${timer.status === 'paused' ? ' paused' : ''}`}>
          <div className="timer-left">
            <span className="live-dot" aria-hidden="true" />
            <span className="timer-clock" aria-live="off">{formatTimer(elapsed)}</span>
            <span className="timer-state">{timer.status === 'paused' ? 'Paused' : 'Tracking'}</span>
          </div>
          <div className="timer-buttons">
            {timer.status === 'running' ? (
              <button type="button" className="button small soft" onClick={onPause}>
                <PauseIcon width={9} height={9} />
                Pause
              </button>
            ) : (
              <button type="button" className="button small soft" onClick={onResume}>
                <PlayIcon width={8} height={9} />
                Resume
              </button>
            )}
            <button type="button" className="button small primary" onClick={onStopTimer}>
              <StopIcon width={9} height={9} />
              Stop &amp; Save
            </button>
            <button type="button" className="icon-button" onClick={onDiscardTimer} aria-label="Discard timer" title="Discard timer">
              ×
            </button>
          </div>
        </div>
      ) : null}

      <Heatmap
        grid={grid}
        accent={activity.color}
        activityName={activity.name}
        onSelectDate={(dateKey) => onSelectDate(activity, dateKey)}
      />
    </article>
  );
}

