export function formatDuration(seconds: number): string {
  const safe = Math.max(0, seconds);
  if (safe > 0 && safe < 60) return '<1m';
  const totalMinutes = Math.round(safe / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

export function formatDurationLong(seconds: number): string {
  const totalMinutes = Math.round(Math.max(0, seconds) / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours} hr ${minutes} min`;
  if (hours > 0) return `${hours} hr`;
  return `${minutes} min`;
}

export function formatTargetMinutes(minutes: number | null): string {
  if (minutes == null) return 'No target';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours > 0 && rest > 0) return `${hours}h ${rest}m`;
  if (hours > 0) return `${hours}h`;
  return `${rest}m`;
}

export function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hours, minutes, secs].map((value) => String(value).padStart(2, '0')).join(':');
}

export function formatPercent(percent: number | null): string {
  if (percent == null || !Number.isFinite(percent)) return '—';
  return `${Math.round(percent)}%`;
}

export function secondsFromParts(hours: number, minutes: number): number {
  return Math.round(hours * 3600 + minutes * 60);
}

export function minutesFromParts(hours: number, minutes: number): number {
  return Math.round(hours * 60 + minutes);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural;
}
