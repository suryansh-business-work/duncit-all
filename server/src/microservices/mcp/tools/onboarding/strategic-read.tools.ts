import { parse } from 'graphql';
import { z } from 'zod';
import { CRM_STATUSES } from '@modules/crm/strategic/strategic.constants';
import { candidateSchema, DATA_RULE, defined, runCrm } from '../crm/lead-tools.shared';
import { defineTool } from '../define';
import {
  ENTITY_FIELDS,
  ENTITY_LINE,
  EVIDENCE_FIELDS,
  READERS,
  RESULT_FIELDS,
  STAFF_ONLY,
  STRATEGIC_LISTING,
  anchorId,
  idOf,
  jobIdArg,
  pageFields,
  targetId,
  typeSchema,
} from './strategic.shared';

/** Reading the strategic network: anchors, results, the map, contacts, scores and duplicates. */

const PAGE = 'total page page_size';

export const ANCHORS = parse(`query McpStrategicAnchors($type: StrategicType!, $query: TableQueryInput) { strategicAnchorsTable(type: $type, query: $query) { ${PAGE} rows { ${ENTITY_FIELDS} } } }`);
export const RESULTS = parse(
  `query McpStrategicResults($anchor_id: ID!, $job_id: ID, $query: TableQueryInput) { strategicResultsTable(anchor_id: $anchor_id, job_id: $job_id, query: $query) { ${PAGE} rows { ${RESULT_FIELDS} } } }`
);
export const MAP = parse(
  `query McpStrategicMap($anchor_id: ID!, $job_id: ID, $query: TableQueryInput) { strategicMapNetwork(anchor_id: $anchor_id, job_id: $job_id, query: $query) { anchor { ${ENTITY_LINE} lat lng centre_kind } nodes { entity { ${ENTITY_LINE} lat lng } distance_km compatibility_score } total unplaced truncated } }`
);
export const CONTACT = parse(
  `query McpStrategicContact($id: ID!) { strategicContact(id: $id) { entity { ${ENTITY_FIELDS} } contacts { name role phone email whatsapp whatsapp_verified source source_url } website instagram_url booking_links last_verified_at } }`
);
export const EVIDENCE = parse(`query McpStrategicEvidence($anchor_id: ID!, $target_id: ID!) { strategicScoreEvidence(anchor_id: $anchor_id, target_id: $target_id) { ${EVIDENCE_FIELDS} } }`);
export const DUPLICATES = parse(
  `query McpStrategicDuplicates($type: StrategicType!, $input: CrmLeadCandidateInput!) { strategicDuplicates(type: $type, input: $input) { lead_type is_duplicate crm_matches { entity_type lead_id lead_name match } queued_candidates { candidate_id name lead_type status } } }`
);

interface Filter {
  field: string;
  op: 'eq' | 'lte' | 'gte';
  value: string;
}

const resultFilters = {
  target: typeSchema.optional().describe('Only hosts, venues or communities.'),
  crm_status: z.enum(CRM_STATUSES).optional().describe('NEW (added by this research), EXISTING (already a lead), ONBOARDED (a partner) or PENDING (not proven).'),
  max_distance_km: z.number().min(0).max(50).optional().describe('Straight-line distance at most this.'),
  min_compatibility_score: z.number().min(0).max(100).optional(),
  min_quality_score: z.number().min(0).max(100).optional(),
};
type ResultFilters = { [K in keyof typeof resultFilters]?: string | number };

/** The tool's plain filters as the table engine's own. */
export function tableFilters({ target, crm_status, max_distance_km, min_compatibility_score, min_quality_score }: ResultFilters): Filter[] {
  const when = (field: string, op: Filter['op'], value: string | number | undefined): Filter[] => (value === undefined ? [] : [{ field, op, value: String(value) }]);
  return [
    ...when('entity_type', 'eq', target),
    ...when('crm_status', 'eq', crm_status),
    ...when('distance_km', 'lte', max_distance_km),
    ...when('compatibility_score', 'gte', min_compatibility_score),
    ...when('quality_score', 'gte', min_quality_score),
  ];
}

export const listAnchorsTool = defineTool({
  name: 'strategic_list_anchors',
  title: 'List strategic anchors',
  description: [
    '[Onboarding · Read-only] The hosts, venues or communities already onboarded (or part way through), to research around: id, name, category, city, where they are and how that was found, onboarding status, last research and how many connections are known.',
    READERS,
    DATA_RULE,
  ].join(' '),
  category: 'onboarding',
  listedOn: STRATEGIC_LISTING,
  schema: z.object({ type: typeSchema, ...pageFields, sort: z.enum(['NAME', 'CITY', 'LAST_RESEARCHED', 'CONNECTIONS']).default('NAME') }).strict(),
  async run(context, { type, search, page, page_size, sort }) {
    const order = {
      NAME: { sort_by: 'name', sort_dir: 'asc' },
      CITY: { sort_by: 'city', sort_dir: 'asc' },
      LAST_RESEARCHED: { sort_by: 'last_researched_at', sort_dir: 'desc' },
      CONNECTIONS: { sort_by: 'connections', sort_dir: 'desc' },
    }[sort];
    return runCrm(context, ANCHORS, { type, query: defined({ search: search || undefined, page, page_size, ...order }) }, 'strategicAnchorsTable');
  },
});

export const researchResultsTool = defineTool({
  name: 'strategic_get_research_results',
  title: 'Get strategic research results',
  description: [
    '[Onboarding · Read-only] What one research found, best match first: each record with its distance (straight line, and walking and driving where the routing provider gave them), past events, pricing, capacity, quality score, compatibility with its breakdown, CRM status and a link to its CRM lead.',
    'A null figure means no source stated it. Can be read while the research is still running.',
    READERS,
    DATA_RULE,
  ].join(' '),
  category: 'onboarding',
  listedOn: STRATEGIC_LISTING,
  schema: z.object({ anchor_id: anchorId, job_id: jobIdArg, ...resultFilters, ...pageFields }).strict(),
  async run(context, { anchor_id, job_id, search, page, page_size, ...filters }) {
    const query = defined({ search: search || undefined, page, page_size, filters: tableFilters(filters) });
    return runCrm(context, RESULTS, { anchor_id, job_id, query }, 'strategicResultsTable');
  },
});

export const nearbyPartnersTool = defineTool({
  name: 'strategic_get_nearby_partners',
  title: 'Get nearby onboarded partners',
  description: [
    '[Onboarding · Read-only] The hosts, venues and communities already onboarded with Duncit that are known to be near a record, nearest first, with distance and compatibility. It reads connections already found and starts no research.',
    READERS,
  ].join(' '),
  category: 'onboarding',
  listedOn: STRATEGIC_LISTING,
  schema: z.object({ anchor_id: anchorId, target: resultFilters.target, max_distance_km: resultFilters.max_distance_km, ...pageFields }).strict(),
  async run(context, { anchor_id, search, page, page_size, ...filters }) {
    const query = defined({ search: search || undefined, page, page_size, sort_by: 'distance_km', sort_dir: 'asc', filters: tableFilters({ ...filters, crm_status: 'ONBOARDED' }) });
    return runCrm(context, RESULTS, { anchor_id, query }, 'strategicResultsTable');
  },
});

export const connectionsTool = defineTool({
  name: 'strategic_get_connections',
  title: 'Get strategic connections',
  description: [
    '[Onboarding · Read-only] Every connection known for a record from all researches, whoever started them: partners, CRM leads and records still pending, best match first. Connections are stored once, so a record found around A also shows A.',
    READERS,
    DATA_RULE,
  ].join(' '),
  category: 'onboarding',
  listedOn: STRATEGIC_LISTING,
  schema: z.object({ anchor_id: anchorId, ...resultFilters, ...pageFields }).strict(),
  async run(context, { anchor_id, search, page, page_size, ...filters }) {
    const query = defined({ search: search || undefined, page, page_size, filters: tableFilters(filters) });
    return runCrm(context, RESULTS, { anchor_id, query }, 'strategicResultsTable');
  },
});

export const mapNetworkTool = defineTool({
  name: 'strategic_get_map_network',
  title: 'Get the strategic map',
  description: [
    '[Onboarding · Read-only] The anchor and everything connected to it with coordinates, straight-line distance and compatibility: what the map draws. unplaced counts matches with no known place, truncated says more matched than are returned.',
    READERS,
  ].join(' '),
  category: 'onboarding',
  listedOn: STRATEGIC_LISTING,
  schema: z.object({ anchor_id: anchorId, job_id: jobIdArg.optional(), ...resultFilters }).strict(),
  async run(context, { anchor_id, job_id, ...filters }) {
    return runCrm(context, MAP, defined({ anchor_id, job_id, query: { filters: tableFilters(filters) } }), 'strategicMapNetwork');
  },
});

export const partnerContactTool = defineTool({
  name: 'strategic_get_partner_contact',
  title: 'Get a strategic contact',
  description: [
    '[Onboarding · Read-only] The contact details of one record: people, phones, emails, WhatsApp, website, Instagram and booking links, each with where it came from. Every call is written to the audit log with your name.',
    'Open it only for a record the user asked about, and never call, message or email anybody because of it.',
    STAFF_ONLY,
    DATA_RULE,
  ].join(' '),
  category: 'onboarding',
  listedOn: STRATEGIC_LISTING,
  schema: z.object({ id: idOf('The entity id, from any strategic_* list.') }).strict(),
  run: (context, args) => runCrm(context, CONTACT, args, 'strategicContact'),
});

export const scoreEvidenceTool = defineTool({
  name: 'strategic_get_score_evidence',
  title: 'Get strategic score evidence',
  description: [
    '[Onboarding · Read-only] Why two records score as they do: the compatibility breakdown both ways (forward: how the target suits the anchor; backward: the reverse), with the factors nothing proved marked verified false, and every fact read about the target with its quote and source page.',
    'The published Lead Quality Score of a CRM lead is explained by get_lead_quality_details.',
    READERS,
    DATA_RULE,
  ].join(' '),
  category: 'onboarding',
  listedOn: STRATEGIC_LISTING,
  schema: z.object({ anchor_id: anchorId, target_id: targetId }).strict(),
  run: (context, args) => runCrm(context, EVIDENCE, args, 'strategicScoreEvidence'),
});

export const checkDuplicatesTool = defineTool({
  name: 'strategic_check_duplicates',
  title: 'Check strategic duplicates',
  description: [
    '[Onboarding · Read-only] Whether a host, venue or community is already a CRM lead or waiting in the research queue, by phone, email, website and Instagram. Nothing is saved.',
    STAFF_ONLY,
  ].join(' '),
  category: 'onboarding',
  listedOn: STRATEGIC_LISTING,
  schema: candidateSchema.pick({ name: true, city: true, area: true, address: true, phones: true, emails: true, website: true, instagram: true }).extend({ type: typeSchema }).strict(),
  run: (context, { type, ...input }) => runCrm(context, DUPLICATES, { type, input: defined(input) }, 'strategicDuplicates'),
});

export const STRATEGIC_READ_TOOLS = [
  listAnchorsTool,
  researchResultsTool,
  nearbyPartnersTool,
  connectionsTool,
  mapNetworkTool,
  partnerContactTool,
  scoreEvidenceTool,
  checkDuplicatesTool,
];
