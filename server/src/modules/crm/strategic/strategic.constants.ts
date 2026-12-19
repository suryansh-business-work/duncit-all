import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';

/**
 * Onboarding › Strategic Onboarding: the fixed vocabulary every part of the
 * module shares. An "anchor" is the onboarded host, venue or community the
 * research is centred on; a "target" is anybody found around it.
 */

export const STRATEGIC_TYPES = ['HOST', 'VENUE', 'COMMUNITY'] as const;
export type StrategicType = (typeof STRATEGIC_TYPES)[number];

export type StrategicLeadType = Extract<CrmLeadEntityType, 'HOST_LEAD' | 'VENUE_LEAD' | 'COMMUNITY_LEAD'>;

/** The CRM lead kind each strategic type is worked as. */
export const LEAD_TYPE_OF: Readonly<Record<StrategicType, StrategicLeadType>> = {
  HOST: 'HOST_LEAD',
  VENUE: 'VENUE_LEAD',
  COMMUNITY: 'COMMUNITY_LEAD',
};

export const TYPE_OF_LEAD: Readonly<Record<StrategicLeadType, StrategicType>> = {
  HOST_LEAD: 'HOST',
  VENUE_LEAD: 'VENUE',
  COMMUNITY_LEAD: 'COMMUNITY',
};

/**
 * Everything the shared record layer can stand for. Research knows the three
 * above; nearby mapping (crm/strategicMap) also works around creators and
 * sellers, which live in the CRM only and are never an onboarded partner here.
 */
export const RECORD_TYPES = [...STRATEGIC_TYPES, 'CREATOR', 'ECOMM'] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

/** The CRM lead kind each record type is worked as. */
export const RECORD_LEAD_TYPE: Readonly<Record<RecordType, CrmLeadEntityType>> = { ...LEAD_TYPE_OF, CREATOR: 'CREATOR_LEAD', ECOMM: 'ECOMM_LEAD' };

export const isStrategicType = (type: string): type is StrategicType => (STRATEGIC_TYPES as readonly string[]).includes(type);

/** Where the research centre came from, in the order the resolver tries them. */
export const LOCATION_SOURCES = [
  'BUSINESS_COORDINATES',
  'PARTNER_ADDRESS',
  'CRM_ADDRESS',
  'GOOGLE_MAPS',
  'WEBSITE',
  'INSTAGRAM',
  'EVENT_VENUE',
  'LOCALITY',
] as const;
export type LocationSource = (typeof LOCATION_SOURCES)[number];

/** What the research centre is, said plainly beside it on every screen. */
export const CENTRE_KINDS = ['PERMANENT', 'VERIFIED_VENUE', 'HISTORICAL_EVENT', 'APPROXIMATE'] as const;
export type CentreKind = (typeof CENTRE_KINDS)[number];

/** EXACT is a pin or a full street address; AREA a locality's centre. A city centre is never a location here. */
export const LOCATION_PRECISIONS = ['EXACT', 'AREA'] as const;
export type LocationPrecision = (typeof LOCATION_PRECISIONS)[number];

export const ONBOARDING_STATUSES = ['ONBOARDED', 'IN_PROGRESS', 'NOT_ONBOARDED'] as const;
export type StrategicOnboardingStatus = (typeof ONBOARDING_STATUSES)[number];

export const RESEARCH_STATUSES = ['NEVER', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED'] as const;
export type ResearchStatus = (typeof RESEARCH_STATUSES)[number];

export const JOB_PHASES = ['LOCATE', 'INTERNAL', 'PLAN', 'DISCOVER', 'SYNC', 'ENRICH', 'ROUTE', 'SCORE', 'DONE'] as const;
export type JobPhase = (typeof JOB_PHASES)[number];

/** CRM standing of a target: found now, already a lead, already a partner, or not yet provable. */
export const CRM_STATUSES = ['NEW', 'EXISTING', 'ONBOARDED', 'PENDING'] as const;
export type StrategicCrmStatus = (typeof CRM_STATUSES)[number];

export const EVENT_STATES = ['COMPLETED', 'UPCOMING', 'UNCONFIRMED'] as const;
export type EventState = (typeof EVENT_STATES)[number];

export const STRATEGIC_LIMITS = {
  radiusKm: { min: 0.5, max: 50, default: 5 },
  anchorsPerStart: 10,
  runningPerPerson: 5,
  /** Targets one research keeps from each source, nearest first. */
  targetsPerSource: 100,
  searchesPerJob: 15,
  resultsPerSearch: 8,
  enrichPerJob: 12,
  routesPerCall: 25,
  walkingMaxKm: 6,
  taskAttempts: 2,
  mapNodes: 500,
  shortlist: 200,
} as const;

/** How long a shortlist's name and note can be, in characters. */
export const STRATEGIC_SHORTLIST = { name: 120, note: 1000 } as const;

export const SCHEDULE_DAYS = [7, 14, 30, 90] as const;

/** Everyone who may read every anchor, start research and open contacts. */
export const STRATEGIC_RW: readonly string[] = ['SUPER_ADMIN', 'ONBOARDING_MANAGER', 'CRM_MANAGER'];
/** Adds the city admin, who reads their own city only and never a contact. */
export const STRATEGIC_READ: readonly string[] = [...STRATEGIC_RW, 'CITY_ADMIN'];

export const STRATEGIC_FLAG = 'strategic_onboarding';
export const STRATEGIC_CRM_FLAG = 'strategic_crm_sync';
/** The AI-powered search for new leads. Managed apart from nearby mapping, which never uses it. */
export const DISCOVERY_FLAG = 'external_lead_discovery';

/** The weights a fresh install scores compatibility with; admins change them in the settings. */
export const DEFAULT_WEIGHTS = { category: 25, proximity: 20, events: 20, pricing: 15, capacity: 10, contact: 10 } as const;
export type CompatibilityFactor = keyof typeof DEFAULT_WEIGHTS;
export const COMPATIBILITY_FACTORS = Object.keys(DEFAULT_WEIGHTS) as CompatibilityFactor[];
export type CompatibilityWeights = Record<CompatibilityFactor, number>;

/** Bumped when the rules themselves change; a stored score names the rules and weights it was made with. */
export const COMPATIBILITY_RULES_VERSION = 1;
