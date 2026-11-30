import { addDays, addHours, format, parseISO } from 'date-fns';
import type { CampaignPoint } from '../queries';

interface Step {
  key: string;
  next: (moment: Date, by: number) => Date;
}

/** Days and hours arrive as they read in the admin's zone, so they are stepped through as they read too. */
const HOURLY: Step = { key: "yyyy-MM-dd'T'HH:00", next: addHours };
const DAILY: Step = { key: 'yyyy-MM-dd', next: addDays };

/** More than a chart can show, and more than a campaign is followed for. */
const MAX_POINTS = 2_000;

/**
 * The points with every quiet hour or day between them put back, from one
 * before the first: a line drawn between two busy hours would say the hours
 * between were busy too.
 */
export function fillTimeline(points: readonly CampaignPoint[], unit: string): CampaignPoint[] {
  if (points.length === 0) return [];
  const { key, next } = unit === 'HOUR' ? HOURLY : DAILY;
  const known = new Map(points.map((point) => [point.at, point]));
  const [latest] = [...points].reverse();
  const last = parseISO(latest.at);
  const filled: CampaignPoint[] = [];
  let moment = next(parseISO(points[0].at), -1);
  while (moment <= last && filled.length < MAX_POINTS) {
    const at = format(moment, key);
    filled.push(known.get(at) ?? { at, opened: 0, clicked: 0, delivered: 0 });
    moment = next(moment, 1);
  }
  return filled;
}

interface Clock {
  formatDay: (day: string) => string;
  formatClock: (time: string) => string;
}

/** A point's place on the axis, in the admin's date and time formats. */
export function pointLabel({ formatDay, formatClock }: Clock, at: string): string {
  const [day, time] = at.split('T');
  return time ? `${formatDay(day)} ${formatClock(time)}` : formatDay(day);
}
