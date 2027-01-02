import { describe, expect, it } from 'vitest';
import { livePlace, liveRoleGroups, ROLE_META } from '../liveRoleGroups';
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

  it('has a glyph and a heading for every part', () => {
    expect(Object.values(ROLE_META).map((meta) => meta.labelKey)).toEqual([
      'mweb.liveRoles.hostLabel',
      'mweb.liveRoles.venueLabel',
      'mweb.liveRoles.clubAdminLabel',
      'mweb.liveRoles.ticketLabel',
    ]);
  });

  it('names the space and the venue, or whichever is known', () => {
    expect(livePlace(livePod())).toBe('Court 2 · Court House');
    expect(livePlace(livePod({ space_name: '' }))).toBe('Court House');
    expect(livePlace(livePod({ space_name: '', venue_name: '' }))).toBe('');
  });
});
