import { z } from 'zod';
import type { OpenWaAuditFilter } from '@duncit/gql-types';
import { optionalDate, optionalText, orUndefined, untilAfterSince, untilIssue } from '../filters';
import { isoOf, type Translate } from '../shared';

/** Every picker's "any" entry. */
export const ANY = '*';
export const OUTCOMES = ['OK', 'REFUSED', 'FAILED'] as const;
export const ACCESS_LEVELS = ['READ', 'WRITE', 'DESTRUCTIVE'] as const;
export const VIAS = ['PORTAL', 'MCP', 'SYSTEM'] as const;

export function makeAuditFilterSchema(t: Translate) {
  return z
    .object({
      op: optionalText(t),
      account_id: z.string(),
      chat_id: optionalText(t),
      user_id: optionalText(t),
      outcome: z.enum([ANY, ...OUTCOMES]),
      access: z.enum([ANY, ...ACCESS_LEVELS]),
      via: z.enum([ANY, ...VIAS]),
      since: optionalDate(t),
      until: optionalDate(t),
    })
    .refine(untilAfterSince, untilIssue(t));
}

export type AuditFilterValues = z.output<ReturnType<typeof makeAuditFilterSchema>>;

export const AUDIT_FILTER_DEFAULTS: AuditFilterValues = { op: '', account_id: ANY, chat_id: '', user_id: '', outcome: ANY, access: ANY, via: ANY, since: null, until: null };

const picked = (value: string): string | undefined => (value === ANY ? undefined : value);

/** What `openwaAuditLog` is filtered by: an empty box or "any" leaves it out. */
export const toAuditFilter = (values: AuditFilterValues): OpenWaAuditFilter => ({
  op: orUndefined(values.op),
  account_id: picked(values.account_id),
  chat_id: orUndefined(values.chat_id),
  user_id: orUndefined(values.user_id),
  outcome: picked(values.outcome),
  access: picked(values.access),
  via: picked(values.via),
  since: isoOf(values.since),
  until: isoOf(values.until),
});
