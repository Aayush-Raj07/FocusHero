import { useRef, useState, type CSSProperties } from 'react';
import { addDays, formatLongDate } from '../lib/date';
import { formatDuration, formatPercent, formatTargetMinutes } from '../lib/format';
import type { HeatmapCell, YearGrid } from '../lib/heatmap';
import type { HeatmapLevel } from '../types';

const LEVEL_ALPHA: Record<HeatmapLevel, number> = {
  0: 0,
  1: 0.22,
  2: 0.46,
  3: 0.74,
  4: 1,
};

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '');
  const value = Number.parseInt(cleaned, 16);
  if (!Number.isFinite(value) || cleaned.length !== 6) return [98, 169, 232];
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function levelColor(accent: string, level: HeatmapLevel): string {
  if (level === 0) return '#414249';
  const [r, g, b] = hexToRgb(accent);
  return `rgba(${r}, ${g}, ${b}, ${LEVEL_ALPHA[level]})`;
}

function accessibleLabel(cell: HeatmapCell, activityName: string): string {
  const date = formatLongDate(cell.dateKey);
  if (cell.isFuture) return `${date}. Future date, no time logged.`;
  const duration = formatDuration(cell.seconds);
  if (cell.targetMinutes == null) {
    return `${date}. ${duration} logged for ${activityName}. No daily target. Intensity level ${cell.level} of 4.`;
  }
  const percent =
    cell.percent == null ? '' : `, ${Math.round(cell.percent)} percent of the ${formatTargetMinutes(cell.targetMinutes)} target`;
  return `${date}. ${duration} logged for ${activityName}${percent}. Intensity level ${cell.level} of 4.`;
}

interface TooltipState {
  cell: HeatmapCell;
  left: number;
  top: number;
  below: boolean;
}

interface HeatmapProps {
  grid: YearGrid;
  accent: string;
  activityName: string;
  onSelectDate: (dateKey: string) => void;
  /** Optional formatter for the cell value. Defaults to formatDuration. */
  formatValue?: (value: number) => string;
}

function cellTooltip(cell: HeatmapCell): string | null {
  if (cell.isFuture) return 'Future date — not logged yet.';
  if (cell.targetMinutes == null) {
    return cell.seconds > 0
      ? 'No daily target · Level 1 for any logged time'
      : 'No daily target · nothing logged';
  }
  return `Target ${formatTargetMinutes(cell.targetMinutes)} · Level ${cell.level} of 4`;
}

export function Heatmap({ grid, accent, activityName, onSelectDate, formatValue }: HeatmapProps) {
  const fmt = formatValue ?? formatDuration;
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const showTooltip = (cell: HeatmapCell, element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    const below = rect.top < 120;
    setTooltip({
      cell,
      left: Math.min(Math.max(rect.left + rect.width / 2, 130), window.innerWidth - 130),
      top: below ? rect.bottom + 7 : rect.top - 7,
      below,
    });
  };

  const moveFocus = (dateKey: string, delta: number) => {
    const target = addDays(dateKey, delta);
    const element = gridRef.current?.querySelector<HTMLElement>(`[data-date="${target}"]`);
    if (element) {
      element.focus();
    }
  };

  return (
    <div className="heatmap-scroll">
      <div
        className="heatmap"
        style={{ '--weeks': grid.weekCount } as CSSProperties}
        role="group"
        aria-label={`${grid.year} heatmap for ${activityName}`}
      >
        <div className="heatmap-months" aria-hidden="true">
          {grid.monthLabels.map((month) => (
            <span
              className="heatmap-month"
              key={`${month.week}-${month.label}`}
              style={{ gridColumn: month.week + 1 }}
            >
              {month.label}
            </span>
          ))}
        </div>
        <div className="heatmap-day-labels" aria-hidden="true">
          {['Mon', '', 'Wed', '', 'Fri', '', ''].map((label, index) => (
            <div className="heatmap-day-label" key={index}>
              {label}
            </div>
          ))}
        </div>
        <div className="heatmap-grid" ref={gridRef}>
          {grid.weeks.map((week, weekIndex) =>
            week.map((cell, dayIndex) => {
              if (!cell) {
                return (
                  <div
                    className="heat-cell blank"
                    key={`blank-${weekIndex}-${dayIndex}`}
                    aria-hidden="true"
                  />
                );
              }
              return (
                <button
                  type="button"
                  key={cell.dateKey}
                  className={`heat-cell${cell.isToday ? ' today' : ''}`}
                  style={{ backgroundColor: levelColor(accent, cell.level) }}
                  data-date={cell.dateKey}
                  aria-label={accessibleLabel(cell, activityName)}
                  onMouseEnter={(event) => showTooltip(cell, event.currentTarget)}
                  onMouseLeave={() => setTooltip(null)}
                  onFocus={(event) => showTooltip(cell, event.currentTarget)}
                  onBlur={() => setTooltip(null)}
                  onClick={() => onSelectDate(cell.dateKey)}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowLeft') {
                      event.preventDefault();
                      moveFocus(cell.dateKey, -7);
                    } else if (event.key === 'ArrowRight') {
                      event.preventDefault();
                      moveFocus(cell.dateKey, 7);
                    } else if (event.key === 'ArrowUp') {
                      event.preventDefault();
                      if (dayIndex > 0) moveFocus(cell.dateKey, -1);
                    } else if (event.key === 'ArrowDown') {
                      event.preventDefault();
                      if (dayIndex < 6) moveFocus(cell.dateKey, 1);
                    }
                  }}
                />
              );
            }),
          )}
        </div>
      </div>
      {tooltip ? (
        <div
          className="heat-tooltip"
          role="tooltip"
          style={{
            left: tooltip.left,
            top: tooltip.top,
            transform: tooltip.below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
          }}
        >
          <strong>{formatLongDate(tooltip.cell.dateKey)}</strong>
          <span>{tooltip.cell.isFuture ? 'Not logged yet' : fmt(tooltip.cell.seconds)}</span>
          {!tooltip.cell.isFuture && tooltip.cell.targetMinutes != null ? (
            <>
              {' · '}
              <span className="tt-muted">{formatTargetMinutes(tooltip.cell.targetMinutes)} target</span>
              {' · '}
              <span className="tt-accent">
                {formatPercent(tooltip.cell.percent)}
                {tooltip.cell.percent != null && tooltip.cell.percent > 100 ? ' (level 4)' : ''}
              </span>
            </>
          ) : null}
          <div className="tt-muted" style={{ marginTop: 1 }}>
            {cellTooltip(tooltip.cell)}
          </div>
          <div className="tt-muted">Level {tooltip.cell.level} of 4</div>
        </div>
      ) : null}
    </div>
  );
}
