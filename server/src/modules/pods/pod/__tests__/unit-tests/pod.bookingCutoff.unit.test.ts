/**
 * The booking-cutoff deadline is an instant: the same start written in IST or
 * in UTC gives the same deadline, and the P0 pod of 2026-12-15 (start
 * 16 Dec 14:00 IST, 4-hour cutoff) is due at 16 Dec 10:00 IST — not at
 * 15 Dec 14:00 IST, where the stale 24-hour copy put it.
 */
import { cutoffDeadline, undecidedCutoffFilter } from '../../pod.bookingCutoff';

const HOUR_MS = 3_600_000;
const AGREED = '2026-12-01T09:00:00.000Z';

describe('cutoffDeadline', () => {
  it('the incident pod: a 4-hour cutoff is 16 Dec 10:00 IST, and 15 Dec 14:04 IST is not past it', () => {
    const deadline = cutoffDeadline(new Date('2026-12-16T14:00:00+05:30'), new Date(AGREED), 4);
    expect(deadline?.toISOString()).toBe('2026-12-16T04:30:00.000Z');
    expect(deadline?.getTime()).toBeGreaterThan(new Date('2026-12-15T14:04:00+05:30').getTime());
  });

  it('IST and UTC spellings of one start give one deadline', () => {
    const ist = cutoffDeadline(new Date('2026-12-16T14:00:00+05:30'), AGREED, 4);
    const utc = cutoffDeadline(new Date('2026-12-16T08:30:00Z'), AGREED, 4);
    expect(ist).toEqual(utc);
  });

  it('a booking agreed after "hours before the start" gets the halfway point instead', () => {
    const start = new Date('2026-12-16T08:30:00Z');
    const agreed = new Date(start.getTime() - 2 * HOUR_MS);
    expect(cutoffDeadline(start, agreed, 4)).toEqual(new Date(start.getTime() - HOUR_MS));
  });

  it('no deadline without a valid agreed time', () => {
    const start = new Date('2026-12-16T08:30:00Z');
    expect(cutoffDeadline(start, null, 4)).toBeNull();
    expect(cutoffDeadline(start, 12, 4)).toBeNull();
    expect(cutoffDeadline(start, 'not a date', 4)).toBeNull();
  });
});

describe('undecidedCutoffFilter', () => {
  const now = new Date('2026-12-15T08:34:00Z');

  it('with hours, only pods starting within them are candidates', () => {
    expect(undecidedCutoffFilter(now, 4).pod_date_time).toEqual({ $gt: now, $lte: new Date(now.getTime() + 4 * HOUR_MS) });
  });

  it('without hours, every upcoming undecided agreement with a cutoff', () => {
    expect(undecidedCutoffFilter(now)).toEqual({
      deleted_at: null,
      completed_at: null,
      pod_date_time: { $gt: now },
      min_paid_guests: { $gt: 0 },
      'venue_agreement.outcome': null,
      'venue_agreement.booking_cutoff_at': { $ne: null },
    });
  });
});
