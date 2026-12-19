/**
 * Shared by the upper-half Strategic Onboarding suites: every outside service
 * mocked (Google, Serper, Instagram, the AI, the web), and short makers for
 * the people, partners, leads and connections a test talks about.
 *
 * Import it before anything else in a suite, so the mocks are in place first.
 */
jest.mock('@modules/platform/backgroundJob/backgroundJob.runner', () => ({ scheduleJob: jest.fn() }));
jest.mock('@modules/crm/marketing/igLeads/igLead.serper', () => ({
  ...jest.requireActual('@modules/crm/marketing/igLeads/igLead.serper'),
  serperReady: jest.fn(),
  searchPlaces: jest.fn(),
  searchProfiles: jest.fn(),
  searchWeb: jest.fn(),
}));
jest.mock('@modules/crm/marketing/igLeads/igLead.discovery', () => ({
  ...jest.requireActual('@modules/crm/marketing/igLeads/igLead.discovery'),
  discoveryReader: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/social.llm', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.llm'),
  askForJson: jest.fn(),
}));
jest.mock('@modules/platform/location/location.geo', () => ({
  ...jest.requireActual('@modules/platform/location/location.geo'),
  cityAreaPoint: jest.fn(),
  geocodeAddress: jest.fn(),
}));
jest.mock('@utils/outboundFetch', () => ({ ...jest.requireActual('@utils/outboundFetch'), outboundFetch: jest.fn() }));
jest.mock('@utils/open-graph', () => ({ ...jest.requireActual('@utils/open-graph'), fetchOpenGraph: jest.fn() }));
jest.mock('@modules/crm/emailVerification/emailVerification.check', () => ({ checkAndRecord: jest.fn() }));
jest.mock('@config/runtimeEnv', () => ({ ...jest.requireActual('@config/runtimeEnv'), getRuntimeEnvValue: jest.fn() }));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { UserModel } from '@modules/access/user/user.model';
import { UserRoleModel } from '@modules/access/user/relations';
import { ClubModel } from '@modules/clubs/club/club.model';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { CommunityLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { discoveryReader } from '@modules/crm/marketing/igLeads/igLead.discovery';
import { searchPlaces, searchProfiles, searchWeb, serperReady, type PlaceHit } from '@modules/crm/marketing/igLeads/igLead.serper';
import { askForJson } from '@modules/crm/marketing/social/social.llm';
import { LeadCandidateModel, type LeadCandidateDoc } from '@modules/crm/leadResearch/leadResearch.model';
import { cityAreaPoint, geocodeAddress } from '@modules/platform/location/location.geo';
import { LocationModel } from '@modules/platform/location/location.model';
import { FeatureFlagModel } from '@modules/platform/settings/settings.model';
import { BackgroundJobModel, type LeanBackgroundJob } from '@modules/platform/backgroundJob/backgroundJob.model';
import { invalidateFeatureFlagCache } from '@modules/platform/settings/featureFlag.gate';
import { PodModel } from '@modules/pods/pod/pod.model';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { fetchOpenGraph } from '@utils/open-graph';
import { outboundFetch } from '@utils/outboundFetch';
import type { StrategicViewer } from '../strategic.access';
import { checkedConfig, type StrategicConfig } from '../strategic.config';
import { DISCOVERY_FLAG, STRATEGIC_CRM_FLAG, STRATEGIC_FLAG, type StrategicType } from '../strategic.constants';
import { connect, pairOf } from '../strategic.entities';
import { leadResearchService, type SaveInput } from '@modules/crm/leadResearch/leadResearch.service';
import { StrategicEntityModel, StrategicJobModel, StrategicRelationModel, type StoredCompatibility, type StrategicEntityDoc, type StrategicJobDoc, type StrategicRelationDoc } from '../strategic.model';
import type { StrategicProfile } from '../strategic.profile';
import { strategicResearchStep } from '../strategic.step';

/* ------------------------------ outside world ------------------------------ */

export const outside = {
  serperReady: jest.mocked(serperReady),
  places: jest.mocked(searchPlaces),
  profiles: jest.mocked(searchProfiles),
  web: jest.mocked(searchWeb),
  instagram: jest.mocked(discoveryReader),
  ai: jest.mocked(askForJson),
  area: jest.mocked(cityAreaPoint),
  geocode: jest.mocked(geocodeAddress),
  routes: jest.mocked(outboundFetch),
  page: jest.mocked(fetchOpenGraph),
  env: jest.mocked(getRuntimeEnvValue),
};

/** Every outside service quiet: no key, no answer, no place. A test switches on what it is about. */
export function quietWorld(): void {
  outside.serperReady.mockReset().mockResolvedValue(false);
  outside.places.mockReset().mockResolvedValue([]);
  outside.profiles.mockReset().mockResolvedValue([]);
  outside.web.mockReset().mockResolvedValue([]);
  outside.instagram.mockReset().mockResolvedValue(null);
  outside.ai.mockReset().mockResolvedValue({});
  outside.area.mockReset().mockResolvedValue(null);
  outside.geocode.mockReset().mockResolvedValue(null);
  outside.routes.mockReset().mockRejectedValue(new Error('routes are not set up in this test'));
  outside.page.mockReset().mockResolvedValue({ title: null, description: null, image: null, site_name: null } as never);
  outside.env.mockReset().mockResolvedValue('');
}

/** Google Routes answering every destination with the same leg. */
export function routesAnswer(distanceMeters: number, duration: string): void {
  outside.env.mockImplementation(async (key) => (key === 'GOOGLE_MAP_API' ? 'maps-key' : ''));
  outside.routes.mockImplementation(async (_service, _url, init) => {
    const { destinations } = JSON.parse(String((init as { body?: unknown }).body)) as { destinations: unknown[] };
    return { ok: true, json: async () => destinations.map((_row, destinationIndex) => ({ destinationIndex, condition: 'ROUTE_EXISTS', distanceMeters, duration })) } as never;
  });
}

export async function switchFlag(key: string, enabled: boolean): Promise<void> {
  await FeatureFlagModel.updateOne({ key }, { $set: { name: key, enabled, is_system: true, parent_key: null } }, { upsert: true });
  invalidateFeatureFlagCache();
}

export async function strategicOn(): Promise<void> {
  await switchFlag(STRATEGIC_FLAG, true);
  await switchFlag(STRATEGIC_CRM_FLAG, true);
  await switchFlag(DISCOVERY_FLAG, true);
}

/* ---------------------------------- people --------------------------------- */

export const USER_ID = '64b7f0c2a1e4c9d3f0a1b2c3';
export const ACTOR = { id: USER_ID, name: 'Asha Rao' };

export function viewer(over: Partial<StrategicViewer> = {}): StrategicViewer {
  return { user: { id: USER_ID, email: 'asha@duncit.com', roles: ['ONBOARDING_MANAGER'] }, city: null, canWrite: true, via: 'MANUAL', ...over };
}

export const cityViewer = (city: string) => viewer({ user: { id: USER_ID, email: 'city@duncit.com', roles: ['CITY_ADMIN'], assigned_city: city }, city, canWrite: false });

interface Caller {
  id?: string;
  city?: string | null;
  zones?: string[];
  app?: string;
}

/** The context a signed-in caller's resolver receives; no roles at all means nobody is signed in. */
export function contextFor(roles: string[] | null, { id = USER_ID, city = null, zones = [], app }: Caller = {}): GraphQLContext {
  const user = roles ? { id, email: 'asha@duncit.com', roles, assigned_city: city, assigned_zones: zones } : null;
  return { user, device_id: null, noRedis: false, isClientGone: () => false, ...(app ? { client: { app } } : {}) } as unknown as GraphQLContext;
}

export async function person(first_name: string, roles: string[], over: { id?: string; phone?: string; email?: string } = {}): Promise<string> {
  const _id = new Types.ObjectId(over.id);
  const phone = over.phone ? { phone: { number: over.phone, extension: '+91' } } : {};
  await UserModel.create({ _id, auth: { email: over.email ?? `${first_name.toLowerCase()}-${String(_id)}@duncit.com`, ...phone }, profile: { first_name, last_name: 'Rao' } });
  await UserRoleModel.insertMany(roles.map((role) => ({ user_id: _id, role })));
  return String(_id);
}

/* --------------------------------- records --------------------------------- */

/** Indiranagar, Bengaluru; `north` km moves a point that far up the map. */
export const CENTRE = { lat: 12.9716, lng: 77.6412 };
export const at = (north: number) => ({ lat: CENTRE.lat + north / 111.2, lng: CENTRE.lng });
export const geoOf = ({ lat, lng }: { lat: number; lng: number }) => ({ type: 'Point' as const, coordinates: [lng, lat] });

export const placeOf = (over: Record<string, unknown> = {}) => ({
  address: '12 100 Feet Road, Indiranagar, Bengaluru',
  district: 'Bengaluru Urban',
  state: 'Karnataka',
  postal_code: '560038',
  precision: 'EXACT',
  source: 'BUSINESS_COORDINATES',
  centre_kind: 'PERMANENT',
  label: 'The Barn',
  verified_at: new Date('2026-12-01T00:00:00.000Z'),
  ...over,
});

export async function entity(entity_type: StrategicType, name: string, over: Record<string, unknown> = {}): Promise<StrategicEntityDoc> {
  const doc = await StrategicEntityModel.create({ entity_type, name, city: 'Bengaluru', area: 'Indiranagar', ...over });
  return doc.toObject() as unknown as StrategicEntityDoc;
}

/** A record with a known pin, so many km north of the centre. */
export const placed = (entity_type: StrategicType, name: string, north: number, over: Record<string, unknown> = {}) =>
  entity(entity_type, name, { geo: geoOf(at(north)), place: placeOf({ label: name }), located_at: new Date(), ...over });

export const readEntity = async (doc: Pick<StrategicEntityDoc, '_id'>) => (await StrategicEntityModel.findById(doc._id).lean()) as unknown as StrategicEntityDoc;

export async function connection(anchor: StrategicEntityDoc, target: StrategicEntityDoc, distance_km: number | null = 1, job_id: string | null = null, over: Record<string, unknown> = {}): Promise<StrategicRelationDoc> {
  const pair_key = await connect({ anchor, target, distance_km, job_id });
  await StrategicRelationModel.updateOne({ pair_key }, { $set: over });
  return relation(anchor, target);
}

export async function relation(one: Pick<StrategicEntityDoc, '_id'>, two: Pick<StrategicEntityDoc, '_id'>): Promise<StrategicRelationDoc> {
  return (await StrategicRelationModel.findOne({ pair_key: pairOf(String(one._id), String(two._id)).pair_key }).lean()) as unknown as StrategicRelationDoc;
}

export const compatibility = (score: number): StoredCompatibility => ({
  score,
  breakdown: [{ factor: 'proximity', points: 10, max: 20, reason: 'DISTANCE_EXACT', detail: '1.0 km', verified: true }],
  rules_version: 1,
  weights_version: 1,
  calculated_at: new Date('2026-12-02T00:00:00.000Z'),
});

/** The score `anchor` gives `target`, written on the right side of their connection. */
export const scored = (anchor: StrategicEntityDoc, target: StrategicEntityDoc, score: number) => ({ [String(anchor._id) < String(target._id) ? 'a_to_b' : 'b_to_a']: compatibility(score) });

/** An entity as the pure functions read one; nothing is stored. */
export function bareEntity(over: Record<string, unknown> = {}): StrategicEntityDoc {
  const at_ = new Date('2026-12-01T00:00:00.000Z');
  return {
    _id: new Types.ObjectId('64b7f0c2a1e4c9d3f0a1c001'),
    entity_type: 'VENUE',
    partner_id: null,
    lead_id: null,
    candidate_id: null,
    user_ids: [],
    name: 'The Barn',
    category: 'Cafe',
    super_category_id: null,
    category_ids: [],
    topics: ['cafe'],
    city: 'Bengaluru',
    area: 'Indiranagar',
    place: null,
    onboarding_status: 'NOT_ONBOARDED',
    identity_pending: false,
    identity_note: '',
    facts: null,
    quality_score: null,
    qualification: '',
    research_status: 'NEVER',
    last_researched_at: null,
    last_job_id: null,
    connections: 0,
    added_job_id: null,
    created_at: at_,
    updated_at: at_,
    ...over,
  } as unknown as StrategicEntityDoc;
}

export const bareProfile = (over: Partial<StrategicProfile> = {}): StrategicProfile => {
  const own = over.entity ?? bareEntity();
  return { entity: own, type: own.entity_type as StrategicType, partner: null, history: null, lead: null, candidate: null, ...over };
};

export const configOf = (over: Record<string, unknown> = {}): StrategicConfig => checkedConfig({ targets: ['HOST', 'VENUE', 'COMMUNITY'], ...over });

/* ---------------------------------- leads ---------------------------------- */

export async function hostLead(host_name: string, over: Record<string, unknown> = {}): Promise<string> {
  return String((await HostLeadModel.create({ host_name, city: 'Bengaluru', ...over }))._id);
}
export async function venueLead(venue_name: string, over: Record<string, unknown> = {}): Promise<string> {
  return String((await VenueLeadModel.create({ venue_name, city: 'Bengaluru', full_address: '1 Main Road', ...over }))._id);
}
export async function communityLead(community_name: string, over: Record<string, unknown> = {}): Promise<string> {
  return String((await CommunityLeadModel.create({ community_name, city: 'Bengaluru', ...over }))._id);
}

/** A Lead Research candidate as a search leaves it. */
export async function candidate(name: string, over: Record<string, unknown> = {}): Promise<LeadCandidateDoc> {
  const doc = await LeadCandidateModel.create({
    lead_type: 'HOST_LEAD',
    origin: 'DISCOVERY',
    name,
    city: 'Bengaluru',
    area: 'Indiranagar',
    phones: [],
    emails: [],
    keys: [`name:${name.toLowerCase()}`],
    sources: [{ kind: 'WEB', url: 'https://claystudio.in/', title: name, text: name }],
    created_by: ACTOR,
    ...over,
  });
  return doc.toObject() as unknown as LeadCandidateDoc;
}

/* --------------------------------- partners -------------------------------- */

const CATEGORY = { super_category_name: 'Arts', category_name: 'Craft', sub_category_name: 'Pottery' };

export async function host(full_name: string, over: Record<string, unknown> = {}): Promise<{ id: string; user_id: string }> {
  const user_id = new Types.ObjectId();
  const doc = await HostModel.create({ user_id, full_name, phone: '9811100001', email: 'meera@clay.in', host_categories: [CATEGORY], status: 'APPROVED', ...over });
  return { id: String(doc._id), user_id: String(doc.user_id) };
}

export async function venue(venue_name: string, over: Record<string, unknown> = {}): Promise<string> {
  const doc = await VenueModel.create({
    owner_user_id: new Types.ObjectId(),
    venue_name,
    venue_type: 'Cafe',
    capacity: 40,
    address_line1: '12 100 Feet Road',
    locality: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    postal_code: '560038',
    ...CENTRE,
    amenities: ['Parking'],
    owner_name: 'Ravi Shetty',
    owner_phone: '9811100002',
    owner_email: 'ravi@barn.in',
    status: 'APPROVED',
    ...over,
  });
  return String(doc._id);
}

export async function community(club_name: string, over: Record<string, unknown> = {}): Promise<string> {
  const slug = club_name.toLowerCase().replaceAll(' ', '-');
  const location = await LocationModel.create({ location_id: `loc-${slug}`, location_name: 'Bengaluru', city: 'Bengaluru', state: 'Karnataka', location_image: 'https://img.duncit.com/b.png', location_pincode: '560038' });
  const doc = await ClubModel.create({ club_id: slug, club_name, location_id: location._id, locality: 'Indiranagar', club_whats_app_group_link: 'https://chat.whatsapp.com/abc', is_active: true, ...over });
  return String(doc._id);
}

/** A pod Duncit saw completed. */
export async function heldPod(pod_title: string, over: Record<string, unknown> = {}): Promise<void> {
  const when = new Date('2026-11-20T12:00:00.000Z');
  await PodModel.create({
    pod_id: `pod-${String(new Types.ObjectId())}`,
    pod_title,
    pod_hosts_id: [new Types.ObjectId()],
    club_id: new Types.ObjectId(),
    pod_mode: 'PHYSICAL',
    pod_description: 'An evening together',
    pod_date_time: when,
    pod_type: 'PAID',
    pod_amount: 500,
    completed_at: when,
    ...over,
  });
}

export const listing = (title: string, over: Partial<PlaceHit> = {}): PlaceHit => ({
  title,
  address: `${title}, Indiranagar, Bengaluru, Karnataka 560038`,
  phone: '',
  website: '',
  category: 'Cafe',
  rating: 4.5,
  rating_count: 120,
  maps_url: '',
  ...at(1),
  ...over,
});

/* --------------------------------- research -------------------------------- */

export const INSTAGRAM_PAGE = 'https://www.instagram.com/claystudio/';

const proof = (item_key: string, evidence: string) => ({ item_key, status: 'VERIFIED' as const, evidence, source_url: INSTAGRAM_PAGE });
/** A host every mandatory gate of the published score is proven for. */
export const CLAY: SaveInput = {
  name: 'Clay Studio',
  city: 'Bengaluru',
  area: 'Indiranagar',
  instagram: INSTAGRAM_PAGE,
  phones: ['9811122233'],
  sources: [{ kind: 'INSTAGRAM', url: INSTAGRAM_PAGE, title: 'Clay Studio', text: 'Pottery workshops every weekend in Indiranagar' }],
  evidence: [proof('reels_hashtags.authentic_profile', 'Official studio profile'), proof('hosting_evidence.past_event_posts', 'Pottery workshops every weekend'), proof('target_city', 'Studio in Indiranagar, Bengaluru')],
};

/** A candidate in the Lead Research queue, as a search puts it there. */
export async function queued(input: SaveInput): Promise<LeadCandidateDoc> {
  const report = await leadResearchService.saveCandidates('HOST_LEAD', [input], ACTOR, { origin: 'DISCOVERY', via: 'AI' });
  return [...report.saved, ...report.duplicates][0];
}

/** What the AI answers per task; a test replaces the parts it is about. */
export function aiAnswers(answers: { queries?: string[]; met?: Array<[string, string]>; facts?: Record<string, unknown> }): void {
  outside.ai.mockImplementation(async ({ task }) => {
    if (task === 'crm.lead_research_plan') return { queries: answers.queries ?? [] };
    if (task === 'crm.lead_research_verify') return { leads: [{ lead: 1, items: (answers.met ?? []).map(([key, quote]) => ({ key, verdict: 'MET', source: 'S1', quote })) }] };
    return answers.facts ?? {};
  });
}

/** One pottery studio on Instagram, in the anchor's own area, with everything the published score asks of a host. */
export function clayWorld(): void {
  const bio = 'Pottery workshops every weekend. Studio in Indiranagar, Bengaluru. Call 9811122233';
  outside.serperReady.mockResolvedValue(true);
  outside.area.mockImplementation(async (_city, zone) => (zone ? at(1) : at(8)));
  outside.profiles.mockResolvedValue([{ username: 'claystudio', snippet: 'Clay Studio (@claystudio)' }]);
  outside.instagram.mockResolvedValue({
    read: async () => ({ username: 'claystudio', name: 'Clay Studio', bio, website: '', followers: 1800, follows: 200, media_count: 90, profile_picture_url: '' }),
  } as never);
  aiAnswers({
    queries: ['pottery teacher'],
    met: [['hosting_evidence.past_event_posts', 'Pottery workshops every weekend'], ['target_city', 'Studio in Indiranagar, Bengaluru']],
  });
}

export const starter = () => ({ user: viewer().user, actor: ACTOR });
export const readJob = async (id: unknown) => (await StrategicJobModel.findById(id).lean()) as unknown as StrategicJobDoc;
export const backgroundOf = async (job: Pick<StrategicJobDoc, 'background_job_id'>) => (await BackgroundJobModel.findById(job.background_job_id).lean()) as unknown as LeanBackgroundJob;

/** A running research standing at one phase, with its background job. */
export async function jobAt(anchor: StrategicEntityDoc, phase: string, over: Record<string, unknown> = {}): Promise<StrategicJobDoc> {
  const doc = await StrategicJobModel.create({ anchor_id: String(anchor._id), anchor_type: anchor.entity_type, anchor_name: anchor.name, config: configOf(), phase, requested_by: ACTOR, ...over });
  const background = await BackgroundJobModel.create({ kind: 'STRATEGIC_RESEARCH', label: 'Strategic research', params: { job_id: String(doc._id) }, total: 100, actor: { id: USER_ID } });
  await StrategicJobModel.updateOne({ _id: doc._id }, { $set: { background_job_id: String(background._id) } });
  return readJob(doc._id);
}

/** One step, as the background runner makes it; the research as it stands afterwards. */
export async function step(job: StrategicJobDoc): Promise<StrategicJobDoc> {
  await strategicResearchStep(await backgroundOf(job));
  return readJob(job._id);
}

const MOST_STEPS = 200;

/** Step a research until it stops, or until `until` says so. */
export async function runResearch(job: StrategicJobDoc, until: (now: StrategicJobDoc) => boolean = () => false): Promise<StrategicJobDoc> {
  let now = job;
  for (let steps = 0; steps < MOST_STEPS && now.status === 'RUNNING' && !until(now); steps += 1) now = await step(now);
  return now;
}
