import { createTranslator } from '@duncit/i18n';

import { liveCardText } from '@/components/live-roles/liveCardText';
import { NATIVE_FALLBACK_FLAT } from '@/i18n/fallback';
import { untilStart, type LivePod, type LiveRole } from '@/utils/live-roles';

const NOW = Date.parse('2027-01-02T12:00:00.000Z');

const pod = (over: Partial<LivePod> = {}): LivePod => ({
  pod_id: 'a',
  title: 'Clay',
  venue_name: 'Kala Studio',
  space_name: 'Studio A',
  starts_at: '2027-01-02T12:00:00.000Z',
  guest_count: 14,
  attended_count: 11,
  ...over,
});

const { t } = createTranslator({ locale: 'en', isRtl: false, fallback: NATIVE_FALLBACK_FLAT });
const text = (role: LiveRole, pods: LivePod[]) =>
  liveCardText({ role, pods }, { t, formatTime: () => '4:40 PM', now: NOW });

describe('liveCardText', () => {
  it('asks the host to take attendance, with the QR mark as the way in', () => {
    expect(text('host', [pod()])).toEqual({
      line: "You're hosting",
      title: 'Clay',
      sub: 'Take attendance · 11 of 14 in',
      action: null,
    });
  });

  it('counts the events once a role has more than one', () => {
    expect(text('host', [pod(), pod({ guest_count: 22 })])).toMatchObject({
      title: '2 events running',
      sub: 'Kala Studio · 36 guests',
    });
    expect(text('clubAdmin', [pod(), pod({ venue_name: 'Brew Yard' })])).toMatchObject({
      line: 'Live in your clubs',
      sub: '2 venues · 28 guests',
      action: 'View',
    });
  });

  it('tells a venue the space for one pod, and the venue without one', () => {
    expect(text('venue', [pod()])).toMatchObject({ sub: 'Studio A · 14 guests', action: 'Open' });
    expect(text('venue', [pod({ space_name: null, guest_count: 1 })]).sub).toBe(
      'Kala Studio · 1 guest',
    );
    expect(text('clubAdmin', [pod({ venue_name: null })]).sub).toBe('14 guests');
  });

  it('counts a guest down to the start, then says it is live', () => {
    const at = (starts_at: string) => text('ticket', [pod({ starts_at })]);
    expect(at('2027-01-02T15:50:00.000Z')).toEqual({
      line: 'Starts in 3 h 50 min',
      title: 'Clay',
      sub: '4:40 PM · Studio A · Kala Studio',
      action: null,
    });
    expect(at('2027-01-02T12:20:00.000Z').line).toBe('Starts in 20 min');
    expect(at('2027-01-02T11:00:00.000Z').line).toBe('Live now');
  });

  it('counts two tickets instead of naming one', () => {
    expect(text('ticket', [pod(), pod()])).toMatchObject({ title: '2 events', sub: '' });
  });

  it('reads no wait from a time it cannot parse', () => {
    expect(untilStart('not a time', NOW)).toBeNull();
  });
});
