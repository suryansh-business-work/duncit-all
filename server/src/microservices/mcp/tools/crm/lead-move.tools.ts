import { parse } from 'graphql';
import { z } from 'zod';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { leadPageUrl } from '@modules/crm/crm/leadLinks';
import { MOVE_LIMITS } from '@modules/crm/leadMove/leadMove.rules';
import { defineTool } from '../define';
import { CRM_LISTING, DATA_RULE, defined, leadTypeSchema, runCrm } from './lead-tools.shared';

/**
 * CRM › Tools › Move leads, as two tools: the list to pick from, and the move.
 * They run the same crmLeadsToMove and moveCrmLeads operations as the CRM portal
 * and the Duncit CRM app, hold a call to the form's own bounds and words, and
 * link every lead to its CRM page as the result panel does — so the same roles,
 * limits and per-lead results apply.
 */

export const LEADS_TO_MOVE = parse(/* GraphQL */ `
  query McpLeadsToMove($entity_type: CrmEntityType!, $query: TableQueryInput) {
    crmLeadsToMove(entity_type: $entity_type, query: $query) {
      total
      page
      page_size
      rows {
        id
        name
        city
        area
        lead_status
        assigned_to
        quality_score
        created_at
      }
    }
  }
`);

export const MOVE_CRM_LEADS = parse(/* GraphQL */ `
  mutation McpMoveCrmLeads($input: CrmLeadMoveInput!) {
    moveCrmLeads(input: $input) {
      from
      to
      moved
      skipped
      failed
      rows {
        lead_id
        name
        outcome
        reason
        carried_fields
      }
    }
  }
`);

export const MOVE_LEADS_RULE =
  'Moving CRM leads: find the leads first (list_crm_leads_to_move for one lead type, or search_crm_leads across types), show the user each lead with its current and new type, and call move_crm_leads with mcp_confirm: true only after they say yes. Then report each lead with its outcome, the reason when it did not move, the fields kept in its notes (carried_fields) and its open_url. Never move a lead the user did not name or pick.';

interface LeadsPage {
  total: number;
  page: number;
  page_size: number;
  rows: Array<{ id: string }>;
}

interface MoveResult {
  to: CrmLeadEntityType;
  rows: Array<{ lead_id: string; outcome: string }>;
}

/** The orders the picker offers, as the table engine's own sort. */
const SORTS = {
  NEWEST: { sort_by: 'created_at', sort_dir: 'desc' },
  OLDEST: { sort_by: 'created_at', sort_dir: 'asc' },
  NAME: { sort_by: 'name', sort_dir: 'asc' },
  SCORE_DESC: { sort_by: 'quality_score', sort_dir: 'desc' },
  SCORE_ASC: { sort_by: 'quality_score', sort_dir: 'asc' },
} as const;

export const listCrmLeadsToMoveTool = defineTool({
  name: 'list_crm_leads_to_move',
  title: 'List CRM leads to move',
  description: [
    '[CRM · Read-only] The leads of one lead type to pick from in CRM › Tools › Move leads: id, name, city, area, status, owner, Lead Quality Score (null until scored), when it was added, and open_url, its page in the CRM. No phone number or email is returned.',
    'Use the ids with move_crm_leads. For CRM staff only (SUPER_ADMIN, CRM_MANAGER).',
    DATA_RULE,
  ].join(' '),
  category: 'crm',
  listedOn: CRM_LISTING,
  schema: z
    .object({
      from: leadTypeSchema.describe('The lead type whose leads are listed: the one they are now.'),
      search: z.string().trim().max(100).optional().describe('Name, city, phone or email contains this.'),
      sort: z.enum(['NEWEST', 'OLDEST', 'NAME', 'SCORE_DESC', 'SCORE_ASC']).default('NEWEST'),
      page: z.number().int().min(1).default(1),
      page_size: z.number().int().min(1).max(100).default(25),
    })
    .strict(),
  async run(context, { from, search, sort, page, page_size }) {
    const query = defined({ search: search || undefined, page, page_size, ...SORTS[sort] });
    const result = await runCrm<LeadsPage>(context, LEADS_TO_MOVE, { entity_type: from, query }, 'crmLeadsToMove');
    return { entity_type: from, ...result, rows: result.rows.map((row) => ({ ...row, open_url: leadPageUrl(from, row.id) })) };
  },
});

export const moveCrmLeadsTool = defineTool({
  name: 'move_crm_leads',
  title: 'Move CRM leads to another lead type',
  description: [
    '[CRM · Writes data] Confirm with the user first. Moves CRM leads from one lead type to another — for example a host filed under Venue leads becomes a Host lead. For CRM staff only (SUPER_ADMIN, CRM_MANAGER).',
    'Each lead keeps its id, name, contacts, city, status, owner, follow-up date, activity, call and email logs, reminders, audience lists, campaign messages, logos and Ask AI threads. Fields the new type has no place for are written into the lead\'s notes (carried_fields lists them), and its quality score is worked out again under the new type\'s model.',
    'A venue lead needs a city, so a lead without one is refused. Each lead moves on its own: the result says per lead whether it MOVED, was SKIPPED (already of the new type) or FAILED, and why; open_url is its CRM page (null when it failed).',
    MOVE_LEADS_RULE,
  ].join(' '),
  category: 'crm',
  listedOn: CRM_LISTING,
  risk: 'WRITE',
  confirm: true,
  schema: z
    .object({
      from: leadTypeSchema.describe('The lead type the leads are now.'),
      to: leadTypeSchema.describe('The lead type they become; must differ from from.'),
      lead_ids: z
        .array(z.string().trim().min(1, 'A lead id cannot be blank.').max(MOVE_LIMITS.idLength, 'This is not a lead id.'))
        .min(1, 'Pick at least one lead to move.')
        .max(MOVE_LIMITS.leads, `Move at most ${MOVE_LIMITS.leads} leads at a time.`)
        .describe(`Ids of leads of the from type (1 to ${MOVE_LIMITS.leads}), from list_crm_leads_to_move or search_crm_leads.`),
      reason: z
        .string()
        .trim()
        .max(MOVE_LIMITS.reason, `Keep the reason under ${MOVE_LIMITS.reason} characters.`)
        .optional()
        .describe('Why they are moving, in the user\'s words; written into each lead\'s notes.'),
    })
    .strict()
    .refine((args) => args.from !== args.to, { message: 'Pick a different lead type from the one they are now.', path: ['to'] }),
  async run(context, args) {
    const input = defined({ ...args, reason: args.reason || undefined });
    const result = await runCrm<MoveResult>(context, MOVE_CRM_LEADS, { input }, 'moveCrmLeads');
    return {
      ...result,
      rows: result.rows.map((row) => ({ ...row, open_url: row.outcome === 'FAILED' ? null : leadPageUrl(result.to, row.lead_id) })),
    };
  },
});
