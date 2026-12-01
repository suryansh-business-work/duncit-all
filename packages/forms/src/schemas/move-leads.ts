import { z } from 'zod';

import type { Translate } from './translate';

/** The CRM lead types a lead can be moved between, in the order the form lists them. */
export const MOVE_LEAD_TYPES = ['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD'] as const;

export type MoveLeadType = (typeof MOVE_LEAD_TYPES)[number];

/** The bounds the API holds a move to (server leadMove.rules MOVE_LIMITS). */
export const MOVE_LEADS_LIMITS = { leads: 100, reason: 300 } as const;

/** What the form holds: '' in To until a type is picked. */
export interface MoveLeadsValues {
  from: MoveLeadType;
  to: MoveLeadType | '';
  reason: string;
}

/** What a valid form hands over. */
export interface MoveLeadsSubmit {
  from: MoveLeadType;
  to: MoveLeadType;
  reason: string;
}

/**
 * CRM › Tools › Move leads — the server's own rules (moveCrmLeads): a real lead
 * type each way, never the same one, and a short reason. The CRM portal and the
 * Duncit CRM app both move leads with these.
 */
export const makeMoveLeadsSchema = (t: Translate) =>
  z
    .object({
      from: z.enum(MOVE_LEAD_TYPES),
      to: z.enum(MOVE_LEAD_TYPES, { error: t('crm.moveLeads.toRequired') }),
      reason: z
        .string()
        .trim()
        .max(MOVE_LEADS_LIMITS.reason, t('crm.moveLeads.reasonTooLong', { vars: { max: MOVE_LEADS_LIMITS.reason } })),
    })
    .refine((values) => values.from !== values.to, { path: ['to'], message: t('crm.moveLeads.sameType') });

export const moveLeadsDefaults: MoveLeadsValues = { from: 'VENUE_LEAD', to: '', reason: '' };

/** The moveCrmLeads input the form sends. */
export interface MoveLeadsInput {
  from: MoveLeadType;
  to: MoveLeadType;
  lead_ids: string[];
  reason: string | null;
}

/** The mutation input for the ticked leads; a blank reason goes as none. */
export const toMoveLeadsInput = (values: MoveLeadsSubmit, leadIds: readonly string[]): MoveLeadsInput => ({
  from: values.from,
  to: values.to,
  lead_ids: [...leadIds],
  reason: values.reason.trim() || null,
});
