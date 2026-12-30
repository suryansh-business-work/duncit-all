import type { NearbyArea, NearbyAreaUser, NearbyCentre, NearbyCentres, NearbyContact, NearbyMap, NearbyMatch, NearbyPdf, NearbyRecord } from '../src/types';

/** Made-up partners: no real person, number or business. */
export const record = (over: Partial<NearbyRecord> = {}): NearbyRecord => ({
  id: 'anchor-1',
  entity_type: 'HOST',
  name: 'Asha Pottery',
  category: 'Workshops',
  city: 'Mumbai',
  area: 'Andheri West',
  onboarding_status: 'ONBOARDED',
  partner_url: 'https://onboarding.example.com/hosts/1',
  crm_lead_id: 'lead-1',
  crm_url: 'https://crm.example.com/leads/1',
  onboarding_url: 'https://onboarding.example.com/strategic-onboarding?anchor=anchor-1',
  quality_score: 82,
  ...over,
});

export const centre = (over: Partial<NearbyCentre> = {}): NearbyCentre => ({
  key: 'event-1',
  group: 'EVENT',
  source: 'EVENT_VENUE',
  label: 'Clay Cafe',
  address: '4 Link Road, Andheri West, Mumbai',
  city: 'Mumbai',
  uses: 3,
  source_url: '',
  is_private: false,
  lat: 19.13,
  lng: 72.83,
  precision: 'EXACT',
  selected: true,
  ...over,
});

export const home = centre({ key: 'home-1', group: 'ONBOARDING', source: 'REGISTERED_ADDRESS', label: '', address: '9 Test Lane, Versova, Mumbai', uses: 0, selected: false });
export const post = centre({ key: 'post-1', group: 'INSTAGRAM', source: 'INSTAGRAM_POST', label: 'Studio Two', address: 'Juhu, Mumbai', uses: 1, precision: 'AREA', source_url: 'https://instagram.com/p/abc', selected: false });

export const centres = (over: Partial<NearbyCentres> = {}): NearbyCentres => ({ options: [centre(), home, post], instagram: { handle: 'asha', status: 'READ', message: '' }, ...over });

export const nearbyMap = (over: Partial<NearbyMap> = {}): NearbyMap => ({
  anchor: record(),
  status: 'READY',
  location_verified: true,
  centre: centre(),
  radius_km: 5,
  types: ['HOST', 'VENUE', 'CREATOR', 'COMMUNITY'],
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

/** A zone partly ready: short of hosts and members, with venues to spare. */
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

/** A record nobody has searched around yet. */
export const neverMade = (over: Partial<NearbyMap> = {}) =>
  nearbyMap({
    status: 'NEVER',
    location_verified: false,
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

export const match = (over: Partial<NearbyMatch> = {}): NearbyMatch => ({
  id: 'match-1',
  record_id: 'venue-1',
  entity_type: 'VENUE',
  name: 'The Taproom',
  category: 'Cafe',
  city: 'Mumbai',
  area: 'Andheri West',
  address: '7 Test Street, Andheri West, Mumbai',
  lat: 19.14,
  lng: 72.84,
  location_precision: 'EXACT',
  directions_url: 'https://maps.example.com/taproom',
  distance_km: 1.4,
  distance_approximate: false,
  driving: { distance_km: 2.1, minutes: 9 },
  walking: null,
  quality_score: 71,
  compatibility_score: 64,
  breakdown: [{ factor: 'distance', points: 20, max: 25, reason: 'DISTANCE_EXACT', detail: '', verified: true }],
  rules_version: 3,
  onboarding_status: 'NOT_ONBOARDED',
  crm_status: 'Contacted',
  crm_tone: 'WARNING',
  assigned_to: 'Ravi',
  last_activity_at: '2026-12-17T10:00:00.000Z',
  next_follow_up_at: null,
  in_progress: true,
  crm_lead_id: 'lead-9',
  crm_url: 'https://crm.example.com/leads/9',
  partner_url: null,
  other_leads: 0,
  has_contact: true,
  ...over,
});

export const contact = (over: Partial<NearbyContact> = {}): NearbyContact => ({
  match: match(),
  contacts: [{ name: 'Test Person', role: 'Owner', phone: '+910000000000', email: 'owner@example.test', whatsapp: '', whatsapp_verified: false, source: 'CRM', source_url: '' }],
  website: 'https://taproom.example.com',
  instagram_url: 'ftp://taproom.example.com/profile',
  ...over,
});

export const pdf = (over: Partial<NearbyPdf> = {}): NearbyPdf => ({
  rows: [
    { record: record({ id: 'venue-1', entity_type: 'VENUE', name: 'The Taproom' }), matched_by: 'PHONE', distance_km: 1.4, inside_radius: true, in_list: true },
    { record: record({ id: 'creator-1', entity_type: 'CREATOR', name: 'Meera Makes' }), matched_by: 'INSTAGRAM', distance_km: 9, inside_radius: false, in_list: false },
  ],
  unmatched: ['+911111111111'],
  unmatched_total: 1,
  ...over,
});
