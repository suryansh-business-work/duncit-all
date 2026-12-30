import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import type { RecordType } from '@modules/crm/strategic/strategic.constants';

/**
 * Strategic Nearby Mapping: who Duncit already knows around one host, venue,
 * creator, community or seller. It reads the CRM and the onboarded partners,
 * places them with Google Maps and measures with plain geometry. No AI, no web
 * search, and it never adds a lead: anything that does belongs to External Lead
 * Discovery (crm/strategic).
 */

/** Who a mapping looks for. A seller can be the centre of one, never a result. */
export const NEARBY_TYPES = ['HOST', 'VENUE', 'CREATOR', 'COMMUNITY'] as const satisfies readonly RecordType[];
export type NearbyType = (typeof NEARBY_TYPES)[number];

export const TYPE_OF_LEAD: Readonly<Record<CrmLeadEntityType, RecordType>> = {
  HOST_LEAD: 'HOST',
  VENUE_LEAD: 'VENUE',
  CREATOR_LEAD: 'CREATOR',
  COMMUNITY_LEAD: 'COMMUNITY',
  ECOMM_LEAD: 'ECOMM',
};

/** Where an address on offer comes from: the four groups the picker shows. */
export const CENTRE_GROUPS = ['ONBOARDING', 'EVENT', 'CRM', 'INSTAGRAM'] as const;
export type CentreGroup = (typeof CENTRE_GROUPS)[number];

export const CENTRE_SOURCES = ['REGISTERED_ADDRESS', 'EVENT_VENUE', 'CRM_PIN', 'CRM_ADDRESS', 'CRM_AREA', 'INSTAGRAM_BIO', 'INSTAGRAM_POST'] as const;
export type CentreSource = (typeof CENTRE_SOURCES)[number];

/** NEVER: not mapped yet. UNRESOLVED: no address could be placed, so there is nothing to measure from. */
export const MAP_STATUSES = ['NEVER', 'READY', 'UNRESOLVED'] as const;
export type MapStatus = (typeof MAP_STATUSES)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

export const MAP_LIMITS = {
  radiusKm: { min: 0.5, max: 50, default: 5 },
  /** Records of one type read from the map for one mapping, nearest first. */
  perType: 300,
  categories: 20,
  /** Typed addresses sent to Google in one mapping; the rest wait for the next. */
  addressesPerRun: 25,
  instagramPosts: 25,
  instagramAddresses: 12,
  /** Destinations in one Google Routes request. */
  routes: 25,
  pins: 1200,
  shortlist: 200,
  exportRows: 500,
  pdfBytes: 5 * 1024 * 1024,
  pdfPages: 60,
  /** Instagram accounts looked up from one file. */
  pdfHandles: 40,
  pdfUnmatched: 50,
  everyDays: { min: 1, max: 90, default: 2 },
  runTime: '06:00',
  mapsPerTick: 10,
  /** Google allows a coordinate to be kept for 30 days. */
  geocodeDays: 30,
  /** A city whose centre is this far beyond the radius can still have an area inside it. */
  cityReachKm: 60,
  /** What a zone needs to count as fully ready, until the settings say otherwise. */
  targets: { hosts: 3, venues: 3, users: 100 },
  target: { min: 1, max: 100_000 },
  routeMs: 30 * DAY_MS,
  readdressMs: 30 * DAY_MS,
  lockMs: 5 * 60 * 1000,
  /** A log this recent counts as somebody working on the lead. */
  activeDays: 14,
} as const;
