import { toCommunity, toContact, toGroup, toUserLead } from '../../whatsapp.map';

/** Rows as the API gives them: whole ones unchanged, and rows an older release stored with every field filled in. */
describe('communities and groups', () => {
  it('gives every fact of a whole row', () => {
    expect(toCommunity({ _id: 'x' as never, community_jid: 'c1', name: 'Lucknow', groups_count: 2, members_count: 40, accounts: [{ phone: '918791234693' }] as never })).toEqual({
      id: 'x',
      community_jid: 'c1',
      name: 'Lucknow',
      groups_count: 2,
      members_count: 40,
      accounts: ['918791234693'],
    });
    const group = toGroup({
      _id: 'y' as never,
      group_jid: 'g1',
      name: 'Runners',
      community_jid: 'c1',
      community_name: 'Lucknow',
      members_count: 9,
      visible_members: 7,
      description: 'Morning runs',
      is_announce: true,
      is_admin: true,
      synced_at: new Date('2026-11-30T00:00:00Z'),
      ai_city: 'Lucknow',
      ai_area: 'Gomti Nagar',
      ai_topic: 'Running',
      ai_tags: ['fitness'],
      ai_user_type: 'Athlete',
    });
    expect(group).toMatchObject({
      name: 'Runners',
      community_jid: 'c1',
      community_name: 'Lucknow',
      members_count: 9,
      visible_members: 7,
      description: 'Morning runs',
      is_announce: true,
      synced_at: '2026-11-30T00:00:00.000Z',
      ai_city: 'Lucknow',
      ai_area: 'Gomti Nagar',
      ai_topic: 'Running',
      ai_tags: ['fitness'],
      ai_user_type: 'Athlete',
    });
  });

  it('fills in a row stored before its fields existed', () => {
    expect(toCommunity({ _id: 'x' as never, community_jid: 'c1' })).toMatchObject({ name: '', groups_count: 0, members_count: 0 });
    expect(toGroup({ _id: 'y' as never, group_jid: 'g1' })).toEqual({
      id: 'y',
      group_jid: 'g1',
      name: '',
      community_jid: null,
      community_name: null,
      members_count: 0,
      visible_members: 0,
      description: null,
      is_announce: false,
      is_admin: false,
      accounts: [],
      group_created_at: null,
      synced_at: null,
      ai_city: null,
      ai_area: null,
      ai_topic: null,
      ai_tags: [],
      ai_user_type: null,
    });
  });
});

describe('people', () => {
  it('shows the best name a contact has, or none', () => {
    const name = (row: Record<string, unknown>) => toContact({ _id: 'x' as never, contact_jid: 'j', ...row }).display_name;
    expect(name({ display_name: 'Asha', name: 'A', push_name: 'a' })).toBe('Asha');
    expect(name({ name: 'A', push_name: 'a' })).toBe('A');
    expect(name({ push_name: 'a' })).toBe('a');
    expect(name({})).toBe('');
    expect(toContact({ _id: 'x' as never, contact_jid: 'j' }).push_name).toBe('');
  });

  it('keeps a source that lost its id or name, so the list never breaks', () => {
    const lead = toUserLead({ _id: 'x' as never, phone: '1', source_communities: [{ jid: null, name: null }] as never, source_groups: [{}] as never });
    expect(lead.source_communities).toEqual([{ jid: '', name: '' }]);
    expect(lead.source_groups).toEqual([{ jid: '', name: '', community_name: null }]);
  });
});
