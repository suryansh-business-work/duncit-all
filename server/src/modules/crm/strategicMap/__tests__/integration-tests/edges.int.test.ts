import { ANDHERI, buildIndexes, CITY, contact, entityOf, find, instagram, lead, leadEntity, names, north, outside, partnerHost, partnerVenue, place, post, profileOf, quietCity, viewer } from '../fixtures';
import { Types } from 'mongoose';
import * as XLSX from 'xlsx';
import { UserModel } from '@modules/access/user/user.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { community } from '@modules/crm/strategic/__tests__/fixtures.upper';
import { linkLead, mergeEntities, syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel, StrategicShortlistModel } from '@modules/crm/strategic/strategic.model';
import { strategicService } from '@modules/crm/strategic/strategic.service';
import { HostModel } from '@modules/venues/host/host.model';
import { placeAddress } from '../../strategicMap.geocode';
import { wholeRecord } from '../../strategicMap.identity';
import { StrategicGeocodeModel, StrategicMapModel, StrategicMapSettingsModel, StrategicMatchModel } from '../../strategicMap.model';
import { placePartners, placeVenueLeads } from '../../strategicMap.place';
import { strategicMapService as service } from '../../strategicMap.service';

/** Records with parts missing, moved, or belonging to somebody else. */

beforeAll(buildIndexes);
beforeEach(quietCity);
afterEach(() => jest.restoreAllMocks());

const anchorLead = async () => String((await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI)))._id);

describe('putting partners on the map', () => {
  it('takes the place of the CRM lead they came from before asking Google', async () => {
    const host = await partnerHost('Kabir Shah', { full_address: '14 Private Lane' });
    await syncPartners('HOST');
    await linkLead('HOST', host.id, await lead('HOST', 'Kabir', north(2)));
    await StrategicEntityModel.collection.updateOne({ partner_id: host.id }, { $unset: { geo: '', place: '' } });
    await expect(placePartners('HOST')).resolves.toBe(0);
    await expect(entityOf(host.id)).resolves.toMatchObject({ geo: { coordinates: [north(2).lng, north(2).lat] } });
    expect(outside.geocode).not.toHaveBeenCalled();
  });

  it('asks for a venue by its address and a club by its locality, and tries again in two days when nobody answers', async () => {
    const venue = await partnerVenue('Doolally Taproom', null);
    const club = await community('Andheri Runners');
    await syncPartners('VENUE');
    await syncPartners('COMMUNITY');
    await expect(placePartners('VENUE')).resolves.toBe(0);
    const now = new Date();
    outside.geocode.mockResolvedValue(place(ANDHERI, { city: 'Bengaluru' }));
    await expect(placePartners('VENUE', now)).resolves.toBe(0);
    const later = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    outside.geocode.mockResolvedValue(place(ANDHERI));
    await StrategicGeocodeModel.deleteMany({});
    await expect(placePartners('VENUE', later)).resolves.toBe(1);
    await expect(entityOf(venue)).resolves.toMatchObject({ place: { source: 'PARTNER_ADDRESS', precision: 'EXACT' } });
    outside.geocode.mockResolvedValue(place(north(1), { city: 'Bengaluru' }));
    await expect(placePartners('COMMUNITY', now)).resolves.toBe(1);
    await expect(entityOf(club)).resolves.toMatchObject({ place: { source: 'LOCALITY', precision: 'AREA', address: 'Indiranagar, Bengaluru' } });
    await expect(placePartners('COMMUNITY', now)).resolves.toBe(0);
  });

  it('asks nothing about a partner who wrote no address or is gone', async () => {
    await partnerHost('No Address');
    const gone = await partnerHost('Gone', { phone: '9811100078', email: 'gone@example.test', full_address: '1 Road' });
    const club = await community('Andheri Runners');
    await syncPartners('HOST');
    await syncPartners('COMMUNITY');
    await HostModel.collection.updateMany({ full_name: 'No Address' }, { $unset: { full_address: '' } });
    await HostModel.deleteOne({ _id: gone.id });
    await ClubModel.deleteOne({ _id: club });
    await StrategicEntityModel.create({ entity_type: 'VENUE', name: 'Left', partner_id: String(new Types.ObjectId()), onboarding_status: 'ONBOARDED' });
    for (const type of ['HOST', 'COMMUNITY', 'VENUE'] as const) await expect(placePartners(type)).resolves.toBe(0);
    expect(outside.geocode).not.toHaveBeenCalled();
  });

  it('learns a host’s city from Google, and writes a place nobody can name without words', async () => {
    const id = await anchorLead();
    const host = await partnerHost('Kabir Shah', { full_address: '14 Private Lane' });
    await syncPartners('HOST');
    await StrategicEntityModel.collection.updateOne({ partner_id: host.id }, { $set: { city: '', area: 'Andheri' } });
    outside.geocode.mockResolvedValue(place(north(1), { city: '', district: '' }));
    await find(id);
    await expect(StrategicMatchModel.findOne({ name: 'Kabir Shah' }).lean()).resolves.toMatchObject({ address: 'Andheri' });
  });

  it('marks a venue lead Google knows only by its locality as approximate, in the list and in its file', async () => {
    const id = await anchorLead();
    await lead('VENUE', 'Hidden Yard', north(20), { precision: 'CITY', full_address: '7 Yari Road' });
    outside.geocode.mockResolvedValue(place(north(1), { precision: 'AREA' }));
    await find(id);
    await expect(StrategicMatchModel.findOne({ name: 'Hidden Yard' }).lean()).resolves.toMatchObject({ precision: 'AREA', approximate: true });
    const { base64 } = await service.export(viewer(), id, 'XLSX', null);
    const [row] = XLSX.utils.sheet_to_json<Record<string, unknown>>(XLSX.read(base64, { type: 'base64' }).Sheets.Nearby);
    expect(row['Distance is approximate']).toBe('Yes');
  });

  it('looks for no venue lead without a city to look in', async () => {
    await lead('VENUE', 'Hidden Yard', north(20), { precision: 'CITY' });
    await expect(placeVenueLeads(' ')).resolves.toBe(0);
    expect(outside.geocode).not.toHaveBeenCalled();
  });
});

describe('two records that turn out to be one', () => {
  it('keep the survivor’s own nearby list, drop the other one’s, and are listed once by everybody else', async () => {
    const keep = await leadEntity('HOST', await lead('HOST', 'Drishti', ANDHERI));
    const drop = await leadEntity('HOST', await lead('HOST', 'Drishti A', north(1)));
    const venue = String((await leadEntity('VENUE', await lead('VENUE', 'Doolally Taproom', north(2))))._id);
    const [keepId, dropId] = [String(keep._id), String(drop._id)];
    for (const anchor of [keepId, dropId, venue]) await find(anchor);
    await expect(names(venue)).resolves.toEqual(expect.arrayContaining(['Drishti', 'Drishti A']));
    await mergeEntities(keep, drop);
    await expect(StrategicMapModel.find({}).distinct('anchor_id')).resolves.toEqual([keepId, venue].sort());
    await expect(StrategicMatchModel.countDocuments({ anchor_id: dropId })).resolves.toBe(0);
    await expect(StrategicMatchModel.find({ anchor_id: keepId }).distinct('target_id')).resolves.toEqual([venue]);
    await expect(StrategicMatchModel.find({ anchor_id: venue }).distinct('target_id')).resolves.toEqual([keepId]);
    await expect(StrategicMatchModel.countDocuments({ anchor_id: venue })).resolves.toBe(1);
  });
});

describe('a creator or a seller', () => {
  it('is on the nearby map, but is no record of the research module', async () => {
    const creator = await leadEntity('CREATOR', await lead('CREATOR', 'Andheri Eats', ANDHERI));
    await expect(strategicService.entity(viewer(), String(creator._id))).rejects.toThrow('Strategic record');
  });
});

describe('an address', () => {
  it('that says nothing is never sent to Google', async () => {
    await expect(placeAddress('  ', CITY)).resolves.toBeNull();
    await expect(placeAddress('...', '')).resolves.toBeNull();
    expect(outside.geocode).not.toHaveBeenCalled();
  });
});

describe('a record whose place is not complete', () => {
  it('is left out of a list when nothing says how exact its point is', async () => {
    const id = await anchorLead();
    const host = await partnerHost('Kabir Shah');
    await syncPartners('HOST');
    const { lat, lng } = north(1);
    await StrategicEntityModel.collection.updateOne({ partner_id: host.id }, { $set: { geo: { type: 'Point', coordinates: [lng, lat] } }, $unset: { place: '' } });
    await find(id);
    await expect(names(id)).resolves.toEqual([]);
    await expect(service.score(viewer(), id, String((await entityOf(host.id))._id))).rejects.toThrow('Location verification required');
  });
});

describe('who a lead and a partner belong to', () => {
  const entity = async (partnerId: string) => wholeRecord(await entityOf(partnerId));

  it('is told by the phone of the partner’s own account too', async () => {
    const host = await partnerHost('Drishti Agarwal', { phone: '9811100001' });
    await UserModel.create({ _id: new Types.ObjectId(host.user_id), auth: { email: 'drishti@example.test', phone: { number: '9811100555', extension: '+91' } }, profile: { first_name: 'Drishti', last_name: 'A' } });
    await syncPartners('HOST');
    const leadId = await lead('HOST', 'Drishti', null, contact('9811100555'));
    expect((await entity(host.id)).lead_id).toBe(leadId);
  });

  it('is not guessed when the lead is already somebody else’s, and holds when it is theirs', async () => {
    const host = await partnerHost('Drishti Agarwal');
    await syncPartners('HOST');
    const leadId = await lead('HOST', 'Drishti', null, contact('9811100001'));
    const owned = (partner_id: string) => HostLeadModel.updateOne({ _id: leadId }, { $set: { onboarded_partner: { partner_id } } }, { strict: false });
    await owned(String(new Types.ObjectId()));
    expect((await entity(host.id)).lead_id ?? null).toBeNull();
    await owned(host.id);
    expect((await entity(host.id)).lead_id).toBe(leadId);
  });

  it('stays as it is for a record that is neither a lead nor a partner, and for a lead with no phone or email', async () => {
    const doc = (await StrategicEntityModel.create({ entity_type: 'HOST', name: 'Found Online', candidate_id: String(new Types.ObjectId()) })).toObject() as never;
    await expect(wholeRecord(doc)).resolves.toBe(doc);
    const bare = await leadEntity('HOST', await lead('HOST', 'No Contact', null));
    await expect(wholeRecord(bare)).resolves.toBe(bare);
  });
});

describe('addresses with parts missing', () => {
  it('are offered for what they do say', async () => {
    const noArea = await lead('VENUE', 'Old Mill', north(1), { area: '', full_address: '4 Link Road' });
    await VenueLeadModel.collection.updateOne({ _id: new Types.ObjectId(noArea) }, { $set: { city: '' } });
    const one = String((await leadEntity('VENUE', noArea))._id);
    await expect(service.centres(viewer(), one, false)).resolves.toMatchObject({ options: [{ key: 'crm-pin', address: '4 Link Road', city: '' }, { key: 'crm-address' }] });
    await expect(service.resolveCentre(viewer(), one, 'crm-pin')).resolves.toMatchObject({ centre: { city: '', ...north(1) } });

    const byArea = String((await leadEntity('HOST', await lead('HOST', 'Meera', north(2), { precision: 'AREA' })))._id);
    const { options } = await service.centres(viewer(), byArea, false);
    expect(options).toMatchObject([{ key: 'crm-area', precision: 'AREA' }]);

    const club = await community('Nowhere Club', { locality: '' });
    await syncPartners('COMMUNITY');
    await expect(service.centres(viewer(), String((await entityOf(club))._id), false)).resolves.toMatchObject({ options: [] });
  });

  it('keep posts without a date last', async () => {
    const id = String((await leadEntity('HOST', await lead('HOST', 'Drishti', null, { area: '', instagram_link: 'https://www.instagram.com/drishti.makes/' })))._id);
    instagram.mockResolvedValue(profileOf({ media: [post('📍 Hall One, Juhu', { timestamp: null }), post('📍 Hall Two, Juhu', { timestamp: null }), post('📍 Hall Three, Juhu')] }));
    const { options } = await service.centres(viewer(), id, false);
    expect(options.map((option) => option.address)).toEqual(['Hall Three, Juhu', 'Hall One, Juhu', 'Hall Two, Juhu']);
  });
});

it('reads rows stored without a name of who made them', async () => {
  const id = await anchorLead();
  const record = String((await leadEntity('VENUE', await lead('VENUE', 'Brew Yard', north(1))))._id);
  await service.saveShortlist(viewer(), { name: 'First', anchor_id: id, record_ids: [record] });
  await StrategicShortlistModel.collection.updateMany({}, { $unset: { created_by: '' } });
  await expect(service.shortlists(viewer(), id)).resolves.toMatchObject([{ created_by: '' }]);
  await service.settings();
  await StrategicMapSettingsModel.collection.updateMany({}, { $unset: { updated_by: '' } });
  await expect(service.settings()).resolves.toMatchObject({ updated_by: '' });
});
