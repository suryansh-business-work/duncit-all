import { describe, expect, it } from 'vitest';
import { MWEB_FALLBACK_FLAT } from '../../../i18n/fallback';
import { liveCardText } from '../liveCardText';
import type { LivePod, LiveRole } from '../liveRoleGroups';
import { livePod } from './fixtures';

const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  Object.entries(options?.vars ?? {}).reduce(
    (text, [name, value]) => text.replace(`{${name}}`, String(value)),
    MWEB_FALLBACK_FLAT[key] ?? key
  );

const NOW = new Date('2026-08-30T10:00:00.000Z').getTime();
const read = (role: LiveRole, pods: LivePod[]) =>
  liveCardText({ role, pods }, { t, formatTime: () => '6:00 PM', now: NOW });

describe('liveCardText', () => {
  it('tells a guest how long until their pod starts', () => {
    const hours = read('ticket', [livePod({ starts_at: '2026-08-30T12:30:00.000Z' })]);
    expect(hours).toEqual({
      line: 'Starts in 2 h 30 min',
      title: 'Sunday Badminton',
      sub: '6:00 PM · Court 2 · Court House',
      action: null,
    });
    const minutes = read('ticket', [livePod({ starts_at: '2026-08-30T10:20:00.000Z' })]);
    expect(minutes.line).toBe('Starts in 20 min');
  });

  it('calls a guest’s started pod live, and counts several', () => {
    const started = livePod({ starts_at: '2026-08-30T09:00:00.000Z', space_name: '', venue_name: '' });
    expect(read('ticket', [started])).toMatchObject({ line: 'Live now', sub: '6:00 PM' });
    expect(read('ticket', [started, started])).toMatchObject({ title: '2 events', sub: '', action: null });
  });

  it('shows a host attendance for one pod and the crowd for several', () => {
    expect(read('host', [livePod()])).toMatchObject({ sub: 'Take attendance · 3 of 10 in', action: null });
    const many = read('host', [livePod(), livePod({ pod_id: 'pod-2' })]);
    expect(many).toMatchObject({ title: '2 events running', sub: 'Court House · 20 guests', action: null });
  });

  it('names the space to a venue for one pod, the venue when there is no space', () => {
    expect(read('venue', [livePod()])).toMatchObject({
      line: 'Live at your venue',
      sub: 'Court 2 · 10 guests',
      action: 'Open',
    });
    expect(read('venue', [livePod({ space_name: null })]).sub).toBe('Court House · 10 guests');
  });

  it('says one guest in the singular, and skips a venue nobody named', () => {
    const alone = livePod({ venue_name: null, guest_count: 1 });
    expect(read('clubAdmin', [alone])).toMatchObject({ line: 'Live in your clubs', sub: '1 guest', action: 'View' });
  });

  it('counts the venues when a role’s pods are in several', () => {
    const pods = [livePod(), livePod({ pod_id: 'pod-2', venue_name: 'Hall' })];
    expect(read('clubAdmin', pods).sub).toBe('2 venues · 20 guests');
  });
});
