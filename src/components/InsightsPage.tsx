import { useStore } from '../store/store';
import { activeActivities } from '../store/store';
import { activityYearSeconds, streakForActivity } from '../lib/stats';
import { countActivityYearTotal, countStreak } from '../lib/stats';
import { currentYear } from '../lib/date';

interface InsightsPageProps {
  today: string;
  tz: string;
}

export function InsightsPage({ today, tz }: InsightsPageProps) {
  const { data } = useStore();
  const year = currentYear(tz);
  const timeActivities = activeActivities(data).filter((a) => a.kind === 'time');
  const countActivities = activeActivities(data).filter((a) => a.kind === 'count');

  const weekStart = (() => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    return monday.toISOString().slice(0, 10);
  })();

  const totalTimeWeek = data.entries
    .filter((e) => e.localDate >= weekStart)
    .reduce((s, e) => s + e.durationSeconds, 0);
  const totalTimeMonth = data.entries
    .filter((e) => e.localDate.startsWith(`${year}-${String(new Date().getMonth() + 1).padStart(2, '0')}`))
    .reduce((s, e) => s + e.durationSeconds, 0);
  const totalTimeYear = data.entries.reduce((s, e) => s + e.durationSeconds, 0);

  const activeDays = new Set(data.entries.map((e) => e.localDate)).size;

  return (
    <div className="insights">
      <h2 className="section-title">Insights</h2>
      <div className="stats-grid">
        <div className="stat"><div className="stat-label">Time this week</div><div className="stat-value">{Math.round(totalTimeWeek / 60)}m</div></div>
        <div className="stat"><div className="stat-label">Time this month</div><div className="stat-value">{Math.round(totalTimeMonth / 60)}m</div></div>
        <div className="stat"><div className="stat-label">Time this year</div><div className="stat-value">{Math.round(totalTimeYear / 60)}m</div></div>
        <div className="stat"><div className="stat-label">Active days</div><div className="stat-value">{activeDays}</div></div>
      </div>

      <div className="section-label" style={{ marginTop: 16 }}>Time activities</div>
      <div className="insight-list">
        {timeActivities.map((a) => (
          <div key={a.id} className="insight-row">
            <span>{a.emoji} {a.name}</span>
            <span>{Math.round(activityYearSeconds(data.entries, a.id, year) / 60)}m · 🔥{streakForActivity(data.entries, data.targets, a.id, today)}</span>
          </div>
        ))}
        {timeActivities.length === 0 ? <p className="field-hint">No time activities yet.</p> : null}
      </div>

      <div className="section-label" style={{ marginTop: 16 }}>Count activities</div>
      <div className="insight-list">
        {countActivities.map((a) => (
          <div key={a.id} className="insight-row">
            <span>{a.emoji} {a.name}</span>
            <span>{countActivityYearTotal(data.countEntries, a.id, year)} {a.unit || 'reps'} · 🔥{countStreak(data.countEntries, data.targets, a.id, today)}</span>
          </div>
        ))}
        {countActivities.length === 0 ? <p className="field-hint">No count activities yet.</p> : null}
      </div>
    </div>
  );
}
