import { describe, expect, it } from 'vitest';
import {
  livePlace,
  liveCardText,
  ROLE_META,
  untilStart,
  venueNames,
  type LiveRole,
  type LiveRolePod,
} from '../src/live-role-cards';

const pod = (over: Partial<LiveRolePod> = {}): LiveRolePod => ({
  pod_id: 'pod-1',
  title: 'Sunday Badminton',
  venue_name: 'Court House',
  space_name: 'Court 2',
  starts_at: '2026-08-30T12:30:00.000Z',
  guest_count: 10,
  attended_count: 3,
  ...over,
});

/** The key and its numbers, so a test reads which sentence was chosen. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  [key.replace('mweb.liveRoles.', ''), ...Object.values(options?.vars ?? {})].join(' ');

const NOW = new Date('2026-08-30T10:00:00.000Z').getTime();
const read = (role: LiveRole, pods: LiveRolePod[]) =>
  liveCardText({ role, pods }, { t, formatTime: () => '6:00 PM', now: NOW });

describe('liveCardText', () => {
  it('tells a guest how long until their pod starts, in hours then minutes', () => {
    expect(read('ticket', [pod()])).toEqual({
      line: 'startsInHours 2 30',
      title: 'Sunday Badminton',
      sub: '6:00 PM · Court 2 · Court House',
      action: null,
    });
    expect(read('ticket', [pod({ starts_at: '2026-08-30T10:20:00.000Z' })]).line).toBe('startsInMinutes 20');
  });

  it("calls a guest's started pod live, and counts several", () => {
    const started = pod({ starts_at: '2026-08-30T09:00:00.000Z', space_name: '', venue_name: '' });
    expect(read('ticket', [started])).toMatchObject({ line: 'barLabel', sub: '6:00 PM' });
    expect(read('ticket', [started, started])).toMatchObject({ title: 'eventCount 2', sub: '' });
  });

  it('shows a host attendance for one pod and the crowd for several', () => {
    expect(read('host', [pod()])).toMatchObject({ sub: 'attendanceLine 3 10', action: null });
    expect(read('host', [pod(), pod({ pod_id: 'pod-2' })])).toMatchObject({
      title: 'eventsRunning 2',
      sub: 'Court House · guestTotal 20',
      action: null,
    });
  });

  it('names the space to a venue for one pod, and the venue when there is no space', () => {
    expect(read('venue', [pod()])).toMatchObject({
      line: 'venueLabel',
      sub: 'Court 2 · guestTotal 10',
      action: 'open',
    });
    expect(read('venue', [pod({ space_name: null })]).sub).toBe('Court House · guestTotal 10');
  });

  it('says one guest in the singular, and skips a venue nobody named', () => {
    expect(read('clubAdmin', [pod({ venue_name: null, guest_count: 1 })])).toMatchObject({
      line: 'clubsLive',
      sub: 'guestOne',
      action: 'view',
    });
  });

  it("counts the venues when a role's pods are in several", () => {
    const pods = [pod(), pod({ pod_id: 'pod-2', venue_name: 'Hall' })];
    expect(read('clubAdmin', pods).sub).toBe('venueCount 2 · guestTotal 20');
  });
});

describe('live role helpers', () => {
  it('joins the space and the venue, leaving out what is missing', () => {
    expect(livePlace(pod())).toBe('Court 2 · Court House');
    expect(livePlace(pod({ space_name: null }))).toBe('Court House');
  });

  it('has no countdown once a pod has started or when its time cannot be read', () => {
    expect(untilStart('2026-08-30T10:00:00.000Z', NOW)).toBeNull();
    expect(untilStart('not a date', NOW)).toBeNull();
    expect(untilStart('2026-08-30T11:05:00.000Z', NOW)).toEqual({ hours: 1, minutes: 5 });
  });

  it('names each venue once and heads every role', () => {
    expect(venueNames([pod(), pod(), pod({ venue_name: '' })])).toEqual(['Court House']);
    expect(Object.values(ROLE_META).map((role) => role.labelKey)).toHaveLength(4);
  });
});
