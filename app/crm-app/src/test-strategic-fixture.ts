import type {
  StrategicContactRow,
  StrategicEntity,
  StrategicJob,
  StrategicPair,
  StrategicResult,
} from '@/features/strategic/strategicTypes';
import * as docs from '@/graphql/strategic';

/** A small strategic network, and a server that answers for it, for the tab's specs. */

export const entity = (over: Partial<StrategicEntity> = {}): StrategicEntity => ({
  id: 'e1',
  entity_type: 'HOST',
  name: 'Clay Circle',
  category: 'Pottery',
  city: 'Lucknow',
  area: 'Gomti Nagar',
  address: '12 Park Road',
  lat: 26.85,
  lng: 80.99,
  location_precision: 'EXACT',
  location_source: 'CRM_ADDRESS',
  centre_kind: 'HISTORICAL_EVENT',
  location_label: 'Kiln Cafe',
  location_verified_at: '2026-12-10T10:00:00.000Z',
  directions_url: 'https://maps.example/e1',
  onboarding_status: 'ONBOARDED',
  crm_status: 'ONBOARDED',
  partner_url: 'https://onboarding.example/hosts/e1',
  crm_lead_id: 'lead-e1',
  crm_url: 'https://crm.example/hosts/lead-e1',
  onboarding_url: 'https://onboarding.example/strategic/e1',
  identity_pending: false,
  identity_note: '',
  quality_score: 72.4,
  research_status: 'COMPLETED',
  last_researched_at: '2026-12-11T10:00:00.000Z',
  last_job_id: 'job1',
  connections: 2,
  ...over,
});

export const VENUE = entity({
  id: 'v1',
  entity_type: 'VENUE',
  name: 'Brew Lab',
  category: 'Cafe',
  address: '',
  area: 'Hazratganj',
  crm_status: 'NEW',
  onboarding_status: 'NOT_ONBOARDED',
  crm_lead_id: 'lead-v1',
  partner_url: null,
  quality_score: 64,
});

export const COMMUNITY = entity({
  id: 'c1',
  entity_type: 'COMMUNITY',
  name: 'Makers Club',
  category: '',
  area: '',
  city: '',
  address: '',
  crm_status: 'PENDING',
  onboarding_status: 'NOT_ONBOARDED',
  crm_lead_id: null,
  partner_url: null,
  onboarding_url: '',
  directions_url: null,
  quality_score: null,
});

export const result = (
  target: StrategicEntity,
  over: Partial<StrategicResult> = {},
): StrategicResult => ({
  id: `r-${target.id}`,
  entity: target,
  past_events: 4,
  pricing: {
    ticket_price: null,
    per_person_price: 500,
    session_cost: null,
    hourly_charge: null,
    minimum_spend: null,
    budget_max: null,
  },
  capacity: { min: 10, max: 40 },
  member_count: null,
  distance_km: 2.13,
  distance_approximate: false,
  driving: { distance_km: 3.2, minutes: 12 },
  compatibility: { score: 81 },
  evidence_count: 3,
  ...over,
});

export const job = (over: Partial<StrategicJob> = {}): StrategicJob => ({
  id: 'job1',
  status: 'COMPLETED',
  phase: 'DONE',
  progress: 100,
  minutes_left: null,
  config: { radius_km: 5 },
  stats: {
    discovered: 9,
    verified: 8,
    duplicates: 1,
    crm_created: 2,
    crm_enriched: 3,
    pending: 4,
    connections: 2,
    outside_radius: 6,
    unconfirmed_location: 7,
  },
  notes: [],
  error_message: '',
  requested_by: 'Asha',
  scheduled: false,
  ai_tokens: 1200,
  ai_cost_usd: 0.126,
  ...over,
});

const factor = (name: string, points: number, max: number, reason: string, detail = '') => ({
  factor: name,
  points,
  max,
  reason,
  detail,
  verified: points > 0,
});

export const score = (value: number) => ({
  score: value,
  breakdown: [
    factor('category', 25, 25, 'CATEGORY_SAME'),
    factor('proximity', 16, 20, 'DISTANCE_EXACT', '2.1 km'),
    factor('pricing', 0, 0, 'PRICE_UNKNOWN'),
  ],
  rules_version: 1,
  weights_version: 2,
  calculated_at: '2026-12-11T10:00:00.000Z',
});

export const pair = (over: Partial<StrategicPair> = {}): StrategicPair => ({
  anchor: { id: 'e1', name: 'Clay Circle' },
  target: VENUE,
  distance_km: 2.13,
  distance_approximate: false,
  walking: null,
  driving: { distance_km: 3.2, minutes: 12 },
  forward: score(81),
  backward: null,
  matching_topics: ['pottery', 'art'],
  evidence: [
    {
      field: 'past_events',
      value: 'Clay night',
      quote: 'We hosted a clay night',
      source_url: 'https://brew.example/events',
    },
    { field: 'capacity', value: '40', quote: '', source_url: '' },
  ],
  ...over,
});

export const contact = (over: Partial<StrategicContactRow> = {}): StrategicContactRow => ({
  name: 'Ravi',
  role: 'Manager',
  phone: '9811000001',
  email: 'ravi@brew.example',
  whatsapp: '9811000001',
  whatsapp_verified: true,
  source: 'CRM',
  source_url: 'https://brew.example/contact',
  ...over,
});

/** What one operation answers; its variables are whatever the app sent. */
export type Answer = (vars: Record<string, any>) => unknown;
export type Answers = readonly (readonly [unknown, Answer])[];

const NODES = [VENUE, COMMUNITY].map((node) => ({ entity: node, distance_km: 2.13 }));
const RUNS = [{ id: 'job1', config: { radius_km: 5 }, created_at: '2026-12-11T10:00:00.000Z' }];

const DEFAULTS: Answers = [
  [docs.CrmAppStrategicLeadNetworkDocument, () => ({ strategicLeadNetwork: entity() })],
  [docs.CrmAppStrategicEntityDocument, () => ({ strategicEntity: entity() })],
  [
    docs.CrmAppStrategicResultsTableDocument,
    () => ({ strategicResultsTable: { rows: [result(VENUE), result(COMMUNITY)], total: 2 } }),
  ],
  [
    docs.CrmAppStrategicMapNetworkDocument,
    () => ({
      strategicMapNetwork: { nodes: NODES, total: 2, unplaced: 0, truncated: false },
    }),
  ],
  [docs.CrmAppMapsKeyDocument, () => ({ publicClientConfig: { google_maps_api_key: 'key-1' } })],
  [docs.CrmAppStrategicResearchJobDocument, () => ({ strategicResearchJob: job() })],
  [docs.CrmAppStrategicResearchJobsDocument, () => ({ strategicResearchJobs: RUNS })],
  [docs.CrmAppStrategicScoreEvidenceDocument, () => ({ strategicScoreEvidence: pair() })],
  [
    docs.CrmAppStrategicContactDocument,
    () => ({
      strategicContact: {
        entity: VENUE,
        contacts: [contact()],
        website: 'https://brew.example',
        instagram_url: 'https://instagram.com/brewlab',
        booking_links: ['https://book.example/brew', 'ftp://book.example'],
        last_verified_at: '2026-12-11T10:00:00.000Z',
      },
    }),
  ],
];

/** The server; a spec replaces the answers it is about, and anything unplanned is refused. */
export const strategicServer = (over: Answers = []) => {
  const answers = new Map<unknown, Answer>([...DEFAULTS, ...over]);
  return async (doc: unknown, vars: Record<string, any>) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return await answer(vars);
  };
};
