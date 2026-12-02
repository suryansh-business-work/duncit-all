/** Whole minutes as "2d 3h", "2h 30m", "45m" — zero parts dropped, "0m" for none. */
function minutesText(minutes: number): string {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (mins || parts.length === 0) parts.push(`${mins}m`);
  return parts.join(' ');
}

/**
 * Human duration between two dates — "2d 3h", "2h 30m", "45m". Null when either
 * side is missing or invalid, or the end isn't after the start. The one rule the
 * create-pod slot steps on mWeb and native both show under the time pickers.
 */
export function formatDurationBetween(start: Date | null, end: Date | null): string | null {
  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const minutes = Math.round((end.getTime() - start.getTime()) / 60000);
  if (minutes <= 0) return null;
  return minutesText(minutes);
}

/**
 * A length of time given in milliseconds — "1h 25m", "12m", "40s" — the way
 * time spent in the app reads on the admin and analytics consoles. Under a
 * minute it is whole seconds; from a minute up it rounds to whole minutes.
 * Zero, a negative or a non-finite value reads "0m".
 */
export function formatElapsedMs(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '0m';
  if (ms < 59_500) return `${Math.max(1, Math.round(ms / 1000))}s`;
  return minutesText(Math.round(ms / 60_000));
}
