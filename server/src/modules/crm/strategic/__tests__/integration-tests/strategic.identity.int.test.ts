import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import type { LeadCandidateDoc } from '@modules/crm/leadResearch/leadResearch.model';
import { CommunityLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { entityForLead, syncPartnerRows, type Located } from '../../strategic.entities';
import { identify, joinLeadsToPartners, knownPartners } from '../../strategic.identity';
import { StrategicEntityModel } from '../../strategic.model';
import { CITY, entityDoc, geoOf, kmNorth, newId, placeOf, seedClub, seedHost, seedUser, seedVenue } from '../fixtures.lower';

/** Deciding whether something research found is somebody Duncit already knows. */

const at = (km: number): Located => ({ point: kmNorth(km), place: placeOf() });
const candidate = (over: Record<string, unknown> = {}) =>
  ({
    _id: newId(),
    lead_type: 'VENUE_LEAD',
    name: 'Clay Barn',
    city: CITY,
    area: '',
    category: 'Studio',
    phones: [],
    emails: [],
    duplicates: [],
    crm_lead_id: null,
    ...over,
  }) as unknown as LeadCandidateDoc;
const shares = (lead_id: string, match: string, entity_type = 'VENUE_LEAD', lead_name = 'Barn Cafe') => ({ entity_type, lead_id, lead_name, match });
const venueLead = async (over: Record<string, unknown> = {}) =>
  String(
    (
      await VenueLeadModel.create({
        venue_name: 'Barn Cafe',
        city: CITY,
        full_address: '12 Vibhuti Khand',
        geo: geoOf(kmNorth(0)),
        geo_precision: 'PIN',
        ...over,
      })
    )._id
  );

describe('knownPartners', () => {
  it('reads the numbers and addresses each partner answers on, kind by kind', async () => {
    const admin = await seedUser({
      auth: { email: 'Admin@Example.test', phone: { extension: '+91', number: '9822200002' } },
      communication: { whatsapp: { extension: '+91', number: '9822200003' } },
    });
    const [host] = await syncPartnerRows('HOST', [(await seedHost()).id]);
    const [club] = await syncPartnerRows('COMMUNITY', [await seedClub({ admin_user_ids: [admin] })]);
    const known = await knownPartners([host, entityDoc('HOST'), club, entityDoc('VENUE', { partner_id: newId() })]);
    expect(known.map((row) => [row.entity.name, [...row.keys].sort()])).toEqual([
      ['Ravi Verma', ['email:ravi@example.test', 'phone:9811100001']],
      ['Lucknow Potters', ['email:admin@example.test', 'phone:9822200002', 'phone:9822200003']],
      ['Clay Barn', []],
    ]);
  });
});

describe('joinLeadsToPartners', () => {
  const hostLead = async (mobile_number: string) =>
    entityForLead('HOST', String((await HostLeadModel.create({ host_name: 'Ravi V', contacts: [{ name: 'Ravi', mobile_number }] }))._id));

  it('a lead that is an onboarded partner joins that partner, so nobody is listed twice', async () => {
    const [partner] = await syncPartnerRows('HOST', [(await seedHost()).id]);
    const [same, other] = [await hostLead('+91 98111 00001'), await hostLead('9800000000')];
    const [joined, apart] = await joinLeadsToPartners([same, other], await knownPartners([partner]));
    expect(joined).toMatchObject({ partner_id: partner.partner_id, lead_id: same.lead_id, name: 'Ravi Verma' });
    expect(String(joined._id)).toBe(String(partner._id));
    expect(apart).toBe(other);
    expect(await StrategicEntityModel.findById(same._id)).toBeNull();
  });

  it('a partner already worked as one lead does not take a second, and a joined one is left as it is', async () => {
    const [partner] = await syncPartnerRows('HOST', [(await seedHost()).id]);
    const [first, second] = [await hostLead('9811100001'), await hostLead('9811100001')];
    const [linked] = await joinLeadsToPartners([first], await knownPartners([partner]));
    const [again, apart] = await joinLeadsToPartners([linked, second], await knownPartners([linked]));
    expect(again).toBe(linked);
    expect(apart).toBe(second);
  });
});

describe('identify', () => {
  it('somebody new becomes an entity of their own, where they were found', async () => {
    const { entity, kind } = await identify('VENUE', candidate(), at(1), []);
    expect(kind).toBe('CANDIDATE');
    expect(entity).toMatchObject({ entity_type: 'VENUE', identity_pending: false, identity_note: '', geo: geoOf(kmNorth(1)) });
  });

  it('an onboarded partner seen again stays one entity', async () => {
    const [partner] = await syncPartnerRows('VENUE', [await seedVenue({ owner_phone: '9811100005' })]);
    const seen = await identify('VENUE', candidate({ phones: ['9811100005'] }), at(5), await knownPartners([partner]));
    expect(seen.kind).toBe('PARTNER');
    expect(String(seen.entity._id)).toBe(String(partner._id));
    expect(await StrategicEntityModel.countDocuments({})).toBe(1);
  });

  it('a candidate added to the CRM before is read as its lead', async () => {
    const lead_id = await venueLead();
    expect(await identify('VENUE', candidate({ crm_lead_id: lead_id }), null, [])).toMatchObject({ kind: 'LEAD', entity: { lead_id, name: 'Barn Cafe' } });
  });

  it('a shared phone or email is the same business, wherever it was seen', async () => {
    const lead_id = await venueLead();
    for (const match of ['PHONE 9876543210', 'EMAIL hello@barn.in']) {
      expect(await identify('VENUE', candidate({ duplicates: [shares(lead_id, match)] }), at(9), [])).toMatchObject({ kind: 'LEAD', entity: { lead_id } });
    }
  });

  it('two branches sharing a website or Instagram at different places are not merged, and wait for a person', async () => {
    const lead_id = await venueLead();
    for (const match of ['WEBSITE barn.in', 'INSTAGRAM @barn']) {
      const { entity, kind } = await identify('VENUE', candidate({ duplicates: [shares(lead_id, match)] }), at(4), []);
      expect(kind).toBe('BRANCH');
      expect(entity).toMatchObject({ lead_id: null, identity_pending: true, identity_note: `Shares ${match} with Barn Cafe.`, geo: geoOf(kmNorth(4)) });
    }
    expect(await StrategicEntityModel.countDocuments({})).toBe(3);
  });

  it('a shared website at the same spot, or with no place to compare, is the same business', async () => {
    const duplicates = [shares(await venueLead(), 'WEBSITE barn.in')];
    expect((await identify('VENUE', candidate({ duplicates }), at(0.1), [])).kind).toBe('LEAD');
    expect((await identify('VENUE', candidate({ duplicates }), null, [])).kind).toBe('LEAD');
  });

  it('a contact match wins over a website match, and its own kind over another', async () => {
    const [web, phone] = [await venueLead(), await venueLead({ venue_name: 'Phone Cafe' })];
    const community = String((await CommunityLeadModel.create({ community_name: 'Barn Club' }))._id);
    const strong = [shares(web, 'WEBSITE barn.in'), shares(phone, 'WEBSITE barn.in'), shares(phone, 'PHONE 9876543210'), shares(phone, 'WEBSITE barn.in')];
    expect((await identify('VENUE', candidate({ duplicates: strong }), null, [])).entity.lead_id).toBe(phone);
    const kinds = [shares(community, 'PHONE 9876543210', 'COMMUNITY_LEAD'), shares(phone, 'PHONE 9876543210')];
    expect((await identify('VENUE', candidate({ duplicates: kinds }), null, [])).entity.lead_id).toBe(phone);
    expect((await identify('VENUE', candidate({ duplicates: kinds.slice(0, 1) }), null, [])).entity).toMatchObject({
      entity_type: 'COMMUNITY',
      lead_id: community,
    });
  });

  it('matching a seller, who has no kind here, is left for a person', async () => {
    const seller = [shares(newId(), 'PHONE 9876543210', 'ECOMM_LEAD', '')];
    expect(await identify('VENUE', candidate({ duplicates: seller }), null, [])).toMatchObject({
      kind: 'BRANCH',
      entity: { identity_pending: true, identity_note: 'Shares PHONE 9876543210 with another CRM lead.' },
    });
  });

  it('a lead deleted since does not stop the research: the candidate waits for a person', async () => {
    const gone = [shares(newId(), 'PHONE 9876543210', 'VENUE_LEAD', 'Old Cafe')];
    expect(await identify('VENUE', candidate({ duplicates: gone }), null, [])).toMatchObject({
      kind: 'BRANCH',
      entity: { identity_note: 'Shares PHONE 9876543210 with Old Cafe.' },
    });
    expect(await identify('VENUE', candidate({ crm_lead_id: newId() }), null, [])).toMatchObject({
      kind: 'BRANCH',
      entity: { identity_pending: true, identity_note: 'It was added to the CRM before and that lead is no longer there.' },
    });
  });

  it('a database that does not answer is not taken for a deleted lead', async () => {
    const broken = { lean: () => Promise.reject(new Error('connection lost')) };
    const spy = jest.spyOn(VenueLeadModel, 'findById').mockReturnValueOnce(broken as never);
    await expect(identify('VENUE', candidate({ crm_lead_id: newId() }), null, [])).rejects.toThrow('connection lost');
    spy.mockRestore();
  });

  it('something queued earlier as another kind stays that kind; a seller waits for a person', async () => {
    expect((await identify('VENUE', candidate({ lead_type: 'COMMUNITY_LEAD' }), null, [])).entity).toMatchObject({
      entity_type: 'COMMUNITY',
      identity_pending: false,
    });
    expect(await identify('VENUE', candidate({ lead_type: 'ECOMM_LEAD', crm_lead_id: newId() }), null, [])).toMatchObject({
      kind: 'BRANCH',
      entity: { entity_type: 'VENUE', identity_pending: true },
    });
  });

  it('a second address of a brand already found is marked for a person to confirm', async () => {
    expect(await identify('VENUE', candidate(), at(4), [], true)).toMatchObject({
      kind: 'BRANCH',
      entity: { identity_pending: true, identity_note: 'Shares its website or Instagram with another record at a different address.' },
    });
  });
});
