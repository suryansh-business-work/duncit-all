/**
 * Shared by the nearby mapping suites: a piece of Mumbai with a host, venues,
 * leads and their places, and every outside service mocked.
 *
 * Import it before anything else in a suite, so the mocks are in place first.
 */
import { outside, person, quietWorld, strategicOn, USER_ID, viewer } from '@modules/crm/strategic/__tests__/fixtures.upper';

jest.mock('@modules/crm/marketing/socialIntel/socialIntel.service', () => ({ lookupProfile: jest.fn() }));

import { Types } from 'mongoose';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { EcommLeadModel, HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { lookupProfile } from '@modules/crm/marketing/socialIntel/socialIntel.service';
import type { IntelLookup } from '@modules/crm/marketing/socialIntel/socialIntel.types';
import { CommunityLeadModel, CreatorLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { RECORD_LEAD_TYPE, RECORD_TYPES } from '@modules/crm/strategic/strategic.constants';
import { entityForLead } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel, type StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import type { GeocodedAddress } from '@modules/platform/location/location.geo';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { StrategicMapModel, StrategicMatchModel } from '../strategicMap.model';
import { strategicMapService } from '../strategicMap.service';

export { outside, USER_ID, viewer };
export const instagram = jest.mocked(lookupProfile);

export const CITY = 'Mumbai';
/** Doolally Taproom in Andheri West: where the host of these tests held an event. */
export const ANDHERI = { lat: 19.1364, lng: 72.8296 };
/** A point this many km north of it. */
export const north = (km: number) => ({ lat: ANDHERI.lat + km / 111.195, lng: ANDHERI.lng });

type Point = { lat: number; lng: number };
type Over = Record<string, unknown>;
const MODELS = { HOST: HostLeadModel, VENUE: VenueLeadModel, CREATOR: CreatorLeadModel, COMMUNITY: CommunityLeadModel, ECOMM: EcommLeadModel } as const;
const NAMES = { HOST: 'host_name', VENUE: 'venue_name', CREATOR: 'creator_name', COMMUNITY: 'community_name', ECOMM: 'seller_name' } as const;
type Kind = keyof typeof MODELS;

/** Every index a mapping depends on, built before the first test. */
export async function buildIndexes(): Promise<void> {
  await Promise.all([...Object.values(MODELS), StrategicEntityModel, StrategicMapModel, StrategicMatchModel].map((model) => model.createIndexes()));
}

/** Every outside service quiet, the feature on, and the person asking signed in. */
export async function quietCity(): Promise<void> {
  quietWorld();
  instagram.mockReset().mockResolvedValue(profileOf({ status: 'UNAVAILABLE' }));
  for (const type of RECORD_TYPES) leadStageService.forget(RECORD_LEAD_TYPE[type]);
  await strategicOn();
  await person('Asha', ['ONBOARDING_MANAGER'], { id: USER_ID });
}

export const profileOf = (over: Partial<IntelLookup> = {}): IntelLookup => ({
  via_account: null,
  username: 'drishti.makes',
  status: 'OK',
  profile: { biography: 'Art evenings' } as IntelLookup['profile'],
  media: [],
  fields_unavailable: [],
  fetched_at: null,
  from_cache: false,
  stale: false,
  diagnostics: [],
  ...over,
});

export const post = (caption: string, over: Over = {}) =>
  ({ id: caption, caption, permalink: 'https://www.instagram.com/p/abc/', timestamp: '2026-11-20T12:00:00.000Z', ...over }) as unknown as IntelLookup['media'][number];

/** What the CRM stores once a lead is on its map. */
const geoOf = ({ lat, lng }: Point, geo_precision: string) => ({ geo: { type: 'Point', coordinates: [lng, lat] }, geo_precision, geo_checked_at: new Date() });

/** A CRM lead standing at a point: a pin unless told otherwise. */
export async function lead(kind: Kind, name: string, at: Point | null, { precision = 'PIN', ...over }: Over & { precision?: string } = {}): Promise<string> {
  const model = MODELS[kind] as typeof HostLeadModel;
  const doc = await model.create({
    [NAMES[kind]]: name,
    city: CITY,
    area: 'Andheri West',
    ...(kind === 'VENUE' ? { full_address: `${name}, Andheri West` } : {}),
    ...over,
  });
  // The CRM's own map places a lead after it is saved.
  await model.collection.updateOne({ _id: doc._id }, { $set: at ? geoOf(at, precision) : { geo_checked_at: new Date() } });
  return String(doc._id);
}

export const leadEntity = (kind: Kind, id: string): Promise<StrategicEntityDoc> => entityForLead(kind, id);
export const contact = (mobile_number: string, email = '') => ({ contacts: [{ name: 'Front desk', mobile_number, email }] });

export async function partnerHost(full_name: string, over: Over = {}): Promise<{ id: string; user_id: string }> {
  const doc = await HostModel.create({ user_id: new Types.ObjectId(), full_name, phone: '9811100001', email: 'host@example.test', status: 'APPROVED', ...over });
  return { id: String(doc._id), user_id: String(doc.user_id) };
}

export async function partnerVenue(venue_name: string, at: Point | null, over: Over = {}): Promise<string> {
  const doc = await VenueModel.create({
    owner_user_id: new Types.ObjectId(),
    venue_name,
    venue_type: 'Cafe',
    capacity: 40,
    address_line1: '1 Veera Desai Road',
    locality: 'Andheri West',
    city: CITY,
    state: 'Maharashtra',
    postal_code: '400053',
    ...at,
    owner_phone: '9811100002',
    owner_email: 'venue@example.test',
    status: 'APPROVED',
    ...over,
  });
  return String(doc._id);
}

export const entityOf = async (partner_id: string) => (await StrategicEntityModel.findOne({ partner_id }).lean()) as unknown as StrategicEntityDoc;

export const place = (point: Point, over: Partial<GeocodedAddress> = {}): GeocodedAddress => ({
  point,
  precision: 'EXACT',
  address: 'Andheri West, Mumbai',
  city: CITY,
  district: 'Mumbai Suburban',
  state: 'Maharashtra',
  postal_code: '400053',
  ...over,
});

/** Somebody called the lead, this many days ago. */
export const called = (kind: Kind, lead_id: string, daysAgo: number) =>
  CommunicationLogModel.collection.insertOne({
    entity_type: RECORD_LEAD_TYPE[kind],
    entity_id: new Types.ObjectId(lead_id),
    created_at: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
  });

export const find = (anchor_id: string, over: Over = {}) => strategicMapService.find(viewer(), { anchor_id, ...over });

/** Name and distance of everybody on a list, nearest first. */
export async function listed(anchor_id: string): Promise<Array<[string, number]>> {
  const rows = await StrategicMatchModel.find({ anchor_id }).sort({ distance_km: 1 }).lean();
  return rows.map((row) => [row.name, Math.round(row.distance_km * 10) / 10]);
}
export const names = async (anchor_id: string) => (await listed(anchor_id)).map(([name]) => name);

/** How many leads of every kind the CRM holds. */
export const leadCounts = () => Promise.all(Object.values(MODELS).map((model) => (model as typeof HostLeadModel).countDocuments()));
