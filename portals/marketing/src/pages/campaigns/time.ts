import { isValid, parseISO } from 'date-fns';
import type { DateInput } from '@duncit/app-settings';

/** A formatter reading in the admin's zone: `useDateFormat({ timeZoneAware: true })`. */
interface ZonedFormat {
  formatPattern: (input: DateInput, pattern: string) => string;
}

/** To the millisecond: a moment read and written back must be the same moment. */
const WALL = "yyyy-MM-dd'T'HH:mm:ss.SSS";

/** What the admin's clock reads at a moment, as the local date a picker shows. This device's clock, where the admin's zone is none it knows. */
export function wallClock(format: ZonedFormat, moment: Date): Date {
  const wall = parseISO(format.formatPattern(moment, WALL));
  return isValid(wall) ? wall : moment;
}

/** The moment at which the admin's clock reads what this local date reads. */
export function momentAt(format: ZonedFormat, wall: Date): Date {
  // Twice: the first answer can fall on the other side of a change of clocks.
  const closer = (guess: Date) => new Date(guess.getTime() + wall.getTime() - wallClock(format, guess).getTime());
  return closer(closer(wall));
}

/** Whole days in the admin's zone, as the two moments between which they lie. */
export const dayWindow = (format: ZonedFormat, { from, to }: Readonly<{ from: string; to: string }>): { from: string; to: string } => ({
  from: momentAt(format, parseISO(`${from}T00:00:00.000`)).toISOString(),
  to: momentAt(format, parseISO(`${to}T23:59:59.999`)).toISOString(),
});
