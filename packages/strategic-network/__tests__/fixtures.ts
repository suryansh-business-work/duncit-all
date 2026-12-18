import type { StrategicScoreFactor } from '@duncit/gql-types';
import type { Compatibility, ContactDetails, Entity, Job, MapNode, Result, ScoreEvidence } from '../src/types';

/** Made-up partners: no real person, number or business. */
export const entity = (over: Partial<Entity> = {}): Entity => ({
  id: 'anchor-1',
  entity_type: 'HOST',
  name: 'Asha Pottery',
  category: 'Workshops',
  city: 'Lucknow',
  area: 'Gomti Nagar',
  address: '12 Test Road',
  lat: 26.85,
  lng: 80.95,
  location_precision: 'EXACT',
  location_source: 'PARTNER_ADDRESS',
  centre_kind: 'PERMANENT',
  location_label: '',
  location_verified_at: '2026-12-01T10:00:00.000Z',
  directions_url: 'https://maps.example.com/asha',
  onboarding_status: 'ONBOARDED',
  crm_status: 'ONBOARDED',
  partner_url: 'https://onboarding.example.com/hosts/1',
  crm_lead_id: 'lead-1',
  crm_url: 'https://crm.example.com/leads/1',
  onboarding_url: 'https://onboarding.example.com/strategic-onboarding?anchor=anchor-1',
  identity_pending: false,
  identity_note: '',
  quality_score: 82,
  research_status: 'COMPLETED',
  last_researched_at: '2026-12-02T10:00:00.000Z',
  last_job_id: 'job-1',
  connections: 3,
  ...over,
});

export const venue = (over: Partial<Entity> = {}) =>
  entity({ id: 'venue-1', entity_type: 'VENUE', name: 'Clay Cafe', lat: 26.86, lng: 80.96, crm_status: 'NEW', onboarding_status: 'NOT_ONBOARDED', quality_score: 64, partner_url: null, ...over });

export const result = (over: Partial<Result> = {}): Result => ({
  id: 'rel-1',
  entity: venue(),
  past_events: 4,
  pricing: { ticket_price: null, per_person_price: 450, session_cost: null, hourly_charge: null, minimum_spend: null, budget_max: null },
  capacity: { min: 10, max: 40 },
  member_count: null,
  distance_km: 1.4,
  distance_approximate: false,
  driving: { distance_km: 1.9, minutes: 7 },
  compatibility: { score: 72 },
  evidence_count: 5,
  ...over,
});

export const node = (over: Partial<MapNode['entity']> = {}, distance: number | null = 1.4): MapNode => ({
  entity: { id: 'venue-1', entity_type: 'VENUE', name: 'Clay Cafe', lat: 26.86, lng: 80.96, location_precision: 'EXACT', ...over },
  distance_km: distance,
});

export const job = (over: Partial<Job> = {}): Job => ({
  id: 'job-1',
  anchor_id: 'anchor-1',
  anchor_name: 'Asha Pottery',
  status: 'COMPLETED',
  phase: 'DONE',
  progress: 100,
  minutes_left: null,
  config: { radius_km: 5, targets: ['HOST', 'VENUE', 'COMMUNITY'] },
  stats: { discovered: 11, verified: 9, duplicates: 2, crm_created: 3, crm_enriched: 4, pending: 1, connections: 8, outside_radius: 6, unconfirmed_location: 7 },
  notes: [],
  error_message: '',
  requested_by: 'Test Admin',
  scheduled: false,
  ai_tokens: 1200,
  ai_cost_usd: 0.1234,
  created_at: '2026-12-02T09:00:00.000Z',
  finished_at: '2026-12-02T10:00:00.000Z',
  ...over,
});

export const factor = (over: Partial<StrategicScoreFactor> = {}): StrategicScoreFactor => ({ factor: 'category', points: 25, max: 25, reason: 'CATEGORY_SAME', detail: 'Pottery', verified: true, ...over });

export const compatibility = (over: Partial<Compatibility> = {}): Compatibility => ({
  score: 72,
  breakdown: [factor(), factor({ factor: 'events', points: 0, max: 20, reason: 'EVENTS_NONE_PROVEN', detail: '', verified: false })],
  rules_version: 1,
  weights_version: 2,
  calculated_at: '2026-12-02T10:00:00.000Z',
  ...over,
});

export const scores = (over: Partial<ScoreEvidence> = {}): ScoreEvidence => ({
  anchor: entity(),
  target: venue(),
  distance_km: 1.4,
  distance_approximate: false,
  walking: null,
  driving: { distance_km: 1.9, minutes: 7 },
  forward: compatibility(),
  backward: compatibility({ score: 51 }),
  matching_topics: ['pottery', 'art'],
  evidence: [{ field: 'hourly_charge', value: '1200', quote: 'Rs 1200 an hour', source_url: 'https://claycafe.example.com/hire', source_type: 'WEBSITE', read_at: '2026-12-02T10:00:00.000Z' }],
  ...over,
});

export const contact = (over: Partial<ContactDetails['contacts'][number]> = {}): ContactDetails['contacts'][number] => ({
  name: 'Ravi',
  role: 'Manager',
  phone: '+91 90000 00001',
  email: 'hello@claycafe.example.com',
  whatsapp: '9000000001',
  whatsapp_verified: true,
  source: 'CRM',
  source_url: 'https://claycafe.example.com/contact',
  ...over,
});

export const contacts = (over: Partial<ContactDetails> = {}): ContactDetails => ({
  entity: venue(),
  contacts: [contact()],
  website: 'https://claycafe.example.com',
  instagram_url: 'https://instagram.com/claycafe.example',
  booking_links: ['https://book.example.com/clay'],
  last_verified_at: '2026-12-02T10:00:00.000Z',
  ...over,
});
