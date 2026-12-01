import { useStore } from '../store/store';
import { activeActivities } from '../store/store';
import { CountCard } from './CountCard';
import type { Activity } from '../types';

interface CountsPageProps {
  today: string;
  showToast: (message: string, error?: boolean) => void;
  onEdit: (activity: Activity) => void;
  onArchive: (activity: Activity) => void;
  onDelete: (activity: Activity) => void;
  onOpenHistory: (activity: Activity) => void;
  onAdd: () => void;
}

export function CountsPage({ today, showToast, onEdit, onArchive, onDelete, onOpenHistory, onAdd }: CountsPageProps) {
  const { data } = useStore();
  const activities = activeActivities(data).filter((a) => a.kind === 'count');

  if (activities.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-emoji" aria-hidden="true">🔢</div>
        <h2>No count activities yet</h2>
        <p>Add an activity like Push-ups, Squats, or Pages read to start tracking numbers.</p>
        <button type="button" className="button primary" onClick={onAdd}>
          Add a count activity
        </button>
      </div>
    );
  }

  return (
    <div className="activity-list">
      {activities.map((activity) => (
        <CountCard
          key={activity.id}
          activity={activity}
          today={today}
          onOpenHistory={onOpenHistory}
          onEdit={onEdit}
          onArchive={onArchive}
          onDelete={onDelete}
          showToast={showToast}
        />
      ))}
    </div>
  );
}
