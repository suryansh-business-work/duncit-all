import { parse } from 'graphql';
import { z } from 'zod';
import { STRATEGIC_SHORTLIST } from '@modules/crm/strategic/strategic.constants';
import { MAP_LIMITS, NEARBY_TYPES } from '@modules/crm/strategicMap/strategicMap.constants';
import { READINESS_LEVELS } from '@modules/crm/strategicMap/strategicMap.readiness';
import { ToolInputError } from '../../execute/validate';
import { DATA_RULE, defined, leadTypeSchema, runCrm } from '../crm/lead-tools.shared';
import { defineTool } from '../define';
import type { ToolContext } from '../tool.types';
import { storeDownload } from '../uploads/download-file.store';
import { idOf, pageFields, READERS, STAFF_ONLY, STRATEGIC_LISTING, typeSchema } from './strategic.shared';

/**
 * Strategic Nearby Mapping: who Duncit already has around one record. CRM,
 * onboarded partners and Google Maps only; no AI provider is needed and no lead
 * is ever added.
 */

const RECORD = 'id entity_type name category city area onboarding_status partner_id partner_url crm_lead_id crm_url quality_score';
const CENTRE = 'key group source label address city uses last_used_at source_url is_private lat lng precision selected';
const FACTORS = 'breakdown { factor points max reason detail verified } rules_version';
const ROUTES = 'driving { distance_km minutes } walking { distance_km minutes }';
const MATCH = `record_id entity_type name category city area address lat lng location_precision directions_url distance_km distance_approximate ${ROUTES} quality_score compatibility_score ${FACTORS} onboarding_status crm_status assigned_to last_activity_at next_follow_up_at in_progress crm_lead_id crm_url partner_id partner_url other_leads has_contact`;
const MAP = `anchor { ${RECORD} } status location_verified centre { ${CENTRE} } radius_km types category_ids total hosts venues creators communities in_progress crm_statuses categories truncated refreshed_at refreshed_by next_refresh_at area { level levels hosts venues host_leads venue_leads users booked_users selected_users city_only_users city_only_city target_hosts target_venues target_users counted_at }`;
const AREA_USER = 'id name username city area booked selected bookings last_booked_at';
const ANCHOR = `record { ${RECORD} } status location_verified centre_label radius_km total level users refreshed_at`;
const PAGE = 'total page page_size';

export const NEARBY_OF_LEAD = parse('query McpNearbyOfLead($lead_type: CrmEntityType!, $lead_id: ID!) { strategicNearbyForLead(lead_type: $lead_type, lead_id: $lead_id) { anchor { id } } }');
export const NEARBY_MAP = parse(`query McpNearbyMap($anchor_id: ID!) { strategicNearbyMap(anchor_id: $anchor_id) { ${MAP} } }`);
export const NEARBY_MATCHES = parse(`query McpNearbyMatches($anchor_id: ID!, $query: TableQueryInput) { strategicNearbyMatchesTable(anchor_id: $anchor_id, query: $query) { ${PAGE} rows { ${MATCH} } } }`);
export const NEARBY_CENTRES = parse(
  `query McpNearbyCentres($anchor_id: ID!, $refresh: Boolean) { strategicNearbyCentres(anchor_id: $anchor_id, refresh: $refresh) { anchor { ${RECORD} } options { ${CENTRE} } instagram { handle status message } } }`
);
export const NEARBY_SCORE = parse(
  `query McpNearbyScore($anchor_id: ID!, $record_id: ID!) { strategicNearbyScore(anchor_id: $anchor_id, record_id: $record_id) { anchor { ${RECORD} } record { ${RECORD} } distance_km distance_approximate inside_radius score ${FACTORS} } }`
);
export const NEARBY_ANCHORS = parse(`query McpNearbyAnchors($type: StrategicType!, $query: TableQueryInput) { strategicNearbyAnchorsTable(type: $type, query: $query) { ${PAGE} rows { ${ANCHOR} } } }`);
export const NEARBY_AREA_USERS = parse(`query McpNearbyAreaUsers($anchor_id: ID!, $query: TableQueryInput) { strategicNearbyAreaUsersTable(anchor_id: $anchor_id, query: $query) { ${PAGE} rows { ${AREA_USER} } } }`);
export const NEARBY_EXPORT = parse(
  'query McpNearbyExport($anchor_id: ID!, $query: TableQueryInput, $format: StrategicExportFormat!) { strategicNearbyExport(anchor_id: $anchor_id, query: $query, format: $format) { filename mime_type base64 count total } }'
);
export const NEARBY_RESOLVE = parse(`mutation McpNearbyResolve($anchor_id: ID!, $centre_key: ID) { resolveStrategicNearbyCentre(anchor_id: $anchor_id, centre_key: $centre_key) { resolved centre { ${CENTRE} } } }`);
export const NEARBY_FIND = parse(`mutation McpNearbyFind($input: StrategicNearbyInput!) { findStrategicNearby(input: $input) { ${MAP} } }`);
export const NEARBY_REFRESH = parse(`mutation McpNearbyRefresh($anchor_id: ID!) { refreshStrategicNearby(anchor_id: $anchor_id) { ${MAP} } }`);
export const NEARBY_MEASURE = parse(`mutation McpNearbyMeasure($anchor_id: ID!, $record_ids: [ID!]!) { measureStrategicNearby(anchor_id: $anchor_id, record_ids: $record_ids) { matches { record_id name distance_km distance_approximate ${ROUTES} } notes } }`);
export const NEARBY_SHORTLIST = parse(`mutation McpNearbyShortlist($input: StrategicNearbyShortlistInput!) { saveStrategicNearbyShortlist(input: $input) { id name anchor_id note created_by created_at records { ${RECORD} } } }`);

/** Around whom: a Strategic record, or the CRM lead it is. */
const around = {
  anchor_id: idOf('The record to look around: an id from strategic_list_anchors, or a record_id from a nearby list. Give this, or lead_type with lead_id.').optional(),
  lead_type: leadTypeSchema.optional(),
  lead_id: idOf('A CRM lead to look around, with its lead_type, instead of anchor_id.').optional(),
};
interface Around {
  anchor_id?: string;
  lead_type?: string;
  lead_id?: string;
}

async function anchorOf(context: ToolContext, { anchor_id, lead_type, lead_id }: Around): Promise<string> {
  const isLead = lead_type !== undefined && lead_id !== undefined;
  if (anchor_id && !lead_type && !lead_id) return anchor_id;
  if (anchor_id || !isLead) throw new ToolInputError('INVALID_ARGUMENTS', 'Give either anchor_id, or lead_type and lead_id together.');
  return (await runCrm<{ anchor: { id: string } }>(context, NEARBY_OF_LEAD, { lead_type, lead_id }, 'strategicNearbyForLead')).anchor.id;
}

const nearbyType = z.enum(NEARBY_TYPES);
const recordId = idOf('A record_id from strategic_get_mapping_results, or any Strategic record id.');

const matchFilters = {
  lead_type_filter: nearbyType.optional().describe('Only hosts, venues, creators or communities.'),
  category: z.string().trim().min(1).max(80).optional().describe('Only this category, as written in the list (see categories).'),
  min_quality_score: z.number().min(0).max(100).optional().describe('The published CRM Lead Quality Score is at least this.'),
  crm_status: z.string().trim().min(1).max(60).optional().describe('Only leads in this CRM stage, as written in the list (see crm_statuses).'),
  onboarding_status: z.enum(['ONBOARDED', 'IN_PROGRESS', 'NOT_ONBOARDED']).optional(),
  in_progress: z.boolean().optional().describe('true: only leads somebody is working on now. false: only the others.'),
  max_distance_km: z.number().min(0).max(MAP_LIMITS.radiusKm.max).optional().describe('Straight line from the centre at most this.'),
};
type MatchFilters = { [K in keyof typeof matchFilters]?: z.infer<(typeof matchFilters)[K]> };
interface Filter {
  field: string;
  op: string;
  value?: string;
}

/** The tool's plain filters as the table engine's own. */
export function nearbyFilters(filters: MatchFilters): Filter[] {
  const when = (field: string, op: string, value: string | number | undefined): Filter[] => (value === undefined ? [] : [{ field, op, value: String(value) }]);
  return [
    ...when('entity_type', 'eq', filters.lead_type_filter),
    ...when('category', 'eq', filters.category),
    ...when('quality_score', 'gte', filters.min_quality_score),
    ...when('crm_status', 'eq', filters.crm_status),
    ...when('onboarding_status', 'eq', filters.onboarding_status),
    ...(filters.in_progress === undefined ? [] : [{ field: 'in_progress', op: filters.in_progress ? 'is_true' : 'is_false' }]),
    ...when('distance_km', 'lte', filters.max_distance_km),
  ];
}

const shared = { category: 'onboarding', listedOn: STRATEGIC_LISTING } as const;
const write = { ...shared, risk: 'WRITE' } as const;
/** Asks Google Maps where a place is, or how far. */
const maps = { ...write, outward: true } as const;

const NO_AI = 'CRM, onboarded partners and Google Maps only: no AI, no web search, and no CRM lead is ever added.';
const STRAIGHT = 'distance_km is a straight line; driving and walking are routes from Google and null until measured.';

export const resolveCentreTool = defineTool({
  ...maps,
  name: 'strategic_resolve_mapping_centre',
  title: 'Resolve a mapping centre',
  description: [
    '[Onboarding · Writes data] Every address a nearby list can be measured from (onboarding address, past event venues, CRM lead, and the addresses their own Instagram posts name), and where the chosen one is. Without centre_key the first that can be placed is resolved.',
    'resolved false means "Location verification required": tell the user, and never supply an address yourself. Show the options and let the user pick one; pass its key to strategic_find_nearby_records.',
    'Addresses can be private, so every call is written to the audit log.',
    STAFF_ONLY,
    DATA_RULE,
  ].join(' '),
  schema: z
    .object({
      ...around,
      centre_key: z.string().trim().min(1).max(80).optional().describe('The key of one option.'),
      refresh_instagram: z.boolean().default(false).describe('Read Instagram again instead of what was read before.'),
    })
    .strict(),
  async run(context, { centre_key, refresh_instagram, ...who }) {
    const anchor_id = await anchorOf(context, who);
    const centres = await runCrm<Record<string, unknown>>(context, NEARBY_CENTRES, { anchor_id, refresh: refresh_instagram }, 'strategicNearbyCentres');
    const answer = await runCrm<Record<string, unknown>>(context, NEARBY_RESOLVE, defined({ anchor_id, centre_key }), 'resolveStrategicNearbyCentre');
    return { ...centres, ...answer };
  },
});

export const findNearbyTool = defineTool({
  ...maps,
  name: 'strategic_find_nearby_records',
  title: 'Find nearby CRM records',
  description: [
    `[Onboarding · Writes data] Finds the CRM leads and onboarded partners inside a radius of one record, each business once, scores them by fixed rules and keeps the list. ${NO_AI}`,
    'Left out, the centre, radius, types and categories stay as the list used them last. Doing it again updates the same list. Answers with the list; read its rows with strategic_get_mapping_results.',
    STAFF_ONLY,
  ].join(' '),
  schema: z
    .object({
      ...around,
      centre_key: z.string().trim().min(1).max(80).optional().describe('The address to measure from: a key from strategic_resolve_mapping_centre.'),
      radius_km: z.number().min(MAP_LIMITS.radiusKm.min).max(MAP_LIMITS.radiusKm.max).optional().describe(`${MAP_LIMITS.radiusKm.min} to ${MAP_LIMITS.radiusKm.max} km; ${MAP_LIMITS.radiusKm.default} for a new list unless the settings say otherwise.`),
      types: z.array(nearbyType).min(1).max(NEARBY_TYPES.length).optional().describe('Who to look for.'),
      category_ids: z.array(idOf('A Duncit category id.')).max(MAP_LIMITS.categories).optional().describe('Only these categories.'),
    })
    .strict(),
  async run(context, { anchor_id, lead_type, lead_id, ...request }) {
    const id = await anchorOf(context, { anchor_id, lead_type, lead_id });
    return runCrm(context, NEARBY_FIND, { input: defined({ anchor_id: id, ...request }) }, 'findStrategicNearby');
  },
});

export const mappingResultsTool = defineTool({
  ...shared,
  name: 'strategic_get_mapping_results',
  title: 'Get mapping results',
  description: [
    '[Onboarding · Read-only] One nearby list as it stands: its centre, radius, counts and when it was made, and its rows with distance, CRM status as it is now, who is on the lead, whether somebody is working on it (in_progress), quality score, rule-based compatibility with its reasons, and the CRM link.',
    `status NEVER means nobody made it yet: use strategic_find_nearby_records. ${STRAIGHT}`,
    'list.area is the zone readiness: level 1 to 12, decided by the weakest of onboarded hosts, onboarded venues and members against their targets; null until counted. The portal opens a venue on its hosts and a host on its venues: pass lead_type_filter the same way unless the user asks for everybody.',
    READERS,
    DATA_RULE,
  ].join(' '),
  schema: z.object({ ...around, ...matchFilters, ...pageFields, sort: z.enum(['COMPATIBILITY', 'DISTANCE', 'QUALITY']).default('COMPATIBILITY') }).strict(),
  async run(context, { anchor_id, lead_type, lead_id, search, page, page_size, sort, ...filters }) {
    const id = await anchorOf(context, { anchor_id, lead_type, lead_id });
    const order = {
      COMPATIBILITY: { sort_by: 'compatibility_score', sort_dir: 'desc' },
      DISTANCE: { sort_by: 'distance_km', sort_dir: 'asc' },
      QUALITY: { sort_by: 'quality_score', sort_dir: 'desc' },
    }[sort];
    const query = defined({ search: search || undefined, page, page_size, ...order, filters: nearbyFilters(filters) });
    const [list, matches] = await Promise.all([
      runCrm<Record<string, unknown>>(context, NEARBY_MAP, { anchor_id: id }, 'strategicNearbyMap'),
      runCrm<Record<string, unknown>>(context, NEARBY_MATCHES, { anchor_id: id, query }, 'strategicNearbyMatchesTable'),
    ]);
    return { list, matches };
  },
});

export const zoneReadinessTool = defineTool({
  ...shared,
  name: 'strategic_list_zone_readiness',
  title: 'List zone readiness',
  description: [
    '[Onboarding · Read-only] Onboarded hosts, venues or communities with how ready the zone around each one is: level 1 to 12 and the members counted in it, best first unless sorted otherwise. 1 to 4 is short supply, 5 to 8 partly ready, 9 to 12 ready; 12 means hosts, venues and members all meet their targets.',
    'level and users are null until a list made since the benchmark has counted the zone: say so, never guess one.',
    READERS,
    DATA_RULE,
  ].join(' '),
  schema: z.object({ type: typeSchema, ...pageFields, sort: z.enum(['READINESS', 'USERS', 'NAME']).default('READINESS'), min_level: z.number().int().min(1).max(READINESS_LEVELS).optional() }).strict(),
  async run(context, { type, search, page, page_size, sort, min_level }) {
    const order = { READINESS: { sort_by: 'level', sort_dir: 'desc' }, USERS: { sort_by: 'users', sort_dir: 'desc' }, NAME: { sort_by: 'name', sort_dir: 'asc' } }[sort];
    const filters = min_level === undefined ? [] : [{ field: 'level', op: 'gte', value: String(min_level) }];
    const query = defined({ search: search || undefined, page, page_size, ...order, filters });
    return runCrm(context, NEARBY_ANCHORS, { type, query }, 'strategicNearbyAnchorsTable');
  },
});

export const areaUsersTool = defineTool({
  ...shared,
  name: 'strategic_get_area_users',
  title: 'Get the members of a zone',
  description: [
    '[Onboarding · Read-only] The members counted in the zone of a nearby list: who booked a pod held inside the radius (booked, bookings, last_booked_at) and who picked an area inside it in the app (selected). No phone or email is returned.',
    'These are people: every call is written to the audit log, so open it only when the user asks who they are. The count alone is in area.users of strategic_get_mapping_results. Being on this list is never permission to message anybody.',
    STAFF_ONLY,
    DATA_RULE,
  ].join(' '),
  schema: z
    .object({ ...around, ...pageFields, booked: z.boolean().optional().describe('true: only members who booked inside the radius.'), selected: z.boolean().optional().describe('true: only members who picked an area inside it.') })
    .strict(),
  async run(context, { anchor_id, lead_type, lead_id, search, page, page_size, ...only }) {
    const id = await anchorOf(context, { anchor_id, lead_type, lead_id });
    const filters = Object.entries(only).map(([field, value]) => ({ field, op: value ? 'is_true' : 'is_false' }));
    const query = defined({ search: search || undefined, page, page_size, filters });
    return runCrm(context, NEARBY_AREA_USERS, { anchor_id: id, query }, 'strategicNearbyAreaUsersTable');
  },
});

export const calculateDistanceTool = defineTool({
  ...maps,
  name: 'strategic_calculate_distance',
  title: 'Calculate distance',
  description: [
    `[Onboarding · Writes data] Driving and walking distance and time from a list's centre to up to ${MAP_LIMITS.routes} of its rows, from Google Routes, beside the straight line. Kept for 30 days. notes says why a route is missing; a missing route is never replaced by the straight line.`,
    'Always say which of the three a distance is.',
    STAFF_ONLY,
  ].join(' '),
  schema: z.object({ ...around, record_ids: z.array(recordId).min(1).max(MAP_LIMITS.routes) }).strict(),
  async run(context, { record_ids, ...who }) {
    return runCrm(context, NEARBY_MEASURE, { anchor_id: await anchorOf(context, who), record_ids }, 'measureStrategicNearby');
  },
});

export const ruleCompatibilityTool = defineTool({
  ...shared,
  name: 'strategic_calculate_rule_compatibility',
  title: 'Calculate rule-based compatibility',
  description: [
    '[Onboarding · Read-only] How well one record suits the centre of a list, out of 100, by fixed rules: category, distance, quality score, past events, capacity, onboarding and CRM status, each with its points and reason. The same facts always give the same score; no AI takes part. Nothing is saved.',
    READERS,
  ].join(' '),
  schema: z.object({ ...around, record_id: recordId }).strict(),
  async run(context, { record_id, ...who }) {
    return runCrm(context, NEARBY_SCORE, { anchor_id: await anchorOf(context, who), record_id }, 'strategicNearbyScore');
  },
});

export const saveNearbyShortlistTool = defineTool({
  ...write,
  name: 'strategic_save_shortlist',
  title: 'Save a strategic shortlist',
  description: [
    '[Onboarding · Writes data] Keeps chosen rows of a nearby list as a named shortlist, or with id replaces one that exists. Only records the user picked.',
    STAFF_ONLY,
  ].join(' '),
  schema: z
    .object({
      ...around,
      id: idOf('A shortlist to replace. Left out, a new one is made.').optional(),
      name: z.string().trim().min(1).max(STRATEGIC_SHORTLIST.name),
      record_ids: z.array(recordId).min(1).max(MAP_LIMITS.shortlist),
      note: z.string().trim().max(STRATEGIC_SHORTLIST.note).optional(),
    })
    .strict(),
  async run(context, { anchor_id, lead_type, lead_id, ...input }) {
    const id = await anchorOf(context, { anchor_id, lead_type, lead_id });
    return runCrm(context, NEARBY_SHORTLIST, { input: defined({ ...input, anchor_id: id }) }, 'saveStrategicNearbyShortlist');
  },
});

export const refreshMappingTool = defineTool({
  ...maps,
  name: 'strategic_refresh_mapping',
  title: 'Refresh a mapping',
  description: [`[Onboarding · Writes data] Makes a nearby list again from the CRM as it is now, with the same centre, radius and filters. Nothing is ever doubled. ${NO_AI}`, STAFF_ONLY].join(' '),
  schema: z.object(around).strict(),
  async run(context, who) {
    return runCrm(context, NEARBY_REFRESH, { anchor_id: await anchorOf(context, who) }, 'refreshStrategicNearby');
  },
});

interface ExportAnswer {
  filename: string;
  mime_type: string;
  base64: string;
  count: number;
  total: number;
}

export const exportMappingTool = defineTool({
  ...shared,
  name: 'strategic_export_mapping',
  title: 'Export a mapping report',
  description: [
    '[Onboarding · Read-only] A nearby list as a PDF (with its map) or Excel file, with the same filters as strategic_get_mapping_results. The answer is a private link that saves the file for 10 minutes, with how many of the matching rows it holds.',
    'It contains contact details, so each export is written to the audit log: give the link only to the user who asked.',
    STAFF_ONLY,
    DATA_RULE,
  ].join(' '),
  schema: z.object({ ...around, ...matchFilters, format: z.enum(['PDF', 'XLSX']).default('PDF') }).strict(),
  async run(context, { anchor_id, lead_type, lead_id, format, ...filters }) {
    const id = await anchorOf(context, { anchor_id, lead_type, lead_id });
    const file = await runCrm<ExportAnswer>(context, NEARBY_EXPORT, { anchor_id: id, format, query: { filters: nearbyFilters(filters) } }, 'strategicNearbyExport');
    const stored = await storeDownload({ fileName: file.filename, mime: file.mime_type, base64: file.base64 });
    return { summary: `${stored.file_name} is ready: the link saves it until ${stored.expires_at}.`, count: file.count, total: file.total, ...stored };
  },
});

export const STRATEGIC_NEARBY_TOOLS = [
  resolveCentreTool,
  findNearbyTool,
  mappingResultsTool,
  zoneReadinessTool,
  areaUsersTool,
  calculateDistanceTool,
  ruleCompatibilityTool,
  saveNearbyShortlistTool,
  refreshMappingTool,
  exportMappingTool,
];
