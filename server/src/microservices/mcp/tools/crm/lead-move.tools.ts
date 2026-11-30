import { parse } from 'graphql';
import { z } from 'zod';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { defineTool } from '../define';
import { leadTypeSchema, runCrm } from './lead-tools.shared';

/**
 * Move CRM leads from one lead type to another — the Marketing console's
 * Tools › Move leads, as one tool. It runs the same moveCrmLeads mutation as
 * the console, so the same roles, limits and per-lead results apply.
 */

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

/** The gateway, the CRM connector, and the Marketing connector whose console hosts the tool. */
export const MOVE_LISTING: readonly string[] = [GATEWAY_ENDPOINT, 'crm', 'marketing'];

export const MOVE_LEADS_RULE =
  'Moving CRM leads: find the leads first (search_crm_leads, or crm_crm_leads_to_move for one lead type), show the user each lead with its current and new type, and call move_crm_leads with mcp_confirm: true only after they say yes. Never move a lead the user did not name or pick.';

export const moveCrmLeadsTool = defineTool({
  name: 'move_crm_leads',
  title: 'Move CRM leads to another lead type',
  description: [
    '[CRM · Writes data] Confirm with the user first. Moves CRM leads from one lead type to another — for example a host filed under Venue leads becomes a Host lead.',
    'Each lead keeps its id, name, contacts, city, status, owner, follow-up date, activity, call and email logs, reminders, logos and Ask AI threads. Fields the new type has no place for are written into the lead\'s notes (carried_fields lists them), and its quality score is worked out again under the new type\'s model.',
    'A venue lead needs a city, so a lead without one is refused. Each lead moves on its own: the result says per lead whether it MOVED, was SKIPPED (already of the new type) or FAILED, and why.',
    MOVE_LEADS_RULE,
  ].join(' '),
  category: 'crm',
  listedOn: MOVE_LISTING,
  risk: 'WRITE',
  confirm: true,
  schema: z
    .object({
      from: leadTypeSchema.describe('The lead type the leads are now.'),
      to: leadTypeSchema.describe('The lead type they become; must differ from from.'),
      lead_ids: z.array(z.string().min(1).max(64)).min(1).max(100).describe('Ids of leads of the from type (1 to 100).'),
      reason: z.string().max(300).optional().describe('Why they are moving, in the user\'s words; written into each lead\'s notes.'),
    })
    .strict()
    .refine((args) => args.from !== args.to, { message: 'to must be a different lead type from from.', path: ['to'] }),
  async run(context, args) {
    return runCrm(context, MOVE_CRM_LEADS, { input: args }, 'moveCrmLeads');
  },
});
