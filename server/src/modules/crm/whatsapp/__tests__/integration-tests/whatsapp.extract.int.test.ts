import { UserModel } from '@modules/access/user/user.model';
import { startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';
import { WaContactModel, WaExtractionJobModel, WaGroupModel, WaUserLeadModel } from '../../whatsapp.model';
import { WaGatewayLogModel, WaLeadMessageModel } from '../../whatsapp.model.ops';
import { displayNameOf, phoneOfJid, readGroups, resolveHiddenNumbers, syncGroupMembers } from '../../whatsapp.extract';
import { whatsappData } from '../../whatsapp.data';

/**
 * Extraction: one row per person that knows every group and community they are in, whether they are
 * a lead or a Duncit user already — and no lead made by it.
 */
let gw: FakeGateway;

const member = (id: string, extra: Record<string, unknown> = {}) => ({ id, isAdmin: false, isSuperAdmin: false, ...extra });
const runners = {
  id: 'g1@g.us',
  name: 'Runners | Gomti Nagar',
  linkedParentJID: 'c1@g.us',
  isAdmin: true,
  announce: true,
  description: 'Morning runs',
  createdAt: 1_760_000_000,
  participants: [member('919811112222@c.us', { isAdmin: true }), member('220000000000001@lid'), member('13122855528@c.us')],
};
const foodies = { id: 'g2@g.us', name: 'Foodies', participants: [member('919811112222@c.us')] };

beforeEach(async () => {
  gw = await startFakeGateway();
  gw.groups = [{ id: 'c1@g.us', name: 'Duncit Lucknow' }, runners, foodies];
  gw.contacts = [
    { id: '919811112222@c.us', name: 'Asha', pushName: 'asha r', isMyContact: true, isBlocked: false },
    { id: '13122855528@c.us', name: '+13122855528', number: '13122855528' },
    { id: '919844445555@c.us', verifiedName: 'Cafe Mocha', isBusiness: true },
  ];
});
afterEach(stopFakeGateway);

const contact = (jid: string) => WaContactModel.findOne({ contact_jid: jid }).lean();

describe('extraction', () => {
  it('links every contact to its groups and communities and keeps the facts WhatsApp shows', async () => {
    const counts = await whatsappData.sync();

    expect(counts).toMatchObject({ groups: 2, communities: 1, total: 4, valid: 3, hidden: 1, named: 2, members: 4, leads_created: 0 });
    expect(await contact('919811112222@c.us')).toMatchObject({
      phone: '919811112222',
      display_name: 'Asha',
      push_name: 'asha r',
      country: 'IN',
      is_my_contact: true,
      number_hidden: false,
      groups_count: 2,
      admin_of: 1,
      source_account: '918791234693',
      communities: [{ jid: 'c1@g.us', name: 'Duncit Lucknow' }],
    });
    expect((await contact('919811112222@c.us'))?.groups.map((g) => [g.name, g.community_name, g.is_admin])).toEqual([
      ['Runners | Gomti Nagar', 'Duncit Lucknow', true],
      ['Foodies', '', false],
    ]);
    expect(await contact('919844445555@c.us')).toMatchObject({ display_name: 'Cafe Mocha', is_business: true, groups_count: 0 });
  });

  it('keeps a member whose number WhatsApp hides, without inventing a phone, and drops a name that is only the number', async () => {
    await whatsappData.sync();

    expect(await contact('220000000000001@lid')).toMatchObject({ phone: '', number_hidden: true, country: '', groups_count: 1 });
    expect(await contact('13122855528@c.us')).toMatchObject({ phone: '13122855528', country: 'US', display_name: '', has_name: false });
  });

  it('saves the group settings and how many of its numbers are visible', async () => {
    await whatsappData.sync();

    expect(await WaGroupModel.findOne({ group_jid: 'g1@g.us' }).lean()).toMatchObject({
      community_name: 'Duncit Lucknow',
      members_count: 3,
      visible_members: 2,
      description: 'Morning runs',
      is_announce: true,
      is_admin: true,
      group_created_at: new Date(1_760_000_000_000),
    });
    expect((await whatsappData.listCommunities()).items[0]).toMatchObject({ name: 'Duncit Lucknow', groups_count: 1, members_count: 3 });
  });

  it('asks WhatsApp for the members of a group the page holds none for, and carries on when that fails', async () => {
    gw.groups = [{ id: 'g3@g.us', name: 'Readers', participants: [] }];
    gw.contacts = [];
    gw.groupDetail['g3@g.us'] = { participants: [member('919800000001@c.us')] };
    await whatsappData.sync();
    expect((await contact('919800000001@c.us'))?.groups[0]).toMatchObject({ jid: 'g3@g.us', name: 'Readers' });

    expect(gw.calls.filter((c) => c.path.endsWith('/groups/g3@g.us'))).toHaveLength(1);
  });

  it('marks who is already a lead and who already uses Duncit', async () => {
    await UserModel.collection.insertOne({
      profile: { first_name: 'Asha', last_name: 'R' },
      auth: { email: 'asha@example.com', phone: { number: '9811112222', extension: '+91' } },
      metadata: { deleted_at: null },
    } as never);
    await whatsappData.createLead({ phone: '13122855528' });

    const counts = await whatsappData.sync();

    expect(counts).toMatchObject({ already_leads: 1, duncit_users: 1 });
    expect(await contact('919811112222@c.us')).toMatchObject({ is_duncit_user: true, is_lead: false });
    expect(await contact('13122855528@c.us')).toMatchObject({ is_duncit_user: false, is_lead: true });
  });

  it('fills an older lead with the groups and name found, and never replaces a name a person gave', async () => {
    await whatsappData.createLead({ phone: '919811112222', name: 'Asha Rao (VIP)' });
    await whatsappData.createLead({ phone: '919844445555' });

    await whatsappData.sync();
    await whatsappData.sync();

    const asha = await WaUserLeadModel.findOne({ phone: '919811112222' }).lean();
    expect(asha).toMatchObject({ name: 'Asha Rao (VIP)', is_group_admin: true, country: 'IN' });
    expect(asha?.source_groups).toEqual([
      { jid: 'g1@g.us', name: 'Runners | Gomti Nagar', community_name: 'Duncit Lucknow' },
      { jid: 'g2@g.us', name: 'Foodies', community_name: '' },
    ]);
    expect(asha?.source_communities).toEqual([{ jid: 'c1@g.us', name: 'Duncit Lucknow' }]);
    expect(await WaUserLeadModel.findOne({ phone: '919844445555' }).lean()).toMatchObject({ name: 'Cafe Mocha', is_business: true });
    expect(await WaUserLeadModel.countDocuments()).toBe(2);
  });

  it('replaces a renamed group on the lead, and keeps a group the person has left', async () => {
    await whatsappData.createLead({ phone: '919811112222' });
    await whatsappData.sync();
    gw.groups = [{ id: 'c1@g.us', name: 'Duncit Awadh' }, { ...runners, name: 'Early Runners' }];

    await whatsappData.sync();

    const lead = await WaUserLeadModel.findOne({ phone: '919811112222' }).lean();
    expect(lead?.source_groups).toEqual([
      { jid: 'g2@g.us', name: 'Foodies', community_name: '' },
      { jid: 'g1@g.us', name: 'Early Runners', community_name: 'Duncit Awadh' },
    ]);
    expect(lead?.source_communities).toEqual([{ jid: 'c1@g.us', name: 'Duncit Awadh' }]);
  });

  it('reads recent group messages for names and what members wrote when asked to', async () => {
    gw.history['g1@g.us'] = [
      { id: 'm1', author: '13122855528@c.us', body: 'Who is up for 6 am?', type: 'text', timestamp: 1_790_000_100, isGroup: true, contact: { id: '13122855528@c.us', pushName: 'Ravi' } },
      { id: 'm2', author: '220000000000001@lid', body: 'Me', type: 'text', timestamp: 1_790_000_200, isGroup: true, contact: { pushName: 'Neha' } },
      { id: 'm3', fromMe: true, author: '918791234693@c.us', body: 'ours', type: 'text', timestamp: 1_790_000_300 },
    ];
    const job = await whatsappData.startExtraction({ readMessages: true });
    for (let i = 0; i < 100 && (await whatsappData.extractionStatus())?.status === 'RUNNING'; i += 1) await new Promise((r) => setTimeout(r, 30));

    expect(await WaExtractionJobModel.findById(job._id).lean()).toMatchObject({ status: 'DONE', read_messages: true, members: 4 });
    expect(await contact('13122855528@c.us')).toMatchObject({ push_name: 'Ravi', display_name: 'Ravi', messages_count: 1, last_message_text: 'Who is up for 6 am?' });
    // A hidden number still gets its name; its message has no number to be stored under.
    expect(await contact('220000000000001@lid')).toMatchObject({ display_name: 'Neha', has_name: true });
    expect(await WaLeadMessageModel.find().lean()).toEqual([expect.objectContaining({ phone: '13122855528', group_name: 'Runners | Gomti Nagar', direction: 'IN' })]);
  });

  it('records why a list could not be read and keeps the other one', async () => {
    const real = global.fetch;
    global.fetch = jest.fn(async (url: unknown, init?: RequestInit) =>
      String(url).includes('/groups?') ? new Response(JSON.stringify({ message: 'page died' }), { status: 503 }) : real(String(url), init)
    ) as typeof fetch;

    const counts = await whatsappData.sync();

    expect(counts).toMatchObject({ groups: 0, valid: 3 });
    expect(await WaGatewayLogModel.findOne({ source: 'extraction' }).lean()).toMatchObject({ code: 'GATEWAY_TIMEOUT', action: 'RECONNECT', level: 'WARNING' });
  });

  it('frees a job whose server died, so a new extraction can start', async () => {
    const dead = await WaExtractionJobModel.create({ connection_key: 'default', status: 'RUNNING' });
    await WaExtractionJobModel.collection.updateOne({ _id: dead._id }, { $set: { updated_at: new Date(Date.now() - 60 * 60 * 1000) } });

    const job = await whatsappData.startExtraction();

    expect(String(job._id)).not.toBe(String(dead._id));
    expect(await WaExtractionJobModel.findById(dead._id).lean()).toMatchObject({ status: 'FAILED' });
    for (let i = 0; i < 100 && (await whatsappData.extractionStatus())?.status === 'RUNNING'; i += 1) await new Promise((r) => setTimeout(r, 30));
  });
});

describe('one group', () => {
  it('adds the group to its members without dropping the groups a full run found', async () => {
    await whatsappData.sync();
    gw.groupDetail['g2@g.us'] = { participants: [member('919811112222@c.us', { isAdmin: true }), member('919877776666@c.us')] };

    expect(await syncGroupMembers('g2@g.us')).toHaveLength(2);

    expect(await contact('919811112222@c.us')).toMatchObject({ groups_count: 2, admin_of: 2 });
    expect(await contact('919877776666@c.us')).toMatchObject({ phone: '919877776666', groups_count: 1 });
    expect(await WaGroupModel.findOne({ group_jid: 'g2@g.us' }).lean()).toMatchObject({ members_count: 2, name: 'Foodies' });
  });
});

describe('hidden numbers', () => {
  it('shows the numbers the gateway can find and merges a person extracted under both ids', async () => {
    await whatsappData.sync();
    gw.phones['220000000000001@lid'] = '919844445555';

    expect(await resolveHiddenNumbers()).toBe(1);

    expect(await contact('220000000000001@lid')).toBeNull();
    expect(await contact('919844445555@c.us')).toMatchObject({ groups_count: 1 });
    expect((await contact('919844445555@c.us'))?.groups[0].jid).toBe('g1@g.us');
  });

  it('keeps a contact hidden when the gateway has no number for it', async () => {
    await whatsappData.sync();

    expect(await resolveHiddenNumbers()).toBe(0);
    expect(await contact('220000000000001@lid')).toMatchObject({ number_hidden: true });
  });
});

describe('readers', () => {
  it('reads a phone only from ids that hold one', () => {
    expect(phoneOfJid('919811112222@c.us')).toBe('919811112222');
    expect(phoneOfJid('220000000000001@lid')).toBe('');
    expect(phoneOfJid('1203@g.us')).toBe('');
    expect(phoneOfJid('12345@c.us')).toBe('');
  });

  it('prefers the saved name, then the verified one, then the person’s own', () => {
    const person = { name: '', verified_name: 'Cafe', push_name: 'me', short_name: 'm' };
    expect(displayNameOf({ ...person, name: 'Asha' })).toBe('Asha');
    expect(displayNameOf(person)).toBe('Cafe');
    expect(displayNameOf({ ...person, verified_name: '' })).toBe('me');
  });

  it('names a community after its parent group, or by its id when the parent is not listed', () => {
    const { groups, communities } = readGroups([{ id: 'g1@g.us', name: 'A', linkedParentJID: 'x@g.us' }, { name: 'no id' }]);
    expect(communities.get('x@g.us')).toBe('x@g.us');
    expect(groups).toHaveLength(1);
  });
});
