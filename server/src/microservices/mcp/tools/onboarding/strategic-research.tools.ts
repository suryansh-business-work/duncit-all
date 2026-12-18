import { parse } from 'graphql';
import { z } from 'zod';
import { SCHEDULE_DAYS, STRATEGIC_LIMITS } from '@modules/crm/strategic/strategic.constants';
import { DATA_RULE, defined, runCrm } from '../crm/lead-tools.shared';
import { defineTool } from '../define';
import { storeDownload } from '../uploads/download-file.store';
import {
  ENTITY_FIELDS,
  EVIDENCE_FIELDS,
  JOB_FIELDS,
  READERS,
  STAFF_ONLY,
  STRATEGIC_LISTING,
  anchorId,
  idOf,
  jobIdArg,
  researchFields,
  targetId,
} from './strategic.shared';

/** Running strategic research and acting on it: start, follow, stop, repeat, score, sync with the CRM, export. */

export const RESOLVE = parse(`mutation McpStrategicLocation($id: ID!, $refresh: Boolean) { resolveStrategicLocation(id: $id, refresh: $refresh) { resolved notes entity { ${ENTITY_FIELDS} } } }`);
export const START = parse(`mutation McpStrategicStart($anchor_ids: [ID!]!, $input: StrategicResearchInput!) { startStrategicResearch(anchor_ids: $anchor_ids, input: $input) { ${JOB_FIELDS} } }`);
export const STATUS = parse(`query McpStrategicStatus($id: ID!) { strategicResearchJob(id: $id) { ${JOB_FIELDS} } }`);
export const CANCEL = parse(`mutation McpStrategicCancel($id: ID!) { cancelStrategicResearch(id: $id) { ${JOB_FIELDS} } }`);
export const RETRY = parse(`mutation McpStrategicRetry($id: ID!) { retryStrategicResearch(id: $id) { ${JOB_FIELDS} } }`);
export const REFRESH = parse(`mutation McpStrategicRefresh($anchor_id: ID!, $target_id: ID) { refreshStrategicResearch(anchor_id: $anchor_id, target_id: $target_id) { ${JOB_FIELDS} } }`);
export const SCHEDULE = parse(
  'mutation McpStrategicSchedule($anchor_id: ID!, $every_days: Int!, $input: StrategicResearchInput!) { scheduleStrategicResearch(anchor_id: $anchor_id, every_days: $every_days, input: $input) { id anchor_id anchor_name every_days next_run_at last_job_id last_error created_by } }'
);
export const CALCULATE = parse(`mutation McpStrategicCalculate($anchor_id: ID!, $target_id: ID!) { calculateStrategicCompatibility(anchor_id: $anchor_id, target_id: $target_id) { ${EVIDENCE_FIELDS} } }`);
export const SYNC = parse(`mutation McpStrategicSync($id: ID!) { syncStrategicCrm(id: $id) { outcome message entity { ${ENTITY_FIELDS} } } }`);
export const EXPORT = parse(
  'query McpStrategicExport($anchor_id: ID!, $job_id: ID, $format: StrategicExportFormat!) { strategicExport(anchor_id: $anchor_id, job_id: $job_id, format: $format) { filename mime_type base64 count total } }'
);

const shared = { category: 'onboarding', listedOn: STRATEGIC_LISTING } as const;
const write = { ...shared, risk: 'WRITE' } as const;
/** Searches Google and Instagram, or asks Google where a place is. */
const research = { ...write, outward: true } as const;

export const resolveLocationTool = defineTool({
  ...research,
  name: 'strategic_resolve_location',
  title: 'Resolve a strategic location',
  description: [
    '[Onboarding · Writes data] Finds where a record is and saves it, trying in order: verified business coordinates, the onboarded address, the CRM address, its own Google Maps listing, its website, Instagram, and the venue of a past event. The answer says which source gave the place, how exact it is, and what each source answered.',
    'When resolved is false nothing was found: ask the team to add an address to the record. Never supply one yourself.',
    STAFF_ONLY,
  ].join(' '),
  schema: z.object({ id: idOf('The entity id.'), refresh: z.boolean().default(false).describe('Look again even when a recent answer exists.') }).strict(),
  run: (context, args) => runCrm(context, RESOLVE, args, 'resolveStrategicLocation'),
});

export const startResearchTool = defineTool({
  ...research,
  name: 'strategic_start_research',
  title: 'Start strategic research',
  description: [
    '[Onboarding · Writes data] Starts AI research around one or more anchors and answers at once with a research per anchor; it runs on the server for several minutes. It looks through onboarded partners, the CRM, Google Maps, Instagram and websites, scores what it finds, adds qualified new records to the CRM and fills proven blanks on existing leads.',
    'Follow it with strategic_get_research_status. An anchor already being researched answers with that research instead of a second one.',
    STAFF_ONLY,
  ].join(' '),
  schema: z
    .object({
      anchor_ids: z.array(anchorId).min(1).max(STRATEGIC_LIMITS.anchorsPerStart).describe(`1 to ${STRATEGIC_LIMITS.anchorsPerStart} anchor ids from strategic_list_anchors.`),
      ...researchFields,
    })
    .strict(),
  run: (context, { anchor_ids, ...input }) => runCrm(context, START, { anchor_ids, input: defined(input) }, 'startStrategicResearch'),
});

export const researchStatusTool = defineTool({
  ...shared,
  name: 'strategic_get_research_status',
  title: 'Get strategic research status',
  description: [
    '[Onboarding · Read-only] How far a research is: status, phase, progress 0 to 100, minutes left, what was found, checked, matched as duplicate and added to the CRM, the sources that refused (notes), and the AI tokens and cost. Wait a minute between reads.',
    READERS,
  ].join(' '),
  schema: z.object({ job_id: jobIdArg }).strict(),
  run: (context, { job_id }) => runCrm(context, STATUS, { id: job_id }, 'strategicResearchJob'),
});

export const calculateCompatibilityTool = defineTool({
  ...write,
  name: 'strategic_calculate_compatibility',
  title: 'Calculate strategic compatibility',
  description: [
    '[Onboarding · Writes data] Scores one pair of records both ways now, with the published compatibility weights and only proven facts, and saves it on their connection. The two directions differ. It never changes the CRM Lead Quality Score.',
    STAFF_ONLY,
  ].join(' '),
  schema: z.object({ anchor_id: anchorId, target_id: targetId }).strict(),
  run: (context, args) => runCrm(context, CALCULATE, args, 'calculateStrategicCompatibility'),
});

export const syncCrmTool = defineTool({
  ...write,
  confirm: true,
  name: 'strategic_sync_crm',
  title: 'Sync a strategic record to the CRM',
  description: [
    '[Onboarding · Writes data] Confirm with the user first. Puts one record in step with the CRM: an onboarded partner is linked to its lead (or gets one, marked won); any other record is linked to the lead it already is, or added when the published Lead Quality Score qualifies it and nobody in the CRM is the same. Proven facts fill blank fields only.',
    'outcome is CREATED, LINKED, PENDING (not proven or not qualified, with the reason), REVIEW (several leads could be it) or FAILED. Research does this by itself; use it for a record left pending.',
    STAFF_ONLY,
  ].join(' '),
  schema: z.object({ id: idOf('The entity id.') }).strict(),
  run: (context, args) => runCrm(context, SYNC, args, 'syncStrategicCrm'),
});

export const refreshResearchTool = defineTool({
  ...research,
  name: 'strategic_refresh_research',
  title: 'Refresh strategic research',
  description: [
    '[Onboarding · Writes data] Researches an anchor again with its last request, or with target_id reads just that one result again. Records and connections already known are updated, never doubled.',
    STAFF_ONLY,
  ].join(' '),
  schema: z.object({ anchor_id: anchorId, target_id: targetId.optional() }).strict(),
  run: (context, args) => runCrm(context, REFRESH, defined(args), 'refreshStrategicResearch'),
});

export const scheduleResearchTool = defineTool({
  ...research,
  confirm: true,
  name: 'strategic_schedule_research',
  title: 'Schedule strategic research',
  description: [
    '[Onboarding · Writes data] Confirm with the user first: each run spends searches and AI tokens. Repeats a research around one anchor. One schedule per anchor; scheduling again replaces it. Runs stop by themselves when the person who set it up loses the role.',
    STAFF_ONLY,
  ].join(' '),
  schema: z
    .object({
      anchor_id: anchorId,
      every_days: z.literal([...SCHEDULE_DAYS]).describe(`How often: every ${SCHEDULE_DAYS.join(', ')} days.`),
      ...researchFields,
    })
    .strict(),
  run: (context, { anchor_id, every_days, ...input }) => runCrm(context, SCHEDULE, { anchor_id, every_days, input: defined(input) }, 'scheduleStrategicResearch'),
});

export const cancelResearchTool = defineTool({
  ...shared,
  risk: 'DESTRUCTIVE',
  confirm: true,
  name: 'strategic_cancel_research',
  title: 'Cancel strategic research',
  description: ['[Onboarding · Destructive] Confirm with the user first. Stops a running research after the step in hand. What it found so far stays, and strategic_retry_research carries it on.', STAFF_ONLY].join(' '),
  schema: z.object({ job_id: jobIdArg }).strict(),
  run: (context, { job_id }) => runCrm(context, CANCEL, { id: job_id }, 'cancelStrategicResearch'),
});

export const retryResearchTool = defineTool({
  ...research,
  name: 'strategic_retry_research',
  title: 'Retry strategic research',
  description: ['[Onboarding · Writes data] Carries on a failed or cancelled research from the step it stopped at; nothing already found is searched again. A completed one is repeated with strategic_refresh_research.', STAFF_ONLY].join(' '),
  schema: z.object({ job_id: jobIdArg }).strict(),
  run: (context, { job_id }) => runCrm(context, RETRY, { id: job_id }, 'retryStrategicResearch'),
});

interface ExportAnswer {
  filename: string;
  mime_type: string;
  base64: string;
  count: number;
  total: number;
}

export const exportReportTool = defineTool({
  ...shared,
  name: 'strategic_export_report',
  title: 'Export a strategic report',
  description: [
    '[Onboarding · Read-only] The network around an anchor as a PDF or Excel file: distances, scores, events, pricing, contacts, sources and CRM links. The answer is a private link that saves the file for 10 minutes, with how many of the matching connections it holds.',
    'It contains contact details, so each export is written to the audit log: give the link only to the user who asked.',
    STAFF_ONLY,
    DATA_RULE,
  ].join(' '),
  schema: z.object({ anchor_id: anchorId, job_id: jobIdArg.optional().describe('Only what this research found. Left out, every known connection.'), format: z.enum(['PDF', 'XLSX']).default('PDF') }).strict(),
  async run(context, args) {
    const file = await runCrm<ExportAnswer>(context, EXPORT, defined(args), 'strategicExport');
    const stored = await storeDownload({ fileName: file.filename, mime: file.mime_type, base64: file.base64 });
    return { summary: `${stored.file_name} is ready: the link saves it until ${stored.expires_at}.`, count: file.count, total: file.total, ...stored };
  },
});

export const STRATEGIC_RESEARCH_TOOLS = [
  resolveLocationTool,
  startResearchTool,
  researchStatusTool,
  calculateCompatibilityTool,
  syncCrmTool,
  refreshResearchTool,
  scheduleResearchTool,
  cancelResearchTool,
  retryResearchTool,
  exportReportTool,
];
