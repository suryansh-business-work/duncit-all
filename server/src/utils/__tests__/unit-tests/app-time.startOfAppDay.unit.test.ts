import { setAppTimeSettings, startOfAppDay } from '../../app-time';
import { startOfAppDay as outreachStartOfDay } from '@modules/crm/marketing/outreach/outreach.service';

/** Midnight today on the admin's clock — what "today" and a daily limit both start from. */

const at = (iso: string) => startOfAppDay(new Date(iso)).toISOString();

afterEach(() => setAppTimeSettings({ time_zone: null }));

describe('startOfAppDay', () => {
  it('is midnight in India by default, on either side of it', () => {
    expect(at('2026-11-30T18:29:59.999Z')).toBe('2026-11-29T18:30:00.000Z');
    expect(at('2026-11-30T18:30:00.000Z')).toBe('2026-11-30T18:30:00.000Z');
    expect(at('2026-11-30T23:59:00.000Z')).toBe('2026-11-30T18:30:00.000Z');
  });

  it('follows the zone the admin picked', () => {
    setAppTimeSettings({ time_zone: 'America/New_York' });
    expect(at('2026-11-30T04:59:00.000Z')).toBe('2026-11-29T05:00:00.000Z');
    expect(at('2026-11-30T05:00:00.000Z')).toBe('2026-11-30T05:00:00.000Z');
  });

  it('is still the real midnight on the day the clocks change', () => {
    setAppTimeSettings({ time_zone: 'America/New_York' });
    // 1 Nov 2026: clocks go back at 2 am, so the day starts on summer time.
    expect(at('2026-11-01T20:00:00.000Z')).toBe('2026-11-01T04:00:00.000Z');
  });

  it('is the same one outreach has always counted its daily limit from', () => {
    expect(outreachStartOfDay).toBe(startOfAppDay);
  });
});
