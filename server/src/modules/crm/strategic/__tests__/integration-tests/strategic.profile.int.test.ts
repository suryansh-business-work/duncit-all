jest.mock('@modules/platform/portalMode/portalMode.links', () => {
  const actual = jest.requireActual('@modules/platform/portalMode/portalMode.links');
  return { ...actual, consoleUrl: jest.fn(actual.consoleUrl) };
});

import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { LeadCandidateModel } from '@modules/crm/leadResearch/leadResearch.model';
import { consoleUrl } from '@modules/platform/portalMode/portalMode.links';
import { contactsOf, loadProfile, loadProfiles, type StrategicProfile } from '../../strategic.profile';
import { CITY, HOME_ADDRESS, entityDoc, newId, seedClub, seedHost, seedPod, seedUser, seedVenue } from '../fixtures.lower';

/** Everything known about one entity, read from each place it lives, and how to reach it. */

const seedCandidate = async (over: Record<string, unknown> = {}) =>
  String((await LeadCandidateModel.create({ lead_type: 'HOST_LEAD', origin: 'DISCOVERY', name: 'Clay Work', ...over }))._id);

const profile = (over: Partial<StrategicProfile> = {}): StrategicProfile => ({
  entity: entityDoc('HOST'),
  type: 'HOST',
  partner: null,
  history: null,
  lead: null,
  candidate: null,
  ...over,
});

describe('loadProfiles', () => {
  it('reads each entity from where it lives, in the order given', async () => {
    const { id, user_id } = await seedHost();
    const venue_id = await seedVenue();
    await seedPod({ pod_hosts_id: [user_id], venue_id });
    const lead_id = String((await VenueLeadModel.create({ venue_name: 'Barn Cafe', full_address: '12 Vibhuti Khand', city: CITY }))._id);
    const candidate_id = await seedCandidate();
    const entities = [
      entityDoc('VENUE', { lead_id }),
      entityDoc('HOST', { partner_id: id }),
      entityDoc('HOST', { candidate_id }),
      entityDoc('VENUE', { partner_id: venue_id }),
    ];
    const [lead, host, candidate, venue] = await loadProfiles(entities);

    expect([lead, host, candidate, venue].map((row) => row.entity)).toEqual(entities);
    expect(lead).toMatchObject({ type: 'VENUE', partner: null, history: null, candidate: null, lead: { venue_name: 'Barn Cafe' } });
    expect(host).toMatchObject({
      type: 'HOST',
      lead: null,
      partner: { id, name: 'Ravi Verma', address: '' },
      history: { completed: 1, avg_ticket_price: 500 },
    });
    expect(candidate).toMatchObject({ partner: null, lead: null, candidate: { name: 'Clay Work' } });
    expect(venue).toMatchObject({ partner: { id: venue_id }, history: { completed: 1 } });
  });

  it('a candidate already added to the CRM is read as its lead', async () => {
    const lead_id = String((await HostLeadModel.create({ host_name: 'Clay Work Studio' }))._id);
    const loaded = await loadProfile(entityDoc('HOST', { lead_id, candidate_id: await seedCandidate() }));
    expect(loaded.lead).toMatchObject({ host_name: 'Clay Work Studio' });
    expect(loaded.candidate).toBeNull();
  });

  it('records deleted since, and a partner with no completed pod, are simply absent', async () => {
    const gone = await loadProfile(entityDoc('HOST', { partner_id: newId(), lead_id: newId() }));
    expect(gone).toMatchObject({ partner: null, history: null, lead: null, candidate: null });
    const club = await loadProfile(entityDoc('COMMUNITY', { partner_id: await seedClub() }));
    expect(club).toMatchObject({ partner: { name: 'Lucknow Potters' }, history: null });
    expect(await loadProfile(entityDoc('HOST', { candidate_id: newId() }))).toMatchObject({ candidate: null });
    expect(await loadProfiles([])).toEqual([]);
  });
});

describe('contactsOf', () => {
  it('lists what the partner gave, its account, then the CRM, each number once and each with its source', async () => {
    const user_id = await seedUser({ auth: { email: 'asha@example.test' } });
    const { id } = await seedHost({ user_id });
    const lead = await HostLeadModel.create({
      host_name: 'Ravi',
      contacts: [
        { name: 'Ravi', role: 'Host', mobile_number: '+91 98111 00001', email: 'RAVI@example.test' },
        { name: 'Desk', role: 'Front desk', mobile_number: '9811100009', whatsapp_number: '9811100008' },
      ],
    });
    const entity = entityDoc('HOST', { partner_id: id, lead_id: String(lead._id) });
    const rows = await contactsOf(await loadProfile(entity));
    expect(rows.map((row) => [row.source, row.name, row.phone, row.email, row.whatsapp])).toEqual([
      ['PARTNER', 'Ravi Verma', '9811100001', 'ravi@example.test', ''],
      ['PARTNER', 'Asha Rao', '', 'asha@example.test', ''],
      ['CRM', 'Desk', '9811100009', '', '9811100008'],
    ]);
    expect(rows[0].source_url).toContain(`/hosts/${id}`);
    expect(rows[2].source_url).toContain(`/host-leads/${entity.lead_id}/view`);
    expect(JSON.stringify(rows)).not.toContain(HOME_ADDRESS);
  });

  it('a candidate answers with the numbers and addresses on its page, and the page itself', async () => {
    const candidate_id = await seedCandidate({
      phones: ['9811100001', '9811100002'],
      emails: ['hello@claywork.in'],
      sources: [{ kind: 'INSTAGRAM', url: 'https://www.instagram.com/claywork/' }],
    });
    const rows = await contactsOf(await loadProfile(entityDoc('HOST', { candidate_id })));
    expect(rows).toEqual([
      expect.objectContaining({
        phone: '9811100001',
        email: 'hello@claywork.in',
        source: 'RESEARCH',
        source_url: 'https://www.instagram.com/claywork/',
        whatsapp_verified: false,
      }),
      expect.objectContaining({ phone: '9811100002', email: '' }),
    ]);
    const unsourced = await loadProfile(entityDoc('HOST', { candidate_id: await seedCandidate({ emails: ['hi@claywork.in'] }) }));
    expect(await contactsOf(unsourced)).toEqual([expect.objectContaining({ phone: '', email: 'hi@claywork.in', source_url: '' })]);
  });

  it('leaves out rows with no way to reach anybody, and links nowhere when the console is not registered', async () => {
    (consoleUrl as jest.Mock).mockReturnValueOnce(null).mockReturnValueOnce(null);
    const { id } = await seedHost();
    const loaded = await loadProfile(entityDoc('HOST', { partner_id: id, lead_id: newId() }));
    const lead = { _id: 'l1', contacts: [{ name: 'No number' }, { mobile_number: '9811100007' }] };
    expect(await contactsOf({ ...loaded, lead })).toEqual([
      expect.objectContaining({ name: 'Ravi Verma', source: 'PARTNER', source_url: '' }),
      expect.objectContaining({ name: '', role: '', phone: '9811100007', source: 'CRM', source_url: '' }),
    ]);
    expect(await contactsOf(profile({ lead: { _id: 'l2' } }))).toEqual([]);
    expect(await contactsOf(profile())).toEqual([]);
  });
});
