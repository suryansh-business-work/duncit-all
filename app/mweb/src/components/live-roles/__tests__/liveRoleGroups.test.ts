import { light } from '@duncit/auth-tokens';
import { describe, expect, it } from 'vitest';
import { buildTheme } from '../../../theme';
import { livePlace, liveRoleGroups, ROLE_META, untilStart, venueNames } from '../liveRoleGroups';
import { livePod, NO_ROLES } from './fixtures';

describe('liveRoleGroups', () => {
  it('has no cards before anything is read, or when nothing is live', () => {
    expect(liveRoleGroups(undefined)).toEqual([]);
    expect(liveRoleGroups(null)).toEqual([]);
    expect(liveRoleGroups(NO_ROLES)).toEqual([]);
  });

  it('lists the jobs first and the member’s own ticket last', () => {
    const pod = livePod();
    const groups = liveRoleGroups({ attending: [pod], club_admin: [pod], venue: [pod], hosting: [pod] });
    expect(groups.map((group) => group.role)).toEqual(['host', 'venue', 'clubAdmin', 'ticket']);
  });

  it('leaves out a part with nothing live', () => {
    const groups = liveRoleGroups({ ...NO_ROLES, venue: [livePod()] });
    expect(groups).toEqual([{ role: 'venue', pods: [livePod()] }]);
  });

  it('has a heading for every part', () => {
    expect(Object.values(ROLE_META).map((meta) => meta.labelKey)).toEqual([
      'mweb.liveRoles.hostingNow',
      'mweb.liveRoles.venueLabel',
      'mweb.liveRoles.clubsLive',
      'mweb.liveRoles.ticketLabel',
    ]);
  });

  it('names the space and the venue, or whichever is known', () => {
    expect(livePlace(livePod())).toBe('Court 2 · Court House');
    expect(livePlace(livePod({ space_name: '' }))).toBe('Court House');
    expect(livePlace(livePod({ space_name: '', venue_name: '' }))).toBe('');
  });

  it('measures the wait until a pod starts, and none once it has', () => {
    const now = new Date('2026-08-30T10:00:00.000Z').getTime();
    expect(untilStart('2026-08-30T11:05:00.000Z', now)).toEqual({ hours: 1, minutes: 5 });
    expect(untilStart('2026-08-30T10:00:00.000Z', now)).toBeNull();
    expect(untilStart('not a date', now)).toBeNull();
  });

  it('names each venue once, and none that is unnamed', () => {
    const pods = [livePod(), livePod(), livePod({ venue_name: 'Hall' }), livePod({ venue_name: null })];
    expect(venueNames(pods)).toEqual(['Court House', 'Hall']);
  });
});

describe('the soft fill the live cards use', () => {
  it('is published by the theme from the mode’s tokens', () => {
    const styles = buildTheme('light').components?.MuiCssBaseline?.styleOverrides as {
      body: Record<string, string>;
    };
    expect(styles.body['--duncit-soft']).toBe(light.soft);
  });
});
