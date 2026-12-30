import type {
  NearbyArea,
  NearbyAreaUser,
  NearbyCentre,
  NearbyCentres,
  NearbyContact,
  NearbyMap,
  NearbyMatch,
  NearbyPdf,
  NearbyShortlist,
} from '@/features/nearby/nearbyTypes';
import { CrmAppMapsKeyDocument } from '@/graphql/strategic';
import * as docs from '@/graphql/strategicNearby';
import type { Answer, Answers } from '@/test-strategic-fixture';

/** One lead with everybody around it, and a server that answers for it. Nobody here is real. */

export const centre = (over: Partial<NearbyCentre> = {}): NearbyCentre => ({
  key: 'event-1',
  group: 'EVENT',
  source: 'EVENT_VENUE',
  label: '4 Bungalows Cafe',
  address: '4 Link Road, Andheri West, Mumbai',
  city: 'Mumbai',
  uses: 3,
  source_url: '',
  lat: 19.13,
  lng: 72.83,
  precision: 'EXACT',
  ...over,
});

const registered = centre({
  key: 'home-1',
  group: 'ONBOARDING',
  source: 'REGISTERED_ADDRESS',
  label: '',
  address: '',
  uses: 0,
});
const crmArea = centre({
  key: 'crm-1',
  group: 'CRM',
  source: 'CRM_AREA',
  label: '',
  address: 'Versova, Mumbai',
  uses: 0,
  precision: 'AREA',
});
const post = centre({
  key: 'post-1',
  group: 'INSTAGRAM',
  source: 'INSTAGRAM_POST',
  label: '7 Bungalows',
  address: 'Juhu, Mumbai',
  uses: 1,
  source_url: 'https://instagram.example/p/abc',
});

export const centres = (over: Partial<NearbyCentres> = {}): NearbyCentres => ({
  options: [registered, centre(), crmArea, post],
  instagram: { handle: 'asha', status: 'READ', message: '' },
  ...over,
});

export const nearbyMap = (over: Partial<NearbyMap> = {}): NearbyMap => ({
  anchor: {
    id: 'anchor-1',
    entity_type: 'HOST',
    name: 'Asha Pottery',
    onboarding_status: 'ONBOARDED',
    onboarding_url: 'https://onboarding.example/nearby/anchor-1',
    quality_score: 82,
  },
  status: 'READY',
  centre: centre(),
  radius_km: 5,
  types: ['HOST', 'VENUE', 'CREATOR', 'COMMUNITY'],
  area: null,
  total: 2,
  hosts: 0,
  venues: 1,
  creators: 1,
  communities: 0,
  in_progress: 1,
  crm_statuses: ['Contacted', 'New'],
  categories: ['Cafe', 'Workshops'],
  truncated: false,
  refreshed_at: '2026-12-18T10:00:00.000Z',
  refreshed_by: 'Ravi',
  next_refresh_at: '2026-12-20T00:30:00.000Z',
  can_manage: true,
  ...over,
});

/** A zone partly ready: short of hosts and users, with venues to spare. */
export const zone = (over: Partial<NearbyArea> = {}): NearbyArea => ({
  level: 7,
  levels: 12,
  hosts: 2,
  venues: 4,
  host_leads: 5,
  venue_leads: 1,
  users: 60,
  booked_users: 40,
  selected_users: 30,
  city_only_users: 12,
  city_only_city: 'Mumbai',
  target_hosts: 3,
  target_venues: 3,
  target_users: 100,
  counted_at: '2026-12-18T10:00:00.000Z',
  ...over,
});

export const areaUser = (over: Partial<NearbyAreaUser> = {}): NearbyAreaUser => ({
  id: 'user-1',
  name: 'Bina Test',
  username: 'bina',
  city: 'Mumbai',
  area: 'Andheri West',
  booked: true,
  selected: true,
  bookings: 2,
  last_booked_at: '2026-12-05T10:00:00.000Z',
  ...over,
});

/** A lead nobody has searched around yet. */
export const neverMade = (over: Partial<NearbyMap> = {}) =>
  nearbyMap({
    status: 'NEVER',
    centre: null,
    total: 0,
    venues: 0,
    creators: 0,
    in_progress: 0,
    crm_statuses: [],
    categories: [],
    refreshed_at: null,
    refreshed_by: '',
    next_refresh_at: null,
    ...over,
  });

const factor = (name: string, points: number, max: number, reason: string) => ({
  factor: name,
  points,
  max,
  reason,
  detail: '',
  verified: true,
});

export const VENUE: NearbyMatch = {
  id: 'match-1',
  record_id: 'v1',
  entity_type: 'VENUE',
  name: 'The Taproom',
  category: 'Cafe',
  city: 'Mumbai',
  area: 'Andheri West',
  address: '7 Test Street, Andheri West, Mumbai',
  directions_url: 'https://maps.example/v1',
  distance_km: 1.4,
  distance_approximate: false,
  driving: { distance_km: 2.1, minutes: 9 },
  walking: null,
  quality_score: 71,
  compatibility_score: 64,
  breakdown: [
    factor('distance', 20, 25, 'DISTANCE_EXACT'),
    factor('crm_status', 4, 5, 'STAGE_OPEN'),
  ],
  rules_version: 3,
  onboarding_status: 'NOT_ONBOARDED',
  crm_status: 'Contacted',
  crm_tone: 'WARNING',
  assigned_to: 'Ravi',
  last_activity_at: '2026-12-17T10:00:00.000Z',
  next_follow_up_at: '2026-12-22T10:00:00.000Z',
  in_progress: true,
  crm_lead_id: 'lead-v1',
  partner_url: 'https://onboarding.example/venues/v1',
  other_leads: 1,
  has_contact: true,
};

/** A partner who is not a CRM lead, with nothing to open. */
export const CREATOR: NearbyMatch = {
  ...VENUE,
  id: 'match-2',
  record_id: 'k1',
  entity_type: 'CREATOR',
  name: 'Meera Makes',
  category: '',
  address: '',
  directions_url: '',
  distance_km: 3,
  distance_approximate: true,
  driving: null,
  crm_status: '',
  crm_tone: '',
  assigned_to: '',
  last_activity_at: null,
  next_follow_up_at: null,
  in_progress: false,
  crm_lead_id: null,
  partner_url: null,
  other_leads: 0,
  has_contact: false,
};

export const contact = (over: Partial<NearbyContact> = {}): NearbyContact => ({
  match: VENUE,
  contacts: [
    {
      name: 'Test Person',
      role: 'Owner',
      phone: '9811000001',
      email: 'owner@taproom.example',
      whatsapp: '9811000001',
      whatsapp_verified: true,
      source: 'CRM',
      source_url: '',
    },
  ],
  website: 'https://taproom.example',
  instagram_url: 'ftp://taproom.example/profile',
  ...over,
});

export const pdf = (over: Partial<NearbyPdf> = {}): NearbyPdf => ({
  rows: [
    {
      record: { id: 'v1', name: 'The Taproom', entity_type: 'VENUE' },
      distance_km: 1.4,
      inside_radius: true,
      in_list: true,
    },
    {
      record: { id: 'k9', name: 'Far Studio', entity_type: 'HOST' },
      distance_km: 9,
      inside_radius: false,
      in_list: false,
    },
  ],
  unmatched: ['+911111111111', 'nobody@example.test'],
  unmatched_total: 2,
  ...over,
});

export const shortlist = (over: Partial<NearbyShortlist> = {}): NearbyShortlist => ({
  id: 's1',
  name: 'Andheri first',
  note: 'Call these first',
  created_by: 'Ravi',
  created_at: '2026-12-18T10:00:00.000Z',
  records: [{ id: 'v1', name: 'The Taproom', entity_type: 'VENUE' }],
  ...over,
});

const PINS = [
  { record_id: 'v1', entity_type: 'VENUE', name: 'The Taproom', lat: 19.14, lng: 72.84 },
  { record_id: 'k1', entity_type: 'CREATOR', name: 'Meera Makes', lat: 19.15, lng: 72.85 },
].map((pin) => ({ ...pin, distance_km: 1.4 }));

/** The list, or the one match a filter asks for, as the server's table answers it. */
export const tableOf =
  (rows: readonly NearbyMatch[]): Answer =>
  ({ query }) => {
    const byRecord = query.filters?.find(({ field }: { field: string }) => field === 'record_id');
    const found = byRecord ? rows.filter((row) => row.record_id === byRecord.value) : rows;
    return { strategicNearbyMatchesTable: { rows: found, total: found.length } };
  };

const FILE = {
  filename: 'nearby.pdf',
  mime_type: 'application/pdf',
  base64: 'JVBE',
  count: 2,
  total: 2,
};

const DEFAULTS: Answers = [
  [docs.CrmAppNearbyForLeadDocument, () => ({ strategicNearbyForLead: nearbyMap() })],
  [docs.CrmAppNearbyCentresDocument, () => ({ strategicNearbyCentres: centres() })],
  [docs.CrmAppNearbyMatchesTableDocument, tableOf([VENUE, CREATOR])],
  [docs.CrmAppNearbyMapPinsDocument, () => ({ strategicNearbyMapPins: { pins: PINS, total: 2 } })],
  [docs.CrmAppNearbyContactDocument, () => ({ strategicNearbyContact: contact() })],
  [docs.CrmAppNearbyExportDocument, () => ({ strategicNearbyExport: FILE })],
  [docs.CrmAppNearbyShortlistsDocument, () => ({ strategicNearbyShortlists: [shortlist()] })],
  [CrmAppMapsKeyDocument, () => ({ publicClientConfig: { google_maps_api_key: 'key-1' } })],
];

/** The server; a spec replaces the answers it is about, and anything unplanned is refused. */
export const nearbyServer = (over: Answers = []) => {
  const answers = new Map<unknown, Answer>([...DEFAULTS, ...over]);
  return async (doc: unknown, vars: Record<string, any>) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return await answer(vars);
  };
};
