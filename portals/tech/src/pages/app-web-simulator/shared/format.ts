/** Lengths and sizes as the simulator shows them. */

const pad = (value: number): string => String(value).padStart(2, '0');

/** 83_400 → 1:23; 3_723_000 → 1:02:03. */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const tail = `${pad(minutes)}:${pad(total % 60)}`;
  return hours > 0 ? `${hours}:${tail}` : tail.replace(/^0/, '');
}

/** 83_450 → 1:23.4, for a place on a timeline. */
export const preciseClock = (ms: number): string => `${clock(ms)}.${Math.floor((Math.max(0, ms) % 1000) / 100)}`;

const KB = 1024;
const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** 1_572_864 → 1.5 MB. */
export function fileSize(bytes: number): string {
  const power = bytes > 0 ? Math.min(UNITS.length - 1, Math.floor(Math.log(bytes) / Math.log(KB))) : 0;
  const value = bytes / KB ** power;
  return `${value >= 10 || power === 0 ? Math.round(value) : value.toFixed(1)} ${UNITS[power]}`;
}

export const pixels = (width: number, height: number): string => `${width} × ${height}`;
